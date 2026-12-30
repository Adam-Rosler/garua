"""print OSM features around a landmark in its local coordinates:  python near.py <id> <radius> [regex]"""
import sys,re,os,json,numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import sites,ground; from sites import S,osmq
s=S[sys.argv[1]]; R=float(sys.argv[2]); rx=re.compile(sys.argv[3]) if len(sys.argv)>3 else None
drop=('source','Source','surface','lit','check_date','website','phone','opening_hours','wheelchair','lanes','maxspeed','smoothness','oneway','sidewalk')
for f,e,t,g in osmq.feats():
    q=sites.w2l(s,g); d=np.hypot(q[:,0],q[:,1])
    if d.min()>R or not t: continue
    tt=' '.join(f'{k}={str(v)[:34]}' for k,v in t.items() if not k.startswith(('addr','contact','name:','payment','check','sidewalk','cycleway','turn')) and k not in drop)
    if rx and not rx.search(tt): continue
    near=q if len(q)<16 else q[::max(1,len(q)//14)]; print(f[0],e['type'][0]+str(e['id']),tt[:150],'|',' '.join(f'{x:.0f},{z:.0f}' for x,z in near[:16]))
print('H local', [[round(float(ground.H(*sites.l2w(s,[[x,z]])[0])),1) for x in np.linspace(-R,R,7)] for z in np.linspace(-R,R,7)])
