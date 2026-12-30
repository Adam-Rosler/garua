// The rules of a quarrel between drivers. The desktop's own machine
// (game/live/bocina/fsm.ts) pulls the whole story library into the download, so
// the phone carries this copy and tests/mobile/barrio.test.mjs plays thousands
// of random quarrels through both of them and expects the same end each time.
import {texts,type Pair} from './texts';

export type Weapon='none'|'blade'|'handgun';
export type Ending='defused'|'stopped_aggressor'|'backed_away'|'chaotic';
type End={cash:number;medal:number;police:boolean;text:Pair};
export class Temper {
  tension=.25;
  stance:'uncommitted'|'defuse'|'back_away'|'intervene'|'hostile'='uncommitted';
  escalation:Weapon='none';
  outcome?:Ending;
  phase:'approach'|'brake'|'argue'|'brawl'|'escalate'|'resolve'|'done'='approach';
  hitAggressor=false;hitVictim=false;fired=false;stopped=false;
  readonly plan:Weapon;
  constructor(seed:number){this.plan=texts.rage.plan[Math.abs(Math.floor(seed))%10];}
  advance(next:'brake'|'argue'|'brawl') {
    this.phase=next;
    this.tension=Math.max(this.tension,{brake:.35,argue:.55,brawl:.75}[next]);
  }
  private heat(n:number){this.tension=Math.min(1,this.tension+n);}
  /** Asking for calm works with empty hands and one more firm word. */
  defuse(gun:boolean,firm:boolean) {
    if(gun){this.stance='hostile';this.heat(.45);return false;}
    if(!firm){this.stance='intervene';this.heat(.35);return false;}
    this.stance='defuse';this.tension=.1;this.outcome='defused';this.phase='resolve';
    return true;
  }
  back(){if(this.stance==='uncommitted')this.stance='back_away';}
  intervene(){this.stance='intervene';this.heat(.25);}
  hit(victim:boolean,gun:boolean) {
    if(gun)this.fired=true;
    if(victim){this.hitVictim=true;this.stance='hostile';this.heat(.45);}
    else {this.hitAggressor=true;if(this.stance!=='hostile')this.stance='intervene';this.heat(.25);}
  }
  snap(hp:number,seconds:number):Weapon {
    if(this.escalation!=='none'||this.plan==='none')return this.escalation;
    if(hp>.72&&seconds<3.2&&this.tension<.92)return 'none';
    this.phase='escalate';this.tension=1;
    return this.escalation=this.plan;
  }
  stop(){this.stopped=true;this.phase='resolve';}
  end():End&{outcome:Ending} {
    const o:Ending=this.outcome==='defused'&&!this.hitVictim&&!this.fired?'defused':
      this.hitVictim||this.fired&&!this.stopped?'chaotic':
      this.stopped&&(this.stance==='intervene'||this.hitAggressor)?'stopped_aggressor':
      this.stance==='hostile'?'chaotic':'backed_away';
    this.outcome=o;this.phase='done';
    const key=o==='stopped_aggressor'?this.fired?'reckless':this.escalation==='none'?'stopped':'armed':{defused:'defused',chaotic:'chaos',backed_away:'away'}[o];
    return {...texts.rage.ends[key],outcome:o};
  }
}
