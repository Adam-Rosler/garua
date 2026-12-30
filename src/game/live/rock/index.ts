import { medalOf } from '../../acts/common';
import { T } from '../../util';
import type { BarrioModule } from '../barrio';
import { id,title } from './show';
import { entrance,yaw } from './venue';
import { run } from './run';
import { band } from './real';

export const rock:BarrioModule={
  activities:()=>[{
    id,title,kind:'errand',icon:'note',total:3,r:2.45,mark:true,hours:[19,24],exclusive:true,
    label:T(band+' · Prueba de sonido',band+' · Soundcheck'),
    desc:T('Ajusta la mezcla de Doble Hoja y dirige las luces de su concierto en el pasaje El Suche.',
      'Mix Doble Hoja and cue the lights for their concert in Pasaje El Suche.'),
    closed:T('La consola abre a las 19:00. Tocamos hasta la medianoche.',
      'The desk opens at 7 pm. We play until midnight.'),
    spots:g=>[{id:'el_suche',pos:entrance(g),yaw:-yaw}],
    off:g=>!!(g.live.event||g.goal||g.taxi.on||g.delivery.on||g.visiting||g.shops.busy||g.online?.active||g.travel.busy),
    done:g=>medalOf(g,id),
    best:g=>g.acts.best[id]===undefined?undefined:T('Luces '+g.acts.best[id]+'%','Lights '+g.acts.best[id]+'%'),
    run,
  }],
};
