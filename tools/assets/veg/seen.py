"""Colour of every variant from the air.  python seen.py [id ...]
Radiance of the leaves and flowers in sun and sky light, seen steeply from above, divided by that of a white card: the number a calibrated aerial photo shows.  Kept in assets_src/veg/build/seen.json, manifest.py
copies it to variants[].seen (sRGB hex), so that a bed traced from a photo can take the variant with the nearest colour."""
import os, sys, json, math, numpy as np
from gpu import *; import gpu, facts; from match import _shot; from leafscan import enc
OUT=os.path.join(ROOT,'assets_src/veg/build/seen.json'); SKY=dict(up=(.42,.60,.95),hor=(.80,.86,.92),gnd=(.20,.18,.155)); SUN=(55,50)      # the photo was taken around noon: azimuth from the camera's up, elevation
def one(id,pv):
    pv.load(os.path.join(ROOT,'public/models/veg',id+'.gmdl')); r={}
    for n in [n for n in pv.models if n.startswith(id+'_v')]:
        b=pv.models[n][0]['bounds']; H=b['max'][1]; E=max(b['max'][0]-b['min'][0],b['max'][2]-b['min'][2],H*.5)*1.04; at=np.array([0,H/2,0]); d=E/2/math.tan(math.radians(10)); e=math.radians(82); q=.4; a,h=q+math.radians(SUN[0]),math.radians(SUN[1])
        eye=at+np.array([math.sin(q)*math.cos(e),math.sin(e),math.cos(q)*math.cos(e)])*d; sun=(math.sin(a)*math.cos(h),math.sin(h),math.cos(a)*math.cos(h)); px=300; pv.clear(); pv.imps=[]; pv.add(n,0); g=lambda **k:_shot(pv,eye,at,E,px,d,q,2,**k,**SKY).reshape(px,px,-1)
        o=g(mode=5)[...,0]; c=g(sun=sun); m=o>.95; m=m if m.sum()>200 else o>.5; w=np.array([3.6,3.25,2.75])*math.sin(h)/math.pi+np.array(SKY['up'])*.5+np.array(SKY['hor'])*.5; r[n]=[round(float(x),4) for x in c[m][:,:3].mean(0)/w]
    s=json.load(open(OUT)) if os.path.exists(OUT) else {}; s={k:v for k,v in s.items() if k.rsplit('_v',1)[0]!=id}; s.update(r); t=OUT+'.tmp%d'%os.getpid(); json.dump(s,open(t,'w')); os.replace(t,OUT); print('seen',id,*[hexa(v) for v in r.values()],flush=True)
def hexa(c): return '#'+''.join(f'{int(round(float(np.clip(x,0,1))*255)):02x}' for x in enc(np.array(c,np.float32)))
if __name__=='__main__':
    from imp_test import PV; st=[]; gpu.guard(sys.argv[1:] or list(facts.FACTS),lambda i:one(i,(st or st.append(PV()) or st)[0]))
