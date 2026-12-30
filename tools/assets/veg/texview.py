"""Decode a shipped GTEX with an independent decoder (texture2ddecoder) and save maps side by side.  python texview.py out.jpg set.gtex [mip] [--alpha]"""
import sys, os, numpy as np
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','common')); from gbin import read_gbin
import texture2ddecoder as T
from PIL import Image
def decode(path,name,mip=0):
    meta,arr=read_gbin(path); m=meta['maps'][name]; w=max(4,m['width']>>mip); h=max(4,m['height']>>mip); b=arr[f'{name}.{mip}'].tobytes(); f=m['format']
    a=np.frombuffer((T.decode_bc7 if 'bc7' in f else T.decode_bc5)(b,w,h),np.uint8).reshape(h,w,4)[...,[2,1,0,3]].copy()
    if 'bc5' in f: xy=a[...,:2]/127.5-1; a[...,2]=(np.sqrt(np.clip(1-(xy**2).sum(-1),0,1))*127.5+127.5).astype(np.uint8); a[...,3]=255
    return a
if __name__=='__main__':
    out,f=sys.argv[1:3]; mip=int(sys.argv[3]) if len(sys.argv)>3 and sys.argv[3].isdigit() else 0; A=decode(f,'albedo',mip); h=A.shape[0]; bg=np.array([140,170,200]); c=(A[...,:3]*(A[...,3:]/255.)+bg*(1-A[...,3:]/255.)).astype(np.uint8); L=[c]
    if '--alpha' in sys.argv: L.append(np.repeat(((A[...,3:]>127)*255).astype(np.uint8),3,2)); L.append(A[...,:3])
    for n in('normal','orm'):
        q=decode(f,n,mip); L.append(np.asarray(Image.fromarray(q[...,:3]).resize((h,h),Image.NEAREST)))
    Image.fromarray(np.concatenate(L,1)).save(out,quality=92)
