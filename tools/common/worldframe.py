"""World frame: metres, X=east, Y=up (elevation a.s.l.), Z=south. x = E-E0, z = N0-N (UTM 18S)."""
import json, os, numpy as np
from pyproj import Transformer
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..'))
W=json.load(open(os.path.join(ROOT,'tools/common/world.json')))
E0,N0,TILE=W['E0'],W['N0'],W['tile']; PLAY=W['play']
_f=Transformer.from_crs(4326,W['epsg'],always_xy=True); _b=Transformer.from_crs(W['epsg'],4326,always_xy=True)
def ll2xz(lon,lat):
    e,n=_f.transform(np.asarray(lon,float),np.asarray(lat,float)); return np.asarray(e)-E0, N0-np.asarray(n)
def xz2ll(x,z):
    lon,lat=_b.transform(np.asarray(x,float)+E0,N0-np.asarray(z,float)); return lon,lat
def tile_of(x,z): return int(np.floor(x/TILE)),int(np.floor(z/TILE))
def osm_geom(e):
    """OSM element geometry -> (n,2) array of world x,z"""
    g=e['geometry']; x,z=ll2xz([p['lon'] for p in g],[p['lat'] for p in g]); return np.stack([x,z],1)
def path(*a): return os.path.join(ROOT,*a)
