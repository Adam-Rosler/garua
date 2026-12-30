"""Batch GTEX set builder. stdin JSON: [{"out":..,"albedo":path|null,"normal":..,"orm":..,"opacity":bool,"size":1024,"base":[r,g,b],"rough":f,"metal":f,"cut":0.5}]  (parallel, 8 procs)"""
import sys, json, os, concurrent.futures as cf
sys.path.insert(0,os.path.dirname(__file__))
def one(j):
    import numpy as np, gtex
    kw=dict(size=j.get('size',1024),orm_size=j.get('orm_size') or max(4,j.get('size',1024)//2),cut=j.get('cut',0.5))
    if j.get('albedo'):
        a=gtex.load(j['albedo'],None,4); kw['albedo']=a[...,:3]
        if j.get('opacity'): kw['opacity']=a[...,3]
    else: kw['albedo']=np.full((8,8,3),255,np.uint8); kw['size']=8; kw['orm_size']=8
    if j.get('normal'): kw['normal']=j['normal']; kw['size']=max(kw['size'],j.get('size',1024))
    if j.get('orm'): kw['orm']=j['orm']; kw['orm_size']=max(kw['orm_size'],8)
    else: kw['rough']=1.0; kw['metal']=1.0   # factors live in the material record
    return j['out'],gtex.make_set(j['out'],**kw)
if __name__=='__main__':
    jobs=json.load(sys.stdin)
    with cf.ProcessPoolExecutor(8) as ex:
        for o,n in ex.map(one,jobs): print(json.dumps({'out':o,'bytes':n}),flush=True)
