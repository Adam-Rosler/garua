"""Decode a shipped GTEX (mip 0) to PNGs in assets_src/landmarks/cache (used by the Blender previews and sheets).  pngs(path)->{albedo,normal,orm}  (albedo RGBA)"""
import sys,os,hashlib,numpy as np,cv2
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(f'{HERE}/../../..'); sys.path.insert(0,f'{ROOT}/tools/common')
from gbin import read_gbin
import texture2ddecoder as td
C=f'{ROOT}/assets_src/landmarks/cache'
def pngs(p):
    p=os.path.abspath(p); os.makedirs(C,exist_ok=True); k=os.path.relpath(p,f'{ROOT}/public').replace('/','_')[:-5]; o={m:f'{C}/{k}.{m}.png' for m in('albedo','normal','orm')}; mt=os.path.getmtime(p)
    if all(os.path.exists(f) and os.path.getmtime(f)>=mt for f in o.values()): return o
    meta,arr=read_gbin(p)
    for m,f in o.items():
        d=meta['maps'].get(m)
        if d is None: im=np.full((4,4,3),128,np.uint8)
        else:
            w,h=d['width'],d['height']; b=arr[f'{m}.0'].tobytes(); q=np.frombuffer((td.decode_bc5 if 'bc5' in d['format'] else td.decode_bc7)(b,w,h),np.uint8).reshape(h,w,4).copy()
            if m=='normal': x=q[...,2]/127.5-1; y=q[...,1]/127.5-1; z=np.sqrt(np.clip(1-x*x-y*y,0,1)); q[...,0]=np.clip((z+1)*127.5+.5,0,255); q=q[...,:3]
            elif m=='orm': q=q[...,:3]
            im=q
        cv2.imwrite(f,im,[cv2.IMWRITE_PNG_COMPRESSION,1])
    return o
if __name__=='__main__':
    for f in sys.argv[1:]: print(pngs(f))
