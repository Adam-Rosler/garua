import {CLOTH,HAIR,SKIN} from '../../player/identity';
import {plain,type Look,type Part} from './choices';

export interface ColorSpec {
  top:string; bottom:string; shoes:string; hair:string; skin:string;
}

export const hairIds=Object.keys(HAIR);
export const skinIds=['propio',...Object.keys(SKIN).filter(id=>id!=='propio')];
const hair=hairIds.map(id=>HAIR[id]);
const skin=skinIds.map(id=>SKIN[id]);
const cloth=(colours:string[])=>['',...colours];
export const swatches:Record<Part,string[]>={
  top:cloth(CLOTH.top),bottom:cloth(CLOTH.bottom),shoes:cloth(CLOTH.shoes),
  hair:hair.map(row=>row.sw),skin:skin.map(row=>row.sw)
};
export const hairLabels=hair.map(row=>row.t);

export const clothLabels:Record<string,[string,string]>={
  '#7d1f2b':['Guinda','Burgundy'],'#b03a28':['Ladrillo','Brick'],'#c2621c':['Naranja','Orange'],
  '#d19a2a':['Ocre','Ochre'],'#6f7d3b':['Oliva','Olive'],'#1f4a40':['Verde botella','Bottle green'],
  '#28707a':['Turquesa','Teal'],'#50718a':['Celeste','Sky blue'],'#26334d':['Azul noche','Midnight'],
  '#5b3a66':['Morado','Purple'],'#b98f62':['Arena','Sand'],'#e2d8c3':['Crema','Cream'],
  '#7c7f83':['Gris','Grey'],'#1a1b1f':['Carbón','Charcoal'],'#1d1f24':['Grafito','Graphite'],
  '#3d4f66':['Azul acero','Steel blue'],'#6f8aa3':['Mezclilla','Denim'],'#33456a':['Añil','Indigo'],
  '#17332d':['Verde pino','Pine green'],'#5a5548':['Piedra','Stone'],'#8a7350':['Canela','Cinnamon'],
  '#4b3a2c':['Cacao','Cocoa'],'#d8cfba':['Lino','Linen'],'#141414':['Negro','Black'],
  '#3b2a20':['Café','Coffee'],'#6b5844':['Cuero','Leather'],'#9a7a5a':['Caramelo','Caramel'],
  '#e6e0d2':['Marfil','Ivory']
};

export function colorsOfLook(look?:Look):ColorSpec{
  if(!look)return {top:'',bottom:'',shoes:'',hair:'propio',skin:'propio'};
  return {
    top:swatches.top[look.top]??'',
    bottom:swatches.bottom[look.bottom]??'',
    shoes:swatches.shoes[look.shoes]??'',
    hair:hairIds[look.hair]??'propio',
    skin:skinIds[look.skin]??'propio',
  };
}

export function lookFromColors(c?:Partial<ColorSpec>|null):Look|undefined{
  if(!c)return undefined;
  const out=plain();
  const find=(list:string[],v?:string)=>v?Math.max(0,list.indexOf(v.toLowerCase())):0;
  out.top=find(swatches.top,c.top);
  out.bottom=find(swatches.bottom,c.bottom);
  out.shoes=find(swatches.shoes,c.shoes);
  out.hair=c.hair?Math.max(0,hairIds.indexOf(c.hair)):0;
  out.skin=c.skin?Math.max(0,skinIds.indexOf(c.skin)):0;
  return out.top||out.bottom||out.shoes||out.hair||out.skin?out:undefined;
}

export function hasCustomColors(c?:Partial<ColorSpec>|null):boolean{
  if(!c)return false;
  return Boolean(c.top||c.bottom||c.shoes||(c.hair&&c.hair!=='propio')||(c.skin&&c.skin!=='propio'));
}

function linear(hex:string){
  return [1,3,5].map(offset=>{
    const c=parseInt(hex.slice(offset,offset+2),16)/255;
    return c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4);
  });
}

// IDs match the optional region texture. The luminance of each material in
// the original model sets its neutral point, just as in the desktop wardrobe.
export function paletteFromColors(c:ColorSpec,avg:number[]){
  const colors=Array.from({length:6},()=>[1,1,1,0]);
  const sk=SKIN[c.skin]?.mul??[1,1,1];
  colors[1]=[sk[0],sk[1],sk[2],0];
  for(const [i,key] of (['top','bottom','shoes','hair'] as const).entries()){
    const val=c[key];
    if(!val||(key==='hair'&&val==='propio'))continue;
    const rgb=key==='hair'?HAIR[val]?.c:/^#[0-9a-f]{6}$/i.test(val)?linear(val):null;
    if(!rgb)continue;
    const lum=Math.max(.006,avg[i]||.2);
    colors[i+2]=[...rgb.map(v=>v/lum),key==='hair'?.94:.96];
  }
  return colors;
}

export function palette(look:Look,avg:number[]){
  return paletteFromColors(colorsOfLook(look),avg);
}
