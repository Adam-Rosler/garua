import type { ActDef, Spot } from '../../acts';
import type { Scr } from '../../script';
import type { L } from '../../types';
import { T, ahead, floorAt } from '../../util';
import type { BarrioModule } from '../barrio';
import { raw, Y } from '../deuda/shore';
import { check } from '../sequence';
import { amanecer } from './amanecer';
import { contratos } from './contratos';
import { learn } from './lines';
import { DOOR, history, results, type Id, type Result, type Book } from './stage';
import { teatro } from './teatro';

type Chapter={id:Id;title:L;desc:L;icon:string;run:(s:Scr,spot:Spot)=>Promise<Result>};
const story:Chapter[]=[
  {id:'jose_casa',title:T('Todas las Garzas','Every last Garza'),icon:'photo',
    // the house and everybody in it are fetched when somebody goes there
    run:async(s,spot)=>{const {casa}=await import('./casa');check(s);return casa(s,spot);},
    desc:T('Once casinos con la misma garza. Tello quiere una foto de lo que se paga arriba.','Eleven casinos under the same heron. Tello wants a photo of what gets paid upstairs.')},
  {id:'jose_teatro',title:T('La función fantasma','The phantom show'),icon:'photo',run:teatro,
    desc:T('Una pista de Tello te lleva de un cobrador a una función que nunca se dio.','Follow Tello’s tip about a collector and the show that never opened.')},
  {id:'jose_contratos',title:T('La curva','The bend'),icon:'car',run:contratos,
    desc:T('Los contratos van rumbo al sur. Darío te espera con el carro.','The contracts are headed south. Darío has a car waiting.')},
  {id:'jose_amanecer',title:T('Primera fila','Front row'),icon:'radio',run:amanecer,
    desc:T('Las cuatro y cuarenta. José está en la costa. El precio lo pones tú.','Four forty. José is on the coast. Name your price.')}
];
function chapter({id,icon,title,desc,run}:Chapter):ActDef{
  return {
    id,icon,title,desc,label:title,kind:'errand',r:2.65,exclusive:true,mark:true,total:1,
    spots(g){
      if(id==='jose_casa'){
        // On the pavement, a few steps from the side door and looking along the wall to it.
        const p=ahead(DOOR.pos,DOOR.yaw,1.2,3.4);
        return [{id,pos:[p[0],floorAt(g.ctx,p[0],p[2]),p[2]],yaw:DOOR.yaw+Math.PI/2}];
      }
      if(id==='jose_amanecer')return [{id,pos:raw(63,-2),yaw:Y+Math.PI}];
      const key=id==='jose_teatro'?'para_landing':'faro_kerb';
      const yaw=g.places.yaw(key);
      return [{id,pos:ahead(g.places.p(key),yaw,id==='jose_teatro'?-5.6:-6,id==='jose_teatro'?1.2:3.5),yaw}];
    },
    done:g=>history(g)[id]?1:0,
    best(g){
      const item=history(g)[id],r=item&&results[item.current];if(!r)return;
      const n=' · '+item.seen.length+(id==='jose_amanecer'?'/3':'/2');
      return T(r.es+n,r.en+n);
    },
    async run(s,spot){
      const r=await run(s,spot);
      check(s);
      const g=s.g,book:Book=g.acts.data.jose??={},prev=book[id];
      const seen=new Set(prev?.seen??[]);seen.add(r);
      // The first bribe is a genuine offer. Replaying an ending cannot print cash.
      if(r==='plata'&&!g.flags.joseBribe){
        g.addMoney(10000,T('El precio del libro','Price of the ledger'));
        g.flags.joseBribe=true;
      }
      book[id]={current:r,seen:[...seen]};g.flags[id]=r;
      if(!prev){
        g.addRep('costaverde',r==='plata'?-3:3,id);
        if(r!=='plata')g.addRespect(id==='jose_amanecer'?3:1);
      }
      if(id==='jose_amanecer')g.flags.joseEnding=r;
      const n=story.filter(a=>book[a.id]).length;
      g.hud.toast(results[r],{title:T(`José · ${n}/${story.length}`,`José · ${n}/${story.length}`),kind:r==='plata'?'info':'good',dur:5});
    }
  };
}
export const jose:BarrioModule={activities(){learn();return story.map(chapter);}};
