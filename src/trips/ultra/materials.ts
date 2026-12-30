import { PhysicalMaterial } from './extra';
import * as T from 'three';
import { lightLib } from './shaders';
import { surfaceLib, surfaceCells } from './kit';

type Shader=Parameters<T.Material['onBeforeCompile']>[0];
type Uniforms=Record<string,T.IUniform>;
/** Meshes are put on layers by what they take part in. */
export const CAST=1,SEEN=2,SOLID=3;
export interface Item {mesh:T.Mesh;lit:T.Material;depth?:T.Material;solid:boolean}

// Window openings in the cells 32…55 of the façade atlas (x0, y0, x1, y1), measured on its glass mask. Empty = curtain wall, no reveal.
const openings=[[.154,.215,.858,.691],[.065,.195,.947,.748],[.171,.142,.841,.793],[],[],[],[],[.045,.126,.967,.984],
  [.256,.163,.76,.793],[.211,.171,.809,.801],[.183,.175,.833,.809],[.138,.175,.882,.736],[.126,.159,.898,.882],[.126,.215,.878,.752],[],[]]
  .map(a=>new T.Vector4(...(a.length?a:[0,0,0,0]) as [number,number,number,number]));

const BEGIN=T.ShaderChunk.lights_fragment_begin.replaceAll('getDirectionalLightInfo( directionalLight, directLight );',
  'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= uShine;');
const before=/* glsl */`
  vec3 uP=uWorld(vViewPosition),uN=normalize(nonPerturbedNormal*mat3(viewMatrix));
  vec4 uOcc=texture2D(uOcclusion,gl_FragCoord.xy*uPixel);
  float uAo=min(uOcc.r,uLocalShade),uSkyShare=uOpenSky(uP,uN);
  float uShine=dot(uN,uSunDir)>-.12||uLeaf>0.?uSunlight(uP,uN)*mix(uOcc.g,1.,uLeaf)*uLocalSun:0.;
`;
const MAPS=T.ShaderChunk.lights_fragment_maps
  .replace('irradiance += getIBLIrradiance( geometryNormal );',/* glsl */`{
      vec3 worldNormal=geometryNormal*mat3(viewMatrix);
      irradiance+=getIBLIrradiance(geometryNormal)*1.2*mix(.12,1.,uSkyShare)+PI*uBounce*(1.-uSkyShare)*mix(.7,1.,uSkyShare)*(.85-.3*worldNormal.y);
      irradiance+=PI*uGlow*mix(1.,.22,smoothstep(2.5,15.,uP.y-1.85))*(.8-.2*worldNormal.y);
    }`)
  .replace('radiance += iblRadiance;',/* glsl */`{
      vec3 toward=normalize(-vViewPosition)*mat3(viewMatrix);
      vec3 r=reflect(toward,normalize(geometryNormal*mat3(viewMatrix)));
      float smooth_=1.-smoothstep(.16,.42,material.roughness);
      vec3 rough_=mix(uBounce*.8,iblRadiance,uSkyShare)+uGlow*.5;
      if(smooth_>0.){vec4 m=uMirror(uP,r);rough_=mix(rough_,mix(iblRadiance,m.rgb,m.a),smooth_);}
      radiance+=rough_;
    }`)
  .replace('clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );',/* glsl */`{
      vec3 toward=normalize(-vViewPosition)*mat3(viewMatrix);
      vec4 m=uMirror(uP,reflect(toward,normalize(geometryClearcoatNormal*mat3(viewMatrix))));
      clearcoatRadiance+=mix(getIBLRadiance(geometryViewDir,geometryClearcoatNormal,material.clearcoatRoughness),m.rgb,m.a);
    }`);
const OCCLUDE=/* glsl */`{
    vec3 a=2.0404*material.diffuseContribution-.3324,b=-4.7951*material.diffuseContribution+.6417,c=2.7552*material.diffuseContribution+.6903;
    reflectedLight.indirectDiffuse*=max(vec3(uAo),((uAo*a+b)*uAo+c)*uAo);
    float nv=saturate(dot(geometryNormal,geometryViewDir));
    float so=saturate(pow(nv+uAo,exp2(-16.*material.roughness-1.))-1.+uAo);
    reflectedLight.indirectSpecular*=so;
    #ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect*=mix(1.,so,.6);
    #endif
    if(uLeaf>0.){
      float back=.5+.5*max(0.,dot(normalize(-vViewPosition),(viewMatrix*vec4(uSunDir,0.)).xyz));
      reflectedLight.directDiffuse+=uLeaf*diffuseColor.rgb*vec3(1.15,1.2,.5)*uSunOut*uShine*.17*back;
    }
  }`;
const locals='float uLocalSun=1.,uLocalShade=1.,uLeaf=0.,uRough=.9,uMetal=0.,uCoat=0.;\nvec3 uBump=vec3(0.),uWaste=vec3(0.);\n';

/** The four chunks through which every surface receives sun, sky, occlusion and air. */
export function receive(shader:Shader,uniforms:Uniforms,leaf=false){
  Object.assign(shader.uniforms,uniforms);
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <common>','#include <common>\n'+lightLib+locals)
    .replace('#include <lights_fragment_begin>',leaf?'uLeaf=1.;\n'+before+BEGIN+'\nuLeaf=0.;\n':before+BEGIN)
    .replace('#include <lights_fragment_maps>',MAPS)
    .replace('#include <aomap_fragment>',OCCLUDE)
    .replace('#include <fog_fragment>','gl_FragColor.rgb=uDistance(gl_FragColor.rgb,vViewPosition);');
}

const grainLib=/* glsl */`
float uGrit(vec2 p){return texture2D(uGrain,p).r;}
/** stain of rain, soot and sun on plaster and paint: large, then streaks, then the splash zone over the pavement */
vec3 uWeather(vec3 c,vec3 p,vec3 n){
  vec2 q=abs(n.x)>abs(n.z)?p.zy:p.xy;if(abs(n.y)>.7)q=p.xz;
  float big=uGrit(q*.0021)*.5+uGrit(q*.0083+.3)*.3+uGrit(q*.031)*.2;
  float run=uGrit(vec2(q.x*.045,q.y*.0016))*.6+uGrit(vec2(q.x*.17,q.y*.004))*.4;
  float foot=exp(-max(0.,p.y-1.85)*2.6)*(1.-abs(n.y));
  c*=1.-.15*smoothstep(.42,.72,big)-.11*smoothstep(.52,.85,run)*(1.-abs(n.y));
  c=mix(c,c*vec3(.60,.55,.50),foot*(.35+.65*uGrit(q*.06)));
  return c;
}`;
const wall=/* glsl */`
  vec3 wp=uWorld(vViewPosition),wn=normalize(vNormal*mat3(viewMatrix));
  vec2 fin=floor(vFinish+.5);float away=length(vViewPosition);
  vec3 dpx=dFdx(wp),dpy=dFdy(wp);vec2 dux=dFdx(vMapUv),duy=dFdy(vMapUv);
  float det=dux.x*duy.y-dux.y*duy.x;
  bool flatUv=abs(det)<1e-13;
  vec3 Tu=flatUv?vec3(1.,0.,0.):(dpx*duy.y-dpy*dux.y)/det,Tv=flatUv?vec3(0.,1.,0.):(dpy*dux.x-dpx*duy.x)/det;
  vec2 cellAt=vMapUv,jamb=vec2(0.);float hole=0.;
  float level=fin.y-4.;
  #ifndef STREET
  if(level>-.5&&level<1.5){
    vec4 box=openings[int(fin.x+level*8.+.5)];
    vec2 f=fract(vMapUv);
    if(box.z>0.&&f.x>box.x&&f.x<box.z&&f.y>box.y&&f.y<box.w){
      float D=.17*(1.-smoothstep(70.,120.,away));
      vec3 V=normalize(cameraPosition-wp);float vn=max(dot(V,wn),.1);
      vec3 t=(wn-V/vn)*D;
      vec2 o=vec2(dot(t,Tu)/dot(Tu,Tu),dot(t,Tv)/dot(Tv,Tv));
      vec2 g=f+o;
      vec2 room=vec2(o.x>0.?(box.z-f.x)/max(o.x,1e-5):(box.x-f.x)/min(o.x,-1e-5),o.y>0.?(box.w-f.y)/max(o.y,1e-5):(box.y-f.y)/min(o.y,-1e-5));
      float k=min(1.,min(room.x,room.y));
      hole=1.;
      if(k<1.)jamb=room.x<room.y?vec2(-sign(o.x),0.):vec2(0.,-sign(o.y));
      cellAt=floor(vMapUv)+clamp(f+o*min(k,.995),box.xy+.002,box.zw-.002);
      // sun that still gets past the edge of the opening
      float ln=dot(uSunDir,wn);
      if(ln>.02){
        vec3 s=(uSunDir/ln-wn)*D*k;vec2 h=f+o*k+vec2(dot(s,Tu)/dot(Tu,Tu),dot(s,Tv)/dot(Tv,Tv));
        vec2 w=vec2(.012);
        vec2 in_=smoothstep(box.xy-w,box.xy+w,h)*(1.-smoothstep(box.zw-w,box.zw+w,h));
        uLocalSun=in_.x*in_.y;
      }
      vec2 rim=min((cellAt-floor(vMapUv))-box.xy,box.zw-(cellAt-floor(vMapUv)))*vec2(length(Tu),length(Tv));
      uLocalShade=mix(1.,.45+.55*smoothstep(0.,.3,min(rim.x,rim.y)),smoothstep(0.,.02,D));
    }
  }
  #endif
  vec2 scale=vec2(246./2048.);
  vec2 at=(fin+vec2(5./256.))/8.+fract(cellAt)*scale;
  vec2 gx=clamp(dux*scale,-.011,.011),gy=clamp(duy*scale,-.011,.011);
  vec4 paint=textureGrad(map,at,gx,gy);
  if(dot(jamb,jamb)>0.)paint=vec4(vec3(.72),1.);
  vec3 tone=paint.rgb*paint.rgb;
  float tint=smoothstep(.62,.98,paint.a),glass=(1.-smoothstep(.28,.58,paint.a))*(1.-min(1.,dot(jamb,jamb)));
  diffuseColor.rgb*=tone*mix(vec3(1.),vColor.rgb*1.941,tint);
  ${surfaceCells}
  if(fin.y<3.5||fin.y>6.5||paint.a>.7){
    float e=1.6/2048.;
    float h0=dot(paint.rgb,vec3(.333)),hu=dot(textureGrad(map,at+vec2(e,0.),gx,gy).rgb,vec3(.333)),hv=dot(textureGrad(map,at+vec2(0.,e),gx,gy).rgb,vec3(.333));
    float lu=length(Tu),lv=length(Tv),step_=e/scale.x;
    uBump=(Tu/lu*(hu-h0)/(step_*lu)+Tv/lv*(hv-h0)/(step_*lv))*(fin.y<.5?.011:.022)*(1.-min(1.,dot(jamb,jamb)))*(1.-smoothstep(30.,90.,away))*(1.-kitW);
  }
  uBump+=kitS.bump*kitW;
  if(dot(jamb,jamb)>0.)uBump=wn-(jamb.x!=0.?normalize(Tu)*jamb.x:normalize(Tv)*jamb.y);
  float evening=max(0.,climate.x);
`;
const wallEnd=/* glsl */`
  float roomId=fract(dot(floor(vMapUv),vec2(.376,.713))+vFinish.x*.294);
  diffuseColor.rgb=mix(uWeather(diffuseColor.rgb,wp,wn),diffuseColor.rgb*(.35+.5*roomId),glass);
  uRough=mix(.93,.055,glass);
  uRough=mix(uRough,kitS.rough,kitW);uLocalShade*=mix(1.,kitS.shade,kitW);
  if(glass>.5)uBump+=(vec3(roomId,fract(roomId*7.3),fract(roomId*3.1))-.5)*.02;
  uMetal=.05*glass;
  float shop=step(5.99,fin.y);
  vec3 tungsten=mix(vec3(1.,.52,.24),vec3(1.,.79,.52),roomId);
  totalEmissiveRadiance+=evening*glass*tungsten*uLamps*mix(smoothstep(.63,.68,roomId)*(.19+tone.r*1.68),.058+tone.r*1.86,shop);
`;
const streetEnd=/* glsl */`
  float cell=fin.x+fin.y*8.;
  vec2 q=wp.xz;
  float wide=uGrit(q*.0037)*.45+uGrit(q*.0131+.2)*.35+uGrit(q*.047)*.2,fine=uGrit(q*.31)*.5+uGrit(q*.83)*.5;
  float road=step(cell,.5);
  diffuseColor.rgb*=1.06-.20*smoothstep(.34,.70,wide);
  // oil, patches and polished aggregate; dust gathers in light spots
  diffuseColor.rgb*=1.+(fine-.5)*mix(.14,.26,road)*(1.-smoothstep(8.,40.,away))*(1.-kitW);
  float spot=smoothstep(.70,.80,uGrit(q*.021+.6));
  diffuseColor.rgb*=1.-.13*spot*road;
  uBump+=vec3(uGrit(q*.83+.01)-uGrit(q*.83),0.,uGrit(q*.83+vec2(0.,.01))-uGrit(q*.83))*.35*(1.-smoothstep(4.,22.,away))*(1.-kitW);
  uRough=mix(mix(.92,.74,road*(1.-smoothstep(.3,.6,wide))),kitS.rough,kitW);uLocalShade*=mix(1.,kitS.shade,kitW);
  if(climate.z>.001&&cell<8.5){
    float film_=climate.z*mix(.5,1.,smoothstep(.35,.6,wide));
    diffuseColor.rgb*=1.-.45*film_;uRough=mix(uRough,.13,film_*.85);uBump*=1.-.8*film_;
  }
  vec2 edge=abs(vDetail-.5);
  float stamp=texture2D(contactShade,vDetail).g*(1.-smoothstep(.33,.50,max(edge.x,edge.y)));
  totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.62,.30)*stamp*evening*uLamps;
`;
const bump='#include <normal_fragment_maps>\n normal=normalize(normal-(viewMatrix*vec4(uBump,0.)).xyz);';
const surfaceFragment=(f:string)=>f
  .replace('#include <roughnessmap_fragment>','float roughnessFactor=uRough;')
  .replace('#include <metalnessmap_fragment>','float metalnessFactor=uMetal;')
  .replace('#include <normal_fragment_maps>',bump);

function copy(from:T.Material,to:T.Material){
  to.side=from.side;to.transparent=from.transparent;to.opacity=from.opacity;to.depthWrite=from.depthWrite;to.depthTest=from.depthTest;
  to.blending=from.blending;to.polygonOffset=from.polygonOffset;to.polygonOffsetFactor=from.polygonOffsetFactor;to.polygonOffsetUnits=from.polygonOffsetUnits;
  to.alphaTest=from.alphaTest;to.visible=from.visible;to.onBeforeRender=from.onBeforeRender;
  const a=from as T.MeshLambertMaterial,b=to as T.MeshStandardMaterial;
  if(a.color&&b.color)b.color=a.color;
  if(a.map)b.map=a.map;
  if(a.emissive&&b.emissive){b.emissive=a.emissive;b.emissiveIntensity=a.emissiveIntensity;}
  b.vertexColors=a.vertexColors;
}
const depthFragment=/* glsl */`void main(){gl_FragColor=vec4(1.);}`;

export class Skin {
  private lit=new Map<T.Material,T.Material>();
  private depths=new Map<T.Material,T.Material>();
  private own=new WeakSet<T.Material>();
  private plains=new Map<string,T.Material>();
  /** one plain depth material for each kind of mesh, or three.js looks its program up again at every change of kind */
  private plain(o:T.Mesh){
    const g=o.geometry,i=o as unknown as T.InstancedMesh,key=[i.isInstancedMesh,!!i.instanceColor,(o as unknown as T.SkinnedMesh).isSkinnedMesh,!!g.attributes.tangent,g.attributes.color?.itemSize===4,Object.keys(g.morphAttributes).length].join();
    let m=this.plains.get(key);if(!m)this.plains.set(key,m=new T.MeshBasicMaterial({side:T.DoubleSide}));
    return m;
  }
  /** the texture arrays of the kit; set before the first picture */
  surfaces:Uniforms={};
  constructor(private uniforms:Uniforms){}
  /** hook for the materials of the Ultra kit, which are physical already */
  patch=(m:T.Material)=>{
    if(this.own.has(m))return;
    this.own.add(m);
    const first=m.onBeforeCompile,key=m.customProgramCacheKey.bind(m),name=key();
    m.onBeforeCompile=(s,r)=>{first.call(m,s,r);receive(s,this.uniforms,!!m.userData.leaf);};
    m.customProgramCacheKey=()=>'ultra-kit-'+(m.userData.leaf?'leaf-':'')+name;
  };
  private make(m:T.Material):T.Material|undefined{
    const old=m as T.MeshLambertMaterial&T.MeshPhongMaterial&T.MeshStandardMaterial;
    const kind=old.customProgramCacheKey===T.Material.prototype.customProgramCacheKey?'':old.customProgramCacheKey();
    const U=this.uniforms,first=old.onBeforeCompile;
    const basic=!!(m as any).isMeshBasicMaterial;
    if(basic&&(!old.map||m.transparent))return;
    if(!basic&&!(m as any).isMeshLambertMaterial&&!(m as any).isMeshPhongMaterial&&!(m as any).isMeshStandardMaterial)return;
    const car=kind==='mobile-car',shiny=car||(m as any).isMeshStandardMaterial;
    const n=shiny?new PhysicalMaterial({clearcoat:.8,clearcoatRoughness:.05,roughness:.42}):new T.MeshStandardMaterial({roughness:.86});
    copy(m,n);
    let name='flat',edit=(s:Shader)=>{};
    if(kind==='building'||kind==='street'){
      name=kind;const street=kind==='street';
      edit=s=>{
        const frag=s.fragmentShader;first.call(m,s,undefined as never);
        s.uniforms.openings={value:openings};Object.assign(s.uniforms,this.surfaces);
        s.fragmentShader=(street?'#define STREET\nvarying vec2 vStreet,vDetail;uniform sampler2D contactShade;\n':'')+'varying vec2 vFinish;uniform vec4 climate,openings[16];\n'
          +surfaceFragment(frag).replace('#include <map_fragment>',wall+(street?streetEnd:wallEnd)).replace('#include <color_fragment>','')
            .replace('void main()',grainLib+surfaceLib+'\nvoid main()');
      };
    } else if(kind==='street-objects'||kind==='opaque-landmark'){
      name=kind;n.alphaToCoverage=kind==='street-objects';
      edit=s=>{
        first.call(m,s,undefined as never);
        s.fragmentShader=surfaceFragment(s.fragmentShader).replace('#include <roughnessmap_fragment>','')
          .replace('float roughnessFactor=uRough;','if(kind==103.||kind==32.||kind==0.&&diffuseColor.g>diffuseColor.r*1.1)uLeaf=1.;\n if(kind>0.&&kind<65.)uRough=.72;else uRough=.62;\n float roughnessFactor=uRough;');
      };
    } else if(kind.startsWith('mobile-actor')){
      name='actor';
      edit=s=>{
        first.call(m,s,undefined as never);
        s.fragmentShader=surfaceFragment(s.fragmentShader).replaceAll('outgoingLight +=','uWaste +=')
          .replace('float roughnessFactor=uRough;','float roughnessFactor=abs(vPart-2.)<.5||abs(vPart-3.)<.5?.5:.84;');
      };
    } else if(car){
      name='car';
      edit=s=>{
        first.call(m,s,undefined as never);
        s.fragmentShader=surfaceFragment(s.fragmentShader).replaceAll('outgoingLight +=','uWaste +=')
          .replace('float roughnessFactor=uRough;',/* glsl */`
            bool isPaint=vGlint>.05&&vGlint<.11,isGlass=vGlint>.2&&vGlint<.25,isMetal=vGlint>.3,isLamp=vGlint>.14&&vGlint<.18;
            uCoat=isPaint||isLamp?1.:0.;uRough=isPaint?.38:isGlass?.03:isMetal?.24:isLamp?.1:.74;uMetal=isMetal?1.:isGlass?.12:0.;
            if(isGlass)diffuseColor.rgb*=.5;if(isMetal)diffuseColor.rgb=min(diffuseColor.rgb*1.9,vec3(.8));
            float roughnessFactor=uRough;`)
          .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\n material.clearcoat=uCoat;');
      };
    } else if(basic){
      name='sign';
      edit=s=>{s.fragmentShader=surfaceFragment(s.fragmentShader).replace('float roughnessFactor=uRough;','totalEmissiveRadiance+=diffuseColor.rgb*uLamps*.35;float roughnessFactor=.42;');};
    } else if(shiny){
      name='paint';n.metalness=0;
    } else {
      const gloss=(m as any).isMeshPhongMaterial?old.shininess:0;
      name=gloss?'gloss'+gloss:'matte';
      edit=s=>{
        Object.assign(s.uniforms,this.surfaces);
        s.fragmentShader=surfaceFragment(s.fragmentShader).replace('void main()',grainLib+(gloss?'':surfaceLib+'\n')+'void main()')
          .replace('float roughnessFactor=uRough;',/* glsl */`
            vec3 wp=uWorld(vViewPosition),wn=normalize(vNormal*mat3(viewMatrix));
            ${gloss?`diffuseColor.rgb*=.9;float roughnessFactor=${(gloss>60?.09:Math.sqrt(2/(gloss+2))).toFixed(3)};`:`
            KitSurface k=kitSurface(8.,diffuseColor.rgb,wp,wn,length(vViewPosition));
            diffuseColor.rgb=uWeather(k.colour,wp,wn);uBump=k.bump;uLocalShade*=k.shade;
            float roughnessFactor=k.rough;`}`);
      };
    }
    n.onBeforeCompile=s=>{edit(s);receive(s,U);};
    const key='ultra-'+name+'-'+kind;
    n.customProgramCacheKey=()=>key;
    this.own.add(n);n.addEventListener('dispose',()=>{if(this.lit.get(m)===n)this.lit.delete(m);});
    // Whoever owns the plain material also ends the life of this one.
    m.addEventListener('dispose',()=>{this.lit.delete(m);n.dispose();const d=this.depths.get(m);if(d){this.depths.delete(m);d.dispose();}});
    return n;
  }
  private under(mesh:T.Mesh):T.Material{
    const d=mesh.customDepthMaterial as T.MeshDepthMaterial|undefined;
    return d&&(d.alphaTest||d.map||(d.onBeforeCompile!==T.Material.prototype.onBeforeCompile))?d:this.plain(mesh);
  }
  private shape(m:T.Material,mesh:T.Mesh):T.Material{
    const kind=m.customProgramCacheKey===T.Material.prototype.customProgramCacheKey?'':m.customProgramCacheKey();
    const actor=kind.startsWith('mobile-actor'),car=kind==='mobile-car';
    if(kind!=='street-objects'&&!actor&&!car)return this.plain(mesh);
    let d=this.depths.get(m);
    if(d)return d;
    const cut=actor?'varying float vTag;varying vec2 vTap;uniform sampler2D leaf;void main(){float a=texture2D(leaf,vTap).a;if(abs(vTag-1.)<.5&&a<.34||vTag>6.5&&a<.5)discard;gl_FragColor=vec4(1.);}'
      :car?depthFragment
      :'varying float vTag;varying vec2 vTap;uniform sampler2D leaf;void main(){if((vTag<.5||vTag>64.5)&&texture2D(leaf,vTap).a<.4)discard;gl_FragColor=vec4(1.);}';
    const tag=actor?'tag.x':'skin';
    d=new T.ShaderMaterial({side:T.DoubleSide,vertexShader:car?T.ShaderLib.lambert.vertexShader:'varying float vTag;varying vec2 vTap;\n'+(actor?'':'attribute float skin;\n')
      +T.ShaderLib.lambert.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>\n vTap=uv;vTag=${tag};`),fragmentShader:cut,
      uniforms:{leaf:{value:(m as T.MeshLambertMaterial).map}}});
    if(actor||car){
      const frag=cut;
      d.onBeforeCompile=s=>{m.onBeforeCompile(s,undefined as never);s.fragmentShader=frag;};
    }
    d.customProgramCacheKey=()=>'ultra-depth-'+kind;
    this.depths.set(m,d);
    return d;
  }
  /** the lit and the depth material of a mesh; undefined = leave it alone */
  dress(mesh:T.Mesh):Item|undefined{
    const m=mesh.material as T.Material;
    if(Array.isArray(m)||(m as any).isShaderMaterial)return;
    let plain=mesh.userData.plain as T.Material|undefined;
    if(!plain||plain!==m&&this.lit.get(plain)!==m){
      if(this.own.has(m)){ // kit
        return {mesh,lit:m,depth:mesh.castShadow?this.under(mesh):undefined,solid:false};
      }
      plain=m;mesh.userData.plain=m;
    }
    let lit=this.lit.get(plain);
    if(!lit){
      lit=this.make(plain);
      if(!lit)return;
      this.lit.set(plain,lit);
    }
    mesh.material=lit;
    const kind=lit.customProgramCacheKey();
    const solid=/^ultra-(building|matte|gloss|opaque)/.test(kind)&&!mesh.userData.moves;
    return {mesh,lit,depth:plain.transparent?undefined:this.shape(plain,mesh),solid};
  }
  static restore(root:T.Object3D){
    root.traverse(o=>{const p=o.userData.plain;if(p){(o as T.Mesh).material=p;delete o.userData.plain;}if((o as T.LOD).isLOD)(o as T.LOD).autoUpdate=true;o.layers.mask=1;});
  }
  dispose(){
    for(const m of [...this.lit.values(),...this.depths.values()])m.dispose();
    this.lit.clear();this.depths.clear();for(const m of this.plains.values())m.dispose();
  }
}
