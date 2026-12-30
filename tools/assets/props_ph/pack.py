#!/usr/bin/env python
"""Pack stage: built props -> public/models/props_ph/<pack>.gmdl, manifest.json, docs/credits/props_ph.json and the list of texture jobs.   pack.py [--notex]"""
import sys, os, re, json, pickle, argparse, numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import core as K, mats as M
from catalog import CAT, IDS, PACKS
from build import mname, OUT as BUILT
from labels import FIX
sys.path.insert(0,K.ROOT+'/tools/common'); from gbin import write_gbin, read_gbin
# printed labels that are read from close by get 1024 px although the object is small
BIG={'long_life_food','russian_food_cans_01','postcard_set_01','bleach_bottle','all_purpose_cleaner','multi_cleaner_bottle','multi_cleaner_5_litre','lubricant_spray','spray_paint_bottles','leather_cleaner_can','cigarette_pack','wine_bottles_01','korean_fire_extinguisher_01','cassette_player','can_rusted','drain_cleaner','propane_torch_02','power_box_01','CashRegister_01','CoffeeCart_01','measuring_tape_01'}
def big(j): k=j.get('key') or ''; return k.split('/')[0] in BIG and k in FIX
PUB=K.ROOT+'/public'; MD=PUB+'/models/props_ph'; r4=lambda v:[round(float(x),4) for x in v]
def fitted(r,f):
    """replace the far levels by the chain chosen in lodfit.py (if it is up to date)"""
    f=f[:-4]+'.lod.pkl'
    if not os.path.exists(f): STALE.append(r['id']); return r
    q=pickle.load(open(f,'rb'))
    if not q['hash'].startswith(r['hash']) or not q['hash'].endswith('|'+str(len(r['gs'][0][3]))) or not K.samebox(r,q): STALE.append(r['id']); return r
    c={0:q['col0'],**{i+1:x for i,x in enumerate(q['cols'])}} if q['col0'] is not None else {}
    r.update(gs=[q['g0']]+q['gs'],cols=c,dist=q['dist'],ds=q['ds'],groups=q.get('groups') or r['groups']); return r
STALE=[]; NEED={}
def near(e):
    """closest distance (m) from which a prop is usually looked at"""
    z=max(e['size']); m=e['mount']; return 1.2 if m=='ceiling' else 1. if e['category'] in('rock','coast') else .35 if m=='handheld' or z<.35 else .5 if m=='table' or z<.7 else .8 if m=='wall' or z<1.6 else 1.2
def density(o,pos,uv,t,d):
    """texels a set needs for one texel per pixel at distance d (1440 px high image), from the median uv scale of the surface"""
    P,U=pos[t],uv[t]; A=np.linalg.norm(np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]),axis=1); a,b=U[:,1]-U[:,0],U[:,2]-U[:,0]; B=np.abs(a[:,0]*b[:,1]-a[:,1]*b[:,0]); k=(A>1e-10)&(B>1e-12)
    if not k.any(): return
    r=np.sqrt(B[k]/A[k]); q=np.argsort(r); c=np.cumsum(A[k][q]); NEED[o]=max(NEED.get(o,0),1247/d/float(r[q][np.searchsorted(c,c[-1]*.5)]))
def resize(jobs):
    """1024 px where 512 would be stretched more than 4x at that distance, 512 px where 1024 would never be seen"""
    up=dn=0
    for o,j in jobs.items():
        n=int(j.get('size') or 512); q=NEED.get(o)
        if q is None or n>1024 or '/art/' in o: continue
        if n==512 and q>2048: j['size']=1024; up+=1
        elif n==1024 and q<=768 and not big(j): j['size']=512; dn+=1
    print(f'texture sizes: {up} raised to 1024, {dn} lowered to 512;',{k:sum(1 for j in jobs.values() if int(j.get("size") or 512)==k) for k in(512,1024,2048)})
def ground(p,r):
    """decimation can eat the lowest ring of a pot or the back edge of a sign: put LOD0 exactly on the floor / wall again"""
    m=p.mount or 'floor'; q=r['gs'][0][0]
    for ax,on in((1,m in('floor','table','handheld') and not p.ground and p.keep!='y' and not p.shift),(2,m=='wall')):
        d=float(q[:,ax].min())
        if on and .0008<abs(d)<.04 and not r['nodes']:
            for g in r['gs']: g[0][:,ax]-=d
    lo,hi=q.min(0),q.max(0); e=.012*float(np.linalg.norm(hi-lo))      # area preserving far levels may poke out of the box of LOD0
    for g in r['gs'][1:]: np.clip(g[0],lo-e,hi+e,out=g[0])
def light_of(p,r):
    if not p.light: return None
    l=dict(p.light); pos=l.pop('pos',None); pos=r['light'] if pos in(None,'auto') else pos; d=dict(pos=r4(pos or [(a+b)/2 for a,b in zip(r['lo'],r['hi'])]),color=r4(l.pop('color')),lumens=l.pop('lumens')); q=l.pop('dir',None)
    if l.get('type'): d['type']=l.pop('type')
    if q=='auto': q=[0,-1,0]
    if q: q=np.array(q,float); d['dir']=r4(q/np.linalg.norm(q))
    d.update(l); return d
def lights_of(p,r,l):
    """lamps with 2..8 separate heads: one light per head, the lumens are shared"""
    from scipy.cluster.hierarchy import fcluster,linkage
    em=[i for i,(_,m) in enumerate(r['groups']) if M.rec(m)['shading']=='emissive']; pos,_,_,idx,grp=r['gs'][0]; t=idx[np.isin(grp[idx[:,0]],em)]
    if not l or len(t)<2: return None
    c=pos[t].astype(float); A=np.linalg.norm(np.cross(c[:,1]-c[:,0],c[:,2]-c[:,0]),axis=1); c=c.mean(1); u,inv=np.unique(np.round(c/.02).astype(int),axis=0,return_inverse=True); inv=inv.ravel()
    if len(u)<2: return None
    k=fcluster(linkage(u*.02,'single'),.07,'distance')[inv]; n=k.max()
    if not 2<=n<=8: return None
    q=np.array([[np.average(c[k==j,a],weights=A[k==j]+1e-12) for a in range(3)] for j in range(1,n+1)]); d=np.linalg.norm(q[:,None]-q[None],axis=2)+np.eye(n)*9
    if d.min()<.2: return None
    return [dict(l,pos=r4(x),lumens=int(round(l['lumens']/n))) for x in q]
def tint_albedo(p,r):
    """mean linear albedo of what the instance tint multiplies (area weighted): tint = wanted colour / tintAlbedo"""
    pos,_,_,idx,grp=r['gs'][0]; tm=grp[idx[:,0]]; s=np.zeros(3); w=0.
    for g,(_,m) in enumerate(r['groups']):
        q=M.rec(m); t=idx[tm==g]
        if not len(t) or not tintable(p,m,q): continue
        c=np.array(q['baseColor'][:3],float); f=PUB+'/'+q['set'] if q.get('set') else None
        if f:
            if not os.path.exists(f): return None
            c=c*np.array(read_gbin(f)[0]['avgAlbedo'])
        x=pos[t].astype(float); A=float(np.linalg.norm(np.cross(x[:,1]-x[:,0],x[:,2]-x[:,0]),axis=1).sum()); s+=c*A; w+=A
    return r4(s/w) if w else None
def tintable(p,mat,q): return bool(p.tint) and q['shading'] in('cloth','default') and bool(p.tint is True or re.search(str(p.tint),mat))
def entry(p,r,ntris):
    q=r['gs'][0][0].astype(float); lo,hi=q.min(0).tolist(),q.max(0).tolist(); e=dict(id=p.id,asset=str(p.asset or '').split('+')[0],pack=f'models/props_ph/{p.pack}.gmdl',model=mname(p.id),category=p.cat,rooms=p.rooms,size=[round(b-a,3) for a,b in zip(lo,hi)],min=r4(lo),max=r4(hi),mount=p.mount or 'floor',mass=p.mass,material=p.mat,breakable=bool(p.brk) or p.mat in('glass','ceramic') and not p.anchored,collider=r['collider'],lods=[dict(tris=t,maxDist=d) for t,d in zip(ntris,r['dist'])])
    a=str(p.asset or '').split('+')
    if len(a)>1: e['assets']=a
    l=light_of(p,r)
    if l:
        e['light']=l; q=lights_of(p,r,l)
        if q: e['lights']=q
    s=r['sup']
    if s and p.mount not in('ceiling','handheld') and not (p.mat=='fabric' and not p.seats): e['supportsY']=[round(x['y'],3) for x in s]; e['supports']=[dict(y=round(x['y'],3),x0=round(x['x0'],3),x1=round(x['x1'],3),z0=round(x['z0'],3),z1=round(x['z1'],3),clear=round(min(x['clear'],9),2)) for x in s]
    if r['seats']: e['seats']=[dict(pos=[round(q['x'],3),round(q['y'],3),round(q['z'],3)],yaw=round(np.radians(q.get('yaw',0)),4)) for q in r['seats']]
    if r['nodes']: e['nodes']=r['nodes']
    if p.hang is not None: e['hang']=p.hang
    if e['breakable']: v=float(np.prod(e['size'])); e['breaks']=dict(pieces=int(np.clip(round((14 if p.mat in('glass','ceramic') else 7)*(v**.2)*1.6),3,14)),material=p.mat)
    if p.knock: e['knockImpulse']=int(round(p.mass*2.5))
    for k,n in(('tint','tint'),('anchored','anchored'),('knock','knockable'),('wind','wind'),('grip','grip'),('ground','sunk'),('notes','notes'),('variantOf','variantOf')):
        if p.get(k): e[n]=p[k]
    if p.tint:
        e['tint']=True; q=tint_albedo(p,r)
        if q: e['tintAlbedo']=q
    return e
# second names under which other parts of the game ask for some props: extra records with aliasOf, same model
ALIAS={'coffee_cup':'ph:coffee_cup','cardboard_box':'ph:cardboard_box','sculpture_plinth':'ph:sculpture_plinth','candle_stand':'ph:candle_stand','table_lamp':'ph:table_lamp','ph:jerrycan_metal':'ph:jerrycan_a','ph:pot_clay':'ph:planter_pot_clay'}
def taken():
    """PROPS.md ids that props_custom ships as well: loaders that merge both manifests let theirs win, so ours are published as ph:<id> with variantOf:<id>"""
    f=PUB+'/models/props_custom/manifest.json'
    try: m=json.load(open(f)); return {e['id'] for e in (m if isinstance(m,list) else m.get('props',[]))}
    except (OSError,ValueError): return set()
def pack(name,props,jobs):
    mats=[]; mi={}; P,N,U,I,C=[],[],[],[],[]; nv=ni=0; models=[]; anycol=any(r['cols'] for _,r in props); ents=[]
    for p,r in props:
        ground(p,r)
        nodes=[dict(name='root',parent=-1,t=[0,0,0],r=[0,0,0,1],s=[1,1,1])]+[dict(name=n['name'],parent=0,t=n['pivot'],r=[0,0,0,1],s=[1,1,1],extras={k:v for k,v in n.items() if k not in('name','pivot')}) for n in r['nodes']]; nid={n['name']:i for i,n in enumerate(nodes)}; lods=[]; tr=[]
        for li,(pos,nrm,uv,idx,grp) in enumerate(r['gs']):
            prims=[]; tm=grp[idx[:,0]]; col=r['cols'].get(li)
            for g,(node,mat) in enumerate(r['groups']):
                t=idx[tm==g]
                if not len(t): continue
                ds=bool(r['ds'].get((node,mat))); tint=tintable(p,mat,M.rec(mat)); k=(mat.split('#')[0],ds,tint)
                if k not in mi:
                    m=M.rec(mat); j=m.pop('_job'); m['doubleSided']=bool(m['doubleSided'] or ds)
                    if tint: m['tintable']=True
                    if m['shading'] in('default','cloth') and p.mat in('fabric','paper','stone') : m['porosity']=.6
                    mi[k]=len(mats); mats.append(m)
                j=M.rec(mat)['_job']
                if j and li==0: density(j['out'],pos,uv,t,near(dict(size=[y-x for x,y in zip(r['lo'],r['hi'])],mount=p.mount or 'floor',category=p.cat)))
                if j: o=jobs.setdefault(j['out'],j); o['size']=max(int(o.get('size') or 512),int(p.tex or 512),1024 if big(j) else 512)
                a,b=int(t.min()),int(t.max())+1; ni0=nodes[nid.get(node,0)]; q=pos[a:b].astype(np.float64)-(np.array(ni0['t']) if nid.get(node,0) else 0); u=uv[a:b]; u=u-np.floor(u.min(0)) if np.abs(u).max()>4 else u; s=2.**(17 if np.ptp(pos,axis=0).max()<3 else 14); P.append((np.round(q*s)/s).astype(np.float32)); N.append(np.c_[np.clip(np.round(nrm[a:b]*127),-127,127),np.zeros(b-a)].astype(np.int8)); U.append((np.round(u*16384)/16384).astype(np.float32)); I.append((t-a).astype(np.uint32).ravel())
                if anycol: C.append(col[a:b] if col is not None else np.full((b-a,4),255,np.uint8))
                prims.append(dict(node=nid.get(node,0),mat=mi[k],firstIndex=ni,indexCount=int(t.size),baseVertex=nv,vertexCount=b-a)); nv+=b-a; ni+=t.size
            lods.append(dict(prims=prims,tris=int(len(idx)),maxDist=r['dist'][li])); tr.append(int(len(idx)))
        e=entry(p,r,tr); ents.append(e); models.append(dict(name=mname(p.id),bounds=dict(min=e['min'],max=e['max']),nodes=nodes,lods=lods,meta=dict(id=p.id,mount=e['mount'])))
    arr=dict(pos=np.concatenate(P).ravel(),nrm=np.concatenate(N).ravel(),uv=np.concatenate(U).ravel(),idx=np.concatenate(I))
    if anycol: arr['col']=np.concatenate(C).ravel()
    f=f'{MD}/{name}.gmdl'; b=write_gbin(f+'.tmp',dict(kind='gmdl',models=models,materials=mats),arr,True); os.replace(f+'.tmp',f); print(f'{name:12s} {len(models):3d} models {len(mats):3d} mats {nv/1e3:7.0f}k verts {ni/3e3:7.0f}k tris {os.path.getsize(f)/1e6:6.1f} MB',flush=True); return ents
def credits(used):
    ph=json.load(open(K.ROOT+'/geo/raw/ph_models.json')); out=[]
    for a in sorted(used): m=ph.get(a) or {}; au=m.get('authors') or {}; out.append(dict(name=m.get('name') or a,author=', '.join(au) if isinstance(au,dict) else str(au) or 'Poly Haven',license='CC0-1.0',url=f'https://polyhaven.com/a/{a}',use=f'props_ph: {", ".join(sorted(i for i in used[a]))}'[:300]))
    return out
def main(only=None):
    os.makedirs(MD,exist_ok=True); jobs={}; man=[]; used={}; miss=[]
    for k in PACKS:
        L=[]
        for p in CAT:
            if p.pack!=k: continue
            f=f'{BUILT}/{mname(p.id)}.pkl'
            if not os.path.exists(f): miss.append(p.id); continue
            r=fitted(pickle.load(open(f,'rb')),f); L.append((p,r))
            for _,m in r['groups']:
                a=m.split('/')[0]
                if a!='x': used.setdefault(a,set()).add(p.id)
        if L: man+=pack(k,L,jobs)
    import pictures
    for j in pictures.jobs(): jobs.setdefault(j['out'],j)
    if any(p.far for p in CAT): j=M.rec('x/shells')['_job']; jobs.setdefault(j['out'],j)      # needed by lodfit.py before the first fitted level exists
    resize(jobs)
    os.makedirs(PUB+'/tex/props_ph/art',exist_ok=True); json.dump(pictures.index(),open(PUB+'/tex/props_ph/art/index.json','w'),indent=1,ensure_ascii=False)
    tk=taken(); ids={e['id'] for e in man}; ren=[]
    for e in man:
        if e['id'] in tk:
            assert 'ph:'+e['id'] not in ids,e['id']; e['variantOf']=e['id']; e['id']='ph:'+e['id']; ren.append(e['id'])
    ren and print(len(ren),'ids are shipped by props_custom too, ours are:',' '.join(sorted(ren)))
    n=len(man); ids={e['id'] for e in man}; man+=[dict(e,id=ALIAS[e['id']],aliasOf=e['id']) for e in man if ALIAS.get(e['id'],e['id']) not in ids]
    json.dump(man,open(MD+'/manifest.json.tmp','w'),separators=(',',':')); os.replace(MD+'/manifest.json.tmp',MD+'/manifest.json'); json.dump(list(jobs.values()),open(K.WORK+'/tex_jobs.json','w')); cr=credits(used); cr+=json.load(open(K.HERE+'/credits_extra.json')) if os.path.exists(K.HERE+'/credits_extra.json') else []; os.makedirs(K.ROOT+'/docs/credits',exist_ok=True); json.dump(cr,open(K.ROOT+'/docs/credits/props_ph.json','w'),indent=1,ensure_ascii=False)
    STALE and print('no fitted LODs for',len(STALE),STALE[:12]); print(n,'props and',len(man)-n,'aliases in manifest;',len(jobs),'textures;',len(cr),'credits; missing',miss); return jobs
if __name__=='__main__': main()
