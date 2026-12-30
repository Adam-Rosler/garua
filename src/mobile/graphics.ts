import * as T from 'three';
import type { Profile } from './profile';
import type { TravelSurface } from './world/surface';
import type { Pose } from './navigation';
import type { Beat } from './story';

export const clamp = (v:number,min:number,max:number) => Math.max(min,Math.min(max,v));
export const lerp = (a:number,b:number,t:number)=>a+(b-a)*t;
export const delta = (a:number,b:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
export const smooth = (rate:number,dt:number)=>1-Math.exp(-rate*dt);
const fade=(a:number,b:number,x:number)=>{const q=clamp((x-a)/(b-a),0,1);return q*q*(3-2*q);};

// One repeating, two-channel noise field for marine stratus and wind ripples.
function noiseMap() {
  const pixels=new Uint8Array(128*128*4);
  let seed=32;
  for(let i=0;i<pixels.length;i+=4) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    pixels[i]=seed>>>24;pixels[i+1]=(seed>>>12)&255;pixels[i+3]=255;
  }
  const tex=new T.DataTexture(pixels,128,128);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;
  tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;
  return tex;
}

const vertex=`
varying vec3 w;
void main(){
 vec4 wp=modelMatrix*vec4(position,1.);
 w=wp.xyz;
 gl_Position=projectionMatrix*viewMatrix*wp;
}`;
const uniforms=`
uniform vec3 horizon, skyColor, sunDir, sunColor;
uniform vec4 climate;
uniform float time, day;
uniform sampler2D grain;
varying vec3 w;`;
const skyFrag=uniforms+`
void main(){
 vec3 d=normalize(w-cameraPosition);
 float h=max(.0,d.y);
 float sun=max(0.,dot(sunDir,d));
 vec3 c=mix(horizon,skyColor,smoothstep(-.09,.69,h));
 vec2 q=d.xz/max(.14,h+.13)*vec2(.075,.112)+vec2(time*.00042,0.);
 float n=texture2D(grain,q*.43).r*.56+texture2D(grain,q).g*.27+
    texture2D(grain,q*2.41).r*.12+texture2D(grain,q*5.6).g*.05;
 float cloud=smoothstep(.37,.78,n)*smoothstep(.02,.19,h);
 c=mix(c,mix(horizon,vec3(1.),.46*day),cloud*.48);
 vec3 stratus=mix(horizon,skyColor,smoothstep(-.01,.42,h));
 c=mix(c,stratus*(1.+(n-.5)*.64*smoothstep(.01,.16,h)),climate.y);
 c+=sunColor*(pow(sun,12.)*.19+pow(sun,138.)*.46+smoothstep(.99973,.9999,sun)*3.);
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
}`;
const seaFrag=uniforms+`
void main(){
 vec3 eye=cameraPosition-w;
 float r=length(eye); vec3 v=eye/r;
 vec2 uv=w.xz*vec2(.012,.025);
 vec2 a=texture2D(grain,uv+vec2(.0037,.016)*time).rg;
 vec2 b=texture2D(grain,uv*.31+vec2(.006,-.003)*time).rg;
 vec2 chop=(a+b-1.)*vec2(.23,.36);
 float surge=sin(dot(w.xz,vec2(-.58,.74))*1.82-time*1.63+b.x*2.);
 vec3 normal=normalize(vec3(chop.x,1.,chop.y+surge*.044));
 float fresnel=pow(1.-clamp(dot(v,normal),0.,1.),3.);
 vec3 c=mix(vec3(.009,.086,.107),vec3(.046,.32,.31),.14+b.x*.63+surge*.08)*(.17+.83*day);
 c=mix(c,horizon,.16+.56*fresnel);
 c+=sunColor*pow(max(0.,dot(reflect(-v,normal),sunDir)),185.)*1.7;
 c+=vec3(.42,.59,.56)*day*smoothstep(1.72,1.94,a.x+b.x)*smoothstep(-.2,1.,surge);
 c=mix(c,horizon,smoothstep(mix(68.,19.,climate.y),mix(570.,136.,climate.y),r));
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
}`;

// A repeating volume of world-space drops. The GPU computes both endpoints
// from stable seeds, so walking, turning and driving never drag a rain sheet
// along with the camera. Opaque scene depth hides drops behind solid surfaces.
const drizzleVertex=/* glsl */`
  attribute vec4 seed;
  uniform vec4 climate;
  uniform float time,day,haveLamps;
  uniform vec2 viewportPx,lampOrigin;
  uniform vec3 movement;
  uniform sampler2D streetLamp;
  varying vec4 tint;
  varying vec2 stroke;
  void main() {
    vec3 fall=vec3(.41+.34*seed.w,-2.15-1.34*seed.x,.23+.17*seed.z);
    vec3 span=vec3(23.,9.6,23.);
    vec3 offset=mod(seed.xyz*span+fall*time-cameraPosition,span)-span*.5;
    offset.x+=.09*sin(.9*time+seed.w*6.28);
    vec3 drop=cameraPosition+offset;
    vec4 head=viewMatrix*vec4(drop,1.);
    float range=length(offset);
    float alpha=smoothstep(.72,1.75,range)*(1.-smoothstep(8.2,11.3,range))*
      (1.-smoothstep(3.8,4.7,abs(offset.y)));
    if(head.z>-.5 || alpha<.001) {
      gl_Position=vec4(2.,2.,2.,1.);
      tint=vec4(0.); stroke=vec2(0.);
      return;
    }
    vec4 a=projectionMatrix*head;
    vec3 trail=(fall-movement*.22)*mix(.019,.034,seed.w);
    vec4 b=projectionMatrix*(head+viewMatrix*vec4(trail,0.));
    vec2 axis=(b.xy/b.w-a.xy/a.w)*viewportPx;
    vec2 side=vec2(axis.y,-axis.x)*inversesqrt(max(.001,dot(axis,axis)));
    vec4 p=mix(a,b,position.y);
    float radius=mix(.60,1.07,seed.w)*clamp(viewportPx.y/700.,.84,1.4);
    p.xy+=side*position.x*radius*2.*p.w/viewportPx;
    gl_Position=p;
    float light=0.;
    if(haveLamps>.5 && climate.x>.01) {
      light=textureLod(streetLamp,(drop.xz-lampOrigin)/96.,2.).g*climate.x;
    }
    vec3 silver=mix(vec3(.29,.44,.63),vec3(.82,.9,.98),day);
    vec3 glow=mix(silver,vec3(1.,.70,.32),min(1.,light*1.7));
    tint=vec4(glow,alpha*climate.z*mix(.22,.60,seed.w)*(.94+.06*day+.64*light));
    stroke=position.xy;
  }
`;
const drizzleFragment=/* glsl */`
  varying vec4 tint;
  varying vec2 stroke;
  void main(){
    float edge=1.-smoothstep(.05,1.,abs(stroke.x));
    float taper=(.22+.78*smoothstep(.0,.80,stroke.y))*(1.-smoothstep(.87,1.,stroke.y));
    gl_FragColor=vec4(tint.rgb,tint.a*edge*taper);
    #include <colorspace_fragment>
  }
`;
const maxDrops=2900;
function drizzle(uniforms:Record<string,T.IUniform>) {
  // One compact indexed batch. Thousands of two-triangle instances can
  // carry a surprising amount of per-instance overhead on phone drivers.
  const geo=new T.BufferGeometry();
  const corners=new Int8Array(maxDrops*12),index=new Uint16Array(maxDrops*6);
  const seeds=new Uint16Array(maxDrops*16);
  const quad=[-1,0,0,1,0,0,-1,1,0,1,1,0], triangles=[0,1,2,2,1,3];
  let state=20636;
  for(let i=0;i<maxDrops;i++){
    corners.set(quad,i*12);
    for(let j=0;j<6;j++)index[i*6+j]=i*4+triangles[j];
    for(let j=0;j<4;j++){
      state=(Math.imul(1664525,state)+1013904223)>>>0;
      const k=i*16+j;
      seeds[k]=seeds[k+4]=seeds[k+8]=seeds[k+12]=state>>>16;
    }
  }
  geo.setAttribute('position',new T.BufferAttribute(corners,3));
  geo.setAttribute('seed',new T.BufferAttribute(seeds,4,true));
  geo.setIndex(new T.BufferAttribute(index,1));
  const mat=new T.ShaderMaterial({uniforms,vertexShader:drizzleVertex,fragmentShader:drizzleFragment,
    transparent:true,depthTest:true,depthWrite:false});
  const mesh=new T.Mesh(geo,mat);
  mesh.name='Garúa';
  mesh.frustumCulled=false;
  mesh.renderOrder=65;
  return mesh;
}

// No fullscreen effects or reflection targets. All world and shadow
// materials receive one consistent light direction.
export class Graphics {
  readonly scene=new T.Scene();
  readonly camera=new T.PerspectiveCamera(62,1,.075,800);
  readonly root=new T.Group();
  readonly renderer:T.WebGLRenderer;
  private fog=new T.Fog(0xbdd6df,65,264);
  private hemi=new T.HemisphereLight(0xf2f7ff,0xc3a383,1.62);
  readonly sun=new T.DirectionalLight(0xffe4c4,2.3);
  private noise=noiseMap();
  private uniforms={
    horizon:{value:this.fog.color},skyColor:{value:new T.Color()},sunDir:{value:this.sun.position},
    sunColor:{value:new T.Color()},day:{value:1},time:{value:0},grain:{value:this.noise},
    climate:{value:new T.Vector4()},viewportPx:{value:new T.Vector2()},movement:{value:new T.Vector3()},
    streetLamp:{value:this.noise as T.Texture},lampOrigin:{value:new T.Vector2()},haveLamps:{value:0},
  };
  private rain?:ReturnType<typeof drizzle>;
  private lastEye=new T.Vector3();
  private eyeValid=false;
  private readonly motion=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):undefined;
  private sky=new T.Mesh(new T.SphereGeometry(665,28,14),new T.ShaderMaterial({
    uniforms:this.uniforms,vertexShader:vertex,fragmentShader:skyFrag,side:T.BackSide,depthWrite:false
  }));
  private ocean=new T.Mesh(new T.PlaneGeometry(1340,1340).rotateX(-Math.PI/2),new T.ShaderMaterial({
    uniforms:this.uniforms,vertexShader:vertex,fragmentShader:seaFrag
  }));
  private position=new T.Vector3();
  private daylight=1;
  private width=0;
  private height=0;
  private scale=1;
  private applied=0;
  private sizeDirty=false;
  private reduced=false;
  private saving=false;
  private quality=-1;
  private slow=0;
  private fast=0;
  private time=0;
  private frames=0;
  private longest=0;
  private fps=0;
  private fov=0;
  private radius=0;
  private shoulder=0;
  private shot?:{yaw:number;tilt:number;offset:number};
  private targetY=NaN;
  private touched=0;
  private fwd=new T.Vector3();
  private temp=new T.Color();
  private mist=new T.Color();
  private indoor=false;
  private look=new T.Vector3();
  first=false;
  yaw=0;
  tilt=.165;
  constructor(canvas:HTMLCanvasElement,private profile:Profile) {
    // WebGL locks multisampling when the context is created. Reserve it for
    // High starts so Automatic can shed load without rebuilding the scene.
    const opts={alpha:false,antialias:profile.quality===2,depth:true,stencil:false,preserveDrawingBuffer:false,premultipliedAlpha:false};
    const context=canvas.getContext('webgl2',opts) as WebGL2RenderingContext | null;
    if(!context) throw Error('webgl');
    this.renderer=new T.WebGLRenderer({canvas,context,...opts});
    this.renderer.outputColorSpace=T.SRGBColorSpace;
    this.renderer.toneMapping=T.NoToneMapping;
    this.renderer.autoClear=true;
    this.scene.fog=this.fog;
    this.scene.userData.mobileWeather=this.uniforms;
    this.sky.frustumCulled=false;
    // Render sky last wherever geometry has not already filled the depth buffer.
    this.sky.renderOrder=1000; this.ocean.renderOrder=900;
    this.scene.add(this.hemi,this.sun,this.sky,this.ocean,this.root);
    this.resize(true);
    this.light(0);
  }
  get day() {return this.daylight;}
  get detail() {return this.reduced ? 0 : this.profile.quality;}
  stats() {
    const {render,memory}=this.renderer.info, {width,height}=this.renderer.domElement;
    return {fps:this.fps,width,height,quality:this.quality,detail:this.detail,batterySaver:this.saving,
      weather:this.profile.weather??'auto',rain:this.rain?.visible?this.rain.geometry.drawRange.count/6:0,
      wet:this.uniforms.climate.value.z,fog:this.indoor?0:this.fog.far,
      calls:render.calls,triangles:render.triangles,geometries:memory.geometries,textures:memory.textures};
  }
  requestResize(force=false) {
    this.sizeDirty=true;
    if(force)this.applied=0;
  }
  beginFrame(dt:number) {
    // Resizing a WebGL canvas clears it. Coalesce viewport notifications and
    // resolution changes into the frame we are actually about to paint.
    if(dt>0){this.frames++;this.time+=dt;this.longest=Math.max(this.longest,dt);}
    if(this.time>=1) {
      this.budget();
      // Catch a viewport that settled after the last browser notification.
      this.sizeDirty=true;
    }
    if(this.sizeDirty) {
      this.resize(this.applied!==this.scale);
      this.sizeDirty=false;
    }
  }
  private budget() {
    const fps=this.fps=Math.round(this.frames/this.time);
    // Some mobile browsers pace every frame at 30 Hz in low-power mode.
    // Probe one smaller size, then avoid chasing a cap with a blurrier image.
    const paced=fps>=29&&fps<=31&&this.longest<.039;
    this.frames=0;this.time=0;this.longest=0;
    // Require sustained pressure so one slow tile or shader compile cannot
    // soften the picture. High favours sharpness, Automatic favours motion.
    const low=this.saving?25:this.quality===2?29:42;
    this.slow=fps<low && (!paced || this.scale===1) ? this.slow+1:0;
    this.fast=fps>=(this.saving?29:54) ? this.fast+1:0;
    if(this.slow>=2) {
      const floor=[.65,.58,.7][this.quality];
      this.scale=Math.max(floor,this.scale*(!paced&&fps<low*.75?.81:.91));
      this.slow=0;
      if(this.quality===1 && this.scale<.84)this.reduced=true;
    } else if(this.fast>=4 && this.scale<1) {
      this.scale=Math.min(1,this.scale+.08);this.fast=0;
    } else if(this.fast>=6 && this.reduced) {
      // Bring traffic and foliage back once full resolution is stable.
      this.reduced=false;this.fast=0;
    }
  }
  private resize(force=false) {
    const canvas=this.renderer.domElement;
    const w=Math.max(1,canvas.clientWidth||window.innerWidth),h=Math.max(1,canvas.clientHeight||window.innerHeight);
    const q=this.profile.quality,saving=q===0 && !!this.profile.batterySaver;
    const changed=q!==this.quality || saving!==this.saving;
    if(!force && w===this.width && h===this.height && !changed) return;
    this.width=w;this.height=h;
    if(changed){
      this.quality=q;this.saving=saving;this.scale=1;this.slow=this.fast=0;this.reduced=false;
      this.time=this.frames=this.fps=this.longest=0;
    }
    const cap=[395000,850000,1450000][q];
    const ratio=Math.min(devicePixelRatio||1,[1.2,1.8,2.5][q],Math.sqrt(cap/(w*h)))*this.scale;
    this.applied=this.scale;
    this.renderer.setSize(Math.round(w*ratio),Math.round(h*ratio),false);
    this.uniforms.viewportPx.value.set(canvas.width,canvas.height);
    this.camera.aspect=w/h; this.camera.updateProjectionMatrix();
  }
  light(dt:number) {
    const u=this.uniforms;
    u.time.value=(u.time.value+dt)%36000;
    const angle=(this.profile.hour-6)*Math.PI/12;
    const altitude=Math.sin(angle);
    const day=u.day.value=this.daylight=fade(-.20,.34,altitude);
    const gold=(1-fade(.02,.59,altitude))*fade(-.3,0,altitude);
    // Automatic tracks the game clock. Keep the first daytime load dry,
    // and leave animated rain opt-in on slower devices and reduced motion.
    const weather=this.profile.weather??'auto';
    const coast=1-fade(.16,.78,altitude);
    const shower=weather==='auto'&&this.detail>0&&!this.saving&&!this.motion?.matches
      ? coast*fade(.28,.98,Math.cos(angle*12+.55))*.56 : 0;
    const wet=this.indoor?0:weather==='drizzle'?1:shower;
    const cloud=this.indoor||weather==='clear'?0:weather==='haze'?.78:weather==='drizzle'?1:
      .08+.44*coast+.5*wet;
    this.sun.position.set(Math.cos(angle)*.86,Math.max(.20,altitude),.39).normalize();
    this.fog.color.setHex(0x24324a).lerp(this.temp.setHex(0xc6dce4),day).lerp(this.temp.setHex(0xf0b894),gold*.8);
    u.skyColor.value.setHex(0x0c172e).lerp(this.temp.setHex(0x6499bd),day).lerp(this.temp.setHex(0x978bac),gold*.45);
    this.fog.near=65-42*cloud-6*wet;
    this.fog.far=264-125*cloud-8*wet;
    this.fog.color.lerp(this.mist.setHex(0x25374a).lerp(this.temp.setHex(0xa4b6be),day),cloud);
    u.skyColor.value.lerp(this.mist.setHex(0x131f33).lerp(this.temp.setHex(0x778b9a),day),cloud);
    this.sun.color.setHex(0xffedd4).lerp(this.temp.setHex(0xffb167),gold).lerp(this.temp.setHex(0x90baff),1-day);
    // Preserve the clear-day dusk threshold for streetlights and windows
    // independently of cloud cover attenuating the direct light.
    const beam=lerp(.49,2.35,day)*(1-gold*.22);
    const evening=1-fade(.20,1.56,beam*this.sun.color.r);
    u.climate.value.set(evening,cloud,wet,this.detail);
    this.sun.color.lerp(this.temp.setHex(0xd6ecff),cloud*day*.52);
    u.sunColor.value.copy(this.sun.color).multiplyScalar(fade(-.08,.1,altitude)*(1-cloud)*(1-cloud));
    this.hemi.color.setHex(0x8ba2cb).lerp(this.temp.setHex(0xf2f7ff),day);
    this.hemi.groundColor.setHex(0x78666a).lerp(this.temp.setHex(0xc3a383),day);
    this.hemi.intensity=this.indoor?2.16:lerp(1.12,1.62,day)+cloud*lerp(.08,.49,day);
    this.sun.intensity=this.indoor?.82:beam*(1-cloud*lerp(.34,.59,day));
    u.haveLamps.value=0;
    u.streetLamp.value=this.noise;
    if(wet>.02){
      if(!this.rain){
        this.rain=drizzle(u);
        this.root.add(this.rain);
      }
      this.rain.visible=true;
      const count=this.saving?420:this.detail===0?710:this.detail===1?1620:maxDrops;
      this.rain.geometry.setDrawRange(0,count*6);
    } else if(this.rain){
      this.rain.visible=false;
      this.eyeValid=false;
    }
  }
  room(inside:boolean) {
    this.indoor=inside;this.root.visible=this.sky.visible=this.ocean.visible=!inside;
    this.scene.fog=inside?null:this.fog;
    this.renderer.setClearColor(inside?0xa3b1ad:0x0a1619);
    this.light(0);
  }
  reset(yaw:number) {
    this.shot=undefined;this.shoulder=0;this.eyeValid=false;
    this.yaw=yaw;this.tilt=.115;this.touched=0;this.targetY=NaN;this.radius=0;
  }
  // For a street conversation, look past the player's shoulder. Pick the
  // clearer side before starting the move and keep the normal wall sweep.
  conversation(p:Pose,subject:Beat,world:TravelSurface) {
    const dx=subject.x-p.x,dz=subject.z-p.z,d=Math.hypot(dx,dz);
    if(d<.55||d>8)return;
    const animal=typeof subject.actor==='string', facing=Math.atan2(dx,dz);
    p.yaw=facing;
    if(this.first) {
      this.shot={yaw:facing,tilt:animal?Math.atan2(1.24,d):.04,offset:0};
      return;
    }
    const portrait=this.camera.aspect<1;
    const offset=Math.min(portrait?.55:.77,d*.27);
    const spread=Math.asin(Math.min(.79,offset*2.18/d));
    let best=-Infinity;
    for(const side of [-1,1]) {
      const yaw=facing+side*spread,s=Math.sin(yaw),c=Math.cos(yaw);
      const x=p.x-c*offset*side,z=p.z+s*offset*side;
      let clearance=0;
      for(let n=0;n<3.65;n+=.25) {
        if(world.blocked(x-n*s,z-n*c,.24,p.y))break;
        clearance=n;
      }
      const cx=x-clearance*s,cz=z-clearance*c;
      let score=clearance-.16*Math.abs(delta(this.yaw,yaw));
      for(let t=.04;t<.93;t+=.04) {
        if(world.blocked(lerp(cx,subject.x,t),lerp(cz,subject.z,t),.17,p.y)) {score-=5;break;}
      }
      if(score>best) {
        this.shot={yaw,offset:side*offset,tilt:animal?.215:.035};
        best=score;
      }
    }
  }
  private spot=[0,0,0];private aside=new T.Vector3();
  releaseSubject() {this.shot=undefined;}
  /** A close look at something small. The view glides there and back. */
  private near?:{eye:T.Vector3;look:T.Vector3;k:number;off:boolean};
  peek(eye?:{x:number;y:number;z:number},look?:{x:number;y:number;z:number}) {
    if(!eye||!look){if(this.near)this.near.off=true;return;}
    this.near={eye:new T.Vector3(eye.x,eye.y,eye.z),look:new T.Vector3(look.x,look.y,look.z),k:this.near?.k??0,off:false};
  }
  pan(dx:number,dy:number) {
    if(!dx&&!dy) return;
    this.releaseSubject();
    this.yaw-=dx*3.65/Math.max(345,Math.min(this.width,this.height));
    this.tilt=clamp(this.tilt+dy*2.42/Math.max(355,Math.min(this.width,this.height)),this.first?-1.22:-.57,1.08);
    this.touched=1.5;
  }
  follow(p:Pose,dy:number,driving:boolean,speed:number,world:TravelSurface,dt:number,roomBlock?:(x:number,z:number,r:number)=>boolean,tall=false,aiming=false,passenger=false) {
    this.touched-=dt;
    const first=this.first;
    if(this.shot) {
      this.yaw+=delta(this.yaw,this.shot.yaw)*smooth(7.5,dt);
      this.tilt=lerp(this.tilt,this.shot.tilt,smooth(7.5,dt));
    }
    // A centred third-person camera puts the target bracket on the player's back.
    const aim=aiming&&!first&&!driving&&!this.indoor&&!this.shot;
    this.shoulder=lerp(this.shoulder,this.shot?.offset??(aim?.94:0),smooth(9,dt));
    if (driving && this.touched<=0) {
      const k=smooth(first?10:4.5,dt);
      this.yaw+=delta(this.yaw,p.yaw)*k;
      this.tilt=lerp(this.tilt,first?.11:tall?.26:.235,smooth(3.2,dt));
    }
    const portrait=this.camera.aspect<1;
    const fov=(portrait?75:58)+(driving?4:0)+Math.min(6,Math.abs(speed)*.21);
    if(Math.abs(this.fov-fov)>.08) {
      this.fov=fov; this.camera.fov=fov; this.camera.updateProjectionMatrix();
    }
    const sin=Math.sin(this.yaw),cos=Math.cos(this.yaw);
    const aimHeight=first?(driving?(tall?1.64:1.33):1.57):driving?(tall?1.52:1.16):1.07;
    const y=p.y+aimHeight+dy*(first?1:.47);
    if(!Number.isFinite(this.targetY)||Math.abs(y-this.targetY)>1.5) this.targetY=y;
    this.targetY=lerp(this.targetY,y,smooth(first?28:16,dt));
    this.fwd.set(sin*Math.cos(this.tilt),-Math.sin(this.tilt),cos*Math.cos(this.tilt));
    this.position.set(p.x,this.targetY,p.z);
    let lateral=0;
    if(passenger&&!first){
      // The player is on the rear bench. Frame the whole mototaxi.
      this.position.x+=Math.sin(p.yaw)*.78;
      this.position.z+=Math.cos(p.yaw)*.78;
    }
    // Drive from just above the bonnet in first-person, to avoid hiding inside
    // an opaque windscreen. Walk in first-person in confined spaces.
    if (first) {
      if(driving) this.position.y+=tall?.42:.37;
      this.radius=0;
    } else {
      if(Math.abs(this.shoulder)>.005 && !driving && !this.indoor) {
        const x=p.x-cos*this.shoulder,z=p.z+sin*this.shoulder;
        if(!world.blocked(x,z,.21,p.y)){
          this.position.set(x,this.targetY,z);
          if(aim)lateral=this.shoulder;
        }
      }
      const desired=driving?(portrait?(tall?9.0:7.7):(tall?8.0:6.7))+Math.min(1.9,Math.abs(speed)*.06):this.indoor?2.58:passenger?(portrait?5.7:4.35):3.62;
      let reach=desired;
      for (let d=.18;d<=desired+.18;d+=.18) {
        const x=this.position.x-this.fwd.x*d,z=this.position.z-this.fwd.z*d;
        const h=this.targetY-this.fwd.y*d;
        if (roomBlock ? roomBlock(x,z,.2)||h>p.y+2.74||h<p.y+.18 :
            world.blocked(x,z,.20,p.y)||h<world.height(x,z,p.y)+.24) {
          reach=Math.max(0,d-.24);break;
        }
      }
      if (this.radius===0 && reach>=desired) this.radius=reach;
      else this.radius=Math.min(reach,lerp(this.radius,reach,smooth(9,dt)));
      // Lens clearance is measured in the current field of view. When
      // squeezed against a wall, ease up to eye height and hide the actor
      // before an arm or the roof of a car can fill the screen.
      if(!driving)this.position.y+=.50*(1-fade(.55,1.65,this.radius));
      else this.position.y+=.63*(1-fade(1.8,3.4,this.radius));
      this.position.addScaledVector(this.fwd,-this.radius);
    }
    if(this.rain?.visible){
      const v=this.uniforms.movement.value;
      if(this.eyeValid&&dt>0&&this.lastEye.distanceToSquared(this.position)<50)
        v.subVectors(this.position,this.lastEye).multiplyScalar(1/dt).clampLength(0,22);
      else v.set(0,0,0);
      this.lastEye.copy(this.position);this.eyeValid=true;
    }
    this.camera.position.copy(this.position);
    this.look.copy(this.position).addScaledVector(this.fwd,this.radius+5);
    // Cross the player's line of fire five metres ahead, without steering the player.
    this.look.x+=cos*lateral;
    this.look.z-=sin*lateral;
    if(this.near) {
      const n=this.near;
      n.k=clamp(n.k+(n.off?-2.6:1.9)*dt,0,1);
      const k=n.k*n.k*(3-2*n.k);
      // Portrait screens see less to the sides: step back a little.
      const back=portrait?1.35:1;
      this.near.eye.toArray(this.spot);
      this.camera.position.lerp(this.aside.fromArray(this.spot).sub(n.look).multiplyScalar(back).add(n.look),k);
      this.look.lerp(n.look,k);
      if(n.off&&n.k<=0)this.near=undefined;
    }
    this.camera.lookAt(this.look);
    this.sky.position.copy(this.position); this.ocean.position.set(p.x,0,p.z);
    return this.radius>(driving?2.66:portrait?1.1:1.45);
  }
  // Keep the same sky and water around a camera without a player rig.
  overlook(eye:T.Vector3) {
    this.sky.position.copy(eye);
    this.ocean.position.set(eye.x,0,eye.z);
  }
  draw() {this.renderer.render(this.scene,this.camera);}
  dispose() {
    if(this.rain){
      this.rain.removeFromParent();this.rain.geometry.dispose();this.rain.material.dispose();
    }
    for(const m of [this.sky,this.ocean]){m.geometry.dispose();m.material.dispose();}
    this.noise.dispose();this.renderer.dispose();
  }
}
