import type {City} from './scene';
import type {Hold} from './actor';
import {carryPlate} from './actor';
import {texts} from './texts';
import type {PropId} from '../models/props';
import {serving} from '../../game/live/sabor/menu';
import {YAPA,addEnergy} from '../../game/live/sabor/food';

/** Everything the player eats, now or later: bite by bite, health comes back. */
export class Kitchen {
  private meal?:{id:string;left:number;rate:number;given:number;time:number;hands:boolean;energy:number;yapa:boolean;health:number;held:number;/** seconds the camera still looks at the plate */ show:number};
  constructor(private c:City,private hold:Hold) {}
  get eating(){return !!this.meal;}
  get book(){return this.c.ui.profile.street;}
  name(id:string){const [es,en]=texts.food[id].name;return this.c.ui.say(es,en);}
  get stock(){return Object.entries(this.book.bag).filter(([id,n])=>n>0&&texts.food[id]);}
  /** «+60 salud · +30 energía», the same words on every menu. */
  effect(id:string,yapa=false){const f=texts.food[id],t=this.c.ui.say;return [f.hp||yapa?t(`+${f.hp+(yapa?YAPA:0)} salud`,`+${f.hp+(yapa?YAPA:0)} health`):'',f.energy?t(`+${f.energy} energía`,`+${f.energy} energy`):''].filter(Boolean).join(' · ');}
  /** The biggest plate that is not wasted on a scratch. */
  best(missing:number) {
    const list=this.stock.map(([id])=>id).sort((a,b)=>texts.food[a].hp-texts.food[b].hp);
    return list.find(id=>texts.food[id].hp>=missing*100)??list[list.length-1];
  }
  pack(id:string,yapa=false,n=1) {
    this.book.bag[id]=Math.min(20,(this.book.bag[id]??0)+n);
    if(yapa)this.heal(YAPA/100);
    this.c.notify(this.c.ui.say(`${this.name(id)}: va en tu mochila. Cúrate cuando quieras.`,`${this.name(id)}: in your backpack. Heal whenever you like.`),3400);
    this.c.save();
  }
  fromBag(id:string) {
    const {bag}=this.book;
    if(!bag[id]||this.meal)return false;
    if(--bag[id]<=0)delete bag[id];
    this.eat(id,{});
    this.c.save();
    return true;
  }
  eat(id:string,{yapa=false,seconds=7,show=false}:{yapa?:boolean;seconds?:number;show?:boolean}) {
    this.finish();
    const hp=(texts.food[id].hp+(yapa?YAPA:0))/100;
    this.meal={id,left:hp,rate:hp/seconds,given:0,time:0,hands:false,energy:texts.food[id].energy/Math.max(.001,hp),yapa,health:this.c.player.health,held:this.book.held,show:show&&serving(id).plate.startsWith('plate_')?3.2:0};
  }
  private heal(n:number){const got=this.c.player.heal(n);if(got>0)this.c.healed();return got;}
  /** Plate in hand while standing. Walking on wraps it up and keeps the taste. */
  update(dt:number) {
    const {meal,hold}=this,{player}=this.c;
    if(player.energy>0||this.book.energy>0)this.book.energy=Math.round(player.energy);
    if(!meal)return;
    // A blow or a thief's hand knocks the plate down: what was eaten stays, the rest lies on the pavement.
    if(player.health<meal.health-.004||this.book.held>meal.held){this.spill();return;}
    const still=!player.car&&player.speed<.2&&!player.striking;
    if(still!==meal.hands) {
      meal.hands=still;
      const dish=serving(meal.id,texts.food[meal.id].drink);
      if(still&&dish.plate!=='cup') {
        if(dish.hand)hold.put('right',dish.plate as PropId,[0,.01,.03]);
        else hold.put('left',dish.plate as PropId,[0,.03,0],[0,0,0],1,true);
        if(dish.tool==='skewer_done')hold.put('right','skewer_done',[0,0,0],[Math.PI/2,0,0]);
      } else {hold.take('left');hold.take('right');}
      player.gesture=still?'clip:eat_stand':undefined;
    }
    if(still&&hold.has('left')&&player.model.motion)carryPlate(player.model.motion);
    if(meal.show>0&&meal.hands) {
      const {x,y,z,yaw}=player.pos,s=Math.sin(yaw),k=Math.cos(yaw);
      // over the left palm, where the plate rests
      if(meal.show===3.2)this.c.peek?.({x:x+s*.86+k*.1,y:y+1.62,z:z+k*.86-s*.1},{x:x+s*.31+k*.1,y:y+1.12,z:z+k*.31-s*.1});
      if((meal.show-=dt)<=0)this.c.peek?.();
    }
    meal.time+=dt;
    const bite=Math.min(meal.left,meal.rate*dt);
    meal.left-=bite;meal.given+=player.heal(bite);
    if(meal.energy)player.energy=addEnergy(player.energy,bite*meal.energy);
    meal.health=player.health;
    if(meal.left<=1e-6) {
      const {id,yapa,given}=meal;
      this.finish();
      if(given>.005)this.c.healed();
      this.c.notify(this.name(id)+': '+this.effect(id,yapa),3000);
    }
  }
  /** Put the plate down. Whatever was left on it still counts. */
  finish() {
    if(!this.meal)return;
    const {player}=this.c,{left,energy}=this.meal;
    if(left>0){player.heal(left);if(energy)player.energy=addEnergy(player.energy,left*energy);}
    this.drop();
  }
  spill() {
    if(!this.meal)return;
    this.drop();
    this.c.notify(this.c.ui.say('¡Se te cayó el plato! Lo comido no te lo quita nadie.','You dropped the plate! Nobody can take what you already ate.'),3400);
  }
  private drop() {
    if(this.meal!.show>0)this.c.peek?.();
    this.meal=undefined;
    this.hold.take('left');this.hold.take('right');
    this.c.player.gesture=undefined;
  }
}
