import {Sparring,TARGET} from '../../game/acts/sparring';
import type {Pose} from '../navigation';
import {aim,along,distance} from '../streets';
import {Scene,type City,type Script} from './scene';
import type {Ask} from './ask';
import type {Extra,Hold,Role} from './actor';
import {Pad} from './pad';
import {spots} from './texts';

/** Friendly boxing by the railing of Parque Kennedy. Same spot, same score and
 * same timing as on the desktop; nobody loses health over it. */
export const ring:Pose={x:spots.ring[0],y:spots.ring[1],z:spots.ring[2],yaw:spots.ring[3]};
const luna:Role={name:'Luna',model:'f_adult_17',fallback:2,coat:0x178a86};
const crowd:[Role,number,number][]=[
  [{name:'Vecino',model:'m_adult_03',fallback:7,coat:0x46608c},2.3,-.9],
  [{name:'Vecina',model:'f_adult_13',fallback:8,coat:0xb06a3c},2.5,1],
];
const clips={jab:'clip:punch_l',hook:'clip:hook_r',hit:'clip:hit_body_f',guard:'clip:block_idle',parry:'clip:block_hit',ready:'clip:fight_idle'} as const;
const medals=[['Sin medalla','No medal'],['Bronce','Bronze'],['Plata','Silver'],['Oro','Gold']] as const;
export class Bout extends Scene {
  readonly id='boxing';
  readonly at=ring;
  readonly pad:{current?:Pad};
  private luna:Extra;
  private fight?:Sparring;
  private last:string[]=[];
  private show=0;
  constructor(c:City,ask:Ask,hand:Hold,pad:{current?:Pad}) {
    super(c,ask,hand);
    this.pad=pad;
    ring.y=c.world.height(ring.x,ring.z,ring.y);
    this.luna=this.add(luna,{...this.spot(.82),yaw:ring.yaw+Math.PI/2},.3);
    this.glove(this.luna.hold,'blue');
    for(const [role,d,side] of crowd) {
      const q=this.foot(along(ring,d,side),ring.y);
      if(q){const a=this.add(role,{...q,yaw:aim(q,ring)},side);a.look=ring;}
    }
    this.start();
  }
  /** Along the strip, in metres right of its middle. */
  private spot(x:number):Pose{const q=along(ring,0,x);return {...q,y:this.c.world.height(q.x,q.z,ring.y),yaw:ring.yaw};}
  private glove(hold:Hold,color:'red'|'blue'){hold.put('left',`glove_${color}_l`);hold.put('right',`glove_${color}_r`);}
  protected tick(dt:number) {
    if(this.fight)return;
    // She keeps warm: a few combinations into the air.
    this.show+=dt;
    const k=this.show%6.4,{luna}=this,near=distance(luna,this.pos)<4.5;
    luna.look=near?this.pos:undefined;
    luna.action=!near&&(k>4&&k<4.45||k>5.3&&k<5.75)?clips.jab:!near&&k>4.6&&k<5.2?clips.hook:clips.ready;
  }
  protected *script():Script {
    for(;;) {
      let go=false;
      this.offers=[{at:this.luna,r:2.5,label:this.t('Boxear con Luna','Box with Luna'),act:()=>{go=true;}}];
      yield* this.until(()=>go);
      this.offers=[];
      yield* this.bout();
      yield* this.wait(2);
    }
  }
  private pose(who:0|1,dt:number) {
    const side=who?this.fight!.rival:this.fight!.me,facing=who?-1:1,{pose}=side;
    const walk=pose==='ready'&&Math.abs(side.speed)>.32,clip=walk?side.speed>0?'clip:fight_walk_f':'clip:fight_walk_b':clips[pose];
    const full=pose==='jab'?.2:pose==='hook'?.33:0,lunge=full?.1*Math.sin(Math.PI/2*Math.min(2,side.age/full)):0;
    const q=this.spot(side.x+facing*lunge),yaw=ring.yaw-facing*Math.PI/2,key=pose+(full||pose==='hit'||pose==='parry'?'':clip);
    if(this.last[who]!==key||full&&side.age<dt*1.01) {
      this.last[who]=key;
      const {audio}=this.c.ui;
      if(full&&side.age<=dt*1.01)void audio.play('punch_whoosh_1',.45,who?1:1.08);
      if(pose==='parry')void audio.play('punch_2',.4,1.35);
      if(pose==='hit')void audio.play('punch_2',.62);
    }
    if(who)Object.assign(this.luna,q,{yaw,action:clip});
    else {const {player}=this.c;Object.assign(player.pos,q,{yaw});player.gesture=clip;player.speed=0;}
  }
  private *bout():Script {
    const {c,t}=this,{player}=c,weapon=player.weapon,book=c.ui.profile.street,fight=this.fight=new Sparring();
    const pad=this.pad.current=new Pad(c);
    this.busy=true;this.last=[];
    c.talk.clear();
    if(weapon!=='fists')player.gear('fists');
    this.luna.look=undefined;
    this.glove(this.hand,'red');
    let open=true;
    const end=()=>{
      if(!open)return;
      open=false;
      pad.close();this.pad.current=undefined;this.fight=undefined;this.busy=false;
      this.hand.take('left');this.hand.take('right');
      player.gesture=undefined;if(weapon!=='fists')player.gear(weapon);
      c.frame();
    };
    this.defer(end);
    try {
      let countdown=2.4,view=0;
      pad.draw(fight,countdown);
      while(!fight.over&&!pad.left) {
        const dt=yield;
        if(countdown>0) {
          const n=Math.ceil(countdown);
          countdown=Math.max(0,countdown-dt);
          pad.read();
          if(Math.ceil(countdown)!==n)void c.ui.audio.play(countdown?'ui_objective':'ui_checkpoint',.5);
        } else fight.step(dt,pad.read());
        this.pose(0,dt);this.pose(1,dt);
        if((view-=dt)<=0){view=.5;c.frame(this.luna);}
        pad.draw(fight,countdown);
      }
      if(pad.left)return;
      const a=fight.me.score,b=fight.rival.score,rank=fight.won?a===TARGET&&b===0?3:a-b>=2?2:1:0;
      void c.ui.audio.play(rank?'ui_checkpoint':'ui_objective',.7);
      player.gesture=fight.won?'clip:$_cheer_01':'clip:$_claphands_01';
      this.luna.action=b>a?'clip:$_cheer_01':'clip:$_claphands_01';
      for(const w of this.cast)if(w!==this.luna)w.action='clip:$_claphands_01';
      if(rank) {
        if(rank>book.boxing)book.boxing=rank;
        book.lead=Math.max(book.lead,a-b);
        c.notify(t(`${medals[rank][0]} · ${a} a ${b}`,`${medals[rank][1]} · ${a} to ${b}`),4200);
      } else c.notify(t('Vuelve cuando quieras la revancha.','Come back for a rematch anytime.'),3600);
      c.save();
      yield* this.wait(2.1);
      for(const w of this.cast)w.action=undefined;
    } finally {end();}
  }
}
