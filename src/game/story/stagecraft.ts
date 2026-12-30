// Things several missions put on the same stages: the gate in the cliff with its trucks, signs of Grupo Farallón, painted boards.
import type { Scr } from '../script'; import type { Body } from '../cast'; import type { V3Like } from '../../core/types'; import type { P3, L } from '../types'; import type { PropHandle } from '../props'; import { Path, ahead, d2, d3, floorAt } from '../util'; import { clamp } from '../../core/math'; import type { Game } from '../game'; import { lathe } from '../dressing'; import { thing } from '../acts/shapes'; import { at as stand } from './sets';
type C2 = OffscreenCanvasRenderingContext2D;
/** the company's mark: three wave-cut steps and a thin line. Original */
export function farallonMark(c: C2, x: number, y: number, s: number, col: string) { c.fillStyle = col; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(x + i * s * .34, y + s); c.lineTo(x + i * s * .34, y + s * (.62 - i * .26)); c.lineTo(x + (i + 1) * s * .34 - s * .05, y + s * (.5 - i * .26)); c.lineTo(x + (i + 1) * s * .34 - s * .05, y + s); c.fill(); } c.fillRect(x, y + s * 1.08, s * 1.0, s * .05); }
/** site board: OBRAS DE DRENAJE */
export const siteBoard = (title = 'OBRAS DE DRENAJE', sub = 'Disculpe las molestias. Trabajamos para usted.') => (c: C2, w: number, h: number) => { c.fillStyle = '#e8e4d8'; c.fillRect(0, 0, w, h); c.fillStyle = '#12353a'; c.fillRect(0, 0, w, h * .2); c.fillRect(0, h * .93, w, h * .07); farallonMark(c, w * .05, h * .035, h * .12, '#e8e4d8'); c.fillStyle = '#e8e4d8'; c.textBaseline = 'middle'; c.font = `600 condensed ${h * .1}px "Garua Text",sans-serif`; c.fillText('GRUPO FARALLÓN', w * .05 + h * .2, h * .105); c.fillStyle = '#16282b'; c.font = `800 condensed ${h * .21}px "Garua Text",sans-serif`; let s = h * .21; while (c.measureText(title).width > w * .88 && s > 8) { s *= .94; c.font = `800 condensed ${s}px "Garua Text",sans-serif`; } c.fillText(title, w * .05, h * .42); c.font = `500 condensed ${h * .085}px "Garua Text",sans-serif`; c.fillText(sub, w * .05, h * .64); c.fillStyle = '#7b2d1d'; c.fillText('PROHIBIDO EL INGRESO', w * .05, h * .8); c.fillStyle = 'rgba(70,52,30,.16)'; for (let i = 0; i < 26; i++) c.fillRect((i * 97) % w, h * .1 + ((i * 53) % h) * .6, 1 + (i % 3), h * (.08 + (i % 5) * .04)); };
/** free-standing board on two posts */
export function board(m: Scr, p: V3Like, yaw: number, w = 1.6, h = 1.05, paint = siteBoard(), up = 1.35) { m.sheet([p[0], p[1] + up, p[2]], yaw, w, h, paint, { kind: 'panel', res: 260, dist: 140 }); }
export interface GateSet { mouth: P3; out: number; real: boolean; trucks: any[]; men: Body[] }
/** the gate at the foot of the cliff: two water trucks, a board, lamps, men */
export function drain(m: Scr, o: { trucks?: number; men?: { id: string; f: number; r: number; yaw?: number; key?: string }[]; lamp?: boolean } = {}): GateSet {
  const g = m.g, q = stand(g, 'tunnel', 'mouth'), out = -.927, y0 = q.p, lane = -2.48, trucks: any[] = []; const at = (f: number, r: number): P3 => { const p = ahead(y0, out, f, r); p[1] = floorAt(g.ctx, p[0], p[2], y0[1] + 1); return p; };
  for (let i = 0; i < (o.trucks ?? 0); i++) trucks.push(m.vehicle('truck' + i, 'truck_carguero', at(9.5, i ? -7.5 : 6), lane, { mode: 'parked', paint: [.55, .57, .55], plate: i ? 'C4F-917' : 'C4F-913', locked: true, variant: 'tank' })); board(m, at(5.5, 3.4), out, 1.7, 1.1); m.prop('construction_fence', at(6.2, 5.6), out); m.prop('construction_fence', at(6.2, -5.6), out); if (o.lamp !== false) { m.prop('ph:floodlight_tripod', at(7, -3.6), out + Math.PI); }
  const men = (o.men ?? []).map((k, i) => m.npc(k.key ?? `man${i}`, k.id, at(k.f, k.r), out + (k.yaw ?? 0))); return { mouth: y0, out, real: q.real, trucks, men };
}

/** a ride in a lift: follow the passenger while the cabin moves. Works between any two places */
export async function elevator(m: Scr, a: { p: P3; yaw: number }, b: { p: P3; yaw: number }, o: { label?: { es: string; en: string }; goal?: { es: string; en: string }; secs?: number; mid?(s: Scr): Promise<any>; call?: boolean } = {}): Promise<void> {
  if (o.call !== false) await m.use(a.p, o.label ?? { es: 'Llamar al ascensor', en: 'Call the lift' }, { r: 2, icon: 'door', goal: o.goal, clip: 'press_button' }); m.sfx('elevator_ding', a.p); m.sfx('elevator_door_open', a.p, { delay: .35 });
  // Match the passenger across the two floors on the bell. The landing
  // can keep streaming after the player has moved. Give it its own camera
  // immediately, otherwise the lobby angle looks up through the floor.
  let arrival: Promise<void> | undefined;
  const arrive = () => arrival ??= (async () => {
    const rooms = m.ctx.interiors;
    if (rooms?.at?.(b.p)) rooms.prepareLanding?.(b.p);
    const placed = m.place(b.p, b.yaw, { fade: false });
    m.shot(m.cine.single(m.me, null, { dur: 1.3 }));
    await placed;
    m.sfx('elevator_ding', b.p);
    m.sfx('elevator_door_open', b.p, { delay: .3 });
  })();
  await m.scene('lift', async s => {
    // The button can be reached from two metres away. Frame the passenger
    // from the lobby instead of pushing a fixed rail through the lift wall.
    const facing = m.me.yaw ?? a.yaw;
    s.shot({ from: ahead(m.pos, facing, 2.37, -1.04, 1.24), to: ahead(m.pos, facing, 2.18, -.88, 1.31),
      look: m.me, focus: m.me, fov: 42, dur: 1.35, hand: .25 });
    await s.wait(1.1);
    m.sfx('elevator_door_close', undefined, { gain: .7 });
    const h: any = m.sfx('elevator_move_loop', undefined, { loop: true, gain: .55, delay: .5 });
    let moving = true;
    const stop = s.f.defer(() => { if (moving) h?.stop?.(.3); moving = false; });
    s.shot(s.cine.single(m.me, null, { close: true, dur: o.secs ?? 2.2 }));
    await o.mid?.(s);
    await s.wait(o.secs ?? 2.2);
    stop();
    await arrive();
    await s.wait(.9);
  }, { end: arrive });
}

/** the power goes: lamps, windows, traffic lights. Returns the switch that brings it back */
export function blackout(m: Scr, p: V3Like, r: number): () => void { const c = m.ctx, N: any = c.nav, at = [p[0], p[1], p[2]]; const set = (on: boolean) => { try { N?.power?.(at, r, on ? 1 : 0); } catch { } c.events.emit('blackout' as any, { pos: at, r, on }); }; set(true); let back = false; const h = () => { if (!back) { back = true; set(false); } }; m.f.defer(h); return h; }
/** the ground speaks. k .15 a shiver · .5 cups fall · 1 run */
export function tremor(m: Scr, k: number, o: { at?: V3Like; r?: number; lamps?: boolean } = {}) {
  const c = m.ctx, p = o.at ?? m.pos, fx: any = c.fx, R = o.r ?? 15, seed = Math.round(m.g.time * 7); (c.camera as any)?.shake?.(.2 + k * .55, .9 + k * 2.8); m.sfx('building_groan', p, { gain: .45 + k * .55, pitch: .62 }); m.sfx('pebble_drag', p, { gain: .3 + .5 * k, delay: .12 }); if (k > .45) m.sfx('rubble_slide', ahead(p, -1.1, 24), { gain: k, delay: .5, pitch: .8 });
  for (let i = 0, n = Math.round(3 + k * 10); i < n; i++) { const a = i * 2.4 + seed, d = R * Math.sqrt((i + .5) / n), q = [p[0] + Math.sin(a) * d, 0, p[2] + Math.cos(a) * d]; q[1] = floorAt(c, q[0], q[2], p[1] + .5); m.g.after(.05 + i * .09, () => { try { fx?.burst?.('dust_impact', q, { scale: .5 + k, dir: [0, 1, 0] }); } catch { } }); } if (o.lamps) m.g.after(.12 + k * .4, blackout(m, p, 60)); c.events.emit('tremor' as any, { k, pos: [p[0], p[1], p[2]] });
}
/** a crack that runs over the ground along some points in `dur` seconds */
export function crackLine(m: Scr, pts: V3Like[], dur = 6, size = 2.3) { const P = new Path(pts), n = Math.max(2, Math.round(P.len / (size * .7))), fx: any = m.ctx.fx; for (let i = 0; i <= n; i++) { const s = P.len * i / n; m.g.after(dur * i / n, () => { if (!m.f.alive) return; const q = P.at(s); q[1] = floorAt(m.ctx, q[0], q[2], q[1] + .6); try { fx?.decal?.('crack', q, [0, 1, 0], size * (.85 + (i * 37 % 10) / 28), { rot: P.yaw(s) + (i % 2 ? .5 : -.4), life: 2400, grow: .7 }); fx?.burst?.('dust_impact', q, { scale: .4 }); } catch { } if (i % 4 === 0) m.sfx('concrete_crumble', q, { gain: .5, pitch: 1.1 }); }); } }
/** a piece of the cliff comes down: falls, hops, rolls out and stays. The path is fixed, so a driver can read it */
export function boulder(m: Scr, from: V3Like, to: V3Like, o: { t?: number; model?: string; scale?: number; spin?: number; onHit?(): void } = {}): { landed: boolean } {
  const c = m.ctx, fx: any = c.fx, K = o.scale ?? 1, st = { landed: false }, h = m.prop(o.model ?? 'ph:boulder_a', from, (from[0] * 7) % 6, { own: true, moving: true, solid: false, scale: K, keep: true }).ref as PropHandle; const T1 = o.t ?? Math.sqrt(Math.max(.2, (from[1] - to[1]) * 2 / 9.81)), T2 = .52, T3 = .5, y1 = to[1], w = o.spin ?? 3.1, yaw = h.yaw; let t = 0, k = 0; const boom = (q: number[], g: number) => { try { fx?.burst?.('dust_collapse', q, { scale: .55 * K * g }); fx?.burst?.('concrete_chips', q, { scale: 1.2 * K }); fx?.burst?.('soil', q, { scale: 1.4 * K }); fx?.decal?.('crack', [q[0], y1, q[2]], [0, 1, 0], 2.2 * K, { life: 900 }); } catch { } m.sfx(g > .8 ? 'hit_concrete' : 'concrete_crumble', q, { gain: 1.2 * g, pitch: .5 }); if (g > .8) m.sfx('debris_fall', q, { gain: .9, pitch: .75 }); const d = d3(q, m.pos); (c.camera as any)?.shake?.(clamp(.75 - d / 70, 0, .75) * g, .5); };
  const at = (u: number) => [from[0] + (to[0] - from[0]) * u, y1, from[2] + (to[2] - from[2]) * u]; m.f.every(dt => { t += dt; if (t < T1) { const u = t / T1, q = at(u * .72); q[1] = from[1] + (y1 - from[1]) * u * u; h.move(q, yaw, w * t, w * .6 * t); return; } if (k === 0) { k = 1; st.landed = true; boom(at(.72), 1); o.onHit?.(); } if (t < T1 + T2) { const u = (t - T1) / T2, q = at(.72 + .2 * u); q[1] = y1 + 4 * u * (1 - u) * .95 * K; h.move(q, yaw, w * t, w * .6 * T1); return; } if (k === 1) { k = 2; boom(at(.92), .5); } if (t < T1 + T2 + T3) { const u = (t - T1 - T2) / T3, e = 1 - (1 - u) * (1 - u); h.move(at(.92 + .08 * e), yaw, w * (T1 + T2) + e * .7, w * .6 * T1); return; } const pt = w * (T1 + T2) + .7, rl = w * .6 * T1; h.move([to[0], y1, to[2]], yaw, pt, rl); try { const r = .62 * K; const b = c.physics?.add({ shape: { type: 'sphere', r } as any, pos: [to[0], y1 + r * .7, to[2]], quat: [0, 0, 0, 1], motion: 'static', layer: 1, surface: 7 } as any); if (b !== undefined) m.f.defer(() => { try { c.physics?.remove(b as number); } catch { } }); } catch { } return false; }); return st;
}
/** something comes after the player along a way: the ceiling with its dust, or the water. When it arrives, that was it */
export function front(m: Scr, P: Path, o: { kind: 'dust' | 'water'; s?: number; speed: [number, number]; far?: number; caught: L; until?: () => boolean }): { s: number; gap: number } {
  const st = { s: o.s ?? 0, gap: 99 }, c = m.ctx, fx: any = c.fx;
  let hint = -1, puff = 0, snd = 0, i = 0;
  m.f.every(dt => {
    if (o.until?.()) return false;
    const me = P.near(m.pos, hint, 60);
    hint = me.s; st.gap = me.s - st.s;
    const k = clamp(st.gap / (o.far ?? 30), 0, 1.6);
    const speed = o.speed[0] + (o.speed[1] - o.speed[0]) * k;
    st.s += speed * dt;
    if ((puff -= dt) <= 0) {
      // The broadest part of the plume trails the leading edge. Keep it
      // behind the chase camera and never let particles outrun the wave.
      puff = .11; i++;
      const at = Math.min(st.s - 1.5, me.s - 8.5);
      const q = P.at(at), y = P.yaw(at), side = ((i * 7) % 5 - 2) * .75;
      const x = Math.sin(y), z = Math.cos(y), v = Math.min(speed * .62, 7);
      q[0] -= z * side; q[2] += x * side;
      try {
        if (o.kind === 'dust') {
          fx?.burst?.(i % 3 ? 'dust_wall' : 'dust_collapse', [q[0], q[1] + 1.6, q[2]], { dir: [x, .15, z], scale: 1, vel: [x*v, 0, z*v] });
          if (i % 5 === 0) fx?.burst?.('concrete_chips', [q[0], q[1] + 3, q[2]], { dir: [0, -1, 0], scale: 1.6 });
        } else {
          fx?.burst?.(i % 2 ? 'water_splash_l' : 'spray_wave', [q[0], q[1] + .5, q[2]], { dir: [x, .5, z], scale: 1.1, color: [.42, .34, .24], vel: [x*v, 1, z*v] });
          fx?.burst?.('foam', q, { scale: 1.5, color: [.5, .42, .32] });
        }
      } catch { }
    }
    if ((snd -= dt) <= 0) {
      snd = .8;
      m.sfx(o.kind === 'dust' ? 'rubble_slide' : 'splash_big', P.at(st.s), { gain: 1.1, pitch: .7 + (i % 5) * .05 });
      (c.camera as any)?.shake?.(clamp(.5 - st.gap / 60, .05, .5), .6);
    }
    if (st.gap < 1.2) { m.fail(o.caught); return false; }
  });
  return st;
}
/** A patch of ground for the actors and the lens. Small closed areas are
 * solid to the crowd: passers-by, people on their way out under orders and
 * the places a gathering hands out all go round it. Lay it before m.crowd().
 * Returns the release; it never outlives the stage. */
export function keepClear(m: Scr, at: V3Like, r = 4.2): () => void {
  const peds: any = m.ctx.peds, area = peds?.block?.({ x: at[0], z: at[2], r: Math.min(r, 6.5) });
  let on = true;
  const free = () => { if (on) { on = false; area?.remove(); } };
  m.f.defer(free);
  return free;
}
/** Have a room built by the time the player gets there. Asking for it on the
 * doorstep can take longer than a scene waits, and it then plays outside. */
export function roomAhead(m: Scr, bldg: string, level: number, door: V3Like, within = 380) {
  const I: any = m.ctx.interiors;
  if (!I?.ensure) return;
  m.side('room ahead', async s => {
    await s.until(() => d2(m.pos, door) < within, 'near the door');
    try { await I.ensure(bldg, [level], 240); } catch (e) { console.warn('[game] room', bldg, level, e); }
  });
}
/** The story brings its own people into this shop or surgery. Its ordinary
 * staff and customers would stand on the same marks behind and at the counter. */
export function castOnly(m: Scr, bldg: string, level: number, room: unknown) {
  const c: any = m.ctx, id = (x: any) => typeof x === 'object' && x ? x.id : x;
  let unit: any;
  try { unit = c.interiors?.units?.(bldg)?.find((u: any) => u.level === level && u.rooms?.some((x: any) => id(x) === id(room))); } catch { }
  const free = c.peds?.reserve?.(bldg, level, unit?.id);
  if (free) m.f.defer(free);
}
/** the lead pushes a cart (vendor side -z towards them) until it stands at `to` */
export async function pushCart(m: Scr, h: PropHandle, to: V3Like, o: { goal?: L; label?: L; r?: number; bark?: string; reach?: number } = {}): Promise<void> {
  const c = m.ctx, P: any = c.player, dist = o.reach ?? 1.02; let on = true, step = '', roll: any = null, q = h.pos.slice(); P?.inventory?.carry?.(null); const f = m.f; f.defer(() => { on = false; m.me.stop?.(undefined, .3); roll?.stop?.(.2); }); f.every(dt => { if (!on) return false; if (m.inScene || m.car) return; P?.foot?.slow?.(.4, .2); const y = m.me.yaw ?? 0, w = ahead(m.pos, y, dist); w[1] = floorAt(c, w[0], w[2], m.pos[1] + .5); const e = 1 - Math.exp(-dt * 18); q = [q[0] + (w[0] - q[0]) * e, q[1] + (w[1] - q[1]) * e, q[2] + (w[2] - q[2]) * e]; h.move(q, y); const go = m.speed > .22 ? 'push_cart_walk' : 'push_cart_idle'; if (go !== step) { step = go; m.me.play({ clip: go, loop: true, upper: true, fade: .25 }); if (go === 'push_cart_walk') roll ??= m.sfx('skate_roll', q, { loop: true, gain: .5, follow: m.me }); else { roll?.stop?.(.2); roll = null; } } if (o.bark) m.bark(o.bark, 13); });
  await m.goTo(to, { r: o.r ?? 2.4, by: 'foot', h: 4, goal: o.goal, label: o.label }); on = false; m.me.stop?.(undefined, .3); if (d2(h.pos, to) > 6) h.move([to[0], floorAt(c, to[0], to[2], to[1] + .5), to[2]]);
}
/** something in somebody's hand; gone with the stage */
export function hold(m: Scr, b: Body, model: string | any, o: { bone?: string; pos?: number[]; quat?: number[]; scale?: number } = {}): { remove(): void } { let h: any = null; try { h = (b.a as any).attach?.(model, o.bone ?? 'grip_r', o.pos, o.quat, o.scale); } catch (e) { console.warn('[game] attach', model, e); } const r = { remove: () => { try { h?.remove?.(); } catch { } h = null; } }; m.f.defer(r.remove); return r; }
/** A small lamp for a place of the story that has none, or for a face with the
 * light behind it. `k` is its strength: 5 fills a shadow at night, 14 lights a desk, 300 a face with headlights in
 * the fog behind it. Returns the switch: a lamp that strong is for one shot. */
export function lamp(m: Scr, pos: P3, k: number, range = 6.2): () => void {
  const L: any = m.ctx.gfx?.lights;
  const l = L?.add?.({ pos: [pos[0], pos[1], pos[2]], color: [k, k * .9, k * .78], range, radius: .4, importance: 3, shadow: false }, true);
  let on = !!l; const off = () => { if (on) { on = false; try { L.remove(l); } catch { } } };
  m.f.defer(off); return off;
}

/** the lens and the wattage of the lamps somebody carries to a place, from the model's own data: candela, colour, where the light leaves the model */
const CARRIED = {
  flood: { model: 'ph:floodlight_tripod', heads: [[.2425, 1.571, .27], [-.1573, 1.571, .27]], color: [3760, 2350, 1460], range: 26 },
  lantern: { model: 'ph:lantern_brass', heads: [[0, .13, 0]], color: [16, 10, 5.2], range: 9 },
  desk: { model: 'ph:table_lamp', heads: [[.0085, .69, -.1864]], color: [46, 31, 18], range: 9 },
} as const;
/** A lamp that belongs to the scene, burning: only the lamps of the city are lit by the city, one that a chapter puts down stays dark.
 *  yaw = where a floodlight looks, k = how far it is turned up */
export function carried(m: Scr, kind: keyof typeof CARRIED, pos: P3, yaw: number, k = 1): () => void {
  const D = CARRIED[kind], g = m.g, gfx: any = g.ctx.gfx, L = gfx?.lights, spot = kind === 'flood', s = Math.sin(yaw), c = Math.cos(yaw), off: (() => void)[] = [];
  const body = m.prop(D.model, pos, yaw, spot ? { own: true } : { own: true, solid: false }); off.push(() => body?.remove?.());
  for (const h of D.heads) {
    const at = [pos[0] + h[0] * c + h[2] * s, pos[1] + h[1], pos[2] - h[0] * s + h[2] * c];
    const l = L?.add?.({ pos: at, color: D.color.map(v => v * k), range: D.range, radius: spot ? .1 : .03, importance: 3, shadow: spot, ...(kind === 'desk' ? {} : spot ? { spot: true, dir: [s * .993, -.119, c * .993], inner: .38, outer: .74, road: false } : { flicker: true }) }, true);
    if (l) off.push(() => L.remove(l));
    if (kind === 'lantern') { const f = thing(g, flame(g), at); off.push(() => f.remove()); }
  }
  let on = true; const out = () => { if (!on) return; on = false; for (const f of off) f(); };
  m.f.defer(out); return out;
}
let fire: any = null;
/** the flame behind the glass of a lantern */
const flame = (g: Game) => { const gfx: any = g.ctx.gfx; if (fire || !gfx?.scene?.registerModel) return fire; const mat = gfx.mats.define({ name: 'game/lantern_flame', baseColor: [1, .5, .12, 1], roughness: .8, metalness: 0, shading: 'emissive', emissive: [3400, 1500, 330] }); return fire = gfx.scene.registerModel('game/lantern_flame', [[lathe([[.0005, -.018], [.008, -.010], [.0095, -.002], [.006, .012], [.0005, .030]], 12, mat)]], [120]); };
