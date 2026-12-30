"""Merge site table + per-landmark fragments (assets_src/landmarks/build/<id>.json) -> public/data/landmarks.json"""
import sys,os,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import sites; from sites import S,ORDER,wf
FR=wf.path('assets_src/landmarks/build')
def main():
    out=[]
    for i in ORDER:
        s=S[i]; e=dict(id=i,name=s['name'],model=f'models/landmarks/{i}.gmdl',walk=f'models/landmarks/{i}_walk.gmdl',pos=[round(float(s['origin'][0]),3),None,round(float(s['origin'][1]),3)],yaw=s['yaw'],replacesOsm=[int(x) for x in s['osm']],footprint=sites.ring(s['foot'].simplify(.25)),colliders=[],doors=[],lights=[],navPoints=[],props=[],interior=s['interior'],status='draft',notes='')
        f=f'{FR}/{i}.json'
        if os.path.exists(f): e.update(json.load(open(f))); e['status']='built'
        out.append(e)
    p=wf.path('public/data/landmarks.json'); os.makedirs(os.path.dirname(p),exist_ok=True)
    json.dump({'version':1,'landmarks':out},open(p,'w'),ensure_ascii=False,separators=(',',':')); print(p,os.path.getsize(p),'built:',sum(e['status']=='built' for e in out))
if __name__=='__main__': main()
