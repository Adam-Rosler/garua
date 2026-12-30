"""Tiny vector previews. The selection screen never needs all district packs."""
from zones import *
sys.path.insert(0,str(app))
from tools.common.gbin import read_gbin
from shapely.geometry import LineString
from shapely.ops import unary_union
from shapely import simplify
import json
def line(coords,scale):
 result=[]
 for x,z in coords:
    a=round(x*scale);b=round(z*scale)
    if len(result)<2 or a!=result[-2] or b!=result[-1]:result.extend((a,b))
 return result
charts={}
for k,(lon,lat,w,h)in places.items():
 data,arr=read_gbin(out/(k+'.gbin'))
 for ride,s in data['routes'].items():
    scale=240/max(w,h)
    veins=[]
    for width,one,name,points in data['roads']:
        path=LineString(points)
        if (width>=6.9 and path.length>38 or path.length>256) and name:
            compact=line(path.simplify(6).coords,scale)
            if len(compact)>=4:veins.append(compact)
    charts[ride]=dict(area=k,meters=sum(s['lengths']),track=line(LineString(s['trace']).simplify(4).coords,scale),stops=line((s['trace'][n]for n in s['indices']),scale),outline=[round(w*scale),round(h*scale)])
    if k==ride:charts[ride]['veins']=veins
(out/'charts.json').write_text(json.dumps(charts,separators=(',',':')))
print('m',sum(c['meters']for c in charts.values()),'stops',len(charts)*3)
print({n:sum(len(read_gbin(out/(k+'.gbin'))[0][n])for k in places) for n in ('lots','roads')})

