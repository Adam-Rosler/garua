"""Upright gaps at landmarks. A landmark cuts its plot out of the ground tiles; where the terrain at the edge of the cut stands higher than the floor and the walls of the
landmark, you look (and fall) below the terrain, also under a landing that meets the edge. holes.py --fix closes them with a retaining wall from the edge down to the floor, for the landmarks in WALLS.
Where the floor of the landmark runs on under the terrain with a ceiling over it (tunnel, gallery, garage), the opening is wanted: the wall ends at the ceiling.
tools/.venv/bin/python tools/world/rims.py id [id ...]      prints the open pieces that are left, the walls of patch.gbin counted as closed"""
import os, sys, json, glob, numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..')); sys.path[:0]=[ROOT+'/tools/common']
from gbin import read_gbin
DATA=os.environ.get('GARUA_GROUND',ROOT+'/public/data'); WALLS=('costa_verde_club','club_costa_norte','tunel_acantilado','parque_marea')   # the upper carriageway of the Costa Verde runs 5 to 7 m above the terraces of the clubs. Not farallon_plaza: stairs run through its openings, the model has to close them
IN,OUT,LOW=1.2,.1,.4                                                                               # looks for the floor this far inside the edge; a wall counts up to this far outside; smaller steps are kerbs
def edge(tx,tz):
    """open edges of a ground tile away from the tile border: A, B (n,3) in world metres"""
    f=f'{DATA}/ground/{tx}_{tz}.gbin'
    if not os.path.exists(f): return np.zeros((0,3)),np.zeros((0,3))
    m,a=read_gbin(f); P=a['pos'].reshape(-1,4)[:,:3].astype(np.int64); I=np.concatenate([a['idx'][g['start']:g['start']+g['count']] for g in m['groups'] if g['surface']<40]).astype(np.int64)
    u,k=np.unique(P,axis=0,return_inverse=True); J=k.ravel()[I].reshape(-1,3); J=J[(J[:,0]!=J[:,1])&(J[:,1]!=J[:,2])&(J[:,0]!=J[:,2])]
    e,c=np.unique(np.sort(np.concatenate([J[:,[0,1]],J[:,[1,2]],J[:,[2,0]]]),1),axis=0,return_counts=True); e=e[c==1]; Q=u*np.array([m['qxz'],m['qy'],m['qxz']]); A,B=Q[e[:,0]],Q[e[:,1]]
    b=lambda q:(q<.02)|(q>127.98); k=~((b(A[:,0])&b(B[:,0]))|(b(A[:,2])&b(B[:,2])))&(np.hypot(*(A-B)[:,[0,2]].T)>.05); o=[tx*128,m['y0'],tz*128]; return A[k]+o,B[k]+o
def pieces(A,B,most=.8):
    """long edges in pieces, so that a floor that rises along the edge is met everywhere"""
    n=np.maximum(1,np.ceil(np.hypot(*(B-A)[:,[0,2]].T)/most).astype(int)); i=np.repeat(np.arange(len(A)),n); k=np.concatenate([np.arange(v) for v in n]) if len(n) else np.zeros(0); t=lambda k:(k/n[i])[:,None]
    return A[i]+(B-A)[i]*t(k),A[i]+(B-A)[i]*t(k+1)
def solid(l):
    """a landmark in world metres: triangles that can be touched, then those that can be seen; how many of the first"""
    c,s=np.cos(l.get('yaw',0)),np.sin(l.get('yaw',0)); p=l['pos']; T=[]; f=f"{ROOT}/public/data/stream/lm/{l['id']}"
    m,a=read_gbin(f+'_w.gbin'); T.append(a['pos'].reshape(-1,3)[a['idx'].reshape(-1,3).astype(np.int64)].astype(float)); n=len(T[0]); m,a=read_gbin(f+'.gbin')
    for g in m['groups']:
        if g['lod']==0: q=a['pos'].reshape(-1,3)[g['v']:g['v']+g['nv']]/65535*np.array(g['ext'])+np.array(g['min']); T.append(q[a['idx'][g['i']:g['i']+g['ni']].reshape(-1,3).astype(np.int64)])
    T=np.concatenate(T); return np.stack([T[...,0]*c+T[...,2]*s+p[0],T[...,1]+p[1],-T[...,0]*s+T[...,2]*c+p[2]],-1),np.arange(len(T))<n
cr=lambda a,b:a[...,0]*b[...,1]-a[...,1]*b[...,0]
def floors(T,x,z):
    """heights of the triangles above and below a point"""
    P=T[:,:,[0,2]]; q=np.array([x,z]); w=[cr(P[:,(i+1)%3]-P[:,i],q-P[:,i]) for i in range(3)]; ar=w[0]+w[1]+w[2]; k=(((w[0]>=0)&(w[1]>=0)&(w[2]>=0))|((w[0]<=0)&(w[1]<=0)&(w[2]<=0)))&(np.abs(ar)>1e-5)
    return (w[1][k]*T[k,0,1]+w[2][k]*T[k,1,1]+w[0][k]*T[k,2,1])/ar[k]
def meets(T,p,q):
    e1,e2=T[:,1]-T[:,0],T[:,2]-T[:,0]; d=q-p; h=np.cross(d,e2); a=(e1*h).sum(1); ok=np.abs(a)>1e-10; f=np.where(ok,1/np.where(ok,a,1),0); s=p-T[:,0]; u=f*(s*h).sum(1); k=np.cross(s,e1); v=f*(k @ d); t=f*(e2*k).sum(1)
    return bool((ok&(u>=-1e-6)&(v>=-1e-6)&(u+v<=1+1e-6)&(t>=0)&(t<=1)).any())
def passage(T,p,q,n):
    """a way under the terrain at this edge: (floor, ceiling at p, ceiling at q), else None. The hand must find the floor and at least 1.9 m of room above it from 0.3 to 2 m outside"""
    def room(c,d):
        o=c-n*d; y=np.sort(floors(T,o[0],o[2])); y=y[y<c[1]-.05]; k=np.flatnonzero(np.diff(y)>=1.9); return (y[k[0]],y[k[0]+1]) if len(k) else None
    c=(p+q)/2; w=[room(c,d) for d in(.3,.6,1.,1.5,2.)]
    if any(v is None for v in w) or max(v[0] for v in w)-min(v[0] for v in w)>1.2: return None      # a slope of up to 1 in 2 is still a way
    a,b=[r[1] if r and abs(r[1]-w[0][1])<1 else w[0][1] for r in(room(p,.3),room(q,.3))]; return w[0][0],a,b      # beside the vault its height in the middle of the piece counts
def open_pieces(l,extra=None):
    """list of (A, B, normal into the plot, floor, open height, passage or None)"""
    T,hand=solid(l); eye=~hand
    if extra is not None: T=np.concatenate([T,extra]); hand=np.r_[hand,np.ones(len(extra),bool)]; eye=np.r_[eye,np.ones(len(extra),bool)]
    lo,hi=T.min(1),T.max(1); out=[]; shut=[]; a,b=lo.min(0),hi.max(0)
    for tz in range(int(a[2]//128),int(b[2]//128)+1):
        for tx in range(int(a[0]//128),int(b[0]//128)+1):
            A,B=pieces(*edge(tx,tz)); C=(A+B)/2; k=(C[:,0]>a[0]-1)&(C[:,0]<b[0]+1)&(C[:,2]>a[2]-1)&(C[:,2]<b[2]+1)
            for p,q,c in zip(A[k],B[k],C[k]):
                near=(lo[:,0]<c[0]+1.6)&(hi[:,0]>c[0]-1.6)&(lo[:,2]<c[2]+1.6)&(hi[:,2]>c[2]-1.6); N=T[near]; both=(T[near&hand],T[near&eye])
                if not near.any(): continue
                d=(q-p)[[0,2]]; d/=np.hypot(*d); best=held=None
                for s in(1,-1):
                    n=np.array([-d[1]*s,0,d[0]*s])
                    for deep in(IN,IN-.3,IN+.3):                                                    # a crack in the floor of the model is no reason to look away
                        i=c+n*deep; y=floors(N,i[0],i[2])
                        if len(y): break
                    y=y[y<c[1]-LOW]
                    if not len(y): continue
                    f=y.max(); way=passage(N[hand[near]],p,q,n); air=(way[0]-.3,min(way[1:])) if way else (0,0); gap=[h for h in [*np.arange(f+.25,c[1]-.05,.25),c[1]-.05] if not air[0]<h<air[1] and not all(meets(t,np.array([i[0],h,i[2]]),np.array([c[0],h,c[2]])-n*OUT) for t in both)]     # closed for the hand and for the eye
                    if not gap: held=(p,q,n,float(y.min()),0.,way)
                    if gap and(best is None or len(gap)*.25>best[4]): best=(p,q,n,float(y.min()),len(gap)*.25,way)
                if best: out.append(best)
                elif held: shut.append(held)
    ends=np.array([v for p,q,*_ in out for v in(p,q)]).reshape(-1,3); at=lambda v:len(ends) and np.abs(ends-v).max(1).min()<.02
    return out+[e for e in shut if at(e[0]) and at(e[1])]                                               # closed only in the middle, by a post or the end of a wall
def chains(F,least=.4):
    """without scraps: pieces that touch each other count together, less than 40 cm is no wall"""
    key=lambda v:(round(float(v[0]),1),round(float(v[2]),1)); up={}
    def top(k):
        while up.setdefault(k,k)!=k: k=up[k]
        return k
    for p,q,*_ in F: up[top(key(p))]=top(key(q))
    L={}
    for p,q,*_ in F: L[top(key(p))]=L.get(top(key(p)),0)+float(np.hypot(*(q-p)[[0,2]]))
    return [e for e in F if L[top(key(e[0]))]>=least]
def marks(): return {l['id']:l for l in json.load(open(ROOT+'/public/data/landmarks.json'))['landmarks']}
def walls(first,v0,i0):
    """pieces for patch.gbin, same layout as its floors: surface 31 retaining_wall, not a floor (top 0)"""
    from multiprocessing import Pool
    L=marks(); D=[];pos=[];nrm=[];idx=[]; names=[n for n in WALLS if n in L]
    with Pool(min(4,len(names) or 1)) as pool: found=pool.map(open_pieces,[L[n] for n in names])
    for name,F in zip(names,found):
        P=[];N=[];I=[]; F=chains(F)
        for p,q,n,f,_,way in F:
            lp,lq=(way[1]+.03,way[2]+.03) if way else (f-.6,f-.6); r=np.stack([p,q,[q[0],lq,q[2]],[p[0],lp,p[2]]]); g=np.cross(r[1]-r[0],r[2]-r[0]); b=len(P)*4; P.append(r); N.append(np.tile(n,(4,1))); t=[0,1,2,0,2,3] if g @ n>0 else [0,2,1,0,3,2]; I+=[b+e for e in t]
        if not P: continue
        P=np.concatenate(P); N=np.concatenate(N); D.append(dict(id=f'patch_{first+len(D)}',kind='patch',name='',level=0,landmark=None,v0=v0,vn=len(P),i0=i0,top=0,groups=[dict(surface=31,start=0,count=len(I),top=False)],box=[float(q) for q in(*P.min(0),*P.max(0))],lines=[],area=round(sum(float(np.hypot(*(q-p)[[0,2]])*((p[1]+q[1])/2-f)) for p,q,n,f,*_ in F),1))); D[-1]['in']=len(I)
        print(f"retaining wall at {name}: {len(F)} pieces, {sum(np.hypot(*(q-p)[[0,2]]) for p,q,*_ in F):.0f} m, {D[-1]['area']:.0f} m²"); pos.append(P); nrm.append(N); idx.append(np.array(I)); v0+=len(P); i0+=len(I)
    return D,pos,nrm,idx
if __name__=='__main__':
    L=marks(); m,a=read_gbin(ROOT+'/public/data/stream/patch.gbin'); X=[a['pos'].reshape(-1,3)[a['idx'][d['i0']:d['i0']+d['in']].astype(np.int64).reshape(-1,3)+d['v0']].astype(float) for d in m['decks']]; X=np.concatenate(X) if X else None
    for n in sys.argv[1:]: F=open_pieces(L[n],X); print(n,len(F),'pieces open,',round(sum(float(np.hypot(*(q-p)[[0,2]])) for p,q,*_ in F),1),'m',[[round(float(v),1) for v in((p+q)/2)]+[round(f,1),o] for p,q,n_,f,o,_ in sorted(F,key=lambda e:-e[4])[:8]])
