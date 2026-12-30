"""Pack built props -> public/models/props_custom/<pack>.gmdl + manifest.json (see docs/formats/props_custom.md). usage: pack.py [packs...]"""
import os, sys, json, numpy as np, math
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[HERE,HERE+'/../../common']
import kit, mats, build; from gbin import write_gbin
OUT=kit.ROOT+'/public/models/props_custom'
HANG=dict(elevator_panel=1.25,elevator_call=1.10,mailbox_wall=1.35,fire_hose_cabinet=1.30,exit_sign=2.35,light_switch=1.15,socket=.35,intercom_panel=1.45,door_handle=1.02,curtain_rod=2.42,curtain_pair=2.42,blinds_module=2.20,range_hood=1.70,kitchen_wall_cabinet=1.80,intercom=1.45,meter_box=1.40) # wall items: height of the origin above the floor
ROOMS=dict(bath=['bathroom'],bath_public=['bathroom','public_wc'],kids=['kidsroom'],patio=['terrace'],minimarket=['supermarket','minimarket'],games=['arcade'],hospital=['clinic','hospital'],dentist=['clinic','dentist'],mall=['shop'],loading=['warehouse'],lobby=['reception','lobby'],classroom=['school'],waiting=['reception','waiting'],barber=['salon'],vet=['clinic','vet'],kitchen_pro=['kitchen_pro'],any=['any']) # same vocabulary as props_ph where a word exists there
def rooms(L): return list(dict.fromkeys(y for x in L for y in ROOMS.get(x,[x])))
def seat(s): y=float(s['yaw']); y=math.radians(y) if abs(y) in(90,180,270) else y; y=(y+math.pi)%(2*math.pi)-math.pi; return dict(pos=r3(s['pos']),yaw=round(math.pi if abs(y+math.pi)<1e-6 else y,4))
SUNK={'manhole_round','manhole_square','storm_drain','tree_grate'}   # frames that sit in the pavement
def cull(D): return round(min(2500,25+170*D))
def enc(c):
    """colour bytes as the renderer reads them (material.wgsl: albedo *= col.rgb * col.rgb, occlusion = col.a): square root of the linear factor"""
    return np.clip(np.round(np.c_[np.sqrt(np.clip(c[:,:3],0,1)),c[:,3:4]]*255),0,255).astype(np.uint8)
def r3(x): return [round(float(v),4) for v in x]
def lod_dist(D,n):
    d=[4+6*D,10+18*D,22+48*D] if n>3 else [4+6*D,12+20*D]; return [round(min(x,c),1) for x,c in zip(d,(60,150,320))]
def tones():
    p=build.OUT+'/tone.json'; return json.load(open(p)) if os.path.exists(p) else {}
TONE=tones(); STALE=[]
def pack(pk,ids):
    models=[];matn=[];P=[];N=[];U=[];C=[];I=[];nv=ni=0;ent=[]
    for pid in ids:
        tn=TONE.get(pid,{}); fr=abs(tn.get('mtime',0)-os.path.getmtime(f'{build.OUT}/{pid}.npz'))<1e-3; STALE.extend([] if fr else [pid]); z=np.load(f'{build.OUT}/{pid}.npz'); me=json.loads(str(z['meta'])); r=kit.REG[pid]; D=float(np.linalg.norm(np.array(me['hi'])-me['lo'])); nm=[n['name'] for n in me['nodes']]; nodes=[]
        for n in me['nodes']:
            pa=-1 if n['parent'] is None else nm.index(n['parent']); pv=np.array(n['pivot']); pp=np.array(me['nodes'][pa]['pivot']) if pa>=0 else np.zeros(3); nodes.append(dict(name=n['name'],parent=pa,t=r3(pv-pp),r=[0,0,0,1],s=[1,1,1]))
        md=dict(name=pid,bounds=dict(min=r3(me['lo']),max=r3(me['hi'])),nodes=nodes,lods=[]); ds=[round(x*r.get('ld',1),1) for x in lod_dist(D,len(me['lods']))]
        for li,l in enumerate(me['lods']):
            pr=[]
            for p in l['prims']:
                if p['mat'] not in matn: matn.append(p['mat'])
                a={x:z[f"{li}.{p['i']}.{x}"] for x in('pos','nrm','uv','col','idx')}; k=np.array(tn['f'][li].get(p['mat'],[1,1,1,1])) if fr and li else 1; P.append(a['pos']);N.append(np.clip(np.round(a['nrm']*127),-127,127).astype(np.int8));U.append(a['uv']);C.append(enc(a['col']*k));I.append(a['idx'].ravel().astype(np.uint32))
                pr.append(dict(node=nm.index(p['node']),mat=matn.index(p['mat']),firstIndex=ni,indexCount=int(a['idx'].size),baseVertex=nv,vertexCount=len(a['pos']))); ni+=a['idx'].size; nv+=len(a['pos'])
            md['lods'].append(dict(prims=pr,tris=l['tris'],maxDist=ds[li] if li<len(ds) else cull(D)))
        models.append(md); ent.append((pid,me,md))
    M=[]
    for n in matn: d=mats.get(n); M.append(dict(name=n,**{k:d[k] for k in('set','baseColor','roughness','metalness','normalScale','alphaMode','alphaCutoff','doubleSided','emissive','clearcoat','transmission','shading')}))
    n=np.concatenate(N); nb=write_gbin(f'{OUT}/{pk}.gmdl',dict(kind='gmdl',models=models,materials=M),dict(pos=np.concatenate(P).astype(np.float32),nrm=np.c_[n,np.zeros(len(n),np.int8)],uv=np.concatenate(U).astype(np.float32),idx=np.concatenate(I),col=np.concatenate(C)),gz=True)
    return nb,ent,matn
def autocol(r,me):
    lo,hi=np.array(me['lo']),np.array(me['hi']); c=me['colliders']
    if not c: c=[dict(type='box',c=r3((lo+hi)/2),h=r3((hi-lo)/2))]
    return c[0] if len(c)==1 else dict(type='compound',parts=c)
def entry(pid,pk,me,md):
    r=kit.REG[pid]; lo,hi=np.array(me['lo']),np.array(me['hi']); e=dict(id=pid,asset='custom',pack=f'models/props_custom/{pk}.gmdl',model=pid,category=r['category'],rooms=rooms(r['rooms']),size=[round(float(v),3) for v in hi-lo],min=r3(lo),max=r3(hi),mount=r['mount'],mass=r['mass'],material=r['material'],breakable=bool(r.get('breaks')))
    if r['mount']=='wall': e['hang']=r.get('hang',HANG.get(pid,1.2))
    if pid in SUNK or r['mount']=='floor' and (r.get('anchored') or r.get('knock')) and -.08<lo[1]<-.012: e['sunk']=round(-float(lo[1]),3)
    if r['mount']=='floor' and lo[1]>1.5: e['overhead']=round(float(lo[1]),2)      # hangs on a post that is another prop, origin on the ground
    b=r.get('breaks')
    if b: e['breaks']=dict(pieces=b[0],material=b[1] if len(b)>1 else r['material'])
    if r.get('anchored'): e['anchored']=True
    if r.get('knock'): e['knockable']=True; e['knockImpulse']=r['knock'] if r['knock'] is not True else round(r['mass']*4)
    e['collider']=autocol(r,me)
    if me['lights']: e['light']=me['lights'][0]; e['lights']=me['lights']
    if me['sup']: e['supportsY']=sorted({s[0] for s in me['sup']}); e['supports']=[dict(y=s[0],x0=s[1],x1=s[2],z0=s[3],z1=s[4]) for s in me['sup']]
    if r.get('tint'): e['tint']=r['tint']
    mv=[{'name':n['name'],**({'parent':n['parent']} if n.get('parent') not in(None,'root') else {}),'pivot':r3(n['pivot']),'type':n.get('type') or ('lens' if n['name'].rstrip('0123456789') in('red','amber','green','walk','dont') else 'free'),**{k:(list(v) if isinstance(v,tuple) else v) for k,v in n.items() if k not in('name','parent','pivot','type')}} for n in me['nodes'] if n['name']!='root']
    if mv: e['nodes']=mv
    for k in('variantOf','seats','textPanel','notes','emissive','cableAnchors'):
        if r.get(k): e[k]=[seat(s) for s in r[k]] if k=='seats' else r[k]
    if me['info']: e.update(me['info'])
    e['lods']=[dict(tris=l['tris'],**({'maxDist':l['maxDist']} if 'maxDist' in l else {})) for l in md['lods']]; return e
if __name__=='__main__':
    build.load_defs(); packs={}
    for i in kit.ORDER: packs.setdefault(kit.REG[i]['pack'],[]).append(i)
    mp=OUT+'/manifest.json'; want=sys.argv[1:] or list(packs); old={}
    if os.path.exists(mp) and sys.argv[1:]: old={e['id']:e for e in json.load(open(mp))}
    for pk in want:
        ids=[i for i in packs[pk] if os.path.exists(f'{build.OUT}/{i}.npz')]; miss=set(packs[pk])-set(ids)
        if miss: print('  not built:',*miss)
        if not ids: continue
        nb,ent,mt=pack(pk,ids)
        for pid,me,md in ent: old[pid]=entry(pid,pk,me,md)
        print(f'{pk:18s} {len(ids):3d} models {len(mt):3d} mats {nb/1e6:6.2f} MB')
    out=[old[i] for i in kit.ORDER if i in old]; json.dump(out,open(mp,'w'),separators=(',',':'),ensure_ascii=False); print('manifest',len(out))
    if STALE: print('  run tone.py first, no LOD tone matching for:',*STALE)
