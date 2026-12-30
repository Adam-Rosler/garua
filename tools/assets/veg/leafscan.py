"""Cuts single leaves / blades out of the CC0 ambientCG scan atlases -> upright, stem at the bottom, 256x512 tiles.
leaf(set,i) -> dict(rgb linear f32, a, nrm (tangent, +Y up), rough, aspect=width/length)     python leafscan.py -> index sheet for picking"""
import os, sys, glob, functools, numpy as np, cv2
from scipy import ndimage as ndi
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..','..')); SRC=os.path.join(ROOT,'assets_src/veg/acg')
TW,TH=256,512
def lin(a): a=a.astype(np.float32)/255; return np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4).astype(np.float32)
def enc(a): a=np.clip(a,0,1); return np.where(a<=.0031308,a*12.92,1.055*np.power(np.maximum(a,1e-9),1/2.4)-.055)
def _rd(s,m,flag=cv2.IMREAD_COLOR):
    f=glob.glob(f'{SRC}/{s}/{s}_2K-JPG_{m}.jpg'); return cv2.imread(f[0],flag) if f else None
@functools.lru_cache(8)
def comps(s,minfrac=.0012):
    op=_rd(s,'Opacity',0); m=op>110; m=ndi.binary_opening(m,iterations=1); lb,n=ndi.label(m); ar=ndi.sum(m,lb,range(1,n+1)); H,W=op.shape
    out=[]
    for i in np.argsort(-ar):
        if ar[i]<minfrac*H*W: break
        ys,xs=np.nonzero(lb==i+1); out.append((i+1,xs.min(),xs.max(),ys.min(),ys.max(),int(ar[i])))
    out.sort(key=lambda c:(round((c[3]+c[4])/2/(H/6)),c[1])); return lb,out,op
def upright(s,i,rot=None,flip=False):
    """rot: degrees CCW to turn the scan so that the stem points down (None = PCA, stem = narrow end)"""
    lb,cs,op=comps(s); l,x0,x1,y0,y1,_=cs[i]; ys,xs=np.nonzero(lb==l); p=np.stack([xs,ys],1).astype(float); c=p.mean(0)
    if rot is None:
        w,v=np.linalg.eigh(np.cov((p-c).T)); ax=v[:,1]; t=(p-c)@ax; o=(p-c)@v[:,0]
        a=o[t>np.percentile(t,88)].std(); b=o[t<np.percentile(t,12)].std()
        if a<b: ax=-ax                      # narrow end (stem) = negative side
        ang=np.degrees(np.arctan2(ax[1],ax[0]))+90
    else: ang=-rot
    if flip: ang+=180
    M=cv2.getRotationMatrix2D(tuple(c),ang,1.0); q=p@M[:,:2].T+M[:,2]; mn,mx=q.min(0)-3,q.max(0)+3; M[:,2]-=mn; w,h=(mx-mn).astype(int)+1
    g=lambda im,b:cv2.warpAffine(im,M,(int(w),int(h)),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_CONSTANT,borderValue=b)
    mask=cv2.dilate((lb==l).astype(np.uint8),np.ones((5,5),np.uint8)); a=g((op*mask),0).astype(np.float32)/255
    col=_rd(s,'Color')[...,::-1]; hole=cv2.erode((op>200).astype(np.uint8),np.ones((3,3),np.uint8))==0; ix=ndi.distance_transform_edt(hole,return_distances=False,return_indices=True); col=np.ascontiguousarray(col[ix[0],ix[1]])
    n=_rd(s,'NormalGL')[...,::-1].astype(np.float32)/127.5-1; r=np.radians(ang); nx=n[...,0]*np.cos(r)-n[...,1]*np.sin(r)*-1; ny=-n[...,0]*np.sin(r)+n[...,1]*np.cos(r)
    # image rotation by +ang (cv: CCW on screen) rotates tangent x,y the same way
    ca,sa=np.cos(r),np.sin(r); nx=n[...,0]*ca-n[...,1]*sa; ny=n[...,0]*sa+n[...,1]*ca; n=np.stack([nx,ny,n[...,2]],-1).astype(np.float32)
    ro=_rd(s,'Roughness',0); return dict(rgb=lin(g(col,(0,0,0))),a=a,nrm=g(n,(0,0,1)),rough=g(ro,128).astype(np.float32)/255,aspect=w/h)
@functools.lru_cache(256)
def leaf(s,i,rot=None,flip=False,w=TW,h=TH):
    d=upright(s,i,rot,flip); o={k:cv2.resize(d[k],(w,h),interpolation=cv2.INTER_AREA if d[k].shape[0]>h else cv2.INTER_CUBIC) for k in('rgb','a','nrm','rough')}; o['aspect']=d['aspect']; return o
if __name__=='__main__':
    sets=sys.argv[2:]; out=sys.argv[1]; rows=[]
    for s in sets:
        n=len(comps(s)[1]); r=[]
        for i in range(min(n,12)):
            d=leaf(s,i); im=(enc(d['rgb'])*d['a'][...,None]+.25*(1-d['a'][...,None])); im=(np.clip(im,0,1)*255).astype(np.uint8); w=max(8,int(170*min(d['aspect'],1.2))); im=cv2.resize(im,(w,170)); c=np.full((190,150,3),64,np.uint8); im=im[:, :150]; c[20:,:im.shape[1]]=im; c=np.ascontiguousarray(c); cv2.putText(c,f'{s[-7:]}:{i} {d["aspect"]:.2f}',(1,13),0,.4,(255,255,0),1); r.append(c)
        while len(r)<12: r.append(np.full((190,150,3),40,np.uint8))
        rows.append(np.concatenate(r,1))
    cv2.imwrite(out,np.concatenate(rows,0)[...,::-1])
