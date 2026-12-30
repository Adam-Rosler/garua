import * as T from 'three';
import {PT} from '../../ai/nav/ped';
import type {Game} from '../../game/game';
import type {P3} from '../../game/types';
import type {MeshData} from '../../gfx/scene';
import type {Graphics} from '../graphics';
import type {Own} from '../../player/identity';
import type {MobileModels,MobilePerson} from '../models';
import type {MobileWorld} from '../world';
import {Performer} from './performer';
import {Effects} from './effects';

type Paint={name:string;baseColor:number[];metalness:number;emissive?:number[]};
type Look={model:string;name:string;palette:{upper:string;scale:number}};
const clothes:Record<string,number>={
  cream:0xffebc9,black:0x222435,coral:0xd24e55,teal:0x12968b,mustard:0xffae22,
  indigo_denim:0x384f79,plum:0x73365c,forest:0x2b5840,navy:0x213454,maroon:0x822c42,
  slate:0x607492,burgundy:0x7a2434,charcoal:0x4a4e58,red:0xaf1c44,brown:0x74472e,
};
const women=[2,6,8,10,12],men=[1,3,7,9,11];

// Reuse the public instrument builders and deck, including their wood
// grain, frets and all chrome fittings. Each model is one indexed draw.
class Gear{
  private paints:Paint[]=[];
  private geometries=new Set<T.BufferGeometry>();
  private objects=new Map<number,T.Mesh>();
  private serial=0;
  private material=new T.MeshPhongMaterial({vertexColors:true,specular:0x414552,shininess:36,side:T.DoubleSide});
  readonly mats={
    has:(name:string)=>this.paints.some(p=>p.name===name),
    id:(name:string)=>this.paints.findIndex(p=>p.name===name),
    define:(p:Paint)=>this.paints.push(p)-1,
  };
  constructor(private scene:T.Scene){}
  night(){this.material.color.setRGB(1.76,1.72,1.85);}
  registerModel(name:string,lods:MeshData[][]){
    const {idx,pos,nrm,mat,col}=lods[0][0],geometry=new T.BufferGeometry();
    geometry.name=name;
    const tint=new Float32Array(pos.length);
    for(let i=0;i<pos.length/3;i++){
      const paint=this.paints[typeof mat==='number'?mat:mat[i]];
      for(let j=0;j<3;j++)tint[i*3+j]=paint.baseColor[j]*(col?col[4*i+j]/255:1)+.36*(paint.emissive?.[j]??0);
    }
    geometry.setIndex(new T.BufferAttribute(pos.length<65535*3?new Uint16Array(idx):idx,1));
    geometry.setAttribute('position',new T.BufferAttribute(pos,3));
    geometry.setAttribute('normal',new T.BufferAttribute(nrm!,3));
    geometry.setAttribute('color',new T.BufferAttribute(tint,3));
    this.geometries.add(geometry);
    return geometry;
  }
  addInstance(geometry:T.BufferGeometry){
    const mesh=new T.Mesh(geometry,this.material);
    mesh.name=geometry.name;this.scene.add(mesh);
    this.objects.set(++this.serial,mesh);
    return this.serial;
  }
  setTransform(index:number,at:P3,quat:ArrayLike<number>,scale:number|P3){
    const mesh=this.objects.get(index)!;
    mesh.position.fromArray(at);mesh.quaternion.fromArray(quat);
    if(typeof scale==='number')mesh.scale.setScalar(scale);else mesh.scale.fromArray(scale);
  }
  removeInstance(index:number){
    this.objects.get(index)?.removeFromParent();this.objects.delete(index);
  }
  dispose(){
    for(const m of this.objects.values())m.removeFromParent();
    this.objects.clear();
    for(const g of this.geometries)g.dispose();
    this.material.dispose();
  }
}

// A single nearby plaza is enough for the venue builder to pick the public
// survey's courtyard. The phone does not download the desktop walking graph.
const courtyard={type:[PT.plaza],nearest:(x:number,z:number,r:number,ok:(n:number)=>boolean)=>
  Math.hypot(x-175,z-280)<r&&ok(0)?{e:0}:undefined};

export class Stage{
  readonly scene=new T.Scene();
  readonly actors=new Set<Performer>();
  readonly game:Game;
  readonly effects?:Effects;
  private gear=new Gear(this.scene);
  private parent?:T.Object3D;
  readonly reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  private low:boolean;
  constructor(private world:MobileWorld,private graphics:Graphics,private models:MobileModels,rock:boolean,private own?:Own|null){
    this.low=graphics.detail===0;
    this.scene.background=new T.Color(rock?0x1a202f:0xf6c293);
    this.scene.fog=new T.Fog(rock?0x222237:0xe6b99d,rock?8:16,rock?34:64);
    const ambient=new T.HemisphereLight(rock?0xcbd8ff:0xfff0dd,rock?0xbc7ca7:0xd59e83,rock?.85:1.8);
    const key=new T.DirectionalLight(rock?0xffe5c5:0xffbb78,rock?.91:2.38);
    key.position.set(rock?1.33:.75,1.25,rock?.38:-.52).normalize();
    this.scene.add(ambient,key);
    models.setSun(key.position,rock?.17:.91);
    if(rock){
      this.gear.night();
      this.effects=new Effects(this.scene,this.low,this.reduced);
    }
    // Keep the bridge limited to the stateless parts the builders use.
    this.game={
      ctx:{
        settings:{q:{tier:this.low?'low':'medium',pedMax:this.low?36:64}},
        world:{groundY:(x:number,z:number)=>world.height(x,z),
          floorY:(x:number,y:number,z:number)=>world.height(x,z,y-.6)},
        nav:{ped:courtyard},gfx:{scene:this.gear,mats:this.gear.mats,lights:this.effects?.lights},
        fx:this.effects,
      },
      cast:{spawn:(id:string,p:P3,yaw:number,look:Look)=>this.spawn(id,p,yaw,look),
        drop:(b:Performer)=>this.drop(b)},
    } as unknown as Game;
  }
  floor(p:P3):P3{return [p[0],this.world.height(p[0],p[2],p[1]),p[2]];}
  spawn(id:string,p:P3,yaw:number,look:Look){
    const people=look.model.startsWith('f_')?women:men;
    const fallback=people[(this.actors.size+(id==='rock_voice'?2:0))%people.length];
    const person=this.models.storyActor(look.name||id,{model:look.model,fallback,
      scale:look.palette.scale,coat:clothes[look.palette.upper]},.236*this.actors.size);
    return this.add(person,p,yaw,id==='rock_keys');
  }
  lead(id:'maca'|'teo',at:P3,yaw:number){return this.add(this.models.player(id,this.own),at,yaw);}
  private add(person:MobilePerson,p:P3,yaw:number,keyboard=false){
    const body=new Performer(person,p,yaw,keyboard);
    this.scene.add(person.root);this.actors.add(body);return body;
  }
  drop(b:Performer){b.dispose();this.actors.delete(b);}
  // Three renews its GL caches on restore. Detach the old buffer and
  // texture handles while the old context is lost, so leaving the show
  // never tries to delete them in the new one. CPU data stays available.
  private releaseGL=()=>{
    this.world.releaseShadows();
    this.scene.traverse(m=>{
      if(!(m instanceof T.Mesh))return;
      m.geometry.dispose();
      if(m instanceof T.InstancedMesh)m.dispose();
      if('map' in m.material&&m.material.map instanceof T.Texture)m.material.map.dispose();
    });
  };
  mount(){
    this.graphics.renderer.domElement.addEventListener('webglcontextlost',this.releaseGL);
    const city=this.world.scenery;
    this.parent=city.parent??this.graphics.root;
    this.scene.add(city);
  }
  draw(dt:number,camera:T.PerspectiveCamera){
    for(const actor of this.actors)actor.animate(dt);
    this.effects?.update(dt,this.actors);
    this.graphics.renderer.render(this.scene,camera);
  }
  dispose(){
    this.graphics.renderer.domElement.removeEventListener('webglcontextlost',this.releaseGL);
    if(this.parent)this.parent.add(this.world.scenery);
    for(const b of this.actors)b.dispose();
    this.actors.clear();this.gear.dispose();this.effects?.dispose();
  }
}
