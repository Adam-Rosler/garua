"""Places where nothing carries you: openings of the ground tiles that neither a deck nor the floor of a landmark fills (0.25 m raster of the whole play area).
tools/.venv/bin/python tools/world/holes.py [--min m2] [--fix]      run after ground tiles, decks.gbin or the baked landmarks changed (4 min)
Prints every gap larger than 0.3 m² with its box. --fix writes public/data/stream/patch.gbin (layout of decks.gbin): a piece of ground for every gap, hung into the heights
around it and 3 cm below them where it runs on under its neighbours, with the surface most of its border has. No gaps = an empty list.
Upright gaps, where the terrain ends above the floor of a landmark, get a retaining wall there too (rims.py)."""
import os, sys, json, glob, time, numpy as np, cv2
from concurrent.futures import ProcessPoolExecutor
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..')); sys.path[:0]=[ROOT+'/tools/common']
from gbin import read_gbin, write_gbin
DATA=os.environ.get('GARUA_GROUND',ROOT+'/public/data'); Q=4; N=128*Q; TX0,TX1,TZ0,TZ1=-29,28,-21,20
def flat(p,i):
    """numbers of the triangles that can be seen from above, nearly vertical ones left out"""
    t=p[i.reshape(-1,3)]; n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); return np.abs(n[:,1])>.12*np.linalg.norm(n,axis=1)
def fill(img,p,ox,oz):
    k=(p[...,0].max(1)>=ox)&(p[...,0].min(1)<=ox+128)&(p[...,2].max(1)>=oz)&(p[...,2].min(1)<=oz+128)
    for t in np.round((p[k][...,[0,2]]-[ox,oz])*Q*16-8).astype(np.int32): cv2.fillConvexPoly(img,t,255,cv2.LINE_8,4)
def others():
    """floors that are not ground tiles: decks and landmarks, world coordinates (triangles, surface of the ground format)"""
    L={}; m,a=read_gbin(DATA+'/decks.gbin'); p=a['pos'].reshape(-1,3); T=[];S=[]
    for d in m['decks']:
        for g in d['groups']:
            if g['surface']>=40: continue
            i=a['idx'][d['i0']+g['start']:d['i0']+g['start']+g['count']].astype(np.int64)+d['v0']; k=flat(p,i); T.append(p[i.reshape(-1,3)[k]]); S.append(np.full(k.sum(),g['surface']))
    L['decks']=(np.concatenate(T),np.concatenate(S)); G={1:1,2:11,3:11,4:11,5:11,7:28,10:9,11:12,12:13,13:34,9:28}
    for l in json.load(open(ROOT+'/public/data/landmarks.json'))['landmarks']:
        f=f"{ROOT}/public/data/stream/lm/{l['id']}_w.gbin"
        if not os.path.exists(f): print('no floor baked:',l['id']); continue
        m,a=read_gbin(f); p=a['pos'].reshape(-1,3); r=l.get('yaw',0); c,s=np.cos(r),np.sin(r); w=np.stack([p[:,0]*c+p[:,2]*s+l['pos'][0],p[:,1]+l['pos'][1],-p[:,0]*s+p[:,2]*c+l['pos'][2]],1); k=flat(w,a['idx']); L[l['id']]=(w[a['idx'].reshape(-1,3)[k]],np.array([G.get(int(x),11) for x in a['ps'][k]]))
    return L
def tiletris(tx,tz):
    f=f'{DATA}/ground/{tx}_{tz}.gbin'
    if not os.path.exists(f): return np.zeros((0,3,3)),np.zeros(0,int)
    m,a=read_gbin(f); q=a['pos'].reshape(-1,4).astype(np.float64); p=np.stack([tx*128+q[:,0]*m['qxz'],m['y0']+q[:,1]*m['qy'],tz*128+q[:,2]*m['qxz']],1); T=[];S=[]
    for g in m['groups']:
        if g['surface']<40: i=a['idx'][g['start']:g['start']+g['count']].astype(np.int64); k=flat(p,i); T.append(p[i.reshape(-1,3)[k]]); S.append(np.full(k.sum(),g['surface']))
    return np.concatenate(T),np.concatenate(S)
OT=None
def tile(k):
    global OT
    if OT is None: OT=others()
    tx,tz=k; ox,oz=tx*128,tz*128; img=np.zeros((N,N),np.uint8); fill(img,tiletris(tx,tz)[0],ox,oz); opening=int((img==0).sum())
    for w,_ in OT.values(): fill(img,w,ox,oz)
    return k,(img==0),opening
def gaps():
    W=np.zeros(((TZ1-TZ0+1)*N,(TX1-TX0+1)*N),bool); n=0
    with ProcessPoolExecutor(4) as ex:
        for (tx,tz),g,o in ex.map(tile,[(x,z) for z in range(TZ0,TZ1+1) for x in range(TX0,TX1+1) if os.path.exists(f'{DATA}/ground/{x}_{z}.gbin')],chunksize=24): W[(tz-TZ0)*N:(tz-TZ0+1)*N,(tx-TX0)*N:(tx-TX0+1)*N]=g; n+=o>0
    return W,n
def heights(x0,z0,nx,nz,H):
    """height and surface of what stands around a gap at the lattice points (0.25 m): of several floors the one nearest to the terrain"""
    global OT
    if OT is None: OT=others()
    x1,z1=x0+(nx-1)/Q,z0+(nz-1)/Q; Y=np.full((nz,nx),np.nan); S=np.zeros((nz,nx),int); src=[tiletris(i,j) for j in range(int(z0//128),int(z1//128)+1) for i in range(int(x0//128),int(x1//128)+1)]+list(OT.values())
    for T,F in src:
        k=(T[...,0].max(1)>=x0)&(T[...,0].min(1)<=x1)&(T[...,2].max(1)>=z0)&(T[...,2].min(1)<=z1)
        for t,f in zip(T[k],F[k]):
            i0,i1=max(0,int(np.ceil((t[:,0].min()-x0)*Q))),min(nx-1,int((t[:,0].max()-x0)*Q)); j0,j1=max(0,int(np.ceil((t[:,2].min()-z0)*Q))),min(nz-1,int((t[:,2].max()-z0)*Q))
            if i1<i0 or j1<j0: continue
            X,Z=np.meshgrid(x0+np.arange(i0,i1+1)/Q,z0+np.arange(j0,j1+1)/Q); a,b,c=t; D=(b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0])
            if abs(D)<1e-9: continue
            u=((X-a[0])*(c[2]-a[2])-(Z-a[2])*(c[0]-a[0]))/D; v=((b[0]-a[0])*(Z-a[2])-(b[2]-a[2])*(X-a[0]))/D; inn=(u>=-1e-6)&(v>=-1e-6)&(u+v<=1+1e-6)
            if not inn.any(): continue
            y=a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]); w=Y[j0:j1+1,i0:i1+1]; s=S[j0:j1+1,i0:i1+1]; h=H[j0:j1+1,i0:i1+1]; k2=inn&(np.isnan(w)|(np.abs(y-h)<np.abs(w-h))); w[k2]=y[k2]; s[k2]=f
    return Y,S
def patches(L,lab,st):
    """one piece per gap: triangles on a lattice of 0.5 m (large gaps 1 m), heights from the border by relaxation"""
    m,a=read_gbin(DATA+'/height.gbin'); TH=(a['h'].reshape(m['nz'],m['nx'])*m['scale']+m['offset']).astype(np.float32); pos=[];nrm=[];idx=[];D=[];v0=i0=0
    for n,k in enumerate(L):
        x,z,w,h,ar=st[k]; ox,oz=TX0*128+x/Q-2,TZ0*128+z/Q-2; nx,nz=w+4*Q+1,h+4*Q+1; X,Z=np.meshgrid((ox+np.arange(nx)/Q-m['x0'])/m['step'],(oz+np.arange(nz)/Q-m['z0'])/m['step']); H=cv2.remap(TH,X.astype(np.float32),Z.astype(np.float32),cv2.INTER_LINEAR)+.1
        gap=np.zeros((nz,nx),np.uint8); b=(lab[max(z-1,0):z+h+1,max(x-1,0):x+w+1]==k).astype(np.uint8); oj,oi=2*Q-(1 if z else 0),2*Q-(1 if x else 0); gap[oj:oj+b.shape[0],oi:oi+b.shape[1]]=b; node=cv2.dilate(gap,np.ones((2,2),np.uint8),anchor=(0,0))>0   # lattice points that touch a gap cell
        Y,S=heights(ox,oz,nx,nz,H); known=~np.isnan(Y)&~node; near=(cv2.dilate(node.astype(np.uint8),np.ones((5,5),np.uint8))>0)&known
        if near.sum()<4: continue
        F=np.where(known,Y,np.nan); V=np.where(known,Y,np.median(Y[near])); free=~known
        for _ in range(max(200,3*max(w,h))): q=np.pad(V,1,mode='edge'); V=np.where(free,(q[:-2,1:-1]+q[2:,1:-1]+q[1:-1,:-2]+q[1:-1,2:])/4,V)
        s,c=np.unique(S[near],return_counts=True); sf=int(s[c.argmax()]); sf={1:1,2:1,3:3}.get(sf,sf); step=4 if ar/Q/Q>90 else 2; P=[];M={};I=[]; big=cv2.dilate(gap,np.ones((3,3),np.uint8))
        def vert(i,j):
            r=M.get((i,j))
            if r is None: r=M[(i,j)]=len(P); P.append((ox+i/Q,float(V[j,i])-(0 if node[j,i] and not known[j,i] else .03),oz+j/Q))
            return r
        for j in range(0,nz-step,step):
            for i in range(0,nx-step,step):
                if big[j:j+step,i:i+step].any(): a0,b0,c0,d0=vert(i,j),vert(i+step,j),vert(i+step,j+step),vert(i,j+step); I+=[a0,d0,b0,b0,d0,c0]
        P=np.array(P); I=np.array(I); t=P[I.reshape(-1,3)]; fn=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); nn=np.zeros_like(P); [np.add.at(nn,I.reshape(-1,3)[:,e],fn) for e in range(3)]; nn/=np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-9)
        D.append(dict(id=f'patch_{n}',kind='patch',name='',level=0,landmark=None,v0=v0,vn=len(P),i0=i0,top=len(I),groups=[dict(surface=sf,start=0,count=len(I),top=True)],box=[float(q) for q in (*P.min(0),*P.max(0))],lines=[],area=round(ar/Q/Q,1))); D[-1]['in']=len(I); pos.append(P);nrm.append(nn);idx.append(I); v0+=len(P); i0+=len(I)
    import rims; w=rims.walls(len(D),v0,i0); D+=w[0]; pos+=w[1]; nrm+=w[2]; idx+=w[3]                      # edges of the terrain above a landmark's floor
    if not D: pos,nrm,idx=[np.zeros((0,3))],[np.zeros((0,3))],[np.zeros(0)]
    n=np.concatenate(nrm); write_gbin(ROOT+('/public/data/stream/patch.gbin' if DATA==ROOT+'/public/data' else '/geo/build/world/patch.gbin'),dict(v=1,decks=D),dict(pos=np.concatenate(pos).astype(np.float32).ravel(),nrm=np.concatenate([np.round(n*127),np.full((len(n),1),127)],1).astype(np.int8).ravel(),idx=np.concatenate(idx).astype(np.uint32),line=np.zeros(0,np.float32)),gz=True); print(f'patch.gbin: {len(D)} pieces, {i0//3} triangles')
if __name__=='__main__':
    t0=time.time(); W,n=gaps(); mn=float(sys.argv[sys.argv.index('--min')+1]) if '--min' in sys.argv else .3; core=cv2.morphologyEx(W.astype(np.uint8),cv2.MORPH_OPEN,np.ones((2,2),np.uint8)); c,lab,st,_=cv2.connectedComponentsWithStats(core,connectivity=8); LM=json.load(open(ROOT+'/public/data/landmarks.json'))['landmarks']; L=[]
    for k in range(1,c):
        x,z,w,h,a=st[k]
        if a/Q/Q<mn: continue
        wx,wz=TX0*128+(x+w/2)/Q,TZ0*128+(z+h/2)/Q; l=min(LM,key=lambda l:np.hypot(l['pos'][0]-wx,l['pos'][2]-wz)); L.append((a/Q/Q,wx,wz,w/Q,h/Q,l['id'],np.hypot(l['pos'][0]-wx,l['pos'][2]-wz),k))
    L.sort(reverse=True); print(f'{len(L)} gaps, {sum(q[0] for q in L):.0f} m², {n} tiles with openings, {time.time()-t0:.0f} s')
    for q in L[:60]: print(f'{q[0]:8.1f} m²  at {q[1]:8.1f},{q[2]:8.1f}  {q[3]:5.1f} × {q[4]:5.1f} m   {q[5]} {q[6]:.0f} m')
    if '--fix' in sys.argv: patches([q[7] for q in L],lab,st)
