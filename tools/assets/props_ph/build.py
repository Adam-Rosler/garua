#!/usr/bin/env python
"""Geometry stage: catalog entry -> assets_src/props_ph/_work/props/<model>.pkl  (LOD meshes in final orientation + everything the manifest needs).
build.py [--jobs 6] [--force] [--pack a,b] [id-regex ...]"""
import sys, os, re, math, json, pickle, hashlib, inspect, time, traceback, argparse, numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import core as K, comps as C, mats as M, vis as V
from core import T,S,R,xf,bbox,atom,geo
from catalog import CAT, IDS
OUT=K.WORK+'/props'; os.makedirs(OUT,exist_ok=True); VER='6'
mname=lambda i: i.replace(':','_')
IDQ=[0,0,0,1]
def src_hash(p):
    s=repr(sorted((k,v if not callable(v) else '') for k,v in p.items() if k not in('rooms','mass','cat','pack','notes','hang','brk','anchored','knock','tint','tex','light')))+VER
    s+=''.join(open(f'{K.HERE}/{f}').read() for f in('core.py','simplify.mjs','vis.py')) if 0 else ''
    if callable(p.src):
        try: s+=inspect.getsource(inspect.unwrap(p.src))+str([c.cell_contents for c in (p.src.__closure__ or ())])
        except Exception: s+=open(K.HERE+'/comps.py').read()
    if p.cut: s+=inspect.getsource(getattr(C,p.cut))
    return hashlib.md5(s.encode()).hexdigest()[:12]
def split_em(ps):
    """faces that are lit in the emission map become their own em_ material"""
    out=[]
    for p in ps:
        sp=M.split_of(p.mat)
        if not sp: out.append(p); continue
        a=p.mat.split('/')[0]; f,th,e=sp; im=K.srcimg(f'{K.PH}/{a}/maps/{f}',1024).astype(np.float32).max(2)/255; uv=p.uv[p.idx]; v=np.zeros(len(uv))
        for w in((1/3,)*3,(.8,.1,.1),(.1,.8,.1),(.1,.1,.8)): c=(uv*np.array(w)[None,:,None]).sum(1)%1; v=np.maximum(v,im[(c[:,1]*1024).astype(int)%1024,(c[:,0]*1024).astype(int)%1024]) if 0 else v+im[(c[:,1]*1024).astype(int)%1024,(c[:,0]*1024).astype(int)%1024]/4
        k=v>th
        if k.any(): q=K.cut(p,k); q.mat=f'{a}/{e["name"]}'; out.append(q)
        if (~k).any(): out.append(K.cut(p,~k))
    return out
def split_art(ps):
    """picture surfaces of frames -> material 'asset/art', uv normalised to 0..1 over the picture"""
    for p in ps:
        if re.search(r'artwork$|_canvas$',p.mat): lo,hi=p.uv.min(0),p.uv.max(0); p.uv=(p.uv-lo)/(hi-lo); p.mat=p.mat.split('/')[0]+'/art'
    return ps
def nodename(p,a): return re.sub(r'^'+re.escape(a)+r'_*','',p.node) or 'part'
def close_doors(p,ps):
    for q in ps:
        for rx,cv in p.close.items():      # 1 = turn until flat, degrees = turn by that much about y first (doors open wider than 90), (x,y,z) = push in
            if re.search(rx.replace('~',p.asset),q.node):
                if isinstance(cv,tuple): q.pos=q.pos+np.array(cv,float); break
                if abs(cv)>1: o=K.nodeorigin(p.asset,q.node); r=xf([q],T(*o)@R('y',cv)@T(*-o))[0]; q.pos,q.nrm=r.pos,r.nrm
                t=q.pos[q.idx]; n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); A=np.linalg.norm(n,axis=1); h=np.abs(n[:,1])<.2*A; a=np.degrees(np.arctan2(n[h,0],n[h,2]))%180; hi,_=np.histogram(a,180,(0,180),weights=A[h]); a0=float(np.argmax(np.convolve(np.r_[hi[-3:],hi,hi[:3]],np.ones(5),'same')[3:-3]))+.5; a0=a0-180 if a0>90 else a0
                o=K.nodeorigin(p.asset,q.node); r=xf([q],T(*o)@R('y',-a0)@T(*-o))[0]; q.pos,q.nrm=r.pos,r.nrm; break
    return ps
def gather(p,lod=None):
    """parts in final position, node definitions {tag:dict}, composite?"""
    comp=callable(p.src); defs={}; org={}
    if comp:
        ps=p.src(lod=lod) if lod is not None else p.src()
        for t in {q.tag for q in ps if q.tag}: defs[t]=dict(p.parts[t]) if p.parts and t in p.parts else None
        for q in ps:
            if q.tag and defs.get(q.tag) is None: q.tag=None
    else:
        ps=atom(p.asset,p.sel,p.drop)
        if p.close: ps=close_doors(p,ps)
        if p.cut: ps=getattr(C,p.cut)(ps)
        for q in ps:
            q.tag=None
            for rx,d in (p.parts or {}).items():
                if re.search(rx.replace('~',re.escape(p.asset)),q.node): q.tag=d.get('name') or nodename(q,p.asset); defs[q.tag]=dict(d); org.setdefault(q.tag,K.nodeorigin(p.asset,q.node)); break
    ps=split_art(split_em(ps)); A=np.eye(4)
    if p.layer:
        for q in ps:
            if re.search(p.layer,q.node) or re.search(p.layer,q.mat): q.mat+='#o'
    for ax,d in p.rot or []: A=R(ax,d)@A
    A=(S(*p.scale) if isinstance(p.scale,tuple) else S(p.scale or 1))@R('y',p.yaw or 0)@A; ps=xf(ps,A); lo,hi=bbox(ps); c=(lo+hi)/2; m=p.mount or 'floor'; t=[-c[0],-lo[1],-c[2]]
    if m=='wall': t[2]=-lo[2]
    if m=='ceiling': t[1]=-hi[1]
    if p.keep=='y': t[1]=0
    if p.ctr=='base': v=np.concatenate([q.pos for q in ps]); b=v[v[:,1]<lo[1]+.05*(hi[1]-lo[1])+.004]; t[0],t[2]=(-(b.min(0)+b.max(0))/2)[[0,2]]
    if p.ctr=='none': t[0]=t[2]=0
    if p.ground and p.mount!='wall': t[1]-=p.ground
    if p.shift: t=[a+b for a,b in zip(t,p.shift)]
    B=T(*t); ps=xf(ps,B); W=gather.W=B@A; nodes=[]
    for tag,d in defs.items():
        q=[x for x in ps if x.tag==tag]; lo,hi=bbox(q); c=(lo+hi)/2; pv=d.pop('pivot',None); v=np.concatenate([x.pos for x in q])
        if pv=='origin' and tag in org: o=(W@np.r_[org[tag],1])[:3]
        elif pv=='left': o=[lo[0],lo[1],lo[2]]
        elif pv=='right': o=[hi[0],lo[1],lo[2]]
        elif pv=='top': o=[c[0],hi[1],c[2]]
        elif pv=='bottom' or pv=='origin': o=[c[0],lo[1],c[2]]
        elif pv in('bottomback','backbottom'): b=v[v[:,1]<lo[1]+.06*(hi[1]-lo[1])]; o=[c[0],lo[1]+.03*(hi[1]-lo[1]),b[:,2].min() if pv=='backbottom' else (b[:,2].min()+b[:,2].max())/2]
        elif pv=='centre':
            a=np.concatenate([x.pos[x.idx].mean(1) for x in q]); w=np.concatenate([np.linalg.norm(np.cross(x.pos[x.idx[:,1]]-x.pos[x.idx[:,0]],x.pos[x.idx[:,2]]-x.pos[x.idx[:,0]]),axis=1) for x in q]); o=(a*w[:,None]).sum(0)/w.sum()
        elif isinstance(pv,(list,tuple)): o=pv
        else: o=c
        if re.search('hand',tag,re.I) and d.get('axis')=='z': w=v-np.asarray(o,float); k=np.argmax(w[:,0]**2+w[:,1]**2); d['restAngle']=round(float(np.degrees(np.arctan2(w[k,0],w[k,1]))%360),1)      # clock hands: degrees clockwise from 12 in the rest pose
        d.pop('name',None); nodes.append(dict(name=tag,pivot=[round(float(x),5) for x in o],**d))
    return ps,nodes,comp
def foliage_cols(g,ao):
    """vertex colour for foliage: (bend, phase, flutter, ao).  Leaves that hang on rigid stems keep their base still."""
    n=len(g.pos); col=np.full((n,4),255,np.uint8); fol=np.array([M.rec(m)['shading']=='foliage' for _,m in g.groups]); fv=fol[g.grp]
    col[:,3]=np.clip(ao*255,0,255)
    if not fv.any(): return col
    from scipy.spatial import cKDTree
    P=g.pos; ti=np.where(fol[g.tmat()])[0]; I=g.idx[ti]; from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    _,w=np.unique(np.round(P*1e4).astype(np.int64),axis=0,return_inverse=True); w=w.ravel(); e=np.concatenate([w[I[:,[0,1]]],w[I[:,[1,2]]]]); N=w.max()+1; _,l=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(N,N)),directed=False); lab=l[w]; H=np.ptp(P[:,1])
    vi=np.where(fv)[0]; r=np.random.default_rng(5); ph=r.random(l.max()+2)
    rigid=P[~fv]; low=P[vi][:,1].min(); stems=np.concatenate([M_ for M_ in [rigid] if len(M_)]) if len(rigid) else np.zeros((0,3)); near=cKDTree(stems) if len(stems) else None; order=np.argsort(lab[vi]); vs=vi[order]; ls=lab[vs]; cutp=np.flatnonzero(np.r_[True,ls[1:]!=ls[:-1],True]); bend=np.zeros(n); fl=np.zeros(n)
    for a,b in zip(cutp[:-1],cutp[1:]):
        k=vs[a:b]; q=P[k]
        if near is not None and len(k)<len(vi)*.5: d,_=near.query(q); at=q[np.argmin(d)]
        else: at=q[np.argmin(q[:,1])]
        s=np.linalg.norm(q-at,axis=1); L=max(s.max(),1e-3); f=s/L; bend[k]=np.clip(.34*np.sqrt(L)*f,0,.46); fl[k]=np.clip(f**1.6*min(1,L/.18)*.55,0,1)
    col[vi,0]=np.clip(bend[vi]*255,0,255); col[vi,1]=ph[lab[vi]]*255; col[vi,2]=np.clip(fl[vi]*255,0,255); return col
def budget(p,S0):
    """triangle cap of LOD0; small things are looked at from close by"""
    cap=p.cap or 5200; return cap if p.exact else int(min(cap*1.8,max(cap,4500)) if S0<.55 else min(cap*1.2,max(cap,6000)))
def wants_ao(p,groups,comp,fol): return bool(comp or fol or p.ao or any((M.rec(k)['_job'] or {}).get('arm') and '_arm' not in M.rec(k)['_job']['arm'].lower() for _,k in groups))
def vcol(p,g,g0):
    """vertex colours: baked occlusion (rgb = 1) or foliage (bend, phase, flutter, ao)"""
    m=p.mount or 'floor'; fo=np.array([M.rec(k)['shading']=='foliage' for _,k in g.groups])[g.grp]; ao=V.vertex_ao(g.pos,g.nrm,g0.pos,g0.idx,floor=0 if m in('floor','table') else None,two=fo if fo.any() else None,wall=m=='wall'); ao=np.where(fo,.25+.75*ao,.30+.70*np.clip(ao*1.08,0,1)); return foliage_cols(g,ao)
def dsided(p,g0,D,nodes=()):
    """groups whose back faces can be seen from outside; doors, lids and drawers are also looked at on their own, as they appear when open"""
    m=p.mount or 'floor'; tm=g0.tmat(); F=V.backfaces(g0.pos,g0.idx,tm,len(g0.groups),front=m=='wall',below=m not in('floor',) or D<.5); r={g0.groups[i]:bool(F[i,1]>30 and F[i,1]>.004*F[i].sum()) for i in range(len(g0.groups))}
    for n in nodes:
        ix=[i for i,(k,_) in enumerate(g0.groups) if k==n['name']]; t=np.isin(tm,ix)
        if n['type']=='spin' or not t.any(): continue
        u,inv=np.unique(g0.idx[t],return_inverse=True); F=V.backfaces(g0.pos[u],inv.reshape(-1,3),tm[t],len(g0.groups),front=n['type']=='slide',below=False)
        for i in ix: r[g0.groups[i]]|=bool(F[i,1]>30 and F[i,1]>.04*F[i].sum())
    return r
def build(p,force=False):
    f=f'{OUT}/{mname(p.id)}.pkl'; h=src_hash(p)
    if not force and os.path.exists(f):
        r=pickle.load(open(f,'rb'))
        if r['hash']==h: return r,True
    t0=time.time(); gen=callable(p.src) and 'lod' in inspect.signature(p.src).parameters; m=p.mount or 'floor'; 
    ps,nodes,comp=gather(p,0 if gen else None); base=geo(ps); lo,hi=base.bounds(); D=float(np.linalg.norm(hi-lo)); T0=base.tris; e0=float(np.clip(.0005*D,.00008,.003)); fol=any(M.rec(k)['shading']=='foliage' for _,k in base.groups)
    big=D>2.5 or (p.cap or 5200)>8000; S0=(hi-lo).max()
    cap=budget(p,S0)
    if gen:
        gs=[base]
        for i in(1,2): q,_,_=gather(p,i); gs.append(geo(q))
        U=list(dict.fromkeys(k for g in gs for k in g.groups))      # the levels use different materials (scans near, baked atlases far): one common group table
        for g in gs: g.grp=np.array([U.index(k) for k in g.groups],np.uint16)[g.grp]; g.groups=U
        base=gs[0]
        if gs[2].tris>1200: gs.append(K.simplify(gs[2],[dict(target=max(150,int(gs[2].tris*.3)),err=0,wn=.15,perm=True,loose=True,prune=True)])[0][0])
    else:
        lv=[dict(target=cap,err=e0,floor=min(300,T0),wn=p.wn or .4,perm=True)]
        o={'from':0,'err':0,'perm':True,'prune':not fol}
        if T0>500: lv+=[dict(o,frac=.30,min=150,maxErr=.012*D,wn=.25),dict(o,frac=.08,min=60,maxErr=.035*D,wn=.15,wuv=.35,loose=True)]
        elif T0>160: lv+=[dict(o,frac=.35,min=60,maxErr=.03*D,wn=.2,loose=True)]
        if T0>500 and (big or (hi-lo).max()>1.2): lv+=[dict(o,frac=.025,min=40,maxErr=.09*D,wn=.1,wuv=.25,loose=True)]
        gs=[g for g,_ in K.simplify(base,lv)]
    # overlay layers (labels, tape, screens) are lifted off the decimated surface below them
    over=np.array(['#' in k for _,k in base.groups])
    if over.any():
        for i,g in enumerate(gs): v=over[g.grp]; d=float(np.clip(1.3*K.deviation(base,g,3000)[0],.0002,.006)); g.pos[v]+=g.nrm[v]*d
    # drop levels that did not get meaningfully lighter
    keep=[gs[0]]
    for g in gs[1:]:
        if g.tris<.8*keep[-1].tris: keep.append(g)
    gs=keep[:4]; dev=[0.]+[K.deviation(gs[0],g)[0] for g in gs[1:]]
    l0=K.deviation(base,gs[0]) if not gen and T0>gs[0].tris else (0.,0.)
    dist=[]
    for i in range(1,len(gs)): a,b,c,d=(2.5,2.5,9,10) if i==1 else ((7,7,18,26) if i==2 else (16,14,40,60)); dist.append(round(float(np.clip(850*dev[i],a+b*D,c+d*D)),1))
    for i in range(1,len(dist)): dist[i]=max(dist[i],round(dist[i-1]*1.6,1))
    cull=round(float(np.clip(420*(hi-lo).max(),25,500)),1); dist.append(max(cull,round(dist[-1]*1.5,1) if dist else 0))
    g0=gs[0]; ref=base if base.tris<120000 else g0
    # double sided?
    ds=dsided(p,g0,D,nodes)
    nk={i:vcol(p,g,g0) for i,g in enumerate(gs)} if wants_ao(p,g0.groups,comp,fol) else {}
    sup=[] if p.sup is False else K.supports(ref); se=None
    if p.seats:
        if isinstance(p.seats,int): se=K.seats(g0 if g0.tris>1500 else ref,p.seats)
        else: se=[]; tt=K.tri(ref); [se.append(dict(s,y=round(K.raydown(tt,s['x'],s['z'],s.get('y0',.66)) or 0,3))) if 'y' not in s else se.append(s) for s in p.seats]
    cg=g0
    if fol:
        ng=[i for i,(_,k) in enumerate(g0.groups) if M.rec(k)['shading']!='foliage']
        if ng: k=np.isin(g0.tmat(),ng); u,inv=np.unique(g0.idx[k],return_inverse=True); cg=K.Geo(g0.pos[u],g0.nrm[u],g0.uv[u],inv.reshape(-1,3),g0.grp[u],g0.groups)
    col=K.collider(cg,p.col or ('box' if m=='wall' and hi[2]<.16 else ('box' if gen and 'crate' in p.id else 'auto'))); em=[i for i,(nd,k) in enumerate(g0.groups) if k.split('/')[1].startswith('em_') or M.rec(k)['shading']=='emissive']; lp=None
    if em:
        tt=K.tri(g0); s=np.isin(g0.tmat(),em); A=np.linalg.norm(np.cross(tt[s,1]-tt[s,0],tt[s,2]-tt[s,0]),axis=1); lp=[round(float(x),4) for x in (tt[s].mean(1)*A[:,None]).sum(0)/A.sum()]; q=tt[s].reshape(-1,3); lb=[q.min(0).round(4).tolist(),q.max(0).round(4).tolist()]
    r=dict(hash=h,id=p.id,gs=[(g.pos.astype(np.float32),g.nrm.astype(np.float32),g.uv.astype(np.float32),g.idx.astype(np.uint32),g.grp.astype(np.uint16)) for g in gs],groups=g0.groups,cols=nk,ds=ds,nodes=nodes,dist=dist,dev=dev,l0=l0,src_tris=T0,lo=lo.tolist(),hi=hi.tolist(),sup=sup,seats=se,collider=col,light=lp,lightbox=lb if em else None,gen=gen,secs=round(time.time()-t0,2))
    pickle.dump(r,open(f,'wb')); return r,False
def one(a):
    i,force=a; p=IDS[i]
    try: r,c=build(p,force); return i,None,c,dict(tris=[len(g[3]) for g in r['gs']],src=r['src_tris'],size=[round(b-a,3) for a,b in zip(r['lo'],r['hi'])],dist=r['dist'],l0=[round(x*1000,2) for x in r['l0']],ds=[k[1].split('/')[1] for k,v in r['ds'].items() if v],sup=[round(s['y'],3) for s in r['sup']],seats=[s['y'] for s in r['seats'] or []],col=r['collider']['type']+(str(len(r['collider']['parts'])) if 'parts' in r['collider'] else ''),light=r['light'],nodes=[(n['name'],n['pivot']) for n in r['nodes']],s=r['secs'])
    except Exception: return i,traceback.format_exc()[-1400:],False,None
if __name__=='__main__':
    ap=argparse.ArgumentParser(); ap.add_argument('ids',nargs='*'); ap.add_argument('--jobs',type=int,default=6); ap.add_argument('--force',action='store_true'); ap.add_argument('--pack'); ap.add_argument('-q',action='store_true'); a=ap.parse_args()
    L=[p for p in CAT if (not a.ids or any(re.fullmatch(x,p.id) for x in a.ids)) and (not a.pack or p.pack in a.pack.split(','))]; L.sort(key=lambda p:str(p.asset)); import multiprocessing as mp; t=time.time(); bad=0; n=0; log=open(K.WORK+'/build.log','a')
    with mp.get_context('spawn').Pool(min(a.jobs,len(L)),maxtasksperchild=40) as P:
        for i,err,c,info in P.imap_unordered(one,[(p.id,a.force) for p in L],chunksize=2):
            n+=1
            if err: bad+=1; print('FAIL',i,err,flush=True)
            elif not a.q: print(('= ' if c else '+ ')+i,json.dumps(info),flush=True)
            if not err: log.write(i+' '+json.dumps(info)+'\n')
    print(f'{n} props, {bad} failed, {time.time()-t:.0f}s')
