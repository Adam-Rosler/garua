"""Tiny numpy glTF reader for Poly Haven models (external .bin/.jpg).  load(path) -> Scene
Scene.parts: list of Part(node, path, mat, pos[n,3] f64, nrm[n,3], uv[n,2], idx[m,3])  -- world transform applied, glTF space (Y up, +Z front, metres)
Scene.mats : list of dict(name, base[4], metal, rough, alphaMode, alphaCutoff, doubleSided, emissive[3], transmission, clearcoat, ior, tex{albedo,normal,arm,occlusion,emissive})"""
import json, os, base64, urllib.parse, numpy as np
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
class Part:
    __slots__=('node','path','mat','pos','nrm','uv','idx','tag')
    def __init__(s,node,path,mat,pos,nrm,uv,idx,tag=None): s.node,s.path,s.mat,s.pos,s.nrm,s.uv,s.idx,s.tag=node,path,mat,pos,nrm,uv,idx,tag
    def copy(s): return Part(s.node,s.path,s.mat,s.pos.copy(),s.nrm.copy(),s.uv.copy(),s.idx.copy(),s.tag)
    @property
    def tris(s): return len(s.idx)
class Scene:
    def __init__(s): s.parts=[]; s.mats=[]; s.nodes=[]; s.dir=''
def _m(n):
    if 'matrix' in n: return np.array(n['matrix'],float).reshape(4,4).T
    t=n.get('translation',[0,0,0]); x,y,z,w=n.get('rotation',[0,0,0,1]); s=n.get('scale',[1,1,1])
    R=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
    M=np.eye(4); M[:3,:3]=R*np.array(s); M[:3,3]=t; return M
def load(path,verts=True):
    d=os.path.dirname(path); g=json.load(open(path)); S=Scene(); S.dir=d; S.json=g; bufs=[]
    def buf(i):
        while len(bufs)<=i: bufs.append(None)
        if bufs[i] is None:
            u=g['buffers'][i]['uri']; bufs[i]=base64.b64decode(u.split(',',1)[1]) if u.startswith('data:') else np.fromfile(os.path.join(d,urllib.parse.unquote(u)),np.uint8).tobytes()
        return bufs[i]
    def acc(i):
        a=g['accessors'][i]; c=NC[a['type']]; t=np.dtype(CT[a['componentType']])
        if 'bufferView' not in a: r=np.zeros((a['count'],c),t)
        else:
            v=g['bufferViews'][a['bufferView']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); st=v.get('byteStride') or t.itemsize*c; b=buf(v['buffer'])
            if st==t.itemsize*c: r=np.frombuffer(b,t,a['count']*c,o).reshape(-1,c)
            else: r=np.lib.stride_tricks.as_strided(np.frombuffer(b,np.uint8,offset=o),(a['count'],t.itemsize*c),(st,1)).copy().view(t).reshape(-1,c)
        if a.get('normalized'): r=r.astype(np.float32)/np.iinfo(t).max
        return r
    imgs=[os.path.join(d,urllib.parse.unquote(im['uri'])) if 'uri' in im else None for im in g.get('images',[])]
    tx=lambda q: None if not q else imgs[(g['textures'][q['index']].get('source') if 'source' in g['textures'][q['index']] else list(g['textures'][q['index']]['extensions'].values())[0]['source'])]
    for m in g.get('materials',[]):
        p=m.get('pbrMetallicRoughness',{}); e=m.get('extensions',{})
        S.mats.append(dict(name=m.get('name','mat'),base=list(p.get('baseColorFactor',[1,1,1,1])),metal=p.get('metallicFactor',1.0),rough=p.get('roughnessFactor',1.0),alphaMode=m.get('alphaMode','OPAQUE').lower(),alphaCutoff=m.get('alphaCutoff',.5),
            doubleSided=m.get('doubleSided',False),emissive=[v*e.get('KHR_materials_emissive_strength',{}).get('emissiveStrength',1) for v in m.get('emissiveFactor',[0,0,0])],transmission=e.get('KHR_materials_transmission',{}).get('transmissionFactor',0),
            clearcoat=e.get('KHR_materials_clearcoat',{}).get('clearcoatFactor',0),ior=e.get('KHR_materials_ior',{}).get('ior',1.5),ext=list(e.keys()),normalScale=m.get('normalTexture',{}).get('scale',1),
            tex=dict(albedo=tx(p.get('baseColorTexture')),normal=tx(m.get('normalTexture')),arm=tx(p.get('metallicRoughnessTexture')),occlusion=tx(m.get('occlusionTexture')),emissive=tx(m.get('emissiveTexture')))))
    sc=g['scenes'][g.get('scene',0)]
    def visit(i,W,path):
        n=g['nodes'][i]; W=W@_m(n); nm=n.get('name',f'node{i}'); pth=path+'/'+nm; S.nodes.append((nm,pth,W,n.get('mesh')))
        if 'mesh' in n:
            for p in g['meshes'][n['mesh']]['primitives']:
                if p.get('mode',4)!=4: continue
                A=p['attributes']; acp=g['accessors'][A['POSITION']]
                if verts:
                    P=acc(A['POSITION']).astype(float); N=acc(A['NORMAL']).astype(float) if 'NORMAL' in A else None; U=acc(A['TEXCOORD_0']).astype(np.float64) if 'TEXCOORD_0' in A else np.zeros((len(P),2))
                    I=acc(p['indices']).astype(np.int64).reshape(-1,3) if 'indices' in p else np.arange(len(P)).reshape(-1,3)
                    if N is None:
                        fn=np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]); N=np.zeros_like(P)
                        for k in range(3): np.add.at(N,I[:,k],fn)
                    P=P@W[:3,:3].T+W[:3,3]; N=N@np.linalg.inv(W[:3,:3]); N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
                    if np.linalg.det(W[:3,:3])<0: I=I[:,[0,2,1]]
                    I=I.copy()
                else: P=N=U=None; I=np.zeros((g['accessors'][p['indices']]['count']//3 if 'indices' in p else acp['count']//3,3),np.int64); P=np.array([acp['min'],acp['max']],float); c=np.array([[x,y,z] for x in P[:,0] for y in P[:,1] for z in P[:,2]]); P=c@W[:3,:3].T+W[:3,3]
                S.parts.append(Part(nm,pth,p.get('material',-1),P,N,U,I))
        for c in n.get('children',[]): visit(c,W,pth)
    for i in sc['nodes']: visit(i,np.eye(4),'')
    return S
