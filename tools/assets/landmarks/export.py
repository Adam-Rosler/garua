"""Mesh(es) -> <id>.gmdl (3 LODs, baked AO/dirt vertex colours) + <id>_walk.gmdl + json fragment."""
import os,sys,json,math,subprocess,tempfile,time,numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(f'{HERE}/../../..'); sys.path[:0]=[HERE,f'{ROOT}/tools/common']
import mats,kit; from gbin import write_gbin,read_gbin
BUILD=f'{ROOT}/assets_src/landmarks/build'; PUB=f'{ROOT}/public/models/landmarks'
def _scene(models,extra=None):
    from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    V=[]
    for m in models:
        for q in m.parts:
            if q['lod']&1 and mats.get(q['mat'])['alpha']!='blend' and not q['mat'].startswith('em_'): V.append(q['p'][q['i']])
    if extra is not None and len(extra): V.append(extra)
    sc=rs.EmbreeScene(); 
    if V: TriangleMesh(sc,np.concatenate(V).astype(np.float32))
    return sc
def _hemi(n,seed=1):
    r=np.random.RandomState(seed); u=(np.arange(n)+.5)/n; ph=np.arange(n)*2.399963; z=np.sqrt(1-u); s=np.sqrt(u); return np.stack([s*np.cos(ph),s*np.sin(ph),z],1)      # cosine weighted
def _ao(sc,p,n,rays=40,dist=6.):
    d=_hemi(rays); a=np.where(np.abs(n[:,:1])<.7,[[1.,0,0]],[[0,1.,0]]); t=np.cross(a,n); t/=np.maximum(np.linalg.norm(t,axis=1,keepdims=True),1e-9); b=np.cross(n,t); occ=np.zeros(len(p),np.float32); rnd=np.random.RandomState(3).rand(len(p))*2*np.pi; c,s=np.cos(rnd)[:,None],np.sin(rnd)[:,None]; t,b=t*c+b*s,b*c-t*s
    for k in range(rays):
        D=(t*d[k,0]+b*d[k,1]+n*d[k,2]).astype(np.float32); h=sc.run((p+n*.012).astype(np.float32),D,np.full(len(p),dist,np.float32),query='DISTANCE'); occ+=np.where(h<dist*.999,1-(h/dist)**.7,0)
    return np.clip(1-occ/rays,0,1)
def _limit(val,P,I,k=.16,pw=1.3,lo=.06,it=24,up=True):
    """Lipschitz filter over mesh edges: on long edges a value may differ only a little, so contact darkness never bleeds metres into a flat wall
    made of large triangles (short edges keep their full contrast).  up: raise the low end (AO), else lower the high end (grime)."""
    if not len(I): return val
    E=np.concatenate([I[:,[0,1]],I[:,[1,2]],I[:,[2,0]]]); L=np.linalg.norm(P[E[:,0]]-P[E[:,1]],axis=1); J=np.clip(k/np.maximum(L,1e-3)**pw,lo,1.); s=J<.95; E,J=E[s],J[s]; v=val.copy()
    if not len(E): return v
    a=np.concatenate([E[:,0],E[:,1]]); b=np.concatenate([E[:,1],E[:,0]]); j=np.concatenate([J,J])
    for _ in range(it):
        w=v.copy(); (np.maximum if up else np.minimum).at(w,a,v[b]-j if up else v[b]+j)
        if np.abs(w-v).max()<.004: break
        v=w
    return v
def shade(models,ground=None,rays=40,dist=6.,dirt=1.,ground_tris=None,dirtcol=(.62,.54,.44)):
    """bake AO into col.a and grime into col.rgb.  Every triangle corner is sampled a little inside its triangle (further in on large ones), the vertex takes the
    area-weighted mean, then _limit() keeps the result free of blotches on large faces."""
    sc=_scene(models,ground_tris)
    for m in models:
        if not m.shade: continue
        for q in m.parts:
            r=mats.get(q['mat'])
            if r['alpha']=='blend' or r['sh']=='emissive': continue
            P,N,I=q['p'],q['n'],q['i']; k=len(P)
            if not len(I): continue
            cen=P[I].mean(1); ar=np.linalg.norm(np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]),axis=1)+1e-7; acc=np.zeros((k,3)); w=np.zeros(k)
            for j in range(3): np.add.at(acc,I[:,j],cen*ar[:,None]); np.add.at(w,I[:,j],ar)
            d=acc/np.maximum(w,1e-7)[:,None]-P; l=np.maximum(np.linalg.norm(d,axis=1,keepdims=True),1e-6); S=P+np.where(w[:,None]>0,d/l*np.where(l<.35,np.minimum(l*.25,.05),np.minimum(l*.45,.55)),0); ao=_ao(sc,S,N,rays,dist)
            big=l[:,0]>.45
            if big.any(): S2=P+d/l*np.minimum(l*.85,1.3); a2=_ao(sc,S2[big],N[big],rays,dist); ao[big]=np.maximum(ao[big],a2)
            ao=_limit(ao,P,I); q['ao']=ao; q['c'][:,3]=ao*.92+.08
            if dirt>0 and not r['set'] in('signs','art') and r['uv']=='m':
                g=(1-ao)**1.6; n1=kit.noise(P,1.1,1,3); n2=kit.noise(P*[1,.22,1],.35,2,2); y=P[:,1]-(ground(P[:,0],P[:,2]) if callable(ground) else (ground or 0)); splash=np.clip(1-y/.55,0,1)*np.clip(1-abs(N[:,1])*1.2,0,1)*.35*(y>-.05); st=np.clip((n2-.55)*2.2,0,1)*np.clip(1-abs(N[:,1])*1.4,0,1)*.18; e=np.clip(dirt*(g*.55*(.55+.9*n1)+splash*(.4+n1)+st*(.35+g)),0,.6); e=_limit(e,P,I,.10,1.3,.02,up=False)[:,None]; q['c'][:,:3]*=(1-e)+e*np.array(dirtcol); q['c'][:,:3]*=(.965+.07*n1)[:,None]
def _group(parts,mask):
    G={}
    for q in parts:
        if q['lod']&mask: G.setdefault((q['node'],q['mat']),[]).append(q)
    out=[]
    for (nd,mt),L in G.items():
        n=np.cumsum([0]+[len(q['p']) for q in L]); P=np.concatenate([q['p'] for q in L]); N=np.concatenate([q['n'] for q in L]); U=np.concatenate([q['uv'] for q in L]); C=np.concatenate([q['c'] for q in L]); I=np.concatenate([q['i']+o for q,o in zip(L,n)]); r=mats.get(mt)
        if r['uv']=='m' and r['metres']: U=U/r['metres']
        out.append([nd,mt,P,N,U,C,I])
    return out
def _weld(P,N,U,C,I,uq=2048):
    k=np.concatenate([np.round(P*2000),np.round(N*60),np.round(U*uq),np.round(C*42)],1).astype(np.int64); h=k@np.random.RandomState(5).randint(1,2**40,k.shape[1]); _,ix,inv=np.unique(h,return_index=True,return_inverse=True); I=inv.reshape(-1)[I]; ok=(I[:,0]!=I[:,1])&(I[:,1]!=I[:,2])&(I[:,0]!=I[:,2]); return P[ix],N[ix],U[ix],C[ix],I[ok]
def _compact(P,N,U,C,I): u,inv=np.unique(I,return_inverse=True); return P[u],N[u],U[u],C[u],inv.reshape(I.shape)
def _simplify(groups,ratio,err,sloppy=0):
    arr={}; mt={'groups':[]}
    for k,(nd,m,P,N,U,C,I) in enumerate(groups):
        if len(I)<40: continue
        arr[f'p.{k}']=P.astype(np.float32); arr[f'a.{k}']=np.concatenate([N,U,C[:,:3]],1).astype(np.float32); arr[f'i.{k}']=I.astype(np.uint32).ravel(); mt['groups'].append(dict(k=str(k),ratio=ratio,err=err,prune=True,sloppy=sloppy))
    if not arr: return groups
    with tempfile.TemporaryDirectory(dir=BUILD) as d:
        write_gbin(f'{d}/a',mt,arr); subprocess.run(['node',f'{HERE}/lod.mjs',f'{d}/a',f'{d}/b'],check=True,cwd=ROOT); _,o=read_gbin(f'{d}/b'); o={k:v.copy() for k,v in o.items()}
    r=[]
    for k,g in enumerate(groups):
        if f'i.{k}' in o:
            I=o[f'i.{k}'].reshape(-1,3).astype(np.int64)
            if not len(I): continue
            g=g[:2]+list(_compact(*g[2:6],I))
        r.append(g)
    return r
def _merge_tints(models,lo=.07):
    """materials that differ only in their tint share one record: the common base is the channel-wise maximum, the ratio moves into the vertex colour (never below lo)"""
    T={}
    for m in models:
        for q in m.parts:
            r=mats.get(q['mat'])
            if r['set'] and r['uv']=='m' and r['alpha']=='opaque' and not any(r['em']) and '@' not in q['mat']: T.setdefault(r['set'],{})[q['mat']]=np.maximum(np.array(r['base'],float),.004)
    R={}
    for st,d in T.items():
        if len(d)<2: continue
        K=[]
        for n,t in sorted(d.items(),key=lambda x:-x[1].max()):
            for c in K:
                b=np.maximum(c['b'],t)
                if all((v/b).min()>=lo for v in list(c['m'].values())+[t]): c['b']=b; c['m'][n]=t; break
            else: K.append(dict(b=t.copy(),m={n:t}))
        for k,c in enumerate(K):
            if len(c['m'])<2: continue
            nn=f'{st}#@{k}'; r=dict(mats.get(next(iter(c['m'])))); r['base']=[round(float(v),4) for v in c['b']]; r['name']=f"{st.replace('w:','w_')}_t{k}"; mats.EXTRA[nn]=r
            for n,t in c['m'].items(): R[n]=(nn,t/c['b'])
    for m in models:
        for q in m.parts:
            if q['mat'] in R: nn,k=R[q['mat']]; q['mat']=nn; q['c']=q['c'].copy(); q['c'][:,:3]*=k
def write(path,models,lods=((1,None),(2,(.35,.03)),(4,(.10,.18))),maxd=(45,140,None),meta=None):
    """models: list of kit.Mesh or (Mesh, dict(lods=..,maxd=..,meta=..))"""
    P,N,U,C,I=[],[],[],[],[]; nv=ni=0; M=[]; ML=[]; mid={}; _merge_tints([m[0] if isinstance(m,tuple) else m for m in models])
    for m in models:
        o={}; 
        if isinstance(m,tuple): m,o=m
        lo=o.get('lods',lods); md=o.get('maxd',maxd); nn=list(m.nodes); rec=dict(name=m.name,bounds=None,nodes=[],lods=[])
        for k,x in enumerate(nn): Mx=m.nodes[x]; rec['nodes'].append(dict(name=x,parent=-1 if k==0 else 0,t=[round(float(v),4) for v in Mx[:3,3]],r=_quat(Mx[:3,:3]),s=[1,1,1]))
        allp=np.concatenate([q['p'] for q in m.parts]) if m.parts else np.zeros((1,3)); rec['bounds']=dict(min=[round(float(v),3) for v in allp.min(0)],max=[round(float(v),3) for v in allp.max(0)])
        for li,(mask,simp) in enumerate(lo):
            thin=[q for q in m.parts if not (simp and q.get('whole'))]; g=[[nd,mt,*_weld(*r)] for nd,mt,*r in _group(thin,mask)]
            if simp: g=_simplify(g,*simp)+[[nd,mt,*_weld(*r)] for nd,mt,*r in _group([q for q in m.parts if q.get('whole')],mask)]
            L=dict(prims=[],tris=0); 
            if li<len(md) and md[li]: L['maxDist']=md[li]
            for nd,mt,p,n,u,c,i in g:
                if not len(i): continue
                if mt not in mid: mid[mt]=len(ML); ML.append(mats.gmdl(mats.get(mt)))
                inv=np.linalg.inv(m.nodes[nd]); p=p@inv[:3,:3].T+inv[:3,3]; n=n@inv[:3,:3].T
                L['prims'].append(dict(node=nn.index(nd),mat=mid[mt],firstIndex=ni,indexCount=int(i.size),baseVertex=nv,vertexCount=len(p))); L['tris']+=len(i); P.append(p.astype(np.float32)); N.append(np.concatenate([np.clip(np.round(n*127),-127,127),np.zeros((len(n),1))],1).astype(np.int8)); U.append(u.astype(np.float32)); C.append(np.clip(np.round(c*255),0,255).astype(np.uint8)); I.append(i.astype(np.uint32).ravel()); nv+=len(p); ni+=i.size
            rec['lods'].append(L)
        if o.get('meta'): rec['meta']=o['meta']
        M.append(rec)
    b=write_gbin(path,dict(kind='gmdl',models=M,materials=ML,**(meta or {})),dict(pos=np.concatenate(P),nrm=np.concatenate(N),uv=np.concatenate(U),col=np.concatenate(C),idx=np.concatenate(I)))
    return dict(file=os.path.relpath(path,ROOT),mb=round(b/1e6,2),models={r['name']:[l['tris'] for l in r['lods']] for r in M},mats=len(ML),verts=nv)
def _quat(R):
    t=np.trace(R)
    if t>0: s=math.sqrt(t+1)*2; q=[(R[2,1]-R[1,2])/s,(R[0,2]-R[2,0])/s,(R[1,0]-R[0,1])/s,s/4]
    else:
        i=int(np.argmax(np.diag(R))); j,k=(i+1)%3,(i+2)%3; s=math.sqrt(max(1e-12,1+R[i,i]-R[j,j]-R[k,k]))*2; q=[0,0,0,0]; q[i]=s/4; q[j]=(R[j,i]+R[i,j])/s; q[k]=(R[k,i]+R[i,k])/s; q[3]=(R[k,j]-R[j,k])/s
    return [round(float(v),6) for v in q]
def write_walk(path,meshes,name):
    """collision triangles grouped by surface -> materials named after the surface class"""
    G={}
    for m in meshes:
        for sf,p,i in m.walk: G.setdefault(sf,[]).append((p,i))
    P,I,pr,ML=[],[],[],[]; nv=ni=0; lo,hi=np.full(3,1e9),np.full(3,-1e9)
    for sf in sorted(G):
        n=np.cumsum([0]+[len(p) for p,_ in G[sf]]); p=np.concatenate([p for p,_ in G[sf]]); i=np.concatenate([i+o for (_,i),o in zip(G[sf],n)]); k=np.round(p*1000).astype(np.int64); _,ix,inv=np.unique(k,axis=0,return_index=True,return_inverse=True); p=p[ix]; i=inv.reshape(-1)[i]; a=np.linalg.norm(np.cross(p[i[:,1]]-p[i[:,0]],p[i[:,2]]-p[i[:,0]]),axis=1); i=i[a>1e-6]
        pr.append(dict(node=0,mat=len(ML),firstIndex=ni,indexCount=int(i.size),baseVertex=nv,vertexCount=len(p))); ML.append(dict(name=sf,set=None,baseColor=[.8,.8,.8,1],roughness=.9,metalness=0,normalScale=1,alphaMode='opaque',alphaCutoff=.5,doubleSided=True,emissive=[0,0,0],clearcoat=0,transmission=0,shading='default',surface=sf)); P.append(p.astype(np.float32)); I.append(i.astype(np.uint32).ravel()); nv+=len(p); ni+=i.size; lo=np.minimum(lo,p.min(0)); hi=np.maximum(hi,p.max(0))
    if not P: return None
    P=np.concatenate(P); I=np.concatenate(I); b=write_gbin(path,dict(kind='gmdl',models=[dict(name=name,bounds=dict(min=[round(float(v),3) for v in lo],max=[round(float(v),3) for v in hi]),nodes=[dict(name='root',parent=-1,t=[0,0,0],r=[0,0,0,1],s=[1,1,1])],lods=[dict(prims=pr,tris=ni//3)])],materials=ML),dict(pos=P,nrm=np.tile(np.array([0,127,0,0],np.int8),(len(P),1)),uv=np.zeros((len(P),2),np.float32),idx=I))
    return dict(tris=ni//3,mb=round(b/1e6,2))
