"""Headless WebGPU (wgpu-py) helpers for the vegetation pipeline.
 Baker   : orthographic G-buffer baking of textured leaf/twig meshes -> albedo/alpha/normal/trans/rough/height + ray-free multi-direction AO
 Preview : small forward renderer that consumes the SHIPPED files (GMDL + GTEX, BC compressed) with the documented shading model
           (sun shadow map, sky ambient, transmission, alpha-to-coverage).  Also counts overdraw.
Everything is WGSL so the shader fragments quoted in docs/formats/veg.md are the ones that were actually run here."""
import os, sys, math, numpy as np, wgpu
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..','..'))
sys.path.insert(0,os.path.join(ROOT,'tools/common'))
from gbin import read_gbin
TU=wgpu.TextureUsage; BU=wgpu.BufferUsage
_dev=None
def device():
    global _dev
    if _dev is None:
        import time
        for k in range(8):       # the GPU is shared with other builders: a refused device is retried
            try:
                a=wgpu.gpu.request_adapter_sync(power_preference='high-performance')
                _dev=a.request_device_sync(required_features=['texture-compression-bc','float32-filterable'],required_limits={'max-texture-dimension-2d':16384,'max-buffer-size':2**31,'max-color-attachment-bytes-per-sample':64}); break
            except Exception:
                if k==7: raise
                time.sleep(3+3*k)
    return _dev
def reset():
    global _dev
    _dev=None
def guard(ids,fn,tries=6):
    """fn(id) for every id.  When the shared GPU drops us (lost device, no memory) the process restarts itself with the ids that are left"""
    import time; k=int(os.environ.get('VEG_RETRY','0'))
    for n,i in enumerate(ids):
        try: fn(i)
        except Exception as e:
            r=repr(e)+str(e)
            if k>=tries or not any(q in r for q in('evice','emory','GPU','dapter')): raise
            print('GPU lost at',i,'- retry',k+1,r[:80].replace('\n',' '),flush=True); time.sleep(6+12*k); os.environ['VEG_RETRY']=str(k+1); os.execv(sys.executable,[sys.executable,*sys.argv[:1],*ids[n:]])
        k=0; os.environ['VEG_RETRY']='0'
def buf(data,usage):
    d=np.ascontiguousarray(data); return device().create_buffer_with_data(data=d.tobytes() if d.nbytes%4==0 else d.tobytes()+b'\0'*(4-d.nbytes%4),usage=usage)
def tex(size,fmt,usage,mips=1,layers=1,samples=1):
    return device().create_texture(size=(size[0],size[1],layers),format=fmt,usage=usage,mip_level_count=mips,sample_count=samples)
_BPP={'rgba8unorm':4,'rgba8unorm-srgb':4,'rgba16float':8,'rgba32float':16,'r32float':4,'r16float':2,'rg16float':4,'rg32float':8}
_NP={'rgba8unorm':(np.uint8,4),'rgba8unorm-srgb':(np.uint8,4),'rgba16float':(np.float16,4),'rgba32float':(np.float32,4),'r32float':(np.float32,1),'r16float':(np.float16,1),'rg16float':(np.float16,2)}
def readback(t,fmt,w,h):
    bpp=_BPP[fmt]; row=w*bpp
    data=device().queue.read_texture({'texture':t,'mip_level':0,'origin':(0,0,0)},{'offset':0,'bytes_per_row':row,'rows_per_image':h},(w,h,1))
    dt,c=_NP[fmt]; return np.frombuffer(data,dt).reshape(h,w,c).copy()
def shader(code): return device().create_shader_module(code=code)

# ------------------------------------------------------------------ math
def look(eye,at,up=(0,1,0)):
    eye,at,up=[np.asarray(v,float) for v in(eye,at,up)]; f=at-eye; f/=np.linalg.norm(f); s=np.cross(f,up); s/=np.linalg.norm(s); u=np.cross(s,f)
    M=np.eye(4); M[0,:3]=s; M[1,:3]=u; M[2,:3]=-f; M[:3,3]=-M[:3,:3]@eye; return M
def persp(fovy,aspect,n,f):
    t=1/math.tan(math.radians(fovy)/2); M=np.zeros((4,4)); M[0,0]=t/aspect; M[1,1]=t; M[2,2]=f/(n-f); M[2,3]=n*f/(n-f); M[3,2]=-1; return M
def ortho(l,r,b,t,n,f):
    M=np.eye(4); M[0,0]=2/(r-l); M[1,1]=2/(t-b); M[2,2]=-1/(f-n); M[0,3]=-(r+l)/(r-l); M[1,3]=-(t+b)/(t-b); M[2,3]=-n/(f-n); return M
def m4(M): return np.asarray(M,np.float32).T.tobytes()       # column-major for WGSL
def sphere_dirs(n,seed=0):
    i=np.arange(n)+0.5; ph=np.arccos(1-2*i/n); th=np.pi*(1+5**.5)*i+seed; return np.stack([np.cos(th)*np.sin(ph),np.cos(ph),np.sin(th)*np.sin(ph)],1)

# ------------------------------------------------------------------ leaf texture arrays
def texarray(imgs,srgb):
    """list of HxWx4 uint8 (all same size, power of two) -> texture_2d_array view with box-filtered mips"""
    n=len(imgs); h,w=imgs[0].shape[:2]; mips=int(math.log2(min(w,h)))-1; f='rgba8unorm-srgb' if srgb else 'rgba8unorm'
    t=tex((w,h),f,TU.TEXTURE_BINDING|TU.COPY_DST,mips=max(1,mips),layers=n)
    for i,im in enumerate(imgs):
        a=np.asarray(im,np.float32)
        if srgb: a=np.concatenate([(a[...,:3]/255)**2.2,a[...,3:]/255],2)
        else: a=a/255
        for m in range(max(1,mips)):
            o=np.concatenate([np.clip(a[...,:3],0,1)**(1/2.2),a[...,3:]],2) if srgb else a
            o=np.ascontiguousarray((np.clip(o,0,1)*255+.5).astype(np.uint8)); hh,ww=o.shape[:2]
            device().queue.write_texture({'texture':t,'mip_level':m,'origin':(0,0,i)},o.tobytes(),{'offset':0,'bytes_per_row':ww*4,'rows_per_image':hh},(ww,hh,1))
            a=(a[0::2,0::2]+a[1::2,0::2]+a[0::2,1::2]+a[1::2,1::2])/4
    return t.create_view(dimension='2d-array')

COTAN='''
fn cotan(n:vec3f,p:vec3f,uv:vec2f,tn:vec3f)->vec3f{ // tangent frame from screen derivatives; tn = OpenGL (+Y up) tangent normal, v axis points down
  let a=dpdx(p); let b=dpdy(p); let c=dpdx(uv); let d=dpdy(uv); let bp=cross(n,b); let ap=cross(a,n); // window y points down in WebGPU, hence n x b and not b x n
  let T=bp*c.x+ap*d.x; let B=-(bp*c.y+ap*d.y); let k=inverseSqrt(max(max(dot(T,T),dot(B,B)),1e-20)); return normalize(T*k*tn.x+B*k*tn.y+n*tn.z); }
'''
BAKE=COTAN+'''
struct U{vp:mat4x4f,R:mat4x4f,k:vec4f};
@group(0) @binding(0) var<uniform> u:U; @group(0) @binding(1) var smp:sampler; @group(0) @binding(2) var tA:texture_2d_array<f32>; @group(0) @binding(3) var tN:texture_2d_array<f32>;
struct VI{@location(0) p:vec3f,@location(1) n:vec3f,@location(2) uv:vec2f,@location(3) layer:f32,@location(4) tint:vec3f,@location(5) par:vec4f};
struct VO{@builtin(position) pos:vec4f,@location(0) n:vec3f,@location(1) uv:vec2f,@location(2) @interpolate(flat) layer:f32,@location(3) tint:vec3f,@location(4) par:vec4f,@location(5) p:vec3f};
@vertex fn vs(v:VI)->VO{ var o:VO; let q=(u.R*vec4f(v.p,1)).xyz; o.p=q; o.pos=u.vp*vec4f(q,1); o.n=(u.R*vec4f(v.n,0)).xyz; o.uv=v.uv; o.layer=v.layer; o.tint=v.tint; o.par=v.par; return o; }
struct FO{@location(0) a:vec4f,@location(1) n:vec4f,@location(2) m:vec4f};
@fragment fn fs(i:VO)->FO{
  let L=i32(max(i.layer,0.)); let t=textureSample(tA,smp,i.uv,L); let q=textureSample(tN,smp,i.uv,L); let solid=i.layer<-0.5;
  if(!solid && t.a<0.45){discard;}
  var n=normalize(i.n); let back=n.z<0.; if(back){n=-n;}
  var a=i.tint; var rough=i.par.y; var tr=i.par.x; var tn=vec3f(0,0,1);
  if(!solid){ a=a*t.rgb; let xy=q.xy*2.-1.; tn=normalize(vec3f(xy*u.k.x,1.)); if(back){tn=vec3f(-tn.x,-tn.y,tn.z);} rough=clamp(rough+(q.z-.5)*.35,.05,1.); tr=tr*q.w; }
  n=cotan(n,i.p,i.uv,tn);
  if(back){ let g=dot(a,vec3f(.3,.6,.1)); a=mix(a,vec3f(g)*vec3f(.98,1.03,.92),.25)*i.par.z; rough=min(1.,rough+.18); }
  var o:FO; o.a=vec4f(a,1); o.n=vec4f(n,1); o.m=vec4f(tr,rough,i.p.z,i.par.w); return o; }
@fragment fn fd(i:VO){ let t=textureSample(tA,smp,i.uv,i32(max(i.layer,0.))); if(i.layer>-0.5 && t.a<0.45){discard;} }
'''
AOPASS='''
struct A{R:mat4x4f,vp:mat4x4f,o:vec4f,d:vec4f}; // R: G-buffer space -> light space ; o=x0,y1,dx,dy ; d=direction (G space), bias
@group(0) @binding(0) var<uniform> a:A; @group(0) @binding(1) var tn:texture_2d<f32>; @group(0) @binding(2) var tm:texture_2d<f32>; @group(0) @binding(3) var td:texture_depth_2d; @group(0) @binding(4) var sc:sampler_comparison;
@vertex fn vs(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{ return vec4f(f32(i32(i&1u)*4-1),f32(i32(i>>1u)*4-1),0,1); }
@fragment fn fs(@builtin(position) q:vec4f)->@location(0) vec4f{
  let c=vec2i(q.xy); let n=textureLoad(tn,c,0); if(n.w<.5){discard;}
  let w=max(dot(n.xyz,a.d.xyz),0.); let z=textureLoad(tm,c,0).z; let p=vec3f(a.o.x+q.x*a.o.z,a.o.y-q.y*a.o.w,z)+n.xyz*a.d.w;
  let l=a.vp*(a.R*vec4f(p,1)); let uv=vec2f(l.x*.5+.5,.5-l.y*.5); let v=textureSampleCompareLevel(td,sc,uv,l.z);
  return vec4f(w*v,w,0,0); }
'''
RESOLVE='''
@group(0) @binding(0) var ta:texture_2d<f32>; @group(0) @binding(1) var tn:texture_2d<f32>; @group(0) @binding(2) var tm:texture_2d<f32>; @group(0) @binding(3) var to:texture_2d<f32>; @group(0) @binding(4) var<uniform> ss:vec4u;
@vertex fn vs(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{ return vec4f(f32(i32(i&1u)*4-1),f32(i32(i>>1u)*4-1),0,1); }
struct FO{@location(0) a:vec4f,@location(1) n:vec4f,@location(2) m:vec4f};
@fragment fn fs(@builtin(position) q:vec4f)->FO{ let s=i32(ss.x); let b=vec2i(q.xy)*s; var a=vec4f(0); var n=vec3f(0); var m=vec4f(0); var ao=vec2f(0);
  for(var y=0;y<s;y++){for(var x=0;x<s;x++){ let c=b+vec2i(x,y); let t=textureLoad(ta,c,0); if(t.a>.5){ a+=vec4f(t.rgb,1); n+=textureLoad(tn,c,0).xyz; m+=textureLoad(tm,c,0); ao+=textureLoad(to,c,0).xy; } }}
  let w=max(a.a,1e-6); var o:FO; o.a=vec4f(a.rgb/w,a.a/f32(s*s)); o.n=vec4f(n/w,select(1.,ao.x/max(ao.y,1e-4),ao.y>1e-4)); o.m=m/w; return o; }
'''
VLAY=[{'array_stride':64,'step_mode':'vertex','attributes':[{'format':'float32x3','offset':0,'shader_location':0},{'format':'float32x3','offset':12,'shader_location':1},{'format':'float32x2','offset':24,'shader_location':2},{'format':'float32','offset':32,'shader_location':3},{'format':'float32x3','offset':36,'shader_location':4},{'format':'float32x4','offset':48,'shader_location':5}]}]
class Baker:
    def __init__(s,albedo_layers,normal_layers):
        d=device(); s.tA=texarray(albedo_layers,True); s.tN=texarray(normal_layers,False)
        s.smp=d.create_sampler(address_mode_u='clamp-to-edge',address_mode_v='clamp-to-edge',mag_filter='linear',min_filter='linear',mipmap_filter='linear',max_anisotropy=8)
        m=shader(BAKE); dp={'format':'depth32float','depth_write_enabled':True,'depth_compare':'less'}
        s.bgl=d.create_bind_group_layout(entries=[{'binding':0,'visibility':3,'buffer':{'type':'uniform'}},{'binding':1,'visibility':2,'sampler':{'type':'filtering'}},{'binding':2,'visibility':2,'texture':{'sample_type':'float','view_dimension':'2d-array'}},{'binding':3,'visibility':2,'texture':{'sample_type':'float','view_dimension':'2d-array'}}])
        pl=d.create_pipeline_layout(bind_group_layouts=[s.bgl]); prim={'topology':'triangle-list','cull_mode':'none'}
        s.p=d.create_render_pipeline(layout=pl,vertex={'module':m,'entry_point':'vs','buffers':VLAY},primitive=prim,depth_stencil=dp,fragment={'module':m,'entry_point':'fs','targets':[{'format':'rgba16float'},{'format':'rgba16float'},{'format':'rgba32float'}]})
        s.pd=d.create_render_pipeline(layout=pl,vertex={'module':m,'entry_point':'vs','buffers':VLAY},primitive=prim,depth_stencil=dp,fragment={'module':m,'entry_point':'fd','targets':[]})
        ma=shader(AOPASS); ab={'src_factor':'one','dst_factor':'one','operation':'add'}
        s.pa=d.create_render_pipeline(layout='auto',vertex={'module':ma,'entry_point':'vs'},primitive={'topology':'triangle-list'},fragment={'module':ma,'entry_point':'fs','targets':[{'format':'rgba16float','blend':{'color':ab,'alpha':ab}}]})
        mr=shader(RESOLVE); s.pr=d.create_render_pipeline(layout='auto',vertex={'module':mr,'entry_point':'vs'},primitive={'topology':'triangle-list'},fragment={'module':mr,'entry_point':'fs','targets':[{'format':'rgba16float'},{'format':'rgba16float'},{'format':'rgba32float'}]})
        s.cmp=d.create_sampler(compare='less-equal',mag_filter='linear',min_filter='linear')
    def _ub(s,vp,R,k): return buf(np.frombuffer(m4(vp)+m4(R)+np.asarray(k,np.float32).tobytes(),np.uint8),BU.UNIFORM)
    def _bg(s,ub): return device().create_bind_group(layout=s.bgl,entries=[{'binding':0,'resource':{'buffer':ub,'offset':0,'size':ub.size}},{'binding':1,'resource':s.smp},{'binding':2,'resource':s.tA},{'binding':3,'resource':s.tN}])
    def bake(s,mesh,x0,x1,y0,y1,w,h,R=None,ss=4,ao=96,nscale=1.0,bias=None):
        """mesh dict: v (N,16) f32 [pos3 nrm3 uv2 layer tint3 par4(trans,rough,underside mult,id)], idx (M,) u32.  Looks down -Z of (R @ mesh).
        returns albedo (h,w,3 linear) alpha normal(h,w,3) ao trans rough z id"""
        d=device(); v=mesh['v'].astype(np.float32); idx=mesh['idx'].astype(np.uint32).ravel(); R4=np.eye(4);
        if R is not None: R4[:3,:3]=np.asarray(R)[:3,:3]
        P=v[:,:3]@R4[:3,:3].T; z0,z1=P[:,2].min()-1e-3,P[:,2].max()+1e-3
        while max(w,h)*ss>8192 and ss>1: ss-=1
        W,Hh=w*ss,h*ss; vb=buf(v,BU.VERTEX); ib=buf(idx,BU.INDEX); vp=ortho(x0,x1,y0,y1,-z1,-z0)
        RT=TU.RENDER_ATTACHMENT|TU.TEXTURE_BINDING|TU.COPY_SRC
        ta,tn,tm=tex((W,Hh),'rgba16float',RT),tex((W,Hh),'rgba16float',RT),tex((W,Hh),'rgba32float',RT); td=tex((W,Hh),'depth32float',RT); to=tex((W,Hh),'rgba16float',RT)
        bg=s._bg(s._ub(vp,R4,(nscale,0,0,0))); e=d.create_command_encoder()
        ca=lambda t,op='clear':{'view':t.create_view(),'load_op':op,'store_op':'store','clear_value':(0,0,0,0)}
        r=e.begin_render_pass(color_attachments=[ca(ta),ca(tn),ca(tm)],depth_stencil_attachment={'view':td.create_view(),'depth_load_op':'clear','depth_store_op':'store','depth_clear_value':1.0})
        r.set_pipeline(s.p); r.set_bind_group(0,bg); r.set_vertex_buffer(0,vb); r.set_index_buffer(ib,'uint32'); r.draw_indexed(len(idx)); r.end()
        r=e.begin_render_pass(color_attachments=[ca(to)]); r.end(); d.queue.submit([e.finish()])
        if ao:
            c=(P.min(0)+P.max(0))/2; rad=np.linalg.norm(P-c,axis=1).max()+1e-3; S=2048; bias=bias or rad*0.004
            tds=tex((S,S),'depth32float',RT)
            for k,dr in enumerate(sphere_dirs(ao,0.3)):
                if dr[2]<-0.35: continue
                L=look(c+dr*rad*2,c,(0,1,0) if abs(dr[1])<.95 else (1,0,0)); O=ortho(-rad,rad,-rad,rad,0.5*rad,3.5*rad)
                e=d.create_command_encoder(); r=e.begin_render_pass(color_attachments=[],depth_stencil_attachment={'view':tds.create_view(),'depth_load_op':'clear','depth_store_op':'store','depth_clear_value':1.0})
                r.set_pipeline(s.pd); r.set_bind_group(0,s._bg(s._ub(O,L@R4,(0,0,0,0)))); r.set_vertex_buffer(0,vb); r.set_index_buffer(ib,'uint32'); r.draw_indexed(len(idx)); r.end()
                ub=buf(np.frombuffer(m4(L)+m4(O)+np.array([x0,y1,(x1-x0)/W,(y1-y0)/Hh,dr[0],dr[1],dr[2],bias],np.float32).tobytes(),np.uint8),BU.UNIFORM)
                bga=d.create_bind_group(layout=s.pa.get_bind_group_layout(0),entries=[{'binding':0,'resource':{'buffer':ub,'offset':0,'size':ub.size}},{'binding':1,'resource':tn.create_view()},{'binding':2,'resource':tm.create_view()},{'binding':3,'resource':tds.create_view()},{'binding':4,'resource':s.cmp}])
                r=e.begin_render_pass(color_attachments=[ca(to,'load')]); r.set_pipeline(s.pa); r.set_bind_group(0,bga); r.draw(3); r.end(); d.queue.submit([e.finish()])
        ra,rn,rm=tex((w,h),'rgba16float',RT),tex((w,h),'rgba16float',RT),tex((w,h),'rgba32float',RT); ub=buf(np.array([ss,0,0,0],np.uint32),BU.UNIFORM)
        bgr=d.create_bind_group(layout=s.pr.get_bind_group_layout(0),entries=[{'binding':i,'resource':t.create_view()} for i,t in enumerate((ta,tn,tm,to))]+[{'binding':4,'resource':{'buffer':ub,'offset':0,'size':16}}])
        e=d.create_command_encoder(); r=e.begin_render_pass(color_attachments=[ca(ra),ca(rn),ca(rm)]); r.set_pipeline(s.pr); r.set_bind_group(0,bgr); r.draw(3); r.end(); d.queue.submit([e.finish()])
        A=readback(ra,'rgba16float',w,h).astype(np.float32); N=readback(rn,'rgba16float',w,h).astype(np.float32); M=readback(rm,'rgba32float',w,h)
        return dict(albedo=A[...,:3],alpha=A[...,3],normal=N[...,:3],ao=N[...,3],trans=M[...,0],rough=M[...,1],z=M[...,2],id=M[...,3])

# ------------------------------------------------------------------ preview renderer (consumes shipped files)
FMT_SRGB={'bc7-rgba-unorm-srgb','bc7-rgba-unorm','bc5-rg-unorm'}
_texcache={}
def load_gtex(path):
    if path in _texcache: return _texcache[path]
    meta,arr=read_gbin(path); out={}
    for k,m in meta['maps'].items():
        t=tex((m['width'],m['height']),m['format'],TU.TEXTURE_BINDING|TU.COPY_DST,mips=m['mips'])
        for i in range(m['mips']):
            w=max(4,m['width']>>i); h=max(4,m['height']>>i)
            device().queue.write_texture({'texture':t,'mip_level':i,'origin':(0,0,0)},arr[f'{k}.{i}'].tobytes(),{'offset':0,'bytes_per_row':(w//4)*16,'rows_per_image':h//4},(w,h,1))
        out[k]=t.create_view()
    out['meta']=meta; _texcache[path]=out; return out
def solid(rgba,srgb=False):
    t=tex((1,1),'rgba8unorm-srgb' if srgb else 'rgba8unorm',TU.TEXTURE_BINDING|TU.COPY_DST)
    device().queue.write_texture({'texture':t,'mip_level':0,'origin':(0,0,0)},bytes(rgba),{'offset':0,'bytes_per_row':4,'rows_per_image':1},(1,1,1)); return t.create_view()
SCENE=COTAN+'''
struct F{vp:mat4x4f,sv:mat4x4f,eye:vec4f,sun:vec4f,sunc:vec4f,up:vec4f,hor:vec4f,gnd:vec4f,k:vec4f}; // k: time, windStrength, exposure, mode
struct I{m0:vec4f,tint:vec4f}; // x,y,z,yaw ; tint rgb, scale
struct M{base:vec4f,p:vec4f}; // p: rough, metal, normalScale, kind(0 opaque,1 mask foliage,2 mask other)
@group(0) @binding(0) var<uniform> f:F; @group(0) @binding(1) var<storage,read> inst:array<I>; @group(0) @binding(2) var tsh:texture_depth_2d; @group(0) @binding(3) var ssh:sampler_comparison; @group(0) @binding(4) var smp:sampler;
@group(1) @binding(0) var<uniform> m:M; @group(1) @binding(1) var tA:texture_2d<f32>; @group(1) @binding(2) var tN:texture_2d<f32>; @group(1) @binding(3) var tO:texture_2d<f32>;
struct VI{@location(0) p:vec3f,@location(1) n:vec4f,@location(2) uv:vec2f,@location(3) c:vec4f,@builtin(instance_index) i:u32};
struct VO{@builtin(position) pos:vec4f,@location(0) p:vec3f,@location(1) n:vec3f,@location(2) uv:vec2f,@location(3) c:vec4f,@location(4) t:vec3f};
fn wind(p0:vec3f,o:vec3f,c:vec4f,H:f32)->vec3f{ let W=f.k.y; if(W<=0.){return p0;} let t=f.k.x; let ph=dot(o.xz,vec2f(.13,.17)); let d=normalize(vec3f(.8,0,.35)); var p=p0;
  let gust=.55+.45*sin(t*.37+ph)+.25*sin(t*.9+ph*2.1); p+=d*(W*gust*c.r*c.r*.35); let bp=c.g*6.2832; p+=vec3f(sin(t*1.7+bp+ph),.6*sin(t*2.3+bp*1.7),cos(t*1.5+bp))*(W*c.r*.06);
  p+=vec3f(sin(t*7.1+p.x*5.+bp),sin(t*8.3+p.z*5.),cos(t*6.7+p.y*5.))*(W*c.b*.012); return p; }
fn xf(v:VI)->VO{ let q=inst[v.i]; let a=q.m0.w; let s=q.tint.w; let C=cos(a); let S=sin(a); var o:VO; var p=v.p*s; p=vec3f(C*p.x+S*p.z,p.y,-S*p.x+C*p.z)+q.m0.xyz; p=wind(p,q.m0.xyz,v.c,1.);
  let n=v.n.xyz; o.n=vec3f(C*n.x+S*n.z,n.y,-S*n.x+C*n.z); o.p=p; o.uv=v.uv; o.c=v.c; o.t=q.tint.rgb; return o; }
@vertex fn vs(v:VI)->VO{ var o=xf(v); o.pos=f.vp*vec4f(o.p,1); return o; }
@vertex fn vsh(v:VI)->VO{ var o=xf(v); o.pos=f.sv*vec4f(o.p,1); return o; }
@fragment fn fsh(i:VO){ if(m.p.w>.5){ if(textureSample(tA,smp,i.uv).a*m.base.a<.5){discard;} } }
fn shadow(p:vec3f,n:vec3f)->f32{ let q=f.sv*vec4f(p+n*.04,1); let uv=vec2f(q.x*.5+.5,.5-q.y*.5); if(any(uv<vec2f(0))||any(uv>vec2f(1))){return 1.;} var s=0.; let r=1.6/f32(textureDimensions(tsh).x);
  for(var x=-1;x<=1;x++){for(var y=-1;y<=1;y++){ s+=textureSampleCompareLevel(tsh,ssh,uv+vec2f(f32(x),f32(y))*r,q.z-.0006); }} return s/9.; }
fn sky(d:vec3f)->vec3f{ let h=clamp(d.y,-1.,1.); let a=mix(f.hor.rgb,f.up.rgb,pow(clamp(h,0.,1.),.55)); return mix(a,f.gnd.rgb,smoothstep(0.,-.25,h)); }
fn amb(n:vec3f)->vec3f{ return mix(mix(f.gnd.rgb,f.hor.rgb,smoothstep(-1.,.1,n.y)),f.up.rgb,smoothstep(-.1,1.,n.y)*.75); }
/** the renderer greys the green of leaves (lighting.wgsl leafTone), blossom keeps its colour */
fn leafTone(a:vec3f)->vec3f{ let l=dot(a,vec3f(.2126,.7152,.0722)); return mix(a,mix(vec3f(l),a,.56),clamp((a.g-max(a.r,a.b))/max(a.g,1e-4)*4.,0.,1.)); }
const CLOUD=.55; // share of the open sky light that the light volume of the game still has inside a crown
fn shade(alb0:vec3f,n:vec3f,ao:f32,ro:f32,tr:f32,foliage:bool,p:vec3f,al:f32)->vec4f{ // same lobes as the game (src/gfx/shaders/brdf.wgsl shade(), lighting.wgsl, lights.wgsl leafLight()): sunc = illuminance, amb = irradiance / pi
  var alb=alb0; if(foliage){alb=leafTone(alb0);} let V=normalize(f.eye.xyz-p); let L=f.sun.xyz; let ndl=dot(n,L); let nl=clamp(ndl,0.,1.); let sh=shadow(p,L*.6+n*.2);
  let H=normalize(V+L); let nh=clamp(dot(n,H),0.,1.); let vh=clamp(dot(V,H),0.,1.); let nv=max(dot(n,V),.02); let r2=max(ro,select(.05,.45,foliage)); let a=clamp(r2*r2+.0022,.002,1.); let a2=a*a; let dn=(nh*a2-nh)*nh+1.; let D=a2/(3.1416*dn*dn+1e-7);
  let nq=nl+1e-4; let G=.5/max(nq*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nq*nq*(1.-a2)+a2),1e-5); let fr=pow(1.-vh,5.); let f0=select(.04,.035,foliage); let sp=D*G*(f0+(1.-f0)*fr)*nl; var c=vec3f(0.);
  if(foliage){ let wrap=clamp((ndl+.35)/1.82,0.,1.); let t2=clamp((.12-ndl)/1.12,0.,1.)*(.75+.95*pow(clamp(dot(-V,L),0.,1.),4.)); c=f.sunc.rgb*sh*(alb*(vec3f(wrap)+vec3f(1.12,1.25,.42)*t2*tr)/3.1416+sp); } else { c=f.sunc.rgb*sh*smoothstep(0.,.07,nl)*(alb/3.1416*nl+sp); }
  if(foliage){ c+=alb*(amb(n)*mix(CLOUD,1.,ao)+amb(-n)*mix(CLOUD,1.,ao*.8)*vec3f(.62,.70,.30))*(.45+.55*ao); } else { let mb=max(vec3f(ao),((ao*(2.0404*alb-.3324)-4.7951*alb+.6417)*ao+2.7552*alb+.6903)*ao); c+=alb*amb(n)*mb; }
  let R=reflect(-V,n); let q=r2*vec4f(-1.,-.0275,-.572,.022)+vec4f(1.,.0425,1.04,-.04); let a4=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y; let ab=vec2f(-1.04,1.04)*a4+q.zw; let so=clamp(pow(nv+ao,exp2(-16.*r2-1.))-1.+ao,0.,1.); var env=mix(sky(R),amb(n),r2*.7)*so; if(foliage){ let Rd=normalize(mix(R,n,r2*r2*.5)); env=mix(env,sky(Rd),ao*.9*smoothstep(-.1,.5,Rd.y)); } c+=env*(select(.04,.03,foliage)*ab.x+ab.y);
  let dist=length(f.eye.xyz-p); let fog=1.-exp(-dist*f.hor.w); c=mix(c,f.hor.rgb*.9,fog); return vec4f(c,al); }
@fragment fn fs(i:VO,@builtin(front_facing) ff:bool)->@location(0) vec4f{
  var t=textureSample(tA,smp,i.uv)*m.base; var al=1.; if(m.p.w>.5){ al=clamp((t.a-.5)/max(fwidth(t.a),1e-4)+.5,0.,1.); if(al<=.004){discard;} }
  if(f.k.w>.5&&f.k.w<1.5){ return vec4f(.1,0,0,1); } // overdraw
  var n=normalize(i.n); let foliage=m.p.w>.5&&m.p.w<1.5; if(!ff){n=-n;}
  let xy=(textureSample(tN,smp,i.uv).xy*2.-1.)*m.p.z; let o=textureSample(tO,smp,i.uv); n=cotan(n,i.p,i.uv,vec3f(xy,sqrt(max(1.-dot(xy,xy),.05))));
  let alb=t.rgb*i.t; if(f.k.w>1.5&&f.k.w<2.5){return vec4f(alb*select(vec3f(1.),mix(vec3f(.86,.94,.80),vec3f(1.10,1.04,.92),i.c.g),foliage),al);} if(f.k.w>2.5&&f.k.w<3.5){return vec4f(n*.5+.5,al);} if(f.k.w>4.5){return vec4f(1.,1.,1.,al);} if(f.k.w>3.5){return vec4f(vec3f(o.r*i.c.a),al);}
  return shade(alb*select(vec3f(1.),mix(vec3f(.86,.94,.80),vec3f(1.10,1.04,.92),i.c.g),foliage),n,o.r*i.c.a,clamp(o.g*m.p.x,.08,1.),1.,foliage,i.p,al); }
struct SO{@builtin(position) pos:vec4f,@location(0) q:vec2f};
@vertex fn vsky(@builtin(vertex_index) i:u32)->SO{ var o:SO; o.q=vec2f(f32(i32(i&1u)*4-1),f32(i32(i>>1u)*4-1)); o.pos=vec4f(o.q,1,1); return o; }
struct K{r:vec4f,u:vec4f,w:vec4f}; @group(1) @binding(0) var<uniform> kk:K;
@fragment fn fsky(i:SO)->@location(0) vec4f{ if(f.k.w>.5&&f.k.w<1.5){return vec4f(0,0,0,1);} if(f.k.w>4.5){return vec4f(0,0,0,1);} if(f.k.w>1.5){return vec4f(.5,.5,.5,1);} return vec4f(sky(normalize(kk.w.xyz+kk.r.xyz*i.q.x+kk.u.xyz*i.q.y)),1); }
'''
TONE='''
@group(0) @binding(0) var t:texture_2d<f32>; @group(0) @binding(1) var<uniform> k:vec4f; // ss, exposure, mode
@vertex fn vs(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{ return vec4f(f32(i32(i&1u)*4-1),f32(i32(i>>1u)*4-1),0,1); }
fn agx(c:vec3f)->vec3f{ // Khronos PBR neutral tone curve
  let s=.8-.04; let d=.15; let x=min(c.r,min(c.g,c.b)); let off=select(.04,x-6.25*x*x,x<.08); var q=c-off; let p=max(q.r,max(q.g,q.b)); if(p<s){return q;} let e=1.-s; let np=1.-e*e/(p+e-s); q*=np/p; let g=1.-1./(d*(p-np)+1.); return mix(q,vec3f(np),g); }
@fragment fn fs(@builtin(position) q:vec4f)->@location(0) vec4f{ let s=i32(k.x); let b=vec2i(q.xy)*s; var c=vec3f(0); for(var y=0;y<s;y++){for(var x=0;x<s;x++){ let v=textureLoad(t,b+vec2i(x,y),0).rgb; c+=select(min(v,vec3f(8.)),v,k.z>.5); }}
  c/=f32(s*s); if(k.z>.5){return vec4f(c,1);} c=agx(c*k.y); return vec4f(select(1.055*pow(c,vec3f(1./2.4))-.055,c*12.92,c<=vec3f(.0031308)),1); }
'''
class Preview:
    def __init__(s,shadow=4096):
        d=device(); s.S=shadow; s.mod=shader(SCENE.replace('@group(1) @binding(0) var<uniform> kk:K;','@group(2) @binding(0) var<uniform> kk:K;')); s.models={}; s.white=solid((255,255,255,255)); s.flat=solid((128,128,255,255)); s.orm=solid((255,255,0,128))
        b=lambda i,v,**k:{'binding':i,'visibility':v,**k}
        s.g0=d.create_bind_group_layout(entries=[b(0,3,buffer={'type':'uniform'}),b(1,1,buffer={'type':'read-only-storage'}),b(2,2,texture={'sample_type':'depth'}),b(3,2,sampler={'type':'comparison'}),b(4,2,sampler={'type':'filtering'})])
        s.g1=d.create_bind_group_layout(entries=[b(0,2,buffer={'type':'uniform'})]+[b(i,2,texture={'sample_type':'float'}) for i in(1,2,3)])
        s.g2=d.create_bind_group_layout(entries=[b(0,2,buffer={'type':'uniform'})])
        pl=d.create_pipeline_layout(bind_group_layouts=[s.g0,s.g1]); VL=[{'array_stride':12,'step_mode':'vertex','attributes':[{'format':'float32x3','offset':0,'shader_location':0}]},{'array_stride':4,'step_mode':'vertex','attributes':[{'format':'snorm8x4','offset':0,'shader_location':1}]},{'array_stride':8,'step_mode':'vertex','attributes':[{'format':'float32x2','offset':0,'shader_location':2}]},{'array_stride':4,'step_mode':'vertex','attributes':[{'format':'unorm8x4','offset':0,'shader_location':3}]}]
        ds=lambda c,w=True:{'format':'depth32float','depth_write_enabled':w,'depth_compare':c}
        s.pm=d.create_render_pipeline(layout=pl,vertex={'module':s.mod,'entry_point':'vs','buffers':VL},primitive={'topology':'triangle-list','cull_mode':'none'},depth_stencil=ds('less'),multisample={'count':4,'alpha_to_coverage_enabled':True},fragment={'module':s.mod,'entry_point':'fs','targets':[{'format':'rgba16float'}]})
        add={'src_factor':'one','dst_factor':'one','operation':'add'}
        s.po=d.create_render_pipeline(layout=pl,vertex={'module':s.mod,'entry_point':'vs','buffers':VL},primitive={'topology':'triangle-list','cull_mode':'none'},depth_stencil=ds('always',False),multisample={'count':4},fragment={'module':s.mod,'entry_point':'fs','targets':[{'format':'rgba16float','blend':{'color':add,'alpha':add}}]})
        s.ps=d.create_render_pipeline(layout=pl,vertex={'module':s.mod,'entry_point':'vsh','buffers':VL},primitive={'topology':'triangle-list','cull_mode':'none'},depth_stencil=ds('less'),fragment={'module':s.mod,'entry_point':'fsh','targets':[]})
        s.pk=d.create_render_pipeline(layout=d.create_pipeline_layout(bind_group_layouts=[s.g0,s.g1,s.g2]),vertex={'module':s.mod,'entry_point':'vsky'},primitive={'topology':'triangle-list'},depth_stencil=ds('less-equal',False),multisample={'count':4},fragment={'module':s.mod,'entry_point':'fsky','targets':[{'format':'rgba16float'}]})
        s.pt=d.create_render_pipeline(layout='auto',vertex={'module':(mt:=shader(TONE)),'entry_point':'vs'},primitive={'topology':'triangle-list'},fragment={'module':mt,'entry_point':'fs','targets':[{'format':'rgba32float'}]})
        s.smp=d.create_sampler(address_mode_u='repeat',address_mode_v='repeat',mag_filter='linear',min_filter='linear',mipmap_filter='linear',max_anisotropy=8); s.cmp=d.create_sampler(compare='less-equal',mag_filter='linear',min_filter='linear')
        s.tsh=tex((shadow,shadow),'depth32float',TU.RENDER_ATTACHMENT|TU.TEXTURE_BINDING)
        s.dummy=s._mat({'baseColor':[1,1,1,1]},{}); s.items=[]
    def _mat(s,m,t):
        kind=0 if m.get('alphaMode','opaque')=='opaque' else (1 if m.get('shading')=='foliage' else 2)
        ub=buf(np.array(list(m['baseColor'])+[m.get('roughness',1) if t else m.get('roughness',.8),m.get('metalness',0),m.get('normalScale',1),kind],np.float32),BU.UNIFORM)
        return device().create_bind_group(layout=s.g1,entries=[{'binding':0,'resource':{'buffer':ub,'offset':0,'size':32}},{'binding':1,'resource':t.get('albedo',s.white)},{'binding':2,'resource':t.get('normal',s.flat)},{'binding':3,'resource':t.get('orm',s.orm)}])
    def load(s,path):
        """-> list of model names; models are shared (vertex/index buffers + materials)"""
        return s.load_data(*read_gbin(path))
    def load_data(s,meta,arr):
        n=len(arr['pos'])//3; col=arr['col'] if 'col' in arr else np.full(n*4,255,np.uint8)
        vb=[buf(arr['pos'],BU.VERTEX),buf(arr['nrm'],BU.VERTEX),buf(arr['uv'],BU.VERTEX),buf(col,BU.VERTEX)]; ib=buf(arr['idx'],BU.INDEX)
        mats=[s._mat(m,load_gtex(os.path.join(ROOT,'public',m['set'])) if m.get('set') else {}) for m in meta['materials']]
        for md in meta['models']: s.models[md['name']]=(md,vb,ib,mats)
        return [m['name'] for m in meta['models']]
    def mesh(s,name,pos,nrm,uv,idx,mat,tex_views=None,col=None):
        """add an ad-hoc mesh (ground, figure)"""
        n=len(pos); vb=[buf(np.asarray(pos,np.float32),BU.VERTEX),buf(np.concatenate([np.clip(np.round(np.asarray(nrm)*127),-127,127),np.zeros((n,1))],1).astype(np.int8),BU.VERTEX),buf(np.asarray(uv,np.float32),BU.VERTEX),buf(np.full((n,4),(0,0,0,255),np.uint8) if col is None else col,BU.VERTEX)]
        ib=buf(np.asarray(idx,np.uint32).ravel(),BU.INDEX); m=s._mat(mat,tex_views or {}); cnt=int(np.asarray(idx).size)
        s.models[name]=({'name':name,'lods':[{'prims':[{'mat':0,'firstIndex':0,'indexCount':cnt,'baseVertex':0}],'tris':cnt//3}]},vb,ib,[m])
    def ground(s,size=200,tex_path=None,metres=2.5,color=(.35,.34,.32,1)):
        k=size/2; s.mesh('_ground',[[-k,0,-k],[k,0,-k],[k,0,k],[-k,0,k]],[[0,1,0]]*4,np.array([[0,0],[1,0],[1,1],[0,1]])*size/metres,[[0,2,1],[0,3,2]],{'baseColor':color,'roughness':.95},load_gtex(tex_path) if tex_path else None)
    def add(s,name,lod=0,pos=(0,0,0),yaw=0.,scale=1.,tint=(1,1,1)): s.items.append((name,lod,pos,yaw,scale,tint))
    def clear(s): s.items=[]
    def render(s,eye,at,size=(960,960),fov=35,ss=2,sun=(.45,.75,.5),sun_c=(3.6,3.25,2.75),up=(.42,.60,.95),hor=(.80,.86,.92),gnd=(.20,.18,.155),exposure=1.0,fog=0.0008,mode=0,wind=0.,time=0.,extent=None,centre=None,ortho_h=None,near=.05,shadow=True,linear=False):
        """mode 0 lit, 1 overdraw count (returns float layers), 2 albedo, 3 normal, 4 AO, 5 opacity (float); linear=True returns float radiance"""
        d=device(); w,h=size; W,Hh=w*ss,h*ss; RT=TU.RENDER_ATTACHMENT|TU.TEXTURE_BINDING|TU.COPY_SRC; key=(W,Hh)
        if getattr(s,'_rk',None)!=key: s._rk=key; s.tc=tex((W,Hh),'rgba16float',TU.RENDER_ATTACHMENT,samples=4); s.tr=tex((W,Hh),'rgba16float',RT); s.td=tex((W,Hh),'depth32float',TU.RENDER_ATTACHMENT,samples=4)
        out=tex((w,h),'rgba32float',RT); sun=np.asarray(sun,float); sun/=np.linalg.norm(sun)
        pts=np.array([i[2] for i in s.items if i[0]!='_ground'] or [(0,0,0)],float); c=np.asarray(centre,float) if centre is not None else pts.mean(0)+[0,4,0]; E=extent or (np.linalg.norm(pts-pts.mean(0),axis=1).max()+16)
        sv=ortho(-E,E,-E,E,0,4*E)@look(c+sun*2*E,c,(0,1,0) if abs(sun[1])<.98 else (1,0,0)); V=look(eye,at); far=4000.
        P=persp(fov,w/h,near,far) if not ortho_h else ortho(-ortho_h*w/h/2,ortho_h*w/h/2,-ortho_h/2,ortho_h/2,near,far)
        F=m4(P@V)+m4(sv)+np.array([*eye,1,*sun,0,*sun_c,0,*up,0,*hor,fog,*gnd,0,time,wind,exposure,mode],np.float32).tobytes()
        fb=buf(np.frombuffer(F,np.uint8),BU.UNIFORM); ib=buf(np.array([[*i[2],i[3],*i[5],i[4]] for i in s.items] or [[0]*8],np.float32),BU.STORAGE)
        td2=s.tsh.create_view(); ph=getattr(s,'_ph',None) or tex((4,4),'depth32float',TU.TEXTURE_BINDING|TU.RENDER_ATTACHMENT); s._ph=ph
        bg=lambda t:d.create_bind_group(layout=s.g0,entries=[{'binding':0,'resource':{'buffer':fb,'offset':0,'size':fb.size}},{'binding':1,'resource':{'buffer':ib,'offset':0,'size':ib.size}},{'binding':2,'resource':t},{'binding':3,'resource':s.cmp},{'binding':4,'resource':s.smp}])
        def draw(r):
            for k,it in enumerate(s.items):
                md,vb,ixb,mats=s.models[it[0]]
                if mode==1 and it[0]=='_ground': continue
                for q in range(4): r.set_vertex_buffer(q,vb[q])
                r.set_index_buffer(ixb,'uint32')
                for p in md['lods'][min(it[1],len(md['lods'])-1)]['prims']: r.set_bind_group(1,mats[p['mat']]); r.draw_indexed(p['indexCount'],1,p['firstIndex'],p['baseVertex'],k)
        e=d.create_command_encoder(); r=e.begin_render_pass(color_attachments=[],depth_stencil_attachment={'view':td2,'depth_load_op':'clear','depth_store_op':'store','depth_clear_value':1.0})
        r.set_pipeline(s.ps); r.set_bind_group(0,bg(ph.create_view()));
        if mode==0 and shadow: draw(r)
        r.end(); r=e.begin_render_pass(color_attachments=[{'view':s.tc.create_view(),'resolve_target':s.tr.create_view(),'load_op':'clear','store_op':'discard','clear_value':(0,0,0,1)}],depth_stencil_attachment={'view':s.td.create_view(),'depth_load_op':'clear','depth_store_op':'discard','depth_clear_value':1.0})
        r.set_bind_group(0,bg(td2)); r.set_pipeline(s.po if mode==1 else s.pm); draw(r)
        if hasattr(s,'extra'): s.extra(r)
        if mode!=1:
            f=V[2,:3]*-1; t=math.tan(math.radians(fov)/2); K=np.array([*(V[0,:3]*t*w/h),0,*(V[1,:3]*t),0,*f,0],np.float32); kb=buf(K,BU.UNIFORM)
            r.set_pipeline(s.pk); r.set_bind_group(0,bg(td2)); r.set_bind_group(1,s.dummy); r.set_bind_group(2,d.create_bind_group(layout=s.g2,entries=[{'binding':0,'resource':{'buffer':kb,'offset':0,'size':48}}])); r.draw(3)
        r.end(); kb=buf(np.array([ss,exposure,1. if mode in(1,5) or linear else 0.,0],np.float32),BU.UNIFORM)
        r=e.begin_render_pass(color_attachments=[{'view':out.create_view(),'load_op':'clear','store_op':'store','clear_value':(0,0,0,1)}]); r.set_pipeline(s.pt)
        r.set_bind_group(0,d.create_bind_group(layout=s.pt.get_bind_group_layout(0),entries=[{'binding':0,'resource':s.tr.create_view()},{'binding':1,'resource':{'buffer':kb,'offset':0,'size':16}}])); r.draw(3); r.end(); d.queue.submit([e.finish()])
        a=readback(out,'rgba32float',w,h)
        return a[...,0]/.1 if mode==1 else a[...,0] if mode==5 else a[...,:3] if linear else (np.clip(a[...,:3],0,1)*255+.5).astype(np.uint8)
def save(img,path):
    from PIL import Image; os.makedirs(os.path.dirname(os.path.abspath(path)),exist_ok=True); Image.fromarray(img).save(path,quality=92)
