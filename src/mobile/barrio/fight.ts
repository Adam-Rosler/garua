import type {Pose,Site} from '../navigation';
import {aim,distance} from '../streets';
import {delta} from '../graphics';
import type {City,Script} from './scene';
import type {Extra} from './actor';

export interface Ring {
  c:City;men:Extra[];hp:Map<Extra,number>;stagger:Map<Extra,number>;site:Site;
  /** somebody to look for on the map */ mark(foe:Extra):void;
  sound(at:Extra):void;
  /** the scene was cleared away by the last blow */ over():boolean;
}
/** One of them felt a punch: a blow less, a stagger, and at the end the pavement. */
export function punch(r:Pick<Ring,'hp'|'stagger'>,who:Extra,hard:boolean) {
  if(who.down>0)return;
  const left=(r.hp.get(who)??1)-(hard?.55:.34);
  r.hp.set(who,left);r.stagger.set(who,.5);
  who.stop();who.action='clip:hit_body_f';
  if(left<=0)who.down=7;
}
/** Fists in the street against the player. 'won', or 'left' when the player drove off, ran, or let it drag on. */
export function* fight(r:Ring):Script<'won'|'left'> {
  const {c}=r,pos=c.player.pos as Pose,swing=new Map<Extra,number>(r.men.map((x,i)=>[x,.6+i*.55]));
  let time=0;
  for(;;) {
    const dt=yield;
    time+=dt;
    const alive=r.men.filter(x=>(r.hp.get(x)??0)>0&&x.down<=0);
    if(!alive.length)return 'won';
    if(c.player.car||distance(r.site,pos)>45||time>55)return 'left';
    r.mark(alive[0]);
    for(const foe of alive) {
      if((r.stagger.get(foe)??0)>0){foe.stop();continue;}
      const d=distance(foe,pos),cd=(swing.get(foe)??0)-dt;
      swing.set(foe,cd);
      if(d>1.35){foe.look=undefined;foe.action=undefined;foe.go({x:pos.x,z:pos.z},2.7,1.15);continue;}
      foe.stop();foe.look=pos;
      if(cd<=0) {
        swing.set(foe,1.65);foe.action='clip:hook_r';
        void c.ui.audio.play('punch_whoosh_1',.5);
        if(!c.player.car&&distance(foe,pos)<1.65&&Math.abs(delta(foe.yaw,aim(foe,pos)))<1.1) {
          r.sound(foe);c.harm(.07);
          if(r.over())return 'left';
        }
      } else if(cd<1.05)foe.action='clip:fight_idle';
    }
  }
}
