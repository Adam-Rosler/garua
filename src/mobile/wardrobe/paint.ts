import * as T from 'three';
import {loadGBin} from '../../core/gbin';
import {colorsOfLook,paletteFromColors,type ColorSpec} from './palette';
import type {Look} from './choices';
import type {Lead} from '../story/records';

export type Fabric={
  header:string;fragment:string;uniforms:Record<string,{value:unknown}>
};

/** Brightness of the hair painted on the scalp against that of the hair strips,
 * from the character manifest. Bodies that are not listed differ by less than 15%. */
export const SCALP:Record<string,number>={
  f_adult_02:1.2,f_adult_07:1.46,f_adult_09:0.76,f_adult_14:0.6,
  f_business_02:2.26,f_business_03:1.3,f_business_04:0.83,f_medical_02:0.84,
  f_medical_03:0.87,f_party_02:1.28,f_sport_02:1.76,m_adult_05:1.35,
  m_adult_07:2.16,m_adult_08:1.76,m_adult_09:2.04,m_adult_10:1.25,
  m_business_01:1.19,m_business_02:1.47,m_gardener_01:1.34
};

/** Mean brightness (log2) of hair strips, scalp and face, and how much of the
 * differences between strands a dye keeps: the lighter it is, the less.
 * Same rule as in material.wgsl on the desktop. */
export function strandLevels(dye:number[],avg:number,scalp=1,face=.2){
  const log=(v:number)=>Math.log2(Math.max(.0005,v));
  const keep=.9-.9*Math.sqrt(.2126*dye[0]+.7152*dye[1]+.0722*dye[2]);
  return [log(avg),log(avg*scalp),log(face),Math.min(.85,Math.max(.35,keep))];
}

const header=`
  uniform sampler2D regions;
  uniform vec2 regionUV;
  uniform vec4 fabric[6];
  uniform vec4 strands;
  uniform float headStep;
  // Share of hair around a point of the region map, without steps between texels.
  float hairNear(vec2 at){
    vec2 cell=vec2(textureSize(regions,0))/headStep,p=at*cell,n=floor(p),f=fract(p)-.5;
    vec2 a=.5*(.5-f)*(.5-f),b=.75-f*f,c=.5*(.5+f)*(.5+f);
    float sum=0.;
    for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){
      float id=texture2D(regions,(n+.5+vec2(x,y))/cell).r*255.;
      vec2 w=vec2(x<0?a.x:x>0?c.x:b.x,y<0?a.y:y>0?c.y:b.y);
      sum+=step(4.5,id)*w.x*w.y;
    }
    return sum;
  }
`;
const fragment=`
  vec2 lookup = vec2(vMapUv.x, vMapUv.y * regionUV.x + regionUV.y);
  int area = abs(vPart - 1.) < .5 ? 5 : int(texture2D(regions,lookup).r * 255. + .5);
  vec4 selected = fabric[clamp(area,0,5)];
  float grey = dot(surface.rgb, vec3(.2126,.7152,.0722));
  // Colours follow the photographed folds, stitching and ambient shading.
  vec3 colour = grey * selected.rgb;
  float weight = selected.a;
  bool head = vPart < .5;
  bool hair = fabric[5].a > 0. && (area == 5 || head && area == 1);
  if(hair) {
    // Dark gaps between photographed strands fill with light under a light dye,
    // or cropped hair looks spotted. Strands lighter than the rest hold less dye.
    const vec3 luma = vec3(.2126,.7152,.0722);
    vec3 dye = fabric[5].rgb;
    float own = head ? strands.y : strands.x, full = dot(dye,luma);
    float far = log2(max(grey,1e-4)) - own;
    // Share of hair around this point. At the edge skin shines through: that is no
    // light strand and would draw a pale line.
    float near = head ? hairNear(lookup) : 1., lit = min(far,4.*smoothstep(.95,1.,near));
    float y = full * exp2(lit*strands.w), over = max(y-.34,0.);
    y = max(y-over+over/(1.+over/.36),1e-5);
    vec3 pale = pow(max(dye,vec3(1e-4)),vec3(clamp(log(y)/log(full),.45,1.)));
    colour = min(pale*y/dot(pale,luma),vec3(.8));
    weight = 1.;
    if(head) {
      // Painted hair ends where the photograph turns from hair to skin. Where both
      // are equally bright (grey hair, dark skin) only the region map can tell.
      float skin = strands.z-own, gap = max(skin,.8);
      float fade = smoothstep(0.,.3,near)*max(1.-smoothstep(.35*gap,.85*gap,far),smoothstep(.7,1.,near));
      weight = mix(smoothstep(.2,.8,near),fade,smoothstep(.8,1.6,skin));
    }
  }
  // Retain the folds in light cloth that started out dark.
  vec3 highlights = max(colour - .55,vec3(0.));
  if(!hair)colour = min(colour,vec3(.55)) + .70*highlights/(.70+highlights);
  // Under the fading edge of the hair lies skin of the chosen tone.
  vec3 under = hair && head ? surface.rgb * fabric[1].rgb : selected.a > .0 ? surface.rgb : surface.rgb * selected.rgb;
  vec3 dyed = hair || selected.a > .0 ? mix(under,colour,weight) : under;
  diffuseColor.rgb *= dyed;
`;

export function fabricFromColors(texture:T.DataTexture,uv:T.Vector2,avg:number[],colors:ColorSpec,head:{scalp?:number;face?:number;step?:number}={}):Fabric{
  const rgba=paletteFromColors(colors,avg).map(v=>new T.Vector4(v[0],v[1],v[2],v[3]));
  // The palette holds factors of the photograph. Hair needs the colour itself.
  const hair=rgba[5],mean=avg[3]||.2;if(hair.w)hair.set(hair.x*Math.max(.006,mean),hair.y*Math.max(.006,mean),hair.z*Math.max(.006,mean),hair.w);
  const levels=strandLevels([hair.x,hair.y,hair.z],mean,head.scalp,head.face);
  return {header,fragment,uniforms:{
    regions:{value:texture},regionUV:{value:uv},fabric:{value:rgba},
    strands:{value:new T.Vector4(levels[0],levels[1],levels[2],levels[3])},headStep:{value:head.step??3}
  }};
}

export class Fabrics{
  private constructor(private texture:T.DataTexture,private avg:Record<Lead,number[]>){}
  static async load(){
    const {arr,meta}=await loadGBin('mobile/models/wardrobe.gbin',4);
    if(meta.width!==768||meta.height!==1024||arr.ids?.length!==768*1024)throw Error('Unexpected wardrobe map');
    const mask=new T.DataTexture(arr.ids,meta.width,meta.height,T.RedFormat);
    mask.magFilter=mask.minFilter=T.NearestFilter;
    mask.generateMipmaps=false;mask.needsUpdate=true;
    return new Fabrics(mask,meta.averages);
  }
  colors(lead:Lead,colors:ColorSpec):Fabric{
    const uv=lead==='maca'?new T.Vector2(1.125,0):new T.Vector2(.5,.5);
    return fabricFromColors(this.texture,uv,this.avg[lead],colors,{step:6}); // the leads' map has twice the size
  }
  look(lead:Lead,look:Look):Fabric{
    return this.colors(lead,colorsOfLook(look));
  }
  dispose(){this.texture.dispose()}
}
