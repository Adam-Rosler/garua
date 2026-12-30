"""Void-and-cluster blue noise, 4 decorrelated 128x128 channels -> public/tex/noise.bin (rgba8)."""
import numpy as np, os, sys
from concurrent.futures import ProcessPoolExecutor
N=128
def one(seed):
    rng=np.random.default_rng(seed); s=1.9; ax=np.minimum(np.arange(N),N-np.arange(N)); g=np.exp(-(ax[:,None]**2+ax[None,:]**2)/(2*s*s)).astype(np.float64)
    big=np.tile(g,(2,2)); k=lambda y,x: big[N-y:2*N-y,N-x:2*N-x]
    n1=N*N//10; b=np.zeros((N,N),bool); b.flat[rng.permutation(N*N)[:n1]]=True; E=np.zeros((N,N)); 
    for y,x in zip(*np.nonzero(b)): E+=k(y,x)
    while True:
        t=np.where(b,E,-1e9); a=np.unravel_index(t.argmax(),t.shape); b[a]=False; E-=k(*a); v=np.where(b,1e9,E); c=np.unravel_index(v.argmin(),v.shape); b[c]=True; E+=k(*c)
        if a==c: break
    r=np.zeros((N,N),int); p=b.copy(); e=E.copy()
    for i in range(n1-1,-1,-1): t=np.where(p,e,-1e9); a=np.unravel_index(t.argmax(),t.shape); p[a]=False; e-=k(*a); r[a]=i
    p=b.copy(); e=E.copy()
    for i in range(n1,N*N): v=np.where(p,1e9,e); a=np.unravel_index(v.argmin(),v.shape); p[a]=True; e+=k(*a); r[a]=i
    return (r*256//(N*N)).astype(np.uint8)
if __name__=='__main__':
    with ProcessPoolExecutor(4) as ex: ch=list(ex.map(one,[1,2,3,4]))
    a=np.stack(ch,-1); os.makedirs('public/tex',exist_ok=True); a.tofile('public/tex/noise.bin'); print(a.shape,a.mean(),[round(float(np.corrcoef(a[...,0].ravel(),np.roll(a[...,0],1,0).ravel())[0,1]),3)])
