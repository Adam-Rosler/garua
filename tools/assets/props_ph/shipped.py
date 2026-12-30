"""Reader for SHIPPED data (GMDL packs, GTEX sets, manifest) used by sheet.py, check.py and the Blender sheets."""
import os, sys, json, functools, numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(HERE+'/../../..'); PUB=ROOT+'/public'; sys.path[:0]=[HERE,ROOT+'/tools/common']
from gbin import read_gbin
MAN=PUB+'/models/props_ph/manifest.json'
def manifest(aliases=False): return [e for e in json.load(open(MAN)) if aliases or not e.get('aliasOf')]
@functools.lru_cache(maxsize=30)
def gmdl(path): m,a=read_gbin(PUB+'/'+path); a=dict(a); a['pos']=a['pos'].reshape(-1,3); a['nrm']=a['nrm'].reshape(-1,4)[:,:3]/127.; a['uv']=a['uv'].reshape(-1,2); a['col']=a['col'].reshape(-1,4)/255. if 'col' in a else None; return m,a
def model(path,name): m,a=gmdl(path); return next(x for x in m['models'] if x['name']==name),m,a
def level(path,name,lod=0,pose=None):
    """[(pos,nrm,uv,idx,col,material,node)] in model space; pose {node:fraction 0..1 of its range}"""
    x,m,a=model(path,name); L=x['lods'][min(lod,len(x['lods'])-1)]; out=[]
    for p in L['prims']:
        b,n=p['baseVertex'],p['vertexCount']; i=a['idx'][p['firstIndex']:p['firstIndex']+p['indexCount']].reshape(-1,3).astype(np.int64); nd=x['nodes'][p['node']]; pos,nrm=a['pos'][b:b+n].astype(float),a['nrm'][b:b+n]
        if p['node']:
            e=nd.get('extras',{}); f=(pose or {}).get(nd['name'],0)
            if f and e.get('range'):
                v=e['range']; v=v[1] if abs(v[1])>abs(v[0]) else v[0]; v*=f; ax='xyz'.index(e['axis'])
                if e['type']=='slide': pos=pos.copy(); pos[:,ax]+=v
                else: t=np.radians(v); c,s=np.cos(t),np.sin(t); q,r=[(1,2),(2,0),(0,1)][ax]; R=np.eye(3); R[q,q]=c; R[r,r]=c; R[q,r]=-s; R[r,q]=s; pos=pos@R.T; nrm=nrm@R.T
            pos=pos+np.array(nd['t'])
        out.append((pos,nrm,a['uv'][b:b+n],i,None if a['col'] is None else a['col'][b:b+n],m['materials'][p['mat']],nd['name']))
    return out
def gtex(set_,maxsize=1024):
    """decode a set -> dict(albedo rgba, normal rgb, orm rgba, meta); normalf = the normal map as the GPU sees it (float16 0..1, fractions of a level kept)"""
    import texture2ddecoder as D
    m,a=read_gbin(PUB+'/'+set_); out={'meta':m}
    for k,s in m['maps'].items():
        l=0; w,h=s['width'],s['height']
        while max(w,h)>maxsize and l<s['mips']-1: l+=1; w//=2; h//=2
        d=a[f'{k}.{l}'].tobytes()
        if s['format'].startswith('bc5'):
            import bc5; q=bc5.decode(d,w,h); out[k+'f']=q.astype(np.float16); out[k]=np.concatenate([(q*255+.5).astype(np.uint8),np.full((h,w,1),255,np.uint8)],2); continue
        r=D.decode_bc7(d,w,h); q=np.frombuffer(r,np.uint8).reshape(h,w,4)[...,[2,1,0,3]].copy()
        out[k]=q
    return out
