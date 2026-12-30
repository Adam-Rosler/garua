"""Draw an annotated site plan (OSM + 0.5 m height raster) for a world box: python siteplan.py out.png x0 z0 x1 z1 [px]  (labels = OSM ids)"""
import sys,os,json,numpy as np,cv2
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import osmq; from osmq import wf
def plan(out,x0,z0,x1,z1,px=1500,labels=True):
    s=px/max(x1-x0,z1-z0); W,H=int((x1-x0)*s),int((z1-z0)*s)
    g=np.load(wf.path('geo/raw/gob_heights.npz')); h=g['bands'][1]; box=g['box']
    X=(np.arange(W)+.5)/s+x0; Z=(np.arange(H)+.5)/s+z0; c=((X+wf.E0-box[0])/.5).astype(int); r=((box[3]-(wf.N0-Z))/.5).astype(int)
    a=h[np.clip(r,0,h.shape[0]-1)[:,None],np.clip(c,0,h.shape[1]-1)[None]]; im=cv2.applyColorMap(np.clip(a/40*200,0,255).astype(np.uint8),cv2.COLORMAP_BONE)
    P=lambda q:np.round((np.asarray(q)-[x0,z0])*s).astype(np.int32)
    lab=[]
    for f,e,t,q in osmq.feats():
        if q[:,0].max()<x0 or q[:,0].min()>x1 or q[:,1].max()<z0 or q[:,1].min()>z1 or not t: continue
        if e['type']=='node':
            col=(80,200,80) if t.get('natural')=='tree' else (80,160,255)
            cv2.circle(im,tuple(P(q[0])),3,col,-1)
            if t.get('natural')!='tree' and (t.get('name') or t.get('historic') or t.get('tourism') or t.get('amenity') or t.get('man_made')or t.get('leisure')): lab.append((P(q[0]),(t.get('name') or t.get('amenity') or t.get('historic') or t.get('tourism') or t.get('man_made')or t.get('leisure'))[:22],col))
            continue
        parts=[q] if e['type']=='way' else [osmq.wf.osm_geom(m) for m in e['members'] if 'geometry' in m]
        if f=='buildings': col,w=(60,60,255),2
        elif f=='roads': col,w=((0,220,255),2) if t.get('highway') in('primary','secondary','tertiary','residential','trunk','motorway','service','busway','motorway_link','trunk_link','primary_link') else ((0,150,170),1)
        else: col,w=((80,255,80),2) if t.get('leisure') or t.get('landuse') else ((255,120,255),1)
        for p in parts: cv2.polylines(im,[P(p)],False,col,w,cv2.LINE_AA)
        c=(q.min(0)+q.max(0))/2; n=t.get('name') or t.get('barrier') or t.get('building') or t.get('highway') or t.get('leisure') or t.get('natural') or ''
        lab.append((P(np.clip(c,[x0,z0],[x1,z1])),f"{e['id']} {n[:16]}"+(f" L{t['building:levels']}" if 'building:levels' in t else '')+(f" h{t['height']}" if 'height' in t else ''),col))
    if labels:
        for p,t,col in lab: cv2.putText(im,t,(int(p[0])-30,int(p[1])),0,.38,(0,0,0),3,cv2.LINE_AA); cv2.putText(im,t,(int(p[0])-30,int(p[1])),0,.38,tuple(min(255,int(v*.6+110)) for v in col),1,cv2.LINE_AA)
    st=10 if x1-x0<160 else 20 if x1-x0<400 else 50
    for v in range(int(np.ceil(x0/st)*st),int(x1)+1,st): u=int((v-x0)*s); cv2.line(im,(u,0),(u,6),(255,255,255),1); cv2.putText(im,str(v),(u+2,10),0,.33,(255,255,255),1)
    for v in range(int(np.ceil(z0/st)*st),int(z1)+1,st): u=int((v-z0)*s); cv2.line(im,(0,u),(6,u),(255,255,255),1); cv2.putText(im,str(v),(8,u+4),0,.33,(255,255,255),1)
    cv2.imwrite(out,im)
if __name__=='__main__': a=sys.argv; plan(a[1],*map(float,a[2:6]),px=int(a[6]) if len(a)>6 else 1500,labels=not(len(a)>7))
