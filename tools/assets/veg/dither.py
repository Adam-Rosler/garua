"""Cut-out textures for distant foliage.  Leaves are far smaller than a texel there, so opacity is a true coverage.  A plain threshold melts it into blobs; here EVERY mip level is thresholded against
blue noise, which keeps the transparency, the grain and the outline of a crown at every distance.  Same file format as tools/common/gtex.py."""
import os, sys, numpy as np, etcpak
from scipy import ndimage as ndi
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[HERE,os.path.join(HERE,'..','..','common')]
from gbin import write_gbin; from leafscan import enc
def blue(n=128,seed=5):
    """tiling blue noise 0..1 (iterated high pass + rank transform)"""
    r=np.random.default_rng(seed).random((n,n))
    for _ in range(40): h=r-ndi.gaussian_filter(r,1.5,mode='wrap'); r=np.argsort(np.argsort(h.ravel())).reshape(n,n)/(n*n-1)
    return r.astype(np.float32)
BN=blue()
def noise(h,w,level=0): return np.tile(np.roll(BN,(level*37,level*53),(0,1)),(-(-h//128),-(-w//128)))[:h,:w]
def alpha(c,level,centre=.5,k=1.6,amp=1.): return np.where(c>.004,np.clip(centre+(c*1.02-.01-.5-(noise(*c.shape,level)-.5)*amp)*k,0,1),0)
def cover(c,gain,solid): c=1-(1-np.clip(c,0,1))**gain; t=np.clip((c-.70)/.22,0,1); return np.minimum(c+solid*t*t*(3-2*t),1.02)
def widen(rough4,r):
    """roughness of a texel whose unit normals average to length r (rough4 = mean roughness^4 = alpha^2): the orientations that vanish in the mean widen the highlight (von Mises-Fisher lobe).  Without this a distant crown shines like one lacquered leaf"""
    r=np.clip(r,1e-3,.99999); return np.clip(rough4+2*(1-r*r)/(r*(3-r*r)),0,1)**.25
def half(x): return (x[0::2,0::2]+x[1::2,0::2]+x[0::2,1::2]+x[1::2,1::2])*.25
def save(out,rgb,cov,nrm,orm,extra=None,centre=.5,grain=.0,gain=(1.,),solid=0.,wood=None):
    """gain per mip: opacity c becomes 1-(1-c)^gain; solid closes the pinholes in nearly opaque parts, grain makes them dark gaps instead.  wood (0..1 per texel) marks trunks and limbs: hardly dithered, or thin trunks turn into dashes.  rgb linear and filled below the holes, cov true coverage 0..1, nrm unit vectors, orm 0..1 (stored at half size).  Returns bytes written"""
    u8=lambda x:(np.clip(x,0,1)*255+.5).astype(np.uint8); S=cov.shape[0]; w=np.maximum(cov,2e-3)[...,None].astype(np.float32); arr={}; lv=0; c=cov.astype(np.float32); A,N,O,Q=rgb*w,nrm*w,orm*w,orm[...,1:2]**4*w; W=w*0 if wood is None else np.asarray(wood,np.float32)[...,None]*w; meta={'kind':'gtex','maps':{},**(extra or {})}
    def bc(img,kind): b=np.ascontiguousarray(img if img.shape[2]==4 else np.concatenate([img,np.full(img.shape[:2]+(4-img.shape[2],),255,np.uint8)],2)); h,q=b.shape[:2]; return np.frombuffer((etcpak.compress_bc5 if kind=='n' else etcpak.compress_bc7)(b.tobytes(),q,h),np.uint8)
    while True:
        s=c.shape[0]; q=(W/w)[...,0]; col=np.clip(A/w,0,1)*(1+grain*(1-q[...,None])*(.5-noise(s,s,lv)[...,None])); cc=cover(c,gain[min(lv,len(gain)-1)],solid)*(1-q)+c*q; am=1-q*(1-(.35,.5,.7,.9,1.)[min(lv,4)]); n=N/w; n=n/np.maximum(np.linalg.norm(n,axis=-1,keepdims=True),1e-6)
        arr[f'albedo.{lv}']=bc(np.concatenate([u8(enc(np.clip(col,0,1))),u8(alpha(cc,lv,centre,amp=am))[...,None]],2),'c'); arr[f'normal.{lv}']=bc(u8(n*.5+.5),'n')
        if lv: o=O/w; o[...,1]=widen((Q/w)[...,0],np.linalg.norm(N/w,axis=-1)); arr[f'orm.{lv-1}']=bc(u8(o),'c')
        if s==4: break
        A,N,O,Q,W,w,c=half(A),half(N),half(O),half(Q),half(W),half(w),half(c); lv+=1
    for k,f,s in(('albedo','bc7-rgba-unorm-srgb',S),('normal','bc5-rg-unorm',S),('orm','bc7-rgba-unorm',S//2)): meta['maps'][k]={'format':f,'width':S if k!='orm' else s,'height':S if k!='orm' else s,'mips':lv+1 if k!='orm' else lv}
    return write_gbin(out,meta,dict(sorted(arr.items(),key=lambda e:e[1].size)))
