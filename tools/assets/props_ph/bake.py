#!/usr/bin/env python
"""Own texture atlases baked from the Poly Haven sources by dense surface sampling (used by the far LODs of the market crates).
bake.py [fruta] [crate_lod] [shells]  -> assets_src/props_ph/_art/{fruta,crate_lod,shells}_*.png + fruta.npz (radial shapes) + shells.json (outlines)"""
import sys, os, math, numpy as np, cv2
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import core as K
ART=K.SRC+'/_art'
def img(path,size=2048): a=cv2.imread(path,cv2.IMREAD_UNCHANGED); a=(a/257).astype(np.uint8) if a.dtype==np.uint16 else a; a=np.repeat(a[...,None],3,2) if a.ndim==2 else a[...,:3][...,::-1]; return a if a.shape[0]==size else cv2.resize(a,(size,size),interpolation=cv2.INTER_AREA)
def sample(p,n,seed=1):
    """points, normals, uv on a part"""
    t=p.pos[p.idx]; A=np.linalg.norm(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]),axis=1); r=np.random.default_rng(seed); k=r.choice(len(t),n,p=A/A.sum()); u,v=r.random(n),r.random(n); f=u+v>1; u[f],v[f]=1-u[f],1-v[f]; w=np.stack([1-u-v,u,v],1)[...,None]; return (p.pos[p.idx[k]]*w).sum(1),(p.nrm[p.idx[k]]*w).sum(1),(p.uv[p.idx[k]]*w).sum(1)
def look(im,uv): h,w=im.shape[:2]; return im[np.clip((uv[:,1]%1*h).astype(int),0,h-1),np.clip((uv[:,0]%1*w).astype(int),0,w-1)]
def splat(x,y,key,val,w,h):
    """keep the value with the largest key per texel -> image, mask"""
    i=np.clip((y*h).astype(int),0,h-1)*w+np.clip((x*w).astype(int),0,w-1); o=np.lexsort((key,i)); i=i[o]; last=np.r_[i[1:]!=i[:-1],True]; out=np.zeros((h*w,val.shape[1]),np.float32); m=np.zeros(h*w,bool); out[i[last]]=val[o][last]; m[i[last]]=True; return out.reshape(h,w,-1),m.reshape(h,w)
def fill(im,m):
    if m.all(): return im
    d,l=cv2.distanceTransformWithLabels((~m).astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL); lut=np.zeros(l.max()+1,np.int64); lut[l[m]]=np.flatnonzero(m); return im.reshape(-1,im.shape[2])[lut[l]].reshape(im.shape)
def maps(p):
    a,m=p.mat.split('/',1); t=K.srcmats(a)[m]; return img(t['tex']['albedo']),img(t['tex']['arm']) if t['tex'].get('arm') else None,t
SLOT=[(c/3,r*.2,(c+1)/3,(r+1)*.2) for r in range(5) for c in range(3)]   # 3 x 5 equirect patches
KEYS=['apple','lime','lemon','onion','sweet_potato','avocado','pear','kiwi','pomegranate','banana','bun1','bun2','bun3','croissant']
def tube(p):
    """banana as a bent tube: principal axis t, centre line c(t), radius r(t) from one component"""
    v=p.pos; m=v.mean(0); _,_,V=np.linalg.svd(v-m,full_matrices=False); a=V[0]; t=(v-m)@a; lo,hi=t.min(),t.max(); s=(t-lo)/(hi-lo); B=np.linspace(0,1,9); c=np.array([v[np.abs(s-b)<.07].mean(0) for b in B]); return a,m,lo,hi,B,c
def fruta(S=1024):
    import comps as C
    al=np.zeros((S,S,3),np.float32); om=np.zeros((S,S,3),np.float32); om[...]=(1,.5,0); al[...]=.4; sh={}
    for i,k in enumerate(KEYS):
        a,_,s=C.FRUIT[k]; p=K.atom(a,C.FSEL.get(k))[0]; A,ORM,m=maps(p); x0,y0,x1,y1=SLOT[i]; X0,Y0,X1,Y1=int(x0*S)+2,int(y0*S)+2,int(x1*S)-2,int(y1*S)-2; W,H=X1-X0,Y1-Y0
        if k=='banana':
            l=K.components(p); p=K.cut(p,l==0); ax,mm,lo,hi,B,c=tube(p); P,N,U=sample(p,900000); s_=((P-mm)@ax-lo)/(hi-lo); ce=np.stack([np.interp(s_,B,c[:,q]) for q in range(3)],1); d=P-ce; e1=np.cross(ax,[0,1,0]); e1/=np.linalg.norm(e1); e2=np.cross(ax,e1); f=np.arctan2(d@e2,d@e1)/(2*np.pi)+.5; key=np.linalg.norm(d,axis=1); x,y=f,s_
        else:
            lo,hi=K.bbox([p]); ce=(lo+hi)/2; P,N,U=sample(p,1200000); d=P-ce; key=np.linalg.norm(d,axis=1); x=np.arctan2(d[:,0],d[:,2])/(2*np.pi)+.5; y=np.arccos(np.clip(d[:,1]/key,-1,1))/np.pi
            g,mk=splat(x,y,key,(key*s)[:,None],64,32); g=fill(g,mk)[...,0]; sh[k]=cv2.GaussianBlur(np.concatenate([g[:,-8:],g,g[:,:8]],1),(0,0),1.)[:,8:-8]
        c_=look(A,U).astype(np.float32)/255; g,mk=splat(x,y,key,c_,W,H); al[Y0-2:Y1+2,X0-2:X1+2]=cv2.copyMakeBorder(fill(g,mk),2,2,2,2,cv2.BORDER_REPLICATE)
        if ORM is not None: r=look(ORM,U)[:,1:2].astype(np.float32)/255; r=float(r.mean()) if r.mean()>.05 else .42
        else: r=float(m['rough'] or .45)
        om[Y0-2:Y1+2,X0-2:X1+2,1]=r; print(k,W,H,'rough',round(r,2))
    u8=lambda a:(np.clip(a,0,1)*255+.5).astype(np.uint8); cv2.imwrite(f'{ART}/fruta_albedo.png',u8(al)[...,::-1]); cv2.imwrite(f'{ART}/fruta_orm.png',u8(om)[...,::-1]); cv2.imwrite(f'{ART}/fruta_normal.png',np.full((8,8,3),(255,128,128),np.uint8)); np.savez(f'{ART}/fruta.npz',**sh)
def crate_lod(S=512):
    """orthographic views (front, side) of the slotted crate -> masked box for LOD2"""
    import mats, labels
    b=K.atom('plastic_crate_02')[0]; lo,hi=K.bbox([b]); b.pos=b.pos-[(lo[0]+hi[0])/2,lo[1],(lo[2]+hi[2])/2]; w,h,d=hi-lo; A,ORM,m=maps(b); D=dict(albedo=cv2.resize(A,(2048,2048)),normal=None,orm=None,op=None); labels.FIX['plastic_crate_02/plastic_crate_02@gris'](D); A=D['albedo']; op=img(mats.alphafile('plastic_crate_02','plastic_crate_02')); P,N,U=sample(b,5000000); al=np.full((S,S,3),.7,np.float32); al_m=np.zeros((S,S),np.float32); om=np.zeros((S,S,3),np.float32); om[...]=(.9,.55,0)
    for x,z,W,L,y0 in((0,2,w,1,0),(2,0,d,-1,S//2)):
        k=(N[:,z]>.2)&(look(op,U)[:,0]>127); X=(P[k,x]*(1 if L>0 else -1))/W+.5; Y=1-P[k,1]/h; g,mk=splat(X,Y,P[k,z],look(A,U[k]).astype(np.float32)/255,S,S//2); mk=cv2.morphologyEx(mk.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))>0; al[y0:y0+S//2]=fill(g,g.sum(2)>0); al_m[y0:y0+S//2]=cv2.GaussianBlur(mk.astype(np.float32),(0,0),.7)
    u8=lambda a:(np.clip(a,0,1)*255+.5).astype(np.uint8); cv2.imwrite(f'{ART}/crate_lod_albedo.png',u8(al)[...,::-1]); cv2.imwrite(f'{ART}/crate_lod_opacity.png',u8(al_m)); cv2.imwrite(f'{ART}/crate_lod_orm.png',u8(om)[...,::-1]); cv2.imwrite(f'{ART}/crate_lod_normal.png',np.full((8,8,3),(255,128,128),np.uint8)); print('crate_lod coverage',al_m.mean().round(3))
SHELL={'basket_flat':('wicker_basket_01',12,.016,.35,0,.30),'crate_plastic_a':('plastic_crate_01',12,.010,.30,1,.25),'crate_plastic_c':('plastic_crate_03',4,.006,.30,2,.12)}      # name -> asset, outline corners, rim width m, max depth of the wall that counts as its surface (share of the smaller half width), strut widening in texels, strength of the baked occlusion
def outline(q,n):
    """convex outline of xz points with n corners (ccw seen from above, starting at the corner next to +Z)"""
    from scipy.spatial import ConvexHull
    P=q[ConvexHull(q).vertices]
    while len(P)>n: a,b,c=np.roll(P,1,0),P,np.roll(P,-1,0); u,v=b-a,c-b; P=np.delete(P,np.argmin(np.abs(u[:,0]*v[:,1]-u[:,1]*v[:,0])),0)
    return P
def shells(S=1024):
    """openwork containers unrolled: outside of the wall as a strip + view from above, colour / normal / roughness / coverage -> masked far LODs (comps.openshell)"""
    import mats, labels, vis
    H=S//len(SHELL); al=np.full((S,S,3),.5,np.float32); nm=np.zeros((S,S,3),np.float32); nm[...]=(.5,.5,1); om=np.zeros((S,S,3),np.float32); om[...]=(1,.6,0); op=np.zeros((S,S),np.float32); meta={}; W=S-H; pd=4
    for row,(name,(a,nc,rim,dep,fat,occ)) in enumerate(SHELL.items()):
        b=K.atom(a)[0]; m=b.mat.split('/')[1]; A,ORM,_=maps(b); D=dict(albedo=cv2.resize(A,(2048,2048),interpolation=cv2.INTER_AREA).copy(),normal=None,orm=ORM.copy(),op=None); k=f'{a}/{m}'
        if k in labels.FIX: labels.FIX[k](D)
        A,ORM=D['albedo'],D['orm']; P,N,U=sample(b,3000000); h=P[:,1].max(); y0=P[:,1].min(); N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9); C=look(A,U).astype(np.float32)/255; R=look(ORM,U).astype(np.float32)/255
        top=outline(P[P[:,1]>h-.12*(h-y0)][:,[0,2]],nc); bot=outline(P[P[:,1]<y0+.12*(h-y0)][:,[0,2]],nc); c=top.mean(0); rad=float(np.ptp(P,axis=0)[[0,2]].min()/2); key=lambda q:np.arctan2(q[:,0]-c[0],q[:,1]-c[1]); top=top[np.argsort(key(top))]; bot=bot[np.argsort(key(bot))]      # both sorted by angle from +Z towards +X
        L=np.linalg.norm(np.roll(top,-1,0)-top,axis=1); cu=np.r_[0,np.cumsum(L)]/L.sum(); Y=row*H; strip=[np.zeros((H,W,3),np.float32),np.zeros((H,W,3),np.float32),np.zeros((H,W,3),np.float32),np.zeros((H,W),bool),np.zeros((H,W,3),np.float32),np.zeros((H,W,3),np.float32)]
        for i in range(nc):
            T0,T1,B0,B1=[np.array([q[0],y,q[1]]) for q,y in((top[i],h),(top[(i+1)%nc],h),(bot[i],y0),(bot[(i+1)%nc],y0))]; e=T1-T0; up=(T0+T1)/2-(B0+B1)/2; n=np.cross(e,up); n/=np.linalg.norm(n); up/=np.linalg.norm(up); n=-n if n@((T0+T1)/2-[c[0],h,c[1]])<0 else n
            k0=np.flatnonzero((N@n>-.05)&((P-T0)@n>-dep*rad-.03*(h-y0))); p=P[k0]; v=(p[:,1]-y0)/(h-y0); lo=B0+(T0-B0)*v[:,None]; w=(B1-B0)+(T1-T0-B1+B0)*v[:,None]; l2=(w*w).sum(1); u=((p-lo)*w).sum(1)/np.maximum(l2,1e-12); d=(p-lo)@n; k1=(u>=0)&(u<=1)&(d>-dep*rad); q=k0[k1]; u,v,d=u[k1],v[k1],d[k1]; e/=np.linalg.norm(e); b2=np.cross(n,e); b2=-b2 if b2[1]<0 else b2; NN=np.stack([N[q]@e,N[q]@b2,N[q]@n],1)*.5+.5; X0,X1=cu[i]*W,cu[i+1]*W
            x=(X0+u*(X1-X0))/W; val=np.concatenate([C[q],NN,R[q],P[q],N[q]],1); g,mk=splat(x,1-v,d,val,W,H); [strip[j].__setitem__(mk,g[...,3*c_:3*c_+3][mk]) for j,c_ in((0,0),(1,1),(2,2),(4,3),(5,4))]; strip[3]|=mk
        ex=max(np.ptp(P[:,0]),np.ptp(P[:,2]))*.5; cx=(P[:,0].min()+P[:,0].max())/2,(P[:,2].min()+P[:,2].max())/2; q=N[:,1]>.05; g,mk=splat((P[q,0]-cx[0])/ex*.5+.5,(P[q,2]-cx[1])/ex*.5+.5,P[q,1],np.concatenate([C[q],np.stack([N[q,0],-N[q,2],N[q,1]],1)*.5+.5,R[q],P[q],N[q]],1),H,H)
        for x0,ims,k_,Q,NQ in((0,strip[:3],strip[3],strip[4],strip[5]),(W,[g[...,0:3],g[...,3:6],g[...,6:9]],mk,g[...,9:12],g[...,12:15])):
            ao=np.zeros(k_.shape,np.float32); ao[k_]=vis.vertex_ao(Q[k_].astype(float),NQ[k_].astype(float),b.pos,b.idx,floor=0,n=96); ims[0][k_]*=(1-occ+occ*np.clip(ao[k_]*1.15,0,1))[:,None]      # a flat wall cannot shade its own recesses
            k_=cv2.morphologyEx(k_.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))>0
            if x0==0 and fat: k2=cv2.dilate(k_.astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*fat+1,2*fat+1)))>0; im=fill(ims[0],ims[0].sum(2)>0); n2=k2&~k_; ims[0][n2]=im[n2]*(.62 if fat<2 else .76); f1=fill(ims[1],ims[1].sum(2)>0); ims[1][n2]=f1[n2]; k_=k2      # side faces of the struts, seen at an angle
            f=[fill(im,im.sum(2)>0) for im in ims]; f[1][~k_]=(.5,.5,1); w_=k_.shape[1]; al[Y:Y+H,x0:x0+w_]=f[0]; nm[Y:Y+H,x0:x0+w_]=f[1]; om[Y:Y+H,x0:x0+w_]=f[2]; op[Y:Y+H,x0:x0+w_]=cv2.GaussianBlur(k_.astype(np.float32),(0,0),.6)
        meta[name]=dict(top=top.tolist(),bot=bot.tolist(),y0=float(y0),h=float(h),u=cu.tolist(),W=W/S,row=[Y/S,(Y+H)/S],c=[float(v) for v in cx],ex=float(ex),rim=rim); print(name,'wall cover',strip[3].mean().round(3),'corners',nc)
    n=nm*2-1; n/=np.maximum(np.linalg.norm(n,axis=2,keepdims=True),1e-6); u8=lambda a:(np.clip(a,0,1)*255+.5).astype(np.uint8); cv2.imwrite(f'{ART}/shells_albedo.png',u8(al)[...,::-1]); cv2.imwrite(f'{ART}/shells_normal.png',u8(n*.5+.5)[...,::-1]); cv2.imwrite(f'{ART}/shells_orm.png',u8(om)[...,::-1]); cv2.imwrite(f'{ART}/shells_opacity.png',u8(op)); import json; json.dump(meta,open(f'{ART}/shells.json','w'))
if __name__=='__main__':
    for k in sys.argv[1:] or ('fruta','crate_lod','shells'): globals()[k]()
