import * as T from 'three';
import type { Pose } from '../../mobile/navigation';
import type { Graphics } from '../../mobile/graphics';
import type { TripWorld } from '../world';
import { footprint, hits, type Block } from '../../mobile/world/buildings';
import { anchorRing } from '../scenery';

export class Lookout {
  private focus=new T.Vector3();
  private bank=new T.Vector3();
  private eye=new T.Vector3();
  private direction=0;
  private streetAngle=0;
  private fixedTurn=0;
  private blockers:Block[]=[];
  private viewKey=[NaN,NaN,NaN];
  private shift={x:0,y:0};
  private prevX=NaN;
  private prevY=NaN;
  // Keep the cars in the part of the image left free by the controls.
  compose(x:number,y:number){this.shift.x=x;this.shift.y=y;}
  private turn=0;
  private elevation=0;
  private radius=1;
  private rig=new T.Group();
  private session?:XRSession;
  private requesting=false;
  private disposed=false;
  public street=false;
  constructor(private g:Graphics, surface:HTMLElement,signal:AbortSignal) {
    const pointers=new Map<number, [number,number]>();
    let pinch=0;
    const spread=()=>{
      const [a,b]=[...pointers.values()];
      return b?Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1])):0;
    };
    surface.addEventListener('pointerdown',e=>{
      if(e.button!==0||this.session)return;
      surface.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId,[e.clientX,e.clientY]);pinch=spread();
    },{signal});
    const lift=(e:PointerEvent)=>{pointers.delete(e.pointerId);pinch=spread();};
    for(const name of ['pointerup','pointercancel','lostpointercapture'] as const)surface.addEventListener(name,lift,{signal});
    surface.addEventListener('pointermove',e=>{
      const last=pointers.get(e.pointerId);
      if(!last)return;
      pointers.set(e.pointerId,[e.clientX,e.clientY]);
      if(pointers.size>1){const w=spread();this.zoom(pinch/w);pinch=w;return;}
      this.rotate((last[0]-e.clientX)*.006,(e.clientY-last[1])*.004);
    },{signal});
    surface.addEventListener('wheel',e=>{
      e.preventDefault();this.zoom(Math.exp(Math.sign(e.deltaY)*.08));
    },{passive:false,signal});
  }
  private rotate(dx:number,dy:number) {
    this.turn+=dx;
    this.elevation=Math.max(this.street?-.86:-.37,Math.min(this.street?.88:.72,this.elevation+dy));
  }
  key(key:string){
    if(key==='ArrowLeft'||key==='ArrowRight')this.rotate(key==='ArrowLeft'?-.09:.09,0);
    if(key==='ArrowUp'||key==='ArrowDown')this.rotate(0,key==='ArrowUp'?.06:-.06);
    if(key==='+'||key==='=')this.zoom(.91);
    if(key==='-')this.zoom(1.1);
  }
  private zoom(scale:number){this.radius=Math.max(.56,Math.min(1.56,this.radius*scale));}
  place(world:TripWorld,p:Pose){
    this.focus.set(p.x,p.y+.9,p.z);
    this.direction=p.yaw;this.reset();
    // Build a small lens-only collision set when changing viewpoints. The
    // street collision index treats roofs as infinitely tall.
    this.blockers.length=0;
    const add=(b:Block)=>{
      if(b.x0<p.x+64&&b.x1>p.x-64&&b.z0<p.z+64&&b.z1>p.z-64)this.blockers.push(b);
    };
    for(const [poly,,height,,,holes] of world.data.lots)add(footprint({poly,holes,top:p.y+height+1.6}));
    for(const a of world.data.models)add(footprint({poly:anchorRing(a),top:p.y+a[5]+1}));
    this.viewKey[0]=NaN;
    this.fixedTurn=0;
    for(const f of [0,.32,-.32,.64,-.64,1,-1,Math.PI]){
      if(this.clearance(p.yaw+f,.78,36)>=35){this.fixedTurn=f;break;}
    }
    this.streetAngle=p.yaw;
    // Put the observer on the verge of the nearest street. Avoid standing
    // inside a wall on a cul-de-sac or in the path of passing traffic.
    const road=world.nearRoad(p.x,p.z);
    let best=-Infinity;
    this.bank.set(p.x,p.y+4,p.z);
    for(const side of [-1,1])for(const step of [0,5,-5,10,-10])for(const edge of [.95,1.7,.32]){
      const w=(Math.max(1.8,road.width*.5)+edge)*side;
      const u=Math.sin(road.yaw),v=Math.cos(road.yaw);
      const x=road.x+v*w+u*step,z=road.z-u*w+v*step;
      if(world.blocked(x,z,.58))continue;
      const dest=Math.atan2(p.x+Math.sin(p.yaw)*14-x,p.z+Math.cos(p.yaw)*14-z);
      let score=world.nearRoad(x,z).distance-Math.abs(step)*.085-Math.abs(1-edge)*.6;
      // Avoid a camera behind a trunk or a kiosk. Test the centre and both
      // sides of the lens, prioritising the first few metres.
      for(const delta of [0,.21,-.21])for(let k=1;k<12;k++){
        const angle=dest+delta;
        if(world.blocked(x+k*Math.sin(angle),z+k*Math.cos(angle),.44)){
          score-=(delta?4:12)/(1+k*.2);
          break;
        }
      }
      if(score>best){best=score;this.bank.set(x,p.y+1.62,z);this.streetAngle=dest;}
    }
  }
  private clearance(f:number,h:number,d:number){
    const x=-Math.sin(f)*Math.cos(h),y=Math.sin(h),z=-Math.cos(f)*Math.cos(h);
    for(let s=1;s<=d+.5;s+=.68){
      for(const b of this.blockers){
        if(this.focus.y+s*y<b.record.top&&hits(b,this.focus.x+s*x,this.focus.z+s*z,.62))return Math.max(1,s-1.1);
      }
    }
    return d;
  }
  reset(){this.turn=0;this.elevation=0;this.radius=1;}
  get immersive(){return !!this.session;}
  draw(){
    const {camera}=this.g;
    if(this.session){
      this.g.overlook(this.bank);
      return this.bank;
    }
    const f=this.direction+this.fixedTurn+this.turn;
    if(this.street) {
      const angle=this.streetAngle+this.turn;
      camera.position.copy(this.bank);
      camera.rotation.set(this.elevation-.084,angle+Math.PI,0,'YXZ');this.viewKey[0]=NaN;
    } else {
      const h=.78+this.elevation;
      const d=30*this.radius*(camera.aspect<1?1.05:1);
      if(f!==this.viewKey[0]||h!==this.viewKey[1]||d!==this.viewKey[2]){
        this.viewKey=[f,h,d];
        const room=this.clearance(f,h,d);
        this.eye.set(-Math.sin(f)*Math.cos(h),Math.sin(h),-Math.cos(f)*Math.cos(h)).multiplyScalar(room).add(this.focus);
      }
      camera.position.copy(this.eye);
      camera.lookAt(this.focus);
    }
    const lens=this.street?Math.min(100,(camera.aspect<1?88:63)*this.radius):(camera.aspect<1?78:54);
    const {x,y}=this.shift;
    if(camera.fov!==lens||x!==this.prevX||y!==this.prevY||camera.view?.fullWidth!==camera.aspect){
      camera.fov=lens;
      this.prevX=x;this.prevY=y;
      camera.setViewOffset(camera.aspect,1,camera.aspect*x,y,camera.aspect,1);
    }
    this.g.overlook(camera.position);
    return camera.position;
  }
  // A stationary curbside viewpoint only. The headset controls orientation.
  // Keep the XR pose local to a fixed parent, never pan the user's head.
  async enter(failed:()=>void){
    if(this.requesting||this.session||this.disposed)return;
    const {camera,renderer}=this.g;
    this.requesting=true;
    const end=()=>{
      this.session=undefined;
      this.rig.remove(camera);camera.position.copy(this.bank);
      renderer.xr.enabled=false;
      if(!this.disposed)this.g.requestResize(true);
    };
    try{
      const session=await navigator.xr!.requestSession('immersive-vr');
      if(this.disposed){await session.end();return;}
      this.session=session;
      this.rig.position.copy(this.bank);
      this.rig.rotation.y=this.streetAngle+Math.PI;
      camera.clearViewOffset();this.prevX=NaN;
      this.rig.add(camera);camera.position.set(0,0,0);camera.rotation.set(0,0,0);
      this.rig.updateMatrixWorld(true);
      renderer.xr.enabled=true;
      renderer.xr.setReferenceSpaceType('local');
      renderer.xr.setFramebufferScaleFactor(.82);
      await renderer.xr.setSession(session);
      if(renderer.xr.isPresenting)session.addEventListener('end',end,{once:true});
      else end();
    }catch{
      if(this.session)await this.session.end().catch(()=>{});
      end();failed();
    }finally{this.requesting=false;}
  }
  dispose(){this.disposed=true;void this.session?.end().catch(()=>{});}
}

