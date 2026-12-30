"""Bare-earth heights around the play box: SRTM (building noise removed, sea cliffs rebuilt) joined to geo/build/dtm.npz.  belt() -> dict, far() -> dict, wide() -> dict (cached in geo/build/world)"""
from geo import *
import cv2
BUILD=path('geo/build/world'); os.makedirs(BUILD,exist_ok=True)
def land_raster(X,Z,step,href):
    U,P,x0,z0,m=landmask(X,Z,step)
    for p in P:
        r=np.zeros(X.shape,np.uint8); cv2.fillPoly(r,[np.int32((np.array(p.exterior.coords)-[x0,z0])/step*256)],1,shift=8); q=href[r>0]
        if q.size==0: continue
        if np.median(q)>1.0 or p.area<3e7: m|=r
    return m>0
def drop(X,Z): return (X*X+Z*Z)/(2*7.33e6)                                             # earth curvature with refraction, seen from the origin
def belt():
    """16 m grid, +-8192 m"""
    st=16.; X,Z=grid(-8192,-8192,st,1025); D=Mosaic('dem',14,terr); h0=D(X,Z).astype(np.float32); L=land_raster(X,Z,st,h0); h=np.where(L,np.maximum(h0,.5),0)
    w=L.astype(np.float32); g=lambda a,s:ndi.gaussian_filter(a*w,s/st)/np.maximum(ndi.gaussian_filter(w,s/st),1e-3)    # land-only blur
    mean=g(h,220); rough=np.sqrt(np.maximum(g(h*h,220)-mean**2,0)); d=ndi.distance_transform_edt(L)*st
    far=np.where(L,h,0); inland=ndi.maximum_filter(g(h,40),size=int(520/st)); hill=(rough>9)&(d>700); hill=ndi.binary_opening(hill,iterations=2); hills=ndi.gaussian_filter(ndi.binary_dilation(hill,iterations=6).astype(np.float32),4)
    morro=ndi.gaussian_filter(((X>-1200)&(X<4300)&(Z>5150)).astype(np.float32),3)        # Morro Solar: natural slopes down to the sea
    hills=np.maximum(hills,morro); low=ndi.percentile_filter(np.where(L,h,200),25,size=5); plain=g(np.where(L,low,0),75)
    # sea cliffs: the plateau edge is where SRTM crosses half height; make it 45-60 deg with a flat strip (road, beach) below
    top=np.clip(ndi.maximum_filter(plain,size=int(420/st)),0,90); base=np.clip(1.6+d*.018,1.6,6); r=np.clip((g(h,28)-base)/np.maximum(top-base,8),0,1); t=np.clip((r-.36)/.24,0,1); s=t*t*(3-2*t); cl=base+(np.maximum(plain,top*.93)-base)*s
    k=np.clip((900-d)/300,0,1)*(top>14)*np.clip((top-14)/8,0,1); shore=plain*(1-k)+cl*k; H=shore*(1-hills)+h*hills; H=np.where(L,np.maximum(H,np.minimum(.4+d*.05,2.5)),0)
    dsea=ndi.distance_transform_edt(~L)*st; H=np.where(L,H,np.maximum(-1.2-dsea*.035,-16))
    a,ax,az,ast=dtm(); xb,zb=ax+(a.shape[1]-1)*ast,az+(a.shape[0]-1)*ast; u=(X-ax)/ast; v=(Z-az)/ast; inside=(X>=ax)&(X<=xb)&(Z>=az)&(Z<=zb)
    B=ndi.map_coordinates(a,[np.clip(v,0,a.shape[0]-1),np.clip(u,0,a.shape[1]-1)],order=1); out=np.hypot(np.maximum(np.maximum(ax-X,X-xb),0),np.maximum(np.maximum(az-Z,Z-zb),0))
    # difference at the border fades out over 900 m, only between land and land
    cx=np.clip(X,ax+16,xb-16); cz=np.clip(Z,az+16,zb-16); ic=((cx+8192)/st+.5).astype(int); jc=((cz+8192)/st+.5).astype(int); dif=ndi.gaussian_filter(np.where(L,B-H,0),2)[jc,ic]*(L[jc,ic]&L); dif=ndi.gaussian_filter(np.where(inside,B-H,dif),2)*np.where(L,1,.0); f=np.clip(1-out/900,0,1); f=f*f*(3-2*f)
    H=np.where(inside,B,H+dif*f); return dict(h=H.astype(np.float32),land=L,x0=-8192.,z0=-8192.,step=st,hills=hills)
def far(b):
    """64 m grid, +-32768 m"""
    st=64.; X,Z=grid(-32768,-32768,st,1025); D=Mosaic('dem',12,terr); h=D(X,Z).astype(np.float32); L=land_raster(X,Z,st,h); H=np.where(L,np.maximum(ndi.gaussian_filter(h,.6),2.),-20.)
    i=(np.abs(X)<=8192)&(np.abs(Z)<=8192); u=(X+8192)/16; v=(Z+8192)/16; q=ndi.map_coordinates(b['h'],[np.clip(v,0,1024),np.clip(u,0,1024)],order=1); o=np.maximum(np.abs(X),np.abs(Z))-8192; f=np.clip(1-o/1500,0,1); H=np.where(i,q-6,np.where(L,H*(1-f)+f*np.where(q>0,q,H),H)); return dict(h=H.astype(np.float32),land=L,x0=-32768.,z0=-32768.,step=st)
def wide(b):
    """512 m grid, -59 .. +139 km east-west: the high Andes"""
    st=256.; n=1025; x0,z0=-131072.,-131072.; X,Z=grid(x0,z0,st,n); D=Mosaic('dem',9,terr); x1=np.clip(X,-58000,138000); z1=np.clip(Z,-138000,138000); h=D(x1,z1).astype(np.float32); sea=(h<3); H=np.where(sea,-60,h); H=np.where(X<-58000,-60,H); o=np.maximum(np.abs(X),np.abs(Z)); H=np.where(o<32768,H-60,H); return dict(h=H.astype(np.float32),land=~sea,x0=x0,z0=z0,step=st)
def shade(h,st,ve=1.6):
    gz,gx=np.gradient(h*ve,st); n=1/np.sqrt(gx**2+gz**2+1); return np.clip((-gx*-.6-gz*-.6+1)*n/1.3,0,1)
if __name__=='__main__':
    o=sys.argv[1] if len(sys.argv)>1 else None; b=belt(); f=far(b); w=wide(b); pickle.dump(dict(belt=b,far=f,wide=w),open(BUILD+'/heights.pkl','wb'),protocol=5)
    for n,q in dict(belt=b,far=f,wide=w).items() if o else (): # preview pictures into the given folder
        s=shade(q['h'],q['step']); l=q['land']; im=np.stack([s*(.35+.65*l),s*(.45+.55*l),s*(.8+.2*l)],-1); Image.fromarray((im*255).astype(np.uint8)).save(f'{o}/hs_{n}.png'); print(n,q['h'].min(),q['h'].max(),l.mean())
