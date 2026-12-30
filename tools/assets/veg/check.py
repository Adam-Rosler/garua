"""Validation of everything shipped: structure, NaN, bounds, indices, colours, textures decoded with an independent decoder, alpha coverage per mip, size limits, manifest <-> files.
python check.py [--quick]   exit code 1 on failure"""
import os, sys, json, glob, numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..','..')); sys.path[:0]=[HERE,os.path.join(ROOT,'tools/common')]
from gbin import read_gbin; from texview import decode; import facts
E=[]; W=[]; S={}
def err(*a): E.append(' '.join(map(str,a)))
def warn(*a): W.append(' '.join(map(str,a)))
def main():
    quick='--quick' in sys.argv; sets=set(); T=0
    for f in sorted(glob.glob(ROOT+'/public/models/veg/*.gmdl')):
        id=os.path.basename(f)[:-5]; m,a=read_gbin(f); wd={}; pos=a['pos'].reshape(-1,3); nrm=a['nrm'].reshape(-1,4)[:,:3]/127.; uv=a['uv'].reshape(-1,2); col=a['col'].reshape(-1,4); idx=a['idx']; n=len(pos)
        for k,x in(('pos',pos),('uv',uv)):
            if not np.isfinite(x).all(): err(id,k,'not finite')
        if not(len(nrm)==len(uv)==len(col)==n): err(id,'array lengths differ')
        l=np.linalg.norm(nrm,axis=1); bad=(np.abs(l-1)>.03).mean(); 
        if bad>1e-3: err(id,'normals not unit',bad)
        for q in m['materials']:
            if q.get('set'):
                sets.add(q['set'])
                if not os.path.exists(f"{ROOT}/public/{q['set']}"): err(id,'texture missing',q['set'])
            if q.get('veg') not in('leaf','bark','impostor'): err(id,'material without veg key',q['name'])
        for md in m['models']:
            mn,mx=np.array(md['bounds']['min']),np.array(md['bounds']['max']); pr=[]; 
            for li,L in enumerate(md['lods']):
                t=0
                for p in L['prims']:
                    i=idx[p['firstIndex']:p['firstIndex']+p['indexCount']]
                    if len(i)!=p['indexCount'] or i.max()>=p['vertexCount'] or p['baseVertex']+p['vertexCount']>n: err(md['name'],li,'index range')
                    v=pos[p['baseVertex']:p['baseVertex']+p['vertexCount']]; t+=len(i)//3; tr=v[i.reshape(-1,3)]; ar=np.linalg.norm(np.cross(tr[:,1]-tr[:,0],tr[:,2]-tr[:,0]),axis=1); dg=(ar<1e-10).mean()
                    if dg>.02: warn(md['name'],'lod',li,m['materials'][p['mat']]['name'],f'{dg:.1%} degenerate triangles')
                    vn=nrm[p['baseVertex']:p['baseVertex']+p['vertexCount']][i.reshape(-1,3)].mean(1); gn=np.cross(tr[:,1]-tr[:,0],tr[:,2]-tr[:,0]); inw=float((ar*((gn*vn).sum(1)<0)).sum()/max(ar.sum(),1e-12)); wd.setdefault((li,m['materials'][p['mat']]['veg']),[]).append((inw,float(ar.sum())))
                    if li==0 and ((v<mn-2e-3).any() or (v>mx+2e-3).any()): err(md['name'],'bounds')
                    if li>0 and ((v<mn-.35*(mx-mn)-.05).any() or (v>mx+.35*(mx-mn)+.05).any()): warn(md['name'],'lod',li,'far outside bounds',(mn-v.min(0)).round(2),(v.max(0)-mx).round(2))
                    if m['materials'][p['mat']].get('alphaMode')=='mask' and ((uv[p['baseVertex']:p['baseVertex']+p['vertexCount']]<-1e-4).any() or (uv[p['baseVertex']:p['baseVertex']+p['vertexCount']]>1+1e-4).any()): err(md['name'],'atlas uv outside 0..1')
                if t!=L['tris']: err(md['name'],li,'tris field')
                if 'maxDist' not in L: err(md['name'],li,'no maxDist')
                pr.append(t)
            T+=pr[0]
            if any(pr[k+1]>pr[k]*.75 for k in range(len(pr)-1)): warn(md['name'],'weak LOD step',pr)
        for (li,k),q in sorted(wd.items()):       # front faces must look the way the shading normals point
            q=np.array(q); x=float((q[:,0]*q[:,1]).sum()/max(q[:,1].sum(),1e-12))
            if x>(.03 if k=='bark' else .10): (err if x>.3 else warn)(id,'lod',li,k,f'{x:.0%} of the area is wound against its normals')
        S[id]=(len(m['models']),[l['tris'] for l in m['models'][0]['lods']],os.path.getsize(f)/1e6)
    man=json.load(open(ROOT+'/public/models/veg/manifest.json')); ids={e['id'] for e in man}
    for i in facts.FACTS:
        if i not in ids: err('manifest lacks',i)
    for e in man:
        if e.get('impostor'): sets.add(e['impostor']['set'])
        for f in e['files']:
            if not os.path.exists(ROOT+'/public/'+f): err(e['id'],'manifest file missing',f)
        if not(e['height']>0 and e['crownRadius']>=0 and len(e['variants'])>=2): err(e['id'],'manifest values')
    tot=0
    for f in sorted(glob.glob(ROOT+'/public/tex/veg/*.gtex')):
        nm=os.path.basename(f)[:-5]; m,a=read_gbin(f); tot+=os.path.getsize(f); al=m['maps'].get('albedo'); rel='tex/veg/'+nm+'.gtex'
        if rel not in sets: warn('unused texture',nm)
        if not al or 'normal' not in m['maps'] or 'orm' not in m['maps']: err(nm,'maps',list(m['maps'])); continue
        if al['width'] not in(512,1024) or al['width']!=al['height']: err(nm,'size',al)
        for k,q in m['maps'].items():
            for i in range(q['mips']):
                w,h=max(4,q['width']>>i),max(4,q['height']>>i)
                if a[f'{k}.{i}'].size!=(w//4)*(h//4)*16: err(nm,k,i,'mip size')
        if quick: continue
        if 'bark' in nm or 'pot_' in nm:
            d=decode(f,'albedo',2)
            if d[...,3].min()<250: err(nm,'bark alpha not opaque')
            continue
        far=nm.endswith('_imp') or nm.endswith('_far'); n=al['mips']; cut=.42 if nm.endswith('_imp') else .5; cov=[float((decode(f,'albedo',i)[...,3]>cut*255).mean()) for i in range(n)]; S[nm+'.gtex']=[round(c,3) for c in cov]
        if far:                                   # dithered: the opacity itself is measured by match.py, here only that no mip runs empty or full
            if min(cov[:6])<.35*cov[0] or max(cov[:6])>2.2*cov[0]: err(nm,'cover per mip',[round(c,3) for c in cov])
        else:
            if m.get('mipOpacity')!='calibrated': err(nm,'mips are not calibrated, run leafmips.py')
            if 'dust' not in m: err(nm,'not graded, run grade.py')
            if m.get('roughMips')!='normal spread': err(nm,'roughness mips lack the normal spread, run leafmips.py')
            if min(cov[:n-2])<.5*cov[0]: warn(nm,'thin mips',[round(c,3) for c in cov])
        x=decode(f,'normal',1)[...,:3]/127.5-1; l=np.linalg.norm(x,axis=-1)
        if not nm.endswith('_imp') and x[...,2].mean()<.4: err(nm,'normal map z',x[...,2].mean())      # pictures hold camera space normals of a round crown: any direction is fine
        if not np.isfinite(x).all() or l.mean()<.8: err(nm,'normal map length',l.mean())
    print(len(S),'files; LOD0 triangles total',T,'textures',round(tot/1e6,1),'MB'); json.dump(S,open(os.path.join(ROOT,'assets_src/veg/build/check.json'),'w'),indent=0,default=str)
    for w in W: print('WARN',w)
    for e in E: print('ERROR',e)
    print('OK' if not E else f'{len(E)} ERRORS'); return 1 if E else 0
if __name__=='__main__': sys.exit(main())
