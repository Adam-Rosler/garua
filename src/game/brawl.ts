// Fist fights without the combat system (headless tests, partial scenes): people walk up to the player and swing until they have had enough.
import type { Game } from './game'; import type { Body } from './cast'; import { d2, yawTo } from './util';
interface Foe { b: Body; weapon: string; cool: number; done: boolean }
export class Brawl {
  private all = new Set<Foe>(); constructor(private g: Game) { }
  add(b: Body, weapon: string) { b.a.faction = 'gang'; this.all.add({ b, weapon, cool: 1, done: false }); }
  fixed(dt: number) {
    const P = this.g.ctx.player; if (!P || !this.all.size) return; for (const f of this.all) {
      const a = f.b.a; if (!f.b.alive || a.removed) { this.all.delete(f); continue; } if (f.done) continue; if ((a.hp ?? 100) < 22) { f.done = true; (a as any).surrendered = true; f.b.stop(); a.play({ clip: `${a.sex}_gestic_talk_nervous_01`, upper: true, loop: true }); continue; }
      const d = d2(a.pos, P.ent.pos); if (d > 45) continue; if (d > 1.3) { if (f.b.task.k !== 'follow') f.b.follow(P.ent, 1.1); continue; } f.b.a.yaw = yawTo(a.pos, P.ent.pos); if ((f.cool -= dt) > 0) continue; f.cool = 1.1 + Math.random() * .7; a.play({ clip: 'punch_r', loop: false, fade: .1 }); P.ent.damage?.({ amount: f.weapon === 'fists' ? 7 : 13, type: 'melee', point: P.ent.pos, dir: [Math.sin(a.yaw!), 0, Math.cos(a.yaw!)], impulse: 40, source: a, weapon: f.weapon });
    }
  }
}
