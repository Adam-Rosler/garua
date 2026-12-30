"""txlib - photoscan -> calibrated, seamless, metre-true material layers.

A material in flight is a `Lay`: linear-RGB albedo, height in METRES, surface slopes (dh/dx right, dh/dy down; metres per metre),
perceptual roughness, metalness, AO, optional opacity and optional tint mask, plus `m` = metres covered by one repeat.
Everything is periodic (toroidal): every filter, warp and synthesis step wraps, so results stay seamless by construction.

Run every script that uses this with `python -I` (sources in assets_src are untrusted downloads: images only, never imported)."""
import sys, os, json, math, io, zipfile, time
import numpy as np, cv2, scipy.fft as sf   # scipy's transform works in single precision: three times faster than numpy's
ROOT=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..'))
for _p in (os.path.join(ROOT,'tools/common'),os.path.dirname(os.path.abspath(__file__))):
    if _p not in sys.path: sys.path.insert(0,_p)
SRC=os.path.join(ROOT,'assets_src/textures'); BUILD=os.path.join(SRC,'build')
HDR={'User-Agent':'garua-asset-build/1.0'}
cv2.setNumThreads(3)
F=np.float32

# ------------------------------------------------------------------ colour
def s2l(x):
    x=np.asarray(x,F); return np.where(x<=0.04045,x/12.92,((x+0.055)/1.055)**2.4).astype(F)
def l2s(x):
    x=np.clip(np.asarray(x,F),0,None); return np.where(x<=0.0031308,x*12.92,1.055*np.power(np.maximum(x,1e-9),1/2.4)-0.055).astype(F)
LUM=np.array([0.2126,0.7152,0.0722],F)
def lum(a): return (a@LUM).astype(F)
def avg(a): return a.mean(1,dtype=np.float64).mean(0).astype(F)   # mean of a picture per channel. a.mean((0,1)) adds 4 million single-precision numbers one by one and is off by up to 2 %
def rgb(*c): return np.array(c,F)
def hexl(h): h=h.lstrip('#'); return s2l(np.array([int(h[i:i+2],16)/255 for i in (0,2,4)],F))
def smooth(e0,e1,x): t=np.clip((x-e0)/(e1-e0),0,1); return (t*t*(3-2*t)).astype(F)
def mix(a,b,t):
    if isinstance(t,np.ndarray) and getattr(a,'ndim',0)==3 and t.ndim==2: t=t[...,None]
    elif isinstance(t,np.ndarray) and getattr(b,'ndim',0)==3 and t.ndim==2: t=t[...,None]
    return a*(1-t)+b*t

# ------------------------------------------------------------------ periodic filters / noise
def gauss(x,s):
    """periodic gaussian blur, sigma in px"""
    if s<=0.05: return np.asarray(x,F)
    x=np.asarray(x,F); h,w=x.shape[:2]
    if s>10:   # large kernels: fft
        G=(np.exp(-2*(math.pi*s*np.fft.fftfreq(h))**2)[:,None]*np.exp(-2*(math.pi*s*np.fft.rfftfreq(w))**2)[None]).astype(F)
        if x.ndim==2: return sf.irfft2(sf.rfft2(x)*G,s=(h,w)).astype(F)
        return np.stack([sf.irfft2(sf.rfft2(x[...,c])*G,s=(h,w)) for c in range(x.shape[2])],-1).astype(F)
    r=int(math.ceil(s*3.2)); p=cv2.copyMakeBorder(x,r,r,r,r,cv2.BORDER_WRAP); p=cv2.GaussianBlur(p,(0,0),s,borderType=cv2.BORDER_REFLECT)
    return p[r:r+h,r:r+w]
def box(x,r):
    r=int(r); p=cv2.copyMakeBorder(np.asarray(x,F),r,r,r,r,cv2.BORDER_WRAP); return cv2.blur(p,(2*r+1,2*r+1))[r:-r,r:-r]
def dilate(x,r,it=1):
    k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,2*r+1)); q=r*it+1; p=cv2.copyMakeBorder(x,q,q,q,q,cv2.BORDER_WRAP); return cv2.dilate(p,k,iterations=it)[q:-q,q:-q]
def erode(x,r,it=1):
    k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,2*r+1)); q=r*it+1; p=cv2.copyMakeBorder(x,q,q,q,q,cv2.BORDER_WRAP); return cv2.erode(p,k,iterations=it)[q:-q,q:-q]
def dist(mask):
    """periodic euclidean distance (px) to nearest zero pixel of mask"""
    h,w=mask.shape; m=np.tile(mask.astype(np.uint8),(3,3)) if h<=1024 else cv2.copyMakeBorder(mask.astype(np.uint8),h//4,h//4,w//4,w//4,cv2.BORDER_WRAP)
    d=cv2.distanceTransform(m,cv2.DIST_L2,5); oy,ox=(h,w) if h<=1024 else (h//4,w//4); return d[oy:oy+h,ox:ox+w].astype(F)
_FR={}
def _freq(W,H=None):
    H=H or W
    if (W,H) not in _FR:
        fy=np.fft.fftfreq(H)[:,None]*H; fx=np.fft.rfftfreq(W)[None]*W; _FR[(W,H)]=(fx.astype(F),fy.astype(F),np.sqrt(fx*fx+fy*fy).astype(F))
    return _FR[(W,H)]
def noise(W,seed,beta=2.0,lo=1,hi=None,ax=1.0,ay=1.0,H=None):
    """periodic gaussian noise, amplitude spectrum ~ f^-beta/2 between lo..hi cycles per tile. ax,ay stretch (ax>1 = elongated along x). zero mean unit std"""
    H=H or W; rng=np.random.default_rng(seed); n=rng.standard_normal((H,W)).astype(F); fx,fy,_=_freq(W,H); f=np.sqrt((fx*ax)**2+(fy*ay)**2); f[0,0]=1e9
    hi=hi or W/2; A=np.where(f>=lo*0.5,f**(-beta/2),0)*np.exp(-(f/hi)**4)*(1-np.exp(-(f/max(lo,1e-3))**4)); r=sf.irfft2(sf.rfft2(n)*A,s=(H,W)); r-=r.mean(); return (r/(r.std()+1e-12)).astype(F)
def n01(x,k=0.35): return (0.5+0.5*np.tanh(np.asarray(x)*k*2)).astype(F)
def uni(x):
    """rank-equalise a noise field to uniform 0..1 (threshold t then covers exactly t of the area)"""
    s=np.sort(x[::4,::4].ravel()); return (np.searchsorted(s,x.ravel()).reshape(x.shape)/len(s)).astype(F)
def warp(x,dx,dy,interp=cv2.INTER_LINEAR):
    """periodic displacement by dx,dy px"""
    h,w=x.shape[:2]; yy,xx=np.mgrid[0:h,0:w].astype(F); return cv2.remap(x,np.mod(xx+dx,w).astype(F),np.mod(yy+dy,h).astype(F),interp,borderMode=cv2.BORDER_WRAP)
def sample(x,u,v,interp=cv2.INTER_LINEAR):
    """periodic lookup at fractional tile coords u,v (0..1 wraps)"""
    h,w=x.shape[:2]; U=np.mod(u,1.0)*w-0.5; V=np.mod(v,1.0)*h-0.5; return cv2.remap(x,U.astype(F),V.astype(F),interp,borderMode=cv2.BORDER_WRAP)
def grad(h,m):
    """height (metres) -> slopes dh/dx (right), dh/dy (down); periodic central differences"""
    k=h.shape[1]/m/2; return ((np.roll(h,-1,1)-np.roll(h,1,1))*k).astype(F),((np.roll(h,-1,0)-np.roll(h,1,0))*k).astype(F)
def integrate(sx,sy,m):
    """Frankot-Chellappa: least-squares periodic height (metres) from slopes"""
    H,W=sx.shape; fx=np.fft.rfftfreq(W)[None]*W/m*2*math.pi; fy=np.fft.fftfreq(H)[:,None]*H/m*2*math.pi; d=fx*fx+fy*fy; d[0,0]=1
    Z=(-1j*fx*sf.rfft2(sx)-1j*fy*sf.rfft2(sy))/d; Z[0,0]=0; return sf.irfft2(Z,s=(H,W)).astype(F)
def voronoi(W,n,seed,jitter=0.5,pts=None):
    """periodic F1,F2 distances (tile units) and id, computed with a KD-tree over wrapped points. n = cells per side (jittered grid) or pts (k,2) in 0..1"""
    from scipy.spatial import cKDTree
    rng=np.random.default_rng(seed)
    if pts is None: g=np.stack(np.meshgrid(np.arange(n),np.arange(n)),-1).reshape(-1,2)+0.5; pts=np.mod((g+rng.uniform(-jitter,jitter,g.shape))/n,1)
    k=len(pts); P=np.concatenate([pts+[a,b] for a in(-1,0,1) for b in(-1,0,1)]); I=np.tile(np.arange(k),9); ok=((P>-0.3)&(P<1.3)).all(1); P=P[ok]; I=I[ok]
    c=(np.arange(W)+0.5)/W; q=np.stack(np.meshgrid(c,c),-1).reshape(-1,2); d,i=cKDTree(P).query(q,k=2,workers=3); return d[:,0].reshape(W,W).astype(F),d[:,1].reshape(W,W).astype(F),I[i[:,0]].reshape(W,W),pts

def cells_true(W,pts,k=6):
    """periodic Voronoi cells with the TRUE distance (tile units) to the nearest cell border, and the id. d2-d1 of voronoi() is no distance: lines drawn with it swell into wedges and blots"""
    from scipy.spatial import cKDTree
    n=len(pts); P=np.concatenate([pts+[a,b] for a in(-1,0,1) for b in(-1,0,1)]); I=np.tile(np.arange(n),9); ok=((P>-0.3)&(P<1.3)).all(1); P=P[ok]; I=I[ok]; c=(np.arange(W)+0.5)/W; q=np.stack(np.meshgrid(c,c),-1).reshape(-1,2); d,i=cKDTree(P).query(q,k=k,workers=3); e=np.full(len(q),9.)
    for t in range(1,k): v=P[i[:,t]]-P[i[:,0]]; e=np.minimum(e,(d[:,t]**2-d[:,0]**2)/(2*np.maximum(np.hypot(v[:,0],v[:,1]),1e-6)))
    return e.reshape(W,W).astype(F),I[i[:,0]].reshape(W,W)
def spaced(n,seed,jitter=.46,gap=.55):
    """points of a jittered n x n grid (0..1, periodic) without the ones that sit closer than gap/n to another"""
    from scipy.spatial import cKDTree
    rng=np.random.default_rng(seed); g=np.stack(np.meshgrid(np.arange(n),np.arange(n)),-1).reshape(-1,2)+.5; p=np.mod((g+rng.uniform(-jitter,jitter,g.shape))/n,1); out=set()
    for a,b in sorted(cKDTree(p,boxsize=1.).query_pairs(gap/n)):
        if a not in out: out.add(b)
    return p[[i for i in range(len(p)) if i not in out]]

# ------------------------------------------------------------------ layer
class Lay:
    def __init__(s,W,m,alb=0.5,h=0.0,rough=0.8,metal=0.0,ao=1.0,op=None,tint=None,sx=None,sy=None):
        f=lambda v: np.full((W,W),v,F) if np.isscalar(v) else np.asarray(v,F)
        s.m=float(m); s.alb=np.full((W,W,3),1,F)*np.asarray(alb,F) if (np.isscalar(alb) or np.ndim(alb)==1) else np.asarray(alb,F); s.h=f(h); s.rough=f(rough); s.metal=f(metal); s.ao=f(ao); s.op=op; s.tint=tint
        if sx is None: s.sx,s.sy=grad(s.h,s.m)
        else: s.sx,s.sy=np.asarray(sx,F),np.asarray(sy,F)
    @property
    def W(s): return s.h.shape[1]
    def copy(s): return Lay(s.W,s.m,s.alb.copy(),s.h.copy(),s.rough.copy(),s.metal.copy(),s.ao.copy(),None if s.op is None else s.op.copy(),None if s.tint is None else s.tint.copy(),s.sx.copy(),s.sy.copy())
    def maps(s): return [k for k in('alb','h','sx','sy','rough','metal','ao','op','tint') if getattr(s,k) is not None]
    def apply(s,f):
        for k in s.maps(): setattr(s,k,f(getattr(s,k)))
        return s
    def addh(s,dh,scale_slopes=True):
        """add a height field (metres) consistently to height and slopes"""
        gx,gy=grad(dh,s.m); s.h=s.h+dh; s.sx=s.sx+gx; s.sy=s.sy+gy; return s
    def bump(s,k): s.sx=s.sx*k; s.sy=s.sy*k; s.h=s.h*k; return s
def resize(x,W,H=None):
    H=H or W; h,w=x.shape[:2]
    if (h,w)==(H,W): return x
    return cv2.resize(x,(W,H),interpolation=cv2.INTER_AREA if w>W else cv2.INTER_CUBIC).astype(F)
def relay(L,W=None,m=None,reps=1):
    """resample to W px, optionally repeat reps x reps (m follows). m overrides the metre size (rescales real size, slopes unchanged, height scales)"""
    L=L.copy()
    if reps!=1: L.apply(lambda x: np.tile(x,(reps,reps)+(1,)*(x.ndim-2))); L.m*=reps
    if W and W!=L.W: L.apply(lambda x: resize(x,W))
    if m: L.h=L.h*(m/L.m); L.m=float(m)
    return L
def rot90(L,k=1):
    """rotate the layer 90deg counter-clockwise k times (slopes rotate with it)"""
    k%=4; L=L.copy()
    for _ in range(k):
        sx,sy=L.sx,L.sy
        for q in L.maps():
            if q not in('sx','sy'): setattr(L,q,np.rot90(getattr(L,q)).copy())
        # ccw: new right = old down ; new down = -old right
        L.sx=np.rot90(sy).copy(); L.sy=-np.rot90(sx).copy()
    return L
def roll(L,dy,dx): return L.copy().apply(lambda x: np.roll(x,(dy,dx),(0,1)))
def flipx(L):
    L=L.copy().apply(lambda x: x[:,::-1].copy()); L.sx=-L.sx; return L
def blend(A,B,t):
    """t=0 -> A, 1 -> B. slopes include the step between the two heights so edges are really there"""
    t=np.asarray(t,F); R=A.copy(); gx,gy=grad(t,A.m); d=B.h-A.h
    R.alb=mix(A.alb,B.alb,t); R.h=mix(A.h,B.h,t); R.sx=mix(A.sx,B.sx,t)+d*gx; R.sy=mix(A.sy,B.sy,t)+d*gy
    for k in('rough','metal','ao'): setattr(R,k,mix(getattr(A,k),getattr(B,k),t))
    if A.op is not None or B.op is not None: o=lambda q: np.ones_like(t) if q.op is None else q.op; R.op=mix(o(A),o(B),t)
    if A.tint is not None or B.tint is not None: o=lambda q: np.ones_like(t) if q.tint is None else q.tint; R.tint=mix(o(A),o(B),t)
    return R
def hblend(A,B,w,soft):
    """height-aware blend: B wins where w*2-1 + (hB-hA)/soft... w 0..1 coverage mask, soft in metres"""
    k=np.clip(0.5+(w*2-1)*1.0+(B.h-A.h)/(2*soft),0,1); return blend(A,B,(k*k*(3-2*k)).astype(F))

# ------------------------------------------------------------------ sources
class _lock:
    """one downloader per asset across worker processes"""
    def __init__(s,name): os.makedirs(f'{SRC}/locks',exist_ok=True); s.p=f'{SRC}/locks/{name}.lock'
    def __enter__(s):
        import fcntl
        s.f=open(s.p,'w'); fcntl.flock(s.f,fcntl.LOCK_EX); return s
    def __exit__(s,*a): s.f.close()
def _get(url,out):
    import requests
    if os.path.exists(out) and os.path.getsize(out)>0: return out
    os.makedirs(os.path.dirname(out),exist_ok=True); err=None
    for t in range(4):
        try:
            r=requests.get(url,headers=HDR,timeout=90)
            if r.status_code==200 and len(r.content)>200 and (not out.endswith('.zip') or r.content[:2]==b'PK'):
                t_=f'{out}.{os.getpid()}.part'; open(t_,'wb').write(r.content); os.replace(t_,out); return out
            err=r.status_code
        except Exception as e: err=e
        time.sleep(1.5*(t+1))
    raise IOError(f'{url}: {err}')
def ph_files(i):
    p=f'{SRC}/ph/{i}/files.json'; _get(f'https://api.polyhaven.com/files/{i}',p); return json.load(open(p))
PHK={'diff':('Diffuse','diffuse','Color','col','diff'),'nor':('nor_gl',),'rough':('Rough','rough'),'ao':('AO','ao'),'disp':('Displacement','displacement','Disp'),'metal':('Metal','metal','Metallic')}
def ph_fetch(i,res='2k'):
    with _lock('ph_'+i): return _ph_fetch(i,res)
def _ph_fetch(i,res):
    fj=ph_files(i); out={}
    for k,names in PHK.items():
        key=next((n for n in names if n in fj),None)
        if key is None and k=='diff': key=next((n for n in fj if n.lower().startswith(('diff','col'))),None)
        if key is None: continue
        r=fj[key].get(res) or fj[key].get('2k') or fj[key].get('1k')
        ext='png' if k in('nor','disp') and 'png' in r else ('jpg' if 'jpg' in r else 'png'); out[k]=_get(r[ext]['url'],f'{SRC}/ph/{i}/{res}/{k}.{ext}')
    return out
def acg_index(): return json.load(open(f'{SRC}/index/acg.json'))
def acg_fetch(i,res='2K',fmt='PNG'):
    with _lock('acg_'+i): return _acg_fetch(i,res,fmt)
def _acg_fetch(i,res,fmt):
    d=f'{SRC}/acg/{i}/{res}'; done=d+'/.ok'
    if not os.path.exists(done):
        dl=acg_index()[i]['dl']; key=next((k for k in(f'{res}-{fmt}',f'{res}-JPG',f'{res}-PNG') if k in dl),None)
        if key is None: raise KeyError(f'{i}: {list(dl)}')
        z=_get(dl[key][0],f'{SRC}/acg/{i}/{key}.zip'); os.makedirs(d,exist_ok=True)
        with zipfile.ZipFile(z) as Z:
            for n in Z.namelist():
                b=os.path.basename(n)
                if b.lower().endswith(('.png','.jpg','.jpeg')) and not b.startswith('.'): open(os.path.join(d,b),'wb').write(Z.read(n))
        os.remove(z); open(done,'w').write('ok')
    out={}
    for b in sorted(os.listdir(d)):
        l=b.lower()
        for k,t in(('diff','_color'),('nor','_normalgl'),('rough','_roughness'),('ao','_ambientocclusion'),('disp','_displacement'),('metal','_metalness'),('op','_opacity'),('em','_emission')):
            if t in l: out[k]=os.path.join(d,b)
    return out
def imread(p,gray=False):
    a=cv2.imread(p,cv2.IMREAD_UNCHANGED)
    if a is None: raise IOError(p)
    a=a.astype(F)/(65535.0 if a.dtype==np.uint16 else 255.0)
    if a.ndim==3: a=a[...,:3][...,::-1]
    if gray and a.ndim==3: a=a[...,1]
    if not gray and a.ndim==2: a=np.repeat(a[...,None],3,2)
    return np.ascontiguousarray(a)
def readlin(p):
    """colour picture -> linear rgb (8 bit through a table: the power function on 4 million texels is what loading used to spend its time on)"""
    a=cv2.imread(p,cv2.IMREAD_UNCHANGED)
    if a is None or a.dtype!=np.uint8 or a.ndim!=3: return s2l(imread(p))
    return np.ascontiguousarray(s2l(np.arange(256)/255.)[a[...,:3][...,::-1]])
def _lay_from(f,m,W=None,bump=1.0,name=''):
    alb=readlin(f['diff']); H,W0=alb.shape[:2]
    if H!=W0:   # rectangular scans: tile to square
        if W0==2*H: alb=np.tile(alb,(2,1,1))
        elif H==2*W0: alb=np.tile(alb,(1,2,1))
        else: alb=resize(alb,W0)
    sq=lambda x: x if x.shape[0]==x.shape[1] else (np.tile(x,(2,1)+(1,)*(x.ndim-2)) if x.shape[1]==2*x.shape[0] else (np.tile(x,(1,2)+(1,)*(x.ndim-2)) if x.shape[0]==2*x.shape[1] else resize(x,x.shape[1])))
    N=alb.shape[0]; g=lambda k,d: resize(sq(imread(f[k],True)),N) if k in f else np.full((N,N),d,F)
    if 'nor' in f:
        n=sq(imread(f['nor']))*2-1; n=resize(n,N); z=np.sqrt(np.clip(1-n[...,0]**2-n[...,1]**2,0.03,1)); sx=-n[...,0]/z; sy=n[...,1]/z; sx-=sx.mean(); sy-=sy.mean()
    else: sx=sy=np.zeros((N,N),F)
    sx=sx.astype(F); sy=sy.astype(F); hN=integrate(sx,sy,m); info={}
    if 'disp' in f:
        d=g('disp',0.5); d-=d.mean(); a=gauss(d,2.0); gx,gy=grad(a,m); bx,by=gauss(sx,2.0),gauss(sy,2.0); den=float((gx*gx+gy*gy).sum())+1e-12; k=float((gx*bx+gy*by).sum())/den
        cor=k*math.sqrt(den)/(math.sqrt(float((bx*bx+by*by).sum()))+1e-12); info={'corr':round(cor,3),'k':round(k,4)}
        if k>0 and cor>0.35:   # displacement carries the shape (low+mid), normal-integrated height carries the fine detail
            s=N*0.03/m; h=gauss(d*k,s)+(hN-gauss(hN,s))
        else: h=hN; info['h']='from-normal'
    else: h=hN; info['h']='from-normal'
    L=Lay(N,m,alb,h*bump,g('rough',0.8),g('metal',0.0),g('ao',1.0),g('op',1.0) if 'op' in f else None,None,sx*bump,sy*bump); L.info=info; L.name=name
    if W and W!=N: L=relay(L,W); L.info=info; L.name=name
    return L
PHI=None
USED={}   # filled per process: {('ph'|'acg',id)}
def ph(i,res='2k',W=2048,m=None,bump=1.0):
    global PHI
    if PHI is None: PHI=json.load(open(f'{ROOT}/geo/raw/ph_textures.json'))
    USED[('ph',i)]=1; d=PHI[i]['dimensions']; L=_lay_from(ph_fetch(i,res),round(max(d)/1000,3),W,bump,'ph:'+i)
    if m: L=relay(L,m=m)
    return L
def acg(i,m,res='2K',W=2048,bump=1.0):
    """ambientCG gives no reliable size for many assets -> metres are passed explicitly (judged from recognisable features)"""
    USED[('acg',i)]=1; return _lay_from(acg_fetch(i,res),m,W,bump,'acg:'+i)

# ------------------------------------------------------------------ albedo tools
def flatten(L,cut=0.5,k=0.85,chroma=True,rough=True,height=True):
    """remove low frequencies (wavelength > cut metres) from albedo (log domain), roughness and height so tiling and baked light disappear"""
    s=L.W*cut/L.m/2.355; a=np.maximum(L.alb,1e-4); lg=np.log(a);
    if chroma: lo=gauss(lg,s); lg=lg-k*(lo-avg(lo)[None,None])
    else: Y=np.log(np.maximum(lum(a),1e-4)); lo=gauss(Y,s); lg=lg-k*(lo-lo.mean())[...,None]
    L.alb=np.exp(lg).astype(F)
    if rough: lo=gauss(L.rough,s); L.rough=np.clip(L.rough-k*(lo-lo.mean()),0.02,1)
    if height: lo=gauss(L.h,s); d=k*(lo-lo.mean()); L.addh(-d)
    return L
def calib(L,target,contrast=1.0,sat=1.0,hi=0.92,lo=0.008):
    """set mean linear albedo to target (scalar luminance keeps hue, or rgb), with contrast/saturation about the mean; soft shoulder keeps it physical"""
    a=np.maximum(L.alb,1e-4); Y=lum(a)[...,None]
    if sat!=1: a=np.maximum(Y+(a-Y)*sat,1e-4)
    mu=np.exp(avg(np.log(a))[None,None])
    if contrast!=1: a=mu*np.power(a/mu,contrast)
    t=np.asarray(target,F); g=(t/lum(avg(a))) if t.ndim==0 else t/avg(a)
    def lift(q,g):
        b=np.maximum((q*g).astype(F),lo); k=b>hi*0.8; b[k]=hi*0.8+(hi*0.2)*np.tanh((b[k]-hi*0.8)/(hi*0.2)); mean=avg(b); return b,(t/lum(mean)) if t.ndim==0 else t/mean
    for _ in range(4):
        r=lift(a[1::3,1::3],g)[1]; g=g*r
        if np.all(np.abs(np.asarray(r)-1)<0.002): break
    b,r=lift(a,g); L.alb=(b*np.asarray(r,F)).astype(F); return L
def neutral(L,keep=0.0,mask=None):
    """remove hue (R~G~B). keep = fraction of chroma kept; mask=1 where neutralised"""
    Y=lum(L.alb)[...,None]; n=Y+(L.alb-Y)*keep; L.alb=n if mask is None else mix(L.alb,n,mask); return L
def tone(L,col,t):
    """tint towards colour keeping luminance structure"""
    Y=lum(L.alb)[...,None]; c=np.asarray(col,F); c=c/lum(c[None])[0]; L.alb=mix(L.alb,Y*c,t); return L
def rlev(L,mean,contrast=1.0,lo=0.04,hi=1.0):
    r=L.rough; L.rough=np.clip((r-r.mean())*contrast+mean,lo,hi).astype(F); return L
def dust(L,amount,col=(0.36,0.31,0.24),seed=5,cav=1.0,up=0.0,rough=0.92):
    """fine airborne dust: collects in cavities (cav) and in soft clouds"""
    s=L.W*0.02/L.m; c=np.clip(-(L.h-gauss(L.h,s))/(np.abs(L.h-gauss(L.h,s)).mean()*2.5+1e-9),-1,1); n=noise(L.W,seed,2.2,2,64)
    t=np.clip(amount*(0.55+0.5*c*cav+0.28*n),0,1).astype(F); L.alb=mix(L.alb,np.broadcast_to(np.asarray(col,F),L.alb.shape),t); L.rough=mix(L.rough,np.full_like(L.rough,rough),t); return L
def ao_from_h(h,m,strength=1.0,radii=(0.004,0.01,0.025,0.06,0.14)):
    """horizon-style ambient occlusion from a periodic height field"""
    W=h.shape[1]; W2=min(W,1024); q=resize(h,W2); px=m/W2; occ=np.zeros_like(q); D=8
    for a in range(D):
        ang=2*math.pi*(a+0.5)/D; hz=np.zeros_like(q)
        for r in radii:
            k=r/px
            if k<0.7 or k>W2/3: continue
            hz=np.maximum(hz,(np.roll(gauss(q,k*0.18),(-int(round(math.sin(ang)*k)),-int(round(math.cos(ang)*k))),(0,1))-q)/r)
        occ+=1-1/np.sqrt(1+hz*hz)      # 1-cos -> sin^2-ish of horizon
    ao=np.clip(1-occ/D*1.25*strength,0.05,1).astype(F); return resize(ao,W)
def curv(h,m,r=0.004):
    """convexity at radius r metres: + on edges/peaks, - in cavities, roughly -1..1"""
    s=h.shape[1]*r/m; d=h-gauss(h,s); return np.clip(d/(d.std()*2+1e-9),-1.5,1.5).astype(F)

def detile(L,cyc=4.0,k=.9):
    """final anti-repetition pass: damp luminance/roughness/height variation slower than `cyc` cycles per tile (that scale belongs to runtime macro variation and decals)"""
    H=W=L.W; fx,fy,f=_freq(W); G=1-k*np.exp(-(f/cyc)**4); G[0,0]=1; hp=lambda x: sf.irfft2(sf.rfft2(x)*G,s=(H,W)).astype(F)
    Y=np.log(np.maximum(lum(L.alb),1e-4)); d=hp(Y)-Y; m0=avg(L.alb); c=np.log(np.maximum(L.alb,1e-4))-Y[...,None]; dc=np.stack([hp(c[...,j])-c[...,j] for j in range(3)],-1)*.6; L.alb=L.alb*np.exp(d[...,None]+dc); L.alb*=(m0/avg(L.alb)); L.rough=np.clip(hp(L.rough),.02,1); h=hp(L.h); L.addh(h-L.h); return L

def delight(L,k=1.0,say=False):
    """take out what the light of the photograph left in a scan: in three bands (2-6, 6-24, 24-96 texels) the part of log albedo that follows the slope left-right / up-down is fitted and subtracted.
    A true pigment has no preferred side, so nothing is lost when the scan is clean. Not for materials whose dust lies on the upper faces on purpose."""
    Y=np.log(np.maximum(lum(L.alb),1e-4)); d=np.zeros_like(Y); r=[]; q=[0.,1.5,6.,24.]; bl=lambda x: [x]+[gauss(x,s) for s in q[1:]]; A,X,Z=bl(Y),bl(np.clip(L.sx,-2,2)),bl(np.clip(L.sy,-2,2))
    for i in range(3):
        y,u,v=[t[i]-t[i+1] for t in(A,X,Z)]; j=np.s_[1::5,2::5]; M=np.array([[(u[j]**2).sum(),(u[j]*v[j]).sum()],[(u[j]*v[j]).sum(),(v[j]**2).sum()]])+1e-9*np.eye(2); c=np.linalg.solve(M,[(u[j]*y[j]).sum(),(v[j]*y[j]).sum()]); f=c[0]*u+c[1]*v; r.append(round(float((f[j]**2).sum()/((y[j]**2).sum()+1e-9)),3)); d+=f.astype(F)
    if say: print('  delight: share of each band',r,flush=True)
    m0=avg(L.alb); L.alb=L.alb*np.exp(-k*np.clip(d,-1.2,1.2))[...,None]; L.alb=(L.alb*(m0/np.maximum(avg(L.alb),1e-5))).astype(F); return L
def uniformise(L,win=.25,k=.8,slopes=True):
    """same average AND same contrast everywhere (window `win` metres): the smooth pools and rough islands of a scan, which come back with every repeat, melt into one even grain"""
    s=L.W*win/L.m/2.355; Y=np.log(np.maximum(lum(L.alb),1e-4)); lo=gauss(Y,s); d=Y-lo; sd=np.sqrt(np.maximum(gauss(d*d,s),1e-8)); g=np.clip(float(np.sqrt((d*d).mean()))/sd,.4,2.5)**k; n=lo.mean()+(1-k)*(lo-lo.mean())+d*g; m0=avg(L.alb); L.alb=L.alb*np.exp(n-Y)[...,None]; L.alb=(L.alb*(m0/avg(L.alb))).astype(F)
    if slopes:
        q=L.sx**2+L.sy**2; sd=np.sqrt(np.maximum(gauss(q,s),1e-10)); g=np.clip(float(np.sqrt(q.mean()))/sd,.4,2.5)**k; L.sx=(L.sx*g).astype(F); L.sy=(L.sy*g).astype(F); lo=gauss(L.h,s); L.h=((L.h-lo)*g+lo*(1-k)).astype(F)
    return L
def landmarks(L,lo=.014,hi=.07,z=3.6,grow=None,seed=1,tries=40,dark=True,light=True,relief=False,most=90,shifts=None):
    """find the few spots (between `lo` and `hi` metres) that stand out from everything else, dark or light, and cover them with other places of the same texture; the `most` conspicuous ones at most. shifts: see despot (whole bricks, whole planks)"""
    px=L.W/L.m; Y=np.log(np.maximum(lum(L.alb),1e-4)); b=gauss(Y,lo*px/2)-gauss(Y,hi*px); s=float(np.percentile(np.abs(b),68)); q=np.where(b<0,-b*(1 if dark else 0),b*(1 if light else 0))/s
    if relief: h=gauss(L.h,lo*px/2)-gauss(L.h,hi*px); q=np.maximum(q,np.abs(h)/(1.1*float(np.percentile(np.abs(h),68))))
    n,lab,st,_=cv2.connectedComponentsWithStats((q>.72*z).astype(np.uint8),connectivity=8); pk=np.zeros(n); np.maximum.at(pk,lab.ravel()[::3],q.ravel()[::3]); pk[0]=0; pk*=st[:,4]>(lo*px)**2*.6; o=np.argsort(-pk)[:most]; keep=np.zeros(n,bool); keep[o[pk[o]>z]]=True
    return despot(L,keep[lab],grow=grow or max(5,int(.007*px)),minpx=4,seed=seed,tries=tries,shifts=shifts) if keep.any() else L

# ------------------------------------------------------------------ by-example enlargement (quilting on the torus)
def quilt(L,reps=2,n=10,rad=0.42,seed=1,feather=3,rot=False,W=None,grid=None,tries=14,wa=1.0,wh=0.8):
    """cover reps x reps repeats of a seamless scan without visible repetition: paste many randomly offset (optionally rotated) copies through
    minimum-error seams (watershed on the mismatch image). All maps move together, so normals/height/albedo stay registered.
    grid=(cx,cy): scan contains cx x cy unit cells (bricks) -> offsets are whole cells so courses stay aligned (use an even row step for running bond)."""
    from skimage.segmentation import watershed
    W=W or L.W; base=relay(relay(L,reps=reps),W); N=base.W; rng=np.random.default_rng(seed)
    srcs=[base]+([rot90(base,1),rot90(base,2),rot90(base,3)] if rot else [])
    out=base.copy(); S=512
    def feat(q): a=resize(np.log(np.maximum(lum(q.alb),1e-3)),S); b=resize(q.h,S); return np.stack([wa*a/(a.std()+1e-6),wh*b/(b.std()+1e-6)],-1)
    fs=[feat(q) for q in srcs]; fo=fs[0].copy(); g=int(math.ceil(math.sqrt(max(n,1)))); cells=[(i,j) for i in range(g) for j in range(g)]; rng.shuffle(cells); yy,xx=np.mgrid[0:S,0:S]
    def off():
        if grid is None: return rng.random(),rng.random()
        cx,cy=grid; return int(rng.integers(cy*reps))/(cy*reps),int(rng.integers(cx*reps))/(cx*reps)
    for i,j in cells[:max(n,0)]:
        cy=(i+rng.uniform(0.15,0.85))/g*S; cx=(j+rng.uniform(0.15,0.85))/g*S; R=rad*S/reps*rng.uniform(1.0,1.5)
        dy=(yy-cy+S/2)%S-S/2; dx=(xx-cx+S/2)%S-S/2; rr=np.sqrt(dy*dy+dx*dx)/R; best=None
        for _ in range(tries):
            si=int(rng.integers(len(srcs))); oy,ox=off(); f=np.roll(fs[si],(int(round(oy*S)),int(round(ox*S))),(0,1)); e=((f-fo)**2).sum(-1); ring=(rr>0.5)&(rr<1.0); c=float(np.sort(e[ring])[:int(ring.sum()*0.4)].mean())
            if min(abs(oy),1-abs(oy))+min(abs(ox),1-abs(ox))<0.04: c*=5
            if best is None or c<best[0]: best=(c,si,oy,ox,e)
        _,si,oy,ox,e=best; e=gauss(e.astype(F),0.8); mk=np.zeros((S,S),np.int32); mk[rr<0.45]=1; mk[rr>1.0]=2
        r0=(int(S/2-cy),int(S/2-cx)); lab=watershed(-np.roll(e,r0,(0,1)),np.roll(mk,r0,(0,1))); lab=np.roll(lab==1,(-r0[0],-r0[1]),(0,1)).astype(F)
        k=N/S; M=np.clip((gauss(resize(lab,N),k*0.6)-0.5)*k/max(feather,1)+0.5,0,1).astype(F); q=srcs[si]; ry,rx=int(round(oy*N)),int(round(ox*N))
        for a in out.maps(): setattr(out,a,mix(getattr(out,a),np.roll(getattr(q,a),(ry,rx),(0,1)),M))
        fo=np.where(lab[...,None]>0.5,np.roll(fs[si],(int(round(oy*S)),int(round(ox*S))),(0,1)),fo)
    return out
def _runs(d,q,n,W,N):
    """copying n texels from q (wraps at N) to d (wraps at W): the stretches (to, from, length, index) in which neither wraps"""
    k=0
    while k<n: a,b=(d+k)%W,(q+k)%N; l=min(n-k,W-a,N-b); yield a,b,l,k; k+=l
def synth(L,m,W=2048,rad=None,seed=1,feather=3,rot=False,tries=12,wa=1.0,wh=0.8,fill=True,density=1.0):
    """a fresh seamless m x m tile (any metre size, true scale kept) from a seamless scan of any other size: random windows of the scan are laid over the
    torus through minimum-error seams; the wrap lines are always covered, so the result is seamless although m is not a multiple of the scan size."""
    from skimage.segmentation import watershed
    rng=np.random.default_rng(seed); Ns=max(256,int(round(W*L.m/m))); Ns-=Ns%4; src=relay(L,Ns); src.h*=(m*Ns/W)/L.m if abs((m*Ns/W)/L.m-1)>.02 else 1
    srcs=[src]
    if rot: srcs+=[rot90(src,1)]; srcs+=[rot90(srcs[-1],1)]; srcs+=[rot90(srcs[-1],1)]
    K=4; sW=W//K; sN=Ns//K; ix=np.arange(W)%Ns
    out=src.copy(); out.m=m; out.apply(lambda x: x[ix][:,ix].copy())
    f0=lambda q,a0=None: np.stack([wa*resize(np.log(np.maximum(lum(q.alb),1e-3)),sN),wh*resize(q.h,sN)],-1); fs=[f0(q) for q in srcs]; sd=fs[0].std((0,1))+1e-6; fs=[f/sd*np.array([wa,wh],F) for f in fs]; six=np.arange(sW)%sN; fo=fs[0][six][:,six].copy()
    rad=rad or .42*min(L.m,m); R=rad/m*sW; nb=int(math.ceil(m/(1.05*rad))); P=[(0.0,(j+rng.uniform(-.12,.12))/nb) for j in range(nb)]+[((j+.5+rng.uniform(-.12,.12))/nb,0.0) for j in range(nb)]
    if fill and m>L.m*1.2:
        g=max(1,int(round(m/(1.25*rad)*density))); C=[((i+rng.uniform(.2,.8))/g,(j+rng.uniform(.2,.8))/g) for i in range(g) for j in range(g)]; rng.shuffle(C); P=[tuple(c) for c in C]+P
    r=int(math.ceil(R*1.25)); r=min(r,sW//2-2,); d=np.arange(-r,r); yy,xx=np.meshgrid(d,d,indexing='ij'); rr=np.sqrt(yy*yy+xx*xx).astype(F)
    for py,px in P:
        cy,cx=int(py*sW),int(px*sW); Rk=min(R*rng.uniform(.95,1.2),r-1); q=rr/Rk; cyx=np.ix_((cy+d)%sW,(cx+d)%sW); cur=fo[cyx]; ring=(q>.5)&(q<1.0); best=None
        for _ in range(tries):
            si=int(rng.integers(len(srcs))); sy,sx=int(rng.integers(sN)),int(rng.integers(sN)); w=fs[si][np.ix_((sy+d)%sN,(sx+d)%sN)]; e=((w-cur)**2).sum(-1); c=float(np.partition(e[ring],int(ring.sum()*.4))[:int(ring.sum()*.4)].mean())
            if best is None or c<best[0]: best=(c,si,sy,sx,e,w)
        _,si,sy,sx,e,w=best; e=cv2.GaussianBlur(e.astype(F),(0,0),.8); mk=np.zeros(q.shape,np.int32); mk[q<.45]=1; mk[q>1.0]=2; lab=(watershed(-e,mk)==1).astype(F); fo[cyx]=np.where(lab[...,None]>.5,w,cur)
        M=cv2.resize(lab,None,fx=K,fy=K,interpolation=cv2.INTER_LINEAR); M=np.clip((cv2.GaussianBlur(M,(0,0),K*.6)-.5)*K/max(feather,1)+.5,0,1).astype(F)
        for y,v,ny,b in _runs(cy*K-r*K,sy*K-r*K,2*r*K,W,Ns):
            for x,u,nx,c in _runs(cx*K-r*K,sx*K-r*K,2*r*K,W,Ns):
                t=M[b:b+ny,c:c+nx]
                if t.max()<=0: continue
                for a in out.maps(): A=getattr(out,a)[y:y+ny,x:x+nx]; A+=(getattr(srcs[si],a)[v:v+ny,u:u+nx]-A)*(t[...,None] if A.ndim==3 else t)
    return out
def periods(L,axis,lo=0.02,hi=0.6):
    """strongest repeat distances (metres) along an axis (0=y,1=x) from the autocorrelation of the relief - to find brick modules in a scan"""
    a=resize(L.h,1024); a=a-gauss(a,40); f=np.abs(np.fft.fft2(a))**2; c=np.fft.ifft2(f).real; c/=c[0,0]; v=c[:512,0] if axis==0 else c[0,:512]
    pk=[(round(float(v[i]),3),round(i*L.m/1024,4),round(1024/i,2)) for i in range(2,511) if v[i]>v[i-1] and v[i]>v[i+1] and lo<i*L.m/1024<hi]; return sorted(pk,reverse=True)[:5]

# ------------------------------------------------------------------ units (bricks, slabs, tiles) -> raster
class Units:
    """raster of periodic oriented rounded rectangles. arrays (W,W): id (-1 none), sd (signed distance m, <0 inside), lx,ly local metres; per-unit arrays w,h,cx,cy,a"""
    pass
def raster_units(W,m,rects,rad=0.003,edge=None,edge_amp=0.0,pad=0.03,corner_noise=None):
    """rects: (k,5) cx,cy,w,h,angle in metres. edge: noise field (W,W) unit-std that wobbles unit outlines by edge_amp metres"""
    px=m/W; U=Units(); U.id=np.full((W,W),-1,np.int32); U.sd=np.full((W,W),1.0,F); U.lx=np.zeros((W,W),F); U.ly=np.zeros((W,W),F); r=np.asarray(rects,float); U.r=r; U.n=len(r); U.m=m
    wob=np.zeros((W,W),F) if edge is None else edge*edge_amp
    for k,(cx,cy,w,h,a) in enumerate(r):
        ca,sa=math.cos(a),math.sin(a); ex=(abs(ca)*w+abs(sa)*h)/2+pad; ey=(abs(sa)*w+abs(ca)*h)/2+pad
        x0,x1=int(math.floor((cx-ex)/px)),int(math.ceil((cx+ex)/px)); y0,y1=int(math.floor((cy-ey)/px)),int(math.ceil((cy+ey)/px)); 
        if x1-x0>=W: x0=int(round(cx/px))-W//2; x1=x0+W-1      # unit longer than the tile: centre the window on it (no false end joint)
        if y1-y0>=W: y0=int(round(cy/px))-W//2; y1=y0+W-1
        X=np.arange(x0,x1+1); Y=np.arange(y0,y1+1); gx=((X+0.5)*px-cx).astype(F)[None]; gy=((Y+0.5)*px-cy).astype(F)[:,None]; lx=ca*gx+sa*gy; ly=-sa*gx+ca*gy
        ix=np.ix_(np.mod(Y,W),np.mod(X,W)); rr=min(rad,w/2.01,h/2.01); qx=np.abs(lx)-(w/2-rr); qy=np.abs(ly)-(h/2-rr); sd=np.hypot(np.maximum(qx,0),np.maximum(qy,0))+np.minimum(np.maximum(qx,qy),0)-rr
        sd=(sd+wob[ix]).astype(F); cur=U.sd[ix]; b=sd<cur
        U.sd[ix]=np.where(b,sd,cur); U.id[ix]=np.where(b,k,U.id[ix]); U.lx[ix]=np.where(b,lx,U.lx[ix]); U.ly[ix]=np.where(b,ly,U.ly[ix])
    return U
def bond(m,nx,ny,joint,shift=0.5,jitter=0.0,seed=0,angle=0.0,sizej=0.0,pattern=None):
    """running/stack bond filling an m x m tile with nx x ny units; shift = offset of alternate rows (fraction). returns rects"""
    rng=np.random.default_rng(seed); w=m/nx; h=m/ny; R=[]
    for j in range(ny):
        o=(j%2)*shift*w if pattern is None else pattern(j)*w
        for i in range(nx): R.append([(i+0.5)*w+o+rng.normal(0,jitter),(j+0.5)*h+rng.normal(0,jitter),w-joint+rng.normal(0,sizej),h-joint+rng.normal(0,sizej),rng.normal(0,angle)])
    R=np.array(R); R[:,0]=np.mod(R[:,0],m); R[:,1]=np.mod(R[:,1],m); return R
def per(U,v,default=0.0):
    """per-unit values -> image"""
    v=np.asarray(v,F); o=np.where((U.id>=0)[...,None] if v.ndim==2 else U.id>=0,v[np.maximum(U.id,0)],default); return o.astype(F)
def even(U,B,k=.7):
    """pull the mean colour of every unit towards the common mean (k=1: identical means), so no single tile stands out when the pattern repeats"""
    I=U.id.ravel(); ok=I>=0; c=np.maximum(np.bincount(I[ok],minlength=U.n),1); mu=np.stack([np.bincount(I[ok],B.alb[...,j].ravel()[ok],minlength=U.n)/c for j in range(3)],1); g=mu.mean(0); B.alb=(B.alb*per(U,(g/np.maximum(mu,1e-4))**k,1.0)).astype(F); return B
def unit_tex(U,src,seed=0,scale=1.0,rots=(0,2),flip=True,offs=None):
    """texture every unit with its own random window of a seamless scan `src` (Lay). real scale kept. returns Lay sampled on U's grid"""
    rng=np.random.default_rng(seed); n=U.n; W=U.id.shape[0]; ou=rng.uniform(0,1,n); ov=rng.uniform(0,1,n) if offs is None else offs; rk=rng.choice(rots,n); fl=(rng.random(n)<0.5) if flip else np.zeros(n,bool)
    ang=rk*math.pi/2; ca=np.cos(ang); sa=np.sin(ang); f=np.where(fl,-1.0,1.0); I=np.maximum(U.id,0)
    lx=U.lx*f[I]; ly=U.ly; u=(ca[I]*lx+sa[I]*ly)/(src.m*scale)+ou[I]; v=(-sa[I]*lx+ca[I]*ly)/(src.m*scale)+ov[I]; q=lambda a: sample(a,u,v)
    sx,sy=q(src.sx),q(src.sy); lsx=(ca[I]*sx-sa[I]*sy)*f[I]; lsy=sa[I]*sx+ca[I]*sy; A=np.cos(U.r[:,4])[I]; B=np.sin(U.r[:,4])[I]
    return Lay(W,U.m,q(src.alb),q(src.h)*scale,q(src.rough),q(src.metal),q(src.ao),None,None,A*lsx-B*lsy,B*lsx+A*lsy)
def profile(sd,bevel,depth,k=2.0):
    """height profile of a unit edge: 0 on the face, falling to -depth over `bevel` metres outside->inside distance"""
    t=np.clip(-sd/bevel,0,1); return (-(1-t)**k*depth).astype(F)

# ------------------------------------------------------------------ export
def _down(x,k):
    h,w=x.shape[:2]; return x.reshape(h//k,k,w//k,k,*x.shape[2:]).mean((1,3)).astype(F)
def _half(x): return (x[0::2,0::2]+x[1::2,0::2]+x[0::2,1::2]+x[1::2,1::2])*0.25
def bleed(x):
    """premultiplied RGBA -> plain RGB whose fully transparent texels carry the colour of their neighbourhood (no dark fringes under bilinear filtering)"""
    lv=[x]
    while lv[-1].shape[0]>1: lv.append(_half(lv[-1]).astype(F))
    c=lv[-1][...,:3]/np.maximum(lv[-1][...,3:4],1e-6)
    for q in lv[-2::-1]:
        up=cv2.resize(c.astype(F),(q.shape[1],q.shape[0]),interpolation=cv2.INTER_LINEAR).reshape(q.shape[0],q.shape[1],3); t=np.clip(q[...,3:4]*16,0,1); c=up*(1-t)+q[...,:3]/np.maximum(q[...,3:4],1e-6)*t
    return c.astype(F)
def nvec(sx,sy):
    n=np.stack([-sx,sy,np.ones_like(sx)],-1); return n/np.linalg.norm(n,axis=-1,keepdims=True)
def softslope(L,knee=1.5,top=2.4):
    """bend slopes steeper than `knee` so none exceeds `top`: unit normals then survive BC5 without leaving the unit disc"""
    s=np.hypot(L.sx,L.sy); k=np.where(s>knee,(knee+(top-knee)*np.tanh((s-knee)/(top-knee)))/np.maximum(s,1e-6),1).astype(F); return L.sx*k,L.sy*k
def calm(L,top=.5,k=.35):
    """bring very bumpy scans back to a slope level that still shades cleanly at grazing sun: rms slope above `top` is compressed"""
    s=float(np.sqrt((L.sx**2+L.sy**2).mean()));
    if s>top: f=(top+k*(s-top))/s; L.sx=L.sx*f; L.sy=L.sy*f
    return L
def heal(L,r=5):
    """remove a step at the wrap-around border of a nearly seamless scan: half of the mismatch is spread over r px on either side"""
    def f(x):
        x=x.astype(F).copy()
        for ax in(0,1):
            y=np.moveaxis(x,ax,0); d=y[0]-y[-1]; g=.5*(np.abs(y[1]-y[0])+np.abs(y[-1]-y[-2])); d=np.sign(d)*np.maximum(np.abs(d)-g,0)
            for i in range(r): w=.5*(1-i/r)**2; y[i]-=d*w; y[-1-i]+=d*w
        return x
    return L.apply(f)
def despot(L,mask,shifts=None,grow=9,minpx=6,seed=1,tries=40,even=True):
    """cover single eye-catching things (a lime blob, a pale leaf) that would give the repeat away: each one is replaced by the best fitting other place of the same texture.
    shifts: allowed (rows, columns) moves in texels, e.g. whole bricks; None = anywhere"""
    W=L.W; M=cv2.dilate(np.tile(mask.astype(np.uint8),(2,2)),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*grow+1,)*2)); bad=M[:W,:W]|M[W:,W:]|M[W:,:W]|M[:W,W:]; n,lab,st,ce=cv2.connectedComponentsWithStats(M,connectivity=8); Y=gauss(L.alb,1.5); rng=np.random.default_rng(seed); K=[k for k in('alb','h','rough','metal','ao','sx','sy','op','tint') if getattr(L,k,None) is not None]; src={k:getattr(L,k).copy() for k in K}; done=0
    for c in range(1,n):
        if not(W/2<=ce[c][0]<1.5*W and W/2<=ce[c][1]<1.5*W) or st[c][4]<minpx: continue
        g=2*grow; x0,y0=st[c][0]-g,st[c][1]-g; xs=np.arange(x0,st[c][0]+st[c][2]+g); ys=np.arange(y0,st[c][1]+st[c][3]+g)
        if len(xs)>W//2 or len(ys)>W//2: continue
        a=np.zeros((len(ys),len(xs)),np.uint8); yy,xx=np.clip(ys,0,2*W-1),np.clip(xs,0,2*W-1); a=(lab[np.ix_(yy,xx)]==c).astype(np.uint8); ring=(cv2.dilate(a,np.ones((2*grow+1,)*2,np.uint8))>0)&(a==0); I=np.ix_(ys%W,xs%W); best=None
        for t in (shifts if shifts is not None else rng.integers(0,W,(tries,2))):
            J=np.ix_((ys+int(t[0]))%W,(xs+int(t[1]))%W)
            if (bad[J]&a).any() or (t[0]==0 and t[1]==0): continue
            e=float(np.abs(Y[J]-Y[I])[ring].mean())
            if best is None or e<best[0]: best=(e,J)
        if best is None: continue
        w=np.clip(cv2.GaussianBlur(a.astype(F),(0,0),grow*.35)*1.6,0,1); J=best[1]; k=np.clip(Y[I][ring].mean(0)/np.maximum(Y[J][ring].mean(0),1e-4),.6,1.6) if even else np.ones(3,F); done+=1
        for q in K:
            o=getattr(L,q); v=src[q][J]*(k if q=='alb' else 1); o[I]=o[I]*(1-(w[...,None] if q=='alb' else w))+v*(w[...,None] if q=='alb' else w)
    print(f'  despot: {done} places covered',flush=True); return L
def cover_lines(L,xs,inner=26,outer=84,seed=1,tries=80,feather=2.0):
    """cover straight vertical lines of a scan (joints at the columns xs, in texels) with other material of the same scan: of many shifted copies the best fitting one is let in between two least-error cuts.
    Height is integrated again from the slopes, so the groove leaves no trough behind."""
    W=L.W; rng=np.random.default_rng(seed); xs=[int(round(x))%W for x in xs]; clear=np.ones(W,bool)
    for x in xs: clear[(x+np.arange(-inner,inner+1))%W]=False
    f=np.stack([np.log(np.maximum(lum(L.alb),1e-3)),gauss(L.sx,1.),gauss(L.sy,1.)],-1); f=(f-avg(f[:,clear]))/(f[:,clear].std((0,1))+1e-6); c=np.arange(-outer,outer+1); k=outer-inner; step=W//(2*len(xs)); maps=[q for q in L.maps() if q!='h']; src={q:getattr(L,q).copy() for q in maps}
    def cut(e):
        """cheapest way from top to bottom, closed at the wrap-around because it is searched over two rounds"""
        E=np.concatenate([e,e],0); B=np.zeros(E.shape,np.int8); d=E[0].copy(); n=E.shape[1]; ix=np.arange(n)
        for i in range(1,len(E)): q=np.stack([np.r_[np.inf,d[:-1]],d,np.r_[d[1:],np.inf]]); j=q.argmin(0); d=E[i]+q[j,ix]; B[i]=j-1
        j=int(d.argmin()); p=np.zeros(len(E),np.int32)
        for i in range(len(E)-1,-1,-1): p[i]=j; j=j+int(B[i,j]) if i else j
        return np.r_[p[W:W+W//2],p[W//2:W]]
    for x in xs:
        cols=(x+c)%W; T=f[:,cols]; best=None
        for _ in range(tries):
            dy=int(rng.integers(W)); sc=(x+c+int(rng.choice([-1,1]))*step+int(rng.integers(-step//4,step//4+1)))%W
            if not clear[sc].all(): continue
            e=((f[(np.arange(W)+dy)%W][:,sc]-T)**2).sum(-1); m=float(np.minimum(e[:,:k],9).mean()+np.minimum(e[:,-k:],9).mean())
            if best is None or m<best[0]: best=(m,dy,sc,e)
        _,dy,sc,e=best; a=cut(e[:,:k])-outer; b=cut(e[:,-k:])+inner+1; w=(np.clip((c[None]-a[:,None])/feather+.5,0,1)*np.clip((b[:,None]-c[None])/feather+.5,0,1)).astype(F)
        for q in maps: o=getattr(L,q); v=src[q][(np.arange(W)+dy)%W][:,sc]; t=w[...,None] if o.ndim==3 else w; o[:,cols]=o[:,cols]*(1-t)+v*t
    L.sx-=L.sx.mean(); L.sy-=L.sy.mean(); L.h=integrate(L.sx,L.sy,L.m); return L
def stones(L,thr=-.25,core=5,S=1024):
    """number the single blocks of a scanned pavement: cores that stand above the joints, grown until they meet inside the joints. returns ids (W,W), their count, and a mask that is 0 in the joints"""
    from skimage.segmentation import watershed
    from scipy.spatial import cKDTree
    px=L.m/S; h=resize(L.h,S); f=gauss(h-gauss(h,.05/px),1.2); f=(f-np.median(f))/f.std(); T=np.tile(f,(2,2)); n,lab,st,ce=cv2.connectedComponentsWithStats(cv2.erode((T>thr).astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*core+1,)*2)),connectivity=4)
    ok=st[:,4]>.25*np.median(st[1:,4]); ok[0]=False; lab=np.where(ok[lab],lab,0); lab=watershed(-T,lab)[S//2:S//2+S,S//2:S//2+S]; u=np.unique(lab); c=np.mod(ce[u],S); t=cKDTree(c,boxsize=S); own=np.array([min(t.query_ball_point(p,4.)) for p in c]); k,own=np.unique(own,return_inverse=True); I=np.zeros(n,np.int64); I[u]=own; J=np.roll(I[lab],(S//2,S//2),(0,1)); r=L.W//S
    return np.repeat(np.repeat(J,r,0),r,1),len(k),resize(smooth(-1.1,-.25,f),L.W)
def _kvar(r):
    r=np.clip(r,0.02,0.99999); k=(3*r-r**3)/(1-r*r); return 1/k
def clear_blocks(q):
    """fully transparent 4x4 blocks get one even colour: BC7 then has nothing to trade against alpha and stores an exact 0 (varied colour under alpha 0 came back as 1..4 of 255)"""
    n=q.shape[0]
    if n<4: return q
    t=q.reshape(n//4,4,n//4,4,4).transpose(0,2,1,3,4).copy(); z=t[...,3].max((2,3))==0; m=(t[...,:3].astype(F).mean((2,3))+.5).astype(np.uint8)&254; t[...,:3]=np.where(z[...,None,None,None],m[:,:,None,None],t[...,:3]); return t.transpose(0,2,1,3,4).reshape(n,n,4)
def bc7(q,kind):
    """BC7 blocks of an RGBA8 level. The encoder's default weighs channels as if they were a picture (luma first, blue and alpha hardly): fine for nothing we store. 'colour': close to linear rgb; 'data': all channels alike;
    'cut': pictures with transparency - every block that holds fully transparent texels is taken from a second run in which alpha counts most, so nothing leaks outside the shape"""
    import etcpak
    def run(w):
        p=etcpak.BC7CompressBlockParams(); p.init_linear_weights(); p.m_perceptual=False; p.m_weights=list(w); p.m_uber_level=2; return np.frombuffer(etcpak.compress_bc7(q.tobytes(),q.shape[1],q.shape[0],p),np.uint8)
    if kind!='cut': return run((3,5,2,2) if kind=='colour' else (3,4,2,2))
    a=run((3,5,2,3)); n=q.shape[0]
    if n<4: return a
    b=run((1,1,1,40)); z=(q[...,3].reshape(n//4,4,n//4,4).min((1,3))==0)&(q[...,3].reshape(n//4,4,n//4,4).max((1,3))>0); return np.where(z.ravel()[:,None],b.reshape(-1,16),a.reshape(-1,16)).ravel()
def encode_set(L,size=1024,orm_size=512,alpha=None,hmin=None,hmax=None,rough_floor=0.045,coverage=True):
    """Lay -> (maps meta, arrays, uint8 previews). alpha: None|'opacity'|'tint'. roughness mips absorb the normal variance they lose (no specular shimmer)."""
    import etcpak, gtex
    W=L.W; assert W%size==0; k=W//size
    alb=np.clip(L.alb,0,1); a=np.ones((W,W),F)
    if alpha=='opacity': a=np.clip(L.op,0,1)
    elif alpha=='tint': a=0.6+0.4*np.clip(L.tint,0,1)
    A=np.concatenate([alb*a[...,None],a[...,None]],-1) if alpha=='opacity' else np.concatenate([alb,a[...,None]],-1); A=_down(A,k)
    N=_down(nvec(*softslope(L)),k); lo=np.percentile(L.h[::4,::4],0.2) if hmin is None else hmin; hi=np.percentile(L.h[::4,::4],99.8) if hmax is None else hmax; hs=max(hi-lo,1e-5); H=np.clip((L.h-lo)/hs,0,1)
    ko=W//orm_size; O=_down(np.stack([np.clip(L.ao,0,1),np.clip(L.rough,rough_floor,1)**4,np.clip(L.metal,0,1),H],-1),ko)
    meta={}; arr={}; prev={}
    def put(name,fmt,levels,w):
        meta[name]={'format':fmt,'width':w,'height':w,'mips':len(levels)}
        for i,b in enumerate(levels):
            q=np.ascontiguousarray(b); h_,w_=q.shape[:2]; arr[f'{name}.{i}']=np.frombuffer(etcpak.compress_bc5(q.tobytes(),w_,h_),np.uint8) if fmt.startswith('bc5') else bc7(q,'data' if name=='orm' else 'cut' if alpha=='opacity' else 'colour')
    # albedo
    lv=[]; x=A
    while True:
        c=bleed(x) if alpha=='opacity' else x[...,:3]; lv.append(np.concatenate([np.clip(l2s(np.clip(c,0,1))*255+0.5,0,255),np.clip(x[...,3:4]*255+0.5,0,255)],-1).astype(np.uint8))
        if x.shape[0]<=4: break
        x=_half(x)
    if alpha=='opacity' and coverage:   # keep alpha-test coverage in the mips
        cov=(lv[0][...,3]>127).mean()
        for q in lv[1:]:
            if cov<=0.001 or cov>=0.999: break
            al=q[...,3].astype(F)/255; lo_,hi_=0.3,4.0
            for _ in range(12):
                md=(lo_+hi_)/2
                if (np.clip(al*md,0,1)>0.5).mean()<cov: lo_=md
                else: hi_=md
            q[...,3]=np.clip(al*hi_*255+0.5,0,255).astype(np.uint8)
    if alpha=='opacity': lv=[clear_blocks(q) for q in lv]
    put('albedo','bc7-rgba-unorm-srgb',lv,size); prev['albedo']=lv[0]
    # normal: box-filtered unit vectors. xy keeps the plain mean (not re-normalised), so grain fades out with distance instead of turning into black/white noise at low sun; the lost variance goes into the roughness mips
    nl=[]; means=[]; x=N
    while True:
        r=np.linalg.norm(x,axis=-1); means.append(r); nl.append(np.clip(np.concatenate([x*127.5+127.5,np.full(x.shape[:2]+(1,),255)],-1)+0.5,0,255).astype(np.uint8))
        if x.shape[0]<=4: break
        x=_half(x)
    put('normal','bc5-rg-unorm',nl,size); prev['normal']=nl[0]
    ol=[]; x=O; d=int(round(math.log2(size/orm_size)))
    for i in range(20):
        r=means[min(i+d,len(means)-1)]; rr=r if r.shape[0]==x.shape[0] else resize(r,x.shape[0]); p4=x[...,1]; p4=np.clip(p4+np.minimum(2*_kvar(rr),0.55)*(.2+.8*smooth(.18,.5,np.power(p4,.25))),0,1)   # GGX: alpha^2 += 2/kappa of the von Mises-Fisher lobe of the averaged normals; polished faces keep most of their gloss (there the variance comes from a few joints)
        q=x.copy(); q[...,1]=np.power(p4,0.25); ol.append(np.clip(q*255+0.5,0,255).astype(np.uint8))
        if x.shape[0]<=4: break
        x=_half(x)
    put('orm','bc7-rgba-unorm',ol,orm_size); prev['orm']=ol[0]
    st={'avgAlbedo':[round(float(v),4) for v in A[...,:3].sum((0,1),dtype=np.float64)/max(A[...,3].sum(dtype=np.float64) if alpha=='opacity' else size*size,1e-6)],'avgRough':round(float(ol[0][...,1].mean()/255),3),'avgMetal':round(float(O[...,2].mean()),3),'heightScale':round(float(hs),5),'heightMean':round(float(H.mean()),3),'avgAO':round(float(O[...,0].mean()),3)}
    return meta,arr,prev,st
def tail_first(maps,arr):
    """array order = smallest mips first (albedo, normal, orm at every size) so one short range request brings a usable low-resolution set"""
    o=['albedo','normal','orm']; return dict(sorted(arr.items(),key=lambda kv:(maps[kv[0].split('.')[0]]['width']>>int(kv[0].split('.')[1]),o.index(kv[0].split('.')[0]))))
def save_set(path,L,extra=None,**kw):
    from gbin import write_gbin
    meta,arr,prev,st=encode_set(L,**kw); n=write_gbin(path,{'kind':'gtex','maps':meta,**st,'metres':L.m,**(extra or {})},tail_first(meta,arr)); return n,prev,st
def preview(L,size=1024,exposure=1.0,light=(-0.55,0.6,0.58),reps=1,amb=0.35):
    """quick sun+sky look at a layer (sRGB uint8). light = direction to light in (right, up, out)"""
    k=max(1,L.W//size); n=nvec(_down(L.sx,k),_down(L.sy,k)); l=np.array(light,F); l/=np.linalg.norm(l); a=_down(L.alb,k); d=np.clip(n@l,0,None); ao=_down(L.ao,k); r=np.clip(_down(L.rough,k),0.08,1); h=l+np.array([0,0,1],F); h/=np.linalg.norm(h); nh=np.clip(n@h,0,1); al=r*r; D=al*al/(np.pi*((nh*nh)*(al*al-1)+1)**2)
    M=_down(L.metal,k)[...,None]; f0=mix(np.full_like(a,0.04),a,M); c=a*(1-M)*(d[...,None]*np.array([1.03,0.96,0.86],F)+amb*ao[...,None]*np.array([0.86,0.97,1.12],F))+f0*(D*0.25*d)[...,None]*np.pi*0.6+f0*amb*ao[...,None]*0.7
    c=l2s(np.clip(c*exposure,0,1)); c=(np.clip(c,0,1)*255+0.5).astype(np.uint8); return np.tile(c,(reps,reps,1)) if reps>1 else c
def jpg(path,rgb8,q=90): os.makedirs(os.path.dirname(path),exist_ok=True); cv2.imwrite(path,cv2.cvtColor(rgb8,cv2.COLOR_RGB2BGR),[cv2.IMWRITE_JPEG_QUALITY,q]); return path
def png(path,x): os.makedirs(os.path.dirname(path),exist_ok=True); cv2.imwrite(path,x if x.ndim==2 else cv2.cvtColor(x,cv2.COLOR_RGBA2BGRA if x.shape[2]==4 else cv2.COLOR_RGB2BGR),[cv2.IMWRITE_PNG_COMPRESSION,2]); return path
