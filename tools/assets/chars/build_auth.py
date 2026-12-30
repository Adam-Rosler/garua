#!/usr/bin/env python
"""Run every auth_*.py module -> assets_src/chars/build/clips_auth.pkl"""
import os, sys, glob, pickle, importlib, time
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE); import mo
if __name__=='__main__':
    O=[]; only=sys.argv[1:]
    for p in sorted(glob.glob(os.path.join(HERE,'auth_*.py'))):
        n=os.path.basename(p)[:-3]
        if only and n not in only: continue
        t=time.time(); L=importlib.import_module(n).build(); O+=L; [print('   hand relaxed',c['name'],k,v) for c in L for k,v in c.get('arms',{}).items() if v[2]>25]; [print('   shoulder',c['name'],k,v[4:]) for c in L for k,v in c.get('arms',{}).items() if len(v)>4 and (v[4]>95 or v[6]>14)]; [print('   foot relaxed',c['name'],k,v) for c in L for k,v in c.get('feet',{}).items() if len(v)>4 and (v[4]>35 or v[6]>12)]; far=[(c['name'],{k:v for k,v in c['reach'].items() if v>1.03}) for c in L if max(c['reach'].values())>1.03]; print(n,len(L),'clips',round(time.time()-t,1),'s; over-reach:',far[:12])
    f=os.path.join(mo.WORK,'clips_auth.pkl')
    if only and os.path.exists(f): new={c['name'] for c in O}; O=[c for c in pickle.load(open(f,'rb')) if c['name'] not in new]+O
    pickle.dump(O,open(f,'wb')); print(len(O),'authored clips',sum(len(c['rot']) for c in O),'frames')
