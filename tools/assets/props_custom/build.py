"""Build props -> assets_src/props_custom/build/<id>.npz (all LODs, welded, AO + weathering in vertex colour).
usage: build.py [ids | pack:<pack> ...] [-j 6]      vertex colour = (albedo multiplier rgb linear, AO)"""
import os
for v in('OPENBLAS_NUM_THREADS','OMP_NUM_THREADS','MKL_NUM_THREADS'): os.environ.setdefault(v,'1')
import sys, json, time, traceback, numpy as np, importlib, glob, concurrent.futures as cf
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[HERE,HERE+'/../../common']
import kit, mats
OUT=kit.SRC+'/build'; os.makedirs(OUT,exist_ok=True)
def load_defs():
    for f in sorted(glob.glob(HERE+'/props_*.py')): importlib.import_module(os.path.basename(f)[:-3])
    return kit.REG
_h=None
def hemi(n=64):
    global _h
    if _h is None:
        i=np.arange(n)+.5; r=np.sqrt(i/n); p=i*2.399963; _h=np.c_[r*np.cos(p),r*np.sin(p),np.sqrt(1-i/n)]
    return _h
def scene(sv,sf):
    from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    sc=rs.EmbreeScene(); return sc,TriangleMesh(sc,sv[sf].astype(np.float32))
def ao(V,N,sc,R,off,n=64):
    H=hemi(n); out=np.empty(len(V)); r=np.random.default_rng(1)
    t=np.where(np.abs(N[:,1:2])<.9,[[0,1.,0]],[[1.,0,0]]); T=np.cross(t,N); T/=np.maximum(np.linalg.norm(T,axis=1,keepdims=True),1e-9); B=np.cross(N,T); a=r.uniform(0,2*np.pi,len(V))
    for s in range(0,len(V),20000):
        e=slice(s,s+20000); ca,sa=np.cos(a[e])[:,None],np.sin(a[e])[:,None]; hx=H[None,:,0]*ca-H[None,:,1]*sa; hy=H[None,:,0]*sa+H[None,:,1]*ca
        D=T[e][:,None]*hx[...,None]+B[e][:,None]*hy[...,None]+N[e][:,None]*H[None,:,2:3]; O=np.repeat(V[e]+N[e]*off,n,0)
        d=sc.run(O.astype(np.float32),D.reshape(-1,3).astype(np.float32),query='DISTANCE').reshape(-1,n); out[e]=1-np.clip(1-d/R,0,1).mean(1)*1.0
    return out
def bake(v,n,f,sc,R,off,rays):
    """vertex occlusion = area-weighted mean over the faces round the vertex, sampled on the faces.  Sampling at the vertices themselves turned whole panels dark
    whose corners sit in a recess, and every LOD into another tone"""
    if len(f)==0: return np.ones(len(v))
    g=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]); l=np.linalg.norm(g,axis=1); ar=l/2; g=g/np.maximum(l,1e-20)[:,None]; g[(n[f].sum(1)*g).sum(1)<0]*=-1; g[l<1e-14]=[0,1,0]
    h=R*.09; k=np.maximum(np.clip(np.ceil(ar/(h*h)),1,32),min(8,max(1,2400//len(f)))).astype(int); ix=np.repeat(np.arange(len(f)),k); j=np.arange(len(ix)); r1=(.5+j*.7548776662466927)%1; r2=(.5+j*.5698402909980532)%1; su=np.sqrt(r1); b=np.c_[1-su,su*(1-r2),su*r2]; b[k[ix]==1]=1/3
    a=ao((v[f[ix]]*b[...,None]).sum(1),g[ix],sc,R,off,rays); w=(ar/k)[ix][:,None]*b; _,q=np.unique(np.c_[np.round(v/2e-5),np.round(n*6)].astype(np.int64),axis=0,return_inverse=True); q=q.ravel(); m=q.max()+1; t=q[f[ix]].ravel()
    d=np.bincount(t,w.ravel(),m); return np.where(d>1e-18,np.bincount(t,(w*a[:,None]).ravel(),m)/np.maximum(d,1e-18),1.)[q]
def snoise(P,s,seed=0):
    r=np.random.default_rng(seed); o=0
    for i in range(6): k=r.normal(size=3)*s*(1.7**(i%3)); o=o+np.sin(P@k+r.uniform(0,6.3))
    return o/6
def clean(P,flip=False,fix=True):
    """drop zero-area triangles, repair missing or badly bent normals, optionally turn triangles that face against their normals"""
    v,n,f=P['pos'],P['nrm'],P['idx']; c=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]); a=np.linalg.norm(c,axis=1); ok=a>2e-12; f=f[ok]; c=c[ok]
    if flip: b=(c*n[f].sum(1)).sum(1)<0; f=f.copy(); f[b]=f[b][:,[0,2,1]]; c[b]*=-1
    m=np.zeros_like(v)
    for i in range(3): np.add.at(m,f[:,i],c)
    l=np.linalg.norm(m,axis=1,keepdims=True); m=np.where(l>1e-15,m/np.maximum(l,1e-15),n); q=np.linalg.norm(n,axis=1,keepdims=True); n=np.where(q<.9,np.where(l>1e-15,m,[0,1.,0]),n)
    if fix:     # analytic normals of coarse folds can point away from the faces they shade: turn those (only) towards the mesh normal
        w=np.clip((.55-(n*m).sum(1,keepdims=True))/.45,0,1); n=n*(1-w)+m*w; q=np.linalg.norm(n,axis=1,keepdims=True); n=np.where(q>1e-6,n/np.maximum(q,1e-6),m)
    return {**P,'nrm':n,'idx':f}
def reduce(q,ratio,err):
    """extra quadric reduction (positions/uv untouched, only indices); err = allowed deviation in metres"""
    import meshoptimizer as mo; f=q['idx'].astype(np.uint32).ravel(); t=max(12,int(len(f)//3*ratio)*3)
    if len(f)<60 or t>=len(f): return q
    o=np.zeros(f.size,np.uint32); k=mo.simplify(o,f,np.ascontiguousarray(q['pos'],np.float32),target_index_count=t,target_error=err/max(float(np.ptp(q['pos'],axis=0).max()),1e-6))
    if k<12: return q
    f=o[:k].reshape(-1,3).astype(np.int64); u,inv=np.unique(f,return_inverse=True); return weld(clean({x:q[x][u] for x in('pos','nrm','uv','col')}|{'idx':inv.reshape(-1,3)},True))
def merge(ps):
    if len(ps)==1: return {x:ps[0][x] for x in('pos','nrm','uv','col','idx')}
    o=np.cumsum([0]+[len(p['pos']) for p in ps]); return {x:np.concatenate([p[x] for p in ps]) for x in('pos','nrm','uv','col')}|{'idx':np.concatenate([p['idx']+b for p,b in zip(ps,o)])}
def weld(P):
    q=np.c_[np.round(P['pos']/2e-5),np.round(P['nrm']*127),np.round(P['uv']/2e-5),np.round(P['col']*255)].astype(np.int64)
    _,ix,inv=np.unique(q,axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); f=inv[P['idx']]
    ok=(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,0]!=f[:,2]); f=f[ok]
    # order vertices by first use, tris by proximity (cheap cache optimisation)
    try:
        import meshoptimizer as mo; o=np.empty(f.size,np.uint32); mo.optimize_vertex_cache(o,f.ravel().astype(np.uint32),f.size,len(ix)); f=o.reshape(-1,3).astype(np.int64)
    except Exception: pass
    u,first=np.unique(f.ravel(),return_index=True); order=u[np.argsort(first)]; m=np.full(len(ix),-1); m[order]=np.arange(len(order))
    return {k:P[k][ix][order] for k in('pos','nrm','uv','col')}|{'idx':m[f]}
FLOOR=.35     # least occlusion of a vertex: the renderer multiplies its screen-space occlusion with it, both together must not end in black
GRIME={'street':.55,'rooftop':.6,'beach':.45,'fixture':.18,'home':.10,'kitchen':.12,'bath':.10,'shop':.12,'restaurant':.16,'office':.10,'health':.06,'gym':.12,'school':.14,'church':.15,'industrial':.45,'small':.10}
def one(pid):
    t0=time.time(); r=kit.REG[pid]; nl=r['lods'] or (4 if np.linalg.norm(r['size'])>2.6 else 3); A={}; meta={'lods':[]}; g=r.get('grime',GRIME.get(r['category'],.12))
    for l in range(nl):
        k=kit.build(pid,l); D=k.D
        if not k.parts: raise RuntimeError(f'{pid} lod{l} empty')
        solid=[p for p in k.parts if mats.get(p['mat'])['shading']!='glass']; sv=[];sf=[];o=0
        for p in solid: sv.append(p['v']);sf.append((p['f'][::2] if p['mat']=='a_leaves' else p['f'])+o);o+=len(p['v'])      # cut-out cards cover about half of their area
        av=np.concatenate([p['v'] for p in k.parts]); lo,hi=av.min(0),av.max(0); m=r['mount']
        if m in('floor','table') and r.get('ground',True): e=2*D+1; q=np.array([[-e,lo[1]-.001,-e],[e,lo[1]-.001,-e],[e,lo[1]-.001,e],[-e,lo[1]-.001,e]]); sv.append(q);sf.append(np.array([[0,2,1],[0,3,2]])+o);o+=4
        if m=='wall': e=2*D+1; q=np.array([[-e,-e,-.001],[e,-e,-.001],[e,e,-.001],[-e,e,-.001]]); sv.append(q);sf.append(np.array([[0,1,2],[0,2,3]])+o);o+=4
        sv=np.concatenate(sv) if sv else np.zeros((3,3)); sf=np.concatenate(sf) if sf else np.array([[0,1,2]]); R=float(np.clip(.45*D,.05,1.1)); prims={}; sc=scene(sv,sf)
        for p in k.parts:
            v,n=p['v'],p['n']; md=mats.get(p['mat']); a=np.ones(len(v)); thin=p['mat'] in('leaf','a_leaves'); raw=a
            if p['ao'] and md['shading'] not in('glass','emissive'): raw=np.clip(bake(v,n,p['f'],sc[0],R,max(5e-4,.0012*D),64),0,1); a=(.42+.58*raw) if thin else FLOOR+(1-FLOOR)*raw      # leaves and petals let light through; the renderer adds its own occlusion on top
            c=p['col'].copy()
            if md['shading']!='glass' and md['shading']!='emissive':
                gg=g*p.get('grime',.25 if thin else 1); oc=(1-(.42+.58*raw if thin else .10+.90*raw)**1.05)[:,None]
                c=c*(1-gg*.85*oc**1.4*np.array([.80,.88,1.])); nz=snoise(v,3.2/max(D,.3)*2,7)[:,None]; c=c*(1+.05*nz*(.4+gg))
                if r['category'] in('street','rooftop','beach','industrial'):
                    if m=='floor': s=np.exp(-np.maximum(v[:,1:2]-lo[1],0)/.14)*(.75+.35*snoise(v,9,3)[:,None]); c=c*(1-gg*.75*np.clip(s,0,1)*np.array([.55,.68,.80]))
                    d=np.clip(n[:,1:2],0,1)**3*gg*.22*(1+.4*nz); c=c*(1-d)+np.array([.46,.42,.36])*d
            c=np.clip(c,0,1); prims.setdefault((p['node'],p['mat']),[]).append(dict(pos=v,nrm=n,uv=p['uv'],col=np.c_[c,a],idx=p['f'],fix=bool(p.get('fix'))))
        L=[]; Q=[]
        for i,((nd,mt),ps) in enumerate(prims.items()):
            for fx in(False,True):
                w=[p for p in ps if p['fix']==fx]
                if not w: continue
                q=merge(w); q['pos']=q['pos']-np.array(k.nodes[nd]['pivot']); q=weld(clean(q,mt=='a_edible',mt not in('leaf','a_leaves')))
                if len(q['idx']): Q.append((i,nd,mt,q,fx))
        n0=sum(len(x[3]['idx']) for x in Q)
        if l==0: base=n0; Ds=float(np.linalg.norm(hi-lo))
        elif l>=2:      # the kit already builds real LODs; quadrics only trim the ones that stayed too heavy
            tg=max(base*(.11,.05)[l-2],(520,300)[l-2]); ds=min((10+18*Ds,22+48*Ds)[l-2],(150,320)[l-2])*r.get('ld',1); err=min(.0004*ds,(.004,.008)[l-2]*Ds)
            if n0>tg*1.3 and r.get('trim',True): Q=[(i,nd,mt,q if fx or mt in('leaf','a_leaves') or (l==2 and mats.get(mt)['shading']=='cloth') or mats.get(mt)['shading']=='glass' else reduce(q,tg/n0,err),fx) for i,nd,mt,q,fx in Q]
        for i in dict.fromkeys(x[0] for x in Q):
            w=[x for x in Q if x[0]==i]; nd,mt=w[0][1:3]; q=merge([x[3] for x in w])
            for x in q: A[f'{l}.{i}.{x}']=q[x].astype(np.int32 if x=='idx' else np.float32)
            L.append(dict(i=i,node=nd,mat=mt,v=len(q['pos']),t=len(q['idx'])))
        if l==0: meta.update(nodes=list(k.nodes.values()),lights=k.lights,colliders=k.colliders,sup=k.sup,info=k.info,lo=lo.tolist(),hi=hi.tolist())
        else:
            for n_ in k.nodes: assert n_ in [x['name'] for x in meta['nodes']],(pid,l,n_)
        meta['lods'].append(dict(prims=L,tris=sum(x['t'] for x in L),lo=lo.tolist(),hi=hi.tolist()))
    np.savez(f'{OUT}/{pid}.npz',meta=json.dumps(meta),**A)
    return pid,[l['tris'] for l in meta['lods']],[round(b-a,2) for a,b in zip(meta['lo'],meta['hi'])],r['size'],[round(x,3) for x in meta['lo']],len({p['mat'] for p in meta['lods'][0]['prims']}),round(time.time()-t0,1)
def safe(p):
    try: return one(p)
    except Exception: return p,traceback.format_exc()
def select(a):
    load_defs(); ids=[]
    for x in a:
        if x.startswith('pack:'): ids+=[i for i in kit.ORDER if kit.REG[i]['pack']==x[5:]]
        elif x.startswith('mod:'): ids+=[i for i in kit.ORDER if kit.REG[i]['fn'].__module__=='props_'+x[4:]]
        else: ids.append(x)
    return ids or list(kit.ORDER)
if __name__=='__main__':
    a=sys.argv[1:]; j=6
    if '-j' in a: i=a.index('-j'); j=int(a[i+1]); a=a[:i]+a[i+2:]
    ids=select(a); bad=0; t=time.time()
    with cf.ProcessPoolExecutor(min(j,len(ids)),initializer=load_defs) as ex:
        for r in ex.map(safe,ids):
            if len(r)==2: print('FAIL',r[0],r[1][-900:]); bad+=1
            else: print(f'{r[0]:26s} tris {str(r[1]):28s} size {r[2]} (spec {list(r[3])}) min {r[4]} mats {r[5]} {r[6]}s')
    print(f'{len(ids)} props, {bad} failed, {time.time()-t:.0f}s'); sys.exit(bad>0)
