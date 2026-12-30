// The weapon in the hands of another player. It uses the same hands as everybody else in the game (combat/wield), but there is
// nothing behind it: no bullet flies, nobody is hurt, and no passer-by, police officer or mission hears of it.
import type { Ctx } from '../core/types';
import type { Human } from '../actors/human';
import type { Combat } from '../combat';
import type { Gear } from '../online/api';
import { newShots } from '../online/protocol';
import { Wielder } from '../combat/wield';

const ids: Record<Gear['weapon'], string> = { fists: 'fists', bat: 'bat', stun: 'stun_gun', pistol: 'service_pistol' };
/** The numbers of the two ordinary blows, as in combat/melee.ts. */
const blows = [{ clip: 'swing_2h_a', speed: 1.1 }, { clip: 'swing_2h_b', speed: 1.1 }];
const silent = { spawn() {} } as any;

export class GuestArms {
  readonly hands: Wielder;
  private last?: Gear;
  private fresh = true;
  private due = 0;
  private late = 0;
  private strokes = 0;
  private whoosh = -1;
  private readonly at = [0, 0, 0];
  constructor(private h: Human, private c: Ctx, private hub: Combat) {
    // Same world, but whatever the hands announce stays here.
    const quiet = Object.create(c, { events: { value: { emit() {}, on: () => () => {} } } }) as Ctx;
    this.hands = new Wielder(h as any, quiet, hub.gear, silent, hub.cases, hub.clips, {
      shot: (w, from, dir) => this.flash(w, from, dir), thrown() {}, magDrop() {}
    });
    this.hands.load.infinite = true;
  }
  private flash(w: Wielder, from: number[], dir: number[]) {
    const fx: any = this.c.fx, id = w.def.id, vel = this.h.vel;
    if (id === 'stun_gun') fx?.burst('sparks_electric', from, { dir, scale: .3 });
    else if (fx?.muzzle) fx.muzzle(from, dir, { scale: 1, vel });
    else fx?.burst('muzzle_flash', from, { dir, scale: 1, vel });
    // The event 'gunshot' would do this too, but it also alarms the street and the police.
    (this.c.audio as any)?.react?.shot(from, id, this.h);
  }
  private swing() {
    const clips = this.hub.clips, b = blows[this.strokes++ % blows.length], sp = b.speed * (this.hands.def.melee?.speed ?? 1);
    const dur = clips.play(this.h as any, b.clip, { fade: .07, speed: sp, root: 'none', upper: this.hands.speed > 1.2 });
    if (!dur) return;
    this.hands.meleeFor(dur * .92, dur, b.clip);
    this.whoosh = (clips.event(clips.find(this.h as any, b.clip), 'whoosh') ?? .3) / sp;
  }
  /** `busy`: the hands do something else (sitting, waving, dancing). */
  update(gear: Gear | undefined, speed: number, busy: boolean, dt: number) {
    const w = this.hands, h = this.h, id = ids[gear?.weapon ?? 'fists'], shots = newShots(this.last, gear), was = this.last?.stance;
    this.last = gear;
    if (w.load.cur !== id || w.stow !== busy) {
      if (id !== 'fists') w.give(id, 0);
      // What is in the hand when somebody comes into view was not drawn just now.
      const now = busy || w.stow || this.fresh;
      w.stow = busy;
      w.equip(id, now);
    }
    this.fresh = false;
    if (w.load.cur === id && w.load.items.length > (id === 'fists' ? 1 : 2)) {
      // Only the weapon in the hand is known. Nothing stays on the back.
      w.load.items = w.load.items.filter(i => i.id === id || i.id === 'fists');
      (w as any).sling();
    }
    w.speed = speed;
    const gun = w.def.gun, stance = gear?.stance ?? 'free', aiming = !!gun && !busy && stance === 'aim';
    if (w.def.id === id) {
      if (shots) {
        if (gun) { this.due = Math.min(3, this.due + shots); this.late = 0; }
        else this.swing();
      }
      if (gun && stance === 'reload' && was !== 'reload' && !w.reloading) { this.due = 0; w.item.mag = Math.min(1, gun.mag - 1); w.reload(); }
    }
    w.aim = aiming;
    if (aiming || this.due) {
      const p = this.at;
      p[0] = h.pos[0] + Math.sin(h.yaw) * 20; p[1] = h.pos[1] + 1.45; p[2] = h.pos[2] + Math.cos(h.yaw) * 20;
      w.point = p;
    } else w.point = null;
    h.aimAt = aiming ? this.at : null;
    if (stance === 'ready' || this.due) w.up = Math.max(w.up, .3);
    if (this.due) {
      // The next report may bring two shots at once: they follow at the pace of the weapon. A shot that is late is dropped.
      if ((this.late += dt) > 1.2 || !gun || busy) this.due = 0;
      else if (w.cool <= 0 && w.readyK > .35 && w.mode !== 'equip' && w.mode !== 'holster') {
        w.cancel();
        w.locked = false; w.item.mag = gun.mag;
        w.fire();
        w.item.mag = gun.mag; w.locked = false;
        w.cool = 60 / gun.rpm;
        this.due--; this.late = 0;
      }
    }
    if (this.whoosh >= 0 && (this.whoosh -= dt) < 0) this.c.audio?.play('whoosh', { follow: h as any, gain: .55 });
    w.update(dt);
  }
  dispose() { this.hands.remove(); this.h.aimAt = null; }
}
