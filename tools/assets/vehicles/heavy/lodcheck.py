"""lodcheck.py [ids] [--png dir] - how visible is the switch between two levels of detail? LOD 0 and LOD n are drawn from five sides, with back-face culling, at the pixel size they have at the
switch distance of LOD n (1080 lines, 60 degrees vertical field of view, 4 x 4 rays per pixel, sun + sky, flat material colours x baked occlusion) and compared in display levels (0-255).
Prints per LOD the mean difference over the pixels of the vehicle and the share of pixels that change by more than 25 levels.   ./run.sh lodcheck.py bus_costanero"""
import sys,os,argparse,numpy as np
from validate import IDS,D,world,read_gbin
VIEWS=dict(front=(.02,.10,1),side=(1,.08,.02),rear=(-.05,.15,-1),f34=(.62,.18,.76),r34=(-.60,.30,-.74)); SUN=np.array([.45,.75,.48]); SUN/=np.linalg.norm(SUN); SS=4
def load(meta,A,l):
    mo=meta['models'][0]; W=world(mo['nodes']); pos=A['pos'].reshape(-1,3); nr=A['nrm16'].reshape(-1,4)[:,:3].astype(np.float32); ao=A['col'].reshape(-1,4)[:,:3].mean(1)/255; O=[[],[],[],[],[],[]]
    for q in mo['lods'][l]['prims']:
        if (mo['nodes'][q['node']].get('extras') or {}).get('hidden'): continue
        m=meta['materials'][q['mat']]; F=A['idx'][q['firstIndex']:q['firstIndex']+q['indexCount']].reshape(-1,3).astype(np.int64)+q['baseVertex']; M=W[q['node']]; N=nr[F]@M[:3,:3].T; N/=np.linalg.norm(N,axis=2,keepdims=True)+1e-9; k=len(F)
        for o,x in zip(O,(pos[F]@M[:3,:3].T+M[:3,3],N,ao[F],np.tile(m['baseColor'][:3],(k,1)),np.full(k,bool(m['doubleSided'])),np.full(k,m['shading']=='glass'))): o.append(x)
    return [np.concatenate(o) for o in O]
def draw(X,d,c,R,step):
    """display levels of one view, 1 value per pixel, and coverage"""
    from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    T,N,ao,base,ds,glass=X; d=np.array(d,float); d/=np.linalg.norm(d); u=np.cross([0,1,0],d); u/=np.linalg.norm(u); v=np.cross(d,u); g=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); fr=ds|(g@d>0)
    E=np.stack([(T.reshape(-1,3)-c)@u,(T.reshape(-1,3)-c)@v],1); n=[int(np.ceil(np.abs(E[:,i]).max()/step/SS)+2)*SS for i in(0,1)]; a,b=np.meshgrid((np.arange(-n[0],n[0])+.5)*step,(np.arange(n[1],-n[1],-1)-.5)*step); P=(c+a.reshape(-1,1)*u+b.reshape(-1,1)*v+d*3*R).astype(np.float32); Dd=np.broadcast_to((-d).astype(np.float32),P.shape); H=[]
    for m in (fr&~glass,fr&glass):
        i=np.nonzero(m)[0]
        if not len(i): H.append((np.full(len(P),-1),np.full(len(P),np.inf),None,None)); continue
        sc=rs.EmbreeScene(); k=TriangleMesh(sc,T[i].astype(np.float32)); r=sc.run(P,Dd,output=True); p=np.asarray(r['primID']); H.append((np.where(p>=0,i[p],-1),np.where(p>=0,np.asarray(r['tfar']),np.inf),np.asarray(r['u']),np.asarray(r['v'])))
    (p,t,x,y),(pg,tg,_,_)=H; L=np.full(len(P),.18); h=p>=0; q=p[h]; w=np.stack([1-x[h]-y[h],x[h],y[h]],1); n_=(N[q]*w[...,None]).sum(1); n_/=np.linalg.norm(n_,axis=1,keepdims=True)+1e-9; n_*=np.where((n_@d)<0,-1,1)[:,None]*np.where(ds[q],1,np.where((n_@d)<0,-1,1))[:,None]; L[h]=(base[q].mean(1)*(ao[q]*w).sum(1))*(.42+.32*n_[:,1]+1.15*np.maximum(n_@SUN,0)); gl=tg<t; L[gl]=L[gl]*.35+.03
    cov=(h|gl).reshape(2*n[1]//SS,SS,2*n[0]//SS,SS).mean((1,3)); L=L.reshape(2*n[1]//SS,SS,2*n[0]//SS,SS).mean((1,3)); return np.clip(L,0,1)**(1/2.2)*255,cov,n
def fit(a,s,v):
    o=np.full(s,v); y,x=(s[0]-a.shape[0])//2,(s[1]-a.shape[1])//2; o[y:y+a.shape[0],x:x+a.shape[1]]=a; return o
if __name__=='__main__':
    p=argparse.ArgumentParser(); p.add_argument('ids',nargs='*'); p.add_argument('--png'); a=p.parse_args()
    for id in a.ids or IDS:
        meta,A=read_gbin(f'{D}/{id}.gmdl'); mo=meta['models'][0]; X=[load(meta,A,l) for l in range(len(mo['lods']))]; lo,hi=X[0][0].min((0,1)),X[0][0].max((0,1)); c=(lo+hi)/2; R=np.linalg.norm(hi-lo)/2; t=[]
        for l in range(1,len(X)):
            dist=mo['lods'][l-1]['maxDist']; px=2*dist*.57735/1080; df=[]; nn=0; rows=[]
            for k,d in VIEWS.items():
                (L0,c0,_),(L1,c1,_)=draw(X[0],d,c,R,px/SS),draw(X[l],d,c,R,px/SS); s=tuple(np.maximum(L0.shape,L1.shape)); bg=.18**(1/2.2)*255; L0,L1,c0,c1=fit(L0,s,bg),fit(L1,s,bg),fit(c0,s,0.),fit(c1,s,0.); m=(c0>.3)|(c1>.3); df.append(np.abs(L0-L1)[m]); rows.append(np.concatenate([L0,L1,np.clip(np.abs(L0-L1)*3,0,255)],0))
            if a.png: from PIL import Image; os.makedirs(a.png,exist_ok=True); h=max(r.shape[0] for r in rows); Image.fromarray(np.concatenate([np.pad(r,((0,h-r.shape[0]),(0,4))) for r in rows],1).astype(np.uint8)).save(f'{a.png}/{id}_lod{l}.png')
            e=np.concatenate(df); t.append(f'LOD{l} @{dist:g} m: mean {e.mean():4.1f}, {(e>25).mean()*100:4.1f} % over 25')
        print(f'{id:18s} '+'   '.join(t),flush=True)
