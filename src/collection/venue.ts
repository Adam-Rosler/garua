import type { Layers, Layer } from '../ui/core/layers';
import type { Game } from '../game/game';
import type { Flow } from '../game/flow';
import type { BarrioModule } from '../game/live/barrio';
import type { ActDef } from '../game/acts';
import { T, floorAt } from '../game/util';
import { street, venue, gallery, unit, storey } from './site';
import { shopPlace } from './place';
import { shopPin, showcase } from './window';

const id='vitrina';
/** On the pavement below the shop's window, looking at it. The racks and models are our staging, not a floor plan or the shop's actual stock. */
function below(g:Game) {
  const pin=shopPin(g);
  if(!pin)return [];
  const at=shopPlace((g.ctx.buildings as any)?.rec?.(pin.b));
  let {x,z}=pin,yaw=0;
  if(at){x=at.x+at.nx*3.2;z=at.z+at.nz*3.2;yaw=at.yaw+Math.PI;}
  else { // tile not loaded yet: the other businesses of the building tell where it stands
    const rest=g.pois.list.filter(p=>p.b===pin.b&&p!==pin);
    if(rest.length)yaw=Math.atan2(rest.reduce((s,p)=>s+p.x,0)/rest.length-x,rest.reduce((s,p)=>s+p.z,0)/rest.length-z);
  }
  return [{id:'pardo610',pos:[x,floorAt(g.ctx,x,z),z] as [number,number,number],yaw}];
}
export async function browseCollection(g:Game,flow?:Flow) {
  const layers:Layers|undefined=(g.ctx.ui as any)?.layers;
  if(typeof document==='undefined'||!layers)return;
  const controller=new AbortController();
  const close=()=>controller.abort();
  flow?.defer(close);
  const press=(k:string)=>document.querySelector<HTMLButtonElement>('#garua-collection .zc-'+k)?.click();
  const shift=(dir:number)=>press(dir>0?'next':'previous');
  const layer:Layer={
    id,el:document.createElement('div'),pauses:true,nav:false,back:close,closed:close,tab:shift,
    key:e=>{
      if(e.code==='ArrowRight'||e.code==='ArrowLeft'){
        if(!e.repeat)shift(e.code==='ArrowRight'?1:-1);
        return true;
      }
    },
    pad:b=>{
      if(b===0){press('spin');return true;}
      if(b===14||b===15){shift(b===15?1:-1);return true;}
    }
  };
  if(controller.signal.aborted)return;
  layers.push(layer);
  try {
    const {openShowroom}=await import('./showroom');
    await openShowroom(g.ctx.settings.user.lang!=='en',controller.signal);
  } finally {layers.remove(layer);}
}
const display:ActDef={
  id,title:T('Pardo a escala','Pardo in miniature'),kind:'tour',icon:'car',total:1,r:2.2,
  label:T('Ver miniaturas en Zoladi Perú','View model cars at Zoladi Perú'),
  desc:T(venue+' · '+street+' · '+gallery+', '+unit+', '+storey+'.º piso. Gira los siete modelos, colecciona sellos en las rutas y guarda una postal.',
    venue+' · '+street+' · '+gallery+', Shop 30, one floor up. Turn seven model cars, collect stamps on road trips and save a postcard.'),
  spots:below,
  done:g=>+(g.acts.times[id]>0),
  run:s=>browseCollection(s.g,s.f),
};
export const vitrina:BarrioModule={activities:()=>[display],mount:showcase};
