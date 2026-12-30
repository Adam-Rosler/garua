import type { Buildings } from '../world/buildings/service';
import type { Destruct } from '../destruct';
import type { MeshData, ModelHandle } from '../gfx/scene';
import type { Game } from '../game/game';
import type { BarrioService } from '../game/live/barrio';
import { combine } from '../game/live/pena/luthier';
import { thing, type Thing } from '../game/acts/shapes';
import { box, rod } from '../game/dressing';
import { venue } from './site';
import { shopPlace, type ShopHost } from './place';

const windows = new WeakMap<object,Map<boolean,ModelHandle>>();
/** racks of model cars behind the glass. street: on both sides of a shop door; otherwise side by side and lower, for a window upstairs */
function cabinet(g:Game,street:boolean) {
  const {scene,mats}=g.ctx.gfx;
  const known=windows.get(scene)??new Map<boolean,ModelHandle>();
  windows.set(scene,known);
  const old=known.get(street);
  if(old)return old;
  const rows=street?6:5,offset=street?1.178:.612,high=.1+rows*.39;
  function mat(s:string,c:[number,number,number],roughness=.37,metalness=.1) {
    const name='coleccion/'+s;
    return mats.has(name)?mats.id(name):mats.define({name,baseColor:[...c,1],roughness,metalness});
  }
  const cream=mat('hueso',[.93,.86,.65]),blue=mat('acero',[.018,.087,.168]),red=mat('lacre',[.91,.094,.023]),
        black=mat('rueda',[.015,.013,.012],.76,0),ice=mat('cristal',[.036,.098,.132],.16,.65),
        tin=mat('aro',[.65,.62,.54],.23,.72);
  const paint=[red,mat('hoja',[.04,.45,.31]),cream,mat('oro',[1,.54,.017]),mat('brisa',[.05,.41,.74]),mat('vino',[.41,.009,.02])];
  function build(details:boolean) {
    const pieces:MeshData[]=[];
    const rect=(m:number,x:number,y:number,z:number,w:number,h:number,d:number)=>
      pieces.push(box(w/2,h/2,d/2,m,[x,y,z]));
    // Left and right door jambs stay clear. The racks project just 12 cm
    // out from the glass, within the collision margin of the window frame.
    for(const side of [-1,1]) {
      const x=side*offset;
      rect(blue,x,.27,.017,1.197,high,.028);
      for(const dir of [-1,1])rect(tin,x+dir*.594,.268,.071,.016,high,.097);
      for(let i=0;i<rows;i++) {
        const y=.33+i*.39;
        rect(cream,x,y-.028,.076,1.16,.022,.094);
        rect(red,x,y-.024,.127,1.16,.012,.008);
        for(let j=0;j<4;j++){
          const X=x+(j-1.5)*.28;
          const c=paint[(i*3+j+side+2+(i%3))%paint.length];
          // The header, hang tab, contrasting cards and printed bars are scenery.
          rect((i+j)%4===0?red:cream,X,y+.08,.039,.251,.279,.011);
          rect(blue,X,y+.252,.051,.252,.061,.012);
          rect(red,X-.067,y+.275,.061,.088,.017,.007);
          if(!details){rect(c,X,y+.012,.08,.189,.086,.068);continue;}
          rect(black,X,y+.332,.05,.05,.013,.008);
          rect(tin,X+.058,y+.28,.062,.096,.008,.009);
          rect(blue,X-.041,y+.205,.053,.126,.012,.005);
          rect(blue,X-.063,y+.186,.053,.082,.008,.005);
          const l=(2*i+j+side+1)%5===0?.234:.192;
          const long=l>.2;
          // Two-tone microbuses, compact cars and pickups.
          rect(c,X,y+.026,.081,l,.045,.078);
          const cab=long?.2:j===0?.066:.111,h=long?.066:.033;
          const shift=long?0:j===0?.031:-.01;
          rect(ice,X+shift,y+.071,.078,cab,h,.069);
          rect(c,X+shift,y+.071,.115,.007,h,.006);
          rect(long?cream:c,X+shift,y+.071+h,.078,cab+.004,.009,.072);
          if(long)rect(cream,X,y+.05,.123,l,.012,.006);
          for(const d of [-1,1]){
            const w=X+d*l*.31;
            pieces.push(rod([w,y+.022,.083],[w,y+.022,.127],.023,black,10));
            pieces.push(rod([w,y+.022,.128],[w,y+.022,.131],.012,tin,8));
          }
        }
      }
    }
    return combine(pieces);
  }
  const h=scene.registerModel('coleccion/vidrieras'+(street?'':'-alto'),[[build(true)],[build(false)]],[12,58]);
  known.set(street,h);
  return h;
}

/** the shop on the public list of places: its spot on the pavement and the building it is in */
export const shopPin=(g:Game)=>g.pois.list.find(p=>p.name===venue&&!!p.b);

export function showcase(g:Game):BarrioService {
  let prop:Thing|undefined, timer=0, known='';
  const clear=()=>{prop?.remove();prop=undefined;timer=0;};
  return {clear,reset:clear,dispose:clear,update(dt){
    if((timer-=dt)>0)return;
    timer=.42;
    const pin=shopPin(g),id=pin?.b;
    if(!pin||!id||!g.ctx.gfx?.scene?.registerModel){if(prop)clear();return;}
    const dx=g.pos[0]-pin.x,dz=g.pos[2]-pin.z;
    if(dx*dx+dz*dz>2916){if(prop)clear();return;}
    const plan=(g.ctx.buildings as Buildings|undefined)?.planNow?.(id),at=shopPlace(plan?.rec as ShopHost|undefined);
    if(!plan||!at||(g.ctx.destruct as Destruct|undefined)?.state?.(id)?.ruin){
      if(prop)clear();return;
    }
    if(known!==id){known=id;g.acts.forget('vitrina');} // the exact place in front of the window is known now
    if(!prop){
      const y=plan.origin[1]+(plan.levels[at.floor]?.y??at.lift);
      prop=thing(g,cabinet(g,!at.floor),[at.x+at.nx*.017,y-(at.floor?.2:0),at.z+at.nz*.017],[0,Math.sin(at.yaw/2),0,Math.cos(at.yaw/2)]);
    }
  }};
}
