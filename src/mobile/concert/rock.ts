import * as T from 'three';
import type {Scr} from '../../game/script';
import {Band} from '../../game/live/rock/band';
import {model} from '../../game/live/rock/build';
import type {P3} from '../../game/types';
import {Camera} from '../../game/live/rock/camera';
import {Lights} from '../../game/live/rock/lights';
import {hand} from '../../game/live/rock/movement';
import {capModel,deskX,padX,shuttle,turn,Venue,yaw} from '../../game/live/rock/venue';
import {channels,pads,type Check,type Concert} from '../../game/live/rock/show';
import {billing} from '../../game/live/rock/real';
import type {Stage} from './stage';
import type {Lens} from './lens';

// Use a regular CanvasTexture so iOS can display the lettering without
// OffscreenCanvas or a downloaded sign atlas.
function bill(){
  const canvas=document.createElement('canvas');
  canvas.width=960;canvas.height=320;
  const c=canvas.getContext('2d')!;
  c.fillStyle='#140d24';c.fillRect(0,0,960,320);
  for(let i=0;i<16;i++){
    c.beginPath();c.moveTo(480,141);
    for(const j of [i,i+1])c.lineTo(480+760*Math.cos(j*Math.PI/8),141+760*Math.sin(j*Math.PI/8));
    c.fillStyle=i%2?'#25122e':'#110d20';c.fill();
  }
  for(const sign of [-1,1]){
    c.save();c.translate(480,155);c.scale(sign,1);
    for(let i=0;i<4;i++){
      c.fillStyle=['#ffb335','#ff7534','#fa4b58','#de2165'][i];
      c.beginPath();c.moveTo(475,-137+34*i);c.lineTo(367,i*17);c.lineTo(387,i*17);
      c.lineTo(475,-99+34*i);c.fill();
    }
    c.restore();
  }
  function type(text:string,size:number,y:number,width:number,color:string){
    c.save();c.font='900 '+size+'px "Garua Poster",sans-serif';c.textAlign='center';c.textBaseline='middle';
    c.fillStyle=color;c.translate(480,y);c.scale(width/Math.max(1,c.measureText(text).width),1);c.fillText(text,0,0);c.restore();
  }
  type('CAUSA FM    /    SESIÓN EN VIVO',33,44,405,'#ffb73c');
  type('DOBLE HOJA',162,171,750,'#b52248');
  type('DOBLE HOJA',162,160,750,'#fff3ce');
  type(billing,46,272,596,'#ffba51');
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  return new T.Mesh(new T.PlaneGeometry(3.803,1.254),new T.MeshBasicMaterial({map}));
}

// The side of the courtyard is visible in the crowd cut. Anchor the
// strings above head height, with both cables and bulbs in one draw.
function garland(v:Venue){
  const bulbs=['warm','amber','cyan','warm','pink'];
  v.add(model(v.g,'festoon',b=>{
    for(const x of [-2.44,2.44]){
      b.rod('iron',[x,-.47,8.28],[x,2.1,8.28],.029,7);
      b.block('rubber',[x,-.39,8.28],[.35,.17,.35]);
    }
    function string(from:P3,to:P3){
      const path:P3[]=[];
      for(let i=0;i<=14;i++){
        const u=i/14;
        const x=from[0]*(1-u)+u*to[0],z=from[2]*(1-u)+u*to[2];
        const y=from[1]*(1-u)+u*to[1]-.31*Math.sin(Math.PI*u);
        path.push([x,y,z]);
        if(!i||i===14)continue;
        b.rod('ink',[x,y,z],[x,y-.052,z],.019,5);
        b.spin(bulbs[i%bulbs.length],[x,y-.08,z],[[.001,-.04],[.036,-.01],[.02,.035]],0,6);
      }
      b.wire('ink',path,.009);
    }
    string([2.44,2.59,3.13],[2.44,2.09,8.28]);
    string([2.44,2.09,8.28],[-2.44,2.09,8.28]);
  }));
}

export class Rock{
  private v:Venue;
  private band:Band;
  private poster=bill();
  private side=this.poster.clone();
  private faders;
  private operator;
  private lastIndex=-1;
  private camera:Camera;
  private firstCut=false;
  private lastIntro=-1;
  private applause=0;
  private left=deskX(0);
  private right=padX(1);
  readonly lights:Lights;
  constructor(private stage:Stage,private lens:Lens,lead:'maca'|'teo'){
    const v=this.v=new Venue(stage.game);
    this.band=new Band(v);
    this.lights=new Lights(v,this.band);
    this.operator=stage.lead(lead,v.booth,-yaw);
    this.faders=channels.map((_,i)=>v.add(capModel(stage.game),v.atDesk(deskX(i),.961,.07)));
    this.poster.position.fromArray(v.put(0,2.65,.238));
    this.poster.rotation.y=yaw;stage.scene.add(this.poster);
    garland(v);
    this.side.position.fromArray(v.put(2.51,1.37,5.83));
    this.side.scale.setScalar(.83);stage.scene.add(this.side);
    this.camera=this.director();
    this.intro(0);
  }
  private director(){
    // Full-width shot definitions in metres. Lens handles the phone crop.
    return new Camera({ctx:{canvas:{width:16,height:9}},shot:this.lens.take} as unknown as Scr,this.v);
  }
  intro(age:number){
    const index=age<3.2?0:age<6?1:age<10?2:3;
    if(index===this.lastIntro)return;
    this.lastIntro=index;this.lastIndex=-1;
    this.camera.shot((['poster','guitar','mic','wide'] as const)[index],index===3?7:3.7);
  }
  ready(){
    this.lastIntro=this.lastIndex=-1;
    this.camera.shot('room',6);
  }
  start(){this.camera=this.director();this.camera.update(0);}
  finish(watching:boolean){
    this.applause=0;
    this.band.cheer();
    this.camera.shot(watching?'wide':'floor',watching?3.6:3.45);
  }
  update(dt:number,time:number,check?:Check,show?:Concert){
    if(check&&!check.done){
      if(this.lastIndex!==check.index){
        this.lastIndex=check.index;this.lastIntro=-1;this.firstCut=false;
        this.camera.desk(check.index?1.02:2.52);
      }
      if(!this.firstCut&&check.age>(check.index?.76:1.24)){
        this.firstCut=true;this.camera.performer(check.part);
      }
    }
    if(show?.over){
      // Stop the score at the final note. Keep the crowd and band moving
      // through the ovation, then cut back to Sol for the thank-you.
      if(!show.watching&&this.applause<3.15&&this.applause+dt>=3.15)this.camera.shot('mic',4.5);
      this.applause+=dt;time+=this.applause;
    }else if(show)this.camera.update(show.time);
    const {v,operator:{a}}=this,k=Math.min(3,check?.index??1),u=1-Math.exp(-dt*11);
    if(check)for(let i=0;i<4;i++)this.faders[i].set(v.atDesk(deskX(i),.961,shuttle(check.trim[i])));
    this.left+=(deskX(k)-this.left)*u;
    const pad=show?.armed??show?.next?.pad;
    this.right+=(padX(pad?pads.indexOf(pad):1)-this.right)*u;
    const press=show?Math.max(0,1-(show.time-show.pressAt)*5.3):0;
    const f=v.atDesk(this.left,1.014,shuttle(check?.trim[k]??0)+.018);
    hand(a,1,f,turn(Math.PI,1.486,1.45));
    hand(a,-1,v.atDesk(this.right,1.11-.108*press,.13),turn(Math.PI,1.51,-1.47));
    a.lookAt=check?f:this.band.focus(show?.active?.feature??'voice');
    this.band.update(dt,time,check,show);
    this.lights.update(dt,time,check,show);
  }
  dispose(){
    this.band.remove();this.lights.remove();this.v.remove();
    this.side.removeFromParent();this.poster.removeFromParent();this.poster.geometry.dispose();
    this.poster.material.map?.dispose();this.poster.material.dispose();
  }
}
