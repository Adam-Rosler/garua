"""LOD3: every tree as a small billboard cloud.  python far.py [id ...]
The leaf cards of LOD0 are split between 6-11 planes through the crown.  Every card is drawn exactly once, on the plane that lies closest to it, so that cover, gaps, parallax and self shadowing stay
those of a real crown from every side (crossed quads show the complete tree on every quad and shadow each other).  The planes lean inwards, so the crown also closes from above.  Trunk and main limbs stay geometry.
Vertex normals carry the roundness of the crown, the normal map only what is left; planes through the middle are doubled, so that both sides are lit correctly.
Writes public/tex/veg/<id>_far.gtex (one atlas for all variants) and appends LOD3 (wood + material <id>_far) to the pack.  Needs no special shader."""
import os, sys, math, numpy as np
from gpu import *; import gpu, facts, dither; from model import material, append_lod; from impostor import Imp, pushpull, fright; from match import crown, R, total; from geom import grid_idx, norm, comps
from scipy import ndimage as ndi
HUE=np.array([.98,.99,.86],np.float32)      # the runtime tints foliage by vertex colour g, this is the value at g=.5
UP=np.array([0,1.,0]); CAV=.20; G=2
# form, outer planes, inner planes, atlas size
FORM={'ficus':('crown',6,3,1024),'molle_costeno':('crown',6,3,1024),'tipa':('crown',6,3,1024),'jacaranda':('crown',6,3,1024),'ponciana':('crown',6,3,1024),'ceibo':('crown',6,3,1024),'grevillea':('crown',5,3,1024),'eucalyptus':('crown',5,3,1024),'olive':('crown',6,3,1024),'tecoma':('crown',5,3,1024),
 'cypress':('column',6,0,512),'araucaria':('axis',0,6,1024),'palm_phoenix':('axis',0,5,1024),'palm_washingtonia':('axis',0,5,1024),'palm_royal':('axis',0,4,1024),'banana':('axis',0,4,512),'ficus_topiary':('column',6,0,1024),'young_tree':('axis',0,3,512),'bougainvillea':('crown',5,2,1024)}
def az(a,e=0.): return np.array([math.sin(a)*math.cos(e),math.sin(e),math.cos(a)*math.cos(e)])
def planes(form,no,ni,ext,rng,wall=False):
    """list of dict(p normal, d offset, two both sides, free offset may move)"""
    if wall: return [dict(p=az(0.),d=.05,two=False,free=True),dict(p=az(0.),d=.45,two=False,free=True),dict(p=az(.95),d=.3,two=False,free=True),dict(p=az(-.95),d=.3,two=False,free=True)]
    a0=rng.uniform(0,6.28); R,H=ext; P=[]; tl=math.radians(27 if H/R<1.25 else 14) if form=='crown' else math.radians(8 if form=='column' else 0)
    for k in range(no): P.append(dict(p=az(a0+2*np.pi*k/no+rng.uniform(-.10,.10),tl*rng.uniform(.75,1.25)),d=.62*R,two=False,free=True))
    for k in range(ni): P.append(dict(p=az(a0+np.pi*(k+.5)/ni+np.pi*(k%2)+(rng.uniform(-.08,.08) if form=='crown' else 0),tl*.8),d=0.,two=True,free=form=='crown'))
    return P
def pack(sizes,S):
    """shelf packing -> positions or None"""
    o=sorted(range(len(sizes)),key=lambda i:-sizes[i][1]); pos=[None]*len(sizes); x=y=0; hh=0
    for i in o:
        w,h=sizes[i]
        if w>S: return None
        if x+w>S: x=0; y+=hh; hh=0
        if hh==0: hh=h
        if y+h>S: return None
        pos[i]=(x,y); x+=w
    return pos
def frame_inv(n):
    """inverse of the runtime tangent frame around the normal n, everything in plane coordinates (R,U,D)"""
    U=np.array([0,1.,0]); R=np.array([1.,0,0]); T=np.cross(np.broadcast_to(U,n.shape),n); B=np.cross(n,np.broadcast_to(R,n.shape)); k=1/np.maximum(np.maximum(np.linalg.norm(T,axis=-1),np.linalg.norm(B,axis=-1)),1e-6)[...,None]; return np.linalg.inv(np.stack([T*k,B*k,n],-1))
class Tree3:
    """planes of one variant"""
    def __init__(s,far,id,md,arr,mats,rng):
        s.name=md['name']; form,no,ni,_=FORM[id]; s.wall=md['meta'].get('form')=='wall'; pos=arr['pos'].reshape(-1,3); idx=arr['idx']; L0=md['lods'][0]['prims']; s.wood=md.get('wood3') or [p for p in md['lods'][2]['prims'] if mats[p['mat']]['veg']=='bark']
        if id=='bougainvillea': s.wood=[]
        T=[];M=[];BV=[]; own=[]; nk=0; skip=bool(s.wood)
        for p in L0:
            I=idx[p['firstIndex']:p['firstIndex']+p['indexCount']].reshape(-1,3).astype(np.int64); v=pos[p['baseVertex']:p['baseVertex']+p['vertexCount']]; bark=mats[p['mat']]['veg']=='bark'
            if bark and skip and not md.get('wood3'): continue
            l=comps(I,p['vertexCount'])
            if bark:         # what the far wood already shows is left out: thick components
                t=v[I]; ar=np.bincount(l,np.linalg.norm(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]),axis=1)/2); n=len(ar); c=t.mean(1); lo=np.full((n,3),1e9); hi=-lo; np.minimum.at(lo,l,c); np.maximum.at(hi,l,c); dia=ar/np.maximum(np.pi*np.linalg.norm(hi-lo,axis=1),1e-3); big=np.argmax(ar); keep=dia<2*md['meta'].get('w3',[0,.05])[1]*1.1 if skip else np.ones(n,bool)
                if skip: keep[big]=False; keep&=hi[:,1]>.35*md['bounds']['max'][1]
                q=keep[l]; I=I[q]; l=l[q]
                if len(I)==0: continue
                _,l=np.unique(l,return_inverse=True)
            T.append(I+p['baseVertex']); M+= [p['mat']]*len(I); own.append(l+nk); nk+=int(l.max())+1
        s.T=np.concatenate(T); s.M=np.array(M); s.own=np.concatenate(own); t=pos[s.T]; a=np.linalg.norm(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]),axis=1)/2+1e-9; A=np.bincount(s.own,a); m=np.stack([np.bincount(s.own,a*t[:,:,k].mean(1)) for k in range(3)],1)/A[:,None]
        S=np.zeros((nk,3,3)); q=t-m[s.own][:,None]; w=a/3/A[s.own]
        for i in range(3):
            for j in range(3): S[:,i,j]=np.bincount(s.own,w*(q[...,i]*q[...,j]).sum(1),nk)
        lf=np.array([mats[k]['veg']=='leaf' for k in range(len(mats))])[s.M]; leaf=np.zeros(nk,bool); leaf[s.own[lf]]=True; wl=A*leaf; C=(m*wl[:,None]).sum(0)/wl.sum()
        if form=='axis': C=np.array([0,C[1],0])
        r=np.percentile(np.hypot(m[leaf,0]-C[0],m[leaf,2]-C[2]),96); hc=np.percentile(np.abs(m[leaf,1]-C[1]),96)
        if s.wall: C=np.array([0,C[1],0.])
        s.P=planes(form,no,ni,(r,hc),rng,s.wall); N=np.stack([q['p'] for q in s.P]); d=np.array([q['d'] for q in s.P]); free=np.array([q['free'] for q in s.P]); sp_=np.einsum('ki,nij,kj->nk',N,S,N); x=(m-C)@N.T
        for _ in range(20):
            lab=((x-d)**2+sp_).argmin(1); W=A*(leaf*.9+.1)
            for k in range(len(d)):
                if free[k]:
                    q=lab==k
                    if q.any(): d[k]=(x[q,k]*W[q]).sum()/W[q].sum()
        s.err=float(np.sqrt((np.take_along_axis((x-d)**2+sp_,lab[:,None],1)[:,0]*A).sum()/A.sum())); s.C=C; s.rad=(r,hc); s.pos=pos; s.jobs=[]
        for k,q in enumerate(s.P):
            tri=np.nonzero(lab[s.own]==k)[0]
            if len(tri)<8: continue
            D=q['p']; R=fright(D); U=np.cross(D,R); v=pos[s.T[tri]].reshape(-1,3); o=C+D*d[k]; X=(v-o)@R; Y=(v-o)@U; s.jobs.append(dict(tri=tri,D=D,R=R,U=U,o=o,box=(X.min(),X.max(),Y.min(),Y.max()),two=q['two'],area=float(A[lab==k].sum())))
    def render(s,far,j,w,h,px,ss=8):
        x0,x1,y0,y1=j['box']; cx,cy=(x0+x1)/2,(y0+y1)/2; hw,hh=w/px/2,h/px/2; c=j['o']+j['R']*cx+j['U']*cy; v=s.pos[s.T[j['tri']]].reshape(-1,3); rad=float(np.abs((v-c)@j['D']).max())+.1; rad=max(rad,.3); o=np.argsort(s.M[j['tri']],kind='stable'); t=j['tri'][o]; mt=s.M[t]; ib=buf(s.T[t].astype(np.uint32).ravel(),BU.INDEX); dr=[]
        for k in np.unique(mt): q=np.nonzero(mt==k)[0]; dr.append(dict(mat=int(k),firstIndex=int(q[0]*3),indexCount=int(len(q)*3),baseVertex=0))
        A,cov,N,M=far.view(s.name,j['D'],j['R'],j['U'],c,hw,hh,rad,w,h,ss,dr,ib,1.); M=M.copy(); M[...,1]=dither.widen(np.clip(M[...,1],0,1)**4,np.linalg.norm(N,axis=-1)); j.update(c=c,hw=hw,hh=hh,rad=rad,A=A,cov=cov,N=N,M=M)
def shell(j,px,rect,size,C,y0,y1,dense):
    """grid geometry of one plane trimmed to its leaves, vertex normals = smoothed crown normals; returns meshes and the tangent space normal image"""
    cov,N=j['cov'],j['N']; h,w=cov.shape; sg=max(1.5,.16*min(w,h)); k=np.clip(cov,0,1); b=ndi.gaussian_filter(k,sg)+1e-4; nf=np.stack([ndi.gaussian_filter(k*N[...,q],sg) for q in range(3)],-1)/b[...,None]; nf=norm(nf)
    m=cov>.30
    ys=np.nonzero(m.any(1))[0]; a_,b_=ys[0],ys[-1]+1; ar=(b_-a_)/w
    nx=2; ny=int(np.clip(round(ar*2),2,4 if dense else 3))
    yb=b_+(a_-b_)*np.linspace(0,1,ny+1); lr=[]
    for q in range(ny): c=np.nonzero(m[int(min(yb[q],yb[q+1])):int(math.ceil(max(yb[q],yb[q+1])))].any(0))[0]; lr.append((c[0]-.5,c[-1]+1.5) if len(c) else (w*.45,w*.55))
    L=[min(lr[max(0,q-1)][0],lr[min(ny-1,q)][0]) for q in range(ny+1)]; Rr=[max(lr[max(0,q-1)][1],lr[min(ny-1,q)][1]) for q in range(ny+1)]; V=[];F=[];T=[];Q=[]
    for q in range(ny+1):
        for i in range(nx+1):
            x=float(np.clip(L[q]+(Rr[q]-L[q])*i/nx,0,w)); y=float(yb[q]); at=[[np.clip(y-.5,0,h-1)],[np.clip(x-.5,0,w-1)]]; n=np.array([float(ndi.map_coordinates(nf[...,c],at,order=1)[0]) for c in range(3)]);
            V.append(j['c']+j['R']*(x-w/2)/px+j['U']*(h/2-y)/px); F.append(n); T.append((rect[0]+x/size,rect[1]+y/size)); Q.append((x,y))
    V=np.array(V); F=np.array(F); Q=np.array(Q); f=F.copy(); f[:,2]=np.maximum(f[:,2],.32); f=norm(f)
    I=grid_idx(1,nx,ny); X,Y=np.meshgrid(np.arange(w)+.5,np.arange(h)+.5)
    # interpolated vertex normal per texel (bilinear over the trimmed rows)
    r=np.clip((Y-yb[0])/(yb[-1]-yb[0])*ny,0,ny-1e-4); r0=r.astype(int); fr=r-r0; La,Ra=np.array(L),np.array(Rr); l_=La[r0]*(1-fr)+La[r0+1]*fr; r_=Ra[r0]*(1-fr)+Ra[r0+1]*fr; u=np.clip((X-l_)/np.maximum(r_-l_,1e-3)*nx,0,nx-1e-4); u0=u.astype(int); fu=u-u0; g=f.reshape(ny+1,nx+1,3)
    vn=norm((g[r0,u0]*(1-fu)[...,None]+g[r0,u0+1]*fu[...,None])*(1-fr)[...,None]+(g[r0+1,u0]*(1-fu)[...,None]+g[r0+1,u0+1]*fu[...,None])*fr[...,None])
    n=norm(N); n[...,2]=np.maximum(np.abs(n[...,2]) if j['two'] else n[...,2],.12); n=norm(n); t=norm(np.einsum('...ij,...j->...i',frame_inv(vn),n)); t[...,2]=np.maximum(t[...,2],.10); t=norm(t); t[cov<=0]=(0,0,1)
    B=np.stack([j['R'],j['U'],j['D']]); hgt=np.clip((V[:,1]-y0)/(y1-y0),0,1); col=np.stack([.30*hgt**1.5,np.full(len(V),.5),np.zeros(len(V)),np.ones(len(V))],1); out=[(V+j['D']*(.04 if j['two'] else 0),f@B,np.array(T),col,I)]
    if j['two']: g_=F.copy(); g_[:,2]=-np.maximum(-g_[:,2],.32); out.append((V-j['D']*.04,norm(g_)@B,np.array(T),col,I[:,[0,2,1]]))
    return out,t
def bake(far,id,seed=11):
    f=os.path.join(ROOT,'public/models/veg',id+'.gmdl'); meta,arr=read_gbin(f); far.pv.load(f); mats=meta['materials']; rng=np.random.default_rng(seed+sum(map(ord,id))); V=[Tree3(far,id,m,arr,mats,rng) for m in meta['models']]; size=FORM[id][3]; J=[(t,j) for t in V for j in t.jobs]
    wh=lambda px:[(int(math.ceil((j['box'][1]-j['box'][0])*px))+2*G+1,int(math.ceil((j['box'][3]-j['box'][2])*px))+2*G+1) for _,j in J]; lo,hi=1.,120.
    for _ in range(24): q=(lo+hi)/2; lo,hi=(q,hi) if pack(wh(q),size) else (lo,q)
    px=lo; sz=wh(px); at=pack(sz,size)
    for (t,j),(w,h),(x,y) in zip(J,sz,at): j['at']=(x+G,y+G); t.render(far,j,w-2*G,h-2*G,px)
    return dict(id=id,file=f,meta=meta,V=V,J=J,px=px,size=size)
def compose(b,gain=1.,tone=np.ones(3),sky=1.,cav=CAV):
    """atlas + geometry from the rendered planes; gain scales the cover, tone the albedo, sky the occlusion"""
    id,size,px=b['id'],b['size'],b['px']; al=np.zeros((size,size,3),np.float32); cv=np.zeros((size,size),np.float32); nr=np.zeros((size,size,3),np.float32); nr[...,2]=1; om=np.zeros((size,size,4),np.float32); om[:]=(1,.6,.3,.5); L3={}
    for t in b['V']:
        bb=next(m['bounds'] for m in b['meta']['models'] if m['name']==t.name); add=[]; o=0; P=[];N=[];U=[];C=[];X=[]
        for j in t.jobs:
            x,y=j['at']; cov=j['cov']; h,w=cov.shape; cg=1-(1-np.clip(cov,0,1))**gain
            me,tn=shell(j,px,(x/size,y/size),size,t.C,max(0,bb['min'][1]),bb['max'][1],FORM[id][0]!='crown' and len(t.jobs)<9); sl=(slice(y,y+h),slice(x,x+w)); ao=np.clip(j['M'][...,:1],0,1); al[sl]=j['A']*((1-cav)+cav*ao)/HUE*tone; cv[sl]=cg; nr[sl]=tn; om[sl]=np.where(cov[...,None]>0,j['M'],om[sl])
            for v,n,u,c,i in me: P.append(v);N.append(n);U.append(u);C.append(c);X.append(i+o);o+=len(v)
        L3[t.name]=dict(prims=t.wood,add=[(np.concatenate(P),np.concatenate(N),np.concatenate(U),np.concatenate(C),np.concatenate(X),id+'_far')])
    om[...,0]=np.clip(om[...,0]*sky,0,1); k=(cv>0).astype(np.float32); al=pushpull(al,cv); nr=norm(pushpull(nr,k)); om=pushpull(om,k); om[...,3]=.5; avg=(al*cv[...,None]).sum((0,1))/max(cv.sum(),1e-6)
    out=os.path.join(ROOT,'public/tex/veg',id+'_far.gtex'); n=dither.save(out,al,cv,nr,om,{'avgAlbedo':[round(float(q),4) for q in avg],'avgRough':.6,'far':dict(pxPerMetre=round(px,2))},grain=.40,solid=.10)
    m=append_lod(b['file'],[material(id+'_far',f'tex/veg/{id}_far.gtex','leaf')],L3,lambda m:facts.lod_dist(id,m)); gpu._texcache.pop(out,None); return m,n
def run(id,far,its=5,ppm=6.):
    """calibrated against LOD0 at 156 m; brightness lies between the values with and without a shadow map, because it is used on both sides of the shadow distance"""
    b=bake(far,id); pv=far.pv; g=sk=1.; tn=np.ones(3); wall=lambda m:m['meta'].get('form')=='wall'; V=b['meta']['models']; T=[crown(pv,id,m['name'],m['bounds'],'ref',ppm,wall=wall(m)) for m in V]; best=(9e9,)
    for it in range(its+1):
        if it==its: g,tn,sk=best[1]
        m,n=compose(b,g,tn,sk); pv.load(b['file']); r,u=[total([R(crown(pv,id,x['name'],x['bounds'],3,ppm,wall=wall(x),shadow=h),t) for x,t in zip(V,T)]) for h in(True,False)]; c=r.sun**.6*u.sun**.4; e=abs(np.log(c)).mean()+.6*abs(math.log(r.sky))+abs(math.log(max(r.opacity,.05)))
        if '--log' in sys.argv: print('  ',it,f'gain {g:.2f} tone {tn.round(2)} sky {sk:.2f}',r,f'{e:.3f}',flush=True)
        if it==its: break
        if e<best[0]: best=(e,(g,tn.copy(),sk))
        g=float(np.clip(g/r.opacity**1.3,.4,3.)); t0=tn; tn=np.clip(tn/c**.95,.35,1.9); sk=float(np.clip(sk/r.sky*np.exp(np.log(t0/tn).mean()),.35,2.2))
    print('far',id,f"{len(b['V'])} variants, {len(b['J'])} planes, atlas {b['size']} {b['px']:.1f} px/m, plane error {np.mean([t.err for t in b['V']]):.2f} m, gain {g:.2f} tone {tn.round(2)} sky {sk:.2f} -> against LOD0:",r,'without shadow map',u.sun.round(2),f"LOD3 tris {[q['lods'][3]['tris'] for q in m['models']]}, {n/1e6:.2f} MB",flush=True)
if __name__=='__main__': fr=[]; gpu.guard([a for a in sys.argv[1:] if a[0]!='-'] or facts.IMP,lambda i:run(i,(fr or fr.append(Imp()) or fr)[0]))
