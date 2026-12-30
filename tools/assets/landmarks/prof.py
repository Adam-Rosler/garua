"""LMPROF: python prof.py <id>  -> triangle count per call site"""
import os,sys,importlib; os.environ['LMPROF']='1'; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
B=importlib.import_module('lm_'+sys.argv[1]).build()
for m in(B.m,B.i): print(m.name,m.tris(1),m.tris(2),m.tris(4)); m.prof(1,int(sys.argv[2]) if len(sys.argv)>2 else 14)
