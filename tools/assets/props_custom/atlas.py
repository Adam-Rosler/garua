"""Render every artwork atlas (modules art_*.py) with headless Chromium and encode a_<name>.gtex (1024).
usage: atlas.py [atlas names...] ; layout JSON in assets_src/props_custom/atlas/<name>.json {size,items:{key:[u0,v0,u1,v1]}}"""
import sys, os, json, glob, importlib, subprocess, numpy as np, cv2
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[HERE,HERE+'/../../common']
import fetch, gtex, artkit; from maketex import noise, nrm_from_h, u8, OUT, PNG
A=fetch.SRC+'/atlas'
def pack(items,S,pad=3):
    """skyline packer; returns positions or None"""
    sky=[(0,0,S)]; pos={}
    for it in sorted(items,key=lambda i:(-i['h'],-i['w'])):
        w,h=it['w']+2*pad,it['h']+2*pad; best=None
        for i,(x,y,_) in enumerate(sky):
            if x+w>S: continue
            t=y; xx=x; j=i
            while j<len(sky) and sky[j][0]<x+w: t=max(t,sky[j][1]); j+=1
            if t+h<=S and (best is None or (t+h,x)<best[:2]): best=(t+h,x,t)
        if best is None: return None,it['key']
        _,x,y=best; pos[it['key']]=(x+pad,y+pad); n=[]
        for a,b,c in sky:
            e=a+c
            if e<=x or a>=x+w: n.append((a,b,c)); continue
            if a<x: n.append((a,b,x-a))
            if e>x+w: n.append((x+w,b,e-x-w))
        n.append((x,y+h,w)); n.sort(); m=[]
        for q in n:
            if m and m[-1][1]==q[1] and m[-1][0]+m[-1][2]==q[0]: m[-1]=(m[-1][0],m[-1][1],m[-1][2]+q[2])
            else: m.append(q)
        sky=m
    return pos,max(y+h for (x,y),h in ((pos[i['key']],i['h']) for i in items))
def main(names):
    for f in sorted(glob.glob(HERE+'/art_*.py')): importlib.import_module(os.path.basename(f)[:-3])
    names=names or list(artkit.ATL); jobs=[]; S=1024; P={}
    for n in names:
        its=artkit.ATL[n]; k=1.9 if n not in('a_street',) else 1.0
        while True:
            pos,info=pack([dict(i,w=int(i['w']*k),h=int(i['h']*k)) for i in its],S)
            if pos is not None: break
            k*=.975
        P[n]=(pos,k); css=open(fetch.SRC+'/fonts/fonts.css').read()
        def page(field): return f"<html><head><style>{css} body{{margin:0;background:#808080}}</style></head><body><svg xmlns='http://www.w3.org/2000/svg' width='{S}' height='{S}'>"+''.join(f"<svg x='{pos[i['key']][0]}' y='{pos[i['key']][1]}' width='{int(i['w']*k)}' height='{int(i['h']*k)}' viewBox='0 0 {i['w']} {i['h']}' preserveAspectRatio='none' overflow='hidden'>{i[field] or ''}</svg>" for i in its)+"</svg></body></html>"
        open(f'{A}/{n}.html','w').write(page('svg')); jobs.append(dict(html=f'{A}/{n}.html',out=f'{A}/{n}.png',size=S))
        if any(i['relief'] for i in its): open(f'{A}/{n}_h.html','w').write(page('relief')); jobs.append(dict(html=f'{A}/{n}_h.html',out=f'{A}/{n}_h.png',size=S))
        print(n,len(its),'items, scale',round(k,3),'filled to',info)
    json.dump(jobs,open(A+'/jobs.json','w')); subprocess.run(['node',HERE+'/shot.mjs',A+'/jobs.json'],check=True,cwd=fetch.ROOT)
    for n in names:
        pos,k=P[n]; its=artkit.ATL[n]; a=cv2.imread(f'{A}/{n}.png')[...,::-1]; lin=gtex._S[a]; lin=cv2.resize(lin,(S,S),interpolation=cv2.INTER_AREA); H=None
        if os.path.exists(f'{A}/{n}_h.png') and any(i['relief'] for i in its): H=cv2.cvtColor(cv2.resize(cv2.imread(f'{A}/{n}_h.png'),(S,S),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2GRAY).astype(np.float32)/255
        N=np.dstack([np.zeros((S,S,2)),np.ones((S,S))]); O=np.zeros((S,S,4),np.float32); O[...,0]=1; O[...,3]=.5; O[...,1]=.55; items={}; fine=noise(S,1.2,5,4)*.02; big=noise(S,20,120,9)*.03
        for i in its:
            x,y=pos[i['key']]; w,h=int(i['w']*k),int(i['h']*k); e=np.s_[y:y+h,x:x+w]; O[e][...,1]=np.clip(i['rough']+(fine+big)[e]*i['noise'],.04,1); O[e][...,2]=i['metal']; lin[e]*=(1+(fine*.35)[e]*i['noise'])[...,None]; items[i['key']]=[round(v/S,6) for v in(x+.5,y+.5,x+w-.5,y+h-.5)]
            if i['relief']: q=H[e]; N[e]=nrm_from_h(np.pad(q,1,mode='edge')*(14 if i['relief'] else 0),.35)[1:-1,1:-1]; O[e][...,3]=q; b=cv2.GaussianBlur(q,(0,0),3); O[e][...,0]=np.clip(1-(b-q)*1.6,.35,1)
            for M in(lin,N,O):   # bleed
                p=3; M[y-p:y,x:x+w]=M[y:y+1,x:x+w]; M[y+h:y+h+p,x:x+w]=M[y+h-1:y+h,x:x+w]; M[y-p:y+h+p,x-p:x]=M[y-p:y+h+p,x:x+1]; M[y-p:y+h+p,x+w:x+w+p]=M[y-p:y+h+p,x+w-1:x+w]
        lin=np.clip(lin,.004,.90) if n!='a_screens' else np.clip(lin,0,1); alb=np.concatenate([gtex._enc(lin.astype(np.float32)),np.full((S,S,1),255,np.uint8)],2); n8=u8((N+1)/2); o8=u8(O); o8=cv2.resize(o8,(512,512),interpolation=cv2.INTER_AREA)
        if H is None: n8=n8[:16,:16]*0+np.array([128,128,255],np.uint8)
        gtex.save_map(f'{OUT}/{n}.gtex',{'albedo':(alb,'srgb'),'normal':(n8,'normal'),'orm':(o8,'linear')},{'avgAlbedo':[round(float(v),4) for v in lin.reshape(-1,3).mean(0)],'avgRough':round(float(o8[...,1].mean()/255),3),'items':items})
        cv2.imwrite(f'{PNG}/{n}_a.png',alb[...,[2,1,0,3]]); cv2.imwrite(f'{PNG}/{n}_n.png',n8[...,::-1]); cv2.imwrite(f'{PNG}/{n}_o.png',o8[...,[2,1,0,3]]); json.dump(dict(size=S,items=items),open(f'{A}/{n}.json','w'))
if __name__=='__main__': main(sys.argv[1:])
