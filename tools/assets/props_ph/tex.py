#!/usr/bin/env python
"""Texture stage: texture jobs referenced by the built props -> public/tex/props_ph/*.gtex (albedo+opacity bc7-srgb, normal bc5 (from float, see bc5.py), orm bc7 at half size).
tex.py [--jobs 6] [--force] [regex ...]"""
import sys, os, re, json, hashlib, time, argparse, traceback, numpy as np, cv2
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import core as K; sys.path.insert(0,K.ROOT+'/tools/common')
STATE=K.WORK+'/tex_state.json'
def rd(p,ch=3):
    a=cv2.imread(p,cv2.IMREAD_UNCHANGED); a=(a/257).astype(np.uint8) if a.dtype==np.uint16 else a; a=a[...,None] if a.ndim==2 else a
    if a.shape[2]>=3: a=np.concatenate([a[...,2::-1],a[...,3:]],2)
    if ch==3: a=a[...,:3] if a.shape[2]>=3 else np.repeat(a[...,:1],3,2)
    if ch==1: a=a[...,:1]
    return a
def fit(a,n): return a if a.shape[0]==n and a.shape[1]==n else cv2.resize(a,(n,n),interpolation=cv2.INTER_AREA if a.shape[0]>n else cv2.INTER_CUBIC).reshape(n,n,-1)
def fitn(a,n):
    """normal maps keep the fractions of the average"""
    return a if a.shape[0]==n and a.shape[1]==n else cv2.resize(a.astype(np.float32),(n,n),interpolation=cv2.INTER_AREA if a.shape[0]>n else cv2.INTER_LINEAR).reshape(n,n,-1)
def polished(nr,orm):
    """smooth away the 8 bit plateaus where the surface is glossy enough to show them (roughness below .45, fading out to .6)"""
    import bc5; w=np.clip((.60-fit(orm,nr.shape[0])[...,1:2].astype(np.float32)/255)/.15,0,1); return nr if w.max()<=0 else nr*(1-w)+bc5.deband(nr)*w
def coverage(key,n=2048):
    """uv texels used by the source mesh (centre rule, 1 px eroded) or None when the texture tiles"""
    a,m=key.split('@')[0].split('/',1); M=np.zeros((n,n),np.uint8); P=[p for p in K.scene(a).parts if p.mat==f'{a}/{m}'] if a!='x' else []
    if not P: return None
    T=np.concatenate([p.uv[p.idx] for p in P]); T=T-np.floor(T.min(1,keepdims=True)+1e-6)
    if np.ptp(T,axis=1).max()>1.5: return None
    for dx in(0,-1):
        for dy in(0,-1):
            t=T+[dx,dy]; k=(t.max(1)>0).all(1)&(t.min(1)<1).all(1)
            for q in np.round(t[k]*n*16-8).astype(np.int32): cv2.fillConvexPoly(M,q,255,cv2.LINE_8,4)
    return M
def dilate(maps,M,alpha=None):
    """fill everything outside the uv islands with the nearest island texel: no dark seams after decimation / mip mapping"""
    n=M.shape[0]; A=M>0
    if alpha is not None: A&=fit(alpha,n)[...,0]>140
    E=cv2.erode(A.astype(np.uint8),np.ones((3,3),np.uint8))>0; src=E if E.mean()>.02 else A
    if src.all() or not src.any(): return maps
    d,l=cv2.distanceTransformWithLabels((~src).astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL); lut=np.zeros(l.max()+1,np.int64); lut[l[src]]=np.flatnonzero(src); near=lut[l]; keep=A&(d>3)   # thin islands lost by the erosion keep their own texels
    near=np.where(src|keep,np.arange(n*n).reshape(n,n),near); out=[]
    for m in maps: out.append(None if m is None else fit(m,n).reshape(n*n,-1)[near])
    return out
def job_hash(j):
    s='4'+json.dumps(j,sort_keys=True); 
    for k in('albedo','normal','arm','occ','opacity'):
        v=j.get(k)
        if v and os.path.exists(v): s+=f'{os.path.getsize(v)}'+(str(os.path.getmtime(v)) if '/_art/' in v else '')
    import labels; f=labels.FIX.get(j.get('key') or ''); s+=labels.version(j.get('key')) if f else ''; return hashlib.md5(s.encode()).hexdigest()[:12]
def run(j):
    import gtex, labels, bc5; out=K.ROOT+'/public/'+j['out']; n=max(int(j.get('size') or 512),512)
    if not hasattr(gtex,'enc8'): gtex.enc8=gtex.encode; gtex.encode=lambda a,kind,cut=None: bc5.encode(a) if kind=='normal' else gtex.enc8(a,kind,cut)
    try:
        src=max(n,2048 if j.get('key') in labels.FIX else n); al=rd(j['albedo'],4 if j.get('opacity')=='albedo' else 3) if j.get('albedo') else np.full((4,4,3),200,np.uint8); op=None
        if j.get('opacity')=='albedo': op=al[...,3:4] if al.shape[2]>3 else None; al=al[...,:3]
        elif j.get('opacity')=='lum': g=al.astype(np.float32).max(2); op=np.clip(g*1.15-6,0,255).astype(np.uint8)[...,None]
        elif j.get('opacity'): op=rd(j['opacity'],1)
        nr=rd(j['normal']) if j.get('normal') else None
        if j.get('arm'): orm=rd(j['arm'])
        else: orm=np.zeros((8,8,3),np.uint8); orm[...,0]=255; orm[...,1]=int(round((j.get('rough') if j.get('rough') is not None else 1.)*255)); orm[...,2]=int(round((j.get('metal') or 0.)*255))
        if j.get('arm'):
            orm=orm.copy(); g=orm.reshape(-1,3).astype(np.float32); mean=g[::97].mean(0); gray=np.abs(g[::97,0]-g[::97,1]).mean()<1.5 and np.abs(g[::97,1]-g[::97,2]).mean()<1.5
            if gray or mean[0]<8: orm[...,0]=255                 # roughness-only source or missing AO
            if mean[1]<2 and mean[2]<128: orm[...,1]=int(255*j.get('fixrough',.42))   # broken (zero) roughness channel
            if (j.get('metal') if j.get('metal') is not None else 1)<1: orm[...,2]=np.clip(orm[...,2]*float(j['metal']),0,255)
            if (j.get('rough') if j.get('rough') is not None else 1)<1: orm[...,1]=np.clip(orm[...,1]*float(j['rough']),0,255)
        if j.get('arm') and j.get('occ') and j['occ']!=j['arm']: orm=np.ascontiguousarray(orm.copy()); orm[...,0]=fit(rd(j['occ'],1),orm.shape[0])[...,0]
        if j.get('key') in labels.FIX: d=dict(albedo=fit(al,2048).copy(),normal=None if nr is None else fit(nr,2048).copy(),orm=fit(orm,2048).copy(),op=op); labels.FIX[j['key']](d); al,nr,orm,op=d['albedo'],d['normal'],d['orm'],d['op']
        if j.get('key') and j.get('opacity')!='lum':
            M=coverage(j['key'],2048)
            if M is not None:
                al,nr,o2=dilate([al,nr,orm if j.get('arm') else None],M,op); orm=orm if o2 is None else o2
        gtex.make_set(out,albedo=fit(al,n),normal=None if nr is None else fitn(polished(nr,orm),n),orm=fit(orm,n//2),opacity=None if op is None else fit(op,n),size=n,orm_size=n//2,cut=j.get('cut',.5)); return j['out'],None
    except Exception: return j['out'],traceback.format_exc()[-900:]
def main(jobs,n=6,force=False,only=None):
    st=json.load(open(STATE)) if os.path.exists(STATE) else {}; todo=[]; h={}
    for j in jobs:
        if only and not any(re.search(x,j['out']) for x in only): continue
        h[j['out']]=job_hash(j)
        if force or st.get(j['out'])!=h[j['out']] or not os.path.exists(K.ROOT+'/public/'+j['out']): todo.append(j)
    print(f'{len(jobs)} textures, {len(todo)} to do',flush=True); os.makedirs(K.ROOT+'/public/tex/props_ph',exist_ok=True); bad=0; t=time.time()
    if todo:
        import multiprocessing as mp; todo.sort(key=lambda j:-(j.get('size') or 512))
        with mp.get_context('spawn').Pool(min(n,len(todo))) as P:
            for i,(o,e) in enumerate(P.imap_unordered(run,todo)):
                if e: bad+=1; print('FAIL',o,e,flush=True)
                else: st[o]=h[o]
                if i%40==39: json.dump(st,open(STATE,'w')); print(i+1,f'{time.time()-t:.0f}s',flush=True)
        json.dump(st,open(STATE,'w'))
    print(f'textures done, {bad} failed, {time.time()-t:.0f}s'); return bad
if __name__=='__main__':
    ap=argparse.ArgumentParser(); ap.add_argument('only',nargs='*'); ap.add_argument('--jobs',type=int,default=6); ap.add_argument('--force',action='store_true'); a=ap.parse_args(); main(json.load(open(K.WORK+'/tex_jobs.json')),a.jobs,a.force,a.only)
