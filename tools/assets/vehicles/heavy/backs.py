"""backs.py [ids | file.gmdl ..] [--lod n] [--top n] [--below] - looks at the vehicle from outside with 17 parallel cameras (level, 45 degrees up, top; --below: 8 more from 45 degrees below)
and reports where the first surface is met from BEHIND with no front side within --gap metres after it. The game culls back faces, so every such spot is a hole: an inside-out part or a sheet
without a second side. Area = projected cm2, averaged over the cameras.   ./run.sh backs.py moto_125"""
import sys,os,argparse,itertools,numpy as np
from preview import read_gbin,OUT
from validate import IDS
from vk.twoside import grid,holes
def dirs(below): return [np.array(d,float)/np.linalg.norm(d) for d in itertools.product((-1,0,1),repeat=3) if any(d) and d!=(0,-1,0) and (below or d[1]>=0)]
def quat(q): x,y,z,w=q; return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def load(f,lod):
    """world space triangles, (node, material) and double-sided flag of one LOD without the hidden nodes"""
    meta,ar=read_gbin(f); mo=meta['models'][0]; W=[]; pos=ar['pos'].reshape(-1,3); T=[]; own=[]; ds=[]
    for n in mo['nodes']: L=np.eye(4); L[:3,:3]=quat(n['r']); L[:3,3]=n['t']; W.append(W[n['parent']]@L if n['parent']>=0 else L)
    for p in mo['lods'][lod]['prims']:
        n=mo['nodes'][p['node']]; m=meta['materials'][p['mat']]
        if (n.get('extras') or {}).get('hidden'): continue
        F=ar['idx'][p['firstIndex']:p['firstIndex']+p['indexCount']].reshape(-1,3).astype(np.int64)+p['baseVertex']; M=W[p['node']]; T.append(pos[F]@M[:3,:3].T+M[:3,3]); own+=[(n['name'],m['name'])]*len(F); ds+=[bool(m['doubleSided'])]*len(F)
    return np.concatenate(T),np.array(own),np.array(ds)
def check(f,lod=0,top=8,below=False,res=520,gap=.03):
    T,own,ds=load(f,lod); clear=np.char.startswith(own[:,1],'glass')|np.char.startswith(own[:,1],'lens'); R=np.linalg.norm(T.max((0,1))-T.min((0,1)))/2*1.01; cell=(2*R/res)**2*1e4; hole=np.zeros(len(T)); seen=0
    for d in dirs(below): i,n,_=holes(T,ds,clear,grid(T,d,res),np.broadcast_to(-d,(res*res,3)),gap); np.add.at(hole,i,1); seen+=n
    k=len(dirs(below)); s=hole.sum(); i=np.nonzero(hole)[0]; A={}
    for j in i: A.setdefault(tuple(own[j]),[]).append(j)
    print(f"{os.path.basename(f)[:-5]:20s} LOD {lod} holes: {s/max(seen,1)*100:.2f} % of the pixels, {s*cell/k:.0f} cm2 per view",flush=True)
    for (n,m),j in sorted(A.items(),key=lambda x:-hole[x[1]].sum())[:top]:
        q=hole[j].sum(); C=T[j].mean(1).astype(float); w=hole[j]/q
        if q*cell/k>=.5: print(f'      {q*cell/k:6.1f} cm2  {n}/{m}  near',np.round((C*w[:,None]).sum(0),2).tolist(),'most',np.round(C[hole[j].argmax()],2).tolist(),flush=True)
    return s/max(seen,1)*100
if __name__=='__main__':
    p=argparse.ArgumentParser(); p.add_argument('ids',nargs='*'); p.add_argument('--lod',type=int,default=0); p.add_argument('--top',type=int,default=8); p.add_argument('--below',action='store_true'); p.add_argument('--gap',type=float,default=.03); a=p.parse_args(); w=max(check(i if i.endswith('.gmdl') else f'{OUT}/{i}.gmdl',a.lod,a.top,a.below,gap=a.gap) for i in (a.ids or IDS)); print(f'worst {w:.2f} %')
