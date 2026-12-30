"""dkit - decal canvas: 1024 px square texture that covers w x h real metres (non-square allowed; every noise, blur and slope is metric)."""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from mkit import *
from letters import *
N=1024; DEC={}
def dec(name,size,blend='alpha',surf='any',tile='',kind='',desc='',wA=1.,wN=1.,wR=1.,tint=False,rot='free',open='',**k):
    """open: sides (t b l r) that are meant to stand against an edge in the world (ledge, ground line, vent); every other side fades to alpha 0"""
    def d(f): DEC[name]=dict(open=open,fn=f,size=list(size),blend=blend,surface=surf,tile=tile,kind=kind or name.rsplit('_',1)[0],desc=desc,wAlbedo=wA,wNormal=wN,wRough=wR,tintable=tint,rotate=rot,**k); return f
    return d
class C:
    """canvas w x h metres. x right, y down (metres), origin top-left; X,Y centred copies"""
    def __init__(s,w,h):
        s.w,s.h=w,h; s.px,s.py=w/N,h/N; s.x,s.y=np.meshgrid(((np.arange(N)+.5)*s.px).astype(F),((np.arange(N)+.5)*s.py).astype(F)); s.X=s.x-w/2; s.Y=s.y-h/2
    def n(s,seed,beta,lmax,lmin,ax=1.,ay=1.):
        """gaussian noise with wavelengths lmax..lmin metres, ax/ay stretch"""
        fx=(np.fft.rfftfreq(N)*N/s.w*ax)[None]; fy=(np.fft.fftfreq(N)*N/s.h*ay)[:,None]; f=np.sqrt(fx*fx+fy*fy); f[0,0]=1e9; r=np.fft.irfft2(np.fft.rfft2(np.random.default_rng(seed).standard_normal((N,N)))*f**(-beta/2)*(1-np.exp(-(f*lmax)**4))*np.exp(-(f*lmin)**4),s=(N,N)); return ((r-r.mean())/(r.std()+1e-9)).astype(F)
    def blur(s,x,m): return cv2.GaussianBlur(np.asarray(x,F),(0,0),sigmaX=max(m/s.px,.05),sigmaY=max(m/s.py,.05),borderType=cv2.BORDER_REFLECT)
    def grad(s,h): gy,gx=np.gradient(np.asarray(h,F)); return gx/s.px,gy/s.py
    def scan(s,L,seed=0,rep=1.0):
        """window of a (periodic) material layer at true scale"""
        r=np.random.default_rng(seed); u=(s.x*rep)/L.m+r.random(); v=(s.y*rep)/L.m+r.random(); g=lambda a: sample(a,u,v); q=Lay(N,1.,g(L.alb),g(L.h)/rep,g(L.rough),g(L.metal),g(L.ao),None,None if L.tint is None else g(L.tint),g(L.sx),g(L.sy)); return q
    def edge(s,m=.06,seed=1,l=1,r=1,t=1,b=1,am=.5):
        """1 inside, 0 at the borders, ragged"""
        d=np.full((N,N),9.,F); 
        if l: d=np.minimum(d,s.x)
        if r: d=np.minimum(d,s.w-s.x)
        if t: d=np.minimum(d,s.y)
        if b: d=np.minimum(d,s.h-s.y)
        return smooth(m*.12,m,d*(1+am*.5*np.clip(s.n(seed,1.8,m*3,m*.15),-1.5,1.5)))
    def lines(s,L): return dist_to(L,N,N,s.px,s.py)
    def poly(s,P): return fillpoly(P,N,N,s.px,s.py)
def D(c,alb,a,h=0.,rough=.8,metal=0.,ao=1.,sx=None,sy=None):
    f=lambda v: np.full((N,N),v,F) if np.isscalar(v) else np.asarray(v,F); al=(np.ones((N,N,3),F)*np.asarray(alb,F)).astype(F); H=f(h); gx,gy=c.grad(H)
    L=Lay(N,1.,al,H,np.clip(f(rough),.03,1),f(metal),np.clip(f(ao),0,1),np.clip(f(a),0,1),None,gx if sx is None else gx+sx,gy if sy is None else gy+sy); return L
_W={}
def wearfield():
    if 'w' not in _W: P=ph('painted_concrete'); a=np.maximum(P.alb,1e-4); P.tint=gauss(np.log(a[...,1]/a[...,0]).astype(F),.7); _W['w']=P
    return _W['w']
def worn(c,seed,keep=.85,soft=.14,stretch=1.):
    """paint-survival mask from a scanned painted slab, metric scale"""
    q=c.scan(wearfield(),seed,stretch); f=q.tint+.10*c.n(seed+1,1.2,.02,.004); th=float(np.quantile(f,1-keep)); return smooth(th-soft,th+soft*.7,f),q
def over(dst,src,a): return dst*(1-a[...,None])+np.asarray(src,F)*a[...,None]
def spray(c,d,r,seed,soft=.30,speck=.55):
    """aerosol coverage around a stroke skeleton: d distance (m), r radius (m)"""
    n=c.n(seed,1.0,r*1.2,r*.12); co=smooth(r*(1+soft),r*(1-soft),d+r*.10*n); rng=np.random.default_rng(seed+1); w=rng.random((N,N)).astype(F); w=cv2.GaussianBlur(w,(0,0),.75); w=(w-w.mean())/w.std(); p=np.exp(-np.clip(d-r*.8,0,None)/(r*.55)); sp=smooth(2.0,2.6,w+1.9*p*speck+.0)*np.clip(p*1.6,0,1)*(d>r*.7); return np.clip(np.maximum(co,sp*.85),0,1)
def drips(c,lines,r,n,seed,length=(.05,.35),wid=.16):
    rng=np.random.default_rng(seed); P=np.vstack(lines); out=np.zeros((N,N),F)
    for _ in range(n):
        q=P[rng.integers(len(P))]; l=min(rng.uniform(*length)*rng.random()**.5,max(c.h-q[1]-.06,.01)); x0=q[0]+rng.normal(0,r*.3); t=np.clip((c.y-q[1])/l,0,1); rr=r*wid*(1-.45*t)+r*.03; cx=x0+.10*r*np.sin(c.y*31+q[0]*17); d=np.hypot(c.x-cx,np.where(c.y<q[1],q[1]-c.y,np.where(c.y>q[1]+l,c.y-q[1]-l,0))); b=np.hypot(c.x-cx,c.y-(q[1]+l))-r*wid*.85; out=np.maximum(out,np.maximum(smooth(c.px*1.2,-c.px*1.2,d-rr),smooth(c.px*1.2,-c.px*1.2,b)))
    return out
