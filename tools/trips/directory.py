"""Attach only sourced place names and door observations to district streams.
After a roads or lot rebake, regenerate the address observations first.
No nearest-building or nearest-street inference.
"""
from zones import app,work,out,places
from collections import defaultdict,Counter
from pathlib import Path
import json,sys,math,hashlib,shutil
import shapely as sh
from shapely import Polygon,Point
sys.path.insert(0,str(app))
from tools.common.gbin import read_gbin,write_gbin
ver=app.parent/'verification'
d=ver/'community-doors'
def load(f):return json.loads(f.read_text())
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
catalog=load(ver/'real-places/places.json')
known=load(d/'trips.json')
bare=load(d/'trip-numbers.json')
pin=load(d/'summary.json')['inputs']
source=work/'directory'
shops=set(('bakery bank bar beauty books cafe carrepair clothes convenience copyshop deli dentist electronics exchange fastfood florist furniture gift greengrocer hairdresser hardware homeware hostel hotel icecream jewelry laundry liquor motorcycle optician pet pharmacy phone restaurant shoes shop stationery supermarket tailor travel vet').split())
display=shops|set('cinema clinic gym theatre hospital university school gallery library church museum casino nightclub'.split())
kind={'hairdresser':'salon','gift':'gifts','pet':'pets','carrepair':'garage','motorcycle':'moto','phone':'telecom','estate':'realestate','nightclub':'club'}
def build(name):
 path=out/(name+'.gbin')
 # Verify the exact released lot order. A newly packed map cannot reuse old assignments.
 copy=source/path.name
 if digest(path)==pin[path.name]:
    copy.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(path,copy)
 else:
    previous=source/(name+'.released')
    assert previous.exists() and previous.read_text()==digest(path),name+': rebake the address evidence'
 assert digest(copy)==pin[path.name]
 m,arr=read_gbin(copy)
 assert m['id']==name
 polygons=[Polygon(l[0], l[5] if len(l)>5 else None) for l in m['lots']]
 tree=sh.STRtree(polygons)
 places=[];candidates=defaultdict(list)
 for row in catalog[name]:
    label,x,z,cat=row['name'],row['x'],row['z'],row['cat']
    if abs(x)>=m['w']-2 or abs(z)>=m['h']-2 or not label.strip():continue
    if cat in {'kindergarten','playground'}:continue
    # Feature coordinates stay as mapped even when a site spans several buildings.
    i=len(places)
    places.append([label,cat,x,z,*([row['aliases']] if row.get('aliases') else [])])
    if cat not in display:continue
    p=Point(x,z)
    ids=tree.query(p,predicate='within')
    if len(ids)!=1:continue
    k=int(ids[0]); shape=polygons[k]
    if not m['lots'][k][4] or not shape.is_valid or p.distance(shape.boundary)<.32:continue
    if row.get('ring'):
        ref=Polygon(row['ring'])
        if not ref.is_valid or min(shape.area,ref.area)<1:continue
        cut=shape.intersection(ref).area
        if cut<max(shape.area,ref.area)*.58:continue
    candidates[k].append(i)
 # Several vendors inside one mall are not evidence of one particular street frontage.
 signs={};numbers={}
 for k,indices in candidates.items():
    if len(indices)!=1:continue
    i=indices[0];cat=places[i][1]; signs[str(k)]=[i,kind.get(cat,cat) if cat in shops else '']
 for table in (known[name],bare[name]):
    for k,row in table.items():
        if row['source']!='osm':continue
        assert k not in numbers and 0<=int(k)<len(polygons) and int(row['num'])>0
        numbers[k]=[row['num'],*([row['street']]if 'street'in row else [])]
 m['places']=places;m['signs']=signs;m['numbers']=numbers
 if name=='centro':
    # OSM records this monument as both an attraction and a built footprint.
    # Pick by its actual outline so a future change in lot order is harmless.
    plaza=next(p for p in catalog[name] if p['cat']=='landmark' and p['name']=='General José de San Martín')
    ring=Polygon(plaza['ring'])
    i=int(tree.nearest(ring.centroid))
    assert ring.intersection(polygons[i]).area/ring.area>.92 and str(i)not in numbers and str(i)not in signs
    m['monumentLots']=[i]
    m['models'].append(['plaza',plaza['x'],plaza['z'],10.6,10.55,16,-.568])
 tmp=path.with_suffix('.new')
 size=write_gbin(tmp,m,arr,gz=True)
 assert size<24*1024*1024
 test,_=read_gbin(tmp)
 assert test['lots']==m['lots'] and test['roads']==m['roads'] and test['numbers']==numbers
 tmp.replace(path);(source/(name+'.released')).write_text(digest(path))
 return dict(places=len(places),shops=len(signs),numbered=len(numbers),streets=sum(1 for n in numbers.values()if len(n)>1),size=size)
if __name__=='__main__':
 report={}
 for k in (sys.argv[1:]or places):
    report[k]=build(k)
    print(k,report[k],flush=True)
 print('total',sum(map(Counter,report.values()),Counter()))
 (source/'report.json').write_text(json.dumps(report,indent=2))

