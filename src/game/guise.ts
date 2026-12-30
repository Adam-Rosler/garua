// The player's own character and the chapters of Maca and Teo. Story and personal chapters have recorded voices and are played by the two of them:
// before one starts the player hears who it is played with, the lead takes over on the spot, and when it ends (passed, failed or left) the own character is back.
import type { Game } from './game';
import type { Who } from './types';
import { T } from './util';
import { ownLabel, personaOf, label } from '../player/identity';
import { leadOf } from '../player/own';
import { quiet } from './flow';

export class Guise {
  private idle = 0; private busy = false; /** the own character was the one being played when the chapter began */ private was = true;
  constructor(private g: Game) { }
  private get W(): any { return (this.g.ctx.player as any)?.wardrobe; }
  /** the own character of this game, whoever is being played right now */
  get mine() { return this.W?.identity?.mine ?? null; }
  /** … is being played right now */
  get on() { const P: any = this.g.ctx.player; return !!this.W?.identity?.as?.(P?.who); }
  /** does this speaker have the voice of a lead, but the player is somebody else? Then the recording stays silent */
  mute(speaker: string) { return (speaker === 'maca' || speaker === 'teo') && this.on && (this.g.ctx.player as any).who === speaker; }
  private lead(who: Who) { return label(personaOf(this.g.ctx, who), who); }
  /** asked at the marker, before anything changes. True = go ahead */
  async ask(who: Who): Promise<boolean> {
    const o = this.mine; if (!o || !this.on || this.g.testing) return true; const n = this.lead(who), me = ownLabel(o);
    return this.g.hud.confirm(T(`Este capítulo lo vive ${n}, con su propia voz. Cuando termine, vuelves a ser ${me}.`, `This chapter belongs to ${n}, in ${n}’s own voice. When it ends, you are ${me} again.`), T(`Seguir con ${n}`, `Go on as ${n}`), T('Todavía no', 'Not yet'));
  }
  /** a chapter begins: Maca and Teo are themselves again. `quietly`: it was asked about already, or a save is being resumed */
  async lend(who: Who, quietly = false): Promise<void> {
    const I = this.W?.identity, o = this.mine; if (!o || I.lent) return; this.idle = 0; const seen = this.was = this.on;
    if (!quietly) this.g.hud.toast(T(`Ahora juegas con ${this.lead(who)}. ${ownLabel(o)} vuelve al final.`, `You are playing as ${this.lead(who)} now. ${ownLabel(o)} returns at the end.`), { icon: 'star' });
    await this.change(false, seen);
  }
  private async change(on: boolean, seen: boolean) {
    const H = this.g.hud, cover = seen && !H.black && !this.g.testing; let serial = -1; this.busy = true;
    try { if (cover) { const dark = H.fade(null, 1, .3); serial = H.fadeSerial; await dark; } await this.W.guise(on); }
    finally { this.busy = false; if (cover) void H.releaseFade(serial, .45); }
  }
  /** every half second: nothing is running any more, so the own character takes over where the lead stands */
  update(dt: number) {
    const I = this.W?.identity, g = this.g; if (!I?.lent || this.busy) return; const P: any = g.ctx.player;
    if (!I.mine) { I.lent = false; return; }
    if (!g.free || g.story.waiting || g.phone.calling || g.hud.black || P?.leads?.busy || P?.vitals?.dead || P?.moving) { this.idle = 0; return; }
    if ((this.idle += dt) < 1.4) return; this.idle = 0; quiet(this.home());
  }
  private async home() {
    const g = this.g, o = this.mine, P: any = g.ctx.player; if (!o) return; const base = leadOf(o.body), here = [...P.pos], yaw = P.yaw;
    /* Maca or Teo was being played before: the player stays with them */ if (!this.was && P.who !== base) { await this.W.guise(true); return; }
    /* the chapter ended with the other lead: the own character comes to this place */ if (P.who !== base) { this.busy = true; try { this.W.identity.lent = false; P.vehicle && P.ride?.drop?.(); await g.asLead(base, here, yaw); } finally { this.busy = false; } }
    else await this.change(true, true);
    g.hud.toast(T(`De vuelta con ${ownLabel(o)}.`, `Back as ${ownLabel(o)}.`), { icon: 'star' });
  }
}
