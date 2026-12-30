"""Everything outside the built play rectangle: terrain rings, satellite albedo, neighbouring city, street strips, trees, light points.
 -> public/data/stream/horizon.gbin (terrain + road strips, meshes)  belt.gbin (building boxes, trees)  lights.gbin (night light points)   public/tex/stream/hz_*.gtex
Inputs: assets_src/world (fetch.py), geo/build/world/heights.pkl (heights.py).  Run: tools/.venv/bin/python tools/world/horizon.py [terrain|tex|city|lights] ..."""
import os, sys, pickle, time, json, numpy as np, shapely
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE)
from geo import *; import rtin; from heights import drop; sys.path.insert(0,os.path.join(HERE,'../common')); from gbin import write_gbin, read_gbin; from gtex import make_set
OUT=path('public/data/stream'); TEX=path('public/tex/stream'); BUILD=path('geo/build/world'); os.makedirs(OUT,exist_ok=True); os.makedirs(TEX,exist_ok=True); T0=time.time(); log=lambda *a:print(f'[{time.time()-T0:5.1f}]',*a,flush=True)
PLAY=(-3600.,-2600.,3640.,2680.); D=None
def data():
    global D
    if D is None: D=pickle.load(open(BUILD+'/heights.pkl','rb'))
    return D
def wkb(rows):
    """lon/lat WKB -> world x,z geometries"""
    return shapely.transform(shapely.from_wkb([bytes(b) for b in rows]),lambda c:np.stack(ll2xz(c[:,0],c[:,1]),1))
def box_dist(x,z,b): return np.hypot(np.maximum(np.maximum(b[0]-x,x-b[2]),0),np.maximum(np.maximum(b[1]-z,z-b[3]),0))
def hs(r,x,z,order=1): d=data()[r]; return ndi.map_coordinates(d['h'],[(np.asarray(z)-d['z0'])/d['step'],(np.asarray(x)-d['x0'])/d['step']],order=order,mode='nearest')
class Out:
    def __init__(s): s.c=[]; s.P=[]; s.N=[]; s.U=[]; s.I=[]; s.v=0; s.i=0
    def add(s,mat,p,n,u,idx,**k):
        """p world metres (n,3); splits nothing: caller passes sensible chunks"""
        o=np.round((p.min(0)+p.max(0))/2/16)*16; s.c.append(dict(mat=mat,o=[float(v) for v in o],v0=s.v,vn=len(p),i0=s.i,**{'in':int(idx.size)},**k)); s.P.append((p-o).astype(np.float32)); s.N.append(np.clip(np.round(n*127),-127,127).astype(np.int8)); s.U.append(u.astype(np.float32)); s.I.append(idx.astype(np.uint32).ravel()); s.v+=len(p); s.i+=idx.size
    def save(s,f,**m):
        n=np.concatenate(s.N); n=np.concatenate([n,np.full((len(n),1),127,np.int8)],1); return write_gbin(f,dict(v=1,chunks=s.c,**m),dict(pos=np.concatenate(s.P).ravel(),nrm=n.ravel(),uv=np.concatenate(s.U).ravel(),idx=np.concatenate(s.I)),gz=True)
GUT=16; TS=1024
def quad_uv(x,z,half,q):
    """uv inside texture quadrant q=(i,j) of a 2x2 atlas covering ±half, GUT texels gutter"""
    k=(TS-2*GUT)/TS; return np.stack([(x-(q[0]-1)*half)/half*k+GUT/TS,(z-(q[1]-1)*half)/half*k+GUT/TS],1)
def ring(O,name,hole,tol,mat,blocks,cull,half,quads):
    d=data()[name]; h=d['h']; n=h.shape[0]; X,Z=grid(d['x0'],d['z0'],d['step'],n); ex=np.zeros_like(h)
    if hole: 
        x0,z0,x1,z1=hole; e=((np.abs(X-x0)<1)|(np.abs(X-x1)<1))&(Z>=z0-1)&(Z<=z1+1)|((np.abs(Z-z0)<1)|(np.abs(Z-z1)<1))&(X>=x0-1)&(X<=x1+1); ex[e]=np.inf
    E=rtin.errors(h,ex); t=rtin.mesh(E,tol(X,Z)); c=t.mean(1)*d['step']+[d['x0'],d['z0']]
    if hole: t=t[~((c[:,0]>hole[0])&(c[:,0]<hole[2])&(c[:,1]>hole[1])&(c[:,1]<hole[3]))]
    hh=h[t[...,1],t[...,0]]; ld=d['land'][t[...,1],t[...,0]]; t=t[~((~ld.astype(bool)).all(1)&(hh.max(1)<cull))]; c=t.mean(1)*d['step']+[d['x0'],d['z0']]; gz,gx=np.gradient(h,d['step']); L=-d['x0']*2/blocks; b=np.clip(((c-[d['x0'],d['z0']])/L).astype(int),0,blocks-1); tot=0
    for j in range(blocks):
        for i in range(blocks):
            s=t[(b[:,0]==i)&(b[:,1]==j)]
            if not len(s): continue
            v,ix=rtin.index(s); x=v[:,0]*d['step']+d['x0']; z=v[:,1]*d['step']+d['z0']; y=h[v[:,1],v[:,0]]-drop(x,z); nn=np.stack([-gx[v[:,1],v[:,0]],np.ones(len(v)),-gz[v[:,1],v[:,0]]],1); nn/=np.linalg.norm(nn,axis=1,keepdims=True); p=np.stack([x,y,z],1); q=(0,0) if quads==1 else (int(i>=blocks//2),int(j>=blocks//2)); u=quad_uv(x,z,half,q) if quads==2 else np.stack([(x/half+1)/2,(z/half+1)/2],1)
            if hole:                                                                       # skirt under the built tiles
                on=((np.abs(x-hole[0])<1)|(np.abs(x-hole[2])<1))&(z>=hole[1]-1)&(z<=hole[3]+1)|((np.abs(z-hole[1])<1)|(np.abs(z-hole[3])<1))&(x>=hole[0]-1)&(x<=hole[2]+1); e=np.concatenate([ix[:,[0,1]],ix[:,[1,2]],ix[:,[2,0]]]); e=e[on[e].all(1)]
                if len(e): k=len(p); p=np.concatenate([p,p-[0,6,0]]); nn=np.tile(nn,(2,1)); u=np.tile(u,(2,1)); ix=np.concatenate([ix,np.stack([e[:,0],e[:,0]+k,e[:,1]],1),np.stack([e[:,1],e[:,0]+k,e[:,1]+k],1)]); ix=np.concatenate([ix,ix[-2*len(e):][:,::-1]])
            O.add(mat+(f'{q[1]*2+q[0]}' if quads==2 else ''),p,nn,u,ix,ring=name); tot+=len(ix)
    log(name,'triangles',tot)
def roads():
    import duckdb; q=duckdb.sql(f"select class,wkb from '{A}/belt_roads.parquet' where class in ('residential','secondary','tertiary','primary','living_street','motorway','unclassified','trunk')").fetchall(); W=dict(residential=7,living_street=6,unclassified=7,tertiary=9.5,secondary=12,primary=15,trunk=17,motorway=18); g=wkb([b for _,b in q]); w=np.array([W[c] for c,_ in q]); return g,w,np.array([c for c,_ in q])
def strips(O):
    """street surface and sidewalks of the first kilometre outside the tiles"""
    g,w,c=roads(); B=shapely.box(*TILES); reach=B.buffer(1300); k=shapely.intersects(g,reach); g=shapely.difference(shapely.intersection(g[k],reach),shapely.box(TILES[0]+.5,TILES[1]+.5,TILES[2]-.5,TILES[3]-.5)); w=w[k]
    P,ix=shapely.get_parts(shapely.segmentize(g,8.),return_index=True); w=w[ix]; keep=shapely.get_type_id(P)==1; P,w=P[keep],w[keep]; co,ci=shapely.get_coordinates(P,return_index=True)
    st=np.r_[0,np.nonzero(np.diff(ci))[0]+1]; last=np.r_[st[1:]-1,len(co)-1]; d=np.zeros_like(co); d[:-1]+=co[1:]-co[:-1]; d[last]=0; e=np.zeros_like(co); e[1:]=co[1:]-co[:-1]; e[st]=0; L1=np.linalg.norm(d,axis=1,keepdims=True); L2=np.linalg.norm(e,axis=1,keepdims=True); t=d/np.maximum(L1,1e-6)+e/np.maximum(L2,1e-6); t/=np.maximum(np.linalg.norm(t,axis=1,keepdims=True),1e-6); nr=np.stack([-t[:,1],t[:,0]],1); s=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(co,axis=0),axis=1))]); s-=s[st][np.cumsum(np.r_[0,np.diff(ci)!=0])]
    for mat,add,dy in(('sidewalk_slab',5.,.22),('asphalt_worn',0.,.34)):
        hw=(w[ci]+add)/2; a=co-nr*hw[:,None]; b=co+nr*hw[:,None]; y=hs('belt',co[:,0],co[:,1]); m=np.nonzero(ci[1:]==ci[:-1])[0]; mid=(co[m]+co[m+1])/2; bl=np.floor(mid/1024).astype(int); key=(bl[:,0]+64)*256+bl[:,1]+64
        for kk in np.unique(key):
            j=m[key==kk]; vs,iv=np.unique(np.r_[j,j+1],return_inverse=True); n=len(vs); jj=iv[:len(j)]; j1=iv[len(j):]; ya=hs('belt',a[vs,0],a[vs,1])*.5+y[vs]*.5+dy; yb=hs('belt',b[vs,0],b[vs,1])*.5+y[vs]*.5+dy; p=np.concatenate([np.stack([a[vs,0],ya,a[vs,1]],1),np.stack([b[vs,0],yb,b[vs,1]],1)]); u=np.concatenate([np.stack([-hw[vs],s[vs]],1),np.stack([hw[vs],s[vs]],1)]); idx=np.concatenate([np.stack([jj,jj+n,j1],1),np.stack([j1,jj+n,j1+n],1)]); A_=p[idx[:,1]]-p[idx[:,0]]; B_=p[idx[:,2]]-p[idx[:,0]]; f=np.cross(A_,B_)[:,1]<0; idx[f]=idx[f][:,::-1]; O.add(mat,p,np.tile([0.,1,0],(len(p),1)),u,idx,ring='road')
    log('road strips',len(P))
def terrain():
    O=Out(); ring(O,'belt',TILES,lambda X,Z:np.clip(.10+box_dist(X,Z,TILES)*.0006,.10,3.),'hz_belt',8,-3.,8192.,2)
    ring(O,'far',(-8064.,-8064.,8064.,8064.),lambda X,Z:np.clip(np.hypot(X,Z)*.0008,5.,24.),'hz_far',4,-6.,32768.,2); ring(O,'wide',(-32256.,-32256.,32256.,32256.),lambda X,Z:np.clip(np.hypot(X,Z)*.0011,35.,120.),'hz_wide',4,-20.,131072.,1); strips(O); b=O.save(OUT+'/horizon.gbin'); log('horizon.gbin',round(b/1e6,2),'MB chunks',len(O.c),'verts',O.v,'tris',O.i//3)
def tex():
    """satellite colour -> plausible albedo; water replaced by the nearest land so that the shore never shows dark fringes"""
    prev=[]
    for name,z,half,quads in(('belt',14,8192.,2),('far',12,32768.,2),('wide',9,131072.,1)):
        M=Mosaic('sat',z,lin); d=data()[name]
        for q in range(quads*quads):
            i,j=q%2,q//2; half_=half; px=half_/(TS-2*GUT) if quads==2 else 2*half/TS; x0=((i-1)*half_-GUT*px) if quads==2 else -half; z0=((j-1)*half_-GUT*px) if quads==2 else -half; x=x0+(np.arange(TS)+.5)*px; X,Z=np.meshgrid(x,x-x0+z0); a=np.zeros((TS,TS,3)); 
            for o in((-.25,-.25),(.25,-.25),(-.25,.25),(.25,.25)): a+=M(X+o[0]*px,Z+o[1]*px)/4
            land=ndi.map_coordinates(d['land'].astype(np.float32),[(Z-d['z0'])/d['step'],(X-d['x0'])/d['step']],order=1,mode='nearest')>.5; land=ndi.binary_erosion(land,iterations=2,border_value=1)&(a.sum(2)>.02)
            if (~land).any() and land.any(): idx=ndi.distance_transform_edt(~land,return_distances=False,return_indices=True); a=a[idx[0],idx[1]]
            m=np.median(a.reshape(-1,3),0); g=a.mean(2,keepdims=True); a=g+(a-g)*.92; a=a*TGT[name]/max(.02,float(np.median(g))) if name=='belt' else a*GAIN[0]; 
            if name=='belt': GAIN.append(TGT[name]/max(.02,float(np.median(g))))
            a=np.clip(a,.02,.55); al=srgb(a); make_set(f'{TEX}/hz_{name}{q if quads==2 else ""}.gtex',albedo=al,rough=.95,metal=0.,ao=1.,size=TS,orm_size=8); prev.append(al[::4,::4]); log('tex',name,q,'median',m.round(3),'land',round(float(land.mean()),2))
        if name=='belt': GAIN[0]=float(np.mean(GAIN[1:]))
    import cv2; cv2.imwrite(BUILD+'/prev_tex.png',np.concatenate(prev,1)[...,::-1])
TGT=dict(belt=.185); GAIN=[1.]
def city():
    import duckdb; q=duckdb.sql(f"select height,num_floors,class,wkb from '{A}/belt_buildings.parquet'").fetchall(); g=wkb([r[3] for r in q]); c=shapely.get_coordinates(shapely.centroid(g)); ar=shapely.area(g); inn=(c[:,0]>PLAY[0])&(c[:,0]<PLAY[2])&(c[:,1]>PLAY[1])&(c[:,1]<PLAY[3]); k=(~inn)&(ar>14)&(np.abs(c)<8190).all(1); g,c,ar=g[k],c[k],ar[k]; q=[r for r,m in zip(q,k) if m]; log('buildings outside',len(g))
    Z=np.load(A+'/belt_heights.npz'); H=Z['h']; x0,z0,st=-8800,-8200,4; H3=ndi.percentile_filter(H,75,size=3); r=np.clip(((c[:,1]-z0)/st).astype(int),0,H.shape[0]-1); s=np.clip(((c[:,0]-x0)/st).astype(int),0,H.shape[1]-1); hg=H3[r,s]*.5
    ho=np.array([(a if a else (b*2.9 if b else 0)) for a,b,_,_ in q],float); rng=np.random.default_rng(7); hh=np.where(ho>2,ho,np.where(hg>2.2,hg,rng.choice([3.2,5.8,6.2,8.6,9.],len(g)))); hh=np.clip(hh,2.6,120)
    e=shapely.get_coordinates(shapely.oriented_envelope(g)); n5=shapely.get_num_coordinates(shapely.oriented_envelope(g)); assert (n5==5).all(); e=e.reshape(-1,5,2); a=e[:,1]-e[:,0]; b=e[:,2]-e[:,1]; w=np.linalg.norm(a,axis=1); d=np.linalg.norm(b,axis=1); f=np.sqrt(np.clip(ar/np.maximum(w*d,1),.35,1)); yaw=np.arctan2(-a[:,1],a[:,0])%np.pi; m=e[:,:4].mean(1)                                                        # local +x axis = (cos yaw, 0, -sin yaw)
    y=np.minimum.reduce([hs('belt',m[:,0]+i*w/3,m[:,1]+j*d/3) for i in(-1,1) for j in(-1,1)]+[hs('belt',m[:,0],m[:,1])]); land=ndi.map_coordinates(data()['belt']['land'].astype(np.float32),[(m[:,1]+8192)/16,(m[:,0]+8192)/16],order=0)>0; ok=land&(np.minimum(w,d)>2.4); y=y-drop(m[:,0],m[:,1]); seed=rng.integers(0,256,len(g)); hue=rng.integers(0,256,len(g))
    # chunks of 1024 m, big buildings first: far away only the first part of each chunk is drawn
    vol=w*d*hh; cx=np.floor(m[:,0]/1024).astype(int); cz=np.floor(m[:,1]/1024).astype(int); key=(cz+8)*16+cx+8; o=np.lexsort((-vol,key)); o=o[ok[o]]; W0=((np.round(m[:,0]*4).astype(np.int64)&65535)|((np.round(m[:,1]*4).astype(np.int64)&65535)<<16)); W1=((np.round((y-.4)*8).astype(np.int64)&65535)|(np.clip(np.round((hh+.4)*2),1,255).astype(np.int64)<<16)|((np.round(yaw/np.pi*256).astype(np.int64)%256)<<24)); W2=(np.clip(np.round(w*f*2),4,255).astype(np.int64)|(np.clip(np.round(d*f*2),4,255).astype(np.int64)<<8)|(seed.astype(np.int64)<<16)|(hue.astype(np.int64)<<24)); R=np.stack([W0,W1,W2],1)[o].astype(np.uint32); ko=key[o]; u,i0,cn=np.unique(ko,return_index=True,return_counts=True); chunks=[]
    for kk,a0,n in zip(u,i0,cn): s_=o[a0:a0+n]; chunks.append([int(a0),int(n),int((kk%16-8)*1024),int((kk//16-8)*1024),round(float(y[s_].min()),1),round(float((y+hh)[s_].max()),1)])
    # trees: satellite green, first 1.6 km
    M=Mosaic('sat',14,lin); n=60000; x=rng.uniform(-5400,5400,n); z=rng.uniform(-4400,4400,n); d_=box_dist(x,z,PLAY); c3=M(x,z); gr=c3[:,1]/np.maximum(c3.mean(1),1e-3)-1; pr=np.clip((gr-.02)*9,0,1)*np.clip(1.3-d_/1600,0,1); lk=ndi.map_coordinates(data()['belt']['land'].astype(np.float32),[(z+8192)/16,(x+8192)/16],order=0)>0; t=shapely.STRtree(shapely.box(m[:,0]-w/2,m[:,1]-w/2,m[:,0]+w/2,m[:,1]+w/2)); k=(d_>6)&(rng.random(n)<pr)&lk; p=shapely.points(x,z); hit=np.unique(t.query(p,predicate='within')[0]); k[hit]=False; ty=hs('belt',x,z)-drop(x,z); k&=ty>6; tr=np.stack([x,ty,z,rng.random(n)*6.28,rng.uniform(.75,1.15,n)],1)[k].astype(np.float32)
    s=write_gbin(OUT+'/belt.gbin',dict(v=1,cell=1024,chunks=chunks,count=len(R),trees=len(tr)),dict(b=R.ravel(),t=tr.ravel()),gz=True); log('belt.gbin',round(s/1e6,2),'MB boxes',len(R),'trees',len(tr),'height med',np.median(hh))
def lights():
    """night light points: x,y,z, colour class (0 warm LED, 1 sodium, 2 white, 3 red beacon), relative intensity"""
    rng=np.random.default_rng(11); L=[]
    g,w,c=roads(); step=np.where(np.isin(c,['primary','secondary','trunk','motorway']),27.,34.); n=0; r=(w>9)
    for sel,off in((r,1),(~r,0)):
        gs=shapely.segmentize(g[sel],30. if off else 36.); co,ci=shapely.get_coordinates(gs,return_index=True); d=np.zeros_like(co); d[:-1]=co[1:]-co[:-1]; nn=np.stack([-d[:,1],d[:,0]],1)/np.maximum(np.linalg.norm(d,axis=1,keepdims=True),1e-6); sd=np.where(np.arange(len(co))%2,1,-1)*(5. if off else 3.); p=co+nn*sd[:,None]; k=(box_dist(p[:,0],p[:,1],PLAY)>1)&(np.abs(p)<8190).all(1); p=p[k]; y=hs('belt',p[:,0],p[:,1])-drop(p[:,0],p[:,1])+(8.6 if off else 6.4); k=y>7; L.append(np.stack([p[k][:,0],y[k],p[k][:,1],np.where(rng.random(k.sum())<(.35 if off else .5),1,0),np.full(k.sum(),1. if off else .6)],1))
    log('street lights',sum(map(len,L)))
    # windows and yards of the near belt, far city by satellite brightness
    M=Mosaic('sat',12,lin); n=420000; x=rng.uniform(-31000,31000,n); z=rng.uniform(-31000,31000,n); rad=np.hypot(x,z); a=M(x,z); lum=a.mean(1); g_=a[:,1]/np.maximum(lum,1e-3); sd=a.std(1); sl=np.hypot(*[hs('far',x+dx,z+dz)-hs('far',x-dx,z-dz) for dx,dz in((60,0),(0,60))])/120; land=ndi.map_coordinates(data()['far']['land'].astype(np.float32),[(z+32768)/64,(x+32768)/64],order=0)>0; urban=np.clip((lum-.10)*9,0,1)*np.clip(1-(g_-1.02)*9,0,1)*np.clip(1.15-sl*2.6,0,1); bg=ndi.gaussian_filter(lum*0,1); y=hs('far',x,z); k=land&(np.maximum(np.abs(x),np.abs(z))>8100)&(y<430)&(rng.random(n)<urban*np.clip(9000/rad,.12,.8)); L.append(np.stack([x,y-drop(x,z)+9,z,rng.choice([0,1,1,2],n),rng.uniform(1.2,3.2,n)*np.clip(rad/9000,1,3)],1)[k]); log('far lights',k.sum())
    # Morro Solar masts
    d=data()['belt']; X,Z=grid(d['x0'],d['z0'],16.,1025); m=(X>1500)&(X<8000)&(Z>4200); hm=np.where(m,d['h'],-99); masts=[]
    for _ in range(4): j,i=np.unravel_index(hm.argmax(),hm.shape); masts.append([float(X[j,i]),float(hm[j,i]-drop(X[j,i],Z[j,i])),float(Z[j,i]),[46.,38.,30.,24.][len(masts)]]); hm[np.hypot(X-X[j,i],Z-Z[j,i])<140]=-99
    L=np.concatenate(L).astype(np.float32); cx=np.floor(L[:,0]/2048).astype(int); cz=np.floor(L[:,2]/2048).astype(int); key=(cz+32)*64+cx+32; o=np.lexsort((rng.random(len(L)),key)); L=L[o]; key=key[o]; u,i0,cn=np.unique(key,return_index=True,return_counts=True); ch=[[int(a),int(b),*[round(float(v),1) for v in L[a:a+b,:3].min(0)],*[round(float(v),1) for v in L[a:a+b,:3].max(0)]] for a,b in zip(i0,cn)]; s=write_gbin(OUT+'/lights.gbin',dict(v=1,chunks=ch,count=len(L),masts=masts),dict(p=L.ravel()),gz=True); log('lights.gbin',round(s/1e6,2),'MB',len(L),'chunks',len(ch),'masts',masts)
if __name__=='__main__':
    for k in sys.argv[1:] or ['terrain','tex','city','lights']: globals()[k]()
