/** Top centre: one short line that names the key for what the player could do right now, with the keys as they are bound.
 *  A lesson appears when it first applies, goes away once it has been put into practice, and is remembered in the save.
 *  Answers (nothing left to heal with, no ammunition) come at once, because the player has just asked. */
import type { Action } from '../../core/input';
import type { Ctx } from '../../core/types';
import type { CombatHud } from '../../combat/types';
import type { HudState } from '../state';
import type { Binds } from '../core/binds';
import { glyph } from '../core/binds';
import { bi, cls, css, fill, h } from '../core/dom';
import { dist, l, type L } from '../core/lang';
import { side, turn } from '../../game/ahora/ideas';

type Part = L | { key: Action };
interface Line { id: string; parts: Part[]; more?: L; /** seconds on screen */ dur: number; /** it goes as soon as this is true */ until?: () => boolean; bar?: () => number }
type Seen = Record<string, number>;
const key = (a: Action): Part => ({ key: a });
const HEALERS = ['pharmacy', 'clinic', 'convenience', 'supermarket'];
const REST = l('A salvo, la salud vuelve sola hasta la mitad.', 'Out of danger, health comes back by itself up to half.');

export class Coach {
  el = h('div.coach');
  /** no lessons while somebody talks or a scene has just ended */
  quiet: () => boolean = () => false;
  private words = h('div.w');
  private more = h('small');
  private fill = h('u');
  private seen: Seen = {};
  private cur: Line | null = null;
  private left = 0;
  private gap = 10;
  private sig = '';
  private last = new Map<string, number>();
  private s: HudState | null = null;
  private armed = true;
  private rev = 0;
  private stuck = 0;
  private hands = '';

  constructor(private c: Ctx, private binds: Binds) {
    this.el.append(this.words, this.more, h('i', this.fill));
    c.events.on('quickHeal', (e: any) => { if (e?.who === c.player?.ent) this.healed(e); });
  }
  save(): Seen { return { ...this.seen }; }
  load(d: any) {
    this.seen = {};
    for (const k in d ?? {}) if (Number.isFinite(d[k])) this.seen[k] = d[k];
    this.clear();
  }
  clear() { this.cur = null; this.left = this.rev = this.stuck = 0; this.gap = 10; this.armed = true; this.hands = ''; this.idle = this.lost = this.turned = this.walked = 0; this.last.clear(); cls(this.el, 'on', false); }
  get showing(): string | null { return this.cur?.id ?? null; }

  private done(id: string) { this.seen[id] = Math.max(9, this.seen[id] ?? 0); if (this.cur?.id === id) this.left = 0; }
  private say(x: Line) { this.cur = x; this.left = x.dur; this.sig = ''; this.last.set(x.id, this.s?.time ?? 0); }
  /** an answer to something the player just tried; the same one does not repeat at once */
  private answer(x: Line, again = 8) { if ((this.s?.time ?? 0) - (this.last.get(x.id) ?? -1e9) >= again) this.say(x); }
  private teach(x: Line, times = 1): boolean {
    if ((this.seen[x.id] ?? 0) >= times) return false;
    this.seen[x.id] = (this.seen[x.id] ?? 0) + 1;
    this.say(x);
    return true;
  }
  private item(id: string | null): { name: L; n: number } | null {
    const I: any = this.c.player?.inventory, d = id ? I?.def?.(id) : null;
    return d ? { name: d.name, n: I.count(id) } : null;
  }

  // ------------------------------------------------------------ healing
  private healed(e: { ok: boolean; why: string | null; id: string | null }) {
    const I: any = this.c.player?.inventory;
    if (e.ok) {
      this.done('heal');
      const q = this.item(e.id);
      if (!q) return;
      const n = q.n;
      this.say({ id: 'healing', parts: [q.name], more: n ? l(`Te quedan ${n}`, `${n} left`) : l('No te quedan más', 'None left after this'),
        dur: 5, bar: () => I.using?.k ?? 1, until: () => !I.using });
      return;
    }
    if (e.why === 'none') this.answer(this.empty(), 3);
    else if (e.why === 'full') this.answer({ id: 'full', parts: [l('Tu salud está completa', 'You are at full health')], dur: 2 }, 3);
    else if (e.why === 'aim') this.answer({ id: 'aim', parts: [l('Baja el arma para curarte', 'Lower your weapon to heal')], dur: 2.5 }, 3);
    else if (e.why === 'place' || e.why === 'hands') this.answer({ id: 'place', parts: [l('Aquí no puedes curarte', 'You cannot heal here')], dur: 2.5 }, 3);
  }
  private empty(): Line {
    const G: any = this.c.game, p = this.s!.p;
    let at: { name: string; d: number } | null = null;
    try {
      for (const q of G?.shopsNear?.(p, 900) ?? []) {
        if (!q.open || !HEALERS.includes(q.cat)) continue;
        // A chemist is worth a short detour: only there is a kit certain.
        const d = Math.hypot(q.pos[0] - p[0], q.pos[2] - p[2]), far = d + (q.cat === 'pharmacy' ? 0 : 150);
        if (!at || far < at.d) at = { name: q.name, d: far };
        if (at.name === q.name && at.d === far) (at as any).real = d;
      }
    } catch (e) { console.warn('[ui] shops', e); }
    const m = at ? dist((at as any).real) : '';
    const where = at?.name ? l(`${at.name}, a ${m}, vende algo para curarte.`, `${at.name}, ${m} away, sells something to heal with.`)
      : l('Farmacias y bodegas venden botiquines y comida.', 'Chemists and corner shops sell first-aid kits and food.');
    return { id: 'none', parts: [l('No llevas nada para curarte', 'You have nothing to heal with')], more: l(`${where.es} ${REST.es}`, `${where.en} ${REST.en}`), dur: 7, until: () => this.s!.hp > .9 };
  }
  private hurt(s: HudState): boolean {
    if (s.hp > .7) this.armed = true;
    const I: any = this.c.player?.inventory;
    if (!this.armed || !I?.best || I.busy || s.hp <= 0) return false;
    // The first time early enough to matter, later only when it is serious.
    if (s.hp > ((this.seen.heal ?? 0) < 1 ? .65 : .35)) return false;
    const pad = this.c.input.lastDevice === 'pad', q = this.item(I.best());
    this.armed = false;
    if (!q) { if (s.hp > .35) { this.armed = true; return false; } this.answer(this.empty(), 60); return true; }
    this.say({ id: 'heal', parts: [key(pad && s.veh ? 'wheel' : 'heal'), l('Cúrate:', 'Heal:'), q.name], dur: 8, until: () => I.busy || s.hp > .8 });
    this.seen.heal = Math.max(1, this.seen.heal ?? 0);
    return true;
  }

  // ------------------------------------------------------------ at the wheel
  private wheel(s: HudState, dt: number): boolean {
    const v: any = s.veh, S = v?.spec;
    if (!v || s.seat > 0 || !/^(car|truck|bus|moto)$/.test(S?.type ?? '')) { this.rev = this.stuck = 0; return false; }
    if (v.speed < -.6) { if ((this.rev += dt) > .6) this.done('reverse'); return false; }
    this.rev = 0;
    const pad = this.c.input.lastDevice === 'pad', I = this.c.input;
    if (this.ready && S.cls === 'moto' && v.speed > 3 && this.teach({
      id: 'wheelie', parts: [key('sprint'), l('Caballito al acelerar. ¡Suelta a tiempo!', 'Wheelie while accelerating. Release in time!')],
      dur: 6, until: () => s.veh !== v || v.ctrl.pitch < -.2,
    }, 2)) return true;
    // Nose against a wall: pushing on gets nowhere.
    this.stuck = I.held(pad ? 'fire' : 'fwd') && Math.abs(v.speed) < .5 && v.engineOn ? this.stuck + dt : 0;
    const line: Line = { id: 'reverse', parts: [key(pad ? 'aim' : 'back'), l('Frena. Cuando pares, mantén para ir en reversa', 'Brake. Once stopped, keep holding to reverse')], dur: 8 };
    if (this.stuck > 1.6) { this.stuck = 0; const t = this.last.get('reverse') ?? -1e9; if (s.time - t > 45) { this.say(line); return true; } }
    return this.ready && v.speed > 2 && this.teach(line, 2);
  }

  // ------------------------------------------------------------ the first steps
  // For somebody who has never held a game: one thing at a time, and only when it does not happen by itself.
  // Whoever walks and looks around at once never sees any of this.
  private idle = 0; private lost = 0; private turned = 0; private cam = 0; private walked = 0; private jam = 0;
  private first(s: HudState, dt: number): boolean {
    const I = this.c.input, P: any = this.c.player, pad = I.lastDevice === 'pad';
    const d = Math.abs(Math.atan2(Math.sin(s.cam - this.cam), Math.cos(s.cam - this.cam))); this.cam = s.cam;
    if (s.mode !== 'foot' || s.veh || s.inside || !P?.control || this.quiet()) { this.idle = this.lost = 0; return false; }
    const going = P.speed > .35; if (going) { this.walked += dt; this.idle = 0; } else this.idle += dt;
    if (Math.abs(I.mouseDX) + Math.abs(I.mouseDY) > 0 || pad && Math.hypot(I.lookX, I.lookY) > .2) this.turned += d;
    if (this.walked > 1.2) this.done('walk'); if (this.turned > .9) this.done('look');
    const A: any = (this.c.game as any)?.ahora, q = A?.heading, off = q ? Math.abs(turn(s.p[0], s.p[2], s.cam, q.x, q.z)) : 0; this.lost = q && off > .8 ? this.lost + dt : 0;
    // Pushing against something low, a railing round a lawn for example, and getting nowhere
    this.jam = I.held('fwd') && P.speed < .3 ? this.jam + dt : 0;
    if (this.jam > 1.2) { this.jam = 0; if (P.state === P.foot && P.foot?.hurdle) { this.answer({ id: 'over', parts: [l('Presiona', 'Press'), key('jump'), l('para pasar por encima', 'to climb over')], dur: 8, until: () => P.state === P.climb }, 12); if (this.cur?.id === 'over') return true; } }
    if (this.cur || this.gap > 0 && this.gap < 90 && (this.seen.walk ?? 0) > 0 && this.walked > 1.2 && this.lost < 3) return false;
    const knows = (id: string) => (this.seen[id] ?? 0) >= 9;
    if (!knows('walk') && this.idle > 3) { this.gap = 0; this.say({ id: 'walk', parts: pad ? [l('Empuja la palanca izquierda para caminar', 'Push the left stick to walk')] : [l('Mantén presionada', 'Hold down'), key('fwd'), l('para caminar', 'to walk')], more: pad ? undefined : l('También sirve la flecha ↑ del teclado.', 'The ↑ arrow on your keyboard works too.'), dur: 60, until: () => knows('walk') }); return true; }
    // Walking comes first: whoever stands there and turns does not know yet how to set off.
    const goes = this.walked > .3 || knows('walk');
    if (goes && !pad && !I.locked && this.c.ui && (this.walked > 1.2 && !knows('look') || this.lost > 4)) { this.answer({ id: 'lock', parts: [l('Haz clic en la imagen para mirar con el mouse', 'Click the picture to look around with the mouse')], dur: 12, until: () => I.locked }, 25); return true; }
    if (goes && (pad || I.locked) && (this.lost > 2.5 && this.turned < 12 || this.walked > 6 && !knows('look')) && (!knows('look') || this.lost > 7)) {
      const w = q ? side(turn(s.p[0], s.p[2], s.cam, q.x, q.z)) : null;
      this.answer({ id: 'look', parts: [pad ? l('Mueve la palanca derecha para mirar', 'Move the right stick to look around') : l('Mueve el mouse para mirar a los lados', 'Move the mouse to look around')], more: w ? l(`El camino está ${w[0]}.`, `The way is ${w[1]}.`) : undefined, dur: 14, until: () => q ? this.lost === 0 : knows('look') }, 12); return true;
    }
    return false;
  }

  /** Whoever has reached a first place on a stroll hears once that the phone calls a taxi and has the map */
  private cell(s: HudState): boolean {
    if (s.mode !== 'foot' || s.veh || s.inside || !this.ready || this.calm < 1 || this.seen.cell || !(this.c.game as any)?.flags?.paseo?.length) return false;
    return this.teach({ id: 'cell', parts: [key('phone'), l('Tu celular: pide un taxi o abre el mapa', 'Your phone: call a taxi or open the map')], dur: 9 });
  }
  private run(s: HudState): boolean {
    if (s.mode !== 'foot' || s.veh || !this.ready || this.calm < 1 || this.seen.run) return false;
    const p = this.c.player as import('../../player/player').Player | undefined;
    if (!p || !(p.speed > .35) || p.crouching || p.sprinting || !p.grounded) return false;
    if (this.c.input.lastDevice !== 'pad' && !this.binds.codes('sprint').length) return false;
    const toggle = (this.c.settings.user as any).holdToggle?.sprint;
    return this.teach({ id: 'run', parts: [key('sprint'), toggle ? l('Pulsa para correr', 'Press to run') :
      l('Mantén para correr', 'Hold to run')], dur: 5, until: () => !!p.sprinting || !!p.vehicle });
  }

  // ------------------------------------------------------------ in the hands
  private arms(s: HudState): boolean {
    if (this.run(s)) return true;
    const w: CombatHud | null = s.arms, C: any = this.c.combat, I = this.c.input, pad = I.lastDevice === 'pad';
    if (!w || s.veh || s.mode !== 'foot') return false;
    const list: any[] = C?.wheel?.() ?? [], bare = list.length < 2;
    const turned = I.pressed('nextWeapon') || I.pressed('prevWeapon');
    if (this.hands && this.hands !== w.weapon && turned) this.done('swap');
    this.hands = w.weapon;
    if (turned && bare) { this.answer({ id: 'bare', parts: [l('Solo tienes tus puños', 'You only have your fists')], more: l('Las tiendas de deporte venden bates; las ferreterías, machetes y patas de cabra.', 'Sports shops sell bats; hardware shops sell machetes and crowbars.'), dur: 6 }, 30); return true; }
    if (w.kind === 'gun' && !w.infinite && !w.mag && !w.reserve && (I.pressed('fire') || I.pressed('reload'))) {
      this.answer({ id: 'dry', parts: [l('Sin munición.', 'Out of ammunition.'), key('wheel'), l('Cambia de arma', 'Switch weapon')], more: l('Las armas que sueltan otros traen balas.', 'Weapons that others drop come with rounds.'), dur: 5 }, 20);
      return true;
    }
    if (!this.ready) return false;
    if (w.weapon !== 'fists' && w.show) {
      if (w.kind === 'gun' && this.teach({ id: 'gun', parts: [key('aim'), l('Apunta', 'Aim'), key('fire'), l('Dispara', 'Fire'), key('reload'), l('Recarga', 'Reload')], dur: 8 })) return true;
      if (w.kind === 'throw' && this.teach({ id: 'throw', parts: [key('aim'), l('Apunta', 'Aim'), key('fire'), l('Lanza', 'Throw')], dur: 7 })) return true;
    }
    if (w.kind === 'melee' && w.show && this.teach({ id: 'melee', parts: [key('fire'), l('Golpea', 'Strike'), key('aim'), l('Mantén para cubrirte', 'Hold to guard'), key('melee'), l('Patea', 'Kick')], dur: 8 })) return true;
    if (!bare && this.teach({ id: 'swap', parts: pad ? [key('wheel'), l('Mantén para elegir arma', 'Hold to choose a weapon')] : [l('Rueda del mouse: cambia de arma', 'Mouse wheel: switch weapon'), key('wheel'), l('Mantén para elegir', 'Hold to choose')], dur: 8 })) return true;
    return this.calm > 14 && this.teach({ id: 'bag', parts: [key('wheel'), l('Mantén para ver armas, comida y botiquín', 'Hold for weapons, food and first aid')], dur: 7, until: () => !!(this.c.ui as any)?.fan?.isOpen });
  }

  // This instruction belongs to the wing, not to the once-per-save lessons.
  // It must survive a pause in the run and disappear on the first airborne tick.
  private launch(s: HudState) {
    const a = s.air, I = this.c.input;
    if (!a || (a.state !== 'layout' && a.state !== 'raise' && a.state !== 'run')) return false;
    const pad = I.lastDevice === 'pad', issue = a.issue;
    const sprint = this.binds.codes('sprint')[0];
    const name = sprint === 'ShiftLeft' ? 'Shift' : this.binds.name(sprint ?? '?');
    const forward = pad ? l('palanca izquierda ↑', 'left stick ↑') : key('fwd');
    const more = issue === 'wind' ? l('Poco viento. Toma impulso desde la rampa.', 'Light wind. Get a running start from the ramp.')
      : issue === 'blocked' ? l('Paso bloqueado. Vuelve a la rampa.', 'Path blocked. Return to the ramp.')
      : a.state === 'layout' ? l('Levanta la vela y corre hasta pasar el borde.', 'Raise the wing and run off the edge.')
      : l('Sigue de frente hacia el mar. No saltes.', 'Keep going straight out to sea. No jump needed.');
    const parts = issue === 'blocked'
      ? [key('use'), l('Guardar la vela', 'Pack the wing')]
      : [l('Mantén', 'Hold'), forward, l('para correr', 'to run'), pad ? key('sprint') : l('· ' + name, '· ' + name), l('para acelerar', 'to sprint')];
    this.draw({ id: 'launch', parts, more, dur: 0 });
    cls(this.el, 'on', true);
    return true;
  }

  private calm = 0;
  /** room for a lesson: nothing on screen, some time since the last one, nobody after us */
  private get ready() { return !this.cur && this.gap <= 0 && !this.quiet(); }
  /** open = the HUD is up and nothing lies over it; calm = seconds of undisturbed play */
  update(s: HudState, dt: number, open: boolean, calm: number) {
    this.s = s; this.calm = s.wanted.level ? 0 : calm;
    if (this.cur?.id === 'cell' && (this.c.ui as any)?.phone?.isOpen) this.done('cell');
    if (open && s.ready && s.alive) {
      if (this.launch(s)) return;
      if (this.gap > 0 && !this.cur) this.gap -= dt;
      void (this.first(s, dt) || this.cur?.id !== 'healing' && this.hurt(s) || this.wheel(s, dt) || this.cell(s) || this.arms(s));
      if (this.cur && ((this.left -= dt) <= 0 || this.cur.until?.())) { this.cur = null; this.gap = 7; }
    }
    const on = open && !!this.cur;
    cls(this.el, 'on', on);
    if (!on) return;
    this.draw(this.cur!);
    if (this.cur!.bar) css(this.fill, 'transform', `scaleX(${this.cur!.bar().toFixed(3)})`);
  }
  private draw(x: Line) {
    const I = this.c.input, sig = x.id + I.lastDevice + x.parts.map(p => 'key' in p ? this.binds.codes(p.key)[0] : p.es).join() + (x.more?.es ?? '');
    if (sig === this.sig) return;
    this.sig = sig;
    fill(this.words, x.parts.map(p => 'key' in p ? glyph(this.binds, I, p.key) : bi(p)));
    fill(this.more, x.more ? bi(x.more) : null);
    cls(this.el, 'bar', !!x.bar);
  }
}
