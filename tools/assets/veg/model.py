"""GMDL writer for vegetation (see docs/formats/veg.md)."""
import os, sys, numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..','..')); sys.path[:0]=[HERE,os.path.join(ROOT,'tools/common')]
from gbin import write_gbin, read_gbin
def material(name,set=None,kind='leaf',rough=1.,normal=1.,cut=.5,base=(1,1,1,1),two=None,shading=None,metal=0.,alpha=None):
    leaf=kind=='leaf'; return dict(name=name,set=set,baseColor=list(base),roughness=rough,metalness=metal,normalScale=normal,alphaMode=alpha or ('mask' if leaf else 'opaque'),alphaCutoff=cut,doubleSided=leaf if two is None else two,emissive=[0,0,0],clearcoat=0,transmission=1. if leaf else 0.,shading=shading or ('foliage' if leaf else 'default'),veg=kind)
def append_lod(path,mats,lod3,maxdist=None):
    """(re)append a 4th LOD to a shipped pack.  mats: extra material dicts, lod3: {model name: dict(prims=[prims that already exist in the pack], add=[(pos,nrm,uv,col,idx,material name)])}"""
    meta,arr=read_gbin(path); b=meta.pop('base',None) or dict(v=len(arr['pos'])//3,i=len(arr['idx']),m=len(meta['materials'])); meta['base']=b; A=dict(pos=arr['pos'][:b['v']*3],nrm=arr['nrm'][:b['v']*4],uv=arr['uv'][:b['v']*2],col=arr['col'][:b['v']*4],idx=arr['idx'][:b['i']]); X={k:[v] for k,v in A.items()}; meta['materials']=meta['materials'][:b['m']]+mats; mi={m['name']:i for i,m in enumerate(meta['materials'])}; vo,io=b['v'],b['i']
    for m in meta['models']:
        m['lods']=m['lods'][:3]
        if m['name'] in lod3:
            pr=[dict(p) for p in lod3[m['name']]['prims']]
            for p,n,u,c,i,mat in lod3[m['name']]['add']:
                X['pos'].append(np.asarray(p,np.float32).ravel()); X['nrm'].append(np.concatenate([np.clip(np.round(np.asarray(n)*127),-127,127),np.zeros((len(p),1))],1).astype(np.int8).ravel()); X['uv'].append(np.asarray(u,np.float32).ravel()); X['col'].append((np.clip(c,0,1)*255+.5).astype(np.uint8).ravel()); X['idx'].append(np.asarray(i,np.uint32).ravel()); pr.append(dict(node=0,mat=mi[mat],firstIndex=int(io),indexCount=int(np.size(i)),baseVertex=int(vo),vertexCount=int(len(p)))); vo+=len(p); io+=np.size(i)
            m['lods'].append(dict(prims=pr,tris=int(sum(q['indexCount'] for q in pr)//3)))
        d=maxdist(m) if callable(maxdist) else maxdist
        if d:
            for l,q in zip(m['lods'],d): l['maxDist']=q
    write_gbin(path,meta,{k:np.concatenate(v) for k,v in X.items()},gz=True); return meta
def write(path,models,materials,gz=True):
    """models: [dict(name, lods=[geom.Mesh|None ...], maxDist=[...], meta={})]"""
    # leaves of LOD1 and LOD2 get materials of their own (same texture set), lodfit.py matches their brightness to LOD0
    use={(n,li) for m in models for li,L in enumerate(m['lods']) for n in L.parts}; materials=list(materials)+[{**m,'name':f"{m['name']}_l{li}"} for li in(1,2) for m in materials if m['veg']=='leaf' and (m['name'],li) in use]
    mi={m['name']:i for i,m in enumerate(materials)}; P=[];N=[];U=[];C=[];I=[]; vo=io=0; out=[]
    for m in models:
        mn=np.full(3,1e9); mx=-mn; lods=[]
        for li,L in enumerate(m['lods']):
            pr=[]; tris=0
            for name,(p,n,u,c,i) in sorted(L.merged().items(),key=lambda k:mi[k[0]]):
                n=n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9); P.append(p); N.append(np.concatenate([np.clip(np.round(n*127),-127,127),np.zeros((len(n),1))],1).astype(np.int8)); U.append(u); C.append((np.clip(c,0,1)*255+.5).astype(np.uint8)); I.append(i.astype(np.uint32).ravel())
                pr.append(dict(node=0,mat=mi.get(f'{name}_l{li}',mi[name]),firstIndex=int(io),indexCount=int(i.size),baseVertex=int(vo),vertexCount=int(len(p)))); vo+=len(p); io+=i.size; tris+=len(i)
                if li==0: mn=np.minimum(mn,p.min(0)); mx=np.maximum(mx,p.max(0))
            lods.append(dict(prims=pr,tris=int(tris),**({'maxDist':m['maxDist'][li]} if m.get('maxDist') else {})))
        w3=[]
        if m.get('w3') and m['w3'].parts:       # wood of the far LOD, used by far.py
            for name,(p,n,u,c,i) in sorted(m['w3'].merged().items(),key=lambda k:mi[k[0]]):
                n=n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9); P.append(p); N.append(np.concatenate([np.clip(np.round(n*127),-127,127),np.zeros((len(n),1))],1).astype(np.int8)); U.append(u); C.append((np.clip(c,0,1)*255+.5).astype(np.uint8)); I.append(i.astype(np.uint32).ravel()); w3.append(dict(node=0,mat=mi[name],firstIndex=int(io),indexCount=int(i.size),baseVertex=int(vo),vertexCount=int(len(p)))); vo+=len(p); io+=i.size
        out.append(dict(name=m['name'],**({'wood3':w3} if w3 else {}),bounds=dict(min=[round(float(v),4) for v in mn],max=[round(float(v),4) for v in mx]),nodes=[dict(name='root',parent=-1,t=[0,0,0],r=[0,0,0,1],s=[1,1,1])],lods=lods,meta=m.get('meta',{})))
    b=write_gbin(path,dict(kind='gmdl',veg=True,models=out,materials=materials),dict(pos=np.concatenate(P).astype(np.float32),nrm=np.concatenate(N),uv=np.concatenate(U).astype(np.float32),col=np.concatenate(C),idx=np.concatenate(I)),gz=gz)
    return os.path.getsize(path),out
