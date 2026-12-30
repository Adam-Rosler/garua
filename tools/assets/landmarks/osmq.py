"""OSM query helper for the landmarks pipeline (reads geo/raw, world metres).
 python osmq.py name <regex>            features whose name/alt_name/description matches
 python osmq.py box x0 z0 x1 z1 [regex] features whose centroid is in the box (optionally tag filter)"""
import json,sys,re,os,functools
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../common'))
import worldframe as wf, numpy as np
R=wf.path('geo/raw')
@functools.lru_cache(None)
def layer(f): return json.load(open(f'{R}/{f}.json'))['elements']
def feats():
    for f in ('buildings','land','roads','nodes'):
        for e in layer(f):
            t=e.get('tags',{})
            if e['type']=='node':
                x,z=wf.ll2xz(e['lon'],e['lat']); yield f,e,t,np.array([[float(x),float(z)]])
            elif 'geometry' in e: yield f,e,t,wf.osm_geom(e)
            else:
                ms=[m for m in e.get('members',[]) if 'geometry' in m]
                if ms: yield f,e,t,np.concatenate([wf.osm_geom(m) for m in ms])
def show(f,e,t,g,full=False):
    drop=('source','Source','addr:city','addr:province','addr:country','addr:district','addr:subdistrict','addr:full','check_date','source:date','fixme','note')
    tt={k:(v if full else v[:60]) for k,v in t.items() if k not in drop and not k.startswith(('contact','payment','wheelchair','name:','opening','website','phone','email','isced','ref','toilets'))}
    print(f[0],e['type'][0]+str(e['id']),'n%d'%len(g),'c',g.mean(0).round(1).tolist(),'sz',(g.max(0)-g.min(0)).round(1).tolist(),json.dumps(tt,ensure_ascii=False)[:330])
def by_id(i):
    for f,e,t,g in feats():
        if e['id']==i: return f,e,t,g
if __name__=='__main__':
    if sys.argv[1]=='name':
        p=re.compile(sys.argv[2],re.I)
        for f,e,t,g in feats():
            if any(p.search(t.get(k,'')) for k in('name','alt_name','description','old_name','official_name','short_name')): show(f,e,t,g)
    elif sys.argv[1]=='box':
        x0,z0,x1,z1=map(float,sys.argv[2:6]); p=re.compile(sys.argv[6],re.I) if len(sys.argv)>6 else None
        for f,e,t,g in feats():
            c=(g.min(0)+g.max(0))/2
            if x0<=c[0]<=x1 and z0<=c[1]<=z1 and t and (p is None or p.search(json.dumps(t,ensure_ascii=False))): show(f,e,t,g)
