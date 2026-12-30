"""Checks everything that is SHIPPED (reads only public/ and the spec).  usage: validate.py [--tex]    exit code 1 when an error is found.
errors = would break the runtime;  warnings = budget / size deviations worth a look."""
import os, sys, re, json, glob, numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[HERE+'/../../common']
from gbin import read_gbin
ROOT=os.path.abspath(HERE+'/../../..'); PUB=ROOT+'/public'; MD=PUB+'/models/props_custom'; E=[];W=[]
def err(*a): E.append(' '.join(map(str,a)))
def warn(*a): W.append(' '.join(map(str,a)))
def spec_ids():
    """ids of docs/specs/PROPS.md with their nominal text"""
    t=open(ROOT+'/docs/specs/PROPS.md').read(); out=set()
    for sec in re.split(r'^## ',t,flags=re.M)[1:]:
        body=sec.split('\n',1)[1]; body=re.sub(r'\([^)]*\)',' ',body)
        for it in re.split(r'[·\n]',body):
            it=it.strip(); 
            if not it: continue
            m=re.match(r'([a-z][a-z0-9_]*)((?:/[a-z0-9]+)*)(\.\.[a-f])?',it)
            if not m: continue
            b=m.group(1); 
            if m.group(3): out|={b[:-1]+c for c in 'abcdef'[:'abcdef'.index(m.group(3)[-1])+1]}; continue
            out.add(b); alt=[x for x in (m.group(2) or '').split('/') if x]; out|={re.sub(r'[^_]+$',a,b) for a in alt}
    return out
def main():
    M=json.load(open(MD+'/manifest.json')); ids=[m['id'] for m in M]; S={m['id']:m for m in M}
    if len(set(ids))!=len(ids): err('duplicate ids',[i for i in ids if ids.count(i)>1])
    ph=set(); p=PUB+'/models/props_ph/manifest.json'
    if os.path.exists(p): ph={m['id'] for m in json.load(open(p))}
    want=spec_ids(); miss=want-set(ids)-ph; print(f'spec ids {len(want)}: here {len(want&set(ids))}, only in props_ph {len(want&ph-set(ids))}, in neither: {sorted(miss)}')
    if miss: err('spec ids missing in both packs:',sorted(miss))
    sets=set(); tot=dict(tri0=0,tri=0,vert=0,bytes=0); packs={}
    for m in M: packs.setdefault(m['pack'],[]).append(m)
    disk={'models/props_custom/'+os.path.basename(f) for f in glob.glob(MD+'/*.gmdl')}
    if disk!=set(packs): err('packs on disk != packs in manifest',disk^set(packs))
    for pk,ms in packs.items():
        J,A=read_gbin(f'{PUB}/{pk}'); tot['bytes']+=os.path.getsize(f'{PUB}/{pk}'); mats=J['materials']; mod={x['name']:x for x in J['models']}; P,N,U,I,C=(A[k] for k in('pos','nrm','uv','idx','col')); P=np.asarray(P).reshape(-1,3);N=np.asarray(N).reshape(-1,4)[:,:3]/127.;U=np.asarray(U).reshape(-1,2);I=np.asarray(I).ravel()
        if not(np.isfinite(P).all() and np.isfinite(U).all()): err(pk,'NaN/inf in arrays')
        for x in mats:
            if x['set']:
                sets.add(x['set'])
                if not os.path.exists(f"{PUB}/{x['set']}"): err(pk,x['name'],'texture set missing',x['set'])
            if x['name'].startswith('em_')!=(x['shading']=='emissive'): err(pk,x['name'],'em_ prefix / shading mismatch')
        if set(mod)!={m['model'] for m in ms}: err(pk,'models differ from manifest',set(mod)^{m['model'] for m in ms})
        for m in ms:
            i=m['id']; g=mod[m['model']]; L=g['lods']; nn=[n['name'] for n in g['nodes']]; ab=[np.zeros(3) for _ in nn]
            for k,n in enumerate(g['nodes']): ab[k]=np.array(n['t'])+(ab[n['parent']] if n['parent']>=0 else 0)
            t=[l['tris'] for l in L]; tot['tri0']+=t[0]; tot['tri']+=sum(t)
            if t[0]>500 and len(L)<3: err(i,'needs >=3 LODs',t)
            if any(b>a for a,b in zip(t,t[1:])): err(i,'LOD triangles not decreasing',t)
            if any(l['maxDist']>=n['maxDist'] for l,n in zip(L,L[1:])): err(i,'LOD distances not increasing')
            for li,l in enumerate(L):
                lo=np.full(3,1e9);hi=-lo; bad=deg=nt=0; ln=0
                for pr in l['prims']:
                    a,b=pr['firstIndex'],pr['indexCount']; bv,vc=pr['baseVertex'],pr['vertexCount']; f=I[a:a+b].reshape(-1,3).astype(np.int64)
                    if b%3 or f.max()>=vc or pr['mat']>=len(mats) or pr['node']>=len(nn): err(i,'bad prim',li,pr); continue
                    v=P[bv:bv+vc].astype(float); n=N[bv:bv+vc]; w=v+ab[pr['node']]; lo=np.minimum(lo,w.min(0));hi=np.maximum(hi,w.max(0)); c=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]); ar=np.linalg.norm(c,axis=1); ok=ar>1e-13; deg+=int((~ok).sum()); nt+=len(f); s=(c*n[f].sum(1)).sum(1); bad+=int(((s<-1e-3*ar*3)&ok).sum()); q=np.linalg.norm(n,axis=1); 
                    if (q<.9).any(): ln+=int((q<.9).sum())
                    if li==0: tot['vert']+=vc
                if nt!=l['tris']: err(i,'tris field',l['tris'],'!=',nt)
                if bad>max(4,.01*nt): (warn if bad<.04*nt else err)(i,f'LOD{li}: {bad}/{nt} triangles wound against their normals')
                if deg>max(6,.02*nt): warn(i,f'LOD{li}: {deg}/{nt} zero-area triangles')
                if ln: err(i,f'LOD{li}: {ln} short normals')
                d=np.maximum(np.abs(lo-np.array(m['min'])),np.abs(hi-np.array(m['max']))).max()
                if li==0:
                    if d>.002: err(i,'manifest bounds off by',round(float(d),4))
                    if not np.allclose(g['bounds']['min'],m['min']) or not np.allclose(g['bounds']['max'],m['max']): err(i,'gmdl bounds != manifest')
                elif d>max(.03,.12*np.linalg.norm(m['size'])): warn(i,f'LOD{li} silhouette differs by {d:.2f} m')
            mt=m['mount']; lo,hi=m['min'],m['max']; tol=.012+.01*max(m['size'])
            if mt in('floor','table','handheld') and abs(lo[1])>tol and not m.get('sunk') and not m.get('overhead'): err(i,mt,'lowest point is not y=0:',lo[1])
            if mt=='ceiling' and abs(hi[1])>tol: err(i,'ceiling item: highest point is not y=0:',hi[1])
            if mt=='wall' and (lo[2]<-.02 or 'hang' not in m) and not m.get('sunk'): err(i,'wall item: back z',lo[2],'hang',m.get('hang'))
            for k in('category','rooms','size','mass','material','collider','lods','breakable'):
                if k not in m: err(i,'manifest field missing',k)
            for n in m.get('nodes',[]):
                if n['name'] not in nn: err(i,'node not in gmdl',n['name'])
                elif np.abs(ab[nn.index(n['name'])]-np.array(n['pivot'])).max()>2e-3: err(i,'pivot mismatch',n['name'])
            used={mats[pr['mat']]['name'] for pr in L[0]['prims']}
            for l in m.get('lights',[]):
                if l.get('mat') and l['mat'] not in used: err(i,'light refers to unused material',l['mat'])
                if l.get('node') and l['node'] not in nn: err(i,'light refers to unknown node',l['node'])
            c=m['collider']; cs=c.get('parts',[c]); ca=np.full(3,1e9);cb=-ca
            for q in cs:
                if q['type']=='box': h=np.array(q['h']); r=abs(np.sin(2*q.get('yaw',0)))*.42; h=h*[1+r,1,1+r]; a,b=np.array(q['c'])-h,np.array(q['c'])+h
                elif q['type']=='cyl': h=np.full(3,q['r']); h['xyz'.index(q['axis'])]=q['hh']; a,b=np.array(q['c'])-h,np.array(q['c'])+h
                elif q['type']=='hull': a,b=np.min(q['pts'],0),np.max(q['pts'],0)
                else: err(i,'collider type',q['type']); continue
                ca=np.minimum(ca,a);cb=np.maximum(cb,b)
            if (ca<np.array(lo)-.12-.05*np.array(m['size'])).any() or (cb>np.array(hi)+.12+.05*np.array(m['size'])).any(): warn(i,'collider sticks out',np.round(ca-lo,2),np.round(cb-hi,2))
            if t[0]>12500: warn(i,'LOD0 over hero budget',t)
    print(f"{len(M)} props, {len(packs)} packs, {tot['bytes']/1e6:.1f} MB; LOD0 total {tot['tri0']/1e6:.2f} M tris, all LODs {tot['tri']/1e6:.2f} M; median LOD0 {int(np.median([m['lods'][0]['tris'] for m in M]))}")
    T={'tex/props_custom/'+os.path.basename(f) for f in glob.glob(PUB+'/tex/props_custom/*.gtex')}; print(f'texture sets used {len(sets)}, on disk {len(T)} ({sum(os.path.getsize(PUB+"/"+t) for t in T)/1e6:.0f} MB), unused {sorted(T-sets)}')
    if len(T)>120: err('more than 120 texture sets',len(T))
    if '--tex' in sys.argv: tex(T)
    print(f'{len(W)} warnings'); [print('  w',x) for x in W]; print(f'{len(E)} errors'); [print('  E',x) for x in E]; return bool(E)
def tex(T):
    """decode every GTEX with an independent decoder"""
    import texture2ddecoder as td; n=0
    for t in sorted(T):
        J,A=read_gbin(f'{PUB}/{t}')
        if J.get('kind')!='gtex': err(t,'kind',J.get('kind')); continue
        for k,m in J['maps'].items():
            w,h=m['width'],m['height']; bc5='bc5' in m['format']
            if w!=h or w&(w-1) or w>2048: err(t,k,'size',w,h)
            for q in range(m['mips']):
                d=bytes(np.asarray(A[f'{k}.{q}']).tobytes()); a=max(4,w>>q)
                if len(d)!=a*a: err(t,k,'mip',q,'bytes',len(d),'expected',a*a)
                if q in(0,2): 
                    im=np.frombuffer((td.decode_bc5 if bc5 else td.decode_bc7)(d,a,a),np.uint8).reshape(a,a,4)[...,2::-1]; n+=1; mn=im.reshape(-1,3).mean(0)
                    if k=='normal' and np.abs(mn[:2]-127.5).max()>14: err(t,'normal map mean',mn)
                    if k=='albedo' and (im.std()<.3): warn(t,'flat albedo')
                    if k=='orm' and mn[1]<8: warn(t,'roughness mean',mn)
    print('decoded',n,'maps of',len(T),'sets')
if __name__=='__main__': sys.exit(main())
