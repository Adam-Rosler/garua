"""Hemi-octahedral impostors.  python impostor.py [id ...] [--log]
Reads the SHIPPED pack (LOD0), renders 7x7 orthographic views of every variant over the upper hemisphere and writes public/tex/veg/<id>_imp.gtex (maps albedo / normal / orm, layout in meta.imp).
A picture has no shadow map on itself, so the shadows inside the crown are baked in such a way that it still answers to the sun: the crown is lit with real shadow maps from 16 directions, and for every
texel the albedo, normal, translucency and occlusion are searched that reproduce this light under the shading formula of the game.  match.py then measures the result against LOD0.
Shader: impostor.wgsl; layout: docs/formats/veg.md.  The LOD3 inside the packs does not need any of this, see far.py."""
import os, sys, math, numpy as np, wgpu
from gpu import *; import gpu, facts, dither
SH='''
struct U{vp:mat4x4f,R:vec4f,V:vec4f,D:vec4f,k:vec4f}; struct M{base:vec4f,p:vec4f}; // R.w = raw normals, V.w = flip the normals of back faces like the game does
@group(0) @binding(0) var<uniform> u:U; @group(0) @binding(1) var smp:sampler;
@group(1) @binding(0) var<uniform> m:M; @group(1) @binding(1) var tA:texture_2d<f32>; @group(1) @binding(2) var tN:texture_2d<f32>; @group(1) @binding(3) var tO:texture_2d<f32>;
struct VI{@location(0) p:vec3f,@location(1) n:vec4f,@location(2) uv:vec2f,@location(3) c:vec4f}; struct VO{@builtin(position) pos:vec4f,@location(0) p:vec3f,@location(1) n:vec3f,@location(2) uv:vec2f,@location(3) c:vec4f};
@vertex fn vs(v:VI)->VO{ var o:VO; o.pos=u.vp*vec4f(v.p,1); o.p=v.p; o.n=v.n.xyz; o.uv=v.uv; o.c=v.c; return o; }
struct FO{@location(0) a:vec4f,@location(1) n:vec4f,@location(2) m:vec4f};
@fragment fn fs(i:VO,@builtin(front_facing) ff:bool)->FO{ let t=textureSampleBias(tA,smp,i.uv,-1.)*m.base; if(m.p.w>.5&&t.a<.5){discard;}
  var n=normalize(i.n); if(u.V.w>.5&&!ff){n=-n;} let fol=m.p.w>.5&&m.p.w<1.5; let xy=(textureSample(tN,smp,i.uv).xy*2.-1.)*m.p.z; let o=textureSample(tO,smp,i.uv); n=cotan(n,i.p,i.uv,vec3f(xy,sqrt(max(1.-dot(xy,xy),.05))));
  var f:FO; let hue=select(vec3f(1.),mix(vec3f(.86,.94,.80),vec3f(1.10,1.04,.92),i.c.g),fol); f.a=vec4f(t.rgb*hue/vec3f(.98,.99,.86),1); f.n=vec4f(dot(n,u.R.xyz),dot(n,u.V.xyz),select(max(dot(n,u.D.xyz),.06),dot(n,u.D.xyz),u.R.w>.5),1); f.m=vec4f(o.r*i.c.a,clamp(o.g*m.p.x,0.,1.),select(0.,1.,fol),.5+.5*dot(i.p-u.k.xyz,u.D.xyz)/u.k.w); return f; }
@fragment fn fd(i:VO){ if(m.p.w>.5){ if(textureSample(tA,smp,i.uv).a*m.base.a<.5){discard;} } }
'''
FIT='''
struct C{R:vec4f,V:vec4f,D:vec4f,c:vec4f,s:vec4f,up:vec4f,hor:vec4f,gnd:vec4f}; struct Sn{m:mat4x4f,d:vec4f}; // c.w radius, s = half width, half height, samples per texel side, suns
@group(0) @binding(0) var<uniform> u:C; @group(0) @binding(1) var tA:texture_2d<f32>; @group(0) @binding(2) var tN:texture_2d<f32>; @group(0) @binding(3) var tM:texture_2d<f32>; @group(0) @binding(4) var tS:texture_depth_2d_array; @group(0) @binding(5) var sc:sampler_comparison;
@group(0) @binding(6) var<storage,read> S:array<Sn>; @group(0) @binding(7) var<storage,read> CA:array<vec4f>; @group(0) @binding(8) var<storage,read_write> O:array<vec4f>;
const PI=3.14159265; const TC=vec3f(1.12,1.25,.42); const LW=vec3f(.2126,.7152,.0722); const CLOUD=.55; const GTAO=.8; const HUE=vec3f(.98,.99,.86); const Z=vec3f(0.,0.,1.);
var<private> Rk:array<vec3f,16>; var<private> Lk:array<vec3f,16>; var<private> K:i32; var<private> nm:vec3f; var<private> ro:f32; var<private> A:vec3f; var<private> inv:vec3f; var<private> a0:vec3f; var<private> mu:f32;
fn spec(n:vec3f,r:f32,L:vec3f,f0:f32)->f32{ let nl=clamp(dot(n,L),0.,1.); let H=normalize(Z+L); let nh=clamp(dot(n,H),0.,1.); let vh=clamp(H.z,0.,1.); let nv=max(n.z,.02); let a=clamp(r*r+.0022,.002,1.); let a2=a*a; let dn=(nh*a2-nh)*nh+1.; let D=a2/(PI*dn*dn+1e-7); let nq=nl+1e-4; let G=.5/max(nq*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nq*nq*(1.-a2)+a2),1e-5); return D*G*(f0+(1.-f0)*pow(1.-vh,5.))*nl; }
fn lobes(n:vec3f,L:vec3f)->vec2f{ let d=dot(n,L); return vec2f(clamp((d+.35)/1.82,0.,1.),clamp((.12-d)/1.12,0.,1.)*(.75+.95*pow(clamp(-L.z,0.,1.),4.)))/PI; } // reflected, let through
/** the game greys the green of leaves; the fit works with the colours after that, the picture stores the ones before */
fn tone(a:vec3f)->vec3f{ return mix(a,mix(vec3f(dot(a,LW)),a,.56),clamp((a.g-max(a.r,a.b))/max(a.g,1e-4)*4.,0.,1.)); }
fn untone(T:vec3f)->vec3f{ let l=vec3f(dot(T,LW)); var lo=.56; var hi=1.; for(var i=0;i<10;i++){ let s=(lo+hi)*.5; let a=max(l+(T-l)/s,vec3f(0.)); if(1.-.44*clamp((a.g-max(a.r,a.b))/max(a.g,1e-4)*4.,0.,1.)<s){hi=s;}else{lo=s;} } return max(l+(T-l)/hi,vec3f(.0004)); }
fn wld(n:vec3f)->vec3f{ return u.R.xyz*n.x+u.V.xyz*n.y+u.D.xyz*n.z; }
fn sky(d:vec3f)->vec3f{ let h=clamp(d.y,-1.,1.); return mix(mix(u.hor.rgb,u.up.rgb,pow(clamp(h,0.,1.),.55)),u.gnd.rgb,smoothstep(0.,-.25,h)); }
fn amb(y:f32)->vec3f{ return mix(mix(u.gnd.rgb,u.hor.rgb,smoothstep(-1.,.1,y)),u.up.rgb,smoothstep(-.1,1.,y)*.75); }
fn skyl(alb:vec3f,n:vec3f,ao:f32,r:f32,fol:bool)->vec3f{ let w=wld(n); var c=vec3f(0.); if(fol){ c=alb*(amb(w.y)*mix(CLOUD,1.,ao)+amb(-w.y)*mix(CLOUD,1.,ao*.8)*vec3f(.62,.70,.30))*(.45+.55*ao); } else { let mb=max(vec3f(ao),((ao*(2.0404*alb-.3324)-4.7951*alb+.6417)*ao+2.7552*alb+.6903)*ao); c=alb*amb(w.y)*mb; } let nv=max(n.z,.02);
  let q=r*vec4f(-1.,-.0275,-.572,.022)+vec4f(1.,.0425,1.04,-.04); let a4=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y; let ab=vec2f(-1.04,1.04)*a4+q.zw; let so=clamp(pow(nv+ao,exp2(-16.*r-1.))-1.+ao,0.,1.); let R=reflect(-Z,n); var env=mix(sky(wld(R)),amb(w.y),r*.7)*so; if(fol){ let Rd=wld(normalize(mix(R,n,r*r*.5))); env=mix(env,sky(Rd),ao*.9*smoothstep(-.1,.5,Rd.y)); } return c+env*(select(.04,.03,fol)*ab.x+ab.y); }
fn shadow(p:vec3f,k:i32)->f32{ let q=S[k].m*vec4f(p,1.); let uv=vec2f(q.x*.5+.5,.5-q.y*.5); if(any(uv<vec2f(0.))||any(uv>vec2f(1.))){return 1.;} let r=.7/f32(textureDimensions(tS).x); var s=0.; for(var x=0;x<2;x++){for(var y=0;y<2;y++){ s+=textureSampleCompareLevel(tS,sc,uv+(vec2f(f32(x),f32(y))*2.-1.)*r,k,q.z-.0006); }} return s*.25; }
fn err(n:vec3f,tr:f32)->f32{ var ab=vec3f(0.); var bb=vec3f(1e-7); var sp:array<f32,16>; var B:array<vec3f,16>; for(var k=0;k<K;k++){ let L=Lk[k]; sp[k]=spec(n,ro,L,.035); let w=lobes(n,L); B[k]=vec3f(w.x)+TC*w.y*tr; ab+=B[k]*(Rk[k]-sp[k]); bb+=B[k]*B[k]; }
  let q0=vec3f(.35,.5,.15)*inv*inv*a0; let s0=max(dot(q0,ab)/max(dot(q0,a0*bb),1e-9),0.); A=clamp((ab/bb+mu*s0*a0)/(1.+mu),vec3f(.0015),vec3f(.8)); // the hue stays close to that of the leaves and bark in the texel
  var e=0.; for(var k=0;k<K;k++){ let d=(A*B[k]+sp[k]-Rk[k])*inv; e+=dot(d*d,vec3f(.35,.5,.15)); } let q=n-nm; return e/f32(K)+u.gnd.w*dot(q,q); }
@compute @workgroup_size(8,8) fn cs(@builtin(global_invocation_id) g:vec3u,@builtin(num_workgroups) nw:vec3u){
  let ss=i32(u.s.z); K=i32(u.s.w); let W=vec2i(textureDimensions(tA)); let T=W/ss; if(any(vec2i(g.xy)>=T)){return;} let o=3*(i32(g.y)*T.x+i32(g.x)); var c=0.; var m=vec4f(0.); var n0=vec3f(0.); var am=vec3f(0.); a0=vec3f(0.);
  for(var k=0;k<K;k++){ let L=S[k].d.xyz; Lk[k]=vec3f(dot(L,u.R.xyz),dot(L,u.V.xyz),dot(L,u.D.xyz)); }
  for(var y=0;y<ss;y++){for(var x=0;x<ss;x++){ let q=vec2i(g.xy)*ss+vec2i(x,y); let a=textureLoad(tA,q,0); if(a.a<.5){continue;} c+=1.; let n=textureLoad(tN,q,0).xyz; let M=textureLoad(tM,q,0); m+=M; n0+=n; let fol=M.z>.5; var alb=a.rgb*HUE; if(fol){alb=tone(alb);} a0+=alb; let r=max(M.y,select(.05,.45,fol)); let e=(vec2f(q)+.5)/vec2f(W)*2.-1.; let w=wld(n); let p=u.c.xyz+u.R.xyz*(e.x*u.s.x)-u.V.xyz*(e.y*u.s.y)+u.D.xyz*((M.w*2.-1.)*u.c.w);
    am+=skyl(alb,n,M.x,r,fol);
    for(var k=0;k<K;k++){ let nl=dot(n,Lk[k]); if(!fol&&nl<=0.){continue;} let sh=shadow(p+(S[k].d.xyz*.6+w*.2)*.04,k); if(sh<=0.){continue;} if(fol){ let b=lobes(n,Lk[k]); Rk[k]+=sh*(alb*b.x+alb*TC*b.y+spec(n,r,Lk[k],.035)); } else { Rk[k]+=sh*smoothstep(0.,.07,nl)*(alb/PI*nl+spec(n,r,Lk[k],.04)); } } }}
  if(c<.5){ O[o]=vec4f(0.); O[o+1]=vec4f(Z,1.); O[o+2]=vec4f(1.,.6,.5,0.); return; }
  m/=c; am/=c; a0/=c; mu=mix(12.,.7,m.z); var mean=vec3f(0.); for(var k=0;k<K;k++){ Rk[k]/=c; mean+=Rk[k]/f32(K); } inv=1./max(mean,vec3f(.0008)); let l0=length(n0)/c; let l1=clamp(l0,.05,.9999); ro=clamp(pow(m.y*m.y*m.y*m.y+2.*(1.-l1*l1)/(l1*(3.-l1*l1)),.25),.5,1.); nm=n0; nm.z=max(nm.z,.1*c); nm=normalize(nm);
  var be=1e9; var bn=nm; var bt=.3; for(var i=0u;i<arrayLength(&CA);i++){ for(var j=0;j<3;j++){ let t=.3+.35*f32(j); let e=err(CA[i].xyz,t); if(e<be){be=e;bn=CA[i].xyz;bt=t;} } }
  for(var r=0;r<4;r++){ let d=.16*pow(.55,f32(r)); let X=normalize(cross(bn,select(vec3f(1.,0.,0.),vec3f(0.,1.,0.),abs(bn.x)>.7))); let Y=cross(bn,X); let c0=bn; let t0=bt; for(var i=0;i<9;i++){ var n=c0; if(i<8){ let a=f32(i)*.7854+f32(r)*.39; n+=(X*cos(a)+Y*sin(a))*d; } n.z=max(n.z,.04); n=normalize(n); for(var j=-1;j<2;j++){ let t=clamp(t0+f32(j)*d,.3,1.); let e=err(n,t); if(e<be){be=e;bn=n;bt=t;} } } }
  // shadows are deeper than occlusion: where even an open texel gets too little sky light, sun and sky share the error
  be=err(bn,bt); let want=dot(am,vec3f(.35,.5,.15))*GTAO; let top=dot(skyl(A,bn,1.,ro,true),vec3f(.35,.5,.15)); let alb=min(A*clamp(pow(want/max(top,1e-5),.35),1.,1.5),vec3f(.8));  var lo=0.; var hi=1.; for(var i=0;i<9;i++){ let q=(lo+hi)*.5; if(dot(skyl(alb,bn,q,ro,true),vec3f(.35,.5,.15))<want){lo=q;}else{hi=q;} }
  O[o]=vec4f(untone(alb)/HUE,c/f32(ss*ss)); O[o+1]=vec4f(bn,hi); O[o+2]=vec4f(select(bt,-bt,m.z<.5),ro,m.w,sqrt(be)); } // minus = mostly wood
'''
def pushpull(rgb,w):
    """fill empty texels from coarser levels (rgb already divided by w)"""
    L=[(rgb*w[...,None],w)]
    while min(L[-1][1].shape)>1:
        a,b=L[-1]; h,q=(a.shape[0]+1)//2,(a.shape[1]+1)//2; A=np.zeros((h,q,a.shape[2]),a.dtype); B=np.zeros((h,q),a.dtype); P=np.pad(a,((0,a.shape[0]%2),(0,a.shape[1]%2),(0,0))); Q=np.pad(b,((0,b.shape[0]%2),(0,b.shape[1]%2)))
        for y in(0,1):
            for x in(0,1): A+=P[y::2,x::2]; B+=Q[y::2,x::2]
        s=np.maximum(B,1.)[...,None]; L.append((A/s,B/s[...,0]))
    a,b=L[-1]; f=a/np.maximum(b,1e-6)[...,None]
    for a,b in L[-2::-1]: up=np.repeat(np.repeat(f,2,0),2,1)[:a.shape[0],:a.shape[1]]; k=np.clip(b,0,1)[...,None]; f=np.where(k>0,a/np.maximum(b,1e-6)[...,None],0)*k+up*(1-k)
    return f
class Imp:
    def __init__(s):
        s.pv=Preview(shadow=2048); d=device(); m=shader(COTAN+SH); s.g0=d.create_bind_group_layout(entries=[{'binding':0,'visibility':3,'buffer':{'type':'uniform'}},{'binding':1,'visibility':2,'sampler':{'type':'filtering'}}])
        VL=[{'array_stride':12,'step_mode':'vertex','attributes':[{'format':'float32x3','offset':0,'shader_location':0}]},{'array_stride':4,'step_mode':'vertex','attributes':[{'format':'snorm8x4','offset':0,'shader_location':1}]},{'array_stride':8,'step_mode':'vertex','attributes':[{'format':'float32x2','offset':0,'shader_location':2}]},{'array_stride':4,'step_mode':'vertex','attributes':[{'format':'unorm8x4','offset':0,'shader_location':3}]}]
        s.p=d.create_render_pipeline(layout=d.create_pipeline_layout(bind_group_layouts=[s.g0,s.pv.g1]),vertex={'module':m,'entry_point':'vs','buffers':VL},primitive={'topology':'triangle-list','cull_mode':'none'},depth_stencil={'format':'depth32float','depth_write_enabled':True,'depth_compare':'less'},fragment={'module':m,'entry_point':'fs','targets':[{'format':'rgba16float'}]*3})
        s.pd=d.create_render_pipeline(layout=d.create_pipeline_layout(bind_group_layouts=[s.g0,s.pv.g1]),vertex={'module':m,'entry_point':'vs','buffers':VL},primitive={'topology':'triangle-list','cull_mode':'none'},depth_stencil={'format':'depth32float','depth_write_enabled':True,'depth_compare':'less'},fragment={'module':m,'entry_point':'fd','targets':[]})
        s.pf=d.create_compute_pipeline(layout='auto',compute={'module':shader(FIT),'entry_point':'cs'}); i=np.arange(170)+.5; z=.04+.96*i/170; q=np.sqrt(1-z*z); a=i*2.399963; s.cand=buf(np.stack([q*np.cos(a),q*np.sin(a),z,0*z],1).astype(np.float32),BU.STORAGE)
        mr=shader(RESOLVE); s.pr=d.create_render_pipeline(layout='auto',vertex={'module':mr,'entry_point':'vs'},primitive={'topology':'triangle-list'},fragment={'module':mr,'entry_point':'fs','targets':[{'format':'rgba16float'},{'format':'rgba16float'},{'format':'rgba32float'}]})
    def _cam(s,vp,R,V,D,c,rad,raw=0.,flip=0.):
        ub=buf(np.frombuffer(m4(vp)+np.array([*R,raw,*V,flip,*D,0,*c,rad],np.float32).tobytes(),np.uint8),BU.UNIFORM); return device().create_bind_group(layout=s.g0,entries=[{'binding':0,'resource':{'buffer':ub,'offset':0,'size':ub.size}},{'binding':1,'resource':s.pv.smp}])
    def _draw(s,r,name):
        md,vb,ib,mats=s.pv.models[name]; [r.set_vertex_buffer(q,vb[q]) for q in range(4)]; r.set_index_buffer(ib,'uint32')
        for p in md['lods'][0]['prims']: r.set_bind_group(1,mats[p['mat']]); r.draw_indexed(p['indexCount'],1,p['firstIndex'],p['baseVertex'],0)
    def suns(s,name,c,rad,dirs,size=1536):
        """shadow maps of LOD0 for all sun directions"""
        d=device(); t=tex((size,size),'depth32float',TU.RENDER_ATTACHMENT|TU.TEXTURE_BINDING,layers=len(dirs)); M=[]
        for k,L in enumerate(dirs):
            vp=ortho(-rad,rad,-rad,rad,0,4*rad)@look(c+L*2*rad,c,(0,1,0) if abs(L[1])<.98 else (1,0,0)); M.append(m4(vp)+np.array([*L,0],np.float32).tobytes()); e=d.create_command_encoder(); r=e.begin_render_pass(color_attachments=[],depth_stencil_attachment={'view':t.create_view(dimension='2d',base_array_layer=k,array_layer_count=1),'depth_load_op':'clear','depth_store_op':'store','depth_clear_value':1.0}); r.set_pipeline(s.pd); r.set_bind_group(0,s._cam(vp,(1,0,0),(0,1,0),(0,0,1),c,rad)); s._draw(r,name); r.end(); d.queue.submit([e.finish()])
        s.sun=(t.create_view(dimension='2d-array'),buf(np.frombuffer(b''.join(M),np.uint8),BU.STORAGE),len(dirs)); s.sunrad=rad
    def relit(s,name,D,R,V,c,hw,hh,rad,w,h,ss,reg=.02):
        """picture that answers to light like the shadowed crown -> albedo, cover, normal (frame axes), orm+depth, fit error"""
        d=device(); W,H=w*ss,h*ss; RT=TU.RENDER_ATTACHMENT|TU.TEXTURE_BINDING; key=(W,H)
        if getattr(s,'_gk',None)!=key: s._gk=key; s.gt=[tex((W,H),'rgba16float',RT) for _ in range(3)]; s.gd=tex((W,H),'depth32float',TU.RENDER_ATTACHMENT)
        vp=ortho(-hw,hw,-hh,hh,0,4*rad)@look(c+D*2*rad,c,V); e=d.create_command_encoder(); r=e.begin_render_pass(color_attachments=[{'view':t.create_view(),'load_op':'clear','store_op':'store','clear_value':(0,0,0,0)} for t in s.gt],depth_stencil_attachment={'view':s.gd.create_view(),'depth_load_op':'clear','depth_store_op':'discard','depth_clear_value':1.0}); r.set_pipeline(s.p); r.set_bind_group(0,s._cam(vp,R,V,D,c,rad,1.,1.)); s._draw(r,name); r.end()
        sv,sb,K=s.sun; ub=buf(np.array([*R,0,*V,0,*D,0,*c,rad,hw,hh,ss,K,.42,.60,.95,0,.80,.86,.92,0,.20,.18,.155,reg],np.float32),BU.UNIFORM); out=d.create_buffer(size=w*h*48,usage=BU.STORAGE|BU.COPY_SRC)
        bg=d.create_bind_group(layout=s.pf.get_bind_group_layout(0),entries=[{'binding':0,'resource':{'buffer':ub,'offset':0,'size':ub.size}},*[{'binding':1+i,'resource':t.create_view()} for i,t in enumerate(s.gt)],{'binding':4,'resource':sv},{'binding':5,'resource':s.pv.cmp},*[{'binding':b,'resource':{'buffer':q,'offset':0,'size':q.size}} for b,q in((6,sb),(7,s.cand),(8,out))]])
        q=e.begin_compute_pass(); q.set_pipeline(s.pf); q.set_bind_group(0,bg); q.dispatch_workgroups(-(-w//8),-(-h//8)); q.end(); d.queue.submit([e.finish()]); a=np.frombuffer(d.queue.read_buffer(out),np.float32).reshape(h,w,3,4)
        return a[:,:,0,:3],a[:,:,0,3],a[:,:,1,:3],np.stack([a[:,:,1,3],a[:,:,2,1],a[:,:,2,0],a[:,:,2,2]],-1),a[:,:,2,3]
    def view(s,name,D,R,V,c,hw,hh,rad,w,h,ss,draws=None,ib2=None,raw=0.):
        """orthographic G-buffer of LOD0 -> dict(alb,cov,nrm,ao,rough,trans,depth) at w x h"""
        d=device(); W,H=w*ss,h*ss; RT=TU.RENDER_ATTACHMENT|TU.TEXTURE_BINDING|TU.COPY_SRC; ts=[tex((W,H),'rgba16float',RT) for _ in range(3)]; td=tex((W,H),'depth32float',TU.RENDER_ATTACHMENT); vp=ortho(-hw,hw,-hh,hh,0,4*rad)@look(c+D*2*rad,c,V)
        ub=buf(np.frombuffer(m4(vp)+np.array([*R,raw,*V,0,*D,0,*c,rad],np.float32).tobytes(),np.uint8),BU.UNIFORM); bg=d.create_bind_group(layout=s.g0,entries=[{'binding':0,'resource':{'buffer':ub,'offset':0,'size':ub.size}},{'binding':1,'resource':s.pv.smp}]); md,vb,ib,mats=s.pv.models[name]; e=d.create_command_encoder()
        r=e.begin_render_pass(color_attachments=[{'view':t.create_view(),'load_op':'clear','store_op':'store','clear_value':(0,0,0,0)} for t in ts],depth_stencil_attachment={'view':td.create_view(),'depth_load_op':'clear','depth_store_op':'discard','depth_clear_value':1.0}); r.set_pipeline(s.p); r.set_bind_group(0,bg); [r.set_vertex_buffer(q,vb[q]) for q in range(4)]; r.set_index_buffer(ib2 or ib,'uint32')
        for p in(draws if draws is not None else md['lods'][0]['prims']): r.set_bind_group(1,mats[p['mat']]); r.draw_indexed(p['indexCount'],1,p['firstIndex'],p['baseVertex'],0)
        r.end(); ra,rn,rm=[tex((w,h),q,RT) for q in('rgba16float','rgba16float','rgba32float')]; us=buf(np.array([ss,0,0,0],np.uint32),BU.UNIFORM)
        bg=d.create_bind_group(layout=s.pr.get_bind_group_layout(0),entries=[{'binding':i,'resource':t.create_view()} for i,t in enumerate((*ts,ts[2]))]+[{'binding':4,'resource':{'buffer':us,'offset':0,'size':16}}]); r=e.begin_render_pass(color_attachments=[{'view':t.create_view(),'load_op':'clear','store_op':'store','clear_value':(0,0,0,0)} for t in(ra,rn,rm)]); r.set_pipeline(s.pr); r.set_bind_group(0,bg); r.draw(3); r.end(); d.queue.submit([e.finish()])
        A=readback(ra,'rgba16float',w,h).astype(np.float32); N=readback(rn,'rgba16float',w,h).astype(np.float32); M=readback(rm,'rgba32float',w,h); return A[...,:3],A[...,3],N[...,:3],M
N=7
def sundirs(wall=False):
    """16 directions: three rings and the zenith; plants on a wall only get light from the front"""
    a=[(12+60*k,20) for k in range(6)]+[(42+60*k,45) for k in range(6)]+[(20+120*k,70) for k in range(3)]+[(0,89)]
    if wall: a=[(q,h) for h in(15,40,65) for q in(-70,-35,0,35,70)]+[(0,82)]
    return [np.array([math.sin(math.radians(q))*math.cos(math.radians(h)),math.sin(math.radians(h)),math.cos(math.radians(q))*math.cos(math.radians(h))]) for q,h in a]
def fdir(i,j):
    u,v=i/(N-1)*2-1,j/(N-1)*2-1; x,z=(u+v)/2,(u-v)/2; d=np.array([x,max(1-abs(x)-abs(z),0.),z]); return d/np.linalg.norm(d)
def fright(d): h=np.array([d[2],0,-d[0]]); l=np.linalg.norm(h); return h/l if l>1e-3 else np.array([1.,0,0])
def layout(n,W,H,size):
    """block grid (one block per variant) that gives the most pixels per metre at the horizon"""
    best=None
    for bc in range(1,n+1): br=-(-n//bc); k=min(size//bc//N/W,size//br//N/H); best=max(best or (0,),(k,bc,br))
    return best
def bake(id,imp,size=1024,ss=8,g=2):
    """7x7 frames of every variant -> arrays"""
    f=os.path.join(ROOT,'public/models/veg',id+'.gmdl'); meta,arr=read_gbin(f); pos=arr['pos'].reshape(-1,3); imp.pv.load(f); V=meta['models']; info=[]
    for m in V: q=np.concatenate([pos[p['baseVertex']:p['baseVertex']+p['vertexCount']] for p in m['lods'][0]['prims']]); info.append((float(np.percentile(np.hypot(q[:,0],q[:,2]),99.6)*1.01),max(-.05,float(q[:,1].min())),float(q[:,1].max())+.02))
    W=max(2*i[0] for i in info); H=max(i[2]-i[1] for i in info); k,bc,br=layout(len(V),W,H,size); bw,bh=size//bc,size//br; fw,fh=bw//N,bh//N; w,h=fw-2*g,fh-2*g
    al=np.zeros((size,size,3),np.float32); cv=np.zeros((size,size),np.float32); nr=np.zeros((size,size,3),np.float32); nr[...,2]=1; om=np.zeros((size,size,4),np.float32); om[:]=(1,.6,.5,.5); I=dict(kind='hemioct',n=N,size=size,variants={})
    E=[]
    for vi,(m,(hw,y0,y1)) in enumerate(zip(V,info)):
        bx,by=(vi%bc)*bw,(vi//bc)*bh; c=np.array([0,(y0+y1)/2,0]); hh=(y1-y0)/2; dr=math.hypot(hw,hh); imp.suns(m['name'],c,dr*1.08,sundirs(m['meta'].get('form')=='wall'))
        for j in range(N):
            for i in range(N):
                D=fdir(i,j); R=fright(D); hy=hh*math.sqrt(max(0,1-D[1]**2))+hw*D[1]; A=imp.relit(m['name'],D,R,np.cross(D,R),c,hw,hy,dr,w,h,ss); x,y=bx+i*fw+g,by+j*fh+g; sl=(slice(y,y+h),slice(x,x+w)); al[sl],cv[sl],nr[sl]=A[:3]; om[sl]=A[3]; E.append((A[4]*A[1]).sum()/max(A[1].sum(),1e-6))
        I['variants'][m['name']]=dict(centre=[0,round(float(c[1]),4),0],halfW=round(float(hw),4),halfH=round(float(hh),4),depthRange=round(float(dr),4),org=[bx/size,by/size],cell=[fw/size,fh/size],gutter=[g/size,g/size],pxPerMetre=[round(w/hw/2,2),round(h/hh/2,2)])
    wd=(om[...,2]<0).astype(np.float32); om[...,2]=np.abs(om[...,2]); k=(cv>0).astype(np.float32); return dict(wd=wd,id=id,file=f,V=V,al=pushpull(al,cv),cv=cv,nr=pushpull(nr,k),om=pushpull(om,k),I=I,log=f'{len(V)} variants, blocks {bc}x{br}, frames {N}x{N} of {fw}x{fh}px, {w/W:.1f}x{h/H:.1f} px/m, fit error {np.mean(E):.2f}')
GTAO=.8      # sky light of a crown of real leaves after the screen space occlusion of the game (ssgi.wgsl, 5 m radius at a distance), which a flat picture does not get: (.35+.65*ao) with ao of about .7
class Look:
    """what is left to calibrate over the whole picture set: gain = opacity per mip, tone = albedo r g b, cav = share of the albedo that follows the occlusion (more contrast)"""
    def __init__(s): s.gain=np.ones(5); s.tone=np.ones(3); s.cav=0.
    def copy(s): t=Look(); t.gain=s.gain.copy(); t.tone=s.tone.copy(); t.cav=s.cav; return t
    def __str__(s): return f"gain {s.gain.round(2)} tone {s.tone.round(2)} cavity {s.cav:.2f}"
def write(b,k):
    o=np.clip(b['om'][...,:1],0,1); cv=b['cv']; w=max(cv.sum(),1e-6); m=max(float((o[...,0]*cv).sum()/w),.05); al=np.clip(b['al']*((1-k.cav)+k.cav*np.minimum(o/m,2.2))*k.tone,0,1); nr=b['nr']/np.maximum(np.linalg.norm(b['nr'],axis=-1,keepdims=True),1e-6); avg=(al*cv[...,None]).sum((0,1))/w
    out=os.path.join(ROOT,'public/tex/veg',b['id']+'_imp.gtex'); n=dither.save(out,al,cv,nr,b['om'],{'avgAlbedo':[round(float(q),4) for q in avg],'avgRough':.6,'imp':b['I']},centre=.44,grain=.45,gain=k.gain,solid=.12,wood=b['wd']); gpu._texcache.pop(out,None); return n
def step(k,r,rate=1.): k.tone=np.clip(k.tone/(r.sun**.75*(r.sky/GTAO)**.25)**rate,.5,1.6); k.cav=float(np.clip(k.cav+(.92-r.contrast)*.6*rate,0,.5))
def score(r): return abs(np.log(r.sun)).mean()+.4*abs(math.log(r.sky/GTAO))+.3*max(0,.92-r.contrast)+abs(math.log(max(r.opacity,.05)))
def run(id,imp,pv,its=4):
    from match import crown,R,total
    b=bake(id,imp); pv.load(b['file']); V=b['V']; wall=lambda m:m['meta'].get('form')=='wall'; g=[float(np.mean([math.sqrt(np.prod(q['pxPerMetre'])) for q in b['I']['variants'].values()]))*.5**l for l in range(4)]; ppm=min(8.,g[0]); go=lambda m,l,p,**k:crown(pv,id,m['name'],m['bounds'],l,p,wall=wall(m),**k); T=[go(m,'ref',ppm) for m in V]; O=[[go(m,'ref',p,light=False) for m in V] for p in g]; k=Look(); best=(9e9,)
    for it in range(its):
        sz=write(b,k)
        for l,p in enumerate(g): o=total([R(go(m,'i',p,light=False),t) for m,t in zip(V,O[l])]).opacity; k.gain[l]=float(np.clip(k.gain[l]/o**(1.3 if it<2 else .8),.35,3.5)) if it<its-1 else k.gain[l]
        k.gain[4]=k.gain[3]
        if it==0: sz=write(b,k)
        r=total([R(go(m,'i',ppm),t) for m,t in zip(V,T)]); sc=score(r); 
        if '--log' in sys.argv: print(' ',it,k,'->',r,f'{sc:.3f}',flush=True)
        if sc<best[0]: best=(sc,k.copy())
        if it<its-1: step(k,r,1. if it<2 else .7)
    k=best[1]; sz=write(b,k); r=total([R(go(m,'i',ppm),t) for m,t in zip(V,T)]); o=[total([R(go(m,'i',p,light=False),t) for m,t in zip(V,O[l])]).opacity for l,p in enumerate(g)]
    print('imp',id,b['log'],k,f'-> against LOD0 at {ppm:.0f} px/m (sky aim {GTAO}):',r,'opacity per mip',np.round(o,2),f'{sz/1e6:.2f} MB',flush=True)
if __name__=='__main__':
    from imp_test import PV
    im=[]; gpu.guard([a for a in sys.argv[1:] if a[0]!='-'] or facts.IMP,lambda i:run(i,*(im or im.extend((Imp(),PV())) or im)))
