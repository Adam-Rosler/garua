"""Keeps foliage from thinning out with distance.  python leafmips.py [atlas ...] [--check]
A cut-out mip that is only scaled so that 'alpha > .5' keeps its area still loses up to a third of a feathery crown once it is sampled bilinearly and tested against a cut-off.  Here the small mips of every
leaf atlas are rebuilt from mip 0: where single leaves are smaller than a texel the coverage is dithered with blue noise, and the strength of every region (twig, bough, flower) is calibrated per mip on the GPU
until a field of randomly turned cards has exactly the opacity of the full resolution.  The roughness of every mip is widened by the spread of the leaf normals that the mip has averaged away, otherwise a
distant crown mirrors the sun like one big leaf.  Runs after bake.py; idempotent (mip 0 and the normals stay untouched)."""
import os, sys, math, numpy as np, etcpak
from gpu import *; import gpu, dither; from texview import decode; from gbin import write_gbin; from leafscan import enc; import gtex
from geom import norm
CARDS={2:10,3:18,4:40}
def cards(m,K,seed=3):
    """one row of randomly turned quads per region, all with the same texel density; returns mesh arrays, true projected area per card, cell size"""
    reg=m.reg; r=np.random.default_rng(seed); k=m.S/m.meta['pxPerMetre']; size=lambda u:((u[2]-u[0])*k,(u[3]-u[1])*k); S=1.12*max(max(size(q['uv'])) for q in reg.values()); P=[];U=[];I=[];A=[]; n=len(reg)
    for y,q in enumerate(reg.values()):
        u=q['uv']; w,h=size(u)
        for x in range(K):
            z=norm(r.normal(0,1,3)); z[2]=math.copysign(max(abs(z[2]),.2),z[2]); z=norm(z); a=norm(np.cross(z,norm(r.normal(0,1,3)))); b=np.cross(z,a); c=np.array([(x+.5-K/2)*S,(n/2-y-.5)*S,0]); o=len(P)
            for i,j in((0,0),(1,0),(1,1),(0,1)): P.append(c+a*(i-.5)*w+b*(j-.5)*h); U.append((u[0]+(u[2]-u[0])*i,u[3]+(u[1]-u[3])*j))
            I+=[[o,o+1,o+2],[o,o+2,o+3]]; A.append(w*h*abs(z[2]))
    return np.array(P),np.array(U),np.array(I),np.array(A).reshape(n,K),S
class Mips:
    def __init__(s,file):
        s.file=file; s.meta,s.arr=read_gbin(file); a=decode(file,'albedo',0); s.S=a.shape[0]; s.a0=a; s.reg=s.meta['regions']; rgb=gtex._S[a[...,:3]]; c=a[...,3].astype(np.float32)/255; w=np.maximum(c,1e-3)[...,None]; s.rgb=[rgb];s.c=[c]; C=rgb*w
        while s.rgb[-1].shape[0]>4: C,w,c=dither.half(C),dither.half(w),dither.half(c); s.rgb.append(C/w); s.c.append(c)
        s.n=len(s.c); s.lab=np.full((s.S,s.S),-1,int); s.cov=[]
        for i,q in enumerate(s.reg.values()): x0,y0,x1,y1=[int(round(v*s.S)) for v in q['uv']]; s.lab[max(0,y0-3):y1+3,max(0,x0-3):x1+3]=i; s.cov.append(float(s.c[0][y0:y1,x0:x1].mean()))
        s.cov=np.array(s.cov); s.k=np.ones((s.n,len(s.reg))); s.on=np.zeros((s.n,len(s.reg)),bool); s.on[4:]=True; m=s.lab>=0; s.t=[]
        for l,c in enumerate(s.c):           # share of the binary structure that survives in this mip
            mm=m
            for _ in range(l): mm=mm[::2,::2]
            v=c[mm] if mm.any() else c.ravel(); p=v.mean(); s.t.append(float(np.clip(1-(v.var()/max(p*(1-p),1e-4)-.30)/.30,0,1)) if l else 0.)
    def alpha(s,l):
        if l<4 and not s.on[l].any(): return s.base(l)
        k=np.where(s.lab>=0,s.k[l][s.lab],1.).astype(np.float32)
        for _ in range(l): k=dither.half(k)
        c=s.c[l]*k; t=s.t[l]; a=np.where(s.c[l]>.004,np.clip(.5+(c-(.5*(1-t)+dither.noise(*c.shape,l)*t))*(1+.6*t),0,1),0).astype(np.float32)
        if l<4: q=s.lab[(1<<l)//2::1<<l,(1<<l)//2::1<<l]; a=np.where((q>=0)&s.on[l][q],a,s.base(l))
        return a
    def base(s,l):
        if not hasattr(s,'_b'): s._b=[decode(s.file,'albedo',q)[...,3].astype(np.float32)/255 for q in range(4)]
        return s._b[l]
    def upload(s):
        u=lambda x:(np.clip(x,0,1)*255+.5).astype(np.uint8); t=tex((s.S,s.S),'rgba8unorm-srgb',TU.TEXTURE_BINDING|TU.COPY_DST,mips=s.n)
        for l in range(s.n): b=np.ascontiguousarray(np.concatenate([u(np.full(s.rgb[l].shape,.8)),u(s.alpha(l))[...,None]],2)); q=b.shape[0]; device().queue.write_texture({'texture':t,'mip_level':l,'origin':(0,0,0)},b.tobytes(),{'offset':0,'bytes_per_row':q*4,'rows_per_image':q},(q,q,1))
        return t.create_view()
    def measure(s,pv,view,l,K,M):
        """opacity of every region relative to the truth when one texel of mip l covers one pixel"""
        P,U,I,A,S=M; ppm=s.meta['pxPerMetre']/2**l; n=len(s.reg); w,h=max(2,int(round(K*S*ppm))),max(2,int(round(n*S*ppm)))
        pv.mesh('_cards',P,np.tile([0,0,1.],(len(P),1)),U,I,{'baseColor':[1,1,1,1],'alphaMode':'mask','shading':'foliage'},{'albedo':view}); pv.clear(); pv.add('_cards'); o=pv.render((0,0,5),(0,0,0),(w,h),ss=1,mode=5,ortho_h=n*S,extent=5,centre=(0,0,0)); ys=(np.arange(h)+.5)/h*n; o=np.stack([(o*np.clip(np.minimum(ys-i,i+1-ys)*h/n+.5,0,1)[:,None]).sum() for i in range(n)])*(K*S/w)*(n*S/h); return o/np.maximum(A.sum(1)*s.cov,1e-9)
    def calibrate(s,pv,it=7):
        """from mip 4 on the strength of every region is searched, in the last two mips (a region is 1-3 texels) one strength for all; mips 2 and 3 only change where a region is more than 5 % off"""
        M={K:cards(s,K) for K in(10,18,40,120)}; best={}; w=s.cov/s.cov.sum(); v=s.upload()
        for l in(2,3): s.on[l]=np.abs(s.measure(pv,v,l,CARDS[l],M[CARDS[l]])-1)>.05
        for q in range(it):
            v=s.upload()
            for l in range(2,s.n):
                K=CARDS.get(l,120); r=s.measure(pv,v,l,K,M[K]); deep=l>=s.n-2; r=np.full(len(r),(r*w).sum()) if deep else r; e=np.abs(np.log(np.maximum(r,.02)))
                if l not in best: best[l]=(e.copy(),s.k[l].copy(),r.copy())
                else: g=e<best[l][0]; [np.copyto(x,y,where=g) for x,y in zip(best[l],(e,s.k[l],r))]
                s.k[l]=np.clip(s.k[l]*np.clip(1/np.maximum(r,.05),.5,2.)**(.9 if q<2 else .6 if q<4 else .35),.2,8.)
        for l,(e,k,r) in best.items(): s.k[l]=k
        return {l:r for l,(e,k,r) in best.items()}
    def save(s):
        u=lambda x:(np.clip(x,0,1)*255+.5).astype(np.uint8)
        for l in range(2,s.n):
            if not s.on[l].any(): continue
            b=np.ascontiguousarray(np.concatenate([u(enc(np.clip(s.rgb[l],0,1))),u(s.alpha(l))[...,None]],2)); s.arr[f'albedo.{l}']=np.frombuffer(etcpak.compress_bc7(b.tobytes(),b.shape[1],b.shape[0]),np.uint8)
        s.meta['mipOpacity']='calibrated'; t=s.file+'.tmp%d'%os.getpid(); write_gbin(t,s.meta,dict(sorted(s.arr.items(),key=lambda e:e[1].size))); os.replace(t,s.file)
def rough(file):
    """orm mip k covers the same area as normal mip k+1 (orm is stored at half size): roughness^4 = mean + what the shortened mean normal tells about the spread"""
    m,a=read_gbin(file)
    if m.get('roughMips')=='normal spread': return None
    al=decode(file,'albedo',0)[...,3].astype(np.float32)/255; n=decode(file,'normal',0)[...,:3].astype(np.float32)/127.5-1; n/=np.maximum(np.linalg.norm(n,axis=-1,keepdims=True),1e-6); o=decode(file,'orm',0)
    while al.shape[0]>n.shape[0]: al=dither.half(al)
    w=np.maximum(al,1e-3)[...,None]; N=n*w
    while w.shape[0]>o.shape[0]: N,w=dither.half(N),dither.half(w)
    Q=(o[...,1:2].astype(np.float32)/255)**4*w; log=[]
    for k in range(m['maps']['orm']['mips']):
        g=dither.widen((Q/w)[...,0],np.linalg.norm(N/w,axis=-1)); o=decode(file,'orm',k); o[...,1]=np.clip(g*255+.5,0,255).astype(np.uint8); b=np.ascontiguousarray(o); a[f'orm.{k}']=np.frombuffer(etcpak.compress_bc7(b.tobytes(),b.shape[1],b.shape[0]),np.uint8); log.append(float((g*w[...,0]).sum()/w.sum()))
        N,w,Q=dither.half(N),dither.half(w),dither.half(Q)
    m['roughMips']='normal spread'; t=file+'.tmp%d'%os.getpid(); write_gbin(t,m,dict(sorted(a.items(),key=lambda e:e[1].size))); os.replace(t,file); return log
def run(id,st):
    f=os.path.join(ROOT,'public/tex/veg',id+'.gtex'); pv=st[0]; m=Mips(f); fm=lambda q:' '.join(f'{l}:{x:.2f}' for l,x in q)
    if '--check' in sys.argv:
        gpu._texcache.pop(f,None); v=load_gtex(f)['albedo']; M={K:cards(m,K) for K in(10,18,40,120)}; print('mips',id,'opacity',fm([(l,np.average(m.measure(pv,v,l,CARDS.get(l,120),M[CARDS.get(l,120)]),weights=m.cov)) for l in range(2,m.n)]),flush=True); return
    r=rough(f)
    if r: print('roughness',id,'per mip',np.round(r,2),flush=True); m=Mips(f)
    if m.meta.get('mipOpacity')=='calibrated' and '--force' not in sys.argv: return
    R=m.calibrate(pv); m.save(); print('mips',id,f'{m.meta["pxPerMetre"]:.0f} px/m, opacity per mip',fm([(l,np.average(q,weights=m.cov)) for l,q in R.items()]),'worst region',np.round([min(q.min() for q in R.values()),max(q.max() for q in R.values())],2),flush=True)
if __name__=='__main__':
    from atlases import ATLAS; import atlases_small
    st=[]; gpu.guard([a for a in sys.argv[1:] if a[0]!='-'] or list(ATLAS),lambda i:run(i,(st or st.append(Preview(shadow=64)) or st)))
