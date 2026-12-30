import { button, make } from './entry';
import type { District, P2, Track } from './data';

type Label = { title:string; x:number; z:number; priority:number; angle:number; type:number };
type Pin = {x:number;z:number};
const upperLimit=18;
const bound=(v:number,lim:number)=>Math.max(-lim, Math.min(lim,v));
const shorten=(s:string)=>s.replace(/^Avenida /,'Av. ').replace(/^Jirón /,'Jr. ').replace(/^Prolongación /,'Prol. ');

// This view exists only while the sheet is open. The driving HUD uses cached paths.
export class Atlas {
  x=0;z=0;zoom=1;
  private labels:Label[]=[];
  private pending=0;
  private fitted=false;
  private minScale=1;
  readonly element=make('div','tr-atlas');
  private canvas=make('canvas','tr-fullmap');
  private plus:HTMLButtonElement;
  private minus:HTMLButtonElement;
  private pointers=new Map<number,P2>();
  constructor(private data:District,private route:Track,stops:string[],es:boolean,
    private current:Pin,draw:(canvas:HTMLCanvasElement)=>void,travel:(x:number,z:number)=>void) {
    this.draw=()=>draw(this.canvas);
    const canvas=this.canvas;
    const tools=make('div','tr-cartography');
    const control=(symbol:string,title:string,action:()=>void)=>{
      const item=button('',symbol,action);
      item.title=title;item.setAttribute('aria-label',title);tools.append(item);
      return item;
    };
    this.plus=control('+',es?'Acercar':'Zoom in',()=>this.magnify(1.7));
    this.minus=control('−',es?'Alejar':'Zoom out',()=>this.magnify(1/1.7));
    control('◎',es?'Mi posición':'My location',()=>{this.zoom=5;this.center(current.x,current.z);});
    control('⤢',es?'Ver toda la zona':'Show whole district',()=>{this.zoom=1;this.center(0,0);});
    canvas.setAttribute('aria-label',es?'Mapa. Arrastra para mover o toca una vía para viajar.':'Map. Drag to pan or tap a road to travel.');
    this.element.append(canvas,tools);
    const bank:Label[]=[];
    route.indices.forEach((i,j)=>{
      const [x,z]=route.trace[i];bank.push({title:stops[j],x,z,angle:0,priority:300-j,type:2});
    });
    const seen=new Map<string,Label>();
    for(const [width,,name,line] of data.roads){
      if(!name)continue;
      for(let i=1;i<line.length;i++){
        const [x,z]=line[i-1],[u,v]=line[i],len=Math.hypot(x-u,z-v);
        if(len<8||Math.abs(x+u)>2*data.w||Math.abs(z+v)>2*data.h)continue;
        const priority=width*1.9+Math.min(250,len)*.047;
        // Make long avenues legible again after dragging at block scale.
        const area=name+'#'+Math.round((x+u)/1140)+' '+Math.round((z+v)/1140);
        if((seen.get(area)?.priority??0)>=priority)continue;
        let angle=Math.atan2(v-z,u-x);if(Math.abs(angle)>Math.PI*.5)angle-=Math.sign(angle)*Math.PI;
        seen.set(area,{title:shorten(name),x:(x+u)*.5,z:(z+v)*.5,angle,priority,type:0});
      }
    }
    const important=new Set(['plaza','museum','theatre','stadium','station','university','market','park','hospital']);
    for(const [name,kind,x,z]of data.places??[]){
      if(name.length>36||Math.abs(x)>data.w||Math.abs(z)>data.h)continue;
      const priority=important.has(kind)?(kind==='plaza'?35:26):kind==='pharmacy'?11:5;
      bank.push({title:name,x,z,angle:0,priority,type:1});
    }
    this.labels=bank.concat([...seen.values()]).sort((a,b)=>b.priority-a.priority);
    let moved=false,from:P2=[0,0],prev:P2=[0,0],separation=0;
    const local=(e:MouseEvent):P2=>{
      const r=canvas.getBoundingClientRect();return [e.clientX-r.left-r.width*.5,e.clientY-r.top-r.height*.5];
    };
    const measure=():[P2,number]=>{
      const [a,b]=this.pointers.values();if(!b)return [a,0];
      return [[(a[0]+b[0])*.5,(a[1]+b[1])*.5],Math.hypot(a[0]-b[0],a[1]-b[1])];
    };
    canvas.onpointerdown=e=>{
      if(e.button!==0)return;
      canvas.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId,local(e));[prev,separation]=measure();
      moved=this.pointers.size>1;from=prev;
    };
    canvas.onpointermove=e=>{
      if(!this.pointers.has(e.pointerId))return;
      this.pointers.set(e.pointerId,local(e));
      const [point,gap]=measure();
      if(!moved&&Math.hypot(point[0]-from[0],point[1]-from[1])<6)return;
      moved=true;
      this.magnify(gap>0&&separation>0?gap/separation:1,prev,point);
      prev=point;separation=gap;
    };
    canvas.onpointercancel=canvas.onlostpointercapture=e=>{
      if(this.pointers.delete(e.pointerId))moved=true;
      if(this.pointers.size)[prev,separation]=measure();
    };
    canvas.onpointerup=e=>{
      if(!this.pointers.delete(e.pointerId))return;
      if(this.pointers.size)[prev,separation]=measure();
      else if(!moved)travel(...this.world(local(e)));
    };
    canvas.addEventListener('wheel',e=>{
      e.preventDefault();this.magnify(Math.exp(-bound(e.deltaY*(e.deltaMode?16:1),220)*.0038),local(e));
    },{passive:false});
  }
  private draw:()=>void;
  private center(x:number,z:number){
    this.x=bound(x,this.data.w);this.z=bound(z,this.data.h);
    if(this.zoom===1)this.x=this.z=0;
    this.update();
  }
  private world([u,v]:P2):P2{
    const s=this.minScale*this.zoom;
    return [this.x+u/s,this.z+v/s];
  }
  private magnify(factor:number,start:P2=[0,0],end=start){
    const [x,z]=this.world(start);
    this.zoom=Math.max(1,Math.min(upperLimit,this.zoom*factor));
    const s=this.minScale*this.zoom;
    this.center(x-end[0]/s,z-end[1]/s);
  }
  update(){
    if(this.pending)return;
    this.pending=requestAnimationFrame(()=>{
      this.pending=0;
      if(!this.element.isConnected)return;
      const {width:w,height:h}=this.canvas.getBoundingClientRect();
      if(!w||!h)return;
      const ratio=Math.min(2,Math.max(1.5,devicePixelRatio));
      const width=Math.round(w*ratio),height=Math.round(h*ratio);
      if(width!==this.canvas.width||height!==this.canvas.height){this.canvas.width=width;this.canvas.height=height;}
      this.minScale=Math.min((w-38)/(2*this.data.w),(h-38)/(2*this.data.h));
      if(!this.fitted){
        this.fitted=true;
        const xs=this.route.trace.map(p=>p[0]),zs=this.route.trace.map(p=>p[1]);
        xs.push(this.current.x);zs.push(this.current.z);
        const west=Math.min(...xs),east=Math.max(...xs),north=Math.min(...zs),south=Math.max(...zs);
        const fit=Math.min((w-132)/(east-west+10),(h-98)/(south-north+10))/this.minScale;
        this.zoom=Math.max(1,Math.min(fit,3.7));
        if(this.zoom>1){this.x=(west+east)*.5;this.z=(north+south)*.5;}
      }
      this.plus.disabled=this.zoom>=upperLimit;
      this.minus.disabled=this.zoom<=1;
      this.draw();
    });
  }
  scale(canvas:HTMLCanvasElement){return this.minScale*this.zoom*canvas.width/canvas.getBoundingClientRect().width;}
  focus(target?:Pin){
    if(target&&this.zoom>1)this.center(target.x,target.z);
    this.update();
  }
  paint(c:CanvasRenderingContext2D,color:string,focus?:Pin){
    const {width:w,height:h}=c.canvas.getBoundingClientRect(),px=c.canvas.width/w,s=this.minScale*this.zoom;
    c.save();c.setTransform(px,0,0,px,0,0);
    const sx=(x:number)=>w/2+(x-this.x)*s,sz=(z:number)=>h/2+(z-this.z)*s;
    const occupied:number[][]=[[w-56,0,w,204],[0,h-48,125,h],[0,0,50,50]];
    const protect=(x:number,y:number,r:number)=>occupied.push([sx(x)-r,sz(y)-r,sx(x)+r,sz(y)+r]);
    protect(this.current.x,this.current.z,14);if(focus)protect(focus.x,focus.z,14);
    for(const i of this.route.indices)protect(...this.route.trace[i],10);
    const used=new Set<string>();
    const shown=w*h/22300+3;
    c.lineJoin='round';c.lineCap='round';c.textBaseline='middle';c.textAlign='center';
    for(const {title,x,z,priority,type,angle}of this.labels){
      if(used.size>shown)break;
      if(priority<(this.zoom<=1.8?17:this.zoom<4?11:0)||used.has(title))continue;
      const u=sx(x),v=sz(z);
      if(u<4||u>w-4||v<4||v>h-4)continue;
      c.font=(type===2?'750 13':type===1?'650 12':'560 11')+'px Route,sans-serif';
      const tw=c.measureText(title).width*.5+3;
      const ww=tw*Math.abs(Math.cos(angle))+9*Math.abs(Math.sin(angle)),hh=tw*Math.abs(Math.sin(angle))+8;
      let hit=false;
      for(const [a,b] of type===2?[[0,-22],[0,22],[tw+15,0],[-tw-15,0]]:type===1?[[0,-16],[0,16]]:[[0,0]]){
        const X=u+a,Y=v+b;
        if(X-ww<4||X+ww>w-4||Y-hh<4||Y+hh>h-4)continue;
        if(occupied.some(([l,t,r,b])=>X-ww<r&&X+ww>l&&Y-hh<b&&Y+hh>t))continue;
        c.save();c.translate(X,Y);c.rotate(angle);
        c.strokeStyle='#0a2026';c.lineWidth=type===2?5:4;
        c.strokeText(title,0,0);c.fillStyle=type===2?'#fff7e0':type===1?'#eddaae':'#b6ccce';
        c.fillText(title,0,0);c.restore();
        if(type===1){
          c.beginPath();c.arc(u,v,2.9,0,Math.PI*2);c.lineWidth=2;c.strokeStyle='#132028';c.stroke();c.fillStyle='#eddaae';c.fill();
        }
        occupied.push([X-ww-7,Y-hh-4,X+ww+7,Y+hh+4]);hit=true;break;
      }
      if(hit)used.add(title);
    }
    const units=[5,10,20,50,100,200,500,1000,2000].filter(m=>m*s<100).pop()??5;
    c.fillStyle='#f4edda';c.font='700 11px Route,sans-serif';c.lineWidth=3;c.strokeStyle='#081b24';
    const mark=(str:string,x:number,y:number)=>{c.strokeText(str,x,y);c.fillText(str,x,y);};
    c.beginPath();c.moveTo(21,8);c.lineTo(27,25);c.lineTo(21,22);c.lineTo(15,25);c.closePath();c.stroke();c.fillStyle=color;c.fill();
    c.fillStyle='#f4edda';mark('N',21,34);
    c.textAlign='left';mark(units<1000?units+' m':units/1000+' km',15,h-26);
    c.beginPath();c.moveTo(16,h-17);c.lineTo(16,h-12);c.lineTo(16+units*s,h-12);c.lineTo(16+units*s,h-17);
    c.lineWidth=4;c.stroke();c.strokeStyle='#f4edda';c.lineWidth=1.7;c.stroke();c.restore();
  }
}
