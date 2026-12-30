"""Five mends of the ground that go into patch.gbin after holes.py --fix.
1. Undersides.  The ground is drawn from above only.  Where a landmark cuts a hole into it and its floors lie lower, one looks up past the edge through the earth into the sky.
This gives the ground around such a hole an underside: the same triangles, turned over, 2 cm lower (it is never seen from above, so nothing flickers).  (surface 31, not a floor).
2. Risers.  The lowest steps of some stairs in the ground tiles have no upright face, one looks under them into nothing: a face from the edge of the step down to the floor in front of it.
3. Closings.  Places in the mall where a wall or a bit of floor behind an opening was never drawn and one looks into nothing: plain walls (seen from both sides) and plates (CLOSE_*).
4. Seams.  Where two neighbouring tiles do not meet at the same height (one of them rebuilt, the other not), a strip between the two border profiles, with the surface and the shading of the higher slope,
seen and touched from both sides.  Everything is read from the tiles: once they meet again the strip is gone.
5. Rim strips.  Where a landmark brings its own piece of slope (seen, not touched) that does not meet the ground at the edge of its cut: the same between the two edges.
tools/.venv/bin/python tools/world/mends.py            adds or renews all five (half a minute; run it after every holes.py --fix and after every change of a ground tile)
tools/.venv/bin/python tools/world/mends.py --seams    prints the seams of the tiles that are open and changes nothing
tools/.venv/bin/python tools/world/mends.py --list     counts the steps without a riser in the whole city and changes nothing"""
import os, json, numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..'))
WHERE={'farallon_plaza':25.}        # landmark: metres of ground around the hole
DOWN=.02
def seg(p,a,b):
    d=b-a; t=np.clip(((p-a) @ d)/max(d @ d,1e-9),0,1); return np.linalg.norm(p-a-t[:,None]*d,axis=1)
def pieces(n0,v0,i0,root=ROOT,where=None):
    """(list of decks, pos, nrm, idx) to append to the lists of holes.patches; n0, v0, i0 = pieces, vertices and indices there already"""
    from holes import tiletris
    D,P,N,I=[],[],[],[]
    for l in json.load(open(root+'/public/data/landmarks.json'))['landmarks']:
        r=(where or WHERE).get(l['id'])
        if not r: continue
        C=[np.array(c['poly'],float) for c in l['groundCut'] if c['mode']=='hole']; q=np.concatenate(C); lo,hi=q.min(0)-r,q.max(0)+r; T=[tiletris(i,j)[0] for i in range(int(lo[0]//128),int(hi[0]//128)+1) for j in range(int(lo[1]//128),int(hi[1]//128)+1)]; t=np.concatenate(T); m=t[...,[0,2]].mean(1)
        near=np.full(len(t),1e9)
        for c in C:
            for a,b in zip(c,np.roll(c,-1,0)): near=np.minimum(near,np.minimum(seg(m,a,b),np.min([seg(t[:,k][:,[0,2]],a,b) for k in range(3)],0)))
        t=t[near<r][:,::-1]; n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); ln=np.linalg.norm(n,axis=1); k=ln>1e-6; t,n=t[k],n[k]/ln[k,None]; up=n[:,1]>0; t[up]=t[up][:,::-1]; n[up]*=-1
        # own vertices per slope direction, so that the flat shading of the game stays; same place and nearly the same normal = one vertex
        v=t.reshape(-1,3); w=np.repeat(n,3,0); key=np.column_stack([np.round(v*100),np.round(w*4)]).astype(np.int64); _,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); p=v[first]+np.array([0,-DOWN,0]); nn=np.zeros_like(p); np.add.at(nn,inv.ravel(),w); nn/=np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-9); i=inv.ravel()
        D.append(dict(id=f'patch_{n0+len(D)}',kind='patch',name='',level=0,landmark=None,v0=v0,vn=len(p),i0=i0,top=0,groups=[dict(surface=31,start=0,count=len(i),top=False)],box=[float(x) for x in (*p.min(0),*p.max(0))],lines=[],area=0.)); D[-1]['in']=len(i); P.append(p); N.append(nn); I.append(i); v0+=len(p); i0+=len(i); print(f"underside of the ground around {l['id']}: {len(i)//3} triangles, {len(p)} vertices")
    return D,P,N,I
RISERS=[(-83.5,1204.5,7.),(-94.,1196.,6.)]        # x, z, radius: the two stairs from the park above Larcomar
def risers(T,S,where=None):
    """(p, q, height of the floor in front, outward direction) of every edge of a step that has neither a neighbour nor a riser"""
    n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); ln=np.maximum(np.linalg.norm(n,axis=1),1e-9); st=np.where((S==30)&(n[:,1]>.8*ln))[0]
    if where is not None: m=T[st].mean(1); st=st[np.any([np.hypot(m[:,0]-x,m[:,2]-z)<r for x,z,r in where],0)]
    if not len(st): return []
    lo,hi=T[st].min((0,1))-1,T[st].max((0,1))+1; k=(T.max(1)>lo).all(1)&(T.min(1)<hi).all(1); A=T[k]; I=np.round(A*50).astype(np.int64); E=np.concatenate([np.concatenate([I[:,e],I[:,(e+1)%3]],1) for e in range(3)])
    E=np.where((E[:,:1]*4e12+E[:,1:2]*2e6+E[:,2:3]<=E[:,3:4]*4e12+E[:,4:5]*2e6+E[:,5:6]),E,np.roll(E,3,1)); u,c=np.unique(E,axis=0,return_counts=True); once={tuple(q) for q in u[c==1].tolist()}; up=np.abs(np.cross(A[:,1]-A[:,0],A[:,2]-A[:,0])[:,1])>1e-7; F=A[up]; out=[]
    for t in st:
        for e in range(3):
            p,q=T[t][e],T[t][(e+1)%3]; a,b=np.round(p*50).astype(np.int64).tolist(),np.round(q*50).astype(np.int64).tolist()
            if tuple(a+b) not in once and tuple(b+a) not in once or np.hypot(*(q-p)[[0,2]])<.04: continue
            d=(q-p)[[0,2]]; o=np.array([-d[1],d[0]])/np.hypot(*d); m=(p+q)/2; o=-o if (T[t][(e+2)%3]-m)[[0,2]] @ o>0 else o; x,z=m[[0,2]]+o*.04; f=F[(F[...,0].min(1)<=x)&(F[...,0].max(1)>=x)&(F[...,2].min(1)<=z)&(F[...,2].max(1)>=z)]
            if not len(f): continue
            D=(f[:,1,0]-f[:,0,0])*(f[:,2,2]-f[:,0,2])-(f[:,1,2]-f[:,0,2])*(f[:,2,0]-f[:,0,0]); D=np.where(np.abs(D)<1e-12,1e-12,D); U=((x-f[:,0,0])*(f[:,2,2]-f[:,0,2])-(z-f[:,0,2])*(f[:,2,0]-f[:,0,0]))/D; V=((f[:,1,0]-f[:,0,0])*(z-f[:,0,2])-(f[:,1,2]-f[:,0,2])*(x-f[:,0,0]))/D; i=(U>=-1e-6)&(V>=-1e-6)&(U+V<=1+1e-6); y=(f[:,0,1]+U*(f[:,1,1]-f[:,0,1])+V*(f[:,2,1]-f[:,0,1]))[i]; y=y[y<m[1]+.03]
            if len(y) and .05<m[1]-y.max()<1.5: out.append((p,q,float(y.max()),o))
    return out
def riser_piece(n0,v0,i0,root=ROOT):
    from holes import tiletris
    L=[]
    for x,z,r in RISERS: L+=risers(*tiletris(int(x//128),int(z//128)),[(x,z,r)])
    P=[];N=[];I=[]
    for p,q,y,o in L:
        b=len(P)*4; r=np.array([p,q,[q[0],y-.03,q[2]],[p[0],y-.03,p[2]]]); g=np.cross(r[1]-r[0],r[2]-r[0]); n=np.array([o[0],0,o[1]]); P.append(r); N.append(np.tile(n,(4,1))); I+=[b+k for k in((0,1,2,0,2,3) if g @ n>0 else (0,2,1,0,3,2))]
    if not P: return [],[],[],[]
    P=np.concatenate(P); N=np.concatenate(N); d=dict(id=f'patch_{n0}',kind='patch',name='',level=0,landmark=None,v0=v0,vn=len(P),i0=i0,top=0,groups=[dict(surface=31,start=0,count=len(I),top=False)],box=[float(x) for x in (*P.min(0),*P.max(0))],lines=[],area=0.); d['in']=len(I); print(f'risers: {len(L)} pieces, {sum(np.hypot(*(q-p)[[0,2]]) for p,q,*_ in L):.1f} m'); return [d],[P],[N],[np.array(I)]
# Closings, world metres.  No photograph shows these corners: that a plain wall stands there is an ASSUMPTION.  Each lies behind or at the edge of a floor; nobody walks through one (tests/world/mends.test.mjs).
CLOSE_WALLS=[('beside the cinema stair, west',[(-130.61,1200.04),(-130.80,1200.11),(-132.52,1203.32)],62.0,65.62),('beside the cinema stair, east',[(-127.70,1202.56),(-129.08,1205.12)],62.0,65.62),
 ('lowest floor, between two wall ends',[(-124.20,1252.78),(-123.45,1252.44)],55.9,59.0),('lowest floor, beside the rail',[(-127.16,1245.24),(-126.58,1245.46)],55.9,59.0),
 ('corner of the lower gallery',[(-140.24,1215.44),(-140.42,1215.64),(-140.66,1215.72),(-140.70,1216.02)],60.4,65.2),('corner beside the lower stair',[(-181.22,1194.34),(-181.02,1194.80)],58.9,62.7),
 ('beside the garage gate',[(-52.12,1202.80),(-51.88,1202.67)],69.6,73.3),('landing of the promenade stair',[(-284.35,1111.95),(-283.80,1112.12)],69.3,72.9),
 ('back edge of the west court',[(-175.82,1146.2),(-175.80,1147.56),(-172.96,1149.74),(-172.42,1149.94),(-172.30,1151.6)],65.6,69.4)]
CLOSE_FLOORS=[('under the promenade stair',[(-288.6,1112.25),(-287.35,1111.6),(-286.0,1112.0),(-285.2,1112.7),(-285.4,1113.4),(-286.6,1113.2)],68.95),('under the landing of the promenade stair',[(-283.95,1113.7),(-283.2,1113.7),(-282.9,1114.4),(-283.5,1114.6)],69.1),('behind the glass railing south of the court',[(-132.85,1239.0),(-130.6,1238.0),(-128.8,1238.3),(-128.8,1242.6)],69.3)]
RIM=((-171.5,1166.26),9.3,9.75,73.17)        # pool terrace: a slit of 1 cm runs along the step between its two floors: centre, radii, height of the strip that lies under it
def closings(n0,v0,i0,root=ROOT):
    P=[];N=[];I=[]; b=0
    def quad(c,two=False):
        nonlocal b
        c=np.asarray(c,float); n=sum(np.cross(c[k]-c[0],c[k+1]-c[0]) for k in range(1,len(c)-1)); n/=max(np.linalg.norm(n),1e-9)
        for s in((1,-1) if two else (1,)): P.append(c); N.append(np.tile(n*s,(len(c),1))); f=[(0,k,k+1) for k in range(1,len(c)-1)]; I.extend(b+k for t in f for k in(t if s>0 else t[::-1])); b+=len(c)
    for _,L,y0,y1 in CLOSE_WALLS:
        for (x,z),(u,w) in zip(L,L[1:]): quad([(x,y0,z),(u,y0,w),(u,y1,w),(x,y1,z)],True)
    def plate(q,y):
        q=np.asarray(q,float); a=np.sum(q[:,0]*np.roll(q[:,1],-1)-np.roll(q[:,0],-1)*q[:,1]); q=q if a<0 else q[::-1]; quad([(x,y,z) for x,z in q])
    for _,q,y in CLOSE_FLOORS: plate(q,y)
    (x,z),r0,r1,y=RIM; T=rimfloor(root)
    for a in np.arange(0,360,3.):
        e=np.radians([a,a+3.]); s=[(x+r*np.sin(t),z+r*np.cos(t)) for t in(e[0]+.005,e.mean(),e[1]-.005) for r in(r0-.05,r1+.05)]
        if all(T(*q) for q in s): plate([(x+r*np.sin(t),z+r*np.cos(t)) for r,t in((r0,e[0]),(r1,e[0]),(r1,e[1]),(r0,e[1]))],y); q=[(x+9.5*np.sin(t),z+9.5*np.cos(t)) for t in e]; quad([(q[0][0],y,q[0][1]),(q[1][0],y,q[1][1]),(q[1][0],y+.145,q[1][1]),(q[0][0],y+.145,q[0][1])],True)
    F=json.load(open(HERE+'/mends_slits.json'))['faces'] if os.path.exists(HERE+'/mends_slits.json') else []      # small faces fitted to the edges of narrow openings, measured from where one stands
    for f in F: quad(f['face'],True)
    P=np.concatenate(P); N=np.concatenate(N); d=dict(id=f'patch_{n0}',kind='patch',name='',level=0,landmark=None,v0=v0,vn=len(P),i0=i0,top=0,groups=[dict(surface=11,start=0,count=len(I),top=False)],box=[float(q) for q in (*P.min(0),*P.max(0))],lines=[],area=0.); d['in']=len(I); print(f'closings: {len(CLOSE_WALLS)} walls, {len(CLOSE_FLOORS)} plates, {len(F)} small faces, strip under the pool terrace; {len(I)//3} triangles'); return [d],[P],[N],[np.array(I)]
def rimfloor(root):
    """is the floor of the pool terrace (73.18 to 73.7) the first thing below 74 m here?"""
    from gbin import read_gbin
    l=next(q for q in json.load(open(root+'/public/data/landmarks.json'))['landmarks'] if q['id']=='farallon_plaza'); m,a=read_gbin(root+'/public/data/stream/lm/farallon_plaza_w.gbin'); p=a['pos'].reshape(-1,3).astype(float); c,s=np.cos(l['yaw']),np.sin(l['yaw']); X=p[:,0]*c+p[:,2]*s+(0 if abs(p[:,0]).max()>400 else l['pos'][0]); Z=p[:,2]*c-p[:,0]*s+l['pos'][2]; Y=p[:,1]+l['pos'][1]; t=np.stack([X,Y,Z],1)[a['idx'].reshape(-1,3).astype(int)]; k=(np.abs(t[...,1]-73.4)<.35).all(1)&(np.hypot(t[...,0]-RIM[0][0],t[...,2]-RIM[0][1]).min(1)<30); t=t[k]
    def on(x,z):
        A,B,C=t[:,0],t[:,1],t[:,2]; f=lambda p,q:(q[:,0]-p[:,0])*(z-p[:,2])-(q[:,2]-p[:,2])*(x-p[:,0]); u,v,w=f(A,B),f(B,C),f(C,A); return bool((((u>=0)&(v>=0)&(w>=0))|((u<=0)&(v<=0)&(w<=0))).any())
    return on
def solve(x,z,P):
    """height of the plane of a triangle at a point"""
    a,b,c=P; D=(b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]); u=((x-a[0])*(c[2]-a[2])-(z-a[2])*(c[0]-a[0]))/D; v=((b[0]-a[0])*(z-a[2])-(b[2]-a[2])*(x-a[0]))/D; return a[1]+u*(b[1]-a[1])+v*(c[1]-a[1])
def slope(n):
    """a normal the game still takes for ground (it dresses everything steeper as concrete)"""
    n=np.asarray(n,float); n=n/max(np.linalg.norm(n),1e-9); n=n if n[1]>=0 else -n
    if n[1]<.63: h=np.hypot(n[0],n[2]); n=np.array([n[0]/h*(1-.63**2)**.5,.63,n[2]/h*(1-.63**2)**.5])
    return n
SEAM,CRUMB=.03,.02        # metres and m²: smaller steps between two tiles and smaller openings are not seen
def border(t,s,ax,val):
    """edges of the ground on one border of a tile, (from, to, height, height, surface, normal), and the upright faces that lie in it"""
    on=np.abs(t[...,ax]-val)<.003; k=on.sum(1)>=2; E,W=[],[]
    for q,m,f in zip(t[k],on[k],s[k]):
        n=np.cross(q[1]-q[0],q[2]-q[0])
        for e in range(3):
            if not(m[e] and m[(e+1)%3]): continue
            a,b=q[e],q[(e+1)%3]; a,b=(a,b) if a[2-ax]<b[2-ax] else (b,a)
            if b[2-ax]-a[2-ax]>1e-6: (W if m.all() else E).append((a[2-ax],b[2-ax],a[1],b[1],int(f),n))
    return E,W
def tops(E,u):
    """the highest edge over the middle of every interval: heights at both ends, surface, normal"""
    R=[None]*(len(u)-1); m=(u[1:]+u[:-1])/2
    for a,b,ya,yb,f,n in E:
        for i in np.flatnonzero((m>a)&(m<b)):
            y=[ya+(u[i+j]-a)/(b-a)*(yb-ya) for j in(0,1)]
            if R[i] is None or sum(y)>sum(R[i][0]): R[i]=(y,f,n)
    return R
def seam_strips(A,B,ax,val):
    """A, B = (triangles, surfaces) of two neighbours. [(from, to, (low, low), (high, high), surface, normal)] of everything that is open between them"""
    (EA,WA),(EB,WB)=border(*A,ax,val),border(*B,ax,val)
    if not EA or not EB: return [],[]
    u=np.unique(np.round([v for e in EA+EB+WA+WB for v in e[:2]],6)); ra,rb=tops(EA,u),tops(EB,u); x=[]
    for i,(a,b) in enumerate(zip(ra,rb)):                                                                 # where the two profiles cross, the higher side changes
        if a and b:
            d0,d1=a[0][0]-b[0][0],a[0][1]-b[0][1]
            if d0*d1<0: x.append(u[i]+(u[i+1]-u[i])*d0/(d0-d1))
    if x: u=np.unique(np.concatenate([u,x])); ra,rb=tops(EA,u),tops(EB,u)
    L=[]
    for i,(a,b) in enumerate(zip(ra,rb)):
        if not(a and b): L.append(None); continue
        h,l=(a,b) if sum(a[0])>=sum(b[0]) else (b,a); lo,hi=list(l[0]),list(h[0]); m=(u[i]+u[i+1])/2
        c=[w for w in WA+WB if w[0]<m<w[1]]                                                               # an upright face is there already: only what it leaves open
        if c:
            y=[[w[2]+(v-w[0])/(w[1]-w[0])*(w[3]-w[2]) for w in c] for v in(u[i],u[i+1])]
            if min(y[0])+min(y[1])<=lo[0]+lo[1]+.04: lo=[max(p,min(max(q),r)) for p,q,r in zip(lo,y,hi)]
            elif max(y[0])+max(y[1])>=hi[0]+hi[1]-.04: hi=[min(p,max(min(q),r)) for p,q,r in zip(hi,y,lo)]
        L.append((u[i],u[i+1],lo,hi,h[1],h[2]))
    out=[]; run=[]; key=lambda E:{(round(e[i],3),round(e[i+2],3)) for e in E for i in(0,1)}; same={v for v,_ in key(EA)&key(EB)}; fine=[]
    for e in L+[None]:
        g=max(e[3][0]-e[2][0],e[3][1]-e[2][1]) if e else 0
        if g>.002: run.append(e); continue
        if run and max(max(r[3][0]-r[2][0],r[3][1]-r[2][1]) for r in run)>SEAM: out+=run
        run=[]
    for e in L:                                                                                           # hairlines: the sides have different corners, the edges agree to a few millimetres only
        if e and e not in out and not(round(e[0],3) in same and round(e[1],3) in same): fine.append(e)
    return out,fine
def edgetris(root,k):
    """the triangles of a ground tile that have an edge on its border, and their surfaces"""
    from gbin import read_gbin
    m,a=read_gbin(f'{root}/public/data/ground/{k[0]}_{k[1]}.gbin'); p=a['pos'].reshape(-1,4); G=[g for g in m['groups'] if g['surface']<40]; I=np.concatenate([a['idx'][g['start']:g['start']+g['count']] for g in G]).astype(np.int64).reshape(-1,3); S=np.repeat([g['surface'] for g in G],[g['count']//3 for g in G]); end=round(128/m['qxz'])
    k2=np.any([(p[:,c]==v)[I].sum(1)>=2 for c in(0,2) for v in(0,end)],0); I,S=I[k2],S[k2]; q=p.astype(float); return np.stack([k[0]*128+q[:,0]*m['qxz'],m['y0']+q[:,1]*m['qy'],k[1]*128+q[:,2]*m['qxz']],1)[I],S
def seam_job(a):
    root,K=a; T={}; R=[]
    def tile(k):
        if k not in T: T[k]=edgetris(root,k) if os.path.exists(f'{root}/public/data/ground/{k[0]}_{k[1]}.gbin') else None
        return T[k]
    for k in K:
        for ax,n in((0,(k[0]+1,k[1])),(2,(k[0],k[1]+1))):
            if tile(n) is None: continue
            L,fine=seam_strips(tile(k),tile(n),ax,n[ax//2]*128)
            if sum((l[1]-l[0])*(l[3][0]+l[3][1]-l[2][0]-l[2][1])/2 for l in L)>CRUMB: R.append((k,n,ax,n[ax//2]*128,L,fine))
    return R
def open_seams(root=ROOT):
    """every border between two tiles of the city that is open, with its strips"""
    from multiprocessing import Pool
    K=sorted(tuple(map(int,f[:-5].split('_'))) for f in os.listdir(root+'/public/data/ground') if f.endswith('.gbin')); X=sorted({k[0] for k in K})
    with Pool(min(6,os.cpu_count() or 1)) as p: return sorted((q for r in p.imap_unordered(seam_job,[(root,[k for k in K if k[0]==x]) for x in X]) for q in r),key=lambda q:q[:3])
def faces(Q,name,n0,v0,i0):
    """one piece from quads (four corners, surface, normal), each of them seen and touched from both sides; not a floor, but dressed as ground"""
    P=[];N=[];I={}; b=0
    for c,f,n in Q:
        c=np.asarray(c,float); g=np.cross(c[1]-c[0],c[2]-c[0])+np.cross(c[2]-c[0],c[3]-c[0]); out=[0,1,2,0,2,3] if g @ np.asarray(n)>0 else [0,2,1,0,3,2]
        for t in(out,out[::-1]): P.append(c); N.append(np.tile(n,(4,1))); I.setdefault(f,[]).extend(b+k for k in t); b+=4
    P=np.concatenate(P); N=np.concatenate(N); G=[]; J=[]
    for f in sorted(I): G.append(dict(surface=int(f),start=len(J),count=len(I[f]),top=True)); J+=I[f]
    return dict(id=f'{name}_patch_{n0}',kind='patch',name='',level=0,landmark=None,v0=v0,vn=len(P),i0=i0,top=0,groups=G,box=[float(x) for x in(*P.min(0),*P.max(0))],lines=[],area=0.,**{'in':len(J)}),P,N,np.array(J)
def bank(a,b,la,lb,out,floor):
    """in front of an upright strip from a, b (upper edge) down to the heights la, lb: narrow slopes that run out on the lower ground, so that the look of the ground is not drawn down a wall. out = level direction
    to the lower side, floor(x, z, near) = height of the lower ground. A step under 8 cm needs none"""
    a,b=np.asarray(a,float),np.asarray(b,float); n=max(1,int(np.ceil(np.hypot(*(b-a)[[0,2]])/.5))); R=[]
    for k in range(n+1):
        t=k/n; p=a+(b-a)*t; l=la+(lb-la)*t; h=p[1]-l; q=None
        for d in(.55*h,.35*h,.2*h):
            c=p+out*d; y=floor(c[0],c[2],l)
            if y is not None and h>0 and -.1<p[1]-y<1.7*h+.1: q=np.array([c[0],y-.04,c[2]]); break
        R.append((p,q if q is not None else np.array([p[0],l-.02,p[2]])+out*.01,h))
    return [(p0,p1,q1,q0) for (p0,q0,h0),(p1,q1,h1) in zip(R,R[1:]) if max(h0,h1)>.08]
def nearest(T):
    import rims
    def f(x,z,y):
        k=(T[...,0].min(1)<=x)&(T[...,0].max(1)>=x)&(T[...,2].min(1)<=z)&(T[...,2].max(1)>=z); h=rims.floors(T[k],x,z) if k.any() else []
        return min((float(v) for v in h),key=lambda v:abs(v-y)) if len(h) else None
    return f
def seam_pieces(n0,v0,i0,root=ROOT):
    from holes import tiletris; D,P,N,I=[],[],[],[]
    for a,b,ax,val,L,fine in open_seams(root):
        at=lambda u,y:(val,y,u) if ax==0 else (u,y,val); Q=[([at(u0,hi[0]),at(u1,hi[1]),at(u1,lo[1]-.02),at(u0,lo[0]-.02)],f,slope(n)) for u0,u1,lo,hi,f,n in L]; Q+=[([at(u0,hi[0]),at(u1,hi[1]),at(u1,lo[1]-.05),at(u0,lo[0]-.05)],f,slope(n)) for u0,u1,lo,hi,f,n in fine]
        if any(max(h-l for h,l in zip(e[3],e[2]))>.2 for e in L):                                         # steps of a kerb's height stay upright
            F=[nearest(tiletris(*k)[0]) for k in(a,b)]; EA,_=border(*edgetris(root,a),ax,val)
            for u0,u1,lo,hi,f,n in L:
                y=tops(EA,np.array([u0,u1]))[0]; low=0 if y is None or sum(y[0])<sum(lo)+(sum(hi)-sum(lo))/2 else 1; o=np.zeros(3); o[ax]=1 if low else -1
                Q+=[(c,f,slope(n)) for c in bank(at(u0,hi[0]),at(u1,hi[1]),lo[0],lo[1],o,F[low])]
        d,p,n,i=faces(Q,'seam',n0+len(D),v0,i0); D.append(d); P.append(p); N.append(n); I.append(i); v0+=len(p); i0+=len(i)
        print(f"seam {a[0]}_{a[1]} | {b[0]}_{b[1]}: {len(L)} pieces, {sum(l[1]-l[0] for l in L):.1f} m, up to {max(max(l[3][k]-l[2][k] for k in(0,1)) for l in L):.2f} m high, {len(fine)} hairlines")
    return D,P,N,I
RIMSTRIPS=('tunel_acantilado',)        # landmarks with a slope of their own beside the ground
def rim_strips(n0,v0,i0,root=ROOT):
    import rims; from holes import tiletris; D,P,N,I=[],[],[],[]; L=rims.marks()
    for name in RIMSTRIPS:
        l=L.get(name)
        if not l: continue
        T,hand=rims.solid(l); lo,hi=T.min(1),T.max(1); Q=[]
        for c in l['groundCut']:
            if c['mode']!='hole': continue
            q=np.array(c['poly'],float)
            for tx in range(int((q[:,0].min()-1)//128),int((q[:,0].max()+1)//128)+1):
                for tz in range(int((q[:,1].min()-1)//128),int((q[:,1].max()+1)//128)+1):
                    A,B=rims.pieces(*rims.edge(tx,tz),.5); C=(A+B)/2; near=np.full(len(C),1e9)
                    for a,b in zip(q,np.roll(q,-1,0)): near=np.minimum(near,seg(C[:,[0,2]],a,b))
                    G,S=tiletris(tx,tz); soil=nearest(G); sand=nearest(T[~hand]); gn=np.cross(G[:,1]-G[:,0],G[:,2]-G[:,0]); flat=np.abs(gn[:,1])>1e-6
                    for a,b,m in zip(A[near<.3],B[near<.3],C[near<.3]):
                        k=(lo[:,0]<m[0]+.6)&(hi[:,0]>m[0]-.6)&(lo[:,2]<m[2]+.6)&(hi[:,2]>m[2]-.6); t,h=T[k],hand[k]; d=(b-a)[[0,2]]; d/=np.hypot(*d)
                        for s in(1,-1):
                            n=np.array([-d[1]*s,0,d[0]*s]); y=[]
                            for v in(a+(b-a)*.04,b-(b-a)*.04):
                                w=v+n*.05; e=rims.floors(t[~h],w[0],w[2]); g=rims.floors(t[h],w[0],w[2]); e=[u for u in e if abs(u-v[1])<3 and not any(abs(u-r)<.3 for r in g)]; y.append(max(e) if e else None)      # seen, but nothing to touch at that height: slope, not masonry
                            if None in y or max(abs(y[0]-a[1]),abs(y[1]-b[1]))<.03: continue
                            j=np.flatnonzero(flat&(np.abs(G.mean(1)-m)[:,[0,2]]<4).all(1)); e=min(j,key=lambda j:min(np.linalg.norm(G[j]-m,axis=1).min(),seg(m[None,[0,2]],G[j][0][[0,2]],G[j][1][[0,2]])[0],seg(m[None,[0,2]],G[j][1][[0,2]],G[j][2][[0,2]])[0],seg(m[None,[0,2]],G[j][2][[0,2]],G[j][0][[0,2]])[0]))
                            if y[0]+y[1]<a[1]+b[1]: c4=[a,b,b*[1,0,1]+n*.04+[0,min(y[1],b[1])-.05,0],a*[1,0,1]+n*.04+[0,min(y[0],a[1])-.05,0]]
                            else: c4=[a*[1,0,1]+n*.06+[0,max(y[0],a[1])+.01,0],b*[1,0,1]+n*.06+[0,max(y[1],b[1])+.01,0],b-[0,.1,0],a-[0,.1,0]]
                            Q.append((c4,int(S[e]),slope(gn[e]))); edge_,foot,o,f=(a,b),y,n,sand
                            if y[0]+y[1]>=a[1]+b[1]: edge_,foot,o,f=(np.array([a[0],y[0]+.01,a[2]])+n*.06,np.array([b[0],y[1]+.01,b[2]])+n*.06),(a[1],b[1]),-n,soil
                            Q+=[(c,int(S[e]),slope(gn[e])) for c in bank(*edge_,*foot,o,f)]; break
        if Q: d,p,n,i=faces(Q,'rimstrip',n0+len(D),v0,i0); D.append(d); P.append(p); N.append(n); I.append(i); v0+=len(p); i0+=len(i); print(f'rim strip at {name}: {len(Q)} pieces, box {[round(x,1) for x in d["box"]]}')
    return D,P,N,I
def main(root=ROOT):
    """adds (or renews) the undersides in patch.gbin; run after holes.py --fix"""
    from gbin import read_gbin, write_gbin
    f=root+'/public/data/stream/patch.gbin'; m,a=read_gbin(f); K=[d for d in m['decks'] if not d['id'].startswith(('underside_','riser_','closing_','seam_','rimstrip_'))]; nv=max([d['v0']+d['vn'] for d in K],default=0); ni=max([d['i0']+d['in'] for d in K],default=0)
    D,P,N,I=pieces(len(K),nv,ni,root)
    for d in D: d['id']='underside_'+d['id']
    R=riser_piece(len(K)+len(D),nv+sum(d['vn'] for d in D),ni+sum(d['in'] for d in D),root)
    for d in R[0]: d['id']='riser_'+d['id']
    D+=R[0]; P+=R[1]; N+=R[2]; I+=R[3]
    R=closings(len(K)+len(D),nv+sum(d['vn'] for d in D),ni+sum(d['in'] for d in D),root)
    for d in R[0]: d['id']='closing_'+d['id']
    D+=R[0]; P+=R[1]; N+=R[2]; I+=R[3]
    for make in(seam_pieces,rim_strips): R=make(len(K)+len(D),nv+sum(d['vn'] for d in D),ni+sum(d['in'] for d in D),root); D+=R[0]; P+=R[1]; N+=R[2]; I+=R[3]
    n=np.concatenate([np.column_stack([np.round(q*127),np.full(len(q),127)]) for q in N]) if N else np.zeros((0,4))
    write_gbin(f,dict(v=1,decks=K+D),dict(pos=np.concatenate([a['pos'][:nv*3]]+[q.astype(np.float32).ravel() for q in P]).astype(np.float32),nrm=np.concatenate([a['nrm'][:nv*4],n.astype(np.int8).ravel()]).astype(np.int8),idx=np.concatenate([a['idx'][:ni]]+[q.astype(np.uint32) for q in I]).astype(np.uint32),line=np.zeros(0,np.float32)),gz=True); print(len(K),'pieces kept,',len(D),'mends,',os.path.getsize(f),'bytes')
if __name__=='__main__':
    import sys; sys.path[:0]=[HERE,ROOT+'/tools/common']; 
    if '--seams' in sys.argv:
        for a,b,ax,val,L,_ in open_seams(): print(f'{a[0]}_{a[1]} | {b[0]}_{b[1]}: {sum((l[1]-l[0])*(l[3][0]+l[3][1]-l[2][0]-l[2][1])/2 for l in L):.2f} m2, up to {max(max(l[3][k]-l[2][k] for k in(0,1)) for l in L):.2f} m')
    elif '--list' not in sys.argv: main()
    else:
        import glob; from holes import tiletris; n=0
        for f in sorted(glob.glob(ROOT+'/public/data/ground/*.gbin')):
            tx,tz=map(int,os.path.basename(f)[:-5].split('_')); L=risers(*tiletris(tx,tz))
            if L: c=np.mean([(p+q)/2 for p,q,*_ in L],0); w=sum(float(np.hypot(*(q-p)[[0,2]])) for p,q,*_ in L); n+=len(L); print(f'{tx}_{tz}: {len(L)} edges, {w:.1f} m, around ({c[0]:.0f}, {c[2]:.0f})')
        print(n,'edges in all')
