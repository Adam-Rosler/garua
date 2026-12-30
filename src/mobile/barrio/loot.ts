import * as T from 'three';
import type {PropId} from '../models/props';
import type {Site} from '../navigation';
import type {City} from './scene';
import type {Hold} from './actor';

export type LootKind='phone'|'purse'|'wallet'|'wheel';
const lie:Record<LootKind,{h:number;pitch:number}>={phone:{h:.012,pitch:-Math.PI/2},purse:{h:.386,pitch:0},wallet:{h:.014,pitch:-Math.PI/2},wheel:{h:.11,pitch:0}};
const grip:Record<LootKind,[[number,number,number],[number,number,number]]>={phone:[[.012,.012,.012],[Math.PI/2,0,0]],purse:[[0,0,0],[0,0,0]],wallet:[[.012,.012,.012],[Math.PI/2,0,0]],wheel:[[0,0,0],[0,0,0]]};

/** The stolen thing. One object that changes hands: owner, thief, air, ground. */
export class Loot implements Site {
  x=0;y=0;z=0;
  where:'hand'|'air'|'ground'|'set'|'gone'='gone';
  private readonly mesh:T.Mesh;
  private velocity=new T.Vector3();
  private hops=0;private spin=0;private yaw=0;private floor=0;
  private by?:Hold;
  constructor(private c:City,readonly kind:LootKind) {
    this.mesh=c.models.prop(kind as PropId);
    this.mesh.visible=false;
    c.group.add(this.mesh);
  }
  private free(){this.by?.take('right');this.by=undefined;}
  hold(by:Hold) {
    this.free();this.by=by;this.where='hand';this.mesh.visible=false;
    const [at,turn]=grip[this.kind];
    if(this.kind==='wheel')by.put('right','wheel',[.12,0,.02],[0,0,Math.PI/2]);
    else by.put('right',this.kind as PropId,at,turn);
  }
  set(x:number,y:number,z:number,yaw=0) {
    this.free();this.where='set';this.x=x;this.y=y;this.z=z;this.yaw=yaw;
    this.mesh.visible=true;this.mesh.position.set(x,y,z);this.mesh.rotation.set(0,yaw,0,'YXZ');
  }
  toss(x:number,y:number,z:number,vx:number,vy:number,vz:number) {
    this.free();this.where='air';this.hops=0;this.spin=0;this.yaw=Math.atan2(vx,vz);
    this.x=x;this.y=y;this.z=z;this.velocity.set(vx,vy,vz);this.mesh.visible=true;
    this.floor=y-1.1;
  }
  update(dt:number) {
    if(this.where!=='air')return;
    const {velocity:v}=this,rest=lie[this.kind],nx=this.x+v.x*dt,nz=this.z+v.z*dt;
    v.y-=9.81*dt;
    // It bounces off a wall and never leaves the ground people can reach.
    if(this.c.world.ready(nx,nz)&&!this.c.world.blocked(nx,nz,.42,this.floor)){this.x=nx;this.z=nz;}else{v.x*=-.3;v.z*=-.3;}
    const h=this.c.world.height(this.x,this.z,this.floor+.6);
    if(Number.isFinite(h)&&Math.abs(h-this.floor)<2.5)this.floor=h;
    this.y+=v.y*dt;this.spin+=dt*(this.kind==='phone'||this.kind==='wallet'?9:1.6);
    if(this.y<=this.floor+rest.h&&v.y<0) {
      this.y=this.floor+rest.h;
      if(this.hops++||Math.abs(v.y)<1){this.where='ground';this.spin=0;}
      else {v.y*=-.3;v.x*=.5;v.z*=.5;}
    }
    this.mesh.position.set(this.x,this.y,this.z);
    const flat=this.kind==='wheel'?[0,0,this.where==='ground'?Math.PI/2:this.spin]:[rest.pitch+this.spin,0,0];
    this.mesh.rotation.set(flat[0],this.yaw,flat[2],'YXZ');
  }
  dispose(){this.free();this.mesh.removeFromParent();this.where='gone';}
}

/** A handful of glass: thirty shards, one draw, gone after a second. */
export class Shards {
  private time=0;
  private readonly mesh:T.InstancedMesh;
  private readonly v:T.Vector3[]=[];private readonly p:T.Vector3[]=[];
  constructor(private c:City,at:T.Vector3,out:T.Vector3) {
    this.mesh=new T.InstancedMesh(new T.TetrahedronGeometry(.032),new T.MeshPhongMaterial({color:0xbfe3e6,specular:0xffffff,shininess:90,emissive:0x1c2b2e}),30);
    for(let i=0;i<30;i++) {
      this.p.push(at.clone().add(new T.Vector3((Math.random()-.5)*.35,(Math.random()-.5)*.35,(Math.random()-.5)*.35)));
      this.v.push(out.clone().multiplyScalar(.6+Math.random()*2).add(new T.Vector3((Math.random()-.5)*1.6,Math.random()*1.9,(Math.random()-.5)*1.6)));
    }
    this.mesh.frustumCulled=false;
    c.group.add(this.mesh);this.update(0);
  }
  update(dt:number) {
    if((this.time+=dt)>9){this.dispose();return true;}
    const m=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),one=new T.Vector3(1,1,1);
    const floor=this.c.world.height(this.p[0].x,this.p[0].z,this.p[0].y);
    this.p.forEach((p,i)=>{
      const v=this.v[i],down=p.y<=floor+.02;
      if(!down){v.y-=9.8*dt;p.addScaledVector(v,dt);if(p.y<floor+.02)p.y=floor+.02;}
      m.compose(p,q.setFromEuler(e.set(i+(down?0:this.time*11),i*2,i*3)),one);
      this.mesh.setMatrixAt(i,m);
    });
    this.mesh.instanceMatrix.needsUpdate=true;
    return false;
  }
  dispose(){this.mesh.removeFromParent();this.mesh.geometry.dispose();(this.mesh.material as T.Material).dispose();this.mesh.dispose();}
}
