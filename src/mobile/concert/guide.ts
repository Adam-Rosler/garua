import type { Labels } from '../story/guide';
import type { Site } from '../navigation';
import { band, credits } from '../../game/live/rock/real';

// Clear places in the surveyed parks, the same as on the desktop (checked by
// tests/world/pena.test.mjs), and the gate to El Suche.
// The stage is inside the courtyard, behind the railings to the west.
export const venues = {
  el_suche: { x:198.42, z:279.86, yaw:-Math.PI/2, name:'Pasaje El Suche' },
  raimondi: { x:-1071, z:301, yaw:3.927, name:'Parque Raimondi' },
  salazar: { x:-272, z:1104, yaw:0, name:'Parque Salazar' },
  tradiciones: { x:883.29, z:68, yaw:2.152, name:'Parque Tradiciones' },
} as const;
export type VenueId = keyof typeof venues;
export const locations = Object.keys(venues) as VenueId[];
export const markers = locations.map(id=>({
  ...venues[id], kind:'place' as const, color:'#ff7598',
  name:(id==='el_suche'?band:'Peña')+' · '+venues[id].name,
}));
export function atVenue(p:Site,radius?:number) {
  for(const id of locations){
    const v=venues[id],reach=radius??(id==='el_suche'?2.45:2.25);
    if((p.x-v.x)**2+(p.z-v.z)**2<=reach*reach)return id;
  }
}
export const open = (id:VenueId,h:number)=>id==='el_suche'?h>=19&&h<24:h>=15&&h<21.5;
export const title = (id:VenueId,t:Labels)=>id==='el_suche'?t('Sube el volumen','Turn It Up'):t('Peña al paso','Sidewalk peña');
export const invitation = (id:VenueId,t:Labels)=>id==='el_suche'?t('Doble Hoja, en vivo','Doble Hoja, live'):title(id,t);
export const liveMusic = (t:Labels)=>t('Música en vivo','Live music');
export const dedication = (t:Labels)=>t(credits.es,credits.en);
export const hours = (id:VenueId,t:Labels)=>id==='el_suche'?t('19:00 – medianoche','7 pm – midnight'):t('15:00 – 21:30','3 pm – 9:30 pm');
