"""vk.twoside - the game culls back faces. This pass looks at the finished vehicle from outside (closed, with the doors taken off, and at the doors alone) and from the seats,
turns pieces round that are only ever seen from behind (inside out) and gives a second side to the triangles through which one would look into or through the vehicle: their back is met and
nothing with a front side follows within GAP metres (a back 5 mm in front of the next lining needs none)."""
import itertools,numpy as np
from .mesh import Mesh,_uniq_rows
OPEN=('door_','boot','tailgate','bonnet','bag_door','fuel_cap'); GAP=.03
def _dirs(): return [np.array(d,float)/np.linalg.norm(d) for d in itertools.product((-1,0,1),repeat=3) if any(d) and d!=(0,-1,0)]
def _under(v,n,keys):
    while n:
        if n.startswith(keys): return True
        n=v.nodes[n]['parent']
    return False
class _Rays:
    def __init__(s,T,clear):
        from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
        s.sc=rs.EmbreeScene(); s.g=TriangleMesh(s.sc,T.astype(np.float32)); s.clear=clear; e=T[:,1]-T[:,0]; s.N=np.cross(e,T[:,2]-T[:,0])
    def count(s,O,D,f,b,idx,ds,layers=8):
        """first opaque hit of every ray: +1 on the front or back counter of the triangle"""
        for k in range(0,len(O),1000000):
            o=O[k:k+1000000].astype(np.float32); d=D[k:k+1000000].astype(np.float32)
            for _ in range(layers):
                r=s.sc.run(o,d,output=True); p=np.asarray(r['primID']); h=p>=0; o,d,p,t=o[h],d[h],p[h],np.asarray(r['tfar'])[h]
                if not len(p): break
                c=s.clear[p]; q=p[~c]; back=((s.N[q]*d[~c]).sum(1)>0)&~ds[q]; np.add.at(b,idx[q[back]],1); np.add.at(f,idx[q[~back]],1); o,d=o[c]+d[c]*(t[c][:,None]+2e-4),d[c]
                if not len(o): break
def eyes(v):
    """eye points over the seats of vehicles with a cabin"""
    if 'interior' not in v.nodes and 'glass_windshield' not in v.nodes: return []
    out=[]
    for n in v.nodes:
        P=[p['m'].V for p in v.parts if p['node']==n]
        if n.startswith('seat_') and P: P=np.concatenate(P); lo,hi=P.min(0),P.max(0); out.append(((lo[0]+hi[0])/2,hi[1]-.05,(lo[2]+hi[2])/2+.12))
    return out[:7]
def close_backs(v,res=820,verbose=True,low=False):
    src=[p for p in v.low if p['lod']==3] if low else v.parts; ps=[p for p in src if not p.get('fixed') and not v.nodes[p['node']]['extra'].get('hidden') and len(p['m'].F)]
    cnt=[len(p['m'].F) for p in ps]; own=np.repeat(np.arange(len(ps)),cnt); loc=np.concatenate([np.arange(c) for c in cnt]); T=np.concatenate([p['m'].V[p['m'].F] for p in ps]); n=len(T)
    ds=np.repeat([bool(v.mats[p['mat']]['doubleSided']) for p in ps],cnt); clear=np.repeat([p['mat'].startswith(('glass','lens')) for p in ps],cnt); op=np.repeat([_under(v,p['node'],OPEN) for p in ps],cnt); f=np.zeros(n); b=np.zeros(n); h=np.zeros(n)
    def look(m,res):
        if m.sum()<20: return
        i=np.nonzero(m)[0]; t=T[i]; R=_Rays(t,clear[i]); lo,hi=t.min((0,1)),t.max((0,1)); c=(lo+hi)/2; r=np.linalg.norm(hi-lo)/2*1.01; g=(np.arange(res)+.5)/res*2*r-r; x,y=np.meshgrid(g,-g)
        for d in _dirs():
            u=np.cross([0,1,0] if abs(d[1])<.9 else [0,0,1],d); u/=np.linalg.norm(u); w=np.cross(d,u); O=c+x.reshape(-1,1)*u+y.reshape(-1,1)*w+d*3*r; R.count(O,np.tile(-d,(len(O),1)),f,b,i,ds[i])
            if not low: O=grid(t,d,int(res*.75)); np.add.at(h,i[holes(t,ds[i],clear[i],O,np.broadcast_to(-d,O.shape),GAP)[0]],1)
    look(np.ones(n,bool),res); E=[] if low else eyes(v)
    if op.any() and not low: look(~op,int(res*.8)); look(op,int(res*.8))
    if E:
        W=640; a,e=np.meshgrid((np.arange(W)+.5)/W*2*np.pi,(.5-(np.arange(W//2)+.5)/(W//2))*np.pi); D=np.stack([np.cos(e)*np.sin(a),np.sin(e),np.cos(e)*np.cos(a)],-1).reshape(-1,3)
        R=_Rays(T,clear)
        for q in E: O=np.tile(np.array(q),(len(D),1)); R.count(O,D,f,b,np.arange(n),ds); np.add.at(h,holes(T,ds,clear,O,D,GAP)[0],1)
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    new=[]; flips=[]; add=0; ar=np.linalg.norm(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]),axis=1)/2; o=np.r_[0,np.cumsum(cnt)]
    for k,p in enumerate(ps):
        fk,bk,hk=(a[o[k]:o[k+1]] for a in(f,b,h))
        if bk.sum()<4: continue
        m=p['m']; F=m.F; w=_uniq_rows(np.round(m.V*1e5).astype(np.int64))[1]; q=w[F]; nv=int(w.max())+1; g=coo_matrix((np.ones(len(F)*2),(np.r_[q[:,0],q[:,1]],np.r_[q[:,1],q[:,2]])),(nv,nv)); lab=connected_components(g,False)[1][q[:,0]]; nl=lab.max()+1; cf=np.bincount(lab,fk,nl); cb=np.bincount(lab,bk,nl)
        turn=(cb>=4)&(cb>4*cf); tt=turn[lab]
        if tt.any():
            vt=np.zeros(len(m.V),bool); vt[F[tt].ravel()]=True; N=m.N.copy(); N[vt]*=-1; F=F.copy(); F[tt]=F[tt][:,::-1]; p['m']=m=Mesh(m.V,F,N,m.UV); flips.append((p['node']+'/'+p['mat'],int(turn.sum()),ar[o[k]:o[k+1]][tt].sum()*1e4))
        seed=(hk>=2)&~tt&(not p['mat'].startswith('em_'))&(not low)
        if seed.any():   # one more ring of neighbours, so that no pin holes stay between the samples
            G=T[o[k]:o[k+1]].astype(float); nn=np.cross(G[:,1]-G[:,0],G[:,2]-G[:,0]); nn/=np.maximum(np.linalg.norm(nn,axis=1),1e-12)[:,None]; ed=np.sort(np.stack([q[:,[0,1]],q[:,[1,2]],q[:,[2,0]]],1).reshape(-1,2),1); key=ed[:,0].astype(np.int64)*nv+ed[:,1]; tri=np.repeat(np.arange(len(F)),3); s=np.argsort(key,kind='stable'); key,tri=key[s],tri[s]; j=np.nonzero(key[1:]==key[:-1])[0]; A,B=tri[j],tri[j+1]; ok=(nn[A]*nn[B]).sum(1)>.8; A,B=A[ok],B[ok]; grow=seed.copy()
            grow[B[seed[A]]]=True; grow[A[seed[B]]]=True; grow&=~tt
            # 0.4 mm behind the front side: the simplifier welds equal positions
            H=F[grow][:,::-1]; u,inv=np.unique(H,return_inverse=True); c=dict(p); c.update(m=Mesh(m.V[u]-m.N[u]*.0004,inv.reshape(-1,3),-m.N[u],m.UV[u]),lod=min(p['lod'],2),occ=False,copy=True,col=None if p.get('col') is None else p['col'][u]); new.append(c); add+=len(H)
    v.parts+=new
    if verbose: print(f"  two-sided{' (LOD 3)' if low else ''}: {add} triangles added on {len(new)} parts; turned round: "+(', '.join(f'{a} x{c} {x:.0f} cm2' for a,c,x in sorted(flips,key=lambda z:-z[2])[:14]) or 'none')+f"; from behind before {b.sum()/max((f+b).sum(),1)*100:.2f} %, holes {h.sum()/max(f.sum()+b.sum(),1)*100*(1 if low else 1.78):.2f} %",flush=True)
def grid(T,d,res):
    """origins of res x res parallel rays that look at the triangles along -d"""
    lo,hi=T.min((0,1)),T.max((0,1)); c=(lo+hi)/2; r=np.linalg.norm(hi-lo)/2*1.01; g=(np.arange(res)+.5)/res*2*r-r; x,y=np.meshgrid(g,-g); u=np.cross([0,1,0] if abs(d[1])<.9 else [0,0,1],d); u/=np.linalg.norm(u); w=np.cross(d,u); return c+x.reshape(-1,1)*u+y.reshape(-1,1)*w+d*3*r
def sphere(W=480):
    a,e=np.meshgrid((np.arange(W)+.5)/W*2*np.pi,(.5-(np.arange(W//2)+.5)/(W//2))*np.pi); return np.stack([np.cos(e)*np.sin(a),np.sin(e),np.cos(e)*np.cos(a)],-1).reshape(-1,3)
def holes(T,ds,clear,O,D,gap=.03):
    """what a renderer that culls back faces misses: rays (all with one direction, or all from one point) that meet a triangle from behind with no front side in front of it or within `gap` metres after it.
    -> (index of that triangle per missed ray, number of rays that meet anything, mask of the missed rays). Glass is looked through; sheets with two coinciding sides are fine."""
    from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    N=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); O=np.asarray(O,np.float32); D=np.asarray(D,np.float32); par=np.ptp(D,axis=0).max()<1e-6
    front=ds|(((N@D[0])<0) if par else (((T[:,0]-O[0])*N).sum(1)<0)); t=[]; ids=[]
    for m in (front&~clear,~front&~clear):
        i=np.nonzero(m)[0]; tt=np.full(len(O),np.inf); id_=np.full(len(O),-1)
        if len(i): sc=rs.EmbreeScene(); g=TriangleMesh(sc,T[i].astype(np.float32)); r=sc.run(O,D,output=True); p=np.asarray(r['primID']); h=p>=0; tt[h]=np.asarray(r['tfar'])[h]; id_[h]=i[p[h]]
        t.append(tt); ids.append(id_)
    miss=(ids[1]>=0)&(t[1]<t[0]-gap); return ids[1][miss],int((np.isfinite(t[0])|np.isfinite(t[1])).sum()),miss
def low_sides(T,ds,clear,room,fly=False,res=360,gap=.15):
    """LOD 3 is drawn from 110 m on: which triangles need a second side there? Only those through which one would look into or through the vehicle (nothing with a front side within `gap` metres
    behind them), the most visible ones first and never more than `room`. Views from below count for things that fly. -> (indices, share of the missed rays before, after)"""
    dirs=[d for d in _dirs() if fly or d[1]>-.01]; got=np.zeros(len(T),bool); sh=[]
    for r in range(4):
        i2=np.nonzero(got)[0]; A=np.concatenate([T,T[i2][:,::-1]]); a,b=np.r_[ds,ds[i2]],np.r_[clear,clear[i2]]; hit=np.zeros(len(A)); seen=0
        for d in dirs: O=grid(T,d,res); i,n,_=holes(A,a,b,O,np.broadcast_to(-d,O.shape),gap); np.add.at(hit,i,1); seen+=n
        sh.append(hit.sum()/max(seen,1)); h=hit[:len(T)]*~got; o=np.argsort(-h)[:max(0,room-int(got.sum()))]; o=o[h[o]>=3]
        if r==3 or not len(o): break
        got[o]=True
    return np.nonzero(got)[0],sh[0],sh[-1]
def close_low(v,budget=800,verbose=True):
    close_backs(v,500,low=True)
    ps=[p for p in v.low if p['lod']==3 and not p.get('fixed') and not v.nodes[p['node']]['extra'].get('hidden') and len(p['m'].F)]; cnt=[len(p['m'].F) for p in ps]; o=np.r_[0,np.cumsum(cnt)]; T=np.concatenate([p['m'].V[p['m'].F] for p in ps]); rep=lambda f: np.repeat([f(p) for p in ps],cnt)
    i,a,b=low_sides(T,rep(lambda p: bool(v.mats[p['mat']]['doubleSided'])),rep(lambda p: p['mat'].startswith(('glass','lens'))),budget-sum(len(p['m'].F) for p in v.low if p['lod']==3),any(n.startswith('rotor') or n=='wing' for n in v.nodes)); sel=np.zeros(len(T),bool); sel[i]=True
    for k,p in enumerate(ps):
        s=sel[o[k]:o[k+1]]
        if s.any(): m=p['m']; u,inv=np.unique(m.F[s][:,::-1],return_inverse=True); c=dict(p); c.update(m=Mesh(m.V[u]-m.N[u]*.0004,inv.reshape(-1,3),-m.N[u],m.UV[u])); v.low.append(c)
    if verbose: print(f'  LOD 3: {len(i)} second sides, holes {a*100:.2f} -> {b*100:.2f} %',flush=True)
def patch_holes(v,store,res=560,gap=GAP,verbose=True):
    """after the simplification: every LOD is looked at from outside (LOD 0 from the seats too); triangles met from behind with nothing in front of the ray within `gap` metres get a second side.
    store = [node, material, mesh, colours, flap weights or None, {lod: faces}]"""
    txt=[]
    for l in (0,1,2):
        it=[q for q in store if len(q[5].get(l,())) and not v.nodes[q[0]]['extra'].get('hidden')]
        if not it: continue
        cnt=[len(q[5][l]) for q in it]; o=np.r_[0,np.cumsum(cnt)]; T=np.concatenate([q[2].V[q[5][l]] for q in it]); ds=np.repeat([bool(v.mats[q[1]]['doubleSided']) for q in it],cnt); clear=np.repeat([q[1].startswith(('glass','lens')) for q in it],cnt); hole=np.zeros(len(T)); seen=add=0
        views=[(grid(T,d,res),np.broadcast_to(-d,(res*res,3))) for d in _dirs()]
        if l==0: D=sphere(); views+=[(np.broadcast_to(np.array(q),D.shape),D) for q in eyes(v)]
        for O,D in views: i,n,_=holes(T,ds,clear,O,D,gap); np.add.at(hole,i,1); seen+=n
        for k,q in enumerate(it):
            sel=hole[o[k]:o[k+1]]>=2
            if not sel.any() or q[1].startswith('em_'): continue
            m=q[2]; H=q[5][l][sel][:,::-1]; u,inv=np.unique(H,return_inverse=True); n0=len(m.V); q[2]=Mesh(np.concatenate([m.V,m.V[u]-m.N[u]*.0004]),m.F,np.concatenate([m.N,-m.N[u]]),np.concatenate([m.UV,m.UV[u]])); q[3]=np.concatenate([q[3],q[3][u]]); q[4]=None if q[4] is None else np.concatenate([q[4],q[4][u]]); q[5][l]=np.concatenate([q[5][l],inv.reshape(-1,3)+n0]); add+=len(H)
        txt.append(f'LOD {l} {hole.sum()/max(seen,1)*100:.2f} % -> +{add}')
    if verbose: print('  holes:',', '.join(txt),'triangles',flush=True)
