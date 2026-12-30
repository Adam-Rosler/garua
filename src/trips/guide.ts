import * as T from 'three';
import type { Atlas } from './atlas';
import { groundY as Y, project, type P2, type Track, type District } from './data';
import type { Pose } from '../mobile/navigation';
import type { Run } from './share';
import { positionAt } from './share';
import { Batch } from '../mobile/world/geometry';
import { mark } from './scenery';

export function poseAt(course:Track,idx:number):Pose {
  let i=Math.min(Math.max(0,idx),course.trace.length-1),j=i;
  const [x,z]=course.trace[i];
  while(j<course.trace.length-1&&Math.hypot(x-course.trace[j][0],z-course.trace[j][1])<5)j++;
  if(j===i)i--;
  const p=course.trace[i],q=course.trace[j];
  return {x,z,y:Y,yaw:Math.atan2(q[0]-p[0],q[1]-p[1])};
}
const tau=Math.PI*2;
export class Guide {
  private marker=new T.Group();
  private arrow=new T.Group();
  private arrows:T.Mesh;
  private shade:T.Mesh;
  private ghost?:T.Group;
  private target=0;
  private distance:number[]=[0];
  readonly tape=new T.Group();
  near=0;
  left=0;
  off=0;
  bearing=0;
  corner=0;
  next=0;
  constructor(parent:T.Group,readonly course:Track,readonly color:string,private rival:Run|null) {
    const paint=new T.MeshBasicMaterial({color,transparent:true,opacity:.9,depthWrite:false,side:T.DoubleSide});
    const glow=new T.MeshBasicMaterial({color,transparent:true,opacity:.095,depthWrite:false,side:T.DoubleSide});
    const chevron=new T.BoxGeometry(1.25,.33,.17);
    for(const side of [-1,1]){
      const tip=new T.Mesh(chevron,paint);tip.position.x=side*.47;tip.rotation.z=side*.57;this.arrow.add(tip);
    }
    const base=new T.Mesh(new T.RingGeometry(5.65,5.96,64).rotateX(-Math.PI/2),paint);
    base.position.y=.087;this.shade=new T.Mesh(new T.CylinderGeometry(6,6,.32,64,1,true),glow);this.shade.position.y=.19;
    this.marker.add(base,this.shade,this.arrow);
    // Reflective raised chevrons live on the driving lane. They give the next
    // turn at street level even when the destination is behind a building.
    const b=new Batch();
    const pts=course.trace;
    let dist=0,next=1;
    for(let j=1;j<pts.length;j++){
      const [x,z]=pts[j-1],[u,v]=pts[j],l=Math.hypot(u-x,v-z)||.001,dx=(u-x)/l,dz=(v-z)/l;
      while(next<=dist+l){
        const xx=x+dx*(next-dist),zz=z+dz*(next-dist);
        for(const s of [-1,1])mark(b,xx-dx*.62+dz*.48*s,zz-dz*.62-dx*.48*s,xx,zz,.148,Y+.082,0xffffff);
        next+=7.5;
      }
      this.distance.push(dist+=l);
    }
    this.arrows=new T.Mesh(b.geometry(),new T.MeshBasicMaterial({color,transparent:true,opacity:.7,depthWrite:false}));
    this.tape.add(this.marker,this.arrows);
    if(rival){
      const model=this.ghost=new T.Group();
      const mat=new T.MeshBasicMaterial({color:0x92e5ff,transparent:true,depthWrite:false,opacity:.53});
      for(const [w,h,d,y,z]of [[1.66,.61,3.79,.61,0],[1.36,.59,1.92,1.21,-.28]]){
        const edges=new T.EdgesGeometry(new T.BoxGeometry(w,h,d));
        const g=new T.LineSegments(edges,new T.LineBasicMaterial({color:0xbbf7f6,opacity:.88,transparent:true}));
        g.position.set(0,y,z);model.add(g);
      }
      const circle=new T.Mesh(new T.RingGeometry(1.35,1.42,32).rotateX(-Math.PI/2),mat);
      circle.position.y=.111;model.add(circle);this.tape.add(model);
    }
    parent.add(this.tape);
    this.stage(1);
  }
  hideGhost(){if(this.ghost)this.ghost.visible=false;this.rival=null;}
  stage(to:number){
    this.target=to;if(to>3)this.hideGhost();
    const pos=this.course.trace[this.course.indices[Math.min(to,3)]];
    this.marker.position.set(pos[0],Y,pos[1]);
    this.marker.visible=this.arrows.visible=to<=3;
  }
  step(p:Pose,time:number,seconds:number,cam:number,range:number) {
    if(this.target>3)return;
    const trace=this.course.trace,start=this.course.indices[this.target-1],end=this.course.indices[this.target];
    let min=Infinity,i=start,t=0;
    for(let j=start;j<end;j++){
      const hit=project(p.x,p.z,trace[j],trace[j+1]);
      if(hit.d<min){min=hit.d;i=j;t=hit.t;}
    }
    this.near=i;this.off=Math.sqrt(min);
    const travel=this.distance[i]+(this.distance[i+1]-this.distance[i])*t;
    this.left=this.off+this.distance[end]-travel;
    const a=poseAt(this.course,i);
    let k=i+1;
    while(k<end&&this.distance[k]<travel+16)k++;
    this.bearing=Math.atan2(trace[k][0]-p.x,trace[k][1]-p.z);
    this.corner=0;this.next=this.left;
    for(let j=i+1;j<end&&this.distance[j]-travel<135;j++){
      const b=poseAt(this.course,j);
      const diff=Math.atan2(Math.sin(a.yaw-b.yaw),Math.cos(a.yaw-b.yaw));
      if(Math.abs(diff)>.62){this.corner=Math.sign(diff);this.next=Math.max(0,this.distance[j]-travel);break;}
    }
    const idx=Math.max(0,Math.floor((travel-12)/7.5))*12;
    this.arrows.geometry.setDrawRange(idx,Math.max(0,Math.min(Math.ceil((this.distance[end]-.999)/7.5)*12-idx,16*12)));
    this.arrow.position.y=3+.19*Math.sin(time*3.7);
    this.arrow.rotation.y=cam;
    this.shade.scale.y=1+Math.sin(time*3)*.25;
    if(this.ghost&&this.rival) {
      const pos=positionAt(this.rival,seconds);
      this.ghost.visible=!!pos;
      if(pos){this.ghost.position.set(pos.x,Y,pos.z);this.ghost.rotation.y=pos.yaw;}
    }
  }
}
export class Navigator {
  private roads:Path2D[]=[];
  private lanes:Path2D;
  private blocks=new Path2D();
  private parks=new Path2D();
  private course:Track;
  private path=new Path2D();
  constructor(private data:District,id:string) {
    this.course=data.routes[id];
    this.lanes=new Path2D();
    const line=(p:Path2D,xy:P2[])=>{p.moveTo(...xy[0]);for(let j=1;j<xy.length;j++)p.lineTo(...xy[j]);};
    for(const [w,,,r] of data.roads){
      const i=w>9?2:w>5?1:0;
      line(this.roads[i]??=new Path2D(),r);
      if(w>7)line(this.lanes,r);
    }
    line(this.path,this.course.trace);
    for(const [,,layers]of data.ground)for(const [use,r,...holes]of layers){
      if(use!==21&&use!==9&&use!==4)continue;
      const p=use===21?this.blocks:this.parks;
      line(p,r);p.closePath();for(const h of holes){line(p,h);p.closePath();}
    }
  }
  draw(canvas:HTMLCanvasElement,p:Pose,stage:number,color:string,large:Atlas|false=false,rival?:{x:number,z:number},selected?:{x:number,z:number}){
    const ctx=canvas.getContext('2d')!,w=canvas.width,h=canvas.height;
    const s=large?large.scale(canvas):w/248;
    ctx.fillStyle='#0e3443';ctx.fillRect(0,0,w,h);ctx.save();ctx.translate(w*.5,h*.5);
    ctx.scale(s,s);if(large){
      ctx.translate(-large.x,-large.z);
      ctx.fillStyle='#09252f';ctx.fillRect(large.x-w/(2*s),large.z-h/(2*s),w/s,h/s);
      const {w:rx,h:rz}=this.data;
      ctx.fillStyle='#0e3443';ctx.fillRect(-rx,-rz,2*rx,2*rz);
      const tile=[25,50,100,250,500,1000,2000].find(m=>m*s>=125)??2000;
      ctx.beginPath();ctx.lineWidth=1/s;ctx.strokeStyle='#a5d1d81a';
      for(let i=Math.floor((large.x-w/(2*s))/tile);i<=(large.x+w/(2*s))/tile;i++){
        ctx.moveTo(i*tile,large.z-h/(2*s));ctx.lineTo(i*tile,large.z+h/(2*s));
      }
      for(let i=Math.floor((large.z-h/(2*s))/tile);i<=(large.z+h/(2*s))/tile;i++){
        ctx.moveTo(large.x-w/(2*s),i*tile);ctx.lineTo(large.x+w/(2*s),i*tile);
      }
      ctx.stroke();
    }else{ctx.rotate(p.yaw-Math.PI);ctx.translate(-p.x,-p.z);}
    ctx.lineJoin=ctx.lineCap='round';ctx.fillStyle='#263a3e';ctx.fill(this.blocks,'evenodd');
    ctx.fillStyle='#285942';ctx.fill(this.parks,'nonzero');
    this.roads.forEach((r,i)=>{
      ctx.strokeStyle=['#465658','#566768','#84908b'][i];ctx.lineWidth=large?Math.max((1.3+i*1.15)/s,2+i*1.8):4+i*2.8;ctx.stroke(r);
    });
    ctx.lineWidth=(large?11:12)/s;ctx.strokeStyle='#09171e';ctx.stroke(this.path);
    ctx.lineWidth=(large?6:6.5)/s;ctx.strokeStyle=color;ctx.stroke(this.path);
    if(large){
      for(const [id,x,z]of this.data.models){
        ctx.beginPath();ctx.arc(x,z,7/s,0,tau);ctx.fillStyle='#ffe8b8';ctx.fill();
      }
    }
    if(large)large.paint(ctx,color,selected);
    this.course.indices.forEach((k,i)=>{
      const [x,z]=this.course.trace[k];
      ctx.beginPath();ctx.arc(x,z,(large?16:i===stage?11:5)/s,0,tau);ctx.fillStyle=i===stage?color:i<stage?'#a2ebcc':'#efe5c5';ctx.fill();
      ctx.lineWidth=3/s;ctx.strokeStyle='#071d21';ctx.stroke();
      if(large){ctx.font='bold '+20/s+'px Route,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#0a151c';ctx.fillText(String(i),x,z);}
    });
    if(selected){
      ctx.beginPath();ctx.arc(selected.x,selected.z,17/s,0,tau);
      ctx.fillStyle='#fb7655';ctx.fill();ctx.strokeStyle='#fff5ce';ctx.lineWidth=4/s;ctx.stroke();
      ctx.beginPath();ctx.arc(selected.x,selected.z,6/s,0,tau);ctx.fillStyle='#111e23';ctx.fill();
    }
    if(rival){ctx.beginPath();ctx.arc(rival.x,rival.z,7/s,0,tau);ctx.fillStyle='#91daff';ctx.fill();}
    ctx.translate(p.x,p.z);ctx.rotate(-p.yaw+Math.PI);ctx.scale(1/s,1/s);
    ctx.beginPath();ctx.moveTo(0,-18);ctx.lineTo(12,13);ctx.lineTo(0,7);ctx.lineTo(-12,13);ctx.closePath();
    ctx.strokeStyle='#091c21';ctx.lineWidth=5;ctx.stroke();ctx.fillStyle='#fff7e2';ctx.fill();
    ctx.restore();
  }
}
