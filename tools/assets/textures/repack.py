"""Rewrite existing world/decal GTEX files with their arrays ordered smallest mip first (no re-encoding).  repack.py"""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from txlib import *
import glob
from gbin import read_gbin,write_gbin
n=0
for p in sorted(glob.glob(f'{ROOT}/public/tex/world/*.gtex')+glob.glob(f'{ROOT}/public/tex/decals/*.gtex')):
    m,a=read_gbin(p); t=tail_first(m['maps'],a)
    if list(t)==list(a): continue
    write_gbin(p+'.tmp',m,{k:v.copy() for k,v in t.items()}); q,b=read_gbin(p+'.tmp'); assert q==m and set(b)==set(a) and all(np.array_equal(a[k],b[k]) for k in a),p; os.replace(p+'.tmp',p); n+=1
print('repacked',n)
