"""silhouette.py [ids...] [--png dir] - compares the outline of LOD 1-3 with LOD 0 (orthographic ray casting from five directions).
Per LOD: overlap (IoU), mean and largest outline error in metres, and the same in pixels at the distance where the LOD takes over (1080 lines, 60 degrees vertical field of view)"""
import sys,os,argparse,numpy as np
from validate import *
from scipy import ndimage as nd
VIEWS=dict(front=(0,0,1),side=(1,0,0),top=(0,1,0),f34=(.62,.18,.76),r34=(-.60,.30,-.74)); RES=420
def tris(meta,A,l,hide):
    mo=meta['models'][0]; W=world(mo['nodes']); pos=A['pos'].reshape(-1,3); O=[]
    for q in mo['lods'][l]['prims']:
        if mo['nodes'][q['node']]['name'] in hide: continue
        F=A['idx'][q['firstIndex']:q['firstIndex']+q['indexCount']].reshape(-1,3).astype(np.int64)+q['baseVertex']; M=W[q['node']]; O.append((pos[F]@M[:3,:3].T+M[:3,3]))
    return np.concatenate(O).astype(np.float32)
def masks(T,c,R):
    from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    sc=rs.EmbreeScene(); TriangleMesh(sc,T); out={}
    for k,d in VIEWS.items():
        d=np.array(d,float); d/=np.linalg.norm(d); u=np.cross([0,1,0] if abs(d[1])<.9 else [0,0,1],d); u/=np.linalg.norm(u); v=np.cross(d,u); g=(np.arange(RES)+.5)/RES*2*R-R; a,b=np.meshgrid(g,-g); P=c+a.reshape(-1,1)*u+b.reshape(-1,1)*v+d*3*R
        out[k]=np.asarray(sc.run(P.astype(np.float32),np.tile(-d,(len(P),1)).astype(np.float32),query='OCCLUDED')).reshape(RES,RES)!=-1
    return out
if __name__=='__main__':
    p=argparse.ArgumentParser(); p.add_argument('ids',nargs='*'); p.add_argument('--png'); a=p.parse_args(); worst=0
    for id in a.ids or IDS:
        meta,A=read_gbin(f'{D}/{id}.gmdl'); mo=meta['models'][0]; b=mo['bounds']; lo,hi=np.array(b['min']),np.array(b['max']); c=(lo+hi)/2; R=np.linalg.norm(hi-lo)/2*1.02; px=2*R/RES; hide=[n['name'] for n in mo['nodes'] if (n.get('extras') or {}).get('hidden')]; M=[masks(tris(meta,A,l,hide),c,R) for l in range(4)]; t=[]
        for l in(1,2,3):
            dist=mo['lods'][l-1]['maxDist']; iou=[];me=[];mx=[]
            for k in VIEWS:
                m0,m1=M[0][k],M[l][k]; x=m0^m1; per=max((m0^nd.binary_erosion(m0)).sum(),1); iou.append((m0&m1).sum()/max((m0|m1).sum(),1)); me.append(x.sum()/per*px); de=np.where(m0,nd.distance_transform_edt(m0),nd.distance_transform_edt(~m0)); mx.append(de[x].max()*px if x.any() else 0)
            s=1080/(2*dist*.57735); t.append(f'LOD{l} IoU {min(iou):.3f} mean {np.mean(me)*1000:4.0f} mm = {np.mean(me)*s:.2f} px, max {max(mx)*1000:4.0f} mm = {max(mx)*s:.1f} px @{dist:g} m')
            if a.png:
                from PIL import Image; os.makedirs(a.png,exist_ok=True); Image.fromarray(np.concatenate([np.stack([M[0][k]*255,M[l][k]*255,M[l][k]*255],-1).astype(np.uint8) for k in VIEWS],1)).save(f'{a.png}/{id}_lod{l}.png')
        print(f'{id:18s} '+'\n                   '.join(t),flush=True)
