#!/usr/bin/env python
"""Validates everything props_ph ships: manifest <-> packs <-> textures <-> credits, pivots, bounds, index ranges, LOD chains, movable nodes, colliders, real sizes; decodes every GTEX.
check.py [--notex] [--jobs 4]     exit code 1 when anything is wrong"""
import sys, os, re, json, glob, argparse, collections, numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import shipped as S
ERR=[]; WARN=[]; N=collections.Counter()
def bad(i,m): ERR.append(f'{i}: {m}')
def warn(i,m): WARN.append(f'{i}: {m}')
MAPS={'albedo':'bc7','normal':'bc5','orm':'bc7'}
# plausible sizes in metres (w,h,d; None = not checked) of things everybody knows the size of
KNOWN={r'dining_chair_.|chair_restaurant':((.38,.65),(.75,1.15),(.40,.70)),r'sofa_[abc]':((1.2,2.6),(.6,1.05),(.6,1.15)),r'armchair_.':((.55,1.1),(.65,1.15),(.6,1.15)),r'dining_table_.|table_restaurant_.':((.6,2.4),(.68,.82),None),
 r'bed_double':((1.35,2.0),(.6,1.6),(1.9,2.3)),r'bed_single':((.8,1.25),(.6,1.5),(1.85,2.3)),r'nightstand_.':((.35,.75),(.45,.80),None),r'coffee_table_.':(None,(.30,.55),None),r'tv_stand':((1.0,2.6),(.35,.75),None),r'bookshelf_.':((.6,1.5),(1.2,2.3),(.2,.65)),
 r'desk_.*':((.9,1.9),(.68,.82),None),r'office_chair':(None,(.8,1.35),None),r'microwave':((.4,.65),(.24,.45),None),r'kettle':(None,(.18,.32),None),r'bottle_[ab]|ph:bottle_[cd]|bottle_glass':((.06,.10),(.24,.36),None),r'fire_extinguisher':(None,(.4,.75),None),
 r'street_lamp_park':(None,(3.,5.),None),r'bench_.*':((1.1,2.2),(.4,1.0),None),r'hydrant':(None,(.5,1.1),None),r'gas_cylinder':(None,(.5,1.5),None),r'suitcase':((.35,.8),None,None),r'traffic_cone|cone_.*':(None,(.4,1.05),None),r'barber_chair':(None,(.9,1.5),None),
 r'cash_register':((.3,.6),(.25,.6),None),r'broom':(None,(1.0,1.6),None),r'ph:can_(tuna)':(None,(.03,.05),None),r'ph:can_(tomato|beans|milk)':((.06,.12),(.06,.16),None),r'ph:milk_carton':((.05,.11),(.18,.28),None),r'chainsaw|ph:drill':((.05,1.),None,None),r'ladder.*':(None,(1.2,4.5),None),
 r'ph:crate_(apples|limes|lemons|onions|pears)':((.4,.65),(.22,.36),(.3,.45)),r'ph:door.*':((.6,2.2),(1.9,2.6),None),r'crowbar':(None,None,None),r'pot|pan':(None,(.03,.30),None),r'ph:jerrycan_.*':((.1,.45),(.25,.55),None),r'ph:drum_[abc]':((.45,.7),(.8,1.0),(.45,.7)),r'pistol':((.02,.3),(.08,.2),None)}
def geometry(M):
    packs=collections.defaultdict(list); [packs[e['pack']].append(e) for e in M]; have={os.path.relpath(f,S.PUB) for f in glob.glob(S.PUB+'/models/props_ph/*.gmdl')}
    for f in have-set(packs): bad(f,'pack without manifest records')
    for pk,L in packs.items():
        if pk not in have: bad(pk,'missing file'); continue
        m,a=S.gmdl(pk); names=[x['name'] for x in m['models']]; N['packs']+=1
        if sorted(names)!=sorted(e['model'] for e in L): bad(pk,'model names differ from the manifest')
        nv,ni=len(a['pos']),len(a['idx']); N['verts']+=nv; N['tris']+=ni//3
        for k in('pos','uv'):
            if not np.isfinite(a[k]).all(): bad(pk,f'non finite {k}')
        ln=np.linalg.norm(a['nrm'],axis=1); (np.abs(ln-1)>.06).mean()>.002 and bad(pk,f'{(np.abs(ln-1)>.06).mean():.3%} of the normals are not unit length')
        if a['col'] is not None and len(a['col'])!=nv: bad(pk,'col length')
        for mt in m['materials']:
            if mt.get('set') and not os.path.exists(S.PUB+'/'+mt['set']): bad(pk,f"{mt['asset']}/{mt['name']}: missing set {mt['set']}")
            if mt['alphaMode'] not in('opaque','mask','blend') or mt['shading'] not in('default','cloth','foliage','glass','emissive','water','skin'): bad(pk,f"material enum {mt['name']} {mt['alphaMode']} {mt['shading']}")
        X={x['name']:x for x in m['models']}
        for e in L:
            x=X.get(e['model']); i=e['id']; N['props']+=1
            if not x: continue
            for li,l in enumerate(x['lods']):
                t=0; rv=ar=0.
                for p in l['prims']:
                    q=a['idx'][p['firstIndex']:p['firstIndex']+p['indexCount']]; t+=len(q)//3; b=p['baseVertex']
                    if m['materials'][p['mat']]['shading']!='foliage':      # faces wound against their normals are culled or lit from the wrong side
                        w=q.reshape(-1,3).astype(np.int64)+b; c=a['pos'][w]; c=np.cross(c[:,1]-c[:,0],c[:,2]-c[:,0]); A=np.linalg.norm(c,axis=1); ar+=A.sum(); rv+=A[(np.einsum('tvk,tk->tv',a['nrm'][w][...,:3],c/np.maximum(A,1e-15)[:,None])<-.3).all(1)].sum()
                    if len(q)!=p['indexCount'] or p['indexCount']%3 or q.max()>=p['vertexCount'] or b+p['vertexCount']>nv or not 0<=p['mat']<len(m['materials']) or not 0<=p['node']<len(x['nodes']): bad(i,f'LOD{li}: broken prim {p}')
                if rv>.004*ar: bad(i,f'LOD{li}: {rv/ar:.1%} of the surface is wound against its normals')
                if t!=l['tris'] or l['tris']!=e['lods'][li]['tris'] or abs(l['maxDist']-e['lods'][li]['maxDist'])>.01: bad(i,f'LOD{li}: counts / distance differ from the manifest')
            T=[l['tris'] for l in x['lods']]; D=[l['maxDist'] for l in x['lods']]; N['lods']+=len(T)
            if any(b>=a_ for a_,b in zip(T,T[1:])) or any(b<=a_ for a_,b in zip(D,D[1:])): bad(i,f'LOD chain not monotonic {T} {D}')
            if T[0]>500 and len(T)<3: bad(i,f'only {len(T)} LODs for {T[0]} triangles')
            if T[0]>12600 and e['category'] not in('coast','rocks','rock'): warn(i,f'{T[0]} triangles in LOD0')
            v=S.level(pk,e['model'],0); P=np.concatenate([q[0][np.unique(q[3])] for q in v]); lo,hi=P.min(0),P.max(0); z=e['size']; tol=.004+.006*max(z)
            if np.abs(lo-e['min']).max()>tol or np.abs(hi-e['max']).max()>tol: bad(i,f'bounds {lo.round(3)} {hi.round(3)} vs {e["min"]} {e["max"]}')
            c=(lo+hi)/2; mt=e['mount']; plant=e['category'] in('plant','plants')
            if mt in('floor','table','handheld','wall') and abs(lo[1]+e.get('sunk',0))>tol and i not in('ph:buoy','ph:sea_marker'): bad(i,f'lowest point at {lo[1]:.4f}')
            if mt=='ceiling' and abs(hi[1])>tol: bad(i,f'ceiling item: top at {hi[1]:.4f}')
            if mt=='wall' and abs(lo[2])>tol: bad(i,f'wall item: back at {lo[2]:.4f}')
            if abs(c[0])>tol+.002 and not plant: warn(i,f'x centre {c[0]:.3f}')
            if mt!='wall' and abs(c[2])>tol+.002 and not plant: warn(i,f'z centre {c[2]:.3f}')
            for rx,(w,h,d) in KNOWN.items():
                if re.fullmatch(rx,i) or re.fullmatch(rx,e.get('variantOf') or '-'):
                    N['sizes']+=1
                    for q,r_,n in zip(z,(w,h,d),'whd'):
                        if r_ and not r_[0]<=q<=r_[1]: bad(i,f'implausible {n}={q} m, expected {r_}')
            for li in range(1,len(T)):
                q=np.concatenate([q[0][np.unique(q[3])] for q in S.level(pk,e['model'],li)]); l2,h2=q.min(0),q.max(0); gr=max((lo-l2).max(),(h2-hi).max()); sh=max((l2-lo).max(),(hi-h2).max()); diag=np.linalg.norm(hi-lo)
                if gr>.05*diag+.004: bad(i,f'LOD{li} sticks out {gr:.3f} m')
                if sh>.10*diag+.01: warn(i,f'LOD{li} is {sh:.3f} m smaller')
            nd={n['name'] for n in x['nodes'][1:]}
            if nd!={n['name'] for n in e.get('nodes',[])}: bad(i,'nodes differ')
            for n in e.get('nodes',[]):
                N['nodes']+=1
                if n['type'] not in('hinge','slide','spin') or n['axis'] not in 'xyz': bad(i,f'node {n}')
                if ((np.array(n['pivot'])<lo-.05-.1*diag_(z))|(np.array(n['pivot'])>hi+.05+.1*diag_(z))).any(): bad(i,f"pivot of {n['name']} outside")
            for q in parts(e['collider']):
                l2,h2=q
                if (l2<lo-.06-.04*diag_(z)).any() or (h2>hi+.06+.04*diag_(z)).any(): bad(i,f'collider sticks out {l2.round(3)} {h2.round(3)} of {lo.round(3)} {hi.round(3)}')
                if (h2-l2).min()<=0: bad(i,'empty collider part')
            for s in e.get('seats',[]):
                if not .2<s['pos'][1]<.95 or not (lo-.05<=s['pos']).all() or not (np.array(s['pos'])<=hi+.05).all(): bad(i,f'seat {s}')
            for l in ([e['light']] if e.get('light') else [])+e.get('lights',[]):
                N['lights']+=1
                if max(l['color'])>1.001 or l['lumens']<=0 or (np.array(l['pos'])<lo-.1).any() or (np.array(l['pos'])>hi+.1).any(): bad(i,f'light {l}')
            for k in e.get('supportsY',[]):
                if not lo[1]-.01<=k<=hi[1]+.01: bad(i,f'support at {k}')
            if not (e['mass']>0 and e['material'] in('wood','metal','glass','plastic','fabric','ceramic','stone','organic','paper','electronic')): bad(i,'mass / material')
def diag_(z): return float(np.linalg.norm(z))
def parts(c):
    if c['type']=='compound': return [q for p in c['parts'] for q in parts(p)]
    if c['type']=='box': return [(np.array(c['c'])-c['h'],np.array(c['c'])+c['h'])]
    if c['type']=='cyl': h=np.array([c['r']]*3,float); h[{'x':0,'y':1,'z':2}[c.get('axis','y')]]=c['hh']; return [(np.array(c['c'])-h,np.array(c['c'])+h)]
    if c['type']=='hull': p=np.array(c['pts']); return [(p.min(0),p.max(0))]
    return [(np.zeros(3),np.zeros(3))]
def onetex(f):
    """decode every map of a set and look for the usual accidents"""
    try:
        g=S.gtex(f,4096); m=g['meta']; e=[]; w=[]; k=set(m['maps'])
        if k!={'albedo','normal','orm'}: e.append(f'maps {k}')
        for n,s in m['maps'].items():
            if not s['format'].startswith(MAPS.get(n,'?')) or s['width']!=s['height'] or s['width'] not in(4,8,16,32,64,128,256,512,1024,2048) or s['mips']<int(np.log2(s['width']))-1: e.append(f"{n} {s['format']} {s['width']}x{s['height']} mips {s['mips']}")
            if g[n].shape[:2]!=(s['height'],s['width']): e.append('decode size')
        al=g['albedo'].astype(float); a=al[...,3]; rgb=al[...,:3][a>127] if (a>127).any() else al[...,:3].reshape(-1,3); mean=rgb.mean(0)
        if mean.max()<4: w.append(f'albedo almost black {mean.round(1)}')
        if mean.min()>250: w.append('albedo almost white')
        if mean[0]>200 and mean[2]>200 and mean[1]<60: e.append('magenta')
        n=g['normal'].astype(float); nm=n[...,:2].reshape(-1,2).mean(0)
        if np.abs(nm-127.5).max()>26: w.append(f'normal map is tilted {nm.round(0)}')
        return f,e,w,[m['maps']['albedo']['width'],os.path.getsize(S.PUB+'/'+f),float((a<128).mean())]
    except Exception as ex: return f,[f'decode failed: {ex!r}'],[],None
def textures(M,jobs):
    used=set()
    for pk in {e['pack'] for e in M}: used|={m['set'] for m in S.gmdl(pk)[0]['materials'] if m.get('set')}
    art=json.load(open(S.PUB+'/tex/props_ph/art/index.json')); used|={a['set'] for a in art}; have={os.path.relpath(f,S.PUB) for f in glob.glob(S.PUB+'/tex/props_ph/**/*.gtex',recursive=True)}
    for f in sorted(have-used): bad(f,'texture is not used by any material')
    import multiprocessing as mp
    with mp.get_context('spawn').Pool(jobs) as P: R=P.map(onetex,sorted(have&used),chunksize=4)
    sz=collections.Counter()
    for f,e,w,i in R:
        [bad(f,q) for q in e]; [warn(f,q) for q in w]; N['textures']+=1
        if i: sz[i[0]]+=1; N['tex MB']+=i[1]/1e6
    N['tex MB']=round(N['tex MB']); print('albedo sizes',dict(sorted(sz.items())))
def misc(M):
    X={e['id']:e for e in M}
    for e in M:
        t=X.get(e['aliasOf']) if e.get('aliasOf') else None
        if e.get('aliasOf'): N['aliases']+=1; (t is None or t.get('aliasOf') or any(t[k]!=e[k] for k in('pack','model','size','mount'))) and bad(e['id'],'alias of nothing')
    c=collections.Counter(e['id'] for e in M); [bad(i,'duplicate id') for i,n in c.items() if n>1]
    f=S.PUB+'/models/props_custom/manifest.json'
    if os.path.exists(f):
        for i in {e['id'] for e in json.load(open(f))}&set(c): bad(i,'id is also shipped by props_custom')
    cr=json.load(open(S.ROOT+'/docs/credits/props_ph.json')); N['credits']=len(cr); have={q['url'].rsplit('/',1)[-1] for q in cr}
    for e in M:
        for a in e.get('assets') or [e['asset']]:
            if a and a not in('original','custom') and a not in have: bad(e['id'],f'{a} has no credit')
    ok={'CC0-1.0','OFL-1.1','Apache-2.0','ODbL-1.0','MIT','CC-BY-4.0'}; [bad(q['name'],'licence '+q['license']) for q in cr if q['license'] not in ok or not all(q.get(k) for k in('name','author','url','use'))]
if __name__=='__main__':
    ap=argparse.ArgumentParser(); ap.add_argument('--notex',action='store_true'); ap.add_argument('--jobs',type=int,default=4); ap.add_argument('--warn',action='store_true'); a=ap.parse_args(); M=S.manifest(True); geometry([e for e in M if not e.get('aliasOf')]); misc(M)
    if not a.notex: textures(M,a.jobs)
    print(dict(N)); print(len(WARN),'warnings'); [print('  warn',w) for w in (WARN if a.warn else WARN[:12])]; print(len(ERR),'errors'); [print('  ERROR',e) for e in ERR[:80]]; sys.exit(bool(ERR))
