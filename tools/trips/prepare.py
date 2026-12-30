"""Build public city trip inputs from Geofabrik and Overture extracts.

Run streets.py and fetch.py first. Intermediate files stay outside the client.
"""
from zones import *
import json,os,math,shapely as sh,numpy as np,duckdb,pickle
from shapely.ops import polygonize,unary_union
from shapely.geometry import LineString,Polygon,Point,box
from collections import defaultdict,Counter
from pyproj import Transformer
from math import sin,cos,atan2,hypot
from pathlib import Path
class District:
 def __init__(self,name):
    self.name=name;lon,lat,w,h=places[name];self.w=w;self.h=h
    self.forward=Transformer.from_crs(4326,32718 if lon>-78 else 32717,always_xy=True)
    self.cx,self.cz=self.forward.transform(lon,lat)
    self.region=box(-w,-h,w,h)
    self.extra=box(-w-180,-h-180,w+180,h+180)
 def point(self,lon,lat):
    x,y=self.forward.transform(lon,lat);return x-self.cx,self.cz-y
 def ll(self,pts):
    t=np.array(pts);x,y=self.forward.transform(t[:,0],t[:,1]);return np.stack((x-self.cx,self.cz-y),axis=1)
 def geom(self,g):
    return sh.transform(g, lambda xy: self.ll(xy))
def pieces(g,kind='Polygon'):
 if g.is_empty:return
 if g.geom_type==kind:yield g
 elif hasattr(g,'geoms'):
    for p in g.geoms:yield from pieces(p,kind)
def number(s):
 try:return int(float(str(s).split(';')[0].split()[0]))
 except Exception:return 0
widths={'motorway':9.8,'motorway_link':5.6,'trunk':9.4,'trunk_link':5.6,'primary':9,'primary_link':6,'secondary':8,'secondary_link':5.8,'tertiary':7.9,'tertiary_link':5.5,'unclassified':6.2,'residential':6.7,'living_street':4.8,'road':5.6,'service':4.6}
def split():
    # Cache small slices so each subsequent bake only touches its own district.
    items={k:[] for k in places}
    for s in (work/'features.jsonl').open():
        t,p=json.loads(s);x,y=p[0]
        if 'building' in t and 'poi' not in t:continue
        if t.get('natural')=='coastline' or len(p)>60:
            pp=np.array(p);xmin,ymin=pp.min(axis=0);xmax,ymax=pp.max(axis=0)
        else:xmin=xmax=x;ymin=ymax=y
        for k,(lon,lat,w,h) in places.items():
            if xmin<lon+(w+790)/108000 and xmax>lon-(w+790)/108000 and ymin<lat+(h+795)/110000 and ymax>lat-(h+795)/110000:
                items[k].append((t,p))
    conn=duckdb.connect()
    for k,(lon,lat,w,h) in places.items():
        dx=(w+210)/108000; dz=(h+210)/110000
        rows=conn.execute(f"""select height,floors,subtype,class,color,shape from read_parquet('{work}/roofs.parquet') where lon between {lon-dx} and {lon+dx} and lat between {lat-dz} and {lat+dz} order by lon,lat,shape""").fetchall()
        roof_shapes=sh.from_wkb([r[-1] for r in rows])
        zone=District(k)
        if len(rows):
            roof_shapes=sh.transform(roof_shapes,zone.ll)
        pickle.dump((items[k],[(r[:-1],g)for r,g in zip(rows,roof_shapes)]),(work/(k+'.input')).open('wb'))
        print(k,'ways/points',len(items[k]),'footprints',len(rows),flush=True)
def extract(z):
    features,buildings=pickle.load((work/(z.name+'.input')).open('rb'))
    roads=[];foot=[];greens=[];parks=[];coast=[];rivers=[];sand=[];trees=[];poi=[];signals=[];bus=[]
    for t,p in features:
        if len(p)==1:
            x,y=z.point(*p[0])
            if abs(x)>z.w+130 or abs(y)>z.h+130:continue
            if t.get('natural')=='tree':trees.append((x,y))
            if t.get('highway')=='traffic_signals':signals.append((x,y))
            if t.get('highway')=='bus_stop':bus.append((x,y))
            if t.get('poi'):poi.append((t,Point(x,y)))
            continue
        xy=z.ll(p)
        g=LineString(xy)
        if not g.intersects(z.extra):continue
        closed=g.is_closed and len(p)>3
        if t.get('poi'):
            poi.append((t,Polygon(xy).buffer(0) if closed else g))
        hw=t.get('highway')
        if hw and t.get('access') not in ('no','private','military') and (t.get('tunnel') not in ('yes','building_passage') or g.length<65):
            if hw in widths:
                if hw=='service' and not t.get('name') and g.length<20:continue
                oneway=t.get('oneway') in ('yes','1','-1','true') or t.get('junction') in ('roundabout','circular')
                d=widths[hw]; lanes=number(t.get('lanes')); w=number(t.get('width'))
                width=w if 3<=w<=24 else (lanes*3.17+.8 if 1<=lanes<=7 else d*(.79 if oneway else 1))
                if t.get('oneway')=='-1':g=sh.reverse(g)
                for l in pieces(g.intersection(z.extra),'LineString'):
                    if l.length>.18:roads.append((l,max(3.6,round(width,1)),int(oneway),t.get('name','')))
            elif hw in ('pedestrian','footway','cycleway','path','steps','bridleway'):
                for l in pieces(g.intersection(z.extra),'LineString'):
                    if l.length>2:foot.append((l,4.8 if hw=='pedestrian' else 1.6))
        if t.get('natural')=='coastline':coast.append(g)
        if t.get('waterway')=='river':rivers.append(g.buffer(13))
        if closed:
            shape=Polygon(xy).buffer(0).intersection(z.extra)
            if shape.is_empty:continue
            if t.get('natural') in ('water','bay') or t.get('water') or t.get('waterway')=='riverbank':rivers.append(shape)
            elif t.get('natural')=='beach':sand.append(shape)
            elif t.get('place')=='square':parks.append(shape)
            elif t.get('leisure') in ('park','garden','pitch','recreation_ground','golf_course') or t.get('landuse') in ('grass','recreation_ground','meadow','village_green','forest','orchard','farmland') or t.get('natural') in ('grassland','wood','scrub'):greens.append(shape)
    faces=list(polygonize(unary_union([z.extra.exterior]+coast)))
    faces=[q for q in faces if z.extra.covers(q.representative_point())]
    # The coastline has been cut into polygons at the region boundary. Roads
    # distinguish the land side, including islands, without assuming north.
    pts=sh.points([[l.coords[0][0],l.coords[0][1]] for l,*t in roads])
    sizes=[(q.area/1e6,int(sh.contains(q,pts).sum()),q) for q in faces]
    earth=unary_union([q for area,count,q in sizes if count>2 or area<.0002])
    wet=unary_union(rivers)
    # The client approximates graded bridges on a common local plane.
    if not wet.is_empty:
        wet=wet.intersection(z.extra); sh.prepare(wet)
        spans=unary_union([l.buffer(w*.55+1) for l,w,_,_ in roads if wet.intersects(l)])
        earth=earth.difference(wet.difference(spans))
    if earth.is_empty:raise ValueError(z.name+' land')
    print(z.name,'land/water',[(round(area,2),count)for area,count,_ in sizes if area>.01],'roads',len(roads),'trees',len(trees),'parks',len(greens),'roofs',len(buildings),flush=True)
    d=dict(roads=roads,foot=foot,greens=greens,parks=parks,sand=sand,earth=earth,trees=trees,bus=bus,signals=signals,buildings=buildings,poi=poi)
    pickle.dump(d,(work/(z.name+'.geo')).open('wb'))
    return d
if __name__=='__main__':
    split()
    import concurrent.futures as cf
    with cf.ProcessPoolExecutor(max_workers=4) as pool:
        for _ in pool.map(extract,[District(k) for k in places],chunksize=1):pass
