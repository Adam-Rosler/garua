import type { Sign } from '../../gfx/signs';
import type { Ctx, Interaction, V3Like } from '../../core/types'; import { LAYER, PS } from '../../core/types'; import type { ModelHandle } from '../../gfx/scene'; import type { Door, Doors } from './doors';
/** Description of a lift in public/data/landmarks.json (anim, kind 'lift'): car origin = middle of its floor, opening towards local +Z */
export interface LiftDef { node: string; pos: number[]; yaw: number; stops: { id: string; y: number; name?: { es: string; en: string }; detail?: { es: string; en: string } }[]; speed: number; doors: Record<string, string[]> }
const yq = (a: number) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)], NAMES: Record<string, { es: string; en: string }> = { pb: { es: 'Planta baja', en: 'Ground floor' }, sotano: { es: 'Sótano', en: 'Basement' }, azotea: { es: 'Azotea', en: 'Roof' } }, ACC = .9;
const floorName = (s: LiftDef['stops'][0]) => s.name ?? NAMES[s.id] ?? (/^p\d+$/.test(s.id) ? { es: 'Piso ' + s.id.slice(1), en: 'Floor ' + s.id.slice(1) } : { es: s.id, en: s.id });
/** A real lift: the car is a moving body that carries whoever stands in it, landing doors open only where the car is. */
export class Lift {
  id: string; /** floor of the car above the origin of the landmark */ y: number; v = 0; at = 0; state: 'idle' | 'closing' | 'moving' | 'opening' = 'idle'; private to = -1; private queue: number[] = []; private t = 0; private hold = 0; private body = 0; private inst = -1; private base: number[]; private yaw: number; private acts: Interaction[] = []; private hum: any = null; private light: any = null; half: number[]; private c: number; private s: number;
  private choosing = false;
  private indicators: Sign[] = [];
  private carIndicator?: Sign;
  private shown = 0;
  private direction = 0;
  private panels: { body: number; inst: number; side: number; width: number; height: number; stroke: number }[] = [];
  private panelOpen = 0;
  private panelY = 0;
  constructor(private ctx: Ctx, private D: Doors, public place: string, public def: LiftDef, w: (p: V3Like) => number[], yaw: number, h: ModelHandle | null, size: { min: number[]; max: number[] }) {
    this.id = place + '/' + def.node; this.y = def.stops[0].y; this.yaw = yaw + def.yaw; this.c = Math.cos(this.yaw); this.s = Math.sin(this.yaw); this.base = w([def.pos[0], def.pos[1], def.pos[2]]); const hx = Math.max(.5, (size.max[0] - size.min[0]) / 2), hz = Math.max(.5, (size.max[2] - size.min[2]) / 2), H = Math.max(2, size.max[1]); this.half = [hx, H, hz];
    if (h) this.inst = ctx.gfx.scene.addInstance(h, { pos: this.pos(), quat: yq(this.yaw), dynamic: true, light: [0, .55, 1, 0] }); this.light = ctx.gfx.lights.add({ pos: this.at3(0, H - .12, 0), color: [150, 142, 125], range: 3.6, spot: true, dir: [0, -1, 0], inner: .9, outer: 1.4, radius: .15, night: false, importance: .7, shadow: false } as any); this.light.dynamic = true;
    const P = ctx.physics; if (P) { const b = (x: number, y: number, z: number, a: number, q: number, e: number, surface: number) => ({ shape: { type: 'box' as const, half: [a, q, e] }, pos: [x, y, z], surface }); this.body = P.add({ motion: 'kinematic', layer: LAYER.world, pos: this.pos(), quat: yq(this.yaw), surface: PS.metal, user: { lift: this }, shape: { type: 'compound', parts: [b(0, -.05, 0, hx, .05, hz, PS.tile), b(0, H + .02, 0, hx, .03, hz, PS.metal), b(0, H / 2, -hz + .015, hx, H / 2, .02, PS.metal), b(-hx + .015, H / 2, 0, .02, H / 2, hz, PS.metal), b(hx - .015, H / 2, 0, .02, H / 2, hz, PS.metal)] } } as any); if (this.inst >= 0) P.bindInst?.(this.body, this.inst, 1, [0, 0, 0]); }
    const tower = place === 'farallon_tower';
    const add = (a: Interaction & { noLook?: boolean }) => this.acts.push(ctx.ents.addInteraction(a));
    def.stops.forEach((s, i) => add({
      pos: this.world(tower ? .18 : hx - .1, s.y + 1.1, hz + .35),
      radius: 1.5, label: { es: 'Llamar al ascensor', en: 'Call the lift' }, priority: 1,
      enabled: () => {
        if (this.inside(ctx.player?.pos)) return false;
        if (!tower) return this.at !== i || this.state === 'moving';
        if (this.storyRide() || i === this.to || this.queue.includes(i)) return false;
        // A parked car with its doors shut still needs a working call button.
        return this.at !== i || this.state === 'moving' ||
          this.state === 'idle' && this.leaves(i).every(d => d.open < .02);
      },
      action: () => { this.press(this.world(hx, s.y + 1.1, hz + .1)); this.call(i); },
    }));
    if (tower) {
      this.cabinDoors();
      this.displays();
      // The 1.5 m cabin is too small to require a turn towards the control
      // panel. Keep the prompt usable at every heading once entirely inside.
      add({
        pos: () => ctx.player?.pos ?? this.pos(), radius: 1.6, noLook: true,
        label: { es: 'Elegir piso', en: 'Choose floor' }, priority: 1,
        enabled: () => this.readyToChoose() && !this.choosing,
        action: () => { void this.choose(); },
      });
    } else def.stops.forEach((s, i) => add({
      pos: () => this.at3(hx * .6, 1.1, hz * .35), radius: 1.6, label: floorName(s), priority: 2,
      enabled: () => this.state !== 'moving' && this.next() === i && this.inside(ctx.player?.pos),
      action: () => { this.press(this.at3(hx * .6, 1.1, hz * .35)); this.go(i); },
    }));
    for (const [k, l] of Object.entries(def.doors)) if (k === def.stops[0].id) for (const d of l) this.door(d)?.snap(0);
  }
  /** The card-swipe interaction and the ride in Piso quince belong to the mission. */
  private storyRide() { return this.ctx.game?.mission?.id === 'm13'; }
  private readyToChoose() {
    const p = this.ctx.player?.pos;
    if (!p || this.storyRide() || !this.acts.length || this.queue.length ||
        this.state !== 'idle' && this.state !== 'opening' || !this.inside(p)) return false;
    // Do not accept a destination while the passenger is blocking the doors.
    const z = (p[0] - this.base[0]) * this.s + (p[2] - this.base[2]) * this.c;
    return z < this.half[2] - .41;
  }
  private async choose() {
    const ui = this.ctx.ui, ent = this.ctx.player?.ent;
    if (!ui?.choose || !ent || this.choosing || !this.readyToChoose()) return;
    this.choosing = true;
    try {
      this.press(this.at3(this.half[0] * .6, 1.1, this.half[2] * .35));
      const open = this.state === 'opening' || this.leaves(this.at).some(d => d.open > .02);
      const items = this.def.stops.map((s, i) => ({
        ...floorName(s), detail: s.detail && ui.lang(s.detail.es, s.detail.en),
        disabled: i === this.at && open,
      })).reverse();
      let selection: number;
      try { selection = await ui.choose(ui.lang('Ascensor', 'Lift'), items); }
      catch { return; } // The old screen may be disposed during a load.
      if (!Number.isInteger(selection) || !items[selection] || items[selection].disabled ||
          this.ctx.ui !== ui || ent !== this.ctx.player?.ent || !this.readyToChoose()) return;
      this.go(items.length - 1 - selection);
    } finally { this.choosing = false; }
  }
  /** The dark inset above each landing and the panel in the car show the
   * passing floor. The sign atlas only paints them near the active camera. */
  private displays() {
    const atlas = this.ctx.signs;
    if (!atlas) return;
    const paint = (g: OffscreenCanvasRenderingContext2D, w: number, h: number) => {
      g.fillStyle = '#100F0D';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#FFAC57';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `bold ${Math.round(h * .88)}px monospace`;
      const digits = this.shown ? String(this.shown).padStart(2, '0') : 'PB';
      g.fillText(digits, w * (this.direction ? .60 : .50), h * .53);
      if (!this.direction) return;
      const mid = w * .24, d = this.direction * h * .28;
      g.beginPath();
      g.moveTo(mid, h * .5 - d);
      g.lineTo(mid - h * .24, h * .5 + d);
      g.lineTo(mid + h * .24, h * .5 + d);
      g.fill();
    };
    const panel = (pos: number[], w: number, h: number, dynamic = false) => atlas.add({
      pos, quat: yq(this.yaw), w, h, dynamic, paint, kind: 'screen',
      res: 540, dist: 10, light: [0, 0, .24, 0],
    });
    this.indicators = this.def.stops.map(q => panel(this.world(0, q.y + 2.605, 1.04), .34, .10));
    this.carIndicator = panel(this.at3(0, 1.84, -.735), .45, .145, true);
  }
  private updateDisplays() {
    if (!this.carIndicator) return;
    const atlas = this.ctx.signs;
    atlas.move(this.carIndicator, this.at3(0, 1.84, -.735), yq(this.yaw));
    const direction = Math.sign(this.v);
    let shown = this.at;
    const stops = this.def.stops;
    for (let j = 0; j < stops.length; j++) {
      if (Math.abs(stops[j].y - this.y) < Math.abs(stops[shown].y - this.y)) shown = j;
    }
    if (this.shown === shown && this.direction === direction) return;
    this.shown = shown;
    this.direction = direction;
    for (const sign of this.indicators) atlas.touch(sign);
    atlas.touch(this.carIndicator);
  }
  /** The landing doors stay at their stops. The matching inner pair travels
   * with the car so passengers cannot catch their feet on a passing sill. */
  private cabinDoors() {
    const { physics: P, gfx } = this.ctx;
    this.panelY = this.y;
    for (const d of this.leaves(0)) {
      const { w: width, h: height, open: stroke, model } = d.def;
      const side = d.def.hinge === 'left' ? -1 : 1;
      const z = this.half[2] - .025, quat = yq(this.yaw);
      const h = model && gfx.scene.model('lm:' + this.place + ':door:' + model);
      const inst = h ? gfx.scene.addInstance(h, {
        pos: this.at3(side * width, 0, z), quat, dynamic: true, light: [.02, .72, 1, .01],
      }) : -1;
      const body = P?.add({
        motion: 'kinematic', layer: LAYER.world, surface: PS.metal, quat,
        pos: this.at3(side * width / 2, height / 2, z),
        shape: { type: 'box', half: [width / 2, height / 2, .02] },
      }) ?? 0;
      if (body && inst >= 0) P!.bindInst?.(body, inst, 1, [side * width / 2, -height / 2, 0]);
      this.panels.push({ body, inst, side, width, height, stroke });
    }
  }
  private slide(dt: number, open: number) {
    if (!this.panels.length || this.panelOpen === open && this.panelY === this.y) return;
    this.panelOpen = open;
    this.panelY = this.y;
    const z = this.half[2] - .025, quat = yq(this.yaw);
    for (const { side, width, height, stroke, body, inst } of this.panels) {
      const x = side * (width / 2 + stroke * open);
      if (body) this.ctx.physics!.moveKinematic(body, this.at3(x, height / 2, z), quat, dt);
      else if (inst >= 0) this.ctx.gfx.scene.setTransform(inst, this.at3(x + side * width / 2, 0, z), quat, 1);
    }
  }
  /** Re-enter at a permanent landing if the saved position moves with the car. */
  safeLanding(p: V3Like): number[] | null {
    if (this.place !== 'farallon_tower' || !this.inside(p)) return null;
    const stop = this.def.stops.reduce((a, b) => Math.abs(a.y - this.y) < Math.abs(b.y - this.y) ? a : b);
    return this.world(0, stop.y + .015, this.half[2] + .98);
  }
  private door(id: string): Door | null { return this.D.all.find(d => d.id === this.place + '/' + id) ?? null; }
  private leaves(i: number): Door[] { return (this.def.doors[this.def.stops[i].id] ?? []).map(d => this.door(d)).filter(Boolean) as Door[]; }
  /** floor that the button in the car offers */
  private next() { const n = this.def.stops.length; return (this.at + 1) % n; }
  private pos(): number[] { return [this.base[0], this.base[1] + this.y - this.def.pos[1], this.base[2]]; }
  private at3(x: number, y: number, z: number) { return [this.base[0] + x * this.c + z * this.s, this.base[1] + this.y - this.def.pos[1] + y, this.base[2] - x * this.s + z * this.c]; }
  private world(x: number, y: number, z: number) { return [this.base[0] + x * this.c + z * this.s, this.base[1] - this.def.pos[1] + y, this.base[2] - x * this.s + z * this.c]; }
  inside(p?: V3Like | null): boolean { if (!p) return false; const o = this.pos(), dx = p[0] - o[0], dz = p[2] - o[2], x = dx * this.c - dz * this.s, z = dx * this.s + dz * this.c; return Math.abs(x) < this.half[0] && Math.abs(z) < this.half[2] + .05 && p[1] > o[1] - .4 && p[1] < o[1] + this.half[1]; }
  private press(p: V3Like) { const c = this.ctx as any; c.audio?.play?.('ui_beep', { pos: p }); c.player?.play?.(['press_button', '$_press_button'], { upper: true, fade: .2 }); }
  /** somebody at floor i wants the car */
  call(i: number) { if (!this.def.stops[i]) return; if (this.state === 'idle' && this.at === i) { this.open(); return; } if (this.to !== i && !this.queue.includes(i)) this.queue.push(i); }
  /** send the car to floor i */
  go(i: number) { if (!this.def.stops[i] || i === this.to) return; if (i === this.at && this.state !== 'moving') { this.open(); return; } this.queue = [i, ...this.queue.filter(k => k !== i)]; this.hold = Math.min(this.hold, .5); }
  private open() { this.state = 'opening'; for (const d of this.leaves(this.at)) { d.set(1); } this.hold = 5.5; const a = this.ctx.audio; a?.play?.('elevator_door_open', { pos: this.at3(0, 1.4, this.half[2]) }); }
  fixed(dt: number) {
    if (this.state === 'moving') {
      const s = this.def.stops[this.to], left = s.y - this.y, dir = Math.sign(left);
      const sp = Math.abs(this.v), stop = sp * sp / (2 * ACC);
      let want = this.def.speed;
      if (Math.abs(left) <= stop + .02) want = Math.max(.05, Math.sqrt(2 * ACC * Math.abs(left)) * .96);
      const n = sp < want ? Math.min(want, sp + ACC * dt) : Math.max(want, sp - ACC * 1.5 * dt);
      this.v = n * dir;
      const step = this.v * dt;
      if (Math.abs(step) >= Math.abs(left) - .001) {
        this.y = s.y; this.v = 0; this.at = this.to; this.to = -1;
        this.hum?.stop?.(.4); this.hum = null;
        this.ctx.audio?.play?.('elevator_ding', { pos: this.at3(0, 2, this.half[2]) });
        this.open();
      } else this.y += step;
      this.move(dt);
      this.slide(dt, 0);
      this.updateDisplays();
      return;
    }
    const L = this.leaves(this.at);
    this.slide(dt, L[0]?.open ?? 0);
    if (this.state === 'opening' && L.every(d => !d.moving)) this.state = 'idle';
    if (this.state === 'idle') {
      if (L.some(d => d.open > .02)) {
        for (const d of L) d.stay(1);
        this.hold -= dt;
        const occupied = this.place === 'farallon_tower' && this.inside(this.ctx.player?.pos);
        const departing = this.queue.length && this.hold < 4;
        if ((departing || this.hold <= 0 && !occupied) && !L.some(d => d.someone(departing ? .5 : .62))) {
          this.state = 'closing'; this.t = 0;
          for (const d of L) d.shut();
          this.ctx.audio?.play?.('elevator_door_close', { pos: this.at3(0, 1.4, this.half[2]) });
        }
      } else if (this.queue.length) this.leave();
    }
    if (this.state === 'closing') {
      this.t += dt;
      if (L.some(d => d.moving && d.someone(.42))) { this.open(); return; }
      if (L.every(d => !d.moving)) {
        if (this.queue.length) this.leave();
        else this.state = 'idle';
      }
    }
  }
  private leave() { const i = this.queue.shift()!; if (i === this.at) { this.open(); return; } this.to = i; this.state = 'moving'; this.v = 0; this.hum = this.ctx.audio?.play?.('elevator_move_loop', { pos: this.at3(0, 1.4, 0), loop: true, gain: .7 }) ?? null; }
  private move(dt: number) { const p = this.pos(); if (this.body) this.ctx.physics!.moveKinematic(this.body, p, yq(this.yaw), dt); else if (this.inst >= 0) this.ctx.gfx.scene.setTransform(this.inst, p, yq(this.yaw), 1); const q = this.at3(0, this.half[1] - .12, 0); this.light.pos[0] = q[0]; this.light.pos[1] = q[1]; this.light.pos[2] = q[2]; this.hum?.pos?.(q); }
  remove() {
    for (const sign of this.indicators) this.ctx.signs.remove(sign);
    this.indicators = [];
    if (this.carIndicator) this.ctx.signs.remove(this.carIndicator);
    this.carIndicator = undefined;
    for (const { body, inst } of this.panels) {
      if (body) this.ctx.physics?.remove(body);
      if (inst >= 0) this.ctx.gfx.scene.removeInstance(inst);
    }
    this.panels = [];
    for (const a of this.acts) this.ctx.ents.removeInteraction(a); this.acts = []; if (this.body) this.ctx.physics?.remove(this.body); if (this.inst >= 0) this.ctx.gfx.scene.removeInstance(this.inst); this.ctx.gfx.lights.remove(this.light); this.hum?.stop?.(.1); this.body = 0; this.inst = -1; }
}
