import type { Actor, V3Like } from '../../../core/types';
import type { Human } from '../../../actors/human';
import { quat, smooth, v3 } from '../../../core/math';
import type { P3 } from '../../types';
import { ahead } from '../../util';
import type { Thing } from '../../acts/shapes';
import { BAR, BEAT, changes, drums, wrap, type Side, type Voice } from './score';
import { CAJON_H } from './luthier';

const tau = 2*Math.PI;
const curve = (v:number) => smooth(0,1,v);
const rotation = (yaw:number,pitch=0,roll=0) => quat.euler([0,0,0,1],yaw,pitch,roll);
const actor = (a: Actor) => a as Human;
const local = (a: Actor,x:number,y:number,z:number) => ahead(a.pos,a.yaw,z,-x,y);
const palm = (a: Actor,s: Side,p: P3,q: ArrayLike<number>,grip: string) => {
  const h = actor(a);
  if (s<0) { h.ikR=p; h.ikRq=q; }
  else { h.ikL=p; h.ikLq=q; }
  if (h.grasp) h.grasp[s<0?1:0]=grip;
};

/** The guitar and both hands use one rigid frame. The left hand moves
 * up the neck just before the chord changes. Strums cross the strings
 * with the fingers going down on two and back up on three. */
export function strum(a: Actor, body: Thing, clock: number, listener: V3Like) {
  const t=wrap(clock), beat=t/BEAT, k=Math.floor(t/BAR), u=t-k*BAR;
  const sc=actor(a).scale??1, swing=Math.sin(beat*Math.PI), bounce=.5+.5*Math.cos(beat*tau);
  const p=local(a,(-.065+swing*.023)*sc,(1.09-.014*bounce)*sc,.156*sc);
  const q=rotation(a.yaw-.055+swing*.033,-.12,.235+.022*Math.sin(beat*Math.PI*.5));
  const on = (x:number,y:number,z:number): P3 => {
    const v=v3.rot([0,0,0],[x,y,z],q);
    return [p[0]+v[0],p[1]+v[1],p[2]+v[2]];
  };
  body.set(p,q);
  const f=changes[k].fret, n=changes[(k+1)%changes.length].fret, shift=curve((u-BAR+.183)/.17);
  const fret=.479-.65*(1-2**(-(f+(n-f)*shift)/12));
  const g=quat.mul([0,0,0,1],q,rotation(.58,-.69,-.93));
  palm(a,1,on(fret,-.04,.035),g,'fore');
  const down=curve((u-.39)/.22), up=curve((u-.91)/.19);
  const y=.064-.137*down+.131*up-.059*Math.exp(-((u-.058)**2)/.004)
    -.072*Math.exp(-((u-1.258)**2)/.004);
  palm(a,-1,on(-.062-y*.37,y,.102+Math.abs(y)*.15),
    quat.mul([0,0,0,1],q,rotation(2.53,.91-y*2.2,.64)),'relaxed');
  a.lookAt=k%4===2 ? on(fret,0,.08) : listener;
  a.gait.crouch=.039*bounce;
}

export const FRONT=.067;
export function sit(a: Actor) {
  const h=actor(a);
  h.sitting=true;
  h.seatH=CAJON_H;
  h.slouch=.26;
  a.play({clip:'sit_chair_idle_neutral_01',loop:true,fade:.22});
  // A cajonero straddles the box. Plant the balls of the feet beyond
  // its corners to clear the striking surface between the knees.
  h.ikFootL=local(a,.388,.007,.414);
  h.ikFootR=local(a,-.385,.007,.373);
  h.ikFootLq=rotation(a.yaw+.56);
  h.ikFootRq=rotation(a.yaw-.52);
}
export function stroke(a: Actor, side: Side, voice: Voice, power: number, time: number) {
  const hit=voice==='bass', lift=1-power;
  const x=side*((hit?.044:.077)+.038*lift);
  const y=(hit?.359:.428)+lift*(.096+.012*Math.cos(time*5+side));
  const z=FRONT+.186+lift*(.125+.021*Math.sin(time*8+side));
  palm(a,side,local(a,x,y,z),rotation(a.yaw+side*.12,1.675-lift*.59,side*1.43),'open');
}
/** Four positions through every stroke, from the wind-up to contact
 * and the recoil. Never advance to a random animation on a frame drop. */
export function percussion(a: Actor, clock: number, listener: V3Like) {
  const t=wrap(clock);
  for (const side of [-1,1] as const) {
    let best=Infinity, voice:Voice='edge', strength=1;
    for (const d of drums) {
      if (d.side!==side) continue;
      const delta=wrap(t-d.at+1)-1;
      if (Math.abs(delta)<Math.abs(best)) {best=delta;voice=d.voice;strength=d.force;}
    }
    const swing=1-curve(Math.abs(best)/(best<0?.155:.218));
    stroke(a,side,voice,1-(1-swing)*(.62+strength*.38),clock);
  }
  a.lookAt=listener;
  actor(a).slouch=.24+.04*Math.cos(t*tau/BEAT);
}

/** Palm centres converge and separate with a small offset at the wrist.
 * The player's open hands stay visible between taps. */
export function clap(a: Actor, clock: number, gap: number, high = false) {
  const sc=actor(a).scale??1, beat=clock/BEAT, wave=Math.sin(Math.PI*beat);
  const closed=1-curve(Math.abs(gap)/(gap<0?.152:.204));
  const spread=.236-.228*closed, bob=.5+.5*Math.cos(tau*beat);
  for (const side of [-1,1] as const) {
    const x=(spread*side+.032*wave)*sc;
    const y=((high?1.58:1.29)+side*.014+.052*closed+.042*wave)*sc;
    const z=(.304+.097*closed+(.024-.014*closed)*side)*sc;
    palm(a,side,local(a,x,y,z),
      rotation(a.yaw-side*(.18-.136*closed),-.77-side*.065-(high?.29:0),side*.11),'flat');
  }
  a.gait.crouch=.085*bob;
}

export function relax(a: Actor) {
  const h=actor(a);
  a.ikL=a.ikR=a.lookAt=null;
  h.ikLq=h.ikRq=h.ikFootL=h.ikFootR=h.ikFootLq=h.ikFootRq=null;
  h.seatH=undefined;
  h.sitting=false;
  h.slouch=0;
  a.gait.crouch=0;
  if(h.grasp) h.grasp[0]=h.grasp[1]=null;
}
