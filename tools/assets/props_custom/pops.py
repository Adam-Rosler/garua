"""What jumps when a level changes?  Every prop is drawn at the distance where the renderer switches (1080 lines, 55 degrees) with the finer and the coarser level, flat light, real textures.
pops.py [ids] [-j 6] [--sheet out.jpg n]: list of the changes that cover most pixels (after a one-pixel blur, contrast > .10 of display range); the sheet shows the worst n: finer, coarser, difference."""
import os, sys, json, math, numpy as np, concurrent.futures as cf
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[HERE,HERE+'/../../common']
import kit, build, quick, pack
SUN=np.array([.45,.70,.55]); SUN/=np.linalg.norm(SUN); PX=2*math.tan(math.radians(27.5))/1080
def draw(S,c,R,d,px,ss=3,cap=150):
    """orthographic picture of box centre c, half size R, looking along d, pixel px metres"""
    x=np.cross(d,[0,1,0]); x/=np.linalg.norm(x); y=np.cross(x,d); w,h=[max(4,min(cap,int(math.ceil(2*r/px))+4)) for r in R]; g=np.random.default_rng(3); n=ss*ss; W,H=w*ss,h*ss
    u=((np.arange(W)+g.random((H,W)))/W*2-1)*w*px/2; v=(1-(np.arange(H)[:,None]+g.random((H,W)))/H*2)*h*px/2; O=c-d*20+x*u.reshape(-1,1)+y*v.reshape(-1,1); D=np.tile(d,(len(O),1)); col=np.full((len(O),3),.42); act=np.arange(len(O)); o=O.copy()
    for _ in range(10):
        if not len(act): break
        k=S.sc.run(o.astype(np.float32),D[act].astype(np.float32),query='INTERSECT',output=1); pr=k['primID']; q=pr>=0; act,o,pr=act[q],o[q],pr[q]
        if not len(act): break
        b1,b2,t=k['u'][q],k['v'][q],k['tfar'][q]; b=np.c_[1-b1-b2,b1,b2][:,:,None]; uv=(S.U[pr]*b).sum(1); vc=(S.C[pr]*b).sum(1); N=(S.N[pr]*b).sum(1); mi=S.M[pr]; back=(S.G[pr]*D[act]).sum(1)>0; go=back&~S.two[mi]; N=np.where((back&S.two[mi])[:,None],-N,N); A=np.ones((len(act),3))
        for m_ in np.unique(mi):
            z=mi==m_; m=S.mats[m_][1]
            if m['shading']=='glass': go[z]=True; continue
            A[z]=np.array(m['baseColor'][:3])*vc[z,:3]; st=m['set'] and os.path.basename(m['set'])[:-5]; tx=quick.tex(st+'_a') if st else None
            if tx is not None:
                e=quick.samp(tx,uv[z]); A[z]*=quick._L[np.clip(e[:,:3],0,255).astype(int)]
                if m['alphaMode']=='mask' and tx.shape[2]>3: go[np.where(z)[0][e[:,3]/255<=m['alphaCutoff']]]=True
        s_=~go; col[act[s_]]=A[s_]*(.55*vc[s_,3:4]+.75*np.clip(N[s_]@SUN,0,1)[:,None]); o=(o+D[act]*(t+1e-4)[:,None])[go]; act=act[go]
    return np.clip(col.reshape(h,ss,w,ss,3).mean((1,3)),0,1)**(1/2.2)
def blur(a): p=np.pad(a,((1,1),(1,1),(0,0)),'edge'); return sum(p[i:i+a.shape[0],j:j+a.shape[1]]*k for i in range(3) for j in range(3) for k in[(1,2,1)[i]*(1,2,1)[j]/16])
def views(lo,hi,mount):
    for a in ((-50,0,50) if mount=='wall' else (0,60,120,180,240,300)):
        e=math.radians(-25 if mount=='ceiling' else 10); a=math.radians(a+15); yield -np.array([math.sin(a)*math.cos(e),math.sin(e),math.cos(a)*math.cos(e)])
def measure(pid,keep=False):
    if not kit.REG: build.load_defs()
    z=json.loads(str(np.load(f'{build.OUT}/{pid}.npz')['meta'])); lo,hi=np.array(z['lo']),np.array(z['hi']); r=kit.REG[pid]; ds=pack.lod_dist(float(np.linalg.norm(hi-lo)),len(z['lods'])); out=[]; S=[quick.Scene([(pid,l,np.zeros(3))],None) for l in range(len(z['lods']))]; Q=np.array([[X,Y,Z] for X in(lo[0],hi[0]) for Y in(lo[1],hi[1]) for Z in(lo[2],hi[2])]); c=(lo+hi)/2; Q=Q-c
    for l in range(1,len(S)):
        px=ds[l-1]*r.get('ld',1)*PX; best=None; tot=[]
        for d in views(lo,hi,r['mount']):
            x=np.cross(d,[0,1,0]); x/=np.linalg.norm(x); R=(np.abs(Q@x).max(),np.abs(Q@np.cross(x,d)).max()); p=max(px,2*max(R)/145); A,B=[draw(S[i],c,R,d,p) for i in(l-1,l)]; E=np.abs(blur(A)-blur(B)).max(2); k=(p/px)**2; bad=(E>.10)*np.minimum((E-.10)/.25+.3,1.5); s=float(bad.sum()*k); tot.append(s)
            if best is None or s>best[0]: best=(s,float((E>.10).mean()),A,B,E)
        out.append((round(max(tot)**.5,1),round(best[1],2),pid,l,round(ds[l-1]*r.get('ld',1),1),best[2:] if keep else None))
    return out
if __name__=='__main__':
    a=sys.argv[1:]; j=6; sh=None
    if '-j' in a: i=a.index('-j'); j=int(a[i+1]); a=a[:i]+a[i+2:]
    if '--sheet' in a: i=a.index('--sheet'); sh=(a[i+1],int(a[i+2])); a=a[:i]+a[i+3:]
    ids=build.select(a)
    with cf.ProcessPoolExecutor(j,initializer=build.load_defs) as ex: L=[x for r in ex.map(measure,ids,chunksize=2) for x in r]
    L.sort(key=lambda x:-x[0]); v=np.array([x[0] for x in L]); print(f'{len(ids)} props, {len(L)} level changes: side length of the changed area in pixels: median {np.median(v):.1f}, 90 % {np.percentile(v,90):.1f}, worst {v.max():.1f}'); print('\n'.join(f'{x[0]:6.1f} px  {x[1]*100:3.0f} %  {x[2]} -> L{x[3]} at {x[4]} m' for x in L[:70]))
    if sh:
        from PIL import Image, ImageDraw
        W=[x for x in L if 1][:sh[1]]; T=170; cols=4; im=Image.new('RGB',(cols*T*3,(len(W)+cols-1)//cols*(T+14)),(30,30,30)); dr=ImageDraw.Draw(im); M={}
        for n,x in enumerate(W):
            if x[2] not in M: M[x[2]]=measure(x[2],True)
            A,B,E=[y for y in M[x[2]] if y[3]==x[3]][0][5]; X,Y=n%cols*T*3,n//cols*(T+14)
            for k,q in enumerate((A,B,np.repeat(np.clip(E*2.5,0,1)[...,None],3,2))): i=Image.fromarray((q*255).astype(np.uint8)); s=min(T/i.width,T/i.height); im.paste(i.resize((max(1,int(i.width*s)),max(1,int(i.height*s))),Image.NEAREST if s>1 else Image.LANCZOS),(X+k*T,Y))
            dr.text((X+3,Y+T),f'{x[2]} L{x[3]} {x[0]} px {x[4]} m',fill=(255,220,120))
        im.save(sh[0],quality=88); print(im.size)
