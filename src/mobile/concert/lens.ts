import * as T from 'three';
import type {P3} from '../../game/types';

type Shot={from:P3;look:P3;to?:P3;lookTo?:P3;dur:number;fov:number};
const end=new T.Vector3(),target=new T.Vector3();

// Frame the action in the space above the console. Keep the full width of
// the bill and stage, and slightly tighter portraits for individual players.
export class Lens{
  readonly camera=new T.PerspectiveCamera(40,1,.035,54);
  private shot!:Shot;
  private age=0;
  private width=1.6;
  private high=0;
  private space=1;
  constructor(private canvas:HTMLCanvasElement,private reduced:boolean){}
  take=(shot:Shot,width?:number)=>{
    this.shot=shot;this.age=0;
    const range=Math.hypot(...shot.from.map((v,i)=>v-shot.look[i]));
    this.width=width??(shot.fov===34&&range>2.3?2.38:range>2.55?1.71:1.18);
    // Leave room for a player's head above the instrument, and for the
    // dedication above a full-stage shot. Detail lenses stay tight.
    const portrait=!width&&range<1.95&&shot.fov>35.5&&shot.fov<42.5;
    const room=!width&&range>3.6;
    const tall=portrait&&shot.fov<38.5;
    this.high=tall?.203:portrait?.108:room?.255:0;
    this.space=tall?1.34:portrait?1.24:room?1.11:1;
  };
  update(dt:number,panel:number){
    const {camera:c,shot:s}=this;
    const w=this.canvas.clientWidth||innerWidth,h=this.canvas.clientHeight||innerHeight;
    const u=this.reduced?.5:T.MathUtils.smoothstep(this.age+=dt,0,s.dur);
    c.position.fromArray(s.from);
    if(s.to)c.position.lerp(end.fromArray(s.to),u);
    target.fromArray(s.look);
    if(s.lookTo)target.lerp(end.fromArray(s.lookTo),u);
    target.y+=this.high;
    const lens=Math.max(this.width*h/w,this.space*h/Math.max(.48*h,h-panel*.80));
    c.fov=360/Math.PI*Math.atan(Math.tan(s.fov*Math.PI/360)*lens);
    c.setViewOffset(w,h,0,Math.min(panel*.45,h*.2),w,h);
    c.lookAt(target);
    return c;
  }
}
