import * as T from 'three';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { loadGBin, type GBin } from '../core/gbin';
import { geometry } from '../mobile/models/geometry';
import { part } from '../mobile/models/parts';
import { cab, wheel } from '../trips/moto';
import { models } from './catalog';

export type Display = {
  show:(n:number)=>void;
  spin:(on:boolean)=>void;
  frame:()=>HTMLCanvasElement;
  dispose:()=>void;
};

function texture(w:number,h:number,paint:(c:CanvasRenderingContext2D)=>void){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  paint(canvas.getContext('2d')!);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  return texture;
}
// Overhead strip lights and a pair of tall softboxes form highlights across
// the little windows as the visitor turns the model. No network HDR maps.
function studio(){
  const t=texture(512,256,c=>{
    const g=c.createLinearGradient(0,0,0,256);
    g.addColorStop(0,'#e7eff6');g.addColorStop(.38,'#92a1b1');
    g.addColorStop(.49,'#263038');g.addColorStop(.57,'#0e171d');g.addColorStop(1,'#566275');
    c.fillStyle=g;c.fillRect(0,0,512,256);
    c.fillStyle='#fffdee';c.fillRect(20,56,145,26);c.fillRect(28,89,128,5);
    c.fillRect(192,18,39,119);c.fillRect(259,37,130,15);
    c.fillStyle='#e0faff';c.fillRect(400,70,60,52);c.fillRect(466,69,8,53);
    c.fillStyle='#ffae5d';c.fillRect(230,102,121,11);
  });
  t.mapping=T.EquirectangularReflectionMapping;t.wrapS=T.RepeatWrapping;return t;
}
const metal=(color:number,metalness:number,roughness:number)=>new T.MeshStandardMaterial({color,metalness,roughness});
function release(root:T.Object3D){
  const materials=new Set<T.Material>(),geometries=new Set<T.BufferGeometry>();
  root.traverse(o=>{
    if(!(o instanceof T.Mesh))return;
    geometries.add(o.geometry);
    for(const mat of Array.isArray(o.material)?o.material:[o.material])materials.add(mat);
  });
  for(const mat of materials){(mat as T.MeshStandardMaterial).map?.dispose();mat.dispose();}
  for(const g of geometries)g.dispose();
  root.removeFromParent();
}
function stand(){
  const group=new T.Group();
  function ring(radius:number,y:number,h:number,color:number,m=.6,r=.36){
    const item=new T.Mesh(new T.CylinderGeometry(radius,radius-.014,h,112),metal(color,m,r));
    item.position.y=y-h*.5;group.add(item);
  }
  ring(3.11,-.006,.085,0x1c2c35,.14,.69);
  ring(3.135,-.088,.018,0xd9dcc7,.85,.2);
  ring(3.12,-.105,.075,0x212732);
  ring(3.1,-.179,.025,0xd89748,.68,.24);
  ring(3.05,-.202,.085,0x161f27);
  const accents=texture(768,768,c=>{
    c.translate(384,384);
    c.lineWidth=1.8;c.strokeStyle='#d6d8cb69';c.beginPath();c.arc(0,0,331,0,2*Math.PI);c.stroke();
    for(let i=0;i<144;i++){
      c.fillStyle=i%12===0?'#f6cc83':'#c4dbda7c';c.fillRect(-1.35,346,2.7,i%12===0?21:9);
      c.rotate(Math.PI/72);
    }
  });
  const rim=new T.Mesh(new T.PlaneGeometry(6.22,6.22),new T.MeshBasicMaterial({map:accents,transparent:true,depthWrite:false}));
  rim.rotation.x=-Math.PI/2;group.add(rim);
  return group;
}
function shadow(w:number,l:number){
  const shade=texture(128,256,c=>{
    c.translate(64,128);c.scale(1,2);
    const g=c.createRadialGradient(0,0,0,0,0,64);
    g.addColorStop(0,'#01060bee');g.addColorStop(.55,'#030609df');g.addColorStop(.8,'#0103094e');g.addColorStop(1,'#0000');
    c.fillStyle=g;c.fillRect(-64,-64,128,128);
  });
  const slab=new T.Mesh(new T.PlaneGeometry(w*1.55,l*1.36),new T.MeshBasicMaterial({map:shade,transparent:true,depthWrite:false}));
  slab.position.y=.003;slab.rotation.x=-Math.PI/2;return slab;
}
function smallCar(bin:GBin,n:number){
  const {variant,color}=models[n],group=new T.Group();
  if(variant===9){
    const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.3,metalness:.32});
    const body=new T.Mesh(cab(color),material);
    group.add(body);
    const tire=wheel();
    for(const i of [-1,0,1]){
      const t=new T.Mesh(tire,material);t.position.set(.582*i,.255,i===0?1.054:-.892);group.add(t);
    }
  }else{
    const data=bin.meta.cars[variant],g=geometry(bin,data.lods[0],false);
    const tag=g.getAttribute('tag'),base=g.getAttribute('finish'),uv=g.getAttribute('uv');
    const values=new Float32Array(base.count*3),paint=new T.Color(color),t=new T.Color();
    for(let i=0;i<base.count;i++){
      const kind=tag.getX(i);
      t.setRGB(base.getX(i)**2,base.getY(i)**2,base.getZ(i)**2);
      if(kind===part.paint)t.multiply(paint);
      if(kind===part.glass)t.setHex(0x142233);
      if(kind===part.plate)t.setHex(0xf8f7df);
      if(kind===part.livery)t.setHex(0xffffff);
      if(kind===part.sign)t.setHex(0xffbd40);
      values.set([t.r,t.g,t.b],i*3);
    }
    g.setAttribute('color',new T.BufferAttribute(values,3));
    // Use original mesh and material tags. No other game textures, decals
    // or real manufacturer logos are needed for these enamel finishes.
    const parts=[metal(0xffffff,.14,.48),metal(0xffffff,.53,.245),metal(0xffffff,.42,.092),metal(0xffffff,.89,.245),metal(0xffffff,.18,.19)];
    const plate=metal(0xffffff,.1,.51),livery=metal(0xffffff,.44,.29);
    plate.map=texture(256,128,c=>{
      c.fillStyle='#141e29';c.fillRect(0,0,256,128);c.fillStyle=n===0?'#ffc72b':'#ffffff';c.fillRect(7,6,242,116);
      c.textAlign='center';c.fillStyle='#181c1e';c.font='bold 22px sans-serif';c.fillText('P E R Ú',128,33);
      c.font='800 57px sans-serif';c.fillText('GRU-0'+String(n+1).padStart(2,'0'),128,98,222);
    });
    plate.map.flipY=false;
    livery.map=texture(512,256,c=>{
      c.fillStyle='#f9f6e7';c.fillRect(0,0,512,256);
      for(const [i,ink] of ['#ffaa33','#cc2e26','#152730'].entries()){
        c.fillStyle=ink;c.beginPath();c.moveTo(0,50+25*i);c.lineTo(512,110+25*i);
        c.lineTo(512,185+25*i);c.lineTo(0,107+25*i);c.fill();
      }
    });
    parts.push(plate,livery);
    const batches=parts.map(()=>[] as number[]),idx=g.getIndex()!;
    for(let i=0;i<idx.count;i+=3){
      const kind=tag.getX(idx.getX(i));
      const batch=kind===part.paint?1:kind===part.glass?2:kind===part.alloy?3:
        kind===part.plate?5:kind===part.livery?6:[part.head,part.tail,part.reverse,part.left,part.right,part.gloss].includes(kind)?4:0;
      batches[batch].push(idx.getX(i),idx.getX(i+1),idx.getX(i+2));
    }
    let head=0;
    batches.forEach((b,i)=>{
      parts[i].vertexColors=true;
      if(b.length)g.addGroup(head,b.length,i);
      head+=b.length;
    });
    g.setIndex(batches.flat());
    group.add(new T.Mesh(g,parts));
  }
  const box=new T.Box3().setFromObject(group),size=box.getSize(new T.Vector3());
  const scale=Math.min(4.86/size.z,2.73/size.y,2.52/size.x);
  const mid=box.getCenter(new T.Vector3());
  group.position.set(-mid.x*scale,.012-box.min.y*scale,-mid.z*scale);
  group.scale.setScalar(scale);
  const unit=new T.Group();unit.add(group,shadow(scale*size.x,scale*size.z));
  return unit;
}

export async function display(host:HTMLElement,lost:()=>void,manual:()=>void,signal:AbortSignal):Promise<Display>{
  const [data]=await Promise.all([loadGBin('mobile/models/fleet.gbin',10),MeshoptDecoder.ready]);
  if(signal.aborted)throw Error('Collection closed');
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  const el=renderer.domElement;
  el.setAttribute('aria-hidden','true');host.append(el);
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(27,1,.1,100),env=studio();
  scene.environment=env;scene.environmentIntensity=1.34;
  scene.add(new T.HemisphereLight(0xfff7e7,0x88a8cd,1.1));
  for(const [x,y,z,color,brightness] of [[4,5,1,0xffeed9,2.1],[-4,1,3,0x9cd7ff,1.6],[-2,4,-5,0xffb269,2.55]]){
    const lamp=new T.DirectionalLight(color,brightness);
    lamp.position.set(x,y,z);scene.add(lamp);
  }
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.16;
  const showcase=stand();scene.add(showcase);
  let item:T.Group|undefined;
  let spin=false,yaw=-.88,pitch=.287,zoom=1,frame=0,last=0,dirty=true,dead=false;
  const render=()=>{
    const fit=Math.max(.83,Math.min(1.3,cam.aspect)),r=14.6/fit/zoom;
    cam.position.set(0,.83+r*Math.sin(pitch),r*Math.cos(pitch));
    cam.lookAt(0,.83,0);showcase.rotation.y=yaw;
    renderer.render(scene,cam);
  };
  const animate=(now:number)=>{
    if(dead)return;
    const dt=Math.min(.06,(now-last)/1000);last=now;
    if(!document.hidden&&((spin&&dt>.029)||dirty)){
      if(spin)yaw-=dt*.36;
      render();dirty=false;
    }else if(spin&&!document.hidden)last-=dt*1000;
    if(spin)frame=requestAnimationFrame(animate);else frame=0;
  };
  function wake(){dirty=true;if(!frame&&!dead)frame=requestAnimationFrame(animate);}
  const change=()=>{
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    const factor=Math.min(devicePixelRatio,1740/w,1090/h);
    renderer.setSize(Math.ceil(w*factor),Math.ceil(h*factor),false);
    cam.aspect=w/h;cam.fov=cam.aspect<.83?2*Math.atan(Math.tan(.236)*.83/cam.aspect)*180/Math.PI:27;
    cam.updateProjectionMatrix();wake();
  };
  const observer=new ResizeObserver(change);observer.observe(host);change();
  let start:{x:number;y:number;yaw:number;pitch:number;id:number}|undefined;
  el.onpointerdown=e=>{
    if(start)return;
    start={x:e.clientX,y:e.clientY,yaw,pitch,id:e.pointerId};el.setPointerCapture(e.pointerId);
    spin=false;manual();wake();
  };
  el.onpointermove=e=>{
    if(!start||e.pointerId!==start.id)return;
    yaw=start.yaw+(e.clientX-start.x)*5.9/Math.max(240,el.clientWidth);
    pitch=T.MathUtils.clamp(start.pitch+(e.clientY-start.y)*.007,.04,.97);wake();
  };
  el.onlostpointercapture=el.onpointercancel=el.onpointerup=e=>{if(start?.id===e.pointerId)start=undefined;};
  el.addEventListener('wheel',e=>{e.preventDefault();zoom=T.MathUtils.clamp(zoom-e.deltaY*.001,.86,1.29);wake();},{passive:false});
  el.addEventListener('webglcontextlost',()=>{if(!dead)lost();},{once:true});
  return {
    show(n){
      if(item)release(item);
      item=smallCar(data,n);showcase.add(item);yaw=-.98;pitch=.30;zoom=1;wake();
    },
    spin(on){spin=on;wake();},
    frame(){render();return el;},
    dispose(){
      if(dead)return;dead=true;cancelAnimationFrame(frame);observer.disconnect();
      release(scene);env.dispose();renderer.dispose();renderer.forceContextLoss();el.remove();
    }
  };
}
