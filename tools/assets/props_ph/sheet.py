#!/usr/bin/env python
"""Contact sheets rendered from the SHIPPED files.  sheet.py out_prefix [--pack a,b] [--ids regex ...] [--lod 0 | --lods] [--open] [--yaw 28 --pitch 15 --size 320 --cols 6 --rows 5] [--mode 0 shaded 1 normals 2 albedo 3 backface 5 silhouette]"""
import sys, os, re, argparse, json, numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import glview as G, shipped as S, src_sheet as SS
class R:
    def __init__(s,size): s.V=G.View(size,size); s.keep=[]
    def mat(s,m,tint=None):
        V=s.V; d=dict(base=tuple(m['baseColor']),rough=m['roughness'],metal=m['metalness'],emis=[min(v,3.) for v in m['emissive']],alphaMode=m['alphaMode'],cutoff=m['alphaCutoff'],normalScale=m['normalScale'],foliage=m['shading']=='foliage',glass=m['shading']=='glass',cull=not m['doubleSided'])
        if m.get('set') and os.path.exists(S.PUB+'/'+m['set']):
            k=m['set']
            if (k,'a') not in V.T:
                g=S.gtex(k,1024); V.tex((k,'a'),g['albedo']); V.tex((k,'n'),g['normalf']); V.tex((k,'o'),g['orm'][...,:3]); s.keep.append(k)
                while len(s.keep)>40:
                    o=s.keep.pop(0)
                    for q in 'ano': V.T.pop((o,q)).release()
            d.update(albedo=V.T[(k,'a')],normal=V.T[(k,'n')],arm=V.T[(k,'o')])
            if m['shading']=='emissive': d['emissive']=d['albedo']
        elif m.get('set'): d['base']=(1,0,1,1)
        return d
    def items(s,e,lod=0,pose=None): return [(s.V.mesh(p,n,u,i,c),s.mat(m),None) for p,n,u,i,c,m,_ in S.level(e['pack'],e['model'],lod,pose)]
    def tile(s,e,lod=0,yaw=28,pitch=15,size=320,mode=0,pose=None,human=True,fov=28,box=None,ground=None):
        it=s.items(e,lod,pose); lo,hi=np.array(e['min']),np.array(e['max'])
        if pose or box: v=[S.level(e['pack'],e['model'],lod,pose)]; lo=np.min([q[0].min(0) for q in v[0]],0); hi=np.max([q[0].max(0) for q in v[0]],0)
        if box: lo,hi=map(np.array,box)
        g=0. if ground is None else ground; m=e['mount']
        if m in('wall','ceiling','handheld') or lo[1]<-.001: g=lo[1]-.0001
        im=s.shot(it,lo,hi,yaw,pitch,size,mode,human and m!='handheld',fov,g)
        for q in it: s.V.free(q[0])
        return im
    def shot(s,it,lo,hi,yaw,pitch,size,mode,human,fov,g):
        d=hi-lo; H=[]; l2,h2=lo.copy(),hi.copy(); l2[1]=min(l2[1],g)
        if human and max(d)>.45 and max(d)<9: x=lo[0]-.38; H=[(x,g,(lo[2]+hi[2])/2)]; l2[0]=x-.27; h2[1]=max(h2[1],g+1.75)
        eye,at=G.fit(l2,h2,yaw,pitch,fov); return s.V.render(it,eye,at,fov=fov,ground=g,humans=H,mode=mode,radius=max(np.linalg.norm(h2-l2)*.6,.02),size=(size,size))
def label(e,extra=''): z=e['size']; return f"{e['id']}  {extra}\n{z[0]:.2f}x{z[1]:.2f}x{z[2]:.2f} m  {'/'.join(str(l['tris']) for l in e['lods'])}  {e['mount']}"
if __name__=='__main__':
    ap=argparse.ArgumentParser(); ap.add_argument('out'); ap.add_argument('--pack'); ap.add_argument('--ids',nargs='*'); ap.add_argument('--lod',type=int,default=0); ap.add_argument('--lods',action='store_true'); ap.add_argument('--open',action='store_true'); ap.add_argument('--yaw',type=float,default=28); ap.add_argument('--pitch',type=float,default=15); ap.add_argument('--size',type=int,default=320); ap.add_argument('--cols',type=int,default=6); ap.add_argument('--rows',type=int,default=5); ap.add_argument('--mode',type=int,default=0); ap.add_argument('--nohuman',action='store_true'); ap.add_argument('--yaws'); a=ap.parse_args()
    M=S.manifest(); M=[e for e in M if (not a.pack or e['pack'].split('/')[-1][:-5] in a.pack.split(',')) and (not a.ids or any(re.fullmatch(x,e['id']) for x in a.ids)) and (not a.open or e.get('nodes'))]; r=R(a.size); jobs=[]
    for e in M:
        pose={n['name']:1. for n in e.get('nodes',[])} if a.open else None
        if a.lods: jobs+=[(e,l,a.yaw,pose,f'LOD{l} ->{e["lods"][l]["maxDist"]}m') if l<len(e['lods']) else None for l in range(4)]
        elif a.yaws: jobs+=[(e,a.lod,float(y),pose,f'yaw {y}') for y in a.yaws.split(',')]
        else: jobs.append((e,a.lod,a.yaw,pose,''))
    n=a.cols*a.rows
    for pg in range(0,len(jobs),n):
        T,L=[],[]
        for j in jobs[pg:pg+n]:
            if j is None: T.append(np.zeros((a.size,a.size,3),np.uint8)); L.append(''); continue
            e,l,y,pose,x=j; T.append(r.tile(e,l,y,a.pitch,a.size,a.mode,pose,not a.nohuman)); L.append(label(e,x))
        o=f'{a.out}_{pg//n:02d}.jpg'; SS.compose(T,L,a.cols,a.size).save(o,quality=88); print(o,flush=True)
