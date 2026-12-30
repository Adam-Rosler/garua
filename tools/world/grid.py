"""Which way the paving runs: the direction of the streets around every city block, so that slabs and pavers of plazas, lots and park paths lie parallel to the kerbs -> public/data/stream/grid.gbin
  a  u8[nz,nx]  cells of 8 m: angle of the paving in half degrees, 0 ... 179 (heading from +Z towards +X, modulo 90°)
One block = land that hangs together between the roadways and has one direction; land wider than 250 m (malecones, big parks) takes the streets within some 60 m of each place.
Run after the ground tiles or the roads changed: tools/.venv/bin/python tools/world/grid.py   (about 1 min)"""
import os, sys, time, numpy as np, cv2
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..')); sys.path[:0]=[ROOT+'/tools/common']
from gbin import read_gbin, write_gbin
from concurrent.futures import ProcessPoolExecutor
TX0,TX1,TZ0,TZ1=-29,28,-21,20; NTX=TX1-TX0+1; NTZ=TZ1-TZ0+1; DATA=os.environ.get('GARUA_GROUND',ROOT+'/public/data'); NX,NZ=NTX*128,NTZ*128; X0,Z0=TX0*128,TZ0*128
def surf(a):
    try: return a,(read_gbin(f'{DATA}/ground/{a[0]}_{a[1]}.gbin')[1]['surf'].reshape(128,128))
    except FileNotFoundError: return a,None
def peak(h):
    """the direction most metres of kerb have (histogram over 90 bins of 1 degree) with a fraction of a degree"""
    k=np.array([1,2,3,2,1.]); s=sum(np.roll(h,i-2,-1)*k[i] for i in range(5)); i=s.argmax(-1); t=np.deg2rad((np.arange(90)-i[...,None])*4.); w=h*(np.abs((np.arange(90)-i[...,None]+45)%90-45)<=4); return (i+.5+np.rad2deg(np.arctan2((w*np.sin(t)).sum(-1),(w*np.cos(t)).sum(-1)))/4)%90
def main():
    t0=time.time(); S=np.zeros((NZ,NX),np.uint8)
    with ProcessPoolExecutor(4) as ex:
        for (tx,tz),s in ex.map(surf,[(x,z) for z in range(TZ0,TZ1+1) for x in range(TX0,TX1+1)],chunksize=32):
            if s is not None: S[(tz-TZ0)*128:(tz-TZ0+1)*128,(tx-TX0)*128:(tx-TX0+1)*128]=s
    land=(~np.isin(S,(1,2,3,17,22,32))).astype(np.uint8); n,lab,st,_=cv2.connectedComponentsWithStats(land,connectivity=4); print(n,'pieces of land',f'{time.time()-t0:.0f} s')
    m,a=read_gbin(ROOT+'/public/data/net/roads.gbin'); off=a['l_off'].astype(int); P=a['pt'].reshape(-1,3); i0=np.setdiff1d(np.arange(len(P)-1),off[1:-1]-1); k=np.searchsorted(off,i0,'right')-1; ok=(a['l_kind'][k]==0)&(a['l_level'][k]==0); i0=i0[ok]; A,B=P[i0][:,[0,2]],P[i0+1][:,[0,2]]; d=B-A; L=np.hypot(*d.T); keep=L>.05; A,d,L=A[keep],d[keep],L[keep]; r=np.maximum(1,np.ceil(L/3)).astype(int); j=np.repeat(np.arange(len(L)),r); f=(np.arange(len(j))-np.repeat(np.r_[0,np.cumsum(r)[:-1]],r)+.5)/r[j]; Q=A[j]+d[j]*f[:,None]; w=L[j]/r[j]; t=d[j]/L[j][:,None]; ang=(np.degrees(np.arctan2(t[:,0],t[:,1]))%90).astype(int)%90
    # every 3 m of a lane look to both sides for the land it runs along
    hist=np.zeros((n,90),np.float32); C=64; loc=np.zeros((NZ//C,NX//C,90),np.float32); inside=lambda x,z:(x>=0)&(z>=0)&(x<NX)&(z<NZ)
    for s in (-1,1):
        todo=np.ones(len(Q),bool)
        for q in np.arange(1.5,16,1.):
            x=np.floor(Q[:,0]-t[:,1]*q*s-X0).astype(int); z=np.floor(Q[:,1]+t[:,0]*q*s-Z0).astype(int); g=todo&inside(x,z); g[g]=land[z[g],x[g]]>0; np.add.at(hist,(lab[z[g],x[g]],ang[g]),w[g]); np.add.at(loc,(z[g]//C,x[g]//C,ang[g]),w[g]); todo&=~g
    big=(st[:,2]>250)|(st[:,3]>250); alone=hist.sum(1)<20; one=peak(hist); print('blocks',int((~big&~alone).sum()),'large',int(big.sum()),'without a street',int(alone.sum()))
    ls=np.stack([cv2.GaussianBlur(loc[...,i],(0,0),1.) for i in range(90)],-1); wide=np.stack([cv2.GaussianBlur(loc[...,i],(0,0),6.) for i in range(90)],-1)+1e-6; here=np.where(ls.sum(-1)>8,peak(ls),peak(wide))
    c=lab[4::8,4::8].copy()   # the centre of a cell on a road takes the land beside it
    for dz in (0,3,6,1):
        for dx in (0,3,6,1): v=lab[dz::8,dx::8][:c.shape[0],:c.shape[1]]; c=np.where(land[4::8,4::8]*0+(c==0),v,c)
    zz,xx=np.mgrid[0:NZ//8,0:NX//8]; o=here[zz*8//C,xx*8//C]; use=(c>0)&~big[c]&~alone[c]; o=np.where(use,one[c],o); o=np.round(o*2).astype(int)%180
    size=write_gbin((ROOT+'/public/data/stream/' if DATA==ROOT+'/public/data' else ROOT+'/geo/build/world/')+'grid.gbin',dict(v=1,x0=X0,z0=Z0,cell=8,nx=NX//8,nz=NZ//8),dict(a=o.astype(np.uint8).reshape(-1)),gz=True); print('grid.gbin',size,f'{time.time()-t0:.0f} s')
    for n_,x,z in (('Larco',130,300),('Kennedy',-90,-60),('Pardo',-500,-240),('28 de Julio',300,560),('Arequipa',0,-900),('Cisneros',-900,480)): print(n_,o[(z-Z0)//8,(x-X0)//8]/2)
    cv2.imwrite(ROOT+'/geo/build/world/grid.png',cv2.applyColorMap((o*255/180).astype(np.uint8),cv2.COLORMAP_HSV))
if __name__=='__main__': main()
