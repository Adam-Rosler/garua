/** The Ultra level of the trips, for a computer with a capable card. Loaded on its own, only when it is chosen:
 * real sun and sky, four shadow maps, occlusion and contact shadows, a linear HDR picture with 4x MSAA, bloom, exposure and the film curve of the main game. */
import * as T from 'three';
import type { Graphics } from '../../mobile/graphics';
import * as G from './shaders';
import { CAST, SEEN, SOLID, Skin, type Item } from './materials';
import { UltraKit } from './kit';
import { Town } from './town';
import { garden, seeds } from './gardens';
import { Fleet } from '../moto';
import type { Journey } from '../journey';

const RADII=[9,30,95,330],TILE=2048,FIELD=384,FAR_OFF=240;
const STEPS=[.8,1,1.25,1.5];
const smooth=(a:number,b:number,x:number)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;

/** Position of the sun over Lima at a clock hour (the clear season, end of December). x east, z south. */
export function sunAt(hour:number,latitude=-12.05,out=new T.Vector3()){
  const H=(hour-12.1)*Math.PI/12,dec=-22*Math.PI/180,lat=latitude*Math.PI/180;
  return out.set(-Math.cos(dec)*Math.sin(H),Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*Math.cos(dec)*Math.cos(H),
    -(Math.cos(lat)*Math.sin(dec)-Math.sin(lat)*Math.cos(dec)*Math.cos(H)));
}
/** What the air leaves of the sun, the same sum as in the sky shader. */
function through(up:number,dust:number){
  const Rg=6360e3,Ra=6420e3,s=Math.max(up,.004),o=[0,0,0];
  const l=-Rg*s+Math.sqrt(Rg*Rg*s*s+Ra*Ra-Rg*Rg);
  for(let i=0;i<40;i++){
    const a=(i/40)**2,z=((i+1)/40)**2,t=l*(a+z)/2,w=(z-a)*l,h=Math.sqrt(Rg*Rg+t*t+2*Rg*t*s)-Rg;
    o[0]+=Math.exp(-h/8000)*w;o[1]+=Math.exp(-h/1200)*w;o[2]+=Math.max(0,1-Math.abs(h-25e3)/15e3)*w;
  }
  const v=(r:number,z:number)=>Math.exp(-(r*o[0]+4.4e-6*dust*1.1*o[1]+z*o[2])*1);
  return new T.Vector3(v(5.8e-6,.65e-6),v(13.5e-6,1.881e-6),v(33.1e-6,.085e-6));
}

/** `chosen` = the player asked for it. By itself Ultra starts only on a card of its own (not on processor graphics). */
export function capable(renderer:T.WebGLRenderer,chosen=false){
  const gl=renderer.getContext() as WebGL2RenderingContext,info=gl.getExtension('WEBGL_debug_renderer_info');
  const name=String(gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER));
  if(!gl.getExtension('EXT_color_buffer_float')||gl.getParameter(gl.MAX_TEXTURE_SIZE)<8192||/swiftshader|llvmpipe|software|basic render/i.test(name))return false;
  if(chosen)return true;
  return /nvidia|geforce|rtx|quadro|radeon (rx|pro)|\brx ?\d{3,4}|intel.*arc|apple m\d/i.test(name)&&!/geforce (gt|mx|[2-9]\d\dm?\b)|gtx (4|5|6|7|9[0-5])\d/i.test(name);
}

/** Ultra fetches about 180 MB. By itself it does so only on a good line that is not metered. */
function slowLine(){
  const c=(navigator as {connection?:{saveData?:boolean;effectiveType?:string;downlink?:number}}).connection;
  return !!c&&(!!c.saveData||(c.effectiveType??'4g')!=='4g'||(c.downlink??10)<5);
}

export class Ultra {
  readonly skin:Skin;
  private town=new Town();
  /** every frame draws every shadow map: for a film taken picture by picture */
  film=false;
  private step=1;
  private ceiling=3;
  private r:T.WebGLRenderer;
  private plain:{sky:T.Material;sea:T.Material;draw:()=>void;begin:(dt:number)=>void};
  private W=0;private H=0;private w=0;private h=0;
  private main?:T.WebGLRenderTarget;
  private pre?:T.WebGLRenderTarget;
  private ao?:T.WebGLRenderTarget[];
  private bloom:T.WebGLRenderTarget[]=[];
  private blurred:T.WebGLRenderTarget[]=[];
  private atlas:T.WebGLRenderTarget;
  private tops:T.WebGLRenderTarget;
  private open:T.WebGLRenderTarget;
  private air:T.WebGLRenderTarget;
  private meters:T.WebGLRenderTarget[];
  private env?:T.WebGLRenderTarget;
  private items:Item[]=[];
  private sunCams=RADII.map(()=>new T.OrthographicCamera(-1,1,1,-1,0,1));
  private above=new T.OrthographicCamera(FIELD/2,-FIELD/2,FIELD/2,-FIELD/2,1,400);
  private flat=new T.OrthographicCamera(-1,1,1,-1,0,1);
  private quad=new T.Mesh(new T.BufferGeometry());
  private stage=new T.Scene();
  private pass:Record<string,T.ShaderMaterial>={};
  private height:T.ShaderMaterial;
  private hour=NaN;private climateAt='';
  private fieldAt=new T.Vector2(Infinity,Infinity);private fieldOf=-1;
  private tried=0;private frame=0;private clock=0;private count=0;private low=0;private good=0;private first=true;
  private hidden:T.Object3D[]=[];
  readonly day=new T.Vector3();
  private sunOut=new T.Vector3();
  readonly u={
    uShadow:{value:null as T.Texture|null},uCascade:{value:RADII.map(()=>new T.Matrix4())},uTexel:{value:new T.Vector4()},
    uOcclusion:{value:null as T.Texture|null},uOpen:{value:null as T.Texture|null},uTops:{value:null as T.Texture|null},
    uPixel:{value:new T.Vector2()},uField:{value:new T.Vector4()},uBounce:{value:new T.Vector3()},uHaze:{value:new T.Vector4()},uLamps:{value:0},
    uSky:{value:null as T.Texture|null},uGrain:{value:null as T.Texture|null},uSunDir:{value:new T.Vector3(0,1,0)},uBeam:{value:new T.Vector3()},
    uSunOut:{value:new T.Vector3()},uGround:{value:new T.Vector3()},uGlow:{value:new T.Vector3()},uCloud:{value:new T.Vector4()},time:{value:0},
  };
  private kit?:UltraKit;
  private leave=()=>{};
  private seat=()=>{};
  /** Fetches the files while the player is on High already. go() changes over. Throws when the card cannot do it: High stays. */
  static async load(j:Journey,chosen:boolean,weak:()=>void){
    const soft=import.meta.env.DEV&&!!(window as any).__soft; // shader check on the processor
    if(!soft&&!capable(j.g.renderer,chosen))throw Error('This card cannot do it');
    if(!soft&&!chosen&&slowLine())throw Error('Too much to fetch on this connection, unless the player asks for it');
    const early:T.Material[]=[],kit=await UltraKit.load(j.g.renderer,j.ride.id,m=>early.push(m));
    await seeds(j.world.landmarks,kit.plantsOf);
    return {go:()=>Ultra.start(j,kit,early,weak),drop:()=>kit.dispose()};
  }
  /** Trees and cars of the full game, longer sight, and the renderer. */
  private static start(j:Journey,kit:UltraKit,early:T.Material[],weak:()=>void){
    const fleet=j.fleet;
    const u=new Ultra(j.g,()=>j.world.group,()=>+j.night,j.ride.area==='trujillo'?-8.11:-12.05,weak);
    u.leave=()=>kit.dispose();
    try{
      u.kit=kit;kit.patch=u.skin.patch;early.forEach(u.skin.patch);u.skin.surfaces=kit.surfaces.uniforms;
      j.world.group.add(kit.forest);
      j.world.dressing(kit,[240,640]);
      const bare=garden(j.world.landmarks,kit.plantsOf);
      fleet.car=(variant:number)=>kit.car(variant);
      let n=0;
      fleet.person=(variant:number)=>kit.dress(Fleet.prototype.person.call(fleet,variant),(variant*.618034+(n++)*.17157)%1);
      const change=()=>{for(const c of j.streets.cars){
        const old=c.model,now=fleet.car(c.variant);now.root.position.copy(old.root.position);now.root.quaternion.copy(old.root.quaternion);now.root.visible=old.root.visible;
        old.root.parent?.add(now.root);(c as {model:typeof now}).model=now;old.dispose();
      }};
      change();
      // those who were there before: the player, and a crowd that comes anew
      const crowd=()=>{j.streets.clear(j.driver.car);if(j.driver.pos)j.traffic.reset(j.driver.pos,false);};
      const me=j.driver.model,end=me.dispose;kit.dress(me,.31);const undress=me.dispose;
      u.seat=()=>kit.board(j.driver.car?.model,j.driver.car?.variant);
      crowd();
      u.leave=()=>{delete (fleet as {car?:unknown}).car;delete (fleet as {person?:unknown}).person;u.seat=()=>{};kit.board();
        me.dispose=()=>{};undress.call(me);me.dispose=end;change();crowd();j.world.dressing();bare();kit.forest.removeFromParent();kit.dispose();};
      const p=j.driver.pos;if(p)j.world.update(p.x,p.z,2,true);
    }catch(e){u.dispose();throw e;}
    return u;
  }
  constructor(private g:Graphics,private world:()=>T.Object3D|undefined,private night:()=>number,private latitude:number,private weak:()=>void){
    const r=this.r=g.renderer,p=g as any;
    r.getContext().getExtension('OES_texture_float_linear');
    this.u.uGrain.value=p.noise;
    this.skin=new Skin(this.u);
    this.plain={sky:p.sky.material,sea:p.ocean.material,draw:g.draw,begin:g.beginFrame};
    const half=(w:number,h:number,o:T.RenderTargetOptions={})=>new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthBuffer:false,...o});
    this.air=half(512,256,{wrapS:T.RepeatWrapping});this.u.uSky.value=this.air.texture;
    const depth=new T.DepthTexture(TILE*2,TILE*2,T.UnsignedIntType);
    depth.compareFunction=T.LessEqualCompare;depth.minFilter=depth.magFilter=T.LinearFilter;
    this.atlas=new T.WebGLRenderTarget(TILE*2,TILE*2,{format:T.RedFormat,type:T.UnsignedByteType,depthTexture:depth,minFilter:T.NearestFilter,magFilter:T.NearestFilter});
    this.atlas.scissorTest=true;this.u.uShadow.value=depth;
    this.tops=half(512,512,{format:T.RedFormat,depthBuffer:true});this.open=half(256,256);
    this.u.uTops.value=this.tops.texture;this.u.uOpen.value=this.open.texture;
    this.meters=[0,1].map(()=>new T.WebGLRenderTarget(1,1,{type:T.FloatType,format:T.RGBAFormat,depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter}));
    this.height=new T.ShaderMaterial({side:T.DoubleSide,vertexShader:'varying float y;void main(){vec4 w=modelMatrix*vec4(position,1.);y=w.y;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader:'varying float y;void main(){gl_FragColor=vec4(y);}'});
    const tri=this.quad.geometry;
    tri.setAttribute('position',new T.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));
    tri.setAttribute('uv',new T.BufferAttribute(new Float32Array([0,0,2,0,0,2]),2));
    this.quad.frustumCulled=false;this.stage.add(this.quad);
    const make=(fragmentShader:string,uniforms:Record<string,T.IUniform>)=>new T.ShaderMaterial({vertexShader:G.screen,fragmentShader,uniforms,depthTest:false,depthWrite:false,blending:T.NoBlending});
    const v=(value:any=null)=>({value});
    this.pass={
      air:make(G.air,{uSunDir:this.u.uSunDir,uBeam:this.u.uBeam,uDust:v(1)}),
      ao:make(G.occlusion,{uDepth:v(),uUnproject:v(new T.Matrix4()),uProject:v(new T.Matrix4()),uSunView:v(new T.Vector3()),uSize:v(new T.Vector2())}),
      blur:make(G.smoothOcclusion,{uIn:v(),uDepth:v(),uStep:v(new T.Vector2()),uLens:v(new T.Vector2())}),
      open:make(G.openSky,{uTops:this.u.uTops,uWidth:v(FIELD)}),
      down:make(G.bloomDown,{uIn:v(),uStep:v(new T.Vector2()),uFirst:v(0)}),
      up:make(G.bloomUp,{uIn:v(),uSame:v(),uStep:v(new T.Vector2()),uMix:v(.6)}),
      meter:make(G.meter,{uIn:v(),uWas:v(),uRate:v(1),uKey:v(.2),uRange:v(new T.Vector2(.05,8))}),
      add:make('varying vec2 vUv;uniform sampler2D uIn;uniform float uShare;void main(){gl_FragColor=vec4(texture2D(uIn,vUv).rgb*uShare,1.);}',{uIn:v(),uShare:v(1)}),
      develop:make(G.develop,{uIn:v(),uBloom:v(),uMeter:v(),uStep:v(new T.Vector2()),uCurve:v(new T.Vector4()),uGrade:v(new T.Vector3(1.14,1.12,0)),uSeed:v(0),uSharp:v(.12)}),
    };
    const sky=(probe:boolean)=>new T.ShaderMaterial({uniforms:this.u,vertexShader:G.domeVertex,fragmentShader:G.dome(probe),side:T.BackSide,depthWrite:false});
    p.sky.material=sky(false);
    p.ocean.material=new T.ShaderMaterial({uniforms:this.u,vertexShader:G.domeVertex.replace('gl_Position.z=gl_Position.w*.9999999;',''),fragmentShader:G.sea});
    this.probe.add(new T.Mesh(new T.SphereGeometry(40,48,32),sky(true)));
    g.root.add(this.town.group);
    g.draw=()=>this.draw();
    g.beginFrame=dt=>this.begin(dt);
    this.W=0;
  }
  private probe=new T.Scene();
  stats(){return {level:'ultra',scale:STEPS[this.step],canvas:[this.W,this.H],inner:[this.w,this.h],items:this.items.length,sun:this.u.uSunDir.value.toArray().map(v=>+v.toFixed(3)),out:this.u.uSunOut.value.toArray().map(v=>+v.toFixed(2))};}
  get scale(){return STEPS[this.step];}
  set scale(v:number){this.step=this.ceiling=Math.max(0,STEPS.findIndex(s=>s>=v-.01));this.W=0;}

  // ---- size and budget
  private begin(dt:number){
    if(dt>0){this.clock+=dt;this.count++;}
    if(this.clock>=1){
      const fps=this.count/this.clock;this.clock=this.count=0;
      // the first seconds go to shaders and textures and say nothing about the card
      if(this.warm>0){this.warm--;this.resize();return;}
      this.low=fps<47?this.low+1:0;this.good=fps>57?this.good+1:0;
      if(!this.film){
        // a card that cannot follow at all is not asked three times
        if(fps<24&&this.low>=2)this.step=0;
        if(this.low>=3&&(this.step>0||fps>=38||this.low>=(fps<15?4:8))){
          this.low=0;
          if(this.step>0){this.step--;this.ceiling=this.step+(this.tried++?0:1);this.W=0;}
          else if(fps<38){this.weak();return;}
        } else if(this.good>=8&&this.step<this.ceiling){this.good=0;this.step++;this.W=0;}
      }
    }
    this.resize();
  }
  private resize(){
    const c=this.r.domElement,cw=Math.max(1,c.clientWidth||innerWidth),ch=Math.max(1,c.clientHeight||innerHeight);
    const k=Math.min(devicePixelRatio||1,Math.sqrt(3.7e6/(cw*ch))),W=Math.round(cw*k),H=Math.round(ch*k);
    if(W===this.W&&H===this.H)return;
    this.W=W;this.H=H;
    this.r.setSize(W,H,false);
    this.g.camera.aspect=cw/ch;this.g.camera.updateProjectionMatrix();
    this.release();
    const s=STEPS[this.step],w=this.w=Math.round(W*s),h=this.h=Math.round(H*s);
    const half=(a:number,b:number,o:T.RenderTargetOptions={})=>new T.WebGLRenderTarget(a,b,{type:T.HalfFloatType,depthBuffer:false,...o});
    this.main=half(w,h,{depthBuffer:true,samples:4});
    const d=new T.DepthTexture(W,H,T.UnsignedIntType);d.minFilter=d.magFilter=T.NearestFilter;
    this.pre=new T.WebGLRenderTarget(W,H,{format:T.RedFormat,type:T.UnsignedByteType,depthTexture:d});
    this.ao=[0,1].map(()=>new T.WebGLRenderTarget(W,H,{format:T.RGFormat,type:T.UnsignedByteType,depthBuffer:false}));
    for(let i=1;i<=6;i++){const a=Math.max(2,W>>i),b=Math.max(2,H>>i);this.bloom.push(half(a,b));if(i<6)this.blurred.push(half(a,b));}
    this.fresh=true;
    this.u.uPixel.value.set(1/w,1/h);this.u.uOcclusion.value=this.ao[0].texture;
  }
  private fresh=false;private errors=0;private warm=5;
  private release(){
    for(const t of [this.main,this.pre,...this.ao??[],...this.bloom,...this.blurred])if(t){t.depthTexture?.dispose();t.dispose();}
    this.bloom=[];this.blurred=[];
  }
  private run(name:string,to:T.WebGLRenderTarget|null,set?:Record<string,any>){
    const m=this.pass[name];
    if(set)for(const k in set)m.uniforms[k].value=set[k];
    this.quad.material=m;this.r.setRenderTarget(to);this.r.render(this.stage,this.flat);
  }

  // ---- sun, sky, weather
  private light(){
    const g=this.g,c=g.scene.userData.mobileWeather.climate.value as T.Vector4,u=this.u,hour=(g as any).profile.hour as number;
    const id=hour.toFixed(2)+'|'+c.y.toFixed(2);
    if(id!==this.climateAt){
      this.climateAt=id;this.hour=hour;
      const sun=sunAt(hour,this.latitude,u.uSunDir.value).normalize(),moon=sun.y<-.02,dark=smooth(.03,-.1,sun.y);
      const lid=smooth(.55,.98,c.y);
      const E=moon?.03:5.6,dust=mix(1.7,3,c.y);
      if(moon)sun.set(-.42,.72,.55).normalize();
      u.uBeam.value.set(E,E*.965,E*.93);
      if(moon)u.uBeam.value.set(E*.62,E*.78,E);
      const t=through(sun.y,dust),low=smooth(-.02,.02,sun.y);
      this.sunOut.copy(u.uBeam.value).multiply(t).multiplyScalar(low*(1-lid)*(1-lid));
      u.uSunOut.value.copy(this.sunOut);
      // grey day: the lid carries what the sun lost
      u.uCloud.value.set(Math.min(1,c.y*1.1),lid,moon?.012:.52*Math.pow(Math.max(.05,sun.y),.8),0);
      const zenith=moon?.004:.2*smooth(-.1,.5,sun.y)+.05,sky=mix(zenith,u.uCloud.value.z,lid);
      const down=new T.Vector3(sky*.62,sky*.82,sky).multiplyScalar(Math.PI).addScaledVector(this.sunOut,Math.max(0,sun.y));
      u.uGround.value.set(.21,.195,.175).multiply(down).multiplyScalar(1/Math.PI*.8);
      u.uBounce.value.set(.33,.295,.25).multiply(down).multiplyScalar(1/Math.PI*.95);
      u.uGlow.value.set(.17,.142,.115).multiplyScalar(dark);u.uBounce.value.addScaledVector(u.uGlow.value,.8);
      u.uLamps.value=.8;
      u.uHaze.value.set(mix(.00085,.006,c.y*c.y),.011,FAR_OFF*1.35,FAR_OFF*2.75);
      this.run('air',this.air,{uDust:dust});
      this.env?.dispose();
      const pm=new T.PMREMGenerator(this.r);
      this.env=pm.fromScene(this.probe,0,.1,100);pm.dispose();
      this.fieldAt.set(Infinity,Infinity);
    }
    g.scene.environment=this.env!.texture;g.scene.environmentIntensity=1.35;g.scene.fog=null;
    const p=g as any;
    p.hemi.intensity=0;
    g.sun.position.copy(u.uSunDir.value);g.sun.intensity=1;g.sun.color.setRGB(this.sunOut.x,this.sunOut.y,this.sunOut.z,T.LinearSRGBColorSpace);
    u.time.value=p.uniforms.time.value;
  }

  // ---- what there is to draw
  private gather(){
    const cam=this.g.camera,items=this.items,night=this.night();items.length=0;this.hidden.length=0;
    const walk=(o:T.Object3D,world:boolean)=>{
      if(!o.visible||o===this.town.group)return;
      if((o as T.LOD).isLOD){(o as T.LOD).autoUpdate=false;(o as T.LOD).update(cam);}
      if((o as T.Mesh).isMesh){
        // soft blobs under people and cars were a stand-in for the sun; at night they still carry the wash of the headlights
        if(o.name==='Ground contact'&&!night||o.parent?.name==='Mototaxi'&&((o as T.Mesh).material as T.Material).transparent){o.visible=false;this.hidden.push(o);return;}
        const it=this.skin.dress(o as T.Mesh);
        if(it){
          it.solid=it.solid&&world;if(it.solid)o.matrixAutoUpdate=false; // the town stands still
          o.layers.mask=1|(it.depth?1<<CAST|(o.userData.noPrepass?0:1<<SEEN):0)|(it.solid?1<<SOLID:0);
          items.push(it);
        } else o.layers.mask=1;
      }
      for(const c of o.children)walk(c,world||c===home);
    };
    const home=this.world();
    walk(this.g.scene,false);
    this.town.join(items);
  }
  // The depth passes go over flat lists: no walk through the whole world for each of them, and the lights stay out.
  private flat3=(n:number)=>Array.from({length:n},()=>Object.assign(new T.Scene(),{matrixWorldAutoUpdate:false}));
  private seen=this.flat3(1)[0];private solid=this.flat3(1)[0];private casts=this.flat3(4);
  private lists(){
    const seen=this.seen.children,solid=this.solid.children,casts=this.casts.map(s=>s.children),sun=this.u.uSunDir.value;
    for(const l of [seen,solid,...casts])l.length=0;
    // how far away a tree of 20 m can still throw its shadow into each map
    const throwing=Math.min(90,20*Math.hypot(sun.x,sun.z)/Math.max(.05,sun.y)),reach=RADII.map(R=>R*2.15+throwing);
    for(const {mesh:m,depth} of this.items){
      if(!depth)continue;
      const up=m.parent as T.Mesh|null;if(up?.isMesh&&up.visible&&up.layers.mask&1<<CAST)continue; // drawn with its parent
      const mask=m.layers.mask,near=(m.userData.near as number|undefined)??-1;
      if(mask&1<<SEEN)seen.push(m);
      if(mask&1<<SOLID)solid.push(m);
      for(let i=0;i<3;i++)if(near<reach[i])casts[i].push(m);
      // a shadow of less than a few points of the far map is not worth a call
      const g=m.geometry;if(!g.boundingSphere)g.computeBoundingSphere();
      if((m as unknown as T.InstancedMesh).isInstancedMesh||!(m as unknown as T.SkinnedMesh).isSkinnedMesh&&g.boundingSphere!.radius>1.1)casts[3].push(m);
    }
  }
  private wear(k:'lit'|'depth'){for(const i of this.items){const m=k==='lit'?i.lit:i.depth;if(m)i.mesh.material=m;}}

  // ---- sun shadows
  private X=new T.Vector3();private Y=new T.Vector3();private C=new T.Vector3();private F=new T.Vector3();
  private static bias=new T.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
  private shadows(){
    const eye=this.g.camera.getWorldPosition(new T.Vector3()),fwd=this.g.camera.getWorldDirection(this.F),L=this.u.uSunDir.value;
    this.X.set(L.z,0,-L.x).normalize();if(!Number.isFinite(this.X.x)||this.X.lengthSq()<.5)this.X.set(1,0,0);
    this.Y.crossVectors(L,this.X).normalize();
    const flatF=new T.Vector3(fwd.x,0,fwd.z);
    for(let i=0;i<4;i++){
      if(!this.film&&!this.first&&(i===2&&this.frame%3||i===3&&this.frame%6!==1))continue;
      const R=RADII[i],texel=2*R/TILE,cam=this.sunCams[i];
      this.C.copy(eye).addScaledVector(i<2?fwd:flatF,R*.72);
      const x=Math.round(this.C.dot(this.X)/texel)*texel,y=Math.round(this.C.dot(this.Y)/texel)*texel,z=this.C.dot(L);
      const back=Math.max(R*1.3,90),front=Math.max(R*1.3,40);
      cam.position.set(0,0,0).addScaledVector(this.X,x).addScaledVector(this.Y,y).addScaledVector(L,z+back);
      cam.matrixAutoUpdate=false;
      cam.matrix.makeBasis(this.X,this.Y,L).setPosition(cam.position);
      cam.matrixWorldNeedsUpdate=true;cam.updateMatrixWorld(true);
      cam.left=-R;cam.right=R;cam.top=R;cam.bottom=-R;cam.near=0;cam.far=back+front;cam.updateProjectionMatrix();
      cam.layers.set(CAST);
      this.u.uCascade.value[i].multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse).premultiply(Ultra.bias);
      this.u.uTexel.value.setComponent(i,texel);
      const a=(i&1)*TILE,b=(i>>1)*TILE;
      this.atlas.viewport.set(a,b,TILE,TILE);this.atlas.scissor.set(a,b,TILE,TILE);
      this.r.setRenderTarget(this.atlas);this.r.render(this.casts[i],cam);
    }
  }
  private field(){
    const e=this.g.camera.position,home=this.world(),n=home?.children.length??0;
    const x=Math.round(e.x/24)*24,z=Math.round(e.z/24)*24;
    if(x===this.fieldAt.x&&z===this.fieldAt.y&&n===this.fieldOf)return;
    this.fieldAt.set(x,z);this.fieldOf=n;
    const cam=this.above;cam.position.set(x,300,z);cam.up.set(0,0,1);cam.lookAt(x,0,z);cam.updateMatrixWorld(true);cam.updateProjectionMatrix();cam.layers.set(SOLID);
    this.u.uField.value.set(x-FIELD/2,z-FIELD/2,1/FIELD,0);
    const list=this.solid;list.overrideMaterial=this.height;
    this.r.setRenderTarget(this.tops);this.r.render(list,cam);
    list.overrideMaterial=null;
    this.run('open',this.open);
  }

  /** One film picture out of `n` exposures, added in linear light. `move(k)` sets the world and the lens of each. */
  expose(n:number,move:(k:number)=>void){
    if(!this.main)this.resize();
    const sum=this.sum??=new T.WebGLRenderTarget(this.w,this.h,{type:T.FloatType,depthBuffer:false});
    if(sum.width!==this.w||sum.height!==this.h)sum.setSize(this.w,this.h);
    for(let k=0;k<n;k++){
      move(k);this.draw(false);
      const m=this.pass.add;m.uniforms.uIn.value=this.main!.texture;m.uniforms.uShare.value=1/n;
      m.blending=k?T.CustomBlending:T.NoBlending;m.blendSrc=m.blendDst=T.OneFactor;
      const auto=this.r.autoClear;this.r.autoClear=false;this.run('add',sum);this.r.autoClear=auto;
    }
    this.finish(sum.texture);
  }
  private sum?:T.WebGLRenderTarget;
  draw(develop=true){
    const g=this.g,r=this.r;
    if(!g.root.visible){ // a room: the light of the plain client
      Skin.restore(g.scene);g.scene.environment=null;this.plain.draw.call(g);return;
    }
    if(!this.main)this.resize();
    const was={auto:r.info.autoReset,world:g.scene.matrixWorldAutoUpdate};
    r.info.autoReset=false;r.info.reset();
    const clear=r.getClearColor(new T.Color()).clone(),alpha=r.getClearAlpha();
    this.light();
    g.camera.updateMatrixWorld();g.camera.matrixWorldInverse.copy(g.camera.matrixWorld).invert();
    this.seat();this.kit?.tick(this.u.time.value,g.camera.position);
    g.scene.updateMatrixWorld();this.gather();
    g.scene.matrixWorldAutoUpdate=false;
    r.setClearColor(0,0);
    this.wear('depth');this.lists();
    this.field();
    if(this.sunOut.x>1e-4)this.shadows();
    const cam=g.camera,mask=cam.layers.mask;
    cam.layers.set(SEEN);r.setRenderTarget(this.pre!);r.render(this.seen,cam);cam.layers.mask=mask;
    this.wear('lit');
    const P=cam.projectionMatrix,inv=P.clone().invert(),sun=this.u.uSunDir.value.clone().transformDirection(cam.matrixWorldInverse),[a,b]=this.ao!;
    const lens=new T.Vector2(cam.near,cam.far),depth=this.pre!.depthTexture;
    this.run('ao',a,{uDepth:depth,uUnproject:inv,uProject:P,uSunView:sun,uSize:new T.Vector2(this.W,this.H)});
    this.run('blur',b,{uIn:a.texture,uDepth:depth,uLens:lens,uStep:new T.Vector2(1/this.W,0)});
    this.run('blur',a,{uIn:b.texture,uStep:new T.Vector2(0,1/this.H)});
    r.setRenderTarget(this.main!);r.render(g.scene,cam);
    if(develop)this.finish();
    if(this.fresh&&!this.film){ // new targets: did the card have room for them?
      this.fresh=false;const gl=r.getContext();let e=0;for(let i=0;i<8&&(e=gl.getError());i++)if(e===gl.OUT_OF_MEMORY)this.errors++;
      if(this.errors){this.errors=0;if(this.step>0){this.step--;this.ceiling=this.step;this.W=0;}else queueMicrotask(this.weak);}
    }
    r.setClearColor(clear,alpha);r.info.autoReset=was.auto;g.scene.matrixWorldAutoUpdate=was.world;
    for(const o of this.hidden)o.visible=true;
    this.frame++;this.first=false;
  }
  /** bloom, exposure and development of the linear picture `main` into `to` (null = the canvas) */
  finish(source=this.main!.texture,to:T.WebGLRenderTarget|null=null){
    let from:T.Texture=source,fw=this.w,fh=this.h;
    this.bloom.forEach((t,i)=>{this.run('down',t,{uIn:from,uStep:new T.Vector2(1/fw,1/fh),uFirst:i?0:1});from=t.texture;fw=t.width;fh=t.height;});
    for(let i=4;i>=0;i--){const t=this.blurred[i];this.run('up',t,{uIn:from,uSame:this.bloom[i].texture,uStep:new T.Vector2(1/fw,1/fh),uMix:.62});from=t.texture;fw=t.width;fh=t.height;}
    const [now,old]=this.meters,c=this.g.scene.userData.mobileWeather.climate.value as T.Vector4,night=smooth(.1,-.12,sunAt(this.hour,this.latitude).y),grey=smooth(.5,.95,c.y)*(1-night),clear=1-night-grey;
    this.run('meter',now,{uIn:this.bloom[4].texture,uWas:old.texture,uRate:this.first?1:.035,uKey:mix(.25,.135,night),uRange:new T.Vector2(.25,mix(2.6,14,night))});
    this.meters.reverse();
    const curve=[[1.04,1.42,1.25],[.17,.17,.137],[.31,.27,.355],[1.08,1.47,1.72]].map(k=>k[0]*clear+k[1]*grey+k[2]*night);
    this.run('develop',to,{uIn:source,uBloom:this.blurred[0].texture,uMeter:now.texture,uStep:new T.Vector2(1/this.W,1/this.H),uCurve:new T.Vector4(...curve as [number,number,number,number]),uSeed:this.frame*7.13%97});
  }
  /** the eye starts afresh: after a jump to another place */
  reset(){this.first=true;}
  dispose(){
    this.leave();this.town.dispose();
    const p=this.g as any;
    for(const m of [p.sky,p.ocean]){m.material.dispose();}
    p.sky.material=this.plain.sky;p.ocean.material=this.plain.sea;
    delete p.draw;delete p.beginFrame;
    Skin.restore(this.g.scene);
    this.g.scene.environment=null;this.g.scene.fog=p.fog;
    this.sum?.dispose();this.release();this.skin.dispose();this.env?.dispose();
    for(const t of [this.atlas,this.tops,this.open,this.air,...this.meters])t.dispose();
    this.atlas.depthTexture?.dispose();this.height.dispose();
    for(const m of Object.values(this.pass))m.dispose();
    this.quad.geometry.dispose();
    (this.probe.children[0] as T.Mesh).geometry.dispose();((this.probe.children[0] as T.Mesh).material as T.Material).dispose();
    this.g.requestResize(true);
  }
}
