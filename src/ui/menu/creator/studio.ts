/** The live model of the character creator: the real body of Maca, Teo or somebody of your own on the malecón, filmed by a camera that comes closer for what is being changed. */
import type { Actor, Ctx } from '../../../core/types';
import type { Who } from '../../../player/leads';
import { outfitOf, type Own, type Persona } from '../../../player/identity';
import { buildOf, leadOf, scaleOf, sexOf } from '../../../player/own';
import { makeLook } from '../../../actors/look';
import { TitleCam } from '../../../game/title';
/** Parque del Amor: where the body stands, from where it is filmed (the sun comes over the camera's shoulder) and the light of the hour */
export const SPOT = { x: -846, z: 590, yaw: -.62, tod: 16.4, day: undefined as number | undefined, weather: 'clear' };
export type Shot = 'cuerpo' | 'busto' | 'cara' | 'pies';
/** height of the centre of the picture and metres of height in it, for a body of 1.76 m */
const FRAME: Record<Shot, [number, number]> = { cuerpo: [.81, 2.36], busto: [1.34, .98], cara: [1.55, .56], pies: [.2, .92] };
/** bodies of own characters kept at hand: the one on show, its neighbours in the list and the last few */ const KEEP = 5;
/** m around the body that stay empty: the camera stands up to 6.5 m away */ const CLEAR = 10;
const FOV = 24 * Math.PI / 180, soft = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
export class Studio {
  who: Who | 'own' = 'maca'; shot: Shot = 'cuerpo'; /** the body turns, light and picture stay: 0 = towards the camera */ turn = .28; private turnV = .28; zoom = 1; private zoomV = 1; private y = FRAME.cuerpo[0]; private hgt = FRAME.cuerpo[1]; /** where in the picture the body stands, −1 … 1 */ side = .4;
  private bodies: Partial<Record<string, Actor>> = {}; private asked = new Set<string>(); private own: Own | null = null; /** the body in the picture; a new one takes its place when it can be seen */ private shown = ''; private recent: string[] = []; private floor = NaN; private give: (() => void) | null = null; private free: (() => void)[] = []; private alive = false; private moodT = 0; private t = 0; private last: Partial<Record<string, Persona>> = {};
  constructor(private c: Ctx, private onEnd: () => void) { }
  /** the body can be seen */
  get ready() { const b: any = this.bodies[this.shown]; return !!b && b.inst >= 0 && Number.isFinite(this.floor); }
  /** the body that was asked for */ get body() { return this.bodies[this.key] ?? null; }
  /** … is in the picture already */ get settled() { return this.shown === this.key && this.ready; }
  private get key(): string { return this.who === 'own' ? this.own?.body ?? '' : this.who; }
  async open(who: Who | 'own'): Promise<void> {
    const c = this.c, e: any = c.env; this.alive = true; this.who = who; this.give = TitleCam.now?.on ? TitleCam.now.lend(() => { this.give = null; this.end(); }) : null;
    e.timeScale = 0; if (SPOT.day !== undefined) e.setDate?.(SPOT.day); e.setTime(SPOT.tod); e.setWeather(SPOT.weather, 0, 99);
    const g = c.world?.groundY?.(SPOT.x, SPOT.z); this.floor = Number.isFinite(g) ? g! : NaN; this.cut(); (c.camera as any)?.script?.((_t: number, v: any) => { this.write(v); return this.alive; }); (c.camera as any)?.cut?.();
    const zone = (c.peds as any)?.block?.({ x: SPOT.x, z: SPOT.z, r: CLEAR }); if (zone) this.free.push(() => zone.remove?.());
    const at = [SPOT.x, Number.isFinite(this.floor) ? this.floor : 72, SPOT.z];
    await Promise.race([Promise.all([c.world?.whenReady?.(at, 60), c.buildings?.whenReady?.(at, 60)]).catch(() => { }), new Promise(r => setTimeout(r, 9000))]);
    if (!this.alive) return; const P: any = c.player; this.floor = P.floorAt(SPOT.x, (c.world?.groundY?.(SPOT.x, SPOT.z) ?? 71) + 1.5, SPOT.z); await this.want(this.key);
    /* the other one comes in the background, so that choosing them needs no wait */ if (this.alive) for (const w of ['maca', 'teo']) void this.want(w);
  }
  /** brings a body once; the other one stays hidden at the same place */
  private async want(w: string) {
    if (this.asked.has(w) || !Number.isFinite(this.floor)) return; this.asked.add(w); const P: any = this.c.player;
    try { const at = [SPOT.x, this.floor, SPOT.z], yaw = SPOT.yaw - this.turnV, a: any = w === 'maca' || w === 'teo' ? await P.makeBody(w, at, yaw) : (this.c.actors as any).spawnHuman({ model: w, sex: sexOf(w), role: 'lead', age: 'adult', seed: 77, pos: at, yaw, look: { scale: 1, build: null, skin: [1, 1, 1], hair: [1, 1, 1] } }); if (!this.alive) { P.removeBody(a); return; } a.kind = 'ped'; a.brain = 'creator'; a.gait.speed = 0; this.bodies[w] = a; a.setVisible?.(false); const p = this.last[w]; if (p) this.wear(w as Who, p); if (this.own?.body === w) this.fit(); this.swap(); }
    catch (e) { this.asked.delete(w); console.warn('[creator] body', e); }
  }
  show(w: Who | 'own') { this.who = w; void this.want(this.key); this.swap(); }
  /** the old body stays until the new one can be seen: browsing never shows an empty place */
  private swap() {
    const k = this.key, b: any = this.bodies[k]; if (!b || k === this.shown || b.inst < 0) return; const was: any = this.bodies[this.shown]; if (was) { b.yaw = was.yaw; b.lookAt = was.lookAt; was.setVisible?.(false); } this.shown = k; b.setVisible?.(true); this.c.gfx?.resetHistory?.();
    if (this.who !== 'own') return; this.recent = [k, ...this.recent.filter(x => x !== k)];
    for (const id of Object.keys(this.bodies)) if (id !== 'maca' && id !== 'teo' && !this.recent.slice(0, KEEP).includes(id) && !this.near2.includes(id)) this.drop(id);
  }
  private near2: string[] = [];
  private drop(id: string) { const b = this.bodies[id]; delete this.bodies[id]; this.asked.delete(id); this.recent = this.recent.filter(x => x !== id); if (b && !b.removed) (this.c.player as any).removeBody(b); }
  /** the own character: body, colours, height and build. `next`: bodies that will probably be asked for */
  dress(o: Own, next: string[] = []) { this.own = o; this.near2 = next; if (this.who === 'own') { void this.want(o.body); for (const id of next) void this.want(id); } this.fit(); this.swap(); }
  private fit() {
    const o = this.own, a: any = o && this.bodies[o.body]; if (!o || !a) return; const L = makeLook((this.c.actors as any).cast, a.av, 77, { scale: scaleOf(o.body, o.size), build: buildOf(o.build), skin: [1, 1, 1], hair: [1, 1, 1] }); a.scale = L.scale; a.look.build = L.build;
    (this.c.player as any).wardrobe.paint(a, leadOf(o.body), outfitOf(o), 0, 0, o);
  }
  /** the same painter as in the game: what is seen here is what walks through the city */
  wear(w: Who, p: Persona) { this.last[w] = p; const a = this.bodies[w]; if (a) (this.c.player as any).wardrobe.paint(a, w, outfitOf(p), 0, 0, p); }
  act(clip: string, mood = 'smile') { const a: any = this.body; if (!a) return; a.expression = mood; this.moodT = 2.6; if (!a.act) a.play?.({ clip, upper: true, fade: .3, weight: .8 }); }
  frame(s: Shot) { if (s !== this.shot) { this.shot = s; this.zoom = 1; } }
  spin(d: number) { this.turn += d; } near(d: number) { this.zoom = Math.max(.62, Math.min(1.45, this.zoom * Math.exp(d))); }
  private cut() { this.turnV = this.turn; this.zoomV = this.zoom; [this.y, this.hgt] = FRAME[this.shot]; }
  update(dt: number) {
    if (!this.alive) return; if (this.shown !== this.key) this.swap(); this.t += dt; const [y, H] = FRAME[this.shot]; this.turnV = soft(this.turnV, this.turn, 9, dt); this.zoomV = soft(this.zoomV, this.zoom, 9, dt); this.y = soft(this.y, y, 5, dt); this.hgt = soft(this.hgt, H, 5, dt);
    const a: any = this.bodies[this.shown]; if (a) { a.yaw = SPOT.yaw - this.turnV; const off = Math.atan2(Math.sin(this.turnV), Math.cos(this.turnV)), v = this.c.view.pos; a.lookAt = Math.abs(off) < 1.15 ? [v[0], v[1] + .02, v[2]] : null; if ((this.moodT -= dt) <= 0) a.expression = 'neutral'; }
    this.empty(); if ((this.floorT -= dt) <= 0) { this.floorT = .5; this.settle(); }
  }
  private floorT = 0;
  /** on a slow connection the pavement arrives after the body: both go to the real height as soon as it is known */
  private settle() {
    const c = this.c, P: any = c.player, g = c.world?.groundY?.(SPOT.x, SPOT.z); if (!Number.isFinite(g) || !Number.isFinite(this.floor)) return; const f = P.floorAt(SPOT.x, g! + 1.5, SPOT.z);
    if (!Number.isFinite(f) || Math.abs(f - g!) > 1.6 || Math.abs(f - this.floor) < .015) return; this.floor = f; for (const b of Object.values(this.bodies)) if (b) { b.pos[1] = f; (this.c.actors as any).moved?.(b); }
  }
  /** nobody else around the body and in front of the lens. The people system takes them away itself: a body that is only made invisible gets its simplified stand-in back at once */
  private empty() {
    const P: any = (this.c.peds as any)?.hub; for (const a of [...P?.sim?.all ?? []]) if (!a.dead && !a.keep && Math.hypot(a.x - SPOT.x, a.z - SPOT.z) < CLEAR) P.remove(a);
    for (const h of [...(this.c.actors as any)?.people ?? []]) if (h.brain !== 'creator' && h.brain !== 'peds' && h.kind !== 'player' && h.visible && Math.hypot(h.pos[0] - SPOT.x, h.pos[2] - SPOT.z) < CLEAR) { h.setVisible(false); this.free.push(() => { if (!h.removed) h.setVisible(true); }); }
  }
  private tall = NaN;
  private write(v: any) {
    const b: any = this.bodies[this.shown], tall = (b?.scale ?? 1) * (b?.av?.height ?? 1.762) / 1.762, k = this.tall = Number.isFinite(this.tall) ? this.tall + (tall - this.tall) * .2 : tall, d = this.hgt * k * this.zoomV / 2 / Math.tan(FOV / 2), a = SPOT.yaw + Math.sin(this.t * .23) * .012, y0 = Number.isFinite(this.floor) ? this.floor : 72, ty = y0 + this.y * k;
    const p = [SPOT.x + Math.sin(a) * d, ty + d * .035 + Math.sin(this.t * .31) * .004, SPOT.z + Math.cos(a) * d], cv = this.c.canvas, asp = cv.clientWidth / Math.max(1, cv.clientHeight) || 16 / 9;
    const g = this.c.world?.groundY?.(p[0], p[2]); if (Number.isFinite(g)) p[1] = Math.max(p[1], g! + .12);
    /* the body stands beside the panel: the lens turns away by that angle */ const yaw = a + Math.PI + Math.atan(this.side * Math.tan(FOV / 2) * asp), pit = Math.atan2(ty - p[1], d), c = Math.cos(pit);
    for (let i = 0; i < 3; i++) v.pos[i] = p[i]; v.fwd[0] = Math.sin(yaw) * c; v.fwd[1] = Math.sin(pit); v.fwd[2] = Math.cos(yaw) * c; v.fov = FOV; v.up = undefined;
  }
  /** back to the title, or the game begins (then the title camera calls it) */
  close() { const g = this.give; this.give = null; this.end(); g?.(); }
  private end() { if (!this.alive) return; this.alive = false; const P: any = this.c.player; for (const b of Object.values(this.bodies)) if (b && !b.removed) P.removeBody(b); this.bodies = {}; this.shown = ''; this.asked.clear(); for (const f of this.free.splice(0)) f(); this.onEnd(); }
}
