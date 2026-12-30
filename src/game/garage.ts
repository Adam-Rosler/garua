// The vehicles that belong to the leads: they stay where they were left, get towed, wrecked, repaired, painted and improved.
import { pruneRiders } from '../core/seat';
import { Cancelled } from './flow';
import { vehicleSpace } from './vehicleSpace';
import type { V3Like, Vehicle } from '../core/types'; import type { Game } from './game'; import type { L, OwnedVehicle, P3 } from './types'; import { T, d2, soles } from './util'; import { clamp } from '../core/math';
export interface Owned extends OwnedVehicle { seed: number; variant?: string; dirt: number; wear: number; /** game minute of the last change of state */ since: number; price: number; who: 'maca' | 'teo' | 'both' }
/** improvements: what they are called, what they cost, what they multiply */
export interface Part { id: string; name: L; desc: L; price: number; for: 'car' | 'moto' | 'any'; tune?: { power?: number; brake?: number; grip?: number; soft?: number; armor?: number } }
export const PARTS: Part[] = [
  { id: 'motor', for: 'any', price: 1450, name: T('Motor afinado', 'Tuned engine'), desc: T('Filtro, chispa y una computadora que Chato encontró «en el camino».', 'Filter, spark and a computer Chato found “on the way”.'), tune: { power: 1.18 } },
  { id: 'turbo', for: 'any', price: 3900, name: T('Turbo de camioneta', 'Pickup turbo'), desc: T('No era para este vehículo. Ahora sí.', 'It wasn’t meant for this vehicle. Now it is.'), tune: { power: 1.36 } },
  { id: 'frenos', for: 'any', price: 780, name: T('Frenos nuevos', 'New brakes'), desc: T('Con pastillas. Las anteriores eran de fe.', 'With actual pads. The old ones ran on faith.'), tune: { brake: 1.28 } },
  { id: 'llantas', for: 'any', price: 920, name: T('Llantas con dibujo', 'Tyres with tread'), desc: T('Cuatro iguales. Es un lujo.', 'Four matching ones. That is luxury.'), tune: { grip: 1.12 } },
  { id: 'suspension', for: 'car', price: 640, name: T('Suspensión de seda', 'Silk suspension'), desc: T('Los rompemuelles pasan a ser una opinión.', 'Speed bumps become a matter of opinion.'), tune: { soft: 1.4 } },
  { id: 'planchas', for: 'car', price: 2600, name: T('Puertas reforzadas', 'Reinforced doors'), desc: T('Plancha naval entre la puerta y tú. No preguntes qué barco.', 'Ship’s plate between the door and you. Don’t ask which ship.'), tune: { armor: 1.7 } },
];
const YELLOW: [number, number, number] = [.85, .55, .05]; const FAR = 230, NEAR = 150;
export class Garage {
  list: Owned[] = []; live = new Map<string, Vehicle>(); private t = 0; private busy = new Set<string>();
  constructor(private g: Game) { this.reset(); }
  reset() { for (const v of this.live.values()) if (!v.removed) this.g.ctx.vehicles?.despawn(v); this.live.clear(); const p = this.g.places?.at('wili_taxi'); this.list = [{ id: 'viejito', spec: 'taxi_puquio', name: 'Viejito', paint: [...YELLOW], plate: 'A2K-481', hp: 88, parts: [], where: 'street', pos: p ? [...p.p] as P3 : [-160, 85.9, -48], yaw: p?.yaw ?? -.6, seed: 77, dirt: .35, wear: .62, since: 0, price: 9500, who: 'maca' }]; }
  byId(id: string) { return this.list.find(o => o.id === id) ?? null; }
  of(v: Vehicle | null | undefined): Owned | null { const k = v && (v as any).owned; return k ? this.byId(k) : null; }
  owns(v: Vehicle | null | undefined) { return !!this.of(v); }
  /** Maca's cab, always there or on its way back */ get cab(): Owned { return this.byId('viejito')!; } get cabCar(): Vehicle | null { const v = this.live.get('viejito'); return v && !v.removed ? v : null; }
  /** put the cab at a place right now and return the real vehicle (missions) */
  async bringCab(p: V3Like, yaw: number, valid?: () => boolean): Promise<Vehicle> { return this.bring('viejito', p, yaw, valid); }
  async bring(id: string, p: V3Like, yaw: number, valid: () => boolean = () => true): Promise<Vehicle> {
    const o = this.byId(id), c = this.g.ctx;
    if (!o || !valid()) throw new Cancelled('vehicle request expired');
    const target: P3 = [p[0],p[1],p[2]];
    const keep = (v: Vehicle) => {
      pruneRiders(v);
      if (v === c.player?.vehicle || v.driver || v.seats.some(Boolean)) return true;
      const up = v.quat ? 1 - 2 * (v.quat[0] ** 2 + v.quat[2] ** 2) : 1;
      return !v.wreck && v.hp > 25 && up > .5 && d2(v.pos, target) < 45;
    };
    const existing = this.live.get(id);
    if (existing && !existing.removed && keep(existing)) return existing;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([c.vehicles!.preload([o.spec]), new Promise<void>(resolve => {
        timer = setTimeout(resolve, 5000);
      })]);
    } catch { /* spawn can still stream a missing model */ }
    finally { clearTimeout(timer); }
    // Do not touch the current car until the request can complete. While
    // loading, a player can get in, cancel the job or load a different save.
    if (this.byId(id) !== o || !valid()) throw new Cancelled('garage changed');
    const current = this.live.get(id);
    if (current && !current.removed) {
      if (keep(current)) return current;
      c.vehicles!.despawn(current);
    }
    this.live.delete(id);
    o.pos = target;
    o.yaw = yaw;
    o.where = 'street';
    if (o.hp < 45) o.hp = 70;
    return this.make(o);
  }
  private make(o: Owned): Vehicle {
    // Bringing the same car for a mission can finish while its ambient load
    // is waiting for assets. Both callers must receive one vehicle.
    const live = this.live.get(o.id);
    if (live && !live.removed) return live;
    const c = this.g.ctx;
    o.pos = vehicleSpace(c,o.spec,o.pos,o.yaw);
    const v = c.vehicles!.spawn(o.spec, o.pos, o.yaw, { mode: 'sim', paint: o.paint, plate: o.plate, seed: o.seed, variant: o.variant, dirt: o.dirt, wear: o.wear } as any); (v as any).owned = o.id; v.locked = false; if (o.hp < 99) try { v.hp = o.hp; } catch { } this.tune(v, o); this.live.set(o.id, v); return v; }
  /** performance multipliers for the vehicle system */ tune(v: Vehicle, o: Owned) { const t: any = { power: 1, brake: 1, grip: 1, soft: 1, armor: 1 }; for (const id of o.parts) { const p = PARTS.find(x => x.id === id)?.tune; for (const k in p) t[k] = Math.max(t[k], (p as any)[k]); } (v as any).tune = t; }
  add(spec: string, x: Partial<Owned> & { pos: P3; yaw: number }): Owned { const n = this.list.length; const o: Owned = { id: x.id ?? `v${Math.round(this.g.clock.minutes)}_${n}`, spec, name: spec, paint: [.5, .5, .5], plate: '', hp: 100, parts: [], where: 'street', seed: 300 + n, dirt: 0, wear: .1, since: this.g.clock.minutes, price: 0, who: 'both', ...x }; if (!o.plate) o.plate = `${'ABCDFMTX'[n % 8]}${(n * 7 + 3) % 10}${'KLRPSV'[n % 6]}-${String(100 + (n * 137) % 900)}`; if (!this.byId(o.id)) this.list.push(o); return o; }
  sell(id: string): number { const o = this.byId(id); if (!o || id === 'viejito') return 0; const v = this.live.get(id); if (v && !v.removed) { if (this.g.ctx.player?.vehicle === v) return 0; this.g.ctx.vehicles?.despawn(v); } this.live.delete(id); this.list.splice(this.list.indexOf(o), 1); const n = this.worth(o); this.g.economy.add(n, T(`Venta: ${o.name}`, `Sale: ${o.name}`)); return n; }
  worth(o: Owned) { return Math.round((o.price * .55 + o.parts.reduce((s, p) => s + (PARTS.find(x => x.id === p)?.price ?? 0) * .4, 0)) * (.4 + .6 * o.hp / 100) / 10) * 10; }
  /** vehicles one could have delivered */ away(): Owned[] { const p = this.g.pos; return this.list.filter(o => (o.where === 'street' || o.where === 'garage') && d2(this.where(o), p) > 60 && this.g.ctx.player?.vehicle !== this.live.get(o.id)); }
  lost() { return this.away().length > 0; } towed() { return this.list.filter(o => o.where === 'impound'); }
  where(o: Owned): P3 { const v = this.live.get(o.id); return v && !v.removed ? [v.pos[0], v.pos[1], v.pos[2]] : o.pos; }
  /** the mechanic brings it to the kerb next to the player */
  deliver(id: string) { const o = this.byId(id); if (!o) return; const v = this.live.get(id); if (v && !v.removed) { if (this.g.ctx.player?.vehicle === v) return; this.g.ctx.vehicles?.despawn(v); } this.live.delete(id); const k = this.g.kerb(this.g.pos, this.g.ctx.player?.yaw); o.pos = k.pos; o.yaw = k.yaw; o.where = 'street'; o.hp = Math.max(o.hp, 70); this.make(o); this.g.hud.toast(T(`${o.name} te espera junto a la vereda.`, `${o.name} is waiting at the kerb.`), { icon: 'car', kind: 'good' }); }
  repair(o: Owned) { o.hp = 100; o.dirt = 0; const v: any = this.live.get(o.id); if (v && !v.removed) { v.repair?.(1); v.clean?.(); if (!v.repair) v.hp = 100; } }
  paint(o: Owned, c: [number, number, number]) { o.paint = c; const v = this.live.get(o.id); if (v && !v.removed) v.setPaint(c); }
  fit(o: Owned, part: string) { if (!o.parts.includes(part)) o.parts.push(part); const v = this.live.get(o.id); if (v && !v.removed) this.tune(v, o); }
  repairCost(o: Owned) { return Math.round((100 - o.hp) * 3.4 / 5) * 5; }
  private gone(o: Owned) { const I: any = (this.g.ctx as any).emergency?.impound; let L: any[] = []; try { L = I?.list?.() ?? []; } catch { } return L.find(x => x.plate === o.plate) ?? null; }
  update(dt: number) {
    if ((this.t -= dt) > 0 || !this.g.started) return; this.t = .5; const c = this.g.ctx, V = c.vehicles, p = this.g.pos; if (!V) return; const mine = c.player?.vehicle ?? null; const m = this.g.clock.minutes;
    for (const o of this.list) {
      const v = this.live.get(o.id); if (v) {
        if (v.wreck || v.hp <= 0) { this.live.delete(o.id); (v as any).owned = undefined; o.where = 'wrecked'; o.hp = 0; o.since = m; if (o.id === 'viejito') this.g.phone.later('mecanico', T('Vi pasar su taxi en pedacitos. No llore: en unas horas lo dejo como estaba, que tampoco era para tanto.', 'I saw your cab go by in little pieces. Don’t cry: in a few hours it will be as good as it was, which wasn’t much.'), 12); else this.g.phone.later('mecanico', T(`Se acabó el ${o.name}. Si lo quiere de vuelta, pase por donde Chato con ${soles(Math.max(300, o.price * .3))}.`, `The ${o.name} is finished. If you want it back, see Chato with ${soles(Math.max(300, o.price * .3))}.`), 12); continue; }
        if (v.removed) { this.live.delete(o.id); const t = this.gone(o); if (t) { o.where = 'impound'; o.since = m; this.g.phone.chat('grua_auto', 6, true); } continue; }
        o.pos[0] = v.pos[0]; o.pos[1] = v.pos[1]; o.pos[2] = v.pos[2]; o.yaw = v.yaw ?? o.yaw; o.hp = clamp(v.hp, 1, 100); o.dirt = (v as any).dirt ?? o.dirt; if (v !== mine && !(v as any).script && d2(v.pos, p) > FAR && v.seats.every(s => !s)) { this.live.delete(o.id); V.despawn(v); }
      } else if (o.where === 'street' && !this.busy.has(o.id) && d2(o.pos, p) < NEAR && this.g.free && (c.world?.ready?.(o.pos, 12) ?? true)) { this.busy.add(o.id); Promise.race([V.preload([o.spec]), new Promise(r => setTimeout(r, 6000))]).catch(() => { }).then(() => { this.busy.delete(o.id); if (this.list.includes(o) && !this.live.has(o.id) && o.where === 'street') this.make(o); }); }
      else if (o.where === 'impound' && !this.gone(o)) { o.where = 'street'; for (const e of V.all) if (e.plate === o.plate && !e.removed) { (e as any).owned = o.id; this.live.set(o.id, e); this.tune(e, o); break; } }
    }
  }
  /** once per game hour: the cab always comes back */
  hourly() { const o = this.cab; if (o.where === 'wrecked' && this.g.clock.minutes - o.since > 300) { o.where = 'street'; o.hp = 74; o.wear = Math.min(1, o.wear + .05); const k = this.g.places.at('wili_taxi'); o.pos = [...k.p] as P3; o.yaw = k.yaw; this.g.phone.push('mecanico', T('Su taxi ya respira. Se lo dejé en la esquina del emolientero. Sobró un tornillo; se lo guardo en la guantera.', 'Your cab is breathing again. I left it on the emoliente man’s corner. There was a screw left over; it is in the glove box.')); } }
  save() { return this.list.map(o => ({ ...o, pos: this.where(o) })); }
  load(d: any) { this.reset(); if (Array.isArray(d) && d.length) { this.list = d.map(o => ({ ...o })); if (!this.byId('viejito')) this.list.unshift({ ...new Garage(this.g).cab }); } const V = this.g.ctx.vehicles; if (V) for (const v of [...V.all]) if (this.list.some(o => o.plate && o.plate === v.plate)) V.despawn(v); }
}
