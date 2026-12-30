"""How bright, how green and how dry the real ground is: measured in the aerial photo of the municipality, 4 m per value -> public/data/stream/tone.gbin
Only numbers leave the photo (medians per 4 m of one kind of surface, without trees, cars, paint and shadows of crowns, freed from the shade of houses, smoothed): no picture.
  t   u8[4,nz,nx]    four planes of 6 bit numbers, stored as differences (v[z,x] = d + v[z,x-1] + v[z-1,x] - v[z-1,x-1], modulo 256), value = v*4+2:
                     0 roadways, 1 pavements and paving, 2 natural ground (lawn, soil, beach, cliff): brightness against what the material and the measured colour
                     of the face (pos[3] of the tiles) give by themselves, 128 = the same, ±1.5 stops
                     3 natural ground: 0 lush green ... 255 straw or bare earth
  c   u8[nz,nx]      cliffs and slopes: share of the ground covered by green plants
  s   u16[nz2,nx2]   (8 m) 1/8 m along the cliff: runs with the edge, constant from its top to its foot, 0 = no cliff
  r   u8[nz2,nx2]    (8 m) height on the cliff, 0 foot ... 255 upper edge
Run after the ground tiles or the photo products changed: tools/.venv/bin/python tools/world/tones.py [--pack | --stats]  (measuring about 5 min, --pack = only the last step, 20 s)"""
import os, sys, json, time, pickle, numpy as np, cv2
from concurrent.futures import ProcessPoolExecutor
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..')); sys.path[:0]=[ROOT+'/tools/common']
from gbin import read_gbin, write_gbin
TX0,TX1,TZ0,TZ1=-29,28,-21,20; NTX=TX1-TX0+1; NTZ=TZ1-TZ0+1; C=32; PX=16; N=C*PX   # cells per tile, pixels per cell, pixels per tile (0.25 m)
DATA=os.environ.get('GARUA_GROUND',ROOT+'/public/data'); OUT=ROOT+'/geo/build/world/tones.npz';   # GARUA_GROUND = another folder with ground/, height.gbin (tiles that are not published yet)
NX,NZ=NTX*C,NTZ*C
GRP=np.zeros(64,np.uint8)
for g,ss in {1:(1,2,22),2:(4,5,10,11,29,23),3:(8,9,18,24,19),4:(12,15,16),5:(3,),6:(13,14,34)}.items(): GRP[list(ss)]=g
NG=7; NAMES=('cover','asphalt','walk','green','slope','concrete road','beach')
def shift():
    """displacement of the photo against the survey, sampled every 16 m of a tile"""
    d=np.load(ROOT+'/geo/build/muni/photo_shift.npz'); D,x0,z0,st=d['D'],float(d['x0']),float(d['z0']),float(d['step'])
    from scipy.ndimage import map_coordinates as mc
    def f(tx,tz): X,Z=np.meshgrid(tx*128+8+np.arange(8)*16.,tz*128+8+np.arange(8)*16.); return np.stack([mc(D[...,k],[((Z-z0)/st).ravel(),((X-x0)/st).ravel()],order=1,mode='nearest').reshape(8,8) for k in (0,1)],-1).astype(np.float32)
    return f
def base():
    """brightness every kind of ground has in the game without a measured colour (ground.jobs.ts material())"""
    M={w['name']:float(np.dot(w['avgAlbedo'],[.2126,.7152,.0722])) for w in json.load(open(ROOT+'/public/tex/world/manifest.json')) if w.get('avgAlbedo')}; B=np.full(64,.25,np.float32); mix=lambda *q: float(np.exp(sum(k*np.log(M[n]) for n,k in q)))
    for i,v in {1:M['asphalt_worn'],2:mix(('asphalt_cracked',.55),('asphalt_patched',.45)),3:M['concrete_road'],4:mix(('sidewalk_slab',.34),('sidewalk_scored',.26),('sidewalk_slab_old',.26),('pavers_grey',.14)),5:mix(('pavers_red',.4),('pavers_herringbone',.35),('pavers_grey',.25)),10:M['pavers_grey'],11:M['plaza_granite'],22:M['parking_asphalt'],23:M['lot_concrete'],29:M['tactile_yellow'],13:M['sand'],14:M['pebbles'],34:M['gravel']}.items(): B[i]=v
    return B
BASE=base()
def disks(m,p,ox,oz,grow):
    for x,z,r in p: cv2.circle(m,(int((x-ox)*4*16),int((z-oz)*4*16)),int((r+grow)*4*16),0,-1,cv2.LINE_8,4)
def quant(v,q):
    """quantile of every row of v (cells, pixels), NaN = not there"""
    n=np.isfinite(v).sum(1); s=np.sort(np.where(np.isfinite(v),v,np.inf),1); i=np.clip((n*q).astype(int),0,np.maximum(n-1,0)); r=s[np.arange(len(v)),i]; return np.where(n>0,r,0)
def l565(v):
    v=v.astype(np.int64); c=np.stack([(v>>11)/31,((v>>5)&63)/63,(v&31)/31],-1); c=np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4); return c@np.array([.2126,.7152,.0722])
def tints(m,ar,B):
    """log2 of the brightness the game gives each kind of ground by itself, per cell: the texture, times the measured colour the tile already carries (tint.ts tintOf)"""
    q=ar['pos'].reshape(-1,4); s=ar['surf'].reshape(128,128); g=GRP[s]; lb=np.log2(B)[s]; out=np.zeros((NG,C,C),np.float32)
    for k in range(1,NG): w=(g==k).reshape(C,4,C,4).sum((1,3)); out[k]=np.where(w>0,np.where(g==k,lb,0).reshape(C,4,C,4).sum((1,3))/np.maximum(w,1),float(np.log2(.25)))
    if not q[:,3].any(): return out
    x=q[:,0]*m['qxz']*C/128; z=q[:,2]*m['qxz']*C/128; S=[np.zeros((C*4,C*4),np.float32) for _ in range(NG)]; W=[np.zeros((C*4,C*4),np.uint8) for _ in range(NG)]
    for g in m['groups']:
        k=GRP[g['surface']] if g['surface']<40 else 0
        if k not in (1,2,5): continue
        I=ar['idx'][g['start']:g['start']+g['count']].reshape(-1,3).astype(np.int64); t=q[I[:,0],3]; I=I[t>0]; t=t[t>0]
        if not len(I): continue
        L=np.log2(np.clip((np.maximum(l565(t),.012)/(.125 if g['surface'] in (1,2,22) else .19))**.55,.6,1.5))
        for a,l in zip(np.round(np.stack([x[I],z[I]],-1)*64-8).astype(np.int32),L): cv2.fillConvexPoly(S[k],a,float(l),cv2.LINE_8,4); cv2.fillConvexPoly(W[k],a,1,cv2.LINE_8,4)
    for k in (1,2,5): w=(W[k]*(GRP[s]==k)).reshape(C,4,C,4).sum((1,3)); out[k]+=(S[k]*(GRP[s]==k)).reshape(C,4,C,4).sum((1,3))/np.maximum((GRP[s]==k).reshape(C,4,C,4).sum((1,3)),1)*(w>0)
    return out
def present(s):
    """which kinds of ground a cell holds: 1 roadway, 2 paving, 4 natural"""
    B=np.zeros(64,np.uint8); B[[1,2,3,17,22]]=1; B[[4,5,6,7,10,11,23,29,30]]=2; B[[8,9,12,13,14,15,16,18,19,24,32,33,34]]=4; return np.bitwise_or.reduce(B[s].reshape(C,4,C,4).transpose(0,2,1,3).reshape(C,C,16),2)
def tile(a):
    tx,tz,D,trees,cars,houses=a; ox,oz=tx*128,tz*128; m,ar=read_gbin(f'{DATA}/ground/{tx}_{tz}.gbin'); tn=tints(m,ar,BASE); pr=present(ar['surf'].reshape(128,128)); im=cv2.imread(f'{ROOT}/geo/raw/muni/orto/{tx}_{tz}.jpg',cv2.IMREAD_REDUCED_COLOR_2) if D is not None else None
    if im is None: return tx,tz,None,tn,pr
    s=GRP[ar['surf'].reshape(128,128)]; k=1280/128
    u=np.arange(1280,dtype=np.float32); D=cv2.resize(D,(1280,1280),interpolation=cv2.INTER_LINEAR); im=cv2.remap(im,u[None]+D[...,0]*k,u[:,None]+D[...,1]*k,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT); void=cv2.resize((im.min(2)>250).astype(np.uint8),(N,N),interpolation=cv2.INTER_AREA)>0
    px=cv2.resize(im,(N,N),interpolation=cv2.INTER_AREA)[...,::-1].astype(np.float32)/255; lin=np.where(px<=.04045,px/12.92,((px+.055)/1.055)**2.4).astype(np.float32)
    big=cv2.resize(s,(N,N),interpolation=cv2.INTER_NEAREST); free=np.ones((N,N),np.uint8); disks(free,trees,ox,oz,.6)
    for q in cars: cv2.fillPoly(free,[np.round((q-[ox,oz])*4).astype(np.int32)],0)
    for q,g in houses: p=[np.round((q-[ox,oz])*4*16-8).astype(np.int32)]; cv2.fillPoly(free,p,0,cv2.LINE_8,4); cv2.polylines(free,p,True,0,max(1,int(g*8)),cv2.LINE_8,4)   # roofs, with their lean
    ok=(free>0)&~void; L=lin@np.array([.2126,.7152,.0722],np.float32); out=np.zeros((NG,C,C,5),np.float32); K=cv2.getStructuringElement(cv2.MORPH_RECT,(5,5))
    for g in range(1,NG):
        w=(big==g).astype(np.uint8)
        if not w.any(): continue
        w=(cv2.erode(w,K,borderValue=1)>0)&ok; q=np.where(w,1,np.nan)[...,None]*np.concatenate([lin,L[...,None]],2); q=q.reshape(C,PX,C,PX,4).transpose(0,2,1,3,4).reshape(C,C,PX*PX,4); n=np.isfinite(q[...,0]).sum(2); use=n>=20
        if not use.any(): continue
        v=q[use]; md=np.stack([quant(v[...,k],.55 if g==3 else .5) for k in range(4)],1); out[g][use]=np.concatenate([md,n[use][:,None]],1)
        if g==4: # plants on the slopes
            r,gg,b=v[...,0],v[...,1],v[...,2]; gr=(gg>r*1.10)&(gg>b*1.12); nn=np.isfinite(r).sum(1); cov=gr.sum(1)/nn; out[0][use]=np.stack([cov,quant(np.where(gr,np.nan,v[...,3]),.5),quant(np.where(gr,gg/np.maximum(r,1e-3),np.nan),.5),cov*0,nn],1)
    return tx,tz,out,tn,pr
def houses():
    """footprints and heights of all houses of the survey"""
    return [(np.asarray(g.exterior.coords)[:,:2],float(p['h'])) for b in pickle.load(open(ROOT+'/geo/build/muni/buildings.pkl','rb')) for p in b['parts'] if p.get('h') and p['poly'].area>3 for g in getattr(p['poly'],'geoms',[p['poly']])]
def measure():
    t0=time.time(); sh=shift(); T=pickle.load(open(ROOT+'/geo/build/muni/trees.pkl','rb')); H={}
    for q,h in houses(): lean=min(4.,.5+.10*h); [H.setdefault((i,j),[]).append((q,lean)) for i in range(int((q[:,0].min()-4)//128),int((q[:,0].max()+4)//128)+1) for j in range(int((q[:,1].min()-4)//128),int((q[:,1].max()+4)//128)+1)]
    V=pickle.load(open(ROOT+'/geo/build/muni/cars.pkl','rb')); tr={}; ca={}
    for t in T:
        for i in range(int(np.floor((t['x']-6)/128)),int(np.floor((t['x']+6)/128))+1):
            for j in range(int(np.floor((t['z']-6)/128)),int(np.floor((t['z']+6)/128))+1): tr.setdefault((i,j),[]).append((t['x'],t['z'],t['r']))
    for v in V:
        s,c=np.sin(v['yaw']),np.cos(v['yaw']); l,w=v['l']/2+.4,v['w']/2+.4; q=np.array([[v['x']+a*l*s+b*w*c,v['z']+a*l*c-b*w*s] for a,b in((1,1),(1,-1),(-1,-1),(-1,1))]); ca.setdefault((int(v['x']//128),int(v['z']//128)),[]).append(q)
    ph=lambda tx,tz: os.path.exists(f'{ROOT}/geo/raw/muni/orto/{tx}_{tz}.jpg')
    jobs=[(tx,tz,sh(tx,tz) if ph(tx,tz) else None,tr.get((tx,tz),[]),ca.get((tx,tz),[]),H.get((tx,tz),[])) for tz in range(TZ0,TZ1+1) for tx in range(TX0,TX1+1) if os.path.exists(f'{DATA}/ground/{tx}_{tz}.gbin')]; A=np.zeros((NG,NZ,NX,5),np.float32); I=np.zeros((NG,NZ,NX),np.float32); P=np.zeros((NZ,NX),np.uint8); n=0
    with ProcessPoolExecutor(4) as ex:
        for tx,tz,o,tn,pr in ex.map(tile,jobs,chunksize=8):
            j,i=(tz-TZ0)*C,(tx-TX0)*C; I[:,j:j+C,i:i+C]=tn; P[j:j+C,i:i+C]=pr
            if o is not None: A[:,j:j+C,i:i+C]=o; n+=1
    np.savez_compressed(OUT,A=A,I=I,P=P); print(n,'tiles measured',f'{time.time()-t0:.0f} s'); return A,I
def stats(A):
    for g,n in enumerate(NAMES[:len(A)]):
        a=A[g]; k=a[...,4]>0; print(f'{n:14}',k.sum(),'cells; r g b L 10/50/90 %:',np.percentile(a[k][:,:4],[10,50,90],axis=0).round(3).tolist() if k.any() else '')
# ---- numbers for the game
def G(a,s): return cv2.GaussianBlur(a.astype(np.float32),(0,0),s,borderType=cv2.BORDER_REPLICATE)
def fill(v,w,s=.75,reach=6):
    """weighted smoothing; gaps are closed from their surroundings and fade out with the distance (value 0 = nothing special)"""
    v=v.astype(np.float32); w=np.minimum(w,1).astype(np.float32); o=np.zeros_like(v); W=np.zeros_like(v); k=1.
    while s<reach*4:
        a,b=G(v*w,s),G(w,s); t=np.clip(b*6-.15,0,1)*(1-W); o+=t*a/np.maximum(b,1e-6)*k; W+=t; s*=2; k=1. if s<reach else k*.6
    return o
def shade_of_houses():
    """share of the sky light that reaches the ground between the houses (soft light, 0..1; from the footprints and heights, 2 m) and share of crowns above and beside it, both at 4 m"""
    h=np.zeros((NZ*2,NX*2),np.float32)
    for q,z in sorted(houses(),key=lambda q:q[1]): cv2.fillPoly(h,[np.round((q-[TX0*128,TZ0*128])*8-8).astype(np.int32)],float(z),cv2.LINE_8,4)
    free=(h==0).astype(np.float32); sky=np.zeros_like(h)
    for a in np.arange(16)*np.pi/8:
        t2=np.zeros_like(h)
        for d in (2,4,6,8.5,12,16,21,28,38,52,70): M=np.float32([[1,0,np.cos(a)*d/2],[0,1,np.sin(a)*d/2]]); np.maximum(t2,(cv2.warpAffine(h,M,(NX*2,NZ*2),flags=cv2.INTER_NEAREST|cv2.WARP_INVERSE_MAP)/d)**2,out=t2)
        sky+=1/(1+t2)/16
    w=free.reshape(NZ,2,NX,2).sum((1,3)); op=np.where(w>0,(sky*free).reshape(NZ,2,NX,2).sum((1,3))/np.maximum(w,1),sky.reshape(NZ,2,NX,2).mean((1,3))); im=np.zeros((NZ,NX),np.float32); big=np.zeros((NZ*4,NX*4),np.uint8)
    for t in pickle.load(open(ROOT+'/geo/build/muni/trees.pkl','rb')):
        if t['r']>1.2: cv2.circle(big,(int((t['x']-TX0*128)*16),int((t['z']-TZ0*128)*16)),int(t['r']*16),1,-1,cv2.LINE_8,4)
    im=cv2.resize(big.astype(np.float32),(NX,NZ),interpolation=cv2.INTER_AREA); return np.maximum(op,.05),G(im,1.5)
def cliff(t0):
    """metres along the edge and height on the slope, from the terrain alone"""
    from scipy.ndimage import maximum_filter, minimum_filter
    from scipy.spatial import cKDTree
    m,a=read_gbin(DATA+'/height.gbin'); h=(a['h'].reshape(m['nz'],m['nx'])*m['scale']+m['offset']).astype(np.float32); st=m['step']; n2,m2=NZ//2,NX//2
    X=(TX0*128+(np.arange(m2)+.5)*8-m['x0'])/st; Z=(TZ0*128+(np.arange(n2)+.5)*8-m['z0'])/st; H=cv2.remap(cv2.GaussianBlur(h,(0,0),2),*np.meshgrid(X.astype(np.float32),Z.astype(np.float32)),cv2.INTER_LINEAR)
    hi,lo=maximum_filter(H,13),minimum_filter(H,13); hi,lo=G(hi,2),G(lo,2); rel=np.clip((H-lo)/np.maximum(hi-lo,1e-3),0,1); gz,gx=np.gradient(G(H,1.),8.); band=(hi-lo>14)&(H>1.5); s=np.zeros((n2,m2),np.float32); Hs=cv2.GaussianBlur(cv2.resize(H,(m2*2,n2*2),interpolation=cv2.INTER_CUBIC),(0,0),4.5); sm=(Hs>36).astype(np.uint8)
    cs,_=cv2.findContours(sm,cv2.RETR_LIST,cv2.CHAIN_APPROX_NONE); P=[]; S=[]; at=100.
    for c in sorted(cs,key=len,reverse=True):
        c=c[:,0,:].astype(np.float32)
        if len(c)<20: continue
        c=np.stack([G(c[:,0:1],3.)[:,0],G(c[:,1:2],3.)[:,0]],1); c=c[(c[:,0]>1.5)&(c[:,1]>1.5)&(c[:,0]<m2*2-2.5)&(c[:,1]<n2*2-2.5)]
        if len(c)<20: continue
        w=c*4+[TX0*128+2,TZ0*128+2]; d=np.r_[0,np.cumsum(np.hypot(*np.diff(w,axis=0).T))]; e=np.arange(0,d[-1],1.); w=np.stack([np.interp(e,d,w[:,0]),np.interp(e,d,w[:,1])],1); P.append(w); S.append(at+e); at+=d[-1]+200
    P=np.concatenate(P); S=np.concatenate(S); jj,ii=np.nonzero(band); d,k=cKDTree(P).query(np.stack([TX0*128+ii*8+4,TZ0*128+jj*8+4],1)); s[jj,ii]=np.where(d<140,S[k],0); s=np.round(s*8)/8; print(f'cliffs {band.sum()*64/1e4:.0f} ha, edge {at/1000:.1f} km, {time.time()-t0:.0f} s'); return s,(rel*255).round().astype(np.uint8)*(s>0)
def pack():
    t0=time.time(); z=np.load(OUT); A=z['A']; I=z['I']; P=z['P']; op,cr=shade_of_houses(); t=np.zeros((NZ,NX,4),np.float32); W=lambda g: np.minimum(A[g,...,4]/120,1)
    def rest(g,base):
        """stops against what the game draws by itself (base, log2), the shade of houses and crowns taken out"""
        a=A[g]; k=a[...,4]>=60; L=np.log2(np.maximum(a[...,3],2e-3)); 
        if k.sum()<500: return np.zeros((NZ,NX),np.float32),np.zeros((NZ,NX),np.float32),0
        y=L[k]-base[k]; M=np.stack([np.ones(k.sum()),np.log2(op[k]),cr[k]],1); w=np.ones(len(y))
        for _ in range(12): c=np.linalg.lstsq(M*w[:,None],y*w,rcond=None)[0]; w=1/np.sqrt(1+((y-M@c)/.5)**2)
        c[1:]=np.clip(c[1:],[0,-2.],[1.,0]); r=L-base-c[0]-c[1]*np.log2(op)-c[2]*cr; print(f'{NAMES[g]:14} usual {2**c[0]:.3f}  shade of houses open^{c[1]:.2f}, crowns {c[2]:.2f} stops, spread 10/90 % {np.percentile(r[k],10):.2f} {np.percentile(r[k],90):.2f} stops'); sure=np.clip((op-.2)/.25,.03,1)*np.clip(1.1-1.3*cr,.03,1) if g in (1,2,5) else 1.; return r,W(g)*(a[...,4]>=20)*sure,2**c[0]   # at the bottom of narrow streets and below crowns the photo tells little
    lim=lambda v,a,b: np.where(v>0,b*np.tanh(v/b),a*np.tanh(v/a))
    r1,w1,_=rest(1,I[1]); r5,w5,_=rest(5,I[5]); r1=np.where(w5>w1,r5,r1); w1=np.maximum(w1,w5); r2,w2,_=rest(2,I[2])
    # the pieces of the mosaic were exposed differently: what roads and pavements have in common over some 250 m is the camera, not the city
    k=np.maximum(w1,w2); ex=np.where(w1>=w2,r1,r2); b=G(k,60); ex=.8*G(np.clip(ex,-1.5,1.5)*k,60)/np.maximum(b,1e-4)*np.clip(b*40,0,1); print('exposure of the photo 5/50/95 %',np.percentile(ex[b>.02],[5,50,95]).round(2)); r1-=ex; r2-=ex
    def lay(r,w):
        """a street is laid piece by piece: the mean over some 10 m, and of the single 4 m only what stands out moderately"""
        a=fill(r,w,2.2); return a+.75*np.clip(fill(r-a,w,.75),-.55,.55)
    t[...,0]=lim(lay(r1,w1),1.1,1.0); t[...,1]=lim(lay(r2,w2),.8,.45)   # (the photo makes white paving whiter than it is)
    # lawns: how dry (green against red), and brighter or darker than usual for that dryness
    a=A[3]; q=a[...,1]/np.maximum(a[...,0],1e-3); dry=np.interp(q,[.95,1.08,1.2,1.35,1.6],[1.,.72,.42,.18,0.]); b3=np.interp(q,[.95,1.,1.1,1.2,1.3,1.42,1.6],[.26,.243,.125,.102,.094,.084,.10]); r3,w3,_=rest(3,np.log2(b3)); r3-=ex; w3=w3*(a[...,4]>=30)
    r4,w4,_=rest(4,np.zeros((NZ,NX))); c=A[0]; cov=c[...,0]; gq=np.interp(c[...,2],[1.1,1.2,1.35,1.6],[.85,.6,.25,0.]); r4=np.where(cov>.15,np.log2(np.maximum(c[...,1],2e-3)/.2)*(cov<.85),r4); w4=w4.copy()
    v=np.where(w3>=w4,r3,r4); wn=np.maximum(w3,w4)
    if len(A)>6: r6,w6,_=rest(6,I[6]); v=np.where(w6>wn,r6,v); wn=np.maximum(wn,w6)
    t[...,2]=lim(fill(v,wn),.9,.8); wd=np.maximum(w3,w4*(cov>.1)); d=np.where(w3>=w4,dry,gq); t[...,3]=fill(d-.35,wd,reach=5)+.35
    # what nobody has measured gets a slow change of its own (32 m), so roads outside the district are not all alike
    rng=np.random.default_rng(5); n=lambda k: cv2.resize(G(rng.normal(size=(NZ//k+3,NX//k+3)),.8),(NX,NZ),interpolation=cv2.INTER_CUBIC); free=lambda w: 1-np.clip(G(np.minimum(w,1),2)*8,0,1); t[...,0]+=free(w1)*n(8)*.55; t[...,1]+=free(w2)*n(6)*.4; t[...,2]+=free(wn)*n(8)*.35; t[...,3]+=free(wd)*n(10)*.35
    T=np.zeros((NZ,NX,4),np.uint8); T[...,:3]=np.clip(np.round(128+t[...,:3]*127/1.5),0,255); T[...,3]=np.clip(np.round(t[...,3]*255),0,255); T//=4
    for k,bit in enumerate((1,2,4,4)): # cells nobody looks at repeat their neighbour: nothing to store
        use=cv2.dilate(((P&bit)>0).astype(np.uint8),np.ones((3,3),np.uint8))>0; v=np.where(use,T[...,k],0); at=np.where(use,np.arange(NX)[None],0); at=np.maximum.accumulate(at,1); v=np.take_along_axis(v,at,1); first=use.argmax(1); lead=np.arange(NX)[None]<first[:,None]; v=np.where(lead,np.take_along_axis(T[...,k],first[:,None],1),v); T[...,k]=np.where(use.any(1)[:,None],v,32)
    V=np.moveaxis(T,2,0).astype(np.int64); D=np.diff(np.diff(V,axis=2,prepend=0),axis=1,prepend=0).astype(np.uint8); T=T*4+2
    co=np.clip(np.where(w4>0,G(cov*w4,.6)/np.maximum(G(w4,.6),1e-3),0),0,1); co=np.round(co*63).astype(np.uint8)*4; s,r=cliff(t0)
    size=write_gbin(ROOT+'/public/data/stream/tone.gbin',dict(v=3,nx=NX,nz=NZ,cell=4,x0=TX0*128,z0=TZ0*128,nx2=NX//2,nz2=NZ//2,build=int(time.time())),dict(t=D.reshape(-1),c=co.reshape(-1),s=np.round(s*8).astype(np.uint16).reshape(-1),r=r.reshape(-1).astype(np.uint8)),gz=True); print('tone.gbin',size,f'{time.time()-t0:.0f} s'); cv2.imwrite(ROOT+'/geo/build/world/tone.png',np.dstack([T[...,2],T[...,1],T[...,0]])); cv2.imwrite(ROOT+'/geo/build/world/tone_dry.png',np.dstack([co,co,T[...,3]])); cv2.imwrite(ROOT+'/geo/build/world/tone_s.png',np.dstack([r,(s%64*4).astype(np.uint8),(s>0).astype(np.uint8)*90]))
if __name__=='__main__':
    if '--stats' in sys.argv: stats(np.load(OUT)['A'])
    else:
        if '--pack' not in sys.argv: stats(measure()[0])
        pack()
