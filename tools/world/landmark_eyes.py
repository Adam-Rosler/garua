"""standing places for the wall sides of a landmark: every place one can walk to from its named points, measured on the walk mesh of the landmark together with the ground of the city
tools/.venv/bin/python tools/world/landmark_eyes.py <landmark id>          # about 10 s; run it after every change of the walk mesh, before landmarks.py
out: assets_src/landmarks/build/<id>_eyes.npz   eye (int16, cm, model space) and walk (sha1 of the walk file it was measured on; landmarks.py stops if that has changed)
Steps of 25 cm, no step above 45 cm, a body checked at 0.35, 0.8 and 1.3 m, 1.55 m of headroom.  One eye per metre, 1.6 m above the floor."""
import sys,os,json,math,hashlib,numpy as np
from embreex.rtcore_scene import EmbreeScene; from embreex.mesh_construction import TriangleMesh
import scipy.sparse as sp; from scipy.sparse.csgraph import connected_components
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0,ROOT+'/tools/common'); from gbin import read_gbin
ST=.25; F=np.float32
def scene(*T): S=EmbreeScene(); TriangleMesh(S,np.ascontiguousarray(np.concatenate(T).astype(F))); return S
def dist(S,o,d,far): o=np.ascontiguousarray(o.astype(F)); return np.asarray(S.run(o,np.ascontiguousarray(np.broadcast_to(np.asarray(d,F),o.shape)),np.full(len(o),far,F),query='DISTANCE'))
def walkmesh(p,id):
    m,a=read_gbin(p); P=a['pos'].reshape(-1,3).astype(F); I=a['idx']; T=[P[I[q['firstIndex']:q['firstIndex']+q['indexCount']].astype(np.int64)+q['baseVertex']].reshape(-1,3,3) for M in m['models'] for q in M['lods'][0]['prims']]; return np.concatenate(T)
def ground(L):
    """ground tiles in the frame of the landmark"""
    c,s=math.cos(L['yaw']),math.sin(L['yaw']); O=L['pos']; b=L['bounds']; X=[(O[0]+x*c+z*s,O[2]-x*s+z*c) for x in(b['min'][0],b['max'][0]) for z in(b['min'][2],b['max'][2])]; G=[np.zeros((0,3,3),F)]
    for tx in range(int(min(q[0] for q in X)//128),int(max(q[0] for q in X)//128)+1):
        for tz in range(int(min(q[1] for q in X)//128),int(max(q[1] for q in X)//128)+1):
            f=f'{ROOT}/public/data/ground/{tx}_{tz}.gbin'
            if not os.path.exists(f): continue
            m,a=read_gbin(f); A=a['pos'].reshape(-1,4).astype(float); w=np.column_stack([A[:,0]*m['qxz']+tx*128-O[0],A[:,1]*m['qy']+m['y0']-O[1],A[:,2]*m['qxz']+tz*128-O[2]]); l=np.column_stack([w[:,0]*c-w[:,2]*s,w[:,1],w[:,0]*s+w[:,2]*c])
            G+=[l[a['idx'][g['start']:g['start']+g['count']].astype(int)].reshape(-1,3,3) for g in m['groups'] if g['surface']<40]
    return np.concatenate(G).astype(F)
def places(L):
    W=walkmesh(os.path.join(ROOT,'public',L['walk']),L['id']); SC=scene(W,ground(L)); SW=scene(W); b=L['bounds']; x0,z0=b['min'][0]-2,b['min'][2]-2; nx,nz=int((b['max'][0]+2-x0)/ST),int((b['max'][2]+2-z0)/ST); gx,gz=(q.ravel() for q in np.meshgrid(np.arange(nx),np.arange(nz),indexing='ij')); N=[]; y=np.full(len(gx),b['max'][1]+5.); live=np.arange(len(gx))
    for _ in range(14):
        o=np.column_stack([x0+gx[live]*ST+.011,y[live],z0+gz[live]*ST+.017]); d=dist(SC,o,(0,-1,0),200.); h=d<199.9; live=live[h]; yy=o[h,1]-d[h]; N.append(np.column_stack([gx[live],gz[live],yy])); y[live]=yy-.12
        if not len(live): break
    N=np.concatenate(N); p=np.column_stack([x0+N[:,0]*ST+.011,N[:,2],z0+N[:,1]*ST+.017]); up=dist(SC,p+F([0,.1,0]),(0,1,0),1.6)>1.55; N=N[up]; p=p[up]; cell=(N[:,0]*nz+N[:,1]).astype(np.int64); od=np.argsort(cell,kind='stable'); cs=cell[od]; E=[]
    for dx,dz in((1,0),(0,1),(-1,0),(0,-1)):
        t=((N[:,0]+dx)*nz+N[:,1]+dz).astype(np.int64); lo=np.searchsorted(cs,t,'left'); hi=np.searchsorted(cs,t,'right'); wall=np.zeros(len(N),bool)
        for hh in(.35,.8,1.3): wall|=dist(SW,p+F([0,hh,0]),(dx,0,dz),ST+.12)<ST+.115
        best=np.full(len(N),-1); bd=np.full(len(N),1e9)
        for j in range(int((hi-lo).max())): k=lo+j; m=k<hi; q=od[k[m]]; r=np.where(m)[0]; g=np.abs(N[q,2]-N[m,2]); z=g<bd[r]; best[r[z]]=q[z]; bd[r[z]]=g[z]
        a=np.where((bd<=.45)&~wall)[0]; E.append(np.column_stack([a,best[a]]))
    A=np.concatenate(E); lab=connected_components(sp.coo_matrix((np.ones(len(A)),(A[:,0],A[:,1])),(len(N),len(N))),directed=False)[1]; seed=set()
    for n in L['navPoints']:
        q=n['pos']; d=np.abs(p[:,0]-q[0])+np.abs(p[:,2]-q[2])+2*np.abs(p[:,1]-q[1]); i=int(d.argmin())
        if d[i]<.9: seed.add(int(lab[i]))
    return p[np.isin(lab,list(seed))].astype(F)
if __name__=='__main__':
    id=sys.argv[1]; L=next(l for l in json.load(open(ROOT+'/public/data/landmarks.json'))['landmarks'] if l['id']==id); P=places(L); E=P[np.unique(np.round(P/F([1.,.5,1.])).astype(int),axis=0,return_index=True)[1]]+F([0,1.6,0]); f=f'{ROOT}/assets_src/landmarks/build/{id}_eyes.npz'; os.makedirs(os.path.dirname(f),exist_ok=True)
    np.savez_compressed(f,eye=np.round(E*100).astype(np.int16),walk=hashlib.sha1(open(os.path.join(ROOT,'public',L['walk']),'rb').read()).hexdigest()); print(f'{id}: {len(P)} places, {len(P)*ST*ST:.0f} m2, {len(E)} eyes')
