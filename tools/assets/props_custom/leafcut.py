"""a_leaves.gtex: alpha-cut leaves and twigs from CC0 scans (ambientCG LeafSets) for kit.leaves().  Colour is stored RELATIVE (every leaf divided by its own mean, mean = MEAN), the plant's own green comes from the vertex colour.
Items: sp0-5 boxwood twigs, ov0-3 oval evergreen leaves, he0-2 heart-shaped, ro0-1 round, dr0-3 dry; composed here from the heart-shaped leaves: bo0-1 bougainvillea shoots, br0-1 sprays of bracts with their small tube flowers.  Layout JSON like every other atlas."""
import os, sys, json, math, numpy as np, cv2
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[HERE,HERE+'/../../common']
import fetch, gtex; from maketex import OUT, PNG, u8; from scipy import ndimage as nd
S=1024; MEAN=.60; PAD=5
SRC=[('sp','acg:LeafSet002',(0,1,2,3,4,5),.93),('ov','acg:LeafSet022',(1,2,4,5),.58),('he','acg:LeafSet004',(0,1,5),.50),('ro','acg:LeafSet024',(0,1),.50),('dr','acg:LeafSet011',(0,2,3,5),.50)]
def cut(src):
    """list of components (y-sorted rows, then x) as dicts of linear colour, alpha, normal, rough"""
    m=fetch.acg(src.split(':')[1]); a=cv2.imread(m['albedo'])[...,::-1]; h,w=a.shape[:2]; g=lambda k: cv2.resize(cv2.imread(m[k],0),(w,h)).astype(np.float32)/255; al=g('opacity'); n=cv2.resize(cv2.imread(m['normal'])[...,::-1],(w,h)).astype(np.float32)/127.5-1; r=g('rough'); lab,k=nd.label(nd.binary_dilation(al>.35,iterations=3)); o=[]
    for i,sl in enumerate(nd.find_objects(lab)):
        k=(lab[sl]==i+1)&(al[sl]>.02)
        if k.sum()<4000: continue
        ys,xs=np.where((lab==i+1)&(al>.35)); y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1; e=np.s_[y0:y1,x0:x1]; o.append(dict(y=y0+y1,x=x0+x1,lin=gtex._S[a[e]].astype(np.float32),al=np.where(lab[e]==i+1,al[e],0),n=n[e],r=r[e]))
    o.sort(key=lambda c:(round(c['y']/ (h*.36)),c['x'])); return o
def comp(W,H,parts,stems,dots=()):
    """alpha-over of leaves on a transparent card (drawn at twice the size): parts (comp,scale,degrees clockwise from up,x,y of the foot,brightness,crop) back to front"""
    A=np.full((H,W,3),1.,np.float32); L=np.zeros((H,W),np.float32); N=np.dstack([np.zeros((H,W,2)),np.ones((H,W))]).astype(np.float32); R=np.full((H,W),.6,np.float32)
    for (x0,y0,x1,y1,t,b) in stems:
        m=np.zeros((H,W),np.uint8); cv2.line(m,(int(x0),int(y0)),(int(x1),int(y1)),255,t,cv2.LINE_AA); q=(m/255.).astype(np.float32)[...,None]; A=A*(1-q)+np.array([1.05,.98,.80],np.float32)*b*q; L=np.maximum(L,q[...,0])
    for c,s,deg,x,y,b,cr in parts:
        h,w=c['al'].shape; h1=int(h*cr); core=c['al']>.9; mean=c['lin'][core].mean(0); lum=np.array([.2126,.7152,.0722]); rel=c['lin']/mean; l=(c['lin']@lum/(mean@lum))[...,None]; rel=(l+(rel-l)*.45).astype(np.float32); d,ix=nd.distance_transform_edt(c['al']<.6,return_indices=True); rel=rel[ix[0],ix[1]]; n=c['n'][ix[0],ix[1]]
        a=math.radians(deg); ca,sa=math.cos(a)*s,math.sin(a)*s; M=np.float32([[ca,-sa,x-ca*w/2+sa*h1],[sa,ca,y-sa*w/2-ca*h1]]); f=lambda q,bv=0: cv2.warpAffine(q,M,(W,H),flags=cv2.INTER_AREA if s>1 else cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE if bv is None else cv2.BORDER_CONSTANT,borderValue=0 if bv is None else bv)
        al=c['al'].copy(); al[h1:]=0; al=cv2.GaussianBlur(al,(0,0),max(.01,.45/s)); q=f(al.astype(np.float32)).clip(0,1); sh=np.roll(cv2.GaussianBlur(q,(0,0),5),(5,2),(0,1))[...,None]*.55; A=A*(1-sh); q=q[...,None]; nn=f(n.astype(np.float32)); nn=np.dstack([nn[...,0]*math.cos(a)+nn[...,1]*math.sin(a),-nn[...,0]*math.sin(a)+nn[...,1]*math.cos(a),nn[...,2]]); A=A*(1-q)+f(rel)*b*q; N=N*(1-q)+nn*q; R=R*(1-q[...,0])+f(c['r'].astype(np.float32))*q[...,0]; L=L+(1-L)*q[...,0]
    for x,y,r in dots:
        m=np.zeros((H,W),np.uint8); cv2.circle(m,(int(x),int(y)),r,255,-1,cv2.LINE_AA); q=(m/255.).astype(np.float32)[...,None]; A=A*(1-q)+np.array([1.5,1.75,1.5],np.float32)*q; L=np.maximum(L,q[...,0])
    d,ix=nd.distance_transform_edt(L<.5,return_indices=True); A=A[ix[0],ix[1]]; return dict(lin=A,al=L,n=N,r=R)
def sprays():
    """bougainvillea made of scanned heart-shaped leaves: two leafy shoots, two sprays of bracts"""
    H=[c for i,c in enumerate(cut('acg:LeafSet004')) if i in(0,1,5)]; o=[]; g=np.random.default_rng(4)
    for v in range(2):
        W,h=280,690; P=[]; S_=[]; sx=lambda y: 140+(10+6*v)*math.sin(y/h*4.2+v*2); ys=np.linspace(h-52,118,15+v); [S_.append((sx(a),a,sx(b),b,5 if a>300 else 4,.9)) for a,b in zip(np.linspace(h,60,14)[:-1],np.linspace(h,60,14)[1:])]
        for i,y in enumerate(ys): t=i/(len(ys)-1); sd=1 if (i+v)%2 else -1; P.append((H[i%3],(.37-.13*t**2)*g.uniform(.90,1.06),sd*(64-34*t**1.5+g.uniform(-8,8)),sx(y),y,g.uniform(.84,1.14)*(1+.18*t),.90))
        P.append((H[1],.21,g.uniform(-12,12),sx(100),100,1.25,.9)); o.append((f'bo{v}',W,h,comp(W,h,[P[i] for i in g.permutation(len(P))],S_)))
    for v in range(2):
        W,h=292,336; Q=[(146,118),(84,150),(206,158),(112,222),(186,232),(146,168)] if v==0 else [(150,96),(214,130),(88,128),(120,196),(196,212),(140,250)]; P=[];D=[]; S_=[(146,h,x,y,3,.7) for x,y in Q]
        for x,y in Q:
            a0=g.uniform(0,120); b=g.uniform(.84,1.12); [P.append((H[(k+v)%3],g.uniform(.235,.285),a0+120*k+g.uniform(-14,14),x,y,b*g.uniform(.92,1.08),.76)) for k in range(3)]; D+=[(x+5*math.cos(a),y+5*math.sin(a),g.integers(3,5)) for a in(a0,a0+2,a0+4)][:3]
        o.append((f'br{v}',W,h,comp(W,h,P,S_,D)))
    return o
def main():
    A=np.full((S,S,3),MEAN,np.float32); L=np.zeros((S,S),np.float32); N=np.dstack([np.zeros((S,S,2)),np.ones((S,S))]).astype(np.float32); R=np.full((S,S),.55,np.float32); items={}; x,y,row=PAD,PAD,0
    for key,src,ids,k in SRC:
        C=cut(src)
        for j,i in enumerate(ids):
            c=C[i]; h,w=[max(8,int(round(v*k))) for v in c['al'].shape]; rs=lambda q: cv2.resize(q,(w,h),interpolation=cv2.INTER_AREA if k<1 else cv2.INTER_LINEAR); al=rs(c['al']); core=c['al']>.9; mean=c['lin'][core].mean(0); lum=np.array([.2126,.7152,.0722]); rel=c['lin']/mean; l=(c['lin']@lum/(mean@lum))[...,None]; rel=l+(rel-l)*.75
            d,ix=nd.distance_transform_edt(c['al']<.6,return_indices=True); rel=rs(rel[ix[0],ix[1]]); f=np.clip(1-d/7,0,1)[...,None]; n=rs((c['n'][ix[0],ix[1]]*f+np.array([0,0,1])*(1-f)).astype(np.float32)); r=rs(c['r'][ix[0],ix[1]])
            if x+w+PAD>S: x=PAD; y+=row+2*PAD; row=0
            if y+h+PAD>S: raise SystemExit(f'{key}{j} does not fit')
            p=PAD-1; e=np.s_[y-p:y+h+p,x-p:x+w+p]; pad=lambda q: np.pad(q,((p,p),(p,p))+((0,0),)*(q.ndim-2),mode='edge'); A[e]=pad(np.clip(rel*MEAN,.02,.95)); L[y:y+h,x:x+w]=al; N[e]=pad(n); R[e]=pad(np.clip(r,.32,.9)); items[f'{key}{j}']=[round(v/S,6) for v in(x+.5,y+.5,x+w-.5,y+h-.5)]; x+=w+2*PAD; row=max(row,h)
    for (key,W,h,c),(x,y,w,hh) in zip(sprays(),((572,668,140,345),(722,668,140,345),(872,668,146,168),(872,846,146,168))):       # free corner of the third row
        assert not L[y-4:y+hh+4,x-4:x+w+4].any(),key; rs=lambda q: cv2.resize(q.astype(np.float32),(w,hh),interpolation=cv2.INTER_AREA); e=np.s_[y:y+hh,x:x+w]; m=c['al']>.5; k=1/float((c['lin'][m]@np.array([.2126,.7152,.0722])).mean()); A[e]=np.clip(rs(c['lin'])*k*MEAN,.02,.95); L[e]=rs(c['al']); N[e]=rs(c['n']); R[e]=np.clip(rs(c['r']),.32,.9); items[key]=[round(v/S,6) for v in(x+.5,y+.5,x+w-.5,y+hh-.5)]
    N/=np.maximum(np.linalg.norm(N,axis=2,keepdims=True),1e-6); a=np.dstack([gtex._enc(A),u8(L)]); n=u8((N+1)/2); o=u8(np.dstack([np.ones((S,S)),R,np.zeros((S,S)),np.full((S,S),.5)])); o=cv2.resize(o,(512,512),interpolation=cv2.INTER_AREA)
    gtex.save_map(f'{OUT}/a_leaves.gtex',{'albedo':(a,'mask'),'normal':(n,'normal'),'orm':(o,'linear')},{'avgAlbedo':[MEAN]*3,'avgRough':round(float(o[...,1].mean()/255),3),'items':items})
    for s,q in(('a',a[...,[2,1,0,3]]),('n',n[...,::-1]),('o',o[...,[2,1,0,3]])): cv2.imwrite(f'{PNG}/a_leaves_{s}.png',q)
    json.dump(dict(size=S,items=items),open(fetch.SRC+'/atlas/a_leaves.json','w')); print('a_leaves',len(items),'items, coverage %.2f'%(L>.5).mean(), os.path.getsize(f'{OUT}/a_leaves.gtex')//1024,'KB')
if __name__=='__main__': main()
