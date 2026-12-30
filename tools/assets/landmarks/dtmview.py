"""hillshade + 5 m contours of the DTM for a box, with OSM roads: dtmview.py out.png x0 z0 x1 z1 [px]"""
import sys,os,numpy as np,cv2
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import osmq,sites; from osmq import wf
def main(out,x0,z0,x1,z1,px=1200):
    d=np.load(wf.path('geo/build/dtm.npz')); h=d['h']; st=float(d['step']); s=px/max(x1-x0,z1-z0); W,H=int((x1-x0)*s),int((z1-z0)*s)
    mx=((np.arange(W)+.5)/s+x0-float(d['x0']))/st; mz=((np.arange(H)+.5)/s+z0-float(d['z0']))/st
    a=cv2.remap(h.astype(np.float32),*[m.astype(np.float32) for m in np.meshgrid(mx,mz)],cv2.INTER_LINEAR)
    gz,gx=np.gradient(a,1/s); sh=np.clip((gx*-.5+gz*-.5+.7)/np.sqrt(1+gx**2+gz**2),0,1); hue=np.clip(a/95*120,0,120).astype(np.uint8)
    im=cv2.cvtColor(np.stack([hue,np.full_like(hue,90),(sh*255).astype(np.uint8)],2),cv2.COLOR_HSV2BGR)
    lv=np.floor(a/5); e=(lv!=np.roll(lv,1,0))|(lv!=np.roll(lv,1,1)); im[e]=im[e]*.55
    P=lambda q:np.round((np.asarray(q)-[x0,z0])*s).astype(np.int32)
    for e in osmq.layer('roads'):
        if e['type']!='way' or 'geometry' not in e: continue
        q=wf.osm_geom(e)
        if q[:,0].max()<x0 or q[:,0].min()>x1 or q[:,1].max()<z0 or q[:,1].min()>z1: continue
        t=e.get('tags',{}); foot=t.get('highway') in('footway','steps','path','pedestrian','cycleway'); cv2.polylines(im,[P(q)],False,(0,120,160) if foot else (0,230,255),1,cv2.LINE_AA)
    for i,S in sites.S.items():
        q=np.array(S['foot'].exterior.coords)
        if q[:,0].max()<x0 or q[:,0].min()>x1 or q[:,1].max()<z0 or q[:,1].min()>z1: continue
        cv2.polylines(im,[P(q)],True,(60,60,255),2,cv2.LINE_AA); cv2.putText(im,i,tuple(int(v) for v in P(q.mean(0))),0,.45,(255,255,255),1,cv2.LINE_AA)
    g=20 if x1-x0<500 else 100
    for v in range(int(np.ceil(x0/g)*g),int(x1)+1,g): u=int((v-x0)*s); cv2.putText(im,str(v),(u,10),0,.33,(255,255,255),1); cv2.line(im,(u,12),(u,18),(255,255,255),1)
    for v in range(int(np.ceil(z0/g)*g),int(z1)+1,g): u=int((v-z0)*s); cv2.putText(im,str(v),(0,u+3),0,.33,(255,255,255),1)
    for v in range(int(np.ceil(x0/g)*g),int(x1)+1,g):
        for w in range(int(np.ceil(z0/g)*g),int(z1)+1,g):
            u,t=int((v-x0)*s),int((w-z0)*s)
            if 0<=u<W and 0<=t<H: cv2.putText(im,f'{a[t,u]:.0f}',(u,t),0,.33,(0,0,0),1,cv2.LINE_AA)
    cv2.imwrite(out,im)
if __name__=='__main__': a=sys.argv; main(a[1],*map(float,a[2:6]),px=int(a[6]) if len(a)>6 else 1200)
