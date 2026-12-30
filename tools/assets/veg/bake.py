"""Bakes leaf atlases.   python bake.py [id ...] [--sheet dir]   (no ids = all)"""
import sys, gpu
import atlases, atlases_small
from atlases import ATLAS; from atlas import sheet
if __name__=='__main__':
    ar=sys.argv[1:]; out=None
    if '--sheet' in ar: i=ar.index('--sheet'); out=ar[i+1]; ar=ar[:i]+ar[i+2:]
    if out: [(ATLAS[i](),sheet(i,f'{out}/atlas_{i}.jpg')) for i in ar or list(ATLAS)]
    else: gpu.guard(ar or list(ATLAS),lambda i:ATLAS[i]())
