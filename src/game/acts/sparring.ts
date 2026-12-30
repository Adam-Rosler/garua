// A touch scores only at full extension. Both boxers share a strip of pavement,
// so a step back beats a punch but also puts the return stroke out of range.
import { clamp } from '../../core/math';

export type Punch = 'jab' | 'hook';
type Pose = Punch | 'ready' | 'guard' | 'parry' | 'hit';
type Call = 'back' | 'counter' | 'step' | 'change' | 'blocked' | 'scored' | 'double' | 'rival' | 'miss' | 'open' | 'go';
export interface Command { walk: number; guard: boolean; punch?: Punch }
export const TARGET = 5;
const LENGTH = 30;
const contact = { jab: .2, hook: .33 };
const reach = { jab: 1.18, hook: 1.04 };
const EDGE = 1.8;
const MIN = .79;

class Boxer {
  score = 0;
  pose: Pose = 'ready';
  age = 0;
  left = 0;
  speed = 0;
  push = 0;
  constructor(public x: number) {}
  move(pose: Pose, duration = 0) {
    this.pose = pose;
    this.age = 0;
    this.left = duration;
  }
  step(dt: number) {
    this.age += dt;
    this.left -= dt;
    if (this.left <= 0 && this.pose !== 'ready') this.move('ready');
    this.x += this.push * dt;
    this.push *= Math.exp(-11 * dt);
  }
}

export class Sparring {
  readonly me = new Boxer(-.82);
  readonly rival = new Boxer(.82);
  time = LENGTH;
  private last?: Punch;
  private beat = 0;
  private next = 1.05;
  private opening = 0;
  private bonus = 0;
  private notice: Call = 'go';
  private noticeTime = .65;
  private strike?: { punch: Punch; at: number };
  private intent?: { punch: Punch; left: number };
  private queued?: { punch: Punch; left: number };
  get gap() { return this.rival.x - this.me.x; }
  get over() { return this.time <= 0 || this.me.score >= TARGET || this.rival.score >= TARGET; }
  get won() { return this.me.score > this.rival.score; }
  get threat() { return this.intent?.left ?? 0; }
  get call(): Call {
    if (this.threat > 0) return 'back';
    if (this.bonus > 0) return 'counter';
    if (this.noticeTime > 0) return this.notice;
    if (this.gap > reach[this.bestHand]) return 'step';
    return this.opening > 0 ? 'open' : 'change';
  }
  // A repeated hand meets the glove. A slip or a well-timed block creates
  // a window to land either punch, even when the opponent has read it.
  get bestHand(): Punch {
    return this.opening > 0 || this.last !== 'jab' ? 'jab' : 'hook';
  }
  private tell(call: Call, duration: number) {
    this.notice = call;
    this.noticeTime = duration;
  }
  private point(player: boolean, n: number) {
    const winner = player ? this.me : this.rival, other = player ? this.rival : this.me;
    winner.score = Math.min(TARGET, winner.score + n);
    other.move('hit', .48);
    other.push = player ? 2.9 : -2.9;
    winner.push = player ? -.9 : .9;
    this.intent = this.strike = this.queued = undefined;
    this.opening = this.bonus = 0;
    this.next = player ? .48 : 1.28;
    this.tell(player ? n === 2 ? 'double' : 'scored' : 'rival', .58);
  }
  private land(punch: Punch) {
    if (this.gap > reach[punch]) { this.tell('miss', .48); return; }
    if (this.opening <= 0 && (this.last === punch || this.intent)) {
      if (!this.intent) {
        this.rival.move('parry', .3);
        this.next = .32;
      }
      this.tell('blocked', .6);
      return;
    }
    this.last = punch;
    this.point(true, this.bonus > 0 ? 2 : 1);
  }
  private respond(punch: Punch) {
    this.intent = undefined;
    this.next = 1.38;
    if (this.gap > reach[punch]) {
      this.opening = 1.05;
      this.tell('open', .8);
    } else if (this.me.pose === 'guard') {
      this.opening = .95;
      if (this.me.age <= .42) this.bonus = .84;
      this.me.move('parry', .16);
      this.tell('open', .65);
    } else this.point(false, 1);
  }
  step(dt: number, input: Command) {
    if (this.over || dt <= 0) return;
    const a = this.me, b = this.rival;
    this.time = Math.max(0, this.time - dt);
    this.noticeTime -= dt;
    this.opening -= dt;
    this.bonus -= dt;
    this.next -= dt;
    a.step(dt);
    b.step(dt);
    if (input.punch) this.queued = { punch: input.punch, left: .16 };
    else if (this.queued && (this.queued.left -= dt) <= 0) this.queued = undefined;
    if (a.pose === 'guard' && (!input.guard || this.queued && this.opening > 0)) a.move('ready');
    if (a.pose === 'ready') {
      if (this.queued) {
        const { punch } = this.queued;
        this.queued = undefined;
        a.move(punch, punch === 'jab' ? .51 : .69);
        this.strike = { punch, at: contact[punch] };
      } else if (input.guard) a.move('guard', LENGTH);
    }
    // The opponent commits to a strike at the end of the wind-up. Leave
    // room for a heavier second beat and shorten the tell as the bout goes on.
    if (!this.intent && this.next <= 0 && b.pose === 'ready') {
      const punch: Punch = this.beat % 3 === 1 ? 'hook' : 'jab';
      if (this.gap <= 1.02) {
        this.beat++;
        this.intent = { punch, left: .78 - Math.min(.2, .035 * (a.score + b.score)) + (punch === 'hook' ? .12 : 0) };
        b.move('guard', this.intent.left);
      }
    }
    const wasMe = a.x, wasRival = b.x;
    if (a.pose === 'ready' || a.pose === 'guard') a.x += clamp(input.walk, -1, 1) * (a.pose === 'guard' ? .8 : 1.45) * dt;
    if (b.pose === 'ready' && this.opening <= 0) {
      const target = this.next < .45 ? .93 : 1.09 + .08 * Math.cos(this.time * 4);
      b.x -= clamp((this.gap - target) * 5, -.64, 1.24) * dt;
    }
    a.x = clamp(a.x, -EDGE, EDGE - MIN);
    b.x = clamp(b.x, a.x + MIN, EDGE);
    a.speed = (a.x - wasMe) / dt;
    b.speed = (wasRival - b.x) / dt;
    if (this.intent) {
      const i = this.intent;
      i.left -= dt;
      if (i.left <= contact[i.punch] && b.pose === 'guard') b.move(i.punch, i.left + .35);
      if (i.left <= 0) this.respond(i.punch);
    }
    if (this.strike && (this.strike.at -= dt) <= 0) {
      const { punch } = this.strike;
      this.strike = undefined;
      this.land(punch);
    }
  }
}
