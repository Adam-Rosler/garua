import type { Vehicle } from '../../../core/types';
import { damp, smooth } from '../../../core/math';
import type { Human } from '../../../actors/human';
import type { BusLine } from '../../../ai/nav';
import type { Line } from '../../../ai/traffic/lines';
import { speak } from '../../../ai/traffic/voice';
import type { Aisle } from '../../../ai/traffic/aisle';
import type { Game } from '../../game';
import type { Flow } from '../../flow';
import type { Body } from '../../cast';
import type { Berth } from '../bus';
import { T } from '../../util';
import { Entrance, type Micro } from './entrance';
import { Boletos, fareProp } from './boletos';
import { fromCurb } from './curb';
import { underRoof } from './queue';
import { CHANGE, DOWN, END, ROOM, WAIT, announceLine, callFor, dispatchLine } from './calls';

export { callFor };

type Exchange = { b: Body; t: number; hand: number[]; old: Human['ikR']; grip?: string | null;
  coin?: { remove(): void }; paper?: { remove(): void } };
const PASS = .80;

export class Cobrador {
  readonly body: Body;
  readonly entry: Entrance;
  readonly tickets: Boletos;
  private readonly pouch?: { remove(): void };
  private paying: Exchange | null = null;
  private voice = 0;
  private next: Line | null = null;
  private boardTime = 0;
  private stop = 0;
  private fareCall = false;
  private holding = false;
  private blink = false;
  private manual = false;
  private endView?: () => void;

  constructor(private g: Game, private v: Micro, door: number, private line: BusLine) {
    const p = v.spec.raw.cobrador.pos;
    const b = this.body = g.cast.spawn('cobrador', v.toWorld([], p[0], p[1], p[2]), (v.yaw ?? 0) - 1.4, {
      age: 'adult', palette: { upper: 'sky', lower: 'mid_denim', scale: v.spec.id === 'van_rutero' ? .925 : .955 },
    });
    this.entry = new Entrance(v, door, b);
    this.pouch = fareProp(g, b.a, 'pouch');
    this.tickets = new Boletos(g, line);
    (g.ctx.audio as any)?.speech?.prepare?.(['combi_01', 'combi_02', 'combi_03', 'combi_04', 'combi_05',
      'combi_12', 'm17_combis_rmr45', 'm17_slap_ycgs0', 'rc_yoni_grid_00mrh']);
  }

  get alive() { return this.body.alive && this.entry.aboard && !this.v.removed; }
  get busy() { return !!this.paying; }
  get talking() { return this.voice > 0 || !!this.next; }
  get lane() { return this.entry.lane; }
  get doorLost() {
    const i = this.v.model?.rig?.doorOfSeat?.[this.entry.door];
    return i != null && i >= 0 && !!this.v.joints?.[i]?.gone;
  }
  get doorOpen() { return this.v.doorOf(this.entry.door) > .8 && Math.abs(this.v.speed) < .55; }
  get canExit() { return this.doorOpen || this.doorLost && Math.abs(this.v.speed) < .55; }

  private say(q: Line) {
    if (!this.alive || this.g.dialog.now || this.voice > 0) return false;
    const who = this.g.hud.t(T('Cobrador', 'Fare collector'));
    this.voice = speak(this.g.ctx, this.body.a, who, q, 24) + .24;
    return true;
  }

  announce(stop: string, end: boolean, alighting: boolean) {
    this.say(announceLine(stop, end, alighting));
  }

  boarding(stops: Berth[], k: number, down: boolean, end: boolean, waiting: boolean) {
    this.boardTime = 0; this.stop = k; this.fareCall = false; this.holding = false;
    this.blink = !this.v.indicators;
    if (this.blink) this.v.indicators = 2;
    this.entry.cue(down ? 'down' : 'invite');
    this.next = end ? END : down ? DOWN : waiting ? callFor(this.line.id, stops.slice(k + 1).map(s => s.stop.name), k) : null;
    if (!this.manual && (down || waiting)) this.endView = fromCurb(this.g.ctx, this.entry, () => { this.manual = true; });
  }

  invite(stops: Berth[]) {
    if (this.entry.gesture !== 'down') return;
    this.entry.cue('invite');
    this.next = callFor(this.line.id, stops.slice(this.stop + 1).map(s => s.stop.name), this.stop);
  }

  tick(dt: number, open: boolean) {
    underRoof(this.g.ctx.traffic.aisle, this.entry);
    this.tickets.tick(dt);
    this.voice -= dt;
    if (this.paying && (!this.paying.b.alive || !this.alive || !open)) this.releaseHand();
    if (!this.alive) return;
    if (open) {
      this.boardTime += dt;
      if (this.next && this.boardTime > .22 && this.say(this.next)) this.next = null;
      if (this.boardTime > 3.35 && !this.fareCall && this.entry.gesture === 'fare' && !this.next) {
        this.fareCall = this.say(this.stop > 0 && this.stop % 2 === 0 ? ROOM : CHANGE);
      }
    }
    this.entry.step(dt, open, this.paying ? this.paying.t / PASS : 0);
  }

  hold() { if (!this.holding && this.say(WAIT)) this.holding = true; }

  /** A single queue head reaches forward with a coin. Keep the actor in the
   * street until the same hand receives the ticket. No seat or money yet. */
  collect(b: Body, dt: number): boolean {
    if (!this.alive) return true;
    if (!this.doorOpen) return false;
    const h = b.a as unknown as Human;
    if (!this.paying) {
      b.stop();
      void b.turnTo((this.v.yaw ?? 0) + Math.PI / 2);
      b.gaze(this.body.a);
      this.entry.cue('fare');
      this.paying = { b, t: 0, hand: [b.pos[0], b.pos[1] + .94, b.pos[2]], old: h.ikR, grip: h.grasp?.[1],
        coin: fareProp(this.g, b.a, 'coin'), paper: fareProp(this.g, this.body.a, 'ticket') };
      h.ikR = this.paying.hand;
      if (h.grasp) h.grasp[1] = 'pinch';
    }
    const e = this.paying, p = this.entry.plan;
    if (b !== e.b) return false;
    const a = (e.t += dt) / PASS, reach = smooth(0, .39, a) * (1 - smooth(.67, 1, a));
    const target = this.v.toWorld([], p.palm - .067, p.reach + .01, p.lane + .14);
    for (let i = 0; i < 3; i++) {
      const rest = b.pos[i] + (i === 1 ? .98 : 0);
      e.hand[i] = damp(e.hand[i], rest + (target[i] - rest) * reach, 31, dt);
    }
    if (a > .5 && e.coin) {
      e.coin.remove(); e.coin = undefined;
      e.paper?.remove(); e.paper = fareProp(this.g, b.a, 'ticket');
      this.g.ctx.audio?.play('paper', { pos: b.pos, gain: .42 });
    }
    if (a < 1) return false;
    this.releaseHand();
    return true;
  }

  private releaseHand() {
    const e = this.paying;
    if (!e) return;
    this.paying = null;
    const h = e.b.a as unknown as Human;
    if (h.ikR === e.hand) { h.ikR = e.old; if (h.grasp) h.grasp[1] = e.grip ?? null; }
    e.coin?.remove(); e.paper?.remove();
    e.b.gaze(null);
    this.entry.cue('pass');
  }

  clearDoor() {
    this.releaseHand();
    this.next = null;
    this.entry.cue('clear');
  }

  dispatch(end: boolean, full: boolean) {
    this.stopView();
    this.entry.cue(end ? 'ride' : 'signal');
    if (!end) {
      // The knock also cuts through when the last spoken call is still playing.
      this.g.ctx.audio?.play('door_knock', { pos: this.body.pos, gain: .45 });
      this.say(dispatchLine(this.stop, full));
    }
  }

  private stopView() {
    this.endView?.(); this.endView = undefined;
    if (this.blink && this.v.indicators === 2) this.v.indicators = 0;
    this.blink = false;
  }

  finish() {
    this.clearDoor();
    this.stopView();
    this.tickets.hide();
    this.pouch?.remove();
  }

  /** Last off the bus. Use the same stair walker as the passengers, starting
   * on the actual step. The front bench is never taken out of service. */
  async alight(f: Flow, aisle: Aisle) {
    const E = this.entry, v = this.v, b = this.body;
    const from = [E.x, E.plan.y, E.z, -1.65];
    E.detach();
    b.puppet = true;
    let done = false, ok = false;
    aisle.exit(v, -1, b.a, E.lane, () => !v.removed && Math.abs(v.speed) < .7, 0, (_, good) => {
      done = true; ok = good;
    }, 1, from);
    const walk = aisle.list.find(w => w.h === b.a);
    if (walk) {
      const stairs = walk.P.slice(walk.gate);
      walk.P = [from.slice(0, 3), ...stairs];
      walk.gate = 1;
    }
    let t = 0;
    await f.until(() => done || v.removed || !b.alive || (t += this.g.ctx.time.dt) > 12, 'cobrador');
    b.puppet = false;
    b.a.brain = 'game';
    return ok;
  }
}

export function hire(g: Game, v: Vehicle, door: number, line: BusLine) {
  return line.kind === 'combi' && v.spec?.raw?.cobrador && g.ctx.traffic?.aisle && (v as Micro).toWorld
    ? new Cobrador(g, v as Micro, door, line) : null;
}
