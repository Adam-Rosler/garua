#!/usr/bin/env python3
"""Bake the measured park sites after ground and props.

    tools/.venv/bin/python tools/world/parks.py

The output is independent of the city's shared landmark and prop packs. Each
tile is a regular three-level landmark model plus a single optional walk mesh.
The sparse index is published last. No street or aerial photographs are read.
"""
import sys
sys.dont_write_bytecode=True
import os
for key in ('OPENBLAS_NUM_THREADS','MKL_NUM_THREADS','OMP_NUM_THREADS'):
    os.environ[key]='1'
from pathlib import Path
from collections import Counter, defaultdict
import gzip
import json
import math
import tempfile
import time

import numpy as np
import shapely
from shapely import Polygon

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'tools/assets/parklandmarks'))
from base import WANTED, SOURCE, DATA, PUBLIC, T
import canopies, gardens, monuments, fixtures, skate, play, restaurant
import export, mats
from gbin import read_gbin, write_gbin

SCHEMA=1
TILE=128
MODELS=PUBLIC/'models/parks'
INDEX=PUBLIC/'data/parks/index.gbin'


def build():
    yield from gardens.figures()
    yield from gardens.grau_beds()
    yield from canopies.build()
    yield from monuments.build()
    yield from fixtures.build()
    yield play.playground()
    yield from skate.build()
    yield restaurant.restaurant()


class PropIndex:
    """An exact, non-persistent suppression list for stand-ins under the new sites."""
    def __init__(self):
        m,a=read_gbin(DATA/'stream/props.gbin')
        self.types=m['types']
        self.data=a
        self.build=m['build']
        self.spatial=shapely.STRtree(shapely.points(a['x'],a['z']))
        self.indices=set()

    def kind(self,i):
        return self.types[self.data['type'][i]]

    def matches(self,site):
        result=set()
        for poly,kinds in site.replaces:
            for i in self.spatial.query(poly,predicate='intersects'):
                if any(k in self.kind(i) for k in kinds):
                    result.add(int(i))
        self.indices.update(result)
        return sorted(result)

    def records(self):
        a=self.data
        return [[i,self.kind(i),round(float(a['x'][i]),4),round(float(a['z'][i]),4)]
                for i in sorted(self.indices)]


class Cover:
    """Rasterise only bed or deck footprints. A long hedge's hull is for
    finding duplicate props and must never suppress unrelated lawn."""
    def __init__(self):
        self.tiles=defaultdict(lambda:np.zeros((512,512),bool))

    def add(self,site):
        areas=[poly.buffer(.21) for poly,kinds in site.replaces if 'geranium_bed' in kinds]
        areas.extend(Polygon(c['poly']) for c in site.cuts)
        for area in areas:
            if area.is_empty:continue
            x0,z0,x1,z1=np.array(area.bounds)*4
            shapely.prepare(area)
            for tx in range(math.floor(x0/512),math.floor(x1/512)+1):
                for tz in range(math.floor(z0/512),math.floor(z1/512)+1):
                    a=max(0,math.floor(x0)-512*tx); b=min(512,math.ceil(x1)-512*tx)
                    c=max(0,math.floor(z0)-512*tz); d=min(512,math.ceil(z1)-512*tz)
                    x=(np.arange(a,b)+.5)/4+TILE*tx
                    z=(np.arange(c,d)+.5)/4+TILE*tz
                    self.tiles[tx,tz][c:d,a:b]|=shapely.contains_xy(area,x[None,:],z[:,None])

    def encode(self):
        tiles=[];runs=[]
        for (tx,tz),mask in sorted(self.tiles.items()):
            edges=np.flatnonzero(np.diff(np.r_[False,mask.ravel(),False]))
            if not len(edges):continue
            tiles.append([tx,tz,len(runs),len(runs)+len(edges)])
            runs.extend(edges)
        return tiles,np.asarray(runs,np.uint32)


def consolidate(m):
    # The author's kit intentionally keeps hundreds of individual details
    # editable. Merge equal LOD/material groups before tracing ambient light.
    groups=defaultdict(list)
    for q in m.parts:
        groups[(q['mat'],q['lod'],q['node'])].append(q)
    m.parts=[]
    for (material,lod,node),parts in groups.items():
        path=mats.gmdl(mats.get(material))['set']
        if path and not (PUBLIC/path).is_file():
            raise ValueError(f'{m.name}: missing {path} for {material}')
        data={k:np.concatenate([p[k] for p in parts]) for k in ['p','n','uv','c']}
        for k,v in data.items():
            if not np.isfinite(v).all(): raise ValueError(f'{m.name}: nonfinite {k} in {material}')
        p=data['p']
        offset=np.cumsum([0]+[len(q['p']) for q in parts])
        tri=np.concatenate([q['i']+j for q,j in zip(parts,offset)])
        a,b,c=p[tri].transpose((1,0,2))
        cross=np.cross(b-a,c-a)
        keep=np.linalg.norm(cross,axis=1)>1.e-8
        tri=tri[keep]
        if not len(tri):continue
        # Closed sweeps can have a zero normal on a doubly collapsed corner.
        # Repair the few such normals using incident triangle area.
        N=data['n']
        zero=np.linalg.norm(N,axis=1)<.01
        if zero.any():
            incident=np.zeros_like(N)
            for j in range(3):
                np.add.at(incident,tri[:,j],cross[keep])
            N[zero]=incident[zero]/np.maximum(1e-12,np.linalg.norm(incident[zero],axis=1,keepdims=True))
            N[np.linalg.norm(N,axis=1)<.01]=[0.,1.,0.]
        m.parts.append(dict(mat=material,lod=lod,node=node,i=tri,**data))


def measure(m,matches):
    p=np.concatenate([q['p'] for q in m.parts if q['lod']&1])
    local=p@T(yaw=m.yaw)[:3,:3]
    if np.abs(p[:,[0,2]]).max()>48:
        raise ValueError(f'{m.name}: geometry exceeds the park streaming margin')
    bounds=np.array([p.min(0),p.max(0)])+[m.x,m.y,m.z]
    return dict(name=m.request,site=m.name,place=m.record['place'],index=m.number,
        origin=[round(v,4) for v in (m.x,m.y,m.z)],yaw=round(float(m.yaw),6),
        bounds=np.round(bounds,4).tolist(),span=np.round(np.ptp(local,axis=0),4).tolist(),
        top=round(float(p[:,1].max()),4),outline=m.outline,measure=m.counts,
        walkFaces=sum(len(i) for _,_,i in m.walk),lights=len(m.lights),replaced=matches)


def cold_grid(m,cut):
    """A small spawn-height fallback until the matching collision is resident.

    Sample walkable faces every 25 cm. Millimetres above the cut plane compress
    well even on the pitched decks. The threshold matches floorIndex in JS.
    """
    x0,z0,x1,z1=Polygon(cut['poly']).bounds
    step=.25
    x0=math.floor(x0/step)*step
    z0=math.floor(z0/step)*step
    nx=math.ceil((x1-x0)/step)+1
    nz=math.ceil((z1-z0)/step)+1
    cut.update(x0=x0,z0=z0,step=step,nx=nx,nz=nz)
    x,z=np.meshgrid(x0+step*np.arange(nx)-m.x,z0+step*np.arange(nz)-m.z)
    x,z=x.ravel(),z.ravel()
    faces=np.concatenate([p[np.asarray(i).reshape(-1,3)] for _,p,i in m.walk])
    a,b,c=faces.transpose(1,0,2)
    normals=np.cross(b-a,c-a)
    size=np.linalg.norm(normals,axis=1)
    keep=(size>1e-9)&(normals[:,1]>=size*.5)
    tree=shapely.STRtree(shapely.polygons(faces[keep][:,:,[0,2]]))
    k,j=tree.query(shapely.points(x,z),predicate='intersects')
    n=normals[keep][j]
    p=a[keep][j]
    dy=x*cut['dx']+z*cut['dz']
    y=p[:,1]-((x[k]-p[:,0])*n[:,0]+(z[k]-p[:,2])*n[:,2])/n[:,1]-dy[k]
    ok=y<=cut['top']-m.y
    h=np.full(len(x),-np.inf)
    np.maximum.at(h,k[ok],y[ok])
    # Steep bowl walls are intentionally absent from the game's floor index.
    # A cold spawn above one should start at rim height, never under the deck.
    h[~np.isfinite(h)]=0
    return np.rint((h+m.y-cut['base'])*1000).astype(np.int16)


def tile_space(m,tx,tz):
    delta=np.array([m.x-tx*TILE,m.y,m.z-tz*TILE])
    for q in m.parts:
        q['p']=q['p']+delta
    m.walk=[(s,p+delta,i) for s,p,i in m.walk]


def options(m):
    # Hand-built reductions retain silhouettes for plants and surveyed banks.
    # The other two levels also discard small internal edges and hidden faces.
    mid=(.55,.014) if m.reduce and m.tris(2)>335 else None
    far=(.265,.05) if m.reduce and m.tris(4)>163 else None
    if m.request in ('skatepark_reiche','bmx_start_gate'):
        mid=far=None
    return dict(lods=((1,None),(2,mid),(4,far)),maxd=(*m.dist,None))


def compress(path):
    data=gzip.compress(path.read_bytes(),compresslevel=6,mtime=0)
    path.write_bytes(data)
    return len(data)


def clean_indices(header,arr):
    """Discard tiny faces collapsed by the final float32 weld or simplifier."""
    points=arr['pos'].reshape(-1,3)
    indices=[]
    offset=0
    for model in header['models']:
        for lod in model['lods']:
            start=offset
            groups=[]
            for g in lod['prims']:
                j=g['firstIndex']
                local=arr['idx'][j:j+g['indexCount']].reshape(-1,3)
                a,b,c=points[local+g['baseVertex']].transpose(1,0,2)
                keep=np.linalg.norm(np.cross(b-a,c-a),axis=1)>1.e-8
                if not keep.any():continue
                idx=local[keep].ravel()
                g.update(firstIndex=offset,indexCount=len(idx))
                groups.append(g)
                indices.append(idx)
                offset+=len(idx)
            lod.update(prims=groups,tris=(offset-start)//3)
    arr['idx']=np.concatenate(indices)


def write_tile(temp,key,models,recs,materials,lookup):
    tx,tz=key
    name=f'{tx}_{tz}'
    path=temp/f'{name}.gmdl'
    walk=temp/f'{name}_walk.gmdl'
    export.write(path,[(m,options(m)) for m in models])
    collision=export.write_walk(walk,models,'park_'+name)
    header,arr=read_gbin(path)
    clean_indices(header,arr)
    for m,model in zip(models,header['models'],strict=True):
        assert m.name==model['name']
        counts=[lod['tris'] for lod in model['lods']]
        if not (len(counts)==3 and min(counts)>0 and max(counts)<150000):
            raise ValueError(f'{m.name}: bad triangle budget {counts}')
        recs[m.name]['triangles']=counts
        recs[m.name]['tile']=name
    ids=[]
    for mat in header['materials']:
        signature=json.dumps(mat,sort_keys=True)
        if signature not in lookup:
            lookup[signature]=len(materials)
            materials.append(mat)
        ids.append(lookup[signature])
    # The mesh shader squares packed RGB and reads linear AO from alpha.
    rgba=arr['col'].reshape(-1,4).copy()
    rgba[:,:3]=np.rint(np.sqrt(rgba[:,:3].astype(float)*255.))
    arr['col']=rgba
    write_gbin(path,header,arr)
    size=compress(path)
    if collision:size+=compress(walk)
    views=[recs[m.name]['bounds'] for m in models]
    lo=np.min(views,axis=(0,1));hi=np.max(views,axis=(0,1))
    rec=dict(tx=tx,tz=tz,box=[lo[0],lo[2],hi[0],hi[2]],
        model='models/parks/'+path.name,materials=ids,
        walk='models/parks/'+walk.name if collision else None,
        lights=[r for m in models for r in m.lights],signs=[s for m in models for s in m.signs])
    print(f'  {name:9} {len(models):2} sites  {size/1e6:6.2f} MB  {collision["tris"] if collision else 0:6} walk',flush=True)
    return rec,size,collision['tris'] if collision else 0


def publish(src,dst):
    dst.parent.mkdir(exist_ok=True,parents=True)
    if dst.exists() and dst.read_bytes()==src.read_bytes():
        return
    os.replace(src,dst)


def main():
    started=time.monotonic()
    SOURCE.mkdir(parents=True,exist_ok=True)
    export.BUILD=str(SOURCE)
    props=PropIndex()
    cover=Cover()
    groups=defaultdict(list)
    recs={}
    cuts=[];heights={}
    for m in build():
        if m.name in recs:raise ValueError(f'duplicate site {m.name}')
        consolidate(m)
        matches=props.matches(m)
        cover.add(m)
        recs[m.name]=measure(m,matches)
        if m.shade:export.shade([m],rays=16,dist=3.25,dirt=.73)
        key=(math.floor(m.x/TILE),math.floor(m.z/TILE))
        for cut in m.cuts:
            cut['top']=round(m.y+cut.pop('ceiling'),4)
            heights['grade'+str(len(cuts))]=cold_grid(m,cut)
            cuts.append(cut)
        tile_space(m,*key)
        groups[key].append(m)
        if len(recs)%10==0 or m.tris(1)>32500:
            print(f'  {len(recs):2}  {m.name:35}  {m.tris(1):6} triangles',flush=True)
    missing=set(WANTED)-{r['name'] for r in recs.values()}
    if missing:raise ValueError(f'unbuilt names {sorted(missing)}')
    print('Writing spatial packs',flush=True)
    tiles=[];materials=[];lookup={};size=0;walk=0
    with tempfile.TemporaryDirectory(dir=SOURCE) as tmp:
        temp=Path(tmp)
        for key,models in sorted(groups.items()):
            tile,n,w=write_tile(temp,key,models,recs,materials,lookup)
            size+=n
            walk+=w
            tiles.append(tile)
        replaced=props.records()
        spans,heights['cover']=cover.encode()
        meta=dict(v=SCHEMA,tiles=tiles,materials=materials,cuts=cuts,cover=spans,
                  replaced=replaced,propBuild=props.build)
        index=temp/'index.gbin'
        write_gbin(index,meta,heights)
        size+=compress(index)
        triangles=np.sum([r['triangles'] for r in recs.values()],axis=0).tolist()
        totals=dict(coverTiles=len(spans),coverRuns=len(heights['cover'])//2,requests=len(WANTED),locations=sum(len(q['where']) for q in WANTED.values()),
                    sites=len(recs),tiles=len(tiles),walk=walk,triangles=triangles,
                    materials=len(materials),bytes=size,lights=sum(len(t['lights']) for t in tiles),
                    replaced=dict(Counter(r[1] for r in replaced)))
        measurement=temp/'measurements.json'
        measurement.write_text(json.dumps(dict(schema=SCHEMA,propBuild=props.build,totals=totals,
            sites=list(recs.values())),ensure_ascii=False,indent=1,allow_nan=False)+'\n')
        for path in sorted(temp.glob('*.gmdl')):
            publish(path,MODELS/path.name)
        publish(measurement,SOURCE/measurement.name)
        publish(index,INDEX)
        print(f'{time.monotonic()-started:.1f}s',totals,flush=True)


if __name__=='__main__':
    main()
