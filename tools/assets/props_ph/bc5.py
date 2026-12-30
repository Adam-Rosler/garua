"""BC5 for normal maps from FLOAT input (0..255).  The common encoder rounds to 8 bits first; on smooth glossy things that shows as 4 x 4 squares in the reflection.
A BC4 block holds eight steps between two 8 bit end points, so averages of a larger source keep their fractions (1/7 level where the surface is even)."""
import numpy as np, cv2
OFF=(0.,.05,.11)                       # how far the end points may move inwards, share of the range
def blocks(v): h,w=v.shape; return v.reshape(h//4,4,w//4,4).transpose(0,2,1,3).reshape(-1,16)
def bc4(v):
    """HxW float -> (N,8) uint8, blocks in row order"""
    b=blocks(np.clip(v,0,255).astype(np.float32)); lo,hi=b.min(1),b.max(1); r=hi-lo; best=np.full(len(b),np.inf,np.float32); E0=np.zeros(len(b),np.float32); E1=np.zeros(len(b),np.float32); T=np.zeros(b.shape,np.uint8); seen=set()
    for i in OFF:
        for j in OFF:
            e1=np.floor(lo+i*r); e0=np.ceil(hi-j*r); e0=np.where(e0<=e1,e1+1,e0); s=e0>255; e0=np.where(s,255,e0); e1=np.where(s,np.minimum(e1,254),e1); d=(e0-e1)[:,None]; t=np.clip(np.floor((b-e1[:,None])/d*7+.5),0,7); q=((e1[:,None]+d*t/7-b)**2).sum(1); k=q<best-1e-6
            if k.any(): best[k]=q[k]; E0[k]=e0[k]; E1[k]=e1[k]; T[k]=t[k].astype(np.uint8)
    c=np.array([1,7,6,5,4,3,2,0],np.uint64)[T]; bits=(c<<(np.arange(16,dtype=np.uint64)*3)).sum(1,dtype=np.uint64); o=np.zeros((len(b),8),np.uint8); o[:,0]=E0; o[:,1]=E1
    for k in range(6): o[:,2+k]=(bits>>np.uint64(8*k))&np.uint64(255)
    return o
def dec4(o,h,w):
    """(N,8) uint8 -> HxW float32, exact like the GPU"""
    o=o.astype(np.int64); a,b=o[:,:1].astype(np.float32),o[:,1:2].astype(np.float32); bits=sum(o[:,2+k]<<(8*k) for k in range(6)); c=(bits[:,None]>>(np.arange(16)*3))&7; m=a>b
    v=np.where(m,np.where(c==0,a,np.where(c==1,b,((8-c)*a+(c-1)*b)/7)),np.where(c==0,a,np.where(c==1,b,np.where(c==6,0,np.where(c==7,255,((6-c)*a+(c-1)*b)/5))))); return v.reshape(h//4,w//4,4,4).transpose(0,2,1,3).reshape(h,w).astype(np.float32)
def deband(a,tol=1.1,sig=(3.,8.,20.)):
    """8 bit jpeg normals of even glossy surfaces are plateaus of one level (0.45 deg), a mirror shows every edge of them.  Where the map strays less than tol levels from
    its own average over sig texels nothing but rounding is lost by taking that average; everything with real relief stays as it is"""
    f=a[...,:3].astype(np.float32); o=f.copy()
    for s in sig:                      # the wide averages are made at 1/2 and 1/4 of the size
        q=1 if s<6 else 2 if s<16 else 4; n=f.shape[0]//q; k=int(s/q)|1; E=lambda m:cv2.erode(m,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(k,k))); up=lambda x,how:x if q==1 else cv2.resize(x,f.shape[1::-1],interpolation=how)
        g=up(cv2.GaussianBlur(f if q==1 else cv2.resize(f,(n,n),interpolation=cv2.INTER_AREA),(0,0),s/q),cv2.INTER_CUBIC); d=np.abs(f[...,:2]-g[...,:2]); m=(np.maximum(d[...,0],d[...,1])<=tol).astype(np.uint8)
        if s<4: m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))
        if q>1: m=(cv2.resize(m*255,(n,n),interpolation=cv2.INTER_AREA)>254).astype(np.uint8)
        m=E(m)
        if m.any(): o+=(g-o)*up(cv2.GaussianBlur(E(m).astype(np.float32),(0,0),s/q*.35)*m,cv2.INTER_LINEAR)[...,None]
    return o
def encode(a):
    """HxWx3 (uint8 or float 0..255, square power of two) -> [bc5 bytes per mip], box filtered as vectors and renormalised, down to 4 x 4"""
    f=a[...,:3].astype(np.float32); xy=f; f=f/127.5-1; r=[]
    while True:
        r.append(np.concatenate([bc4(xy[...,0]),bc4(xy[...,1])],1).ravel())
        if f.shape[0]<=4: return r
        f=(f[0::2,0::2]+f[1::2,0::2]+f[0::2,1::2]+f[1::2,1::2])*.25; xy=(f/np.maximum(np.linalg.norm(f,axis=2,keepdims=True),1e-6)+1)*127.5
def decode(d,w,h):
    """bc5 bytes -> HxWx3 float32 0..1 with z rebuilt"""
    o=np.frombuffer(d,np.uint8).reshape(-1,16); x,y=dec4(o[:,:8],h,w),dec4(o[:,8:],h,w); u,v=x/127.5-1,y/127.5-1; return np.stack([x/255,y/255,np.sqrt(np.clip(1-u*u-v*v,0,1))*.5+.5],2)
