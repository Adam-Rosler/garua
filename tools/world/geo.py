"""Shared samplers for the scenery outside the play box (inputs of fetch.py)."""
import os, sys, glob, json, math, pickle, numpy as np
from PIL import Image
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,os.path.join(HERE,'../common'))
from worldframe import path, ll2xz, xz2ll
from scipy import ndimage as ndi
A=path('assets_src/world'); TILES=(-3712.,-2688.,3712.,2688.)      # rectangle covered by public/data/ground tiles
class Mosaic:
    """web-mercator tile mosaic sampled at world x,z"""
    def __init__(s,kind,z,dec):
        fs=glob.glob(f'{A}/{kind}_{z}/*.*'); xy=[tuple(map(int,os.path.splitext(os.path.basename(f))[0].split('_'))) for f in fs]; s.z=z
        s.x0=min(x for x,y in xy); s.y0=min(y for x,y in xy); nx=max(x for x,y in xy)-s.x0+1; ny=max(y for x,y in xy)-s.y0+1; M=None
        for f,(x,y) in zip(fs,xy):
            a=dec(np.asarray(Image.open(f).convert('RGB')))
            if M is None: M=np.zeros((ny*256,nx*256)+a.shape[2:],np.float32)
            M[(y-s.y0)*256:(y-s.y0+1)*256,(x-s.x0)*256:(x-s.x0+1)*256]=a
        s.a=M
    def px(s,x,z):
        sh=np.shape(x); lo,la=xz2ll(np.ravel(x),np.ravel(z)); N=256*2**s.z; u=(np.asarray(lo)+180)/360*N-s.x0*256-.5; v=(1-np.arcsinh(np.tan(np.radians(la)))/np.pi)/2*N-s.y0*256-.5
        return u.reshape(sh),v.reshape(sh)
    def __call__(s,x,z,order=1,arr=None):
        u,v=s.px(x,z); a=s.a if arr is None else arr
        if a.ndim==2: return ndi.map_coordinates(a,[v,u],order=order,mode='nearest')
        return np.stack([ndi.map_coordinates(a[...,k],[v,u],order=order,mode='nearest') for k in range(a.shape[2])],-1)
terr=lambda a:a[...,0].astype(np.float32)*256+a[...,1]+a[...,2].astype(np.float32)/256-32768
_L=np.where(np.arange(256)/255<=.04045,np.arange(256)/255/12.92,((np.arange(256)/255+.055)/1.055)**2.4).astype(np.float32)
lin=lambda a:_L[a]
def srgb(l): return np.clip(np.where(l<=.0031308,l*12.92,1.055*np.power(np.maximum(l,1e-9),1/2.4)-.055)*255+.5,0,255).astype(np.uint8)
def dtm():
    d=np.load(path('geo/build/dtm.npz')); return d['h'].astype(np.float32),float(d['x0']),float(d['z0']),float(d['step'])
def grid(x0,z0,step,n,m=None): return np.meshgrid(x0+np.arange(n)*step,z0+np.arange(m or n)*step)
def landmask(X,Z,step):
    """bool raster (cell centres X,Z regular grid) of land from the OSM coastline, plus polygons"""
    import cv2; from shapely.geometry import LineString, box; from shapely.ops import unary_union, polygonize
    B=box(-36000,-44000,44000,50000); ls=[]
    for e in json.load(open(f'{A}/coast.json'))['elements']:
        if 'geometry' in e: x,z=ll2xz([p['lon'] for p in e['geometry']],[p['lat'] for p in e['geometry']]); ls.append(LineString(np.stack([x,z],1)))
    U=unary_union([l.intersection(B) for l in ls]+[B.exterior]); x0,z0=X[0,0],Z[0,0]; m=np.zeros(X.shape,np.uint8); return U,list(polygonize(U)),x0,z0,m
