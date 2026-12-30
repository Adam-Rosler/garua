import type { MeshData, ModelHandle } from '../../../gfx/scene';
import type { Game } from '../../game';
import type { P3 } from '../../types';
import { box, lathe, put, ring, rod } from '../../dressing';
import { combine } from '../pena/luthier';

const models=new WeakMap<object,Map<string,ModelHandle>>();
export const pi=Math.PI, tau=2*pi;
type V=P3;
type Paint=[P3,number,number?,number?]; // linear color, roughness, metal, emission
const palette: Record<string,Paint>={
  velvet:[[.009,.008,.017],.83], rubber:[[.012,.015,.022],.59], ink:[[.014,.019,.024],.23],
  black:[[.025,.031,.047],.42,.33], grille:[[.047,.05,.058],.64,.62], iron:[[.085,.091,.105],.32,.82],
  frame:[[.3,.32,.34],.4,.73], chrome:[[.72,.755,.78],.24,.89], nickel:[[.53,.51,.45],.31,.8],
  gold:[[.82,.451,.105],.28,.83], bronze:[[.613,.326,.093],.32,.76],
  ivory:[[.88,.821,.66],.37], paper:[[.73,.74,.69],.75], drum:[[.032,.146,.249],.19,.48],
  oak:[[.48,.201,.064],.45], ebony:[[.049,.02,.014],.39], maple:[[.79,.429,.169],.35],
  cherry:[[.53,.018,.045],.205,.24], lagoon:[[.014,.33,.34],.23,.2], orange:[[.79,.175,.019],.48],
  burgundy:[[.20,.012,.015],.86], stripe:[[.74,.336,.069],.8], green:[[.008,.24,.104],.29],
  cyan:[[.047,.58,1],.36,0,8], pink:[[1,.055,.225],.36,0,7], amber:[[1,.385,.054],.36,0,7],
  led:[[.079,1,.44],.41,0,3.6], warm:[[1,.86,.64],.41,0,12], stop:[[1,.012,.006],.45,0,3.6],
};
export class Build {
  pieces:MeshData[]=[];
  private paints=new Map<string,number>();
  constructor(readonly g:Game){}
  m(key:string){
    const used=this.paints.get(key); if(used!==undefined)return used;
    const t=this.g.ctx.gfx.mats, name='rock/'+key;
    const [color,roughness,metalness=0,glow]=palette[key];
    const id=t.has(name)?t.id(name):t.define({name,baseColor:[...color,1],roughness,metalness,
      ...(glow?{shading:'emissive',emissive:color.map(n=>n*glow)}:{})});
    this.paints.set(key,id);
    return id;
  }
  add(...mesh:MeshData[]){this.pieces.push(...mesh);}
  block(key:string,p:V,size:V,yaw=0,pitch=0,roll=0){
    const [x,y,z]=size;
    this.add(put(box(x*.5,y*.5,z*.5,this.m(key),[0,-y*.5,0]),p,yaw,pitch,roll));
  }
  rod(key:string,from:V,to:V,r:number,sides=8) {
    this.add(rod(from,to,r,this.m(key),sides));
  }
  wire(key:string,pts:V[],radius=.006){
    for(let i=1;i<pts.length;i++)this.rod(key,pts[i-1],pts[i],radius,5);
  }
  ring(key:string,p:V,r:number,size:number,pitch=0,n=24) {
    this.add(put(ring(r,size,this.m(key),n,5),p,0,pitch));
  }
  spin(key:string,p:V,profile:[number,number][],pitch=0,n=24) {
    this.add(put(lathe(profile,n,this.m(key)),p,0,pitch));
  }
  // Parts are authored in their own local frames, then baked into one draw.
  group(p:V,yaw:number,pitch:number,roll:number,build:()=>void){
    const start=this.pieces.length;build();
    for(let i=start;i<this.pieces.length;i++)put(this.pieces[i],p,yaw,pitch,roll);
  }
}
export function model(g:Game,key:string,make:(b:Build)=>void) {
  const sc=g.ctx.gfx?.scene;
  if(!sc?.registerModel) return null;
  let cache=models.get(sc);
  if(!cache)models.set(sc,cache=new Map());
  if(cache.has(key))return cache.get(key)!;
  const b=new Build(g);
  make(b);
  const asset=sc.registerModel('rock/'+key,[[combine(b.pieces)]],[44]);
  cache.set(key,asset);
  return asset;
}
