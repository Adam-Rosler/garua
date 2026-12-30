import type {Part} from '../models';

const actor=(name:string,model:string,fallback:number,coat:number,scale=1):Part&{name:string}=>({name,model,fallback,coat,scale});
// The same adult models as the desktop scenes. Each backup is an adult
// already present in the basic phone cast, for interrupted optional downloads.
export const cast={
  jose:actor('José','m_business_05',5,0x92305c,.955),
  dario:actor('Darío','m_business_02',7,0xf5dab0,.972),
  jose_sergio:actor('Sergio','m_adult_11',11,0x404d67),
  tello:actor('Capitana Tello','f_business_03',4,0x1e3357),
  maca_pepa:actor('Pepa','f_adult_14',6,0x9a2544),
  maca_vincho:actor('Vincho','m_adult_11',11,0x182c53),
  maca_ceci:actor('Mamá','f_adult_02',10,0xb35136,.946),
  teo_ada:actor('Ada','f_adult_14',6,0x167774),
  teo_fina:actor('Fina','f_adult_13',8,0xbb543b),
  teo_milo:actor('Milo','m_adult_02',3,0x902546),
  teo_lia:actor('Lía','f_adult_04',12,0x1e365a),
  teo_bolo:actor('Bolo','m_adult_11',11,0x667347),
  pocha:actor('Tía Pocha','f_adult_02',10,0xba5531,.905),
  quincena:actor('Quincena','m_adult_07',1,0x192f52),
  fideo:actor('Fideo','m_adult_02',1,0x8e2845,.954),
  ladrillo:actor('Ladrillo','m_adult_06',3,0x57613a,1.06),
  notario:actor('El Notario','m_business_04',5,0x26262c,.965),
  nieves:actor('Señorita Nieves','f_business_01',4,0x393746),
  wilmer:actor('Don Wilmer','m_security_01',7,0x365579),
  boss:actor('El Jefe','m_business_02',5,0x141417),
};
export type Actor=keyof typeof cast;
const names:Record<string,string>={maca:'Maca',teo:'Teo',hernando:'Radio Neblina',cusi:'Sereno Cusi',madre:'Mamá'};
export function speaker(key:string){
  return cast[key as Actor]?.name??names[key]??key;
}
