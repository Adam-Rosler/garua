import { quat } from '../../../core/math';
import type { LightDef, LightHandle } from '../../../gfx/lights';
import type { P3 } from '../../types';
import type { Thing } from '../../acts/shapes';
import type { Band } from './band';
import { type Check, type Concert, type Cue } from './show';
import { fixtures, lampHead, type Venue } from './venue';
import { barAt, beats, PER } from './clock';
import { real } from './real';
import { presented } from './players';
import { finale, section } from './track';

type Fixture={p:P3; head:Thing; light?:LightHandle; rear:boolean; index:number};
const cyan:P3=[.065,.51,1],gold:P3=[1,.382,.065],pink:P3=[1,.063,.259],violet:P3=[.316,.066,1];
const warm:P3=[1,.77,.557], ice:P3=[.62,.856,1];

// The bands of a finished mix are lit where they mostly come from.
const checked=(p:Check['part'])=>real?p==='keys'?'voice':p==='guitar'?'drums':p:p;

/** Physical moving heads aim at the same points as their spotlights.
 * A sustained wash and slow sweeps keep the show clear without strobes. */
export class Lights {
  private fixtures:Fixture[]=[];
  private all:LightHandle[]=[];
  private front?:LightHandle;
  private floor?:LightHandle;
  private low:boolean;
  constructor(readonly v:Venue,readonly band:Band) {
    const {g,put}=v;
    this.low=g.ctx.settings.q.tier==='low';
    this.front=this.add({pos:put(.21,2.35,3.86),color:[23,17,16],range:7,radius:.52});
    this.floor=this.add({pos:put(.13,2.53,5.85),color:[9,5,7],range:5.7,radius:.37});
    for(const rear of [true,false])for(const [index,x] of fixtures.entries()){
      const p=put(x,3.342,rear?.295:3.12);
      const head=v.add(lampHead(g,rear?index%2?'pink':'cyan':'warm'),p);
      // Lowest detail keeps the two middle front lamps plus the outer rim.
      const keep=!this.low||(index===0||index===3)===rear;
      const light=keep?this.add({pos:p,color:[21,16,14],range:rear?8.1:5.1,
        radius:.085,spot:true,dir:[0,-1,0],outer:rear?.324:.49,inner:rear?.18:.348,
        shadow:!this.low&&!rear&&index===1}):undefined;
      this.fixtures.push({p,head,light,rear,index});
    }
    this.update(0,0);
  }
  private add(d:LightDef){
    const l=this.v.g.ctx.gfx?.lights?.add?.({importance:2,shadow:false,...d},true);
    if(l)this.all.push(l);return l;
  }
  private wash(light:LightHandle|undefined,c:P3,intensity:number,blend:number) {
    if(!light)return;
    for(let k=0;k<3;k++)light.color[k]+=(intensity*c[k]-light.color[k])*blend;
  }
  update(dt:number,t:number,check?:Check,show?:Concert){
    const live=!!show,beat=beats(t,live),phrase=section(live?barAt(t):beat/PER), blend=dt===0?1:Math.min(1,dt*7.7);
    const fire=show?.active, named=live?presented(t):undefined, feature=check?checked(check.part):named??(fire?.pad==='spot'?fire.feature:undefined);
    const lead=feature&&this.band.focus(feature,feature==='drums'?.947:1.037);
    const glow=.5+.5*Math.cos(beat*Math.PI);
    const big=phrase==='final'||phrase==='chorus';
    const palette=phrase==='breakdown'||phrase==='verse'?[violet,cyan]:
      phrase==='solo'?[pink,cyan]:big?[gold,pink]:[cyan,pink];
    this.wash(this.front,warm,show?19+4*glow:22,blend);
    this.wash(this.floor,fire?.pad==='crowd'?gold:show?palette[1]:ice,
      fire?.pad==='crowd'?52:show?10+show.energy*10:5,blend);
    for(const f of this.fixtures) {
      const i=f.index,s=i<2?-1:1, back=f.rear, sweep=Math.sin(beat*.626+i*.86);
      let aim:P3,color:P3,power:number;
      if(back){
        const crowd=fire?.pad==='crowd';
        aim=this.v.put((1.57*sweep+.27*s)*(show?1:.34),crowd?1.09:.29,crowd?5.9:2.74+.51*Math.sin(.76*beat+i));
        color=show?palette[i%2]:i%2?pink:cyan;
        power=show?54+(big?44:14)+26*glow:34;
      }else if(lead&&(i===1||i===2)){
        aim=lead;
        color=i===1?warm:ice;
        power=show?87:55;
      }else{
        aim=this.v.put((i-1.5)*.839+.177*sweep,1.13,i===0||i===3?2.073:.745);
        color=show&&i%2?ice:warm;
        power=(show?43+12*glow:29)*(i===3?1.36:1);
      }
      const d=aim.map((v,j)=>v-f.p[j]) as P3;
      const length=Math.hypot(...d);
      for(let j=0;j<3;j++)d[j]/=length;
      if(f.light){
        const dir=f.light.dir;
        for(let j=0;j<3;j++)dir[j]+=(d[j]-dir[j])*blend;
        const n=Math.hypot(...dir)||1;
        for(let j=0;j<3;j++)d[j]=dir[j]/=n;
        this.wash(f.light,color,power,blend);
      }
      f.head.set(f.p,quat.look([0,0,0,1],d));
    }
  }
  fire(c:Cue) {
    const ctx=this.v.g.ctx;
    if(c.pad==='jets'){
      for(const s of [-1,1])ctx.fx?.burst?.('confetti',this.v.put(1.839*s,.433,3.183),
        {dir:[.26,.916,s*.31],scale:this.low?.61:c.bar===finale?1.17:.916});
    }
    if(c.pad!=='spot'){
      this.band.cheer();
      ctx.audio?.play?.('cheer_small',{pos:this.v.put(0,1.088,5.273),gain:c.pad==='jets'?.58:.39});
    }
  }
  remove(){ for(const l of this.all)this.v.g.ctx.gfx.lights.remove(l);this.all.length=0; }
}
