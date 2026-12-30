"""Packs every placement of public/data/props/*.json (network team) into one binary for the runtime -> public/data/stream/props.gbin
Heights: exact ground triangle under the prop when it stands on the ground, terrain grid + yOffset otherwise (bridge decks, roofs).
Furniture and plants of the landmarks (geo/build/world/lmprops.json, written by tools/world/landmarks.py) are appended to the tile they stand in, with their baked light.
Also bakes public/data/stream/surf.gbin: 2 m surface raster of the whole play rectangle from the ground tiles.   Run after props or ground tiles changed: tools/.venv/bin/python tools/world/props_pack.py"""
import os, sys, json, glob, time, numpy as np, numba as nb
from concurrent.futures import ProcessPoolExecutor
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..')); sys.path[:0]=[os.path.join(ROOT,'tools/common')]
from gbin import read_gbin, write_gbin
P=lambda *a: os.path.join(ROOT,'public/data',*a); TX0,TX1,TZ0,TZ1=-29,28,-21,20; NTX=TX1-TX0+1; NTZ=TZ1-TZ0+1
HM,HA=read_gbin(P('height.gbin')); H=HA['h'].reshape(HM['nz'],HM['nx'])
def hat(x,z):
    fx=np.clip((x-HM['x0'])/HM['step'],0,HM['nx']-1.001); fz=np.clip((z-HM['z0'])/HM['step'],0,HM['nz']-1.001); i=fx.astype(int); j=fz.astype(int); a=fx-i; b=fz-j; g=lambda q,r:H[q,r].astype(float)
    return (g(j,i)*(1-a)*(1-b)+g(j,i+1)*a*(1-b)+g(j+1,i)*(1-a)*b+g(j+1,i+1)*a*b)*HM['scale']+HM['offset']
@nb.njit(cache=True)
def tri_y(px,pz,x,y,z,idx,ok):
    n=len(px); out=np.full(n,-1e9)
    for t in range(len(ok)):
        if not ok[t]: continue
        a,b,c=idx[3*t],idx[3*t+1],idx[3*t+2]; bx,bz,cx,cz=x[b]-x[a],z[b]-z[a],x[c]-x[a],z[c]-z[a]; d=bx*cz-bz*cx
        if abs(d)<1e-9: continue
        x0=min(x[a],x[b],x[c])-.01; x1=max(x[a],x[b],x[c])+.01; z0=min(z[a],z[b],z[c])-.01; z1=max(z[a],z[b],z[c])+.01
        for i in range(n):
            if px[i]<x0 or px[i]>x1 or pz[i]<z0 or pz[i]>z1: continue
            qx=px[i]-x[a]; qz=pz[i]-z[a]; u=(qx*cz-qz*cx)/d; v=(bx*qz-bz*qx)/d
            if u>=-1e-3 and v>=-1e-3 and u+v<=1.001:
                h=y[a]+u*(y[b]-y[a])+v*(y[c]-y[a])
                if h>out[i]: out[i]=h
    return out
def tile(k):
    tx,tz=TX0+k%NTX,TZ0+k//NTX; m,a=read_gbin(P('ground',f'{tx}_{tz}.gbin')); s=a['surf'].reshape(128,128); f=P('props',f'{tx}_{tz}.json'); small=s[::2,::2]
    if not os.path.exists(f): return k,small,None
    d=json.load(open(f)); q=a['pos'].reshape(-1,4); x=q[:,0]*m['qxz']; y=m['y0']+q[:,1]*m['qy']; z=q[:,2]*m['qxz']; idx=a['idx'].astype(np.int64); nt=len(idx)//3; ok=np.zeros(nt,bool); n=a['nrm'].reshape(-1,4)
    for g in m['groups']:
        if g['surface']<40: ok[g['start']//3:(g['start']+g['count'])//3]=True
    ok&=(n[idx.reshape(-1,3),1].astype(int).sum(1)>30); r=np.array([p[:6]+[p[6] if len(p)>6 else 0.] for p in d['p']],float).reshape(-1,7); wx,wz=r[:,1],r[:,2]; yg=tri_y(wx-m['ox'],wz-m['oz'],x,y,z,idx,ok); yh=hat(wx,wz)+r[:,6]; use=(yg>-1e8)&((np.abs(yg-yh)<.45)|((r[:,6]<=.2)&(np.abs(yg-yh)<9))); r=np.concatenate([r,np.where(use,yg,yh)[:,None],np.where(yg>-1e8,yg-yh,99)[:,None]],1); return k,small,(d,r)
def main():
    t0=time.time(); ix=json.load(open(P('props/index.json'))); NT=NTX*NTZ; surf=np.zeros((NTZ*64,NTX*64),np.uint8); T={}; types=[]; off=np.zeros(NT+1,np.uint32); rows=[]; names={}; sig=[]; stops=[]; cab=[]; coff=np.zeros(NT+1,np.uint32); bad=[]; chain={}
    for q in('props_ph','props_custom'):
        man=json.load(open(os.path.join(ROOT,'public/models',q,'manifest.json'))); chain.update({e['id']:e.get('max',[0,0,0])[1] for e in (man if isinstance(man,list) else man['models'])})
    with ProcessPoolExecutor(4) as ex: res=sorted(ex.map(tile,range(NT),chunksize=24),key=lambda r:r[0])
    n=0; nc=0; lm={}; lit=[]; LB=[]; f=os.path.join(ROOT,'geo/build/world/lmprops.json')
    for q in (json.load(open(f)) if os.path.exists(f) else []): lm.setdefault((int(np.floor(q[3]/128))-TZ0)*NTX+int(np.floor(q[1]/128))-TX0,[]).append(q)
    gone=Taken(); floors=Floors()
    for k,s,pr in res:
        j,i=divmod(k,NTX); surf[j*64:j*64+64,i*64:i*64+64]=s
        if pr:
            d,r=pr; mp=[]
            for t in d['types']:
                if t not in T: T[t]=len(types); types.append(t)
                mp.append(T[t])
            mp=np.array(mp,int); r=r.copy(); r[:,0]=mp[r[:,0].astype(int)] if len(r) else r[:,0]; rows.append(r)
            keep=gone(r,types); new=np.cumsum(keep)-1; r=floors(r[keep]); rows[-1]=r; ix_=lambda a: n+int(new[a])   # what a landmark brings itself does not stand there twice
            for q,v in d.get('names',{}).items():
                if keep[int(q)]: names[ix_(int(q))]=v
            sig+=[[ix_(a),b] for a,b in d.get('sig',[]) if keep[a]]; stops+=[[ix_(a),b] for a,b in d.get('stops',[]) if keep[a]]
            for c in d.get('cables',[]): cab.append(c)
            for q in np.nonzero((np.abs(r[:,8])>.45)&(r[:,8]<90)&(r[:,6]>.2))[0]: bad.append((round(float(r[q,8]),2),types[int(r[q,0])],round(r[q,1],1),round(r[q,2],1),r[q,6]))
            n+=len(r); nc+=len(d.get('cables',[]))
        for q in lm.get(k,[]):
            t=q[0]
            if t not in T: T[t]=len(types); types.append(t)
            v=q[6] if q[6]>=0 else int(abs(q[1]*7.3+q[3]*3.1))%251; rows.append(np.array([[T[t],q[1],q[3],q[4],q[5],v,0,q[2],0]],float)); lit.append(n); LB+=[int(q[7]),int(q[8]),int(q[9]),0]; n+=1
            if q[10]: cab.append([q[1],q[3],-(q[2]+q[10]),q[1],q[3],-(q[2]+chain.get(t,0)),0,3]); nc+=1
        off[k+1]=n; coff[k+1]=nc
    R=np.concatenate(rows); C=np.array(cab,float); own=C[:,7]==3; C[~own,2]+=hat(C[~own,0],C[~own,1]); C[~own,5]+=hat(C[~own,3],C[~own,4]); C[own,2]*=-1; C[own,5]*=-1 # chains of chandeliers already carry absolute heights
    meta=dict(v=1,build=ix.get('build'),types=types,count=n,names=names,sig=sig,stops=stops,trees=ix.get('trees'),cables=nc,beacons=beacons())
    b=write_gbin(P('stream/props.gbin'),meta,dict(off=off,type=R[:,0].astype(np.uint16),var=(R[:,5].astype(int)&255).astype(np.uint8),x=R[:,1].astype(np.float32),y=R[:,7].astype(np.float32),z=R[:,2].astype(np.float32),yaw=R[:,3].astype(np.float32),scale=R[:,4].astype(np.float32),yo=R[:,6].astype(np.float32),coff=coff,cab=C.astype(np.float32).ravel(),lit=np.array(lit,np.uint32),lb=np.array(LB,np.uint8)),gz=True)
    c=write_gbin(P('stream/surf.gbin'),dict(x0=TX0*128,z0=TZ0*128,step=2,nx=NTX*64,nz=NTZ*64),dict(s=surf.ravel()),gz=True)
    print(f'{gone.n} props left out: landmarks bring their own; {floors.n} put on the floor of a landmark'); print(f'{n} props ({len(lit)} of landmarks) {len(types)} types {nc} cables, {b/1e6:.2f} MB + surf {c/1e6:.2f} MB, {time.time()-t0:.1f}s; off the ground by >0.45 m: {len(bad)}'); print(sorted(bad,key=lambda q:-abs(q[0]))[:12])
class Floors:
    """walk surfaces of the landmarks that cut a hole into the ground: the city's own trees and furniture inside such a hole stand on them (the height grid still knows the surface from before)"""
    def __init__(s):
        from matplotlib.path import Path
        s.L=[]; s.n=0
        for l in json.load(open(P('landmarks.json')))['landmarks']:
            H=[Path(np.array(c['poly'],float)[:,:2]) for c in l.get('groundCut') or [] if c.get('mode')=='hole']; f=os.path.join(ROOT,'public/models/landmarks',l['id']+'_walk.gmdl')
            if not H or not os.path.exists(f): continue
            _,a=read_gbin(f); T=a['pos'].reshape(-1,3).astype(float)[a['idx'].reshape(-1,3)]; n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); T=T[n[:,1]>.6*np.linalg.norm(n,axis=1)]; c,k=np.cos(l['yaw']),np.sin(l['yaw']); W=np.stack([l['pos'][0]+c*T[...,0]+k*T[...,2],l['pos'][1]+T[...,1],l['pos'][2]-k*T[...,0]+c*T[...,2]],-1); s.L.append((H,W,W.min(1),W.max(1)))
    def __call__(s,r):
        """rows of props_pack (x 1, z 2, own height above ground 6, level 7, 99 where there is no ground 8)"""
        for i in np.nonzero((r[:,8]>90)&(r[:,6]<=.2))[0] if len(r) else []:
            x,y,z=r[i,1],r[i,7],r[i,2]
            for H,W,lo,hi in s.L:
                if not any(h.contains_point((x,z)) for h in H): continue
                k=(lo[:,0]<=x)&(hi[:,0]>=x)&(lo[:,2]<=z)&(hi[:,2]>=z); A,B,C=W[k,0],W[k,1],W[k,2]; d=(B[:,0]-A[:,0])*(C[:,2]-A[:,2])-(C[:,0]-A[:,0])*(B[:,2]-A[:,2]); d=np.where(np.abs(d)<1e-9,1e-9,d); u=((x-A[:,0])*(C[:,2]-A[:,2])-(C[:,0]-A[:,0])*(z-A[:,2]))/d; v=((B[:,0]-A[:,0])*(z-A[:,2])-(x-A[:,0])*(B[:,2]-A[:,2]))/d; q=(u>=-1e-4)&(v>=-1e-4)&(u+v<=1.0001); Y=(A[:,1]+u*(B[:,1]-A[:,1])+v*(C[:,1]-A[:,1]))[q]
                if len(Y):
                    b=Y[np.argmin(np.abs(Y-y))]
                    if .05<abs(b-y)<6: r[i,7]=b; s.n+=1
                break
        return r
class Taken:
    """furniture (one by one) and flower beds the landmark models already contain (landmarks.json `furniture`, `beds`)"""
    SAME=dict(bench=('bench',),stool=('stool','bench','bollard'),planter_pot=('planter','pot'),sculpture=('sculpture','plinth','monument','bust'),monument=('sculpture','plinth','monument','bust','anchor')); TREE=('ficus','palm','molle','tipa','jacaranda','ponciana','grevillea','eucalyptus','olive','ceibo','araucaria','cypress','casuarina','young_tree','tecoma'); PLANT=('flower_patch','geranium','hedge','shrub','agave','lantana','grass_clump','ficus_topiary','weeds')
    def __init__(s):
        from matplotlib.path import Path
        L=json.load(open(P('landmarks.json')))['landmarks']; s.f=[(q['x'],q['z'],q.get('r',.3),s.SAME.get(q['kind'],(q['kind'],))) for l in L for q in l.get('furniture') or []]; s.b=[Path(np.array(q['poly'],float)[:,:2]) for l in L for q in l.get('beds') or []]; s.o=[Path(np.array(q,float)[:,:2]) for l in L for q in l.get('own') or []]; s.n=0
    def __call__(s,r,types):
        k=np.ones(len(r),bool)
        if not len(r): return k
        x0,x1,z0,z1=r[:,1].min()-3,r[:,1].max()+3,r[:,2].min()-3,r[:,2].max()+3; id=np.array([types[int(t)] for t in r[:,0]])
        for x,z,q,same in s.f:
            if x0<x<x1 and z0<z<z1: d=np.hypot(r[:,1]-x,r[:,2]-z); k&=~((d<q+.9)&np.array([any(w in i for w in same) for i in id]))
        plant=np.array([any(w in i for w in s.PLANT) for i in id])
        for p in s.b:
            if plant.any(): k&=~(plant&p.contains_points(r[:,1:3],radius=.3))
        tree=np.array([i.startswith(s.TREE) for i in id])
        for p in s.o: k&=tree|~p.contains_points(r[:,1:3])      # `own`: places a landmark furnishes completely itself
        s.n+=int((~k).sum()); return k
def beacons():
    """red lamp on the highest corner of every building above 45 m (air traffic to Las Palmas and helicopters): [x,y,z]"""
    f=P('city_height.gbin'); out=[]
    if not os.path.exists(f): return out
    m,a=read_gbin(f); top=a['top'].reshape(m['nz'],m['nx']); ys,y0,c=m['yScale'],m['y0'],m['cell']
    for q in glob.glob(P('bldg','*.json')):
        j=json.load(open(q)); L=j if isinstance(j,list) else j.get('buildings',j.get('b',[]))
        for b in L:
            if (b.get('h') or 0)<45: continue
            p=np.array(b['poly'],float)[:,:2]; i0,j0=((p.min(0)-[m['x0'],m['z0']])/c).astype(int); i1,j1=((p.max(0)-[m['x0'],m['z0']])/c).astype(int)+1; w=top[max(j0,0):j1,max(i0,0):i1]
            if not w.size: continue
            k=np.unravel_index(np.argmax(w),w.shape); x,z=m['x0']+(max(i0,0)+k[1]+.5)*c,m['z0']+(max(j0,0)+k[0]+.5)*c; out.append([round(float(x),1),round(float(w[k])/ys+y0+1.6,1),round(float(z),1)])
    return out
if __name__=='__main__': os.makedirs(P('stream'),exist_ok=True); main()
