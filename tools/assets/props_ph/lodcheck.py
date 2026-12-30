#!/usr/bin/env python
"""Image-space check of every LOD switch in the SHIPPED files: LOD i against LOD i+1 at lods[i].maxDist, at the size the object really has on a 1080p / 60 deg screen.
lodcheck.py [--pack a,b] [--ids regex ...] [--out scores.json] [--sheet prefix --worst 40] [--scale 1.0]
scores: sil = area of the silhouette difference / silhouette area, err = mean colour difference on the object (0..1, after a 1 px blur), px = object height on screen."""
import sys, os, re, json, math, argparse, numpy as np, cv2
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import shipped as S, sheet as H, glview as G
F=1080/2/math.tan(math.radians(30)); BG=(.42,.47,.52)
class Check:
    def __init__(s,Z=512): s.r=H.R(Z); s.r.V.c.gc_mode='auto'; s.V=s.r.V; s.Z=Z
    def shot(s,it,c,D,d,yaw,pitch,z,mode,bg):
        y,p=math.radians(yaw),math.radians(pitch); eye=c+d*np.array([math.sin(y)*math.cos(p),math.sin(p),math.cos(y)*math.cos(p)]); fov=2*math.degrees(math.atan(D*.56/d))
        return s.V.render(it,eye,c,fov=fov,ground=None,mode=mode,radius=D*.7,size=(z,z),bg=bg,near=max(d-D,d*.02))
    def pair(s,e,i,d=None,views=((28,14),(115,8),(205,22)),keep=False):
        lo,hi=np.array(e['min']),np.array(e['max']); c=(lo+hi)/2; D=float(np.linalg.norm(hi-lo)); d=max(d or e['lods'][i]['maxDist'],D*.8); px=F/d*D*1.12; z=int(np.clip(math.ceil(px/8)*8,24,s.Z)); a,b=s.r.items(e,i),s.r.items(e,i+1); sil,err,im=[],[],[]
        if e['mount']=='wall': views=((28,14),(-40,8),(5,20))
        if e['mount']=='ceiling': views=((28,-20),(115,-12),(205,-35))
        for yw,pt in views:
            A,B=(s.shot(q,c,D,d,yw,pt,z,0,BG).astype(np.float32)/255 for q in(a,b)); w=[1-s.shot(q,c,D,d,yw,pt,z,5,(1,1,1)).astype(np.float32).mean(2)/255 for q in(a,b)]; w=[np.clip(v/max(v.max(),.5),0,1) for v in w]
            u=np.maximum(*w); ar=max(w[0].sum(),1.); sil.append(float(np.abs(w[0]-w[1]).sum()/ar)); bl=lambda q:cv2.GaussianBlur(q,(0,0),.7); df=np.abs(bl(A)-bl(B)).mean(2); err.append(float((df*u).sum()/max(u.sum(),1.)))
            if keep: im.append((A,B))
        for q in a+b: s.V.free(q[0])
        return dict(id=e['id'],lod=i,d=round(d,1),px=round(px),sil=round(max(sil),3),err=round(max(err),4),tris=[e['lods'][i]['tris'],e['lods'][i+1]['tris']]),im
def worst(R,n): return sorted(R,key=lambda r:-(r['err']/.045+r['sil']/.10))[:n]
if __name__=='__main__':
    ap=argparse.ArgumentParser(); ap.add_argument('--pack'); ap.add_argument('--ids',nargs='*'); ap.add_argument('--out'); ap.add_argument('--sheet'); ap.add_argument('--worst',type=int,default=40); ap.add_argument('--scale',type=float,default=1.); a=ap.parse_args()
    M=[e for e in S.manifest() if (not a.pack or e['pack'].split('/')[-1][:-5] in a.pack.split(',')) and (not a.ids or any(re.fullmatch(x,e['id']) for x in a.ids))]; C=Check(); R=[]
    for e in M:
        for i in range(len(e['lods'])-1): R.append(C.pair(e,i,e['lods'][i]['maxDist']*a.scale)[0])
    if a.out: json.dump(R,open(a.out,'w'))
    E=np.array([r['err'] for r in R]); Q=np.array([r['sil'] for r in R]); print(len(R),'switches  err p50 %.3f p90 %.3f max %.3f   sil p50 %.3f p90 %.3f max %.3f'%(*np.percentile(E,[50,90,100]),*np.percentile(Q,[50,90,100])))
    for r in worst(R,a.worst): print(r)
    if a.sheet:
        B={e['id']:e for e in M}; T=[]
        for r in worst(R,a.worst):
            _,im=C.pair(B[r['id']],r['lod'],r['d'],keep=True); z=200; row=[]
            for A,Bb in im[:2]:
                for q in(A,Bb): row.append(cv2.resize((np.clip(q,0,1)*255).astype(np.uint8),(z,z),interpolation=cv2.INTER_NEAREST if q.shape[0]<z else cv2.INTER_AREA))
            row=np.concatenate(row,1)[...,::-1].copy(); cv2.putText(row,f"{r['id']} LOD{r['lod']}>{r['lod']+1} {r['d']}m {r['px']}px {r['tris'][0]}>{r['tris'][1]} sil {r['sil']} err {r['err']}",(4,z-6),0,.42,(0,0,0),3,cv2.LINE_AA); cv2.putText(row,f"{r['id']} LOD{r['lod']}>{r['lod']+1} {r['d']}m {r['px']}px {r['tris'][0]}>{r['tris'][1]} sil {r['sil']} err {r['err']}",(4,z-6),0,.42,(255,255,255),1,cv2.LINE_AA); T.append(row)
        for p in range(0,len(T),14):
            q=T[p:p+14]; q+= [np.zeros_like(T[0])]*(len(q)%2); cv2.imwrite(f'{a.sheet}_{p//14:02d}.jpg',np.concatenate([np.concatenate(q[i:i+2],1) for i in range(0,len(q),2)],0),[1,90])
