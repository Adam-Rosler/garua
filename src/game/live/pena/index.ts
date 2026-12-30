import type { ActDef, Spot } from '../../acts';
import { medalOf } from '../../acts/common';
import type { Game } from '../../game';
import { Cancelled } from '../../flow';
import { T, d3 } from '../../util';
import type { BarrioModule, BarrioService } from '../barrio';
import { HOURS, Stage, sites } from './stage';
import { perform, title } from './play';

const id='pena';
const occupied = (g: Game) => !!(g.live.event || g.taxi.on || g.delivery.on ||
  g.visiting || g.online?.active || g.travel.busy || g.shops.busy || g.goal);

/** This is a place one can walk into or leave mid-song. It doesn't compete
 * for the director's random scene slot or interrupt any other sequence. */
class PenaService implements BarrioService {
  stage?: Stage;
  private cooldown=0;
  private next=0;
  constructor(readonly g:Game) {}
  open(at:Spot) {
    if(this.stage && this.stage.spot.id!==at.id) this.clear();
    return this.stage??=new Stage(this.g,at);
  }
  update(dt:number) {
    const g=this.g, ours=g.acts.active?.id===id;
    if(this.stage && !this.stage.safe) {
      this.cooldown=35;
      if(ours) g.acts.stop();
      this.clear();
      return;
    }
    if(ours) { this.stage?.update(dt); return; }
    if(this.cooldown>0) { this.cooldown-=dt; return; }
    if(!this.stage && (this.next-=dt)>0) return;
    this.next=.46;
    if(!g.free || occupied(g) || !g.ctx.player || g.ctx.player.inside ||
       g.ctx.police?.level>0 || !g.clock.within(...HOURS)) {
      this.clear();
      return;
    }
    const d=g.acts.def(id), spot=d && g.acts.nearest(d);
    if(!spot || d3(spot.pos,g.pos)>(this.stage?62:49)) {
      this.clear();
      return;
    }
    this.open(spot).update(dt);
  }
  clear() { this.stage?.remove(); this.stage=undefined; }
  reset() { this.clear(); this.cooldown=this.next=0; }
  dispose() { this.reset(); if(live.get(this.g)===this) live.delete(this.g); }
  get resting() { return this.cooldown>0; }
}
const live=new WeakMap<Game,PenaService>();
export function service(g:Game) {
  let s=live.get(g);
  if(!s) live.set(g,s=new PenaService(g));
  return s;
}
const activity:ActDef={
  id,title,kind:'tour',icon:'note',total:3,r:2.25,mark:true,hours:HOURS,
  desc:T('Violeta y Mauro arman una peña al aire libre. Sigue su vals con palmas o siéntate al cajón. Tocar es gratis.',
    'Join Violeta and Mauro for an open-air peña. Clap along to their Peruvian waltz or play a second cajón. Free to join.'),
  label:T('Peña · Tocar o dejar propina','Peña · Join in or tip'),
  closed:T('La peña toca todos los días de 15:00 a 21:30.','The musicians play daily from 3 pm to 9:30 pm.'),
  spots:sites,
  off:g=>occupied(g) || service(g).resting,
  done:g=>medalOf(g,id),
  best:g=>{
    const {pena_palmas:a,pena_cajon:b}=g.acts.best;
    if(a===undefined&&b===undefined) return;
    const value=(n?:number)=>n===undefined?'—':n+'%';
    return T('Palmas '+value(a)+' · Cajón '+value(b),'Claps '+value(a)+' · Cajón '+value(b));
  },
  run:async(s,at)=>{
    const group=service(s.g);
    if(group.resting) throw new Cancelled('interrupted');
    await perform(s,group.open(at));
  },
};

export const pena: BarrioModule={mount:service,activities:()=>[activity]};
