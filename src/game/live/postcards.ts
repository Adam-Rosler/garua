// A fork can add a short, replayable story without writing a script.
// The checked-in list is empty. See examples/ in the public repository.
import type { ActDef } from '../acts';
import type { P3 } from '../types';
import type { Game } from '../game';
import type { BarrioModule } from './barrio';
import { floorAt, T } from '../util';
import places from '../story/places.json';
import { START } from '../ahora/ideas';
import data from './postcards.json';

import { readCards, trial, type Card } from '../../taller/card';

function point(g:Game,name:string):P3 {
  // In the park a card begins and ends on the open square, not on the fenced lawn.
  const [x,y,z]=name==='kennedy'?START.p:places[name].p;
  return [x,floorAt(g.ctx,x,z,y),z];
}
function play(card:Card):ActDef {
  const id='postal_'+card.id;
  return {
    id,title:card.title,desc:card.description,icon:'star',kind:'tour',
    label:T('Leer la postal','Read the postcard'),r:2.6,total:1,
    spots:g=>[{id,pos:point(g,card.start),yaw:card.start==='kennedy'?START.yaw:places[card.start].yaw??0}],
    done:g=>+(g.acts.times[id]>0),
    async run(s){
      const selected=await s.choice(card.question,card.options.map(v=>v.text),{label:id,fallback:0});
      const pick=card.options[selected];
      if(!pick)return;
      const target=point(s.g,pick.place);
      await s.goTo(target,{r:5,goal:pick.goal});
      await s.use(target,pick.goal,{r:4,hold:.3,mark:true,goal:pick.goal});
      s.g.hud.toast(pick.ending,{title:card.title,dur:7,kind:'good'});
    }
  };
}
export const postcards=(trial?[trial]:readCards(data)).map(play);
export const custom:BarrioModule={activities:()=>postcards};

