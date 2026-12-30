"""Shared mesh back-end of the animal builders: smooth normals, curved (Phong) subdivision, weights, comb directions, LOD chain, gmdl writer, texture helpers."""
import os, sys, json, subprocess, tempfile, numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'../../..')); sys.path[:0]=[HERE,os.path.join(ROOT,'tools/common')]
import an_rig as AR; from gbin import write_gbin
PUB=os.path.join(ROOT,'public'); WORK=os.path.join(ROOT,'assets_src/chars/build'); TMP=os.environ.get('GARUA_TMP',tempfile.gettempdir()); DIST=[7,20,55,180]
nz=lambda v: v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
class Mesh:
    """split vertices: P positions, U uv, W (n,J) weights, F tris, M material per tri, G weld group per vertex (same group = same point in space), X dict of extra per-vertex arrays"""
    def __init__(s,P,F,U,W,M=None,G=None,X=None):
        s.P=np.asarray(P,float); s.F=np.asarray(F,np.int64); s.U=np.asarray(U,float); s.W=np.asarray(W,float); s.M=np.zeros(len(F),int) if M is None else np.asarray(M,int); s.X=X or {}
        s.G=np.unique(np.round(s.P*1e5).astype(np.int64),axis=0,return_inverse=True)[1].reshape(-1) if G is None else G
    def normals(s,sharp=None):
        f=np.cross(s.P[s.F[:,1]]-s.P[s.F[:,0]],s.P[s.F[:,2]]-s.P[s.F[:,0]]); a=np.zeros((s.G.max()+1,3))
        # angle weighted
        for k in range(3):
            e1=nz(s.P[s.F[:,(k+1)%3]]-s.P[s.F[:,k]]); e2=nz(s.P[s.F[:,(k+2)%3]]-s.P[s.F[:,k]]); w=np.arccos(np.clip((e1*e2).sum(1),-1,1)); np.add.at(a,s.G[s.F[:,k]],nz(f)*w[:,None])
        s.N=nz(a[s.G]); return s.N
    def subdivide(s,alpha=.7,keep=None):
        """one 1:4 step with Phong tessellation; keep: vertex mask whose edges stay straight"""
        s.normals(); F=s.F; e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); es=np.sort(e,1); u,inv=np.unique(es,axis=0,return_inverse=True); inv=inv.reshape(-1); a,b=u[:,0],u[:,1]; n=len(s.P); m=(s.P[a]+s.P[b])*.5
        pa=m-((m-s.P[a])*s.N[a]).sum(1,keepdims=True)*s.N[a]; pb=m-((m-s.P[b])*s.N[b]).sum(1,keepdims=True)*s.N[b]; al=np.full((len(u),1),alpha)
        if keep is not None: al[keep[a]&keep[b]]=0
        q=m*(1-al)+(pa+pb)*.5*al; P=np.concatenate([s.P,q]); mid=lambda x: np.concatenate([x,(x[a]+x[b])*.5]); T=len(F); i=inv+n; ab,bc,ca=i[:T],i[T:2*T],i[2*T:]
        G2=np.sort(s.G[u],1); _,g=np.unique(G2,axis=0,return_inverse=True); G=np.concatenate([s.G,s.G.max()+1+g.reshape(-1)])
        # one common point per welded edge
        cnt=np.zeros(G.max()+1); np.add.at(cnt,G,1); acc=np.zeros((G.max()+1,3)); np.add.at(acc,G,P); P=(acc/cnt[:,None])[G]
        s.F=np.concatenate([np.stack([F[:,0],ab,ca],1),np.stack([ab,F[:,1],bc],1),np.stack([ca,bc,F[:,2]],1),np.stack([ab,bc,ca],1)]); s.M=np.tile(s.M,4); s.U=mid(s.U); s.W=mid(s.W); s.X={k:mid(v) for k,v in s.X.items()}; s.P=P; s.G=G; return s
    def smooth(s,it=1,lam=.4,mask=None):
        """tangential+normal laplacian on weld groups"""
        n=s.G.max()+1; gf=s.G[s.F]; p=np.zeros((n,3)); p[s.G]=s.P; e=np.concatenate([gf[:,[0,1]],gf[:,[1,2]],gf[:,[2,0]]]); e=np.unique(np.sort(e,1),axis=0); w=np.zeros(n); np.add.at(w,e.reshape(-1),1); mk=np.ones(n) if mask is None else mask
        for _ in range(it):
            for l in(lam,-lam*1.04):
                a=np.zeros((n,3)); np.add.at(a,e[:,0],p[e[:,1]]); np.add.at(a,e[:,1],p[e[:,0]]); p=p+(a/np.maximum(w[:,None],1)-p)*l*mk[:,None]
        s.P=p[s.G]; return s
def merge(ms):
    P,F,U,W,M,o=[],[],[],[],[],0; ks=set().union(*[m.X.keys() for m in ms]); X={k:[] for k in ks}
    for m in ms:
        P.append(m.P); F.append(m.F+o); U.append(m.U); W.append(m.W); M.append(m.M); o+=len(m.P)
        for k in ks: d=next(x.X[k] for x in ms if k in x.X); X[k].append(m.X.get(k,np.zeros((len(m.P),)+d.shape[1:])))
    r=Mesh(np.concatenate(P),np.concatenate(F),np.concatenate(U),np.concatenate(W),np.concatenate(M),X={k:np.concatenate(v) for k,v in X.items()}); r.N=np.concatenate([m.N for m in ms]) if all(hasattr(m,'N') for m in ms) else r.normals(); return r
def top4(W):
    o=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,o,1); w/=np.maximum(w.sum(1,keepdims=True),1e-9); q=np.floor(w*255+1e-6); rem=(255-q.sum(1)).astype(int); fr=w*255-q; r=np.argsort(np.argsort(-fr,1),1); q+=(r<rem[:,None]); o=np.where(q>0,o,0); return o.astype(np.uint8),q.astype(np.uint8)
def comb_from_joints(W,N,dirs):
    d=W@dirs; d=d-(d*N).sum(1,keepdims=True)*N; return nz(d)
def write(path,name,m,rig,mats,meta,ratios=(1,.42,.15,.05),errs=(1,.02,.05,.15),dist=DIST,comb=None,groups=None,extra=None):
    """m.N must be set. comb: (n,4) float: xyz comb direction, w relative fur length. groups: list of joint-name lists used as simplification attributes. extra: one ready-made Mesh per LOD (feathers) appended to the prim of the same material"""
    ix=rig.ix; W=m.W/np.maximum(m.W.sum(1,keepdims=True),1e-9); S=np.stack([W[:,[ix[j] for j in g]].sum(1) for g in groups],1) if groups else np.zeros((len(m.P),0)); at=np.concatenate([m.N,m.U,S],1).astype(np.float32); d=tempfile.mkdtemp(dir=TMP); jobs=[]; sets=[]
    for g in sorted(set(m.M.tolist())):
        f=m.F[m.M==g]; fn=os.path.join(d,f'm{g}'); small=len(f)<300
        with open(fn,'wb') as h: h.write(m.P.astype(np.float32).tobytes()); h.write(at.tobytes()); h.write(f.astype(np.uint32).tobytes())
        jobs.append(dict(file=fn,nv=len(m.P),na=at.shape[1],ni=int(f.size),weights=[.3]*3+[.8]*2+[.35]*S.shape[1],ratios=[min(1,r*2) if small and r<1 else r for r in ratios],errs=list(errs),flags=[[],[],['Prune'],['Prune','Permissive']])); sets.append((g,fn))
    r=subprocess.run(['node',os.path.join(HERE,'lods.mjs')],input=json.dumps(dict(jobs=jobs)),capture_output=True,text=True,cwd=ROOT)
    if r.returncode: raise RuntimeError(r.stderr[-800:])
    A={k:[] for k in('pos','nrm','uv','jnt','wgt','idx','comb')}; nv=ni=0; lods=[]
    for k in range(len(ratios)):
        pr=[]; T=0
        for g,fn in sets:
            q=np.fromfile(fn+f'.lod{k}',np.uint32).reshape(-1)
            if not len(q): continue
            _,first=np.unique(q,return_index=True); o=q[np.sort(first)]; rm=np.zeros(len(m.P),np.int64); rm[o]=np.arange(len(o)); j,w=top4(W[o]); pr.append(dict(node=0,mat=g,firstIndex=ni,indexCount=int(len(q)),baseVertex=nv,vertexCount=len(o))); A['pos'].append(m.P[o]); n4=np.zeros((len(o),4),np.int8); n4[:,:3]=np.round(np.clip(m.N[o],-1,1)*127); A['nrm'].append(n4); A['uv'].append(m.U[o]); A['jnt'].append(j); A['wgt'].append(w); A['idx'].append(rm[q])
            if comb is not None: A['comb'].append(np.round(np.clip(comb[o],-1,1)*127).astype(np.int8))
            ni+=len(q); nv+=len(o); T+=len(q)//3
            if extra is not None and extra[k] is not None and (extra[k].M==g).any():
                e=extra[k]; ef=e.F[e.M==g]; u,ii=np.unique(ef,return_inverse=True); ii=ii.reshape(-1); j,w=top4(e.W[u]/np.maximum(e.W[u].sum(1,keepdims=True),1e-9)); p=pr[-1]; A['pos'].append(e.P[u]); n4=np.zeros((len(u),4),np.int8); n4[:,:3]=np.round(np.clip(e.N[u],-1,1)*127); A['nrm'].append(n4); A['uv'].append(e.U[u]); A['jnt'].append(j); A['wgt'].append(w); A['idx'].append(ii+p['vertexCount']); p['indexCount']+=int(len(ii)); p['vertexCount']+=len(u); ni+=len(ii); nv+=len(u); T+=len(ii)//3
        lods.append(dict(prims=pr,tris=T,maxDist=dist[k]))
    for _,fn in sets: os.remove(fn); [os.remove(fn+f'.lod{k}') for k in range(len(ratios))]
    os.rmdir(d); arr=dict(pos=np.concatenate(A['pos']).astype(np.float32),nrm=np.concatenate(A['nrm']),uv=np.concatenate(A['uv']).astype(np.float32),idx=np.concatenate(A['idx']).astype(np.uint32),jnt=np.concatenate(A['jnt']),wgt=np.concatenate(A['wgt']))
    if comb is not None: arr['comb']=np.concatenate(A['comb'])
    allp=np.concatenate([m.P]+([extra[0].P] if extra else [])); b=dict(min=[round(float(x),4) for x in allp.min(0)],max=[round(float(x),4) for x in allp.max(0)]); size=write_gbin(path,dict(kind='gmdl',models=[dict(name=name,bounds=b,nodes=[dict(name='root',parent=-1,t=[0,0,0],r=[0,0,0,1],s=[1,1,1])],lods=lods,meta=dict(skeleton=rig.meta(),rig=rig.rig,**meta))],materials=mats),arr); return dict(tris=[l['tris'] for l in lods],bytes=size,bounds=b)
def mat(name,set_,shading='default',**k):
    d=dict(name=name,set=set_,baseColor=[1,1,1,1],roughness=1,metalness=1,normalScale=1,alphaMode='opaque',alphaCutoff=.4,doubleSided=False,emissive=[0,0,0],clearcoat=0,transmission=0,shading=shading); d.update(k); return d
# --------------------------------------------------------------- 3-D noise for painting
os.environ.setdefault('NUMBA_NUM_THREADS','6'); import numba as nb
@nb.njit(inline='always')
def _h(i,j,k,s): x=(i*374761393+j*668265263+k*1274126177+s*1103515245)&0xffffffff; x=((x^(x>>13))*1274126177)&0xffffffff; return ((x^(x>>16))&0xffff)/65535.
@nb.njit(inline='always')
def _v(x,y,z,s):
    i,j,k=int(np.floor(x)),int(np.floor(y)),int(np.floor(z)); u,v,w=x-i,y-j,z-k; u=u*u*(3-2*u); v=v*v*(3-2*v); w=w*w*(3-2*w); r=0.
    for a in range(2):
        for b in range(2):
            for c in range(2): r+=_h(i+a,j+b,k+c,s)*(u if a else 1-u)*(v if b else 1-v)*(w if c else 1-w)
    return r
@nb.njit(parallel=True,cache=True)
def _vn(p,s):
    o=np.empty(len(p))
    for n in nb.prange(len(p)): o[n]=_v(p[n,0],p[n,1],p[n,2],s)
    return o
@nb.njit(parallel=True,cache=True)
def _fbm(p,f,o,s,g):
    r=np.empty(len(p))
    for n in nb.prange(len(p)):
        a=1.;t=0.;v=0.;q=f
        for k in range(o): v+=a*_v(p[n,0]*q,p[n,1]*q,p[n,2]*q,s+k*17); t+=a; a*=g; q*=2.03
        r[n]=v/t
    return r
@nb.njit(parallel=True,cache=True)
def _str(p,d,wid,lng,steps,s):
    r=np.empty(len(p))
    for n in nb.prange(len(p)):
        v=0.;w=0.
        for i in range(steps): k=-1+2*i/(steps-1); a=np.cos(k*1.3); q=k*lng*.5; v+=a*_v((p[n,0]+d[n,0]*q)/wid,(p[n,1]+d[n,1]*q)/wid,(p[n,2]+d[n,2]*q)/wid,s); w+=a
        r[n]=v/w
    return r
_c=lambda p: np.ascontiguousarray(np.asarray(p,np.float64))
def vnoise(p,s=0):
    """value noise, p (n,3) in cells -> 0..1"""
    return _vn(_c(p),s)
def fbm(p,f=1.,o=4,s=0,g=.5): return _fbm(_c(p),float(f),o,s,float(g))
def strands(p,d,wid=.0009,lng=.012,steps=9,s=5):
    """hair-like streaks: white noise averaged along the comb direction. wid = strand width (m), lng = length (m) -> ~N(0,1)"""
    r=_str(_c(p),_c(np.broadcast_to(d,np.shape(p))),float(wid),float(lng),steps,s); return (r-r.mean())/max(r.std(),1e-6)
