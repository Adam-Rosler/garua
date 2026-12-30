"""Rocketbox source IO: builds + runs fbxdump (ufbx), returns numpy dictionaries. All source data is cached in assets_src/chars/cache."""
import os, subprocess, struct, numpy as np, hashlib
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../../..'))
SRC=os.path.join(ROOT,'assets_src/chars'); RB=os.path.join(SRC,'rb'); CACHE=os.path.join(SRC,'cache'); BIN=os.path.join(SRC,'bin/fbxdump')
HERE=os.path.dirname(os.path.abspath(__file__))
def build():
    c=os.path.join(HERE,'fbxdump.c'); u=os.path.join(SRC,'ufbx')
    if not os.path.exists(os.path.join(u,'ufbx.c')):
        import urllib.request; os.makedirs(u,exist_ok=True)
        for f in('ufbx.h','ufbx.c','LICENSE'):
            r=urllib.request.Request('https://raw.githubusercontent.com/ufbx/ufbx/v0.18.0/'+f,headers={'User-Agent':'asset-fetch/1.0'}); open(os.path.join(u,f),'wb').write(urllib.request.urlopen(r).read())
    if not os.path.exists(BIN) or os.path.getmtime(BIN)<os.path.getmtime(c):
        os.makedirs(os.path.dirname(BIN),exist_ok=True); o=os.path.join(SRC,'bin/ufbx.o')
        if not os.path.exists(o): subprocess.check_call(['cc','-O2','-c','-o',o,os.path.join(u,'ufbx.c')])
        subprocess.check_call(['cc','-O2','-I',u,'-o',BIN,c,o,'-lm'])
def read(path):
    d=open(path,'rb').read(); i=0; out={}
    while i<len(d):
        nm=d[i:i+48].split(b'\0')[0].decode(); ty=chr(d[i+48]); h=struct.unpack('<5I',d[i+49:i+69]); i+=69; dims=h[1:1+h[0]]; n=int(np.prod(dims)) if h[0] else 0
        if ty=='B': out[nm]=d[i:i+n].decode('utf8','replace'); i+=n
        else: out[nm]=np.frombuffer(d,'<f4' if ty=='f' else '<i4',n,i).reshape(dims).copy(); i+=n*4
    return out
def dump(kind,fbx,fps=30,cache=True):
    build(); os.makedirs(CACHE,exist_ok=True); c=os.path.join(CACHE,f'{kind}_{hashlib.md5((os.path.abspath(fbx)+str(fps)).encode()).hexdigest()[:16]}.bin')
    if not cache or not os.path.exists(c) or os.path.getmtime(c)<max(os.path.getmtime(fbx),os.path.getmtime(BIN)):
        subprocess.check_call([BIN,kind,fbx,c+f'.{os.getpid()}',str(fps)]); os.replace(c+f'.{os.getpid()}',c)
    r=read(c); r['names']=r['node_names'].split('\n')[:-1]; return r
