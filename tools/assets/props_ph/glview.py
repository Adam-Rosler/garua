"""Headless GL (EGL) look-dev renderer used to inspect sources and SHIPPED data quickly.  Metallic/roughness GGX, image based light (CC0 studio HDRI, look-dev only),
key light with PCF shadow map, derivative TBN exactly like the runtime (no stored tangents), ground grid 0.1 m / 1 m, 1.75 m human silhouette."""
import os, sys, numpy as np, cv2, moderngl, math, urllib.request
os.environ.setdefault('OPENCV_IO_ENABLE_OPENEXR','1')
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../../..')); HD=f'{ROOT}/assets_src/props_ph/_index/studio.hdr'
def _hdri():
    if not os.path.exists(HD):
        r=urllib.request.Request('https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/studio_small_09_1k.hdr',headers={'User-Agent':'asset-pipeline/1.0'})
        open(HD,'wb').write(urllib.request.urlopen(r,timeout=60).read())
    return cv2.cvtColor(cv2.imread(HD,cv2.IMREAD_UNCHANGED),cv2.COLOR_BGR2RGB).astype(np.float32)
VS='''#version 330
in vec3 p; in vec3 n; in vec2 t; in vec4 c; uniform mat4 VP; uniform mat4 SM; uniform mat4 M; out vec3 P; out vec3 N; out vec2 T; out vec4 S; out vec4 C;
void main(){ vec4 w=M*vec4(p,1); P=w.xyz; N=mat3(M)*n; T=t; C=c; S=SM*w; gl_Position=VP*w; }'''
FS='''#version 330
in vec3 P; in vec3 N; in vec2 T; in vec4 S; in vec4 C; out vec4 O;
uniform sampler2D tA,tN,tR,tE; uniform sampler2D env; uniform sampler2DShadow sh; uniform vec3 cam; uniform vec3 L; uniform vec4 base; uniform vec3 emis; uniform float rough,metal,nscale,cutoff; uniform int amode,flags,mode; uniform float envI;
vec3 E(vec3 d,float l){ vec2 u=vec2(atan(d.x,-d.z)/6.2831853+.5, acos(clamp(d.y,-1.,1.))/3.14159265); return textureLod(env,u,l).rgb; }
float shadow(){ vec3 s=S.xyz/S.w*.5+.5; if(any(lessThan(s.xy,vec2(0)))||any(greaterThan(s.xy,vec2(1)))) return 1.; float a=0.; vec2 px=1./vec2(textureSize(sh,0)); for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++) a+=texture(sh,vec3(s.xy+vec2(i,j)*px*1.6,s.z-.0012)); return a/25.; }
void main(){
 vec4 a=((flags&1)!=0)?texture(tA,T):vec4(1); a.rgb=pow(a.rgb,vec3(2.2)); a*=base; vec3 orm=((flags&4)!=0)?texture(tR,T).rgb:vec3(1); float r=clamp(orm.g*rough,.05,1.), m=clamp(orm.b*metal,0.,1.), ao=orm.r*C.a; bool fol=(flags&64)!=0, gl=(flags&128)!=0; a.rgb*=fol?mix(vec3(.86,.94,.80),vec3(1.10,1.04,.92),C.g):C.rgb*C.rgb;
 if(amode==1&&a.a<cutoff) discard;
 vec3 n=normalize(N); vec3 V=normalize(cam-P); vec3 gn=normalize(cross(dFdx(P),dFdy(P))); if(!gl_FrontFacing) n=-n;
 if((flags&2)!=0){ vec2 q=texture(tN,T).xy*2.-1.; q*=nscale; vec3 dp1=dFdx(P),dp2=dFdy(P); vec2 du1=dFdx(T),du2=dFdy(T); vec3 dp2p=cross(dp2,n),dp1p=cross(n,dp1); vec3 Tt=dp2p*du1.x+dp1p*du2.x, Bb=dp2p*du1.y+dp1p*du2.y; float im=inversesqrt(max(max(dot(Tt,Tt),dot(Bb,Bb)),1e-20));
   n=normalize(Tt*im*q.x - Bb*im*q.y + n*sqrt(max(0.,1.-dot(q,q)))); }
 float nv=max(dot(n,V),1e-3); vec3 F0=mix(vec3(.04),a.rgb,m), dc=a.rgb*(1.-m);
 vec3 R=reflect(-V,n); vec3 irr=E(n,8.); vec3 sp=E(R,r*7.); vec2 ab=vec2(-1.04,1.04)*(min(pow(1.-r,2.)*1.,exp2(-9.28*nv))*(1.-r)+ .0425*(1.-r)+0.)+vec2(1.-r*.0275-.0,0.); 
 vec4 c0=vec4(-1,-.0275,-.572,.022),c1=vec4(1,.0425,1.04,-.04); vec4 rr=r*c0+c1; float a004=min(rr.x*rr.x,exp2(-9.28*nv))*rr.x+rr.y; ab=vec2(-1.04,1.04)*a004+rr.zw; vec3 col=(dc*irr*ao+sp*(F0*ab.x+ab.y)*mix(ao,1.,.3))*envI;
 vec3 H=normalize(L+V); float nl=max(dot(n,L),0.),nh=max(dot(n,H),0.),vh=max(dot(V,H),0.); float al=r*r,a2=al*al; float D=a2/(3.14159*pow(nh*nh*(a2-1.)+1.,2.)); float k=(r+1.)*(r+1.)/8.; float G=1./((nl*(1.-k)+k)*(nv*(1.-k)+k))*.25; vec3 F=F0+(1.-F0)*pow(1.-vh,5.);
 float s=((flags&16)!=0)?1.:shadow(); col+=(dc/3.14159+D*G*F)*nl*s*vec3(3.3,3.1,2.8); if(fol) col+=dc/3.14159*max(-dot(n,L),0.)*.55*s*vec3(3.3,3.1,2.8)*vec3(1.1,1.15,.55)+dc*E(-n,8.)*.25*ao*envI; float gA=a.a; if(gl){ vec3 fr=F0*ab.x+ab.y; gA=clamp(a.a+(1.-a.a)*fr.g*1.5,0.,1.); col=(sp*fr*envI+D*G*F*nl*s*3.+a.rgb*irr*a.a*.45*envI)/max(gA,.02); }
 vec3 e=emis; if((flags&8)!=0) e*=pow(texture(tE,T).rgb,vec3(2.2)); col+=e;
 float A=gl?gA:((amode==2)?a.a:1.);
 if(mode==1) col=n*.5+.5; if(mode==2) col=pow(a.rgb,vec3(1.)); if(mode==3) col=vec3(gl_FrontFacing?0.7:0.,gl_FrontFacing?.7:.1,gl_FrontFacing?.7:.9)*(.3+.7*nv); if(mode==4) col=orm; if(mode==5) {col=vec3(.02);}
 if((flags&32)!=0){ vec2 g=P.xz; vec2 f1=abs(fract(g*10.-.5)-.5)/fwidth(g*10.), f2=abs(fract(g-.5)-.5)/fwidth(g); float l1=1.-min(min(f1.x,f1.y),1.), l2=1.-min(min(f2.x,f2.y)*.6,1.); float d=length(P-cam); col=vec3(.36)*(.35+.65*s)*1.; float w=max(fwidth(g.x),fwidth(g.y)); col*=1.-.22*l1*smoothstep(.02,.004,w); col=mix(col,vec3(.12,.2,.35),l2*.7); A=1.; }
 if(mode==0||mode==5||(flags&32)!=0){ col*=.95; col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14); col=pow(clamp(col,0.,1.),vec3(1./2.2)); }
 O=vec4(col,A); }'''
VSS='''#version 330
in vec3 p; in vec2 t; uniform mat4 SM; uniform mat4 M; out vec2 T; void main(){ T=t; gl_Position=SM*M*vec4(p,1);} '''
FSS='''#version 330
in vec2 T; uniform sampler2D tA; uniform float cutoff; uniform int amode; void main(){ if(amode==1&&texture(tA,T).a<cutoff) discard; }'''
def look(eye,at,up=(0,1,0)):
    eye,at,up=map(lambda v:np.array(v,float),(eye,at,up)); f=at-eye; f/=np.linalg.norm(f); s=np.cross(f,up); s/=np.linalg.norm(s); u=np.cross(s,f); M=np.eye(4); M[0,:3]=s; M[1,:3]=u; M[2,:3]=-f; M[:3,3]=-M[:3,:3]@eye; return M
def persp(fov,asp,n,f): t=1/math.tan(math.radians(fov)/2); return np.array([[t/asp,0,0,0],[0,t,0,0],[0,0,(f+n)/(n-f),2*f*n/(n-f)],[0,0,-1,0]],float)
def ortho(r,n,f): return np.array([[1/r,0,0,0],[0,1/r,0,0],[0,0,-2/(f-n),-(f+n)/(f-n)],[0,0,0,1]],float)
def human(h=1.75):
    """flat human silhouette (front view, faces +Z) as a thin mesh"""
    from shapely.geometry import Polygon, Point, LineString
    from shapely.ops import unary_union
    P=[Point(0,1.62).buffer(.1).intersection(Polygon([(-.085,1.5),(.085,1.5),(.085,1.75),(-.085,1.75)])).union(Point(0,1.64).buffer(.085)),Polygon([(-.05,1.45),(.05,1.45),(.05,1.56),(-.05,1.56)]),
       Polygon([(-.2,1.43),(.2,1.43),(.16,1.12),(.15,1.02),(.17,.88),(-.17,.88),(-.15,1.02),(-.16,1.12)]).buffer(.025),LineString([(-.2,1.4),(-.26,1.1),(-.27,.85)]).buffer(.042),LineString([(.2,1.4),(.26,1.1),(.27,.85)]).buffer(.042),
       LineString([(-.09,.9),(-.1,.48),(-.1,.06)]).buffer(.07),LineString([(.09,.9),(.1,.48),(.1,.06)]).buffer(.07),Polygon([(-.17,0),(-.05,0),(-.05,.07),(-.14,.08)]),Polygon([(.17,0),(.05,0),(.05,.07),(.14,.08)])]
    g=unary_union(P); import mapbox_earcut as ec
    ext=np.array(g.exterior.coords)[:-1]; rings=[ext]+[np.array(i.coords)[:-1] for i in g.interiors]; v=np.concatenate(rings); e=np.cumsum([len(r) for r in rings]).astype(np.uint32); t=ec.triangulate_float64(v,e).reshape(-1,3)
    v=v*h/1.75; pos=np.c_[v,np.zeros(len(v))]; return pos,np.tile([0,0,1.],(len(v),1)),np.zeros((len(v),2)),t.astype(np.int64)
_GL=None
def gl():
    """one GL context per process (moderngl does not switch between standalone contexts by itself)"""
    global _GL
    if _GL is None: _GL=moderngl.create_standalone_context(backend='egl')
    return _GL
class View:
    def __init__(s,w=512,h=512,ss=2,shadow=2048):
        s.w,s.h,s.ss=w,h,ss; c=s.c=gl(); s.p=c.program(vertex_shader=VS,fragment_shader=FS); s.ps=c.program(vertex_shader=VSS,fragment_shader=FSS)
        e=_hdri(); e=np.minimum(e,60); e=cv2.resize(e,(1024,512),interpolation=cv2.INTER_AREA); s.env=c.texture((1024,512),3,e.astype('f4').tobytes(),dtype='f4'); s.env.build_mipmaps(); s.env.filter=(moderngl.LINEAR_MIPMAP_LINEAR,moderngl.LINEAR); s.env.repeat_y=False
        s.sm=c.depth_texture((shadow,shadow)); s.sm.compare_func='<='; s.sm.filter=(moderngl.LINEAR,moderngl.LINEAR); s.sf=c.framebuffer(depth_attachment=s.sm)
        s.fb=None; s._fb(w,h); s.T={}; s.white=c.texture((1,1),4,b'\xff'*4)
        q=np.array([[-200,0,-200],[200,0,-200],[200,0,200],[-200,0,200]],float); s.ground=s.mesh(q,np.tile([0,1.,0],(4,1)),np.zeros((4,2)),np.array([[0,2,1],[0,3,2]])); s.hum=s.mesh(*human())
    def _fb(s,w,h):
        if s.fb is not None and s.fbs==(w,h,s.ss): return
        W,H=w*s.ss,h*s.ss; c=s.c; s.msc=c.renderbuffer((W,H),4,samples=4,dtype='f2'); s.msd=c.depth_renderbuffer((W,H),samples=4); s.fb=c.framebuffer([s.msc],s.msd); s.rt=c.texture((W,H),4,dtype='f2'); s.rf=c.framebuffer([s.rt]); s.fbs=(w,h,s.ss); s.w,s.h=w,h
    def mesh(s,pos,nrm,uv,idx,col=None):
        c=s.c; v=np.concatenate([np.asarray(pos,'f4'),np.asarray(nrm,'f4'),np.asarray(uv,'f4'),np.ones((len(pos),4),'f4') if col is None else np.asarray(col,'f4')],1).astype('f4'); b=c.buffer(v.tobytes()); i=c.buffer(np.asarray(idx,'u4').tobytes())
        return dict(vao=c.vertex_array(s.p,[(b,'3f 3f 2f 4f','p','n','t','c')],i),svao=c.vertex_array(s.ps,[(b,'3f 12x 2f 16x','p','t')],i),buf=(b,i))
    def free(s,m): m['vao'].release(); m['svao'].release(); [b.release() for b in m['buf']]
    def tex(s,key,arr=None):
        if key is None and arr is None: return None
        if key in s.T: return s.T[key]
        a=arr if arr is not None else loadimg(key)
        if a is None: return None
        a=a if a.ndim==3 else a[...,None]; f=a.dtype.kind=='f'; a=a.astype(np.float16) if f else a; t=s.c.texture((a.shape[1],a.shape[0]),a.shape[2],np.ascontiguousarray(a).tobytes(),dtype='f2' if f else 'f1'); t.build_mipmaps(); t.anisotropy=8.; t.filter=(moderngl.LINEAR_MIPMAP_LINEAR,moderngl.LINEAR)
        if a.shape[2]==1: t.swizzle='RRR1'
        s.T[key]=t; return t
    def cleartex(s):
        for t in s.T.values(): t.release()
        s.T={}
    def render(s,items,eye,at,fov=28,ground=0.0,humans=(),mode=0,L=(.45,.8,.55),radius=None,envI=1.,bg=(.30,.31,.33),size=None,ortho_r=None,near=None,alpha=False):
        """items: [(mesh, mat dict{albedo,normal,arm,emissive: texture objs|None, base, rough, metal, emis, alphaMode, cutoff, normalScale}, M|None)]"""
        c=s.c; 
        if size: s._fb(*size)
        L=np.array(L,float); L/=np.linalg.norm(L); at=np.array(at,float); eye=np.array(eye,float); d=np.linalg.norm(eye-at); R=radius or d*math.tan(math.radians(fov)/2)*1.6
        SM=ortho(R,.01,R*8)@look(at+L*R*4,at,(0,1,0) if abs(L[1])<.95 else (0,0,1)); nr=near or max(d*.02,.002); VP=(ortho(ortho_r,.001,d*4) if ortho_r else persp(fov,s.w/s.h,nr,d*60+50))@look(eye,at)
        its=[(m,mt,np.eye(4) if M is None else M) for m,mt,M in items]; hm=dict(base=(.05,.09,.16,1),rough=.9,metal=0); 
        for h in humans: M=np.eye(4); M[:3,3]=h[:3]; a=h[3] if len(h)>3 else 0; M[0,0]=M[2,2]=math.cos(a); M[0,2]=math.sin(a); M[2,0]=-math.sin(a); its.append((s.hum,hm,M))
        c.enable(moderngl.DEPTH_TEST); c.disable(moderngl.CULL_FACE); s.sf.use(); s.sf.clear(depth=1.); s.ps['SM'].write(SM.T.astype('f4').tobytes())
        for m,mt,M in its:
            if mt.get('alphaMode')=='blend': continue
            s.ps['M'].write(M.T.astype('f4').tobytes()); am=1 if mt.get('alphaMode')=='mask' else 0; s.ps['amode'].value=am; s.ps['cutoff'].value=mt.get('cutoff',.5)
            if am and mt.get('albedo'): mt['albedo'].use(0); s.ps['tA'].value=0
            m['svao'].render()
        s.fb.use(); s.fb.clear(*[pow(b,1) for b in bg],0. if alpha else 1.,depth=1.); p=s.p
        def st(k,v):
            if k in p: p[k].value=v
        for k,v in dict(VP=VP,SM=SM).items(): p[k].write(v.T.astype('f4').tobytes())
        s.env.use(6); st('env',6); s.sm.use(7); st('sh',7); st('cam',tuple(eye)); st('L',tuple(L)); st('envI',envI); st('mode',mode)
        def draw(m,mt,M,extra=0):
            fl=extra|(64 if mt.get('foliage') else 0)|(128 if mt.get('glass') else 0)
            for b,(k,u) in enumerate((('albedo','tA'),('normal','tN'),('arm','tR'),('emissive','tE'))):
                t=mt.get(k); 
                if t is not None: t.use(b); fl|=1<<b
                st(u,b)
            p['M'].write(M.T.astype('f4').tobytes()); st('flags',fl); st('base',tuple(mt.get('base',(1,1,1,1)))); st('rough',float(mt.get('rough',1))); st('metal',float(mt.get('metal',0))); st('emis',tuple(mt.get('emis',(0,0,0)))); st('nscale',float(mt.get('normalScale',1))); st('cutoff',float(mt.get('cutoff',.5)))
            st('amode',{'opaque':0,'mask':1,'blend':2}[mt.get('alphaMode','opaque')]); (c.enable if mt.get('cull') else c.disable)(moderngl.CULL_FACE); m['vao'].render()
        if ground is not None: M=np.eye(4); M[1,3]=ground; st('mode',0); draw(s.ground,dict(base=(.4,.4,.4,1),rough=.9),M,32); st('mode',mode)
        for m,mt,M in its:
            if mt.get('alphaMode')!='blend': draw(m,mt,M)
        c.enable(moderngl.BLEND); c.blend_func=(moderngl.SRC_ALPHA,moderngl.ONE_MINUS_SRC_ALPHA); s.fb.depth_mask=False
        for m,mt,M in its:
            if mt.get('alphaMode')=='blend': draw(m,mt,M)
        s.fb.depth_mask=True; c.disable(moderngl.BLEND); c.disable(moderngl.CULL_FACE); c.copy_framebuffer(s.rf,s.fb); a=np.frombuffer(s.rt.read(),'f2').reshape(s.h*s.ss,s.w*s.ss,4)[::-1,:,:4 if alpha else 3].astype('f4')
        a=cv2.resize(a,(s.w,s.h),interpolation=cv2.INTER_AREA) if s.ss>1 else a; return a if alpha else (np.clip(a,0,1)*255+.5).astype(np.uint8)
def loadimg(path,size=None):
    if path is None or not os.path.exists(path): return None
    a=cv2.imread(path,cv2.IMREAD_UNCHANGED)
    if a is None: return None
    if a.dtype==np.uint16: a=(a/257).astype(np.uint8)
    if a.dtype in(np.float32,np.float64): a=(np.clip(a,0,1)*255).astype(np.uint8)
    if a.ndim==3: a=cv2.cvtColor(a,cv2.COLOR_BGRA2RGBA if a.shape[2]==4 else cv2.COLOR_BGR2RGB)
    if size and max(a.shape[:2])>size: a=cv2.resize(a,(size,size),interpolation=cv2.INTER_AREA)
    return a
def fit(lo,hi,yaw=25,pitch=14,fov=28,asp=1.,pad=1.12,extra=None):
    """camera eye/at so that box fits.  yaw 0 looks at the +Z face"""
    lo,hi=np.array(lo,float),np.array(hi,float); at=(lo+hi)/2; y,p=math.radians(yaw),math.radians(pitch); d=np.array([math.sin(y)*math.cos(p),math.sin(p),math.cos(y)*math.cos(p)]); V=look(at+d,at); C=np.array([[x,yy,z] for x in(lo[0],hi[0]) for yy in(lo[1],hi[1]) for z in(lo[2],hi[2])])-at
    Q=C@V[:3,:3].T; t=math.tan(math.radians(fov)/2); D=max((np.abs(Q[:,1])/t+Q[:,2]).max(),(np.abs(Q[:,0])/(t*asp)+Q[:,2]).max())*pad; return at+d*D,at
