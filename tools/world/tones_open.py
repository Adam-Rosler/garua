"""ART DIRECTION ONLY. Authored palette and terrain-derived cliff coordinates.
Reads height.gbin only. No aerial imagery or WFS-derived surfaces, trees or offsets.
"""
import os, sys, json, time, pickle, numpy as np, cv2
from concurrent.futures import ProcessPoolExecutor
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..')); sys.path[:0]=[ROOT+'/tools/common']
from gbin import read_gbin, write_gbin
TX0,TX1,TZ0,TZ1=-29,28,-21,20; NTX=TX1-TX0+1; NTZ=TZ1-TZ0+1; C=32; PX=16; N=C*PX   # cells per tile, pixels per cell, pixels per tile (0.25 m)
DATA=os.environ.get('GARUA_GROUND',ROOT+'/public/data'); OUT=ROOT+'/geo/build/world/tones.npz';   # GARUA_GROUND = another folder with ground/, height.gbin (tiles that are not published yet)
NX,NZ=NTX*C,NTZ*C
def G(a,s): return cv2.GaussianBlur(a.astype(np.float32),(0,0),s,borderType=cv2.BORDER_REPLICATE)
def cliff(t0):
    """metres along the edge and height on the slope, from the terrain alone"""
    from scipy.ndimage import maximum_filter, minimum_filter
    from scipy.spatial import cKDTree
    m,a=read_gbin(DATA+'/height.gbin'); h=(a['h'].reshape(m['nz'],m['nx'])*m['scale']+m['offset']).astype(np.float32); st=m['step']; n2,m2=NZ//2,NX//2
    X=(TX0*128+(np.arange(m2)+.5)*8-m['x0'])/st; Z=(TZ0*128+(np.arange(n2)+.5)*8-m['z0'])/st; H=cv2.remap(cv2.GaussianBlur(h,(0,0),2),*np.meshgrid(X.astype(np.float32),Z.astype(np.float32)),cv2.INTER_LINEAR)
    hi,lo=maximum_filter(H,13),minimum_filter(H,13); hi,lo=G(hi,2),G(lo,2); rel=np.clip((H-lo)/np.maximum(hi-lo,1e-3),0,1); gz,gx=np.gradient(G(H,1.),8.); band=(hi-lo>14)&(H>1.5); s=np.zeros((n2,m2),np.float32); Hs=cv2.GaussianBlur(cv2.resize(H,(m2*2,n2*2),interpolation=cv2.INTER_CUBIC),(0,0),4.5); sm=(Hs>36).astype(np.uint8)
    cs,_=cv2.findContours(sm,cv2.RETR_LIST,cv2.CHAIN_APPROX_NONE); P=[]; S=[]; at=100.
    for c in sorted(cs,key=len,reverse=True):
        c=c[:,0,:].astype(np.float32)
        if len(c)<20: continue
        c=np.stack([G(c[:,0:1],3.)[:,0],G(c[:,1:2],3.)[:,0]],1); c=c[(c[:,0]>1.5)&(c[:,1]>1.5)&(c[:,0]<m2*2-2.5)&(c[:,1]<n2*2-2.5)]
        if len(c)<20: continue
        w=c*4+[TX0*128+2,TZ0*128+2]; d=np.r_[0,np.cumsum(np.hypot(*np.diff(w,axis=0).T))]; e=np.arange(0,d[-1],1.); w=np.stack([np.interp(e,d,w[:,0]),np.interp(e,d,w[:,1])],1); P.append(w); S.append(at+e); at+=d[-1]+200
    P=np.concatenate(P); S=np.concatenate(S); jj,ii=np.nonzero(band); d,k=cKDTree(P).query(np.stack([TX0*128+ii*8+4,TZ0*128+jj*8+4],1)); s[jj,ii]=np.where(d<140,S[k],0); s=np.round(s*8)/8; print(f'cliffs {band.sum()*64/1e4:.0f} ha, edge {at/1000:.1f} km, {time.time()-t0:.0f} s'); return s,(rel*255).round().astype(np.uint8)*(s>0)

def pack():
    t0=time.time();s,r=cliff(t0)
    zz,xx=np.ogrid[:NZ,:NX]
    # Two-bit quantisation. Neutral brightness is cell code 32, encoded with the game delta filter.
    T=np.full((4,NZ,NX),32,np.uint8)
    noise=np.sin(xx*.057+zz*.014)+np.cos(zz*.083-xx*.013)+.65*np.sin(xx*.314+zz*.231)
    T[2]=np.rint(32+noise*.72)
    T[3]=np.rint(28+5.1*noise)
    D=np.diff(np.diff(T.astype(np.int16),axis=2,prepend=0),axis=1,prepend=0).astype(np.uint8)
    co=np.rint(np.clip(119+noise*19,50,196)).astype(np.uint8)
    size=write_gbin(ROOT+'/public/data/stream/tone.gbin',dict(v=3,nx=NX,nz=NZ,cell=4,x0=TX0*128,z0=TZ0*128,nx2=NX//2,nz2=NZ//2,build=20261227),dict(t=D.reshape(-1),c=co.reshape(-1),s=np.round(s*8).astype(np.uint16).reshape(-1),r=r.reshape(-1).astype(np.uint8)),gz=True); print('tone.gbin',size,f'{time.time()-t0:.0f} s')
if __name__=='__main__':pack()
