import type { Game } from '../game';
import { Fail, Scr } from '../script';
import type { Flow } from '../flow';
import type { BarrioEvent, BarrioModule, BarrioService } from './barrio';
import { barrios } from './catalog';

type Incident = { item: BarrioEvent; flow: Flow; lead: unknown; x: number; z: number };

/** Ambient scenes are interruptible. They never own mission checkpoints or
 * revive halfway through a save. Keep only pacing and recent history. */
export class Director {
  private services: BarrioService[] = [];
  private events: BarrioEvent[];
  private current?: Incident;
  private muted = false;
  private last = '';
  private cooldown = 42;
  private check = 0;
  private bound = false;
  private enabled = true;
  private scale = 1;

  constructor(private g: Game, private modules: readonly BarrioModule[] = barrios) {
    this.events = modules.flatMap(m => m.events ?? []);
  }
  bind() {
    if (this.bound) return;
    this.bound = true;
    this.services = this.modules.flatMap(m => m.mount ? [m.mount(this.g)] : []);
    for (const s of this.services) s.bind?.();
    this.g.off(() => this.dispose());
  }
  get event() { return this.current?.item.id; }
  get pace() { return this.enabled ? this.scale : 0; }
  setPace(n: number) {
    this.enabled = n !== 0;
    this.scale = n === 2 ? 2 : 1;
    if (!this.enabled) this.interrupt();
  }
  interrupt() {
    const old = this.current;
    this.current = undefined;
    old?.flow.end('scene changed');
  }
  quiet(on: boolean) {
    this.muted = on;
    if (on) this.interrupt();
    else this.cooldown = Math.max(this.cooldown, 22);
  }
  clear() {
    this.interrupt();
    for (const s of this.services) s.clear?.();
    this.cooldown = 42; this.check = 0; this.muted = false;
  }
  reset() {
    this.clear();
    this.last = '';
    for (const s of this.services) s.reset?.();
  }
  private dispose() {
    this.clear();
    for (const s of this.services) s.dispose?.();
    this.services = []; this.bound = false;
  }
  private available() {
    const g = this.g;
    return this.enabled && !this.muted && g.free && !g.online?.active && !g.testing && !g.visiting &&
      !g.travel.busy && !g.hud.black && !!g.ctx.player?.ent &&
      !g.taxi.on && !g.delivery.on && (g.ctx.police?.level ?? 0) === 0 &&
      g.shops.free && !g.goal && !g.ctx.interiors?.at?.([g.pos[0], g.pos[1]+1, g.pos[2]]);
  }
  private choose(): BarrioEvent | undefined {
    const g = this.g;
    if (g.pois.near(g.pos, 110, ['school', 'kindergarten', 'university']).length) return;
    const pool = this.events.filter(e => e.weight > 0 && e.eligible?.(g) !== false);
    if (!pool.length) return;
    const eligible = pool.length > 1 ? pool.filter(e => e.id !== this.last) : pool;
    let ticket = Math.random() * eligible.reduce((a,e) => a + e.weight, 0);
    return eligible.find(e => (ticket -= e.weight) < 0);
  }
  private begin(item: BarrioEvent) {
    const g = this.g;
    this.last = item.id;
    this.cooldown = 75 + 65 * Math.random();
    const [x,,z] = g.pos;
    const lead = g.ctx.player?.ent;
    g.spawnFlow('calle:' + item.id, async flow => {
      const s = new Scr(g, 'calle:' + item.id, flow);
      this.current = { item, flow, lead, x, z };
      flow.defer(() => {
        if (this.current?.flow === flow) this.current = undefined;
        s.cleanup(true);
      });
      try { await item.run(s); }
      catch (e) { if (!(e instanceof Fail)) throw e; }
      finally { if (flow.t < 1.5) this.cooldown = Math.min(this.cooldown, 12); }
    });
  }
  update(dt: number) {
    if (dt <= 0) return;
    const g = this.g;
    const c = this.current;
    if (c && (c.lead !== g.ctx.player?.ent || g.story.active || g.acts.active ||
      g.isLoading || g.downReason || g.travel.busy || g.delivery.on || g.taxi.on ||
      c.flow.t > 190 || Math.hypot(g.pos[0]-c.x, g.pos[2]-c.z) > 550)) this.interrupt();
    for (const s of this.services) s.update?.(dt);
    if (!this.events.length || this.current || !this.enabled || this.muted) return;
    this.cooldown -= dt * this.scale;
    if (this.cooldown > 0 || (this.check -= dt) > 0) return;
    this.check = 2;
    if (!this.available()) return;
    const item = this.choose();
    if (item) this.begin(item);
  }
  fixed(dt: number) { for (const s of this.services) s.fixed?.(dt); }
  hourly(_at: number) { }
  save() { return { last: this.last, cooldown: Math.max(12, this.cooldown), pace: this.pace }; }
  load(data?: { last?: string; cooldown?: number; pace?: number } | null) {
    this.reset();
    this.last = this.events.find(e => e.id === data?.last)?.id ?? '';
    if (Number.isFinite(data?.cooldown)) this.cooldown = Math.max(12, Math.min(140, data!.cooldown!));
    this.setPace(data?.pace ?? 1);
  }
}
