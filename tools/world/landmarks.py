"""Prepares the hand-built landmarks for streaming: light inside them, far versions, placement lists.
tools/.venv/bin/python tools/world/landmarks.py [id ...] [--force]      (only rebuilds landmarks whose files changed)
in : public/data/landmarks.json, public/models/landmarks/<id>.gmdl + <id>_walk.gmdl
out: public/data/stream/lm/<id>.gbin   render meshes of all levels of detail (large faces of rooms are cut finer) with baked light per vertex: day, lamp, sky; light grid for people and things
     public/data/stream/lm/<id>_w.gbin collision mesh with surface per triangle (written on every run)
     public/data/stream/landmarks.gbin index: doors, lights, effects, materials, far meshes with vertex colours
     geo/build/world/lmprops.json      furniture and plants of the landmarks in world coordinates with light, merged into the prop stream by props_pack.py
Light units: day 1 = illuminance on an unobstructed window pane, lamp 1 = 240 lux (same as src/world/interiors/bake.ts). Bytes: day and lamp are square roots, sky is linear."""
import os, sys, json, time, hashlib, numpy as np
from concurrent.futures import ProcessPoolExecutor
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..')); sys.path[:0]=[os.path.join(ROOT,'tools/common')]
from gbin import read_gbin, write_gbin
PUB=os.path.join(ROOT,'public'); OUT=os.path.join(PUB,'data/stream/lm'); TMP=os.path.join(ROOT,'geo/build/world'); VER=11; LUX1=240.; REAL=.45
PS=dict(asphalt=1,concrete=2,brick=3,plaster=4,glass=5,metal=6,wood=7,soil=8,sand=9,grass=10,water=11,tile=12,flesh=13,rubber=14,plastic=15,foliage=16,ceramic=17,gravel=18,fabric=19,drywall=20,car=21); SURF=dict(stone=2,concrete=2,metal=6,wood=7,glass=5,ceramic=12,tile=12,cloth=19,fabric=19,organic=16,plant=16,water=11,sand=9,soil=8,grass=10,plastic=15,rubber=14,paper=7,plaster=4,brick=3,gravel=18,earth=8,dirt=8,leather=19,foliage=16)
def ps_table():
    t=open(os.path.join(ROOT,'src/core/types.ts'),encoding='utf8').read(); import re; m=re.search(r'export const PS\s*=\s*\{(.*?)\}',t,re.S)
    if m:
        for k,v in re.findall(r'(\w+)\s*:\s*(\d+)',m.group(1)): PS[k]=int(v)
        for k in SURF:
            n=dict(cloth='fabric',organic='foliage',plant='foliage',earth='soil',dirt='soil',leather='fabric',ceramic='tile').get(k,k)
            if n in PS: SURF[k]=PS[n]
ps_table(); AVG={}
def avg_of(s):
    if s not in AVG:
        p=os.path.join(PUB,s); a=[.35,.33,.3]
        if os.path.exists(p):
            m,_=read_gbin(p); a=m.get('avgAlbedo') or a
        AVG[s]=np.array(a[:3],float)
    return AVG[s]
def srgb(l): l=np.clip(l,0,1); return np.where(l<=.0031308,l*12.92,1.055*l**(1/2.4)-.055)
def albedo(m): c=np.array(m.get('baseColor',[1,1,1,1])[:3],float); return np.clip(c*(avg_of(m['set']) if m.get('set') else 1),0,.92)
# ---------------------------------------------------------------- transparent things
def pane(m):
    """(transmittance, ends the ray): window panes of closed walls count as an opening to the outside"""
    n=m['name']; op=m.get('alphaMode','opaque')=='opaque'
    if n in('em_day',) or n.startswith('em_day'): return .8,True
    if n.startswith(('vitral','em_vitral')): return .30,True
    if n.startswith('glass_win') or n.startswith('em_win'): return .62,True
    if m.get('shading')=='glass' or n.startswith('glass'): return (.35 if 'dark' in n else .55 if 'frost' in n else .8),op
    if n=='water': return .8,False
    if m.get('alphaMode') in('mask','blend'): return .55,False
    return 0.,False
def lum(dy): return np.where(dy>0,1.02+.55*np.minimum(1,dy*1.8),np.maximum(.5,1.02+dy*1.5))
class Tracer:
    def __init__(s,V,T,trans,end):
        from embreex import rtcore_scene as rtcs; from embreex.mesh_construction import TriangleMesh
        s.s=rtcs.EmbreeScene(); TriangleMesh(s.s,V[T].astype(np.float32)); s.trans=trans; s.end=end
    def run(s,O,D,far=70.):
        """→ radiance that comes from outside, number of the triangle hit (−1 = left the building), transmittance on the way"""
        n=len(O); L=np.zeros(n); H=np.full(n,-1,np.int64); K=np.ones(n); act=np.arange(n); o=O.astype(np.float32).copy(); d=D.astype(np.float32)
        for it in range(5):
            if not len(act): break
            r=s.s.run(o[act],d[act],dists=np.full(len(act),far,np.float32),output=1); p=r['primID'].astype(np.int64); t=r['tfar']; miss=p<0; a=act[miss]; L[a]=K[a]*lum(d[a,1]); hit=act[~miss]; p=p[~miss]; tr=s.trans[p]; solid=tr<=0; H[hit[solid]]=p[solid]; g=hit[~solid]; K[g]*=tr[~solid]; e=s.end[p[~solid]]; q=g[e]; L[q]=K[q]*lum(d[q,1]); o[hit]+=(t[~miss]+.004)[:,None]*d[hit]; act=g[~e]
        return L,H,K
def cosdirs(n,seed=0):
    i=np.arange(n)+.5; r=np.sqrt(i/n); a=i*2.399963+seed; return np.stack([r*np.cos(a),r*np.sin(a),np.sqrt(np.maximum(0,1-r*r))],1)
def balldirs(n): i=np.arange(n)+.5; y=1-2*i/n; r=np.sqrt(1-y*y); a=i*2.399963; return np.stack([r*np.cos(a),y,r*np.sin(a)],1)
def frame(N): u=np.where(np.abs(N[:,1:2])<.9,np.array([[0,1,0]]),np.array([[1,0,0]])); T=np.cross(u,N); T/=np.maximum(np.linalg.norm(T,axis=1,keepdims=True),1e-9); return T,np.cross(N,T)
def expand(N,dirs,rot): T,B=frame(N); c,s=np.cos(rot)[:,None],np.sin(rot)[:,None]; T,B=T*c+B*s,B*c-T*s; return dirs[None,:,0:1]*T[:,None]+dirs[None,:,1:2]*B[:,None]+dirs[None,:,2:3]*N[:,None]
# ---------------------------------------------------------------- meshes
def groups(meta,arr,name,only=None,skip=None):
    """levels of detail of one model → list of (V,N,UV,C,T,mat per triangle)"""
    m=next((q for q in meta['models'] if q['name']==name),None)
    if not m: return None,[]
    P=arr['pos'].reshape(-1,3); N=arr['nrm'].reshape(-1,4)[:,:3]; U=arr['uv'].reshape(-1,2); C=arr['col'].reshape(-1,4) if 'col' in arr else np.full((len(P),4),255,np.uint8); I=arr['idx']; out=[]
    for l in m['lods']:
        vs=[]; ts=[]; ms=[]; n=0
        for p in l['prims']:
            nn=m['nodes'][p['node']]['name'] if m.get('nodes') else 'root'
            if (only and nn!=only) or (skip and nn in skip): continue
            i=I[p['firstIndex']:p['firstIndex']+p['indexCount']].astype(np.int64); u,j=np.unique(i,return_inverse=True); vs.append(u+p['baseVertex']); ts.append(j.reshape(-1,3)+n); ms.append(np.full(len(i)//3,p['mat'])); n+=len(u)
        if not vs: out.append(None); continue
        v=np.concatenate(vs); out.append(dict(V=P[v].astype(np.float64),N=N[v].astype(np.float32)/127,U=U[v].copy(),C=C[v].copy(),T=np.concatenate(ts),M=np.concatenate(ms),dist=l.get('maxDist')))
    return m,out
def subdivide(G,want):
    """splits edges longer than want(midpoints) → neighbours split the same edges, so no cracks"""
    for it in range(9):
        V,T=G['V'],G['T']; e=np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]); a=np.minimum(e[:,0],e[:,1]); b=np.maximum(e[:,0],e[:,1]); key=a*len(V)+b; uk,inv=np.unique(key,return_inverse=True); ua,ub=uk//len(V),uk%len(V); L=np.linalg.norm(V[ua]-V[ub],axis=1); lim=want((V[ua]+V[ub])/2,L); sp=L>lim
        if not sp.any(): return G
        mid=np.full(len(uk),-1,np.int64); mid[sp]=len(V)+np.arange(sp.sum()); s=np.nonzero(sp)[0]; h=lambda A:np.concatenate([A,((A[ua[s]].astype(np.float64)+A[ub[s]])/2).astype(A.dtype)]); G['V'],G['N'],G['U'],G['C']=h(V),h(G['N']),h(G['U']),h(G['C']); m=mid[inv].reshape(3,-1).T; k=(m>=0).sum(1); t0=[T[k==0]]; m0=[G['M'][k==0]]
        def add(sel,cols):
            for c in cols: t0.append(np.stack([X[sel] for X in c],1)); m0.append(G['M'][sel])
        a0,b0,c0=T[:,0],T[:,1],T[:,2]; ab,bc,ca=m[:,0],m[:,1],m[:,2]; q=k==3; add(q,[(a0,ab,ca),(ab,b0,bc),(ca,bc,c0),(ab,bc,ca)])
        for (x,y,z),(xy,yz,zx) in (((a0,b0,c0),(ab,bc,ca)),((b0,c0,a0),(bc,ca,ab)),((c0,a0,b0),(ca,ab,bc))):
            q=(k==1)&(xy>=0); add(q,[(x,xy,z),(xy,y,z)]); q=(k==2)&(zx<0); add(q,[(xy,y,yz),(x,xy,yz),(x,yz,z)])
        G['T']=np.concatenate(t0); G['M']=np.concatenate(m0)
    return G
def bake(L,mats,LG,lamps):
    """day / lamp / sky for all vertices of the given groups. LG = groups; lamps = [(pos, cd, dir|None, cosOuter, cosInner)]"""
    from scipy.spatial import cKDTree
    # geometry for the rays: middle level of detail of shell and interior
    Vs=[]; Ts=[]; Ms=[]; n=0
    for g in L: Vs.append(g['V']); Ts.append(g['T']+n); Ms.append(g['M']); n+=len(g['V'])
    V=np.concatenate(Vs); T=np.concatenate(Ts); M=np.concatenate(Ms); pn=[pane(m) for m in mats]; tr=np.array([p[0] for p in pn]); en=np.array([p[1] for p in pn]); R=Tracer(V,T,tr[M],en[M]); rho=np.array([float(np.clip(albedo(m)@[.25,.62,.13],.03,.85)) for m in mats]); rng=np.random.default_rng(5)
    a,b,c=V[T[:,0]],V[T[:,1]],V[T[:,2]]; nn=np.cross(b-a,c-a); A=np.linalg.norm(nn,axis=1)/2; ok=(A>1e-6)&(tr[M]<=0); nn/=np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-12)
    # which places are closed in? sphere of rays on a coarse grid, looked up for every vertex
    B=balldirs(40); mn=V.min(0)-1; mx=V.max(0)+1; st=np.array([1.2,1.2,1.2]); dims=np.minimum(np.ceil((mx-mn)/st).astype(int)+1,[140,40,160]); st=(mx-mn)/(dims-1); gp=np.stack(np.meshgrid(*[mn[i]+st[i]*np.arange(dims[i]) for i in range(3)],indexing='ij'),-1).reshape(-1,3); op=np.zeros(len(gp)); up=B[:,1]>-.15
    for i in range(0,len(gp),20000):
        g=gp[i:i+20000]; O=np.repeat(g,up.sum(),0); D=np.tile(B[up],(len(g),1)); l,h,k=R.run(O,D); free=(h<0)&(k>.999); op[i:i+20000]=free.reshape(len(g),-1).mean(1)
    op=op.reshape(dims)
    def openness(p):
        q=(p-mn)/st; i=np.clip(np.floor(q).astype(int),0,dims-2); f=np.clip(q-i,0,1); o=np.zeros(len(p)); w=np.zeros(len(p))
        for k in range(8): d=np.array([k&1,k>>1&1,k>>2&1]); j=i+d; ww=np.prod(np.where(d,f,1-f),1)+1e-6; o+=ww*op[j[:,0],j[:,1],j[:,2]]; w+=ww
        return o/w
    if (op<.12).mean()<.0005 and not lamps: return None
    # patches that carry the bounces
    inside=openness((a+b+c)/3+nn*.4)<.55; sel=ok&inside; AA=np.where(sel,A,0); tot=AA.sum(); per=max(.12,tot/26000) if tot>0 else 1; cnt=np.where(sel,np.maximum(1,np.ceil(AA/per)),0).astype(int); cnt=np.minimum(cnt,900); it=np.repeat(np.arange(len(T)),cnt); S=len(it)
    if S==0: return None
    r1=np.sqrt(rng.random(S)); r2=rng.random(S); sp=a[it]*(1-r1)[:,None]+b[it]*(r1*(1-r2))[:,None]+c[it]*(r1*r2)[:,None]; sn=nn[it]; srho=rho[M[it]]; tree=cKDTree(np.concatenate([sp,sn*1.2],1)); ND=48; dirs=cosdirs(ND)
    def lampE(P,N):
        E=np.zeros(len(P))
        for lp,cd,ld,co,ci,rg in lamps:
            d=lp-P; r=np.linalg.norm(d,axis=1); q=np.nonzero((r<max(rg*1.6,4))&((d*N).sum(1)>0))[0]
            if not len(q): continue
            u=d[q]/r[q,None]; cs=(u*N[q]).sum(1); I=np.full(len(q),cd)
            if ld is not None: ca=-(u@ld); I=I*np.clip((ca-co)/max(ci-co,1e-3),0,1)**1.5
            e=I*cs/np.maximum(r[q]**2,.02); k=e>.05
            if not k.any(): continue
            q=q[k]; h=R.s.run((P[q]+N[q]*.012).astype(np.float32),u[k].astype(np.float32),dists=np.maximum(r[q]-.16,.01).astype(np.float32),output=1)['primID']; vis=np.where(h<0,1.,tr[M[np.maximum(h,0)]]); E[q]+=e[k]*vis
        return E
    E0=np.zeros(S); H=np.full((S,ND),-1,np.int32); W=np.zeros((S,ND),np.float32)
    for i in range(0,S,12000):
        p,q=sp[i:i+12000],sn[i:i+12000]; D=expand(q,dirs,rng.random(len(p))*6.283).reshape(-1,3); O=np.repeat(p+q*.012,ND,0); l,h,k=R.run(O,D); E0[i:i+12000]=l.reshape(-1,ND).mean(1); g=np.nonzero(h>=0)[0]
        if len(g):
            hn=nn[h[g]]; hp=O[g]; o32=hp.astype(np.float32); t=R.s.run(o32,D[g].astype(np.float32),output=1)['tfar']; pos=hp+D[g]*np.minimum(t,70)[:,None]; back=(hn*D[g]).sum(1)>0; _,j=tree.query(np.concatenate([pos,np.where(back[:,None],-hn,hn)*1.2],1),distance_upper_bound=2.5,workers=4); good=(j<S)&~back; H.reshape(-1)[i*ND+g[good]]=j[good]; W.reshape(-1)[i*ND+g[good]]=k[g[good]]
    lampS=lampE(sp,sn); day=E0.copy(); lmp=lampS.copy(); Hs=np.maximum(H,0); w=W*(H>=0)
    for _ in range(5): day=E0+(w*(srho*day)[Hs]).mean(1); lmp=lampS+(w*(srho*lmp)[Hs]).mean(1)
    Bd=srho*day; Bl=srho*lmp
    def gather(P,N,nd,rot,ball=False):
        dd=balldirs(nd) if ball else cosdirs(nd); D=np.tile(dd,(len(P),1)) if ball else expand(N,dd,rot).reshape(-1,3); O=np.repeat(P,nd,0); l,h,k=R.run(O,D); sky=((h<0)&(k>.999)).reshape(-1,nd).mean(1); d=l; m=np.zeros(len(l)); g=np.nonzero(h>=0)[0]; nearhit=np.zeros(len(l))
        if len(g):
            t=R.s.run(O[g].astype(np.float32),D[g].astype(np.float32),output=1)['tfar']; nearhit[g]=t<.13; hn=nn[h[g]]; back=(hn*D[g]).sum(1)>0; pos=O[g]+D[g]*np.minimum(t,70)[:,None]; dist,j=tree.query(np.concatenate([pos,np.where(back[:,None],-hn,hn)*1.2],1),k=2,distance_upper_bound=2.5,workers=4); jj=np.minimum(j,S-1); ww=np.where(j<S,1/(dist+.05),0); s=ww.sum(1); ww/=np.maximum(s,1e-9)[:,None]; kk=np.where(back,0,k[g]); d[g]+=kk*(ww*Bd[jj]).sum(1); m[g]=kk*(ww*Bl[jj]).sum(1)
        return d.reshape(-1,nd).mean(1),m.reshape(-1,nd).mean(1),sky,nearhit.reshape(-1,nd).mean(1)
    # cut large faces of rooms so that light can vary on them, then light every vertex
    for G in LG:
        s=G['seg']; subdivide(G,lambda p,l: np.where(openness(p)<.5,s,1e9)); V2,N2,T2=G['V'],G['N'],G['T']; nv=len(V2); cen=V2[T2].mean(1); ar=np.linalg.norm(np.cross(V2[T2[:,1]]-V2[T2[:,0]],V2[T2[:,2]]-V2[T2[:,0]]),axis=1); best=np.zeros(nv); own=np.zeros(nv,np.int64)
        for k in range(3):
            v=T2[:,k]; o=np.argsort(ar); vv=v[o]; u=np.zeros(nv); u[vv]=ar[o]; i=np.zeros(nv,np.int64); i[vv]=o; q=u>best; best[q]=u[q]; own[q]=i[q]
        d=cen[own]-V2; l=np.linalg.norm(d,axis=1,keepdims=True); P=V2+d/np.maximum(l,1e-6)*np.minimum(l*.12,.05)+N2*.012; key=np.round(np.concatenate([V2*100,N2*8],1)).astype(np.int64); _,f,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.reshape(-1); P=P[f]; Nn=N2[f]/np.maximum(np.linalg.norm(N2[f],axis=1,keepdims=True),1e-6); o=openness(P+Nn*.5); res=np.zeros((len(P),3)); res[:,2]=1; out=G['kind']=='main'; q=np.nonzero(o<(.25 if out else .62))[0]; bur=np.zeros(len(P),bool)
        for i in range(0,len(q),7000):
            z=q[i:i+7000]; dy,lm,sk,nh=gather(P[z],Nn[z],80,rng.random(len(z))*6.283); dl=lampE(P[z],Nn[z]); s0=np.clip((np.maximum(o[z],sk)-.05)/.15,0,1) if out else np.clip((sk-.10)/.45,0,1); s0=s0*s0*(3-2*s0); res[z,0]=dy*(1-s0); res[z,1]=(lm+dl*(1-REAL))/LUX1*(1-s0); res[z,2]=s0; bur[z]=nh>.72
        if bur.any():
            # corners that disappear behind mouldings, furniture or other walls would drag darkness across whole faces
            e=np.concatenate([T2[:,[0,1]],T2[:,[1,2]],T2[:,[2,0]]]); a=inv[e[:,0]]; b=inv[e[:,1]]; w=1/(np.linalg.norm(P[a]-P[b],axis=1)+.05); good=~bur
            for _ in range(5):
                acc=np.zeros((len(P),3)); ww=np.zeros(len(P))
                for u,v in((a,b),(b,a)): k=good[v]&~good[u]; np.add.at(acc,u[k],res[v[k]]*w[k,None]); np.add.at(ww,u[k],w[k])
                f2=ww>0; res[f2]=acc[f2]/ww[f2][:,None]; good|=f2
                if not (~good).any(): break
        # panes let the outside light reach the room side: they only need the sky
        r=res[inv]; r=np.stack([np.sqrt(np.clip(r[:,0],0,1)),np.sqrt(np.clip(r[:,1],0,1)),r[:,2]],1); G['L']=np.round(r*255).astype(np.uint8)
    # light in the air for people, furniture and other loose things
    lo=op<.55; grid=None
    if lo.any():
        i=np.argwhere(lo); g0=np.maximum(i.min(0)-1,0); g1=np.minimum(i.max(0)+1,dims-1); d2=g1-g0+1; idx=np.stack(np.meshgrid(*[np.arange(g0[k],g1[k]+1) for k in range(3)],indexing='ij'),-1).reshape(-1,3); p=mn+idx*st; res=np.zeros((len(p),3)); res[:,2]=1; q=np.nonzero(op[idx[:,0],idx[:,1],idx[:,2]]<.62)[0]
        for k in range(0,len(q),9000):
            z=q[k:k+9000]; dy,lm,sk,_=gather(p[z],None,56,None,True); up3=np.array([[0,1,0],[.8,.2,.55],[-.8,.2,.55],[0,.2,-1.]]); up3/=np.linalg.norm(up3,axis=1,keepdims=True); dl=sum(lampE(p[z],np.repeat(u[None],len(z),0)) for u in up3)/4; s0=np.clip((sk-.12)/.4,0,1); s0=s0*s0*(3-2*s0); res[z]=np.stack([dy*(1-s0)*1.15,(lm+dl)/LUX1*(1-s0),s0],1)
        gg=np.stack([np.sqrt(np.clip(res[:,0],0,1)),np.sqrt(np.clip(res[:,1],0,1)),res[:,2]],1); grid=dict(o=(mn+g0*st),s=st,n=d2,v=np.round(gg*255).astype(np.uint8))
    return grid
def calm(P,N,L,T):
    """single vertices whose baked light sticks out of all their neighbours (hidden behind a picture, touching a lamp) would draw a dark or bright diamond on a plain wall"""
    key=np.round(np.concatenate([P*200,N*6],1)).astype(np.int64); _,f,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.reshape(-1); n=len(f); l=np.zeros((n,3)); c=np.bincount(inv,minlength=n)
    for k in range(3): l[:,k]=np.bincount(inv,L[:,k],n)/c
    e=np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]); a,b=inv[e[:,0]],inv[e[:,1]]; Nn=N[f]/np.maximum(np.linalg.norm(N[f],axis=1,keepdims=True),1e-6); g=(a!=b)&((Nn[a]*Nn[b]).sum(1)>.92); a,b=a[g],b[g]; a,b=np.concatenate([a,b]),np.concatenate([b,a]); u=np.unique(a*n+b); a,b=u//n,u%n; deg=np.bincount(a,minlength=n); o=l.copy()
    for k in range(3):
        lo=np.full(n,1e9); hi=np.full(n,-1e9); np.minimum.at(lo,a,l[b,k]); np.maximum.at(hi,a,l[b,k]); q=deg>=4; o[q,k]=np.clip(l[q,k],lo[q]*.93-1,hi[q]*1.05+2)
    d=np.abs(o-l).max(1); return np.round(np.clip(L+(o-l)[inv],0,255)).astype(np.uint8),d,f
def grid_at(g,p):
    if g is None: return np.array([0,0,255])
    q=(np.asarray(p)-g['o'])/g['s']; n=g['n']
    if (q<-.5).any() or (q>n-.5).any(): return np.array([0,0,255])
    i=np.clip(np.floor(q).astype(int),0,n-2); f=np.clip(q-i,0,1); o=np.zeros(3)
    for k in range(8): d=np.array([k&1,k>>1&1,k>>2&1]); j=i+d; o+=np.prod(np.where(d,f,1-f))*g['v'][(j[0]*n[1]+j[1])*n[2]+j[2]]
    return o
# ---------------------------------------------------------------- one landmark
def stamp(l):
    h=hashlib.sha1(str(VER).encode()); h.update(json.dumps(l,sort_keys=True).encode())
    for k in('model','walk'):
        p=os.path.join(PUB,l[k]); h.update(open(p,'rb').read() if os.path.exists(p) else b'-')
    return h.hexdigest()[:16]
def stands(l):
    """places where somebody can stand: floor points of the walk mesh that one can walk to from the nav points, the doors and the cameras of the model. Eye points in model space"""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; from scipy.spatial import cKDTree
    wm,wa=read_gbin(os.path.join(PUB,l['walk'])); q=groups(wm,wa,wm['models'][0]['name'])[1][0]; V,T=q['V'],q['T']; R=Tracer(V,T,np.zeros(len(T)),np.zeros(len(T),bool)); n=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]); ny=np.abs(n[:,1])/np.maximum(np.linalg.norm(n,axis=1),1e-12); a,b=V.min(0),V.max(0); s=max(.5,((b[0]-a[0])*(b[2]-a[2])/9e4)**.5); X=np.arange(a[0]+.2,b[0],s); Z=np.arange(a[2]+.2,b[2],s); nx,nz=len(X),len(Z); gx,gz=np.meshgrid(X,Z); gx=gx.ravel(); gz=gz.ravel(); y=np.full(nx*nz,b[1]+.5); act=np.arange(nx*nz); C=[];Y=[]
    ray=lambda o,d,far:R.s.run(o.astype(np.float32),np.broadcast_to(np.array(d,np.float32),o.shape).copy(),dists=np.full(len(o),far,np.float32),output=1)
    # One ray can cross separate ceilings, floors and furnishings at every
    # storey. Stopping at layer 14 starves the lower floors of eye samples,
    # causing orient() to turn whole floor plates away from their occupants.
    # Spent rays drop out of act. Each hit advances by at least 12 cm.
    while len(act):
        h=ray(np.stack([gx[act],y[act],gz[act]],1),(0,-1,0),200); p=h['primID'].astype(np.int64); k=p>=0; act=act[k]
        if not len(act): break
        t=h['tfar'][k]; f=p[k]; yy=y[act]-t; up=ny[f]>.6; C.append(act[up]); Y.append(yy[up]); y[act]=yy-.12
    C=np.concatenate(C); Y=np.concatenate(Y); P=np.stack([gx[C],Y,gz[C]],1); hd=ray(P+[0,.22,0],(0,1,0),1.4)['primID'].astype(np.int64)<0; P=P[hd]; C=C[hd]; Y=Y[hd]; o=np.argsort(C,kind='stable'); P,C,Y=P[o],C[o],Y[o]; st=np.searchsorted(C,np.arange(nx*nz+1)); I=[];J=[]
    for dc,ok in((1,(C%nx)<nx-1),(nx,C<nx*(nz-1))):
        m=C+dc; m=np.where(ok,m,0); a0=st[m]; a1=np.where(ok,st[np.minimum(m+1,nx*nz)],a0)
        for k in range(int((a1-a0).max()) if len(a0) else 0): i=np.nonzero(a0+k<a1)[0]; j=a0[i]+k; z=np.abs(Y[i]-Y[j])<.62*max(1,s/.6); I.append(i[z]); J.append(j[z])
    I=np.concatenate(I); J=np.concatenate(J); free=np.ones(len(I),bool)
    for hgt in(.75,1.35):
        A=P[I]+[0,hgt,0]; D=P[J]+[0,hgt,0]-A; L=np.linalg.norm(D,axis=1); free&=R.s.run(A.astype(np.float32),(D/L[:,None]).astype(np.float32),dists=L.astype(np.float32),output=1)['primID'].astype(np.int64)<0
    I,J=I[free],J[free]; cc=connected_components(coo_matrix((np.ones(len(I)),(I,J)),shape=(len(P),len(P))),directed=False)[1]; seed=[p['pos'] for p in l.get('navPoints') or []]; 
    for d in l['doors']: c,w=np.sin(d.get('yaw',0)),np.cos(d.get('yaw',0)); seed+=[[d['pos'][0]+c*k,d['pos'][1],d['pos'][2]+w*k] for k in(-1.2,1.2)]
    tr=cKDTree(P); good=np.zeros(cc.max()+1,bool)
    if seed:
        d,i=tr.query(np.array(seed,float),k=3,distance_upper_bound=1.6); good[cc[i[d<9]]]=True
    size=np.bincount(cc); good|=size*s*s>max(60,.12*len(P)*s*s); E=P[good[cc]]+[0,1.62,0]
    cam=[c['eye'] for c in l.get('cams') or []]
    return np.concatenate([E,np.array(cam,float).reshape(-1,3)])
def rim(l):
    """eye points round the place on the terrain, and in the air above it, in model space"""
    a,b=np.array(l['bounds']['min'],float),np.array(l['bounds']['max'],float); c,s=np.cos(l['yaw']),np.sin(l['yaw']); p=np.array(l['pos'],float); O=[]
    def level(x,z): wx=p[0]+x*c+z*s; wz=p[2]-x*s+z*c; return np.maximum(ground(wx,wz),0)-p[1]
    for r in(3,12,40):
        t=(np.arange(40)+.5)/40*4; k=t.astype(int); f=t-k; x0,x1,z0,z1=a[0]-r,b[0]+r,a[2]-r,b[2]+r; x=np.choose(k,[x0+(x1-x0)*f,x1+0*f,x1-(x1-x0)*f,x0+0*f]); z=np.choose(k,[z0+0*f,z0+(z1-z0)*f,z1+0*f,z1-(z1-z0)*f]); O.append(np.stack([x,level(x,z)+1.65,z],1))
    g=np.linspace(0,1,5); gx,gz=np.meshgrid(a[0]+(b[0]-a[0])*g,a[2]+(b[2]-a[2])*g)
    for h in(10,45): O.append(np.stack([gx.ravel(),np.full(25,b[1]+h),gz.ravel()],1))
    w=np.arange(16)/16*2*np.pi; m=(a+b)/2; e=np.linalg.norm(b-a)/2+35; O.append(np.stack([m[0]+np.cos(w)*e,np.full(16,b[1]+18.),m[2]+np.sin(w)*e],1)); return np.concatenate(O),level
def orient(L,mats,l):
    """every face is looked at from the places where people really are (floors that can be reached, the streets around, the air above): what is seen from behind gets a second face 2.5 mm in front of the back. Otherwise one looks through the walls, because backs are not drawn"""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; from scipy.spatial import cKDTree; import landmark_eyes,landmark_keep
    # solid is what the game draws solid: a lit window (em_win) lets light through in the light bake, but nobody looks through it
    like=os.environ.get('LANDMARK_SIDES')=='as_before' and os.path.exists(os.path.join(OUT,l['id']+'.gbin'))
    rng=np.random.default_rng(11); inn=stands(l); out,level=rim(l); inn=inn[rng.permutation(len(inn))[:9000]]; ti=cKDTree(inn) if len(inn) else None; to=cKDTree(out); soft=landmark_keep.soft(mats); two=np.array([bool(m.get('doubleSided')) for m in mats]); turned=doubled=0; lv=max(q['lod'] for q in L)+1; kinds={}
    def clear(g,sel,N,ar):
        """how far in front of the back a new side may stand: 2.5 mm, but behind a surface of another material that lies there already and looks the same way (a painted board on a wall must not vanish under the back of the next wall)"""
        off=np.full(len(sel),.0025); f=np.nonzero(sel)[0]; H=[q for q in L if q['lod']==g['lod']]; T=np.concatenate([q['V'][q['T']] for q in H]); M=np.concatenate([q['M'] for q in H]); n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12); S=landmark_eyes.scene((T+n[:,None]*.0005).astype(np.float32)); X=g['V'][g['T'][f]]
        for w in((1/3,1/3,1/3),(.8,.1,.1),(.1,.8,.1),(.1,.1,.8),(.45,.45,.1),(.45,.1,.45),(.1,.45,.45)):
            c=np.tensordot(X,np.array(w),(1,0)); live=np.arange(len(f)); t=np.zeros(len(f))
            for _ in range(6):
                h=S.run((c[live]-N[f[live]]*(.007-t[live,None])).astype(np.float32),N[f[live]].astype(np.float32),dists=np.maximum(.011-t[live],1e-5).astype(np.float32),output=1); p=h['primID'].astype(np.int64); z=(p>=0)&(p<len(T)); live=live[z]; p=p[z]; t[live]+=h['tfar'][z]+.0004; s=((n[p]*N[f[live]]).sum(1)<-.99)&(M[p]!=g['M'][f[live]]); np.minimum.at(off,f[live[s]],.007-(t[live[s]]-.0004)-.0005-.0035); live=live[~s]
                if not len(live): break
        return off
    def other(g,sel,N,ar,off=None,mat=None):
        """a second face in front of the back of the chosen ones; off = metres per face, mat = its material (-1: that of the front)"""
        off=clear(g,sel,N,ar) if off is None else off
        Q=g['T'][sel]; u,x=np.unique(Q,return_inverse=True); x=x.reshape(-1,3)[:,::-1]; key=np.unique(np.round(g['V'][u]*400).astype(np.int64),axis=0,return_inverse=True)[1].reshape(-1); d=np.zeros((key.max()+1,3)); fn=-N[sel]
        for c in range(3): np.add.at(d,key[np.unique(Q,return_inverse=True)[1].reshape(-1,3)[:,c]],fn*ar[sel][:,None])
        ks=key[np.unique(Q,return_inverse=True)[1].reshape(-1)]; wa=np.repeat(ar[sel],3); move=np.bincount(ks,wa*np.repeat(off[sel],3),len(d))/np.maximum(np.bincount(ks,wa,len(d)),1e-12); d*=(move/np.maximum(np.linalg.norm(d,axis=1),1e-9))[:,None]; face=np.zeros((len(u),3)); np.add.at(face,x.reshape(-1),np.repeat(fn*ar[sel][:,None],3,0)); nn=g['N'][u].copy(); nn[(nn*face).sum(1)<0]*=-1; b0=len(g['V']); g['V']=np.concatenate([g['V'],g['V'][u]+d[key]]); g['N']=np.concatenate([g['N'],nn.astype(g['N'].dtype)]); g['U']=np.concatenate([g['U'],g['U'][u]]); g['C']=np.concatenate([g['C'],g['C'][u]]); g['T']=np.concatenate([g['T'],x+b0]); g['M']=np.concatenate([g['M'],g['M'][sel] if mat is None else np.where(mat[sel]>=0,mat[sel],g['M'][sel])])
    for q in L: kinds.setdefault((q['kind'],q.get('nm','')),{})[q['lod']]=q
    def parts(g):
        """patches: triangles of one material that share an edge (walked in opposite directions) and bend less than 32 degrees"""
        key=np.round(g['V']*400).astype(np.int64); vi=np.unique(key,axis=0,return_inverse=True)[1].reshape(-1); t=vi[g['T']]; m=len(t); A,B,C=(g['V'][g['T'][:,k]] for k in range(3)); N=np.cross(B-A,C-A); N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12); nv=int(vi.max())+1; mm=np.repeat(g['M'].astype(np.int64)[None],3,0).reshape(-1); e0=np.concatenate([t[:,0],t[:,1],t[:,2]]); e1=np.concatenate([t[:,1],t[:,2],t[:,0]]); f=np.tile(np.arange(m),3); fw=(e0*nv+e1); bw=(e1*nv+e0); o=np.lexsort((mm,fw)); fs=fw[o]; q=np.searchsorted(fs,bw); q=np.minimum(q,len(fs)-1); hit=fs[q]==bw; i=f[hit]; j=f[o[q[hit]]]; k=(g['M'][i]==g['M'][j])&((N[i]*N[j]).sum(1)>.85); i=i[k]; j=j[k]
        return connected_components(coo_matrix((np.ones(len(i)),(i,j)),shape=(m,m)),directed=False)[1],i,j,t
    # every place where somebody can stand, also in rooms that no path reaches (landmark_keep.eyes; the check after the bake takes other places), and, if there is a file, the places measured by landmark_eyes.py on the walk mesh together with the ground of the city (cm, model space).  stands() alone asks some 20 of its places per face: walls in narrow passages stayed open
    ef=os.path.join(ROOT,'assets_src/landmarks/build',l['id']+'_eyes.npz'); look=landmark_keep.eyes(l,10**9,11,1.).astype(np.float32); earth=landmark_eyes.scene(landmark_eyes.ground(l))
    if os.path.exists(ef):
        z=np.load(ef)
        if str(z['walk'])!=hashlib.sha1(open(os.path.join(PUB,l['walk']),'rb').read()).hexdigest(): raise SystemExit(f"{l['id']}: the walk mesh has changed since the standing places were measured. Run first: tools/.venv/bin/python tools/world/landmark_eyes.py {l['id']}")
        look=np.concatenate([look,z['eye'].astype(np.float32)/100])
    for v in range(lv):
        G=[k[min(v,max(k))] for k in kinds.values()]; o=np.cumsum([0]+[len(g['V']) for g in G]); V=np.concatenate([g['V'] for g in G]); T=np.concatenate([g['T']+o[i] for i,g in enumerate(G)]); M=np.concatenate([g['M'] for g in G]); k=~soft[M]; R=Tracer(V,T[k],np.zeros(k.sum()),np.zeros(k.sum(),bool))
        oT=np.cumsum([0]+[len(g['T']) for g in G]); HF=np.zeros(len(T),int); HK=np.zeros(len(T),int); NT=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]); NT/=np.maximum(np.linalg.norm(NT,axis=1,keepdims=True),1e-12); room=np.concatenate([np.full(len(g['T']),g['kind']=='int') for g in G])
        # as the game draws it: with the rooms, and the last level also without them (phone, distance)
        for sub in [k]+([k&~room] if v==lv-1 and room.any() else []):
            kt=np.nonzero(sub)[0]; kt=np.concatenate([kt,-kt[two[M[kt]]]-1]); t0=np.where(kt<0,-kt-1,kt); nn=NT[t0]*np.where(kt<0,-1,1)[:,None]; tt=V[T[t0]]+nn[:,None]*.002; S0=landmark_eyes.scene(tt.astype(np.float32))   # of two faces back to back the one that looks at you is met first
            for az in range(0,360,6):
                for n_el,el in enumerate([-60,-40,-25,-14,-7,-2,3,9,20,45,70]):
                    a=np.radians(az+(n_el*2.3)%6+rng.random(len(look))*3); e=np.radians(el+rng.random(len(look))*5-2.5); d=np.column_stack([np.sin(a)*np.cos(e),np.sin(e),np.cos(a)*np.cos(e)]).astype(np.float32); h=S0.run(look,d,dists=np.full(len(look),90,np.float32),output=1); p=h['primID'].astype(np.int64); z=np.nonzero((p>=0)&(p<len(kt)))[0]; z=z[h['tfar'][z]<landmark_eyes.dist(earth,look[z],d[z],90.)]; p=p[z]; c=(nn[p]*d[z]).sum(1); q=t0[p]; HF+=np.bincount(q[c<-.03],minlength=len(T)); HK+=np.bincount(q[c>.01],minlength=len(T))
        for g in G:
            if g['lod']!=v: continue
            A,B,C=(g['V'][g['T'][:,k]] for k in range(3)); N=np.cross(B-A,C-A); ar=np.linalg.norm(N,axis=1)/2; N/=np.maximum(ar[:,None]*2,1e-12); ok=(ar>4e-6)&~two[g['M']]&~soft[g['M']]; q=np.nonzero(ok)[0]
            if not len(q): continue
            many=np.where(ar[q]>8,12,np.where(ar[q]>.6,4,1)); own=np.repeat(q,many); r1=np.sqrt(rng.random(len(own)))*.96; r2=rng.random(len(own)); one=many[np.searchsorted(q,own)]==1; r1[one]=2/3; r2[one]=.5; S=A[own]*(1-r1)[:,None]+B[own]*(r1*(1-r2))[:,None]+C[own]*(r1*r2)[:,None]; F=np.zeros(len(ar)); K=np.zeros(len(ar))
            for i in range(0,len(S),30000):
                p=S[i:i+30000]; w=own[i:i+30000]; E=[]; X=[]
                if ti is not None:
                    d,j=ti.query(p,k=min(14,len(inn)),distance_upper_bound=60,workers=4); j=j.reshape(len(p),-1); j[j>=len(inn)]=-1; E.append(np.where(j[...,None]>=0,inn[np.maximum(j,0)],np.nan)); E.append(inn[rng.integers(0,len(inn),(len(p),6))]); X+=[False]*E[0].shape[1]+[False]*6
                d,j=to.query(p,k=4,workers=4); E.append(out[j]); E.append(out[rng.integers(0,len(out),(len(p),5))]); X+=[True]*9; E=np.concatenate(E,1); X=np.array(X); nv=E.shape[1]; D=E-p[:,None]; r=np.linalg.norm(D,axis=2); D/=np.maximum(r,1e-6)[...,None]; cs=(D*N[w][:,None]).sum(2); use=np.isfinite(r)&(np.abs(cs)>.02)&(r>.12); a,b=np.nonzero(use); sg=np.sign(cs[a,b]); P=p[a]+N[w[a]]*(sg*.003)[:,None]; h=R.s.run(P.astype(np.float32),D[a,b].astype(np.float32),dists=(r[a,b]-.03).astype(np.float32),output=1)['primID'].astype(np.int64); see=h<0; far=X[b]&see
                if far.any():
                    # views from outside do not go through the hill
                    z=np.nonzero(far)[0]; hid=np.zeros(len(z),int)
                    for f in(.06,.14,.25,.4,.6,.8): t=P[z]+D[a[z],b[z]]*(r[a[z],b[z]]*f)[:,None]; hid+=level(t[:,0],t[:,2])>t[:,1]+.4
                    see[z[hid>1]]=False
                wt=np.abs(cs[a,b])/(r[a,b]**2+.5)*see; np.add.at(F,w[a],np.where(sg>0,wt,0)); np.add.at(K,w[a],np.where(sg<0,wt,0))
            cnt=np.bincount(own,minlength=len(ar)); F/=np.maximum(cnt,1); K/=np.maximum(cnt,1)
            z=next(n for n,q in enumerate(G) if q is g); hk=HK[oT[z]:oT[z+1]]; F+=HF[oT[z]:oT[z+1]]*1e-3; K+=hk*1e-3
            cc,i,j,t=parts(g); n=cc.max()+1; sF=np.bincount(cc,F*ar,n); sK=np.bincount(cc,K*ar,n); sA=np.bincount(cc,ar*ok,n); eps=2e-5; bad=(sK>eps*sA)&(sF<.05*sK)&(sF<eps*sA)&(sA>0); bt=bad[cc]&ok
            # single sheets: what is seen from behind, its neighbours in the same patch as well
            # that nobody was found in front of a face is no proof (some 20 of 9,000 places are asked): its front stays, whoever stands behind it gets a face of their own. Faces were turned round here until 29 Dec, which opened walls at six landmarks
            e=((K>eps)&(K>.015*np.minimum(F,1e9))|bt)&ok
            e|=(hk>0)&ok
            if like: e&=~standing(g,l)
            if g['ref']: turned+=int(bt.sum())
            sel=e.copy()
            for _ in range(2): m=sel[i]|sel[j]; sel[i[m]]=True; sel[j[m]]=True
            sel&=ok
            if like: sel&=~standing(g,l)
            if sel.any():
                other(g,sel,N,ar)
                if g['ref']: doubled+=int(sel.sum())
    doubled+=kept(L,mats,l,two,other)
    return turned,doubled,len(inn)
def standing(g,l):
    """which faces of the new model lie on a face (front or back) of the bake in use: with LANDMARK_SIDES=as_before these keep exactly the sides they have there, only new and changed walls are looked at afresh"""
    import landmark_eyes
    if 'stands' not in g or len(g['stands'])!=len(g['T']):
        m,a=read_gbin(os.path.join(OUT,l['id']+'.gbin')); P=a['pos'].reshape(-1,3); O=[(P[q['v']:q['v']+q['nv']]/65535*np.array(q['ext'])+q['min'])[a['idx'][q['i']:q['i']+q['ni']].reshape(-1,3).astype(np.int64)] for q in m['groups'] if q['lod']==g['lod'] and q['kind']==g['kind']]
        if not O: g['stands']=np.zeros(len(g['T']),bool); return g['stands']
        T=g['V'][g['T']]; n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12); S=landmark_eyes.scene(np.concatenate(O).astype(np.float32)); r=np.zeros(len(T),int)
        for w in((1/3,1/3,1/3),(.6,.2,.2),(.2,.6,.2),(.2,.2,.6)): r+=S.run((np.tensordot(T,np.array(w),(1,0))+n*.009).astype(np.float32),(-n).astype(np.float32),dists=np.full(len(T),.018,np.float32),output=1)['primID'].astype(np.int64)>=0
        g['stands']=r>=3
    return g['stands']
def kept(L,mats,l,two,other):
    """a side that the bake in use shows stays: every face of that file is looked up in the new model; if only the back of the same wall is there, it gets that side too. No sampling of standing places can miss it"""
    import landmark_eyes,landmark_keep; po=os.path.join(OUT,l['id']+'.gbin')
    if not os.path.exists(po): return 0
    m,a=read_gbin(po); P=a['pos'].reshape(-1,3); n_=0; meant=landmark_keep.meant(l); was=os.path.join(PUB,'data/stream/landmarks.gbin'); name={x['name']:i for i,x in enumerate(mats)}
    om=next((q['materials'] for q in read_gbin(was)[0]['list'] if q['id']==l['id']),mats) if os.path.exists(was) else mats; same=np.array([name.get(x['name'],-1) for x in om])      # a panel of another colour in front of a wall is not the wall
    for lod,kind in sorted({(q['lod'],q['kind']) for q in L}):
        G=[q for q in L if q['lod']==lod and q['kind']==kind]; O=[]; OM=[]
        for q in m['groups']:
            if q['lod']==lod and q['kind']==kind: i=a['idx'][q['i']:q['i']+q['ni']].reshape(-1,3).astype(np.int64); O.append((P[q['v']:q['v']+q['nv']]/65535*np.array(q['ext'])+q['min'])[i]); OM.append(same[a['mat'][q['v']:q['v']+q['nv']][i[:,0]]])
        if not O: continue
        O=np.concatenate(O); OM=np.concatenate(OM); on=np.cross(O[:,1]-O[:,0],O[:,2]-O[:,0]); oa=np.linalg.norm(on,axis=1)/2; k=oa>1e-4; O=O[k]; OM=OM[k]; on=on[k]/oa[k,None]/2; x=np.minimum(np.ceil(oa[k]/.15),60).astype(int)-4; x=np.repeat(np.arange(len(O)),np.maximum(x,0)); w=np.random.default_rng(5).dirichlet((1,1,1),len(x))      # four points on every face, one for every 0.15 m² on a large one, and along its edges, 3 cm inside: a panel in front may leave only a margin open
        big=np.nonzero(oa[k]>.3)[0]
        for e in range(3):
            A_,B_,C_=O[big,e],O[big,(e+1)%3],O[big,(e+2)%3]; ln=np.linalg.norm(B_-A_,axis=1); nn=np.clip(np.ceil(ln/.25),2,60).astype(int); z=np.repeat(np.arange(len(big)),nn); at_=np.arange(len(z))-np.repeat(np.cumsum(nn)-nn,nn); f=np.minimum(.03/np.maximum(2*oa[k][big]/np.maximum(ln,1e-6),1e-6),.3)[z]; u=(at_+.5)/nn[z]
            q_=np.zeros((len(z),3)); q_[:,e]=(1-u)*(1-f); q_[:,(e+1)%3]=u*(1-f); q_[:,(e+2)%3]=f; x=np.concatenate([x,big[z]]); w=np.concatenate([w,q_])
        c=np.concatenate([np.tensordot(O,np.array(w_),(1,0)) for w_ in((1/3,1/3,1/3),(.7,.15,.15),(.15,.7,.15),(.15,.15,.7))]+[(O[x]*w[:,:,None]).sum(1)]); on=np.concatenate([np.tile(on,(4,1)),on[x]]); OM=np.concatenate([np.tile(OM,4),OM[x]]); k=~landmark_keep.inside(l,c,meant); c=c[k]; on=on[k]; OM=OM[k]
        T=np.concatenate([q['V'][q['T']] for q in G]); M=np.concatenate([q['M'] for q in G]); at=np.cumsum([0]+[len(q['T']) for q in G]); N=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); ar=np.linalg.norm(N,axis=1)/2; N/=np.maximum(ar[:,None]*2,1e-12)
        # faces that look one way and faces that look the other way are searched apart: two in one plane hide each other from a ray. Three directions at right angles, every point takes the one it is clearest in
        A3=np.linalg.qr(np.array([[.61,.53,.59],[-.7,.71,.1],[.2,.3,-.9]]).T)[0].T; S={}; dot=on@A3.T; ax=np.abs(dot).argmax(1); side=dot[np.arange(len(on)),ax]>0; tf=N@A3.T
        for k in range(3):
            for v in(True,False): f=np.nonzero((tf[:,k]>0)==v)[0]; S[k,v]=(landmark_eyes.scene(T[f].astype(np.float32)) if len(f) else None,f)
        def walk(w,same):
            """(point, face, metres in front of (+) or behind (-) the old face) of all faces that look the same or the other way, from 16 mm in front to 24 mm behind"""
            R=[]
            for k in range(3):
                for v in(True,False):
                    live=w[(ax[w]==k)&(side[w]==v)]; sc,f=S[k,v==same]
                    if sc is None: continue
                    t=np.zeros(len(live)); last=np.full(len(live),-1)
                    for _ in range(60):
                        if not len(live): break
                        h=sc.run((c[live]+on[live]*(.016-t[:,None])).astype(np.float32),(-on[live]).astype(np.float32),dists=np.maximum(.04-t,1e-6).astype(np.float32),output=1); q=h['primID'].astype(np.int64); z=(q>=0)&(q<len(f)); live=live[z]; q=f[q[z]]; t=t[z]+h['tfar'][z]; last=last[z]; d=(N[q]*on[live]).sum(1); g=(q!=last)&((d>.9) if same else (d<-.9)); R.append(np.column_stack([live[g],q[g],.016-t[g]])); last=q; t+=.00008
            R=np.concatenate(R) if R else np.zeros((0,3)); return R[:,0].astype(np.int64),R[:,1].astype(np.int64),R[:,2]
        w,q,h=walk(np.arange(len(c)),True); has=np.zeros(len(c),bool); has[w[(M[q]==OM[w])|(np.abs(h)<.0006)]]=True; full=np.zeros(len(c),bool); full[w[np.abs(h)<.002]]=True      # another surface in exactly that plane: a second one would only flicker
        w=np.nonzero(~has)[0]; x=np.random.default_rng(9).normal(0,.002,(len(w),3)); c0=c; c=c.copy(); c[w]+=x-on[w]*(x*on[w]).sum(1)[:,None]; w,q,h=walk(w,True); has[w[(M[q]==OM[w])|(np.abs(h)<.0006)]]=True; c=c0      # once more 2 mm beside: a ray slips through the seam of two faces
        w,q,h=walk(np.nonzero(~has)[0],False); z=two[M[q]]; has[w[z&(M[q]==OM[w])]]=True; full[w[z&(np.abs(h)<.002)]]=True; z=~has[w]&(M[q]==OM[w]); mine=np.zeros(len(c),bool); mine[w[z]]=True
        top=np.full(len(c),-1.); np.maximum.at(top,w[z],h[z]); near=z&(h>top[w]-.004); hi=q[near]; ho=np.where(h[near]>top[w[near]]-.0006,h[near],top[w[near]]-.002)      # several faces of one wall within 4 mm all get it, the front one a little ahead
        z=~has[w]&~mine[w]&~full[w]&(np.abs(h)<.002); paint=np.full(len(T),-1); paint[q[z]]=OM[w[z]]; hi=np.concatenate([hi,q[z]]); ho=np.concatenate([ho,h[z]])      # the back had another material than the front: the front in the same plane gets it
        ho=-ho; z=np.lexsort((ho,hi)); hi=hi[z]; ho=ho[z]; need,z0,zn=np.unique(hi,return_index=True,return_counts=True); off=np.full(len(T),.0025); off[need]=np.clip(ho[z0+zn//2],-.02,.02)      # where the bake in use has that side: what lies in front of what stays as it is
        # several faces of one wall within 4 mm all get it
        for i,q in enumerate(G):
            x=need[(need>=at[i])&(need<at[i+1])]; sel=np.zeros(at[i+1]-at[i],bool); sel[x-at[i]]=True; sel&=ar[at[i]:at[i+1]]>4e-6
            if sel.any():
                n0=N[at[i]:at[i+1]]; a0=ar[at[i]:at[i+1]]; other(q,sel,n0,a0,off[at[i]:at[i+1]],paint[at[i]:at[i+1]]); n_+=int(sel.sum()) if q.get('ref') else 0; print(f"   {l['id']} level {lod} {kind}: {int(sel.sum())} sides of the bake in use added",flush=True)
    return n_
def far_mesh(g,mats,target):
    """strongly reduced shell with colours in the vertices"""
    import meshoptimizer as mo
    T=g['T']; M=g['M']; keep=np.array([not(m.get('shading')=='glass' and m.get('baseColor',[1,1,1,1])[3]<.5) for m in mats])[M]; T=T[keep]; M=M[keep]
    col=np.array([srgb(albedo(m)) for m in mats]); gl=np.array([m['name'].startswith(('glass','vitral','em_win','em_vitral')) for m in mats]); cor=T.reshape(-1); P=g['V'][cor]; N=g['N'][cor]; ao=g['C'][cor,3:4]/255.; tint=g['C'][cor,:3]/255.; c=col[np.repeat(M,3)]*np.sqrt(np.clip(ao,.3,1))*tint; w=gl[np.repeat(M,3)].astype(float)[:,None]
    key=np.round(np.concatenate([P*200,N*3,c*24,w],1)).astype(np.int64); _,f,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); idx=inv.reshape(-1).astype(np.uint32); P=P[f].astype(np.float32); N=N[f]; c=c[f]; w=w[f]; n=len(P); tgt=min(len(idx),target*3)
    if tgt<len(idx):
        out=np.zeros(len(idx),np.uint32); k=mo.simplify(out,idx,P,target_index_count=tgt,target_error=.03); out=out[:k].copy()
        if k>tgt*1.4:
            o2=np.zeros(len(out),np.uint32); k=mo.simplify_sloppy(o2,out,P,target_index_count=tgt,target_error=.08); out=o2[:k] if k>300 else out
        idx=out
    u,j=np.unique(idx,return_inverse=True); return P[u],np.round(N[u]*127).astype(np.int8),np.round(np.clip(np.concatenate([c[u],w[u]],1),0,1)*255).astype(np.uint8),j.astype(np.uint32)
def walk_surface(l):
    """Weld walk vertices to a half millimetre. Preserve the per-triangle surface."""
    wm,wa=read_gbin(os.path.join(PUB,l['walk']))
    _,g=groups(wm,wa,wm['models'][0]['name'])
    q=g[0]
    surface=np.array([SURF.get(m.get('surface','stone'),2) for m in wm['materials']],np.uint8)[q['M']]
    pos=q['V'].astype(np.float32)
    u,j=np.unique(np.round(pos*2000).astype(np.int64),axis=0,return_index=True,return_inverse=True)[1:]
    faces=j.reshape(-1)[q['T']]
    ok=(faces[:,0]!=faces[:,1])&(faces[:,1]!=faces[:,2])&(faces[:,0]!=faces[:,2])
    return pos[u],faces[ok].astype(np.uint32),surface[ok]

def walk(l):
    """Collision mesh, always written. Surface numbers follow PS in src/core/types.ts."""
    id=l['id']
    V,T,s=walk_surface(l)
    write_gbin(os.path.join(OUT,id+'_w.gbin'),dict(id=id,v=VER),dict(pos=V.ravel(),idx=T.ravel(),ps=s),gz=True)
    return cover(l,V,T,s)

def check_stream(sources):
    """A moved ramp can have the same origin and door count as a stale collider."""
    far,_=read_gbin(os.path.join(PUB,'data/stream/landmarks.gbin'))
    manifest={l['id']:l for l in far['list']}
    errors=[]
    total=0
    for l in sources:
        key=l['id']
        if manifest.get(key,{}).get('stamp')!=stamp(l):
            errors.append(f'{key}: outdated render or collision source')
        for material in manifest.get(key,{}).get('materials',[]):
            texture=material.get('set')
            if texture and not os.path.isfile(os.path.join(PUB,texture)):
                errors.append(f'{key}: missing texture {texture}')
        meta,arrays=read_gbin(os.path.join(OUT,key+'_w.gbin'))
        if (meta['id'],meta['v'])!=(key,VER):
            errors.append(f'{key}: wrong collision header')
        V,T,s=walk_surface(l)
        for field,expected in [('pos',V),('idx',T),('ps',s)]:
            if not np.array_equal(expected.ravel(),arrays[field]):
                errors.append(f'{key}: stale collision {field}')
        total+=len(T)
    if errors:
        raise SystemExit('\n'.join(errors)+'\nRebuild with tools/.venv/bin/python tools/world/landmarks.py')
    print(f'Checked {len(sources)} landmark sources and {total:,} streamed collision triangles')

def cover(l,V,T,ps):
    """0.25 m raster of the ground that lies under floors of the landmark: nothing grows and no litter lies there"""
    import cv2
    c,sn=np.cos(l['yaw']),np.sin(l['yaw']); W=np.stack([l['pos'][0]+V[:,0]*c+V[:,2]*sn,l['pos'][1]+V[:,1],l['pos'][2]-V[:,0]*sn+V[:,2]*c],1).astype(float); A,B,C=(W[T[:,k]] for k in range(3)); n=np.cross(B-A,C-A); up=n[:,1]/np.maximum(np.linalg.norm(n,axis=1),1e-12); ce=(A+B+C)/3; dy=ce[:,1]-ground(ce[:,0],ce[:,2]); soft=np.isin(ps,[SURF[k] for k in('grass','soil','sand','gravel','foliage')]); ok=(up>.6)&(dy>np.where(soft,.32,.08))&(dy<2.6); T=T[ok]
    if not len(T): return None
    P=W[:,[0,2]]; a=np.floor(P[np.unique(T)].min(0)*4)/4-.5; b=np.ceil(P[np.unique(T)].max(0)*4)/4+.5; nx,nz=((b-a)*4).astype(int); m=np.zeros((nz,nx),np.uint8); q=np.round(((P-a)*4-.5)*16).astype(np.int32)
    for t in T: cv2.fillConvexPoly(m,q[t],1,shift=4)
    return dict(id=l['id'],x=float(a[0]),z=float(a[1]),nx=int(nx),nz=int(nz)),m.ravel()
_G=None
def ground(x,z):
    """height of the street level (without the 0.15 m of pavements)"""
    global _G
    if _G is None: m,a=read_gbin(os.path.join(PUB,'data/height.gbin')); _G=(m,a['h'].reshape(m['nz'],m['nx']))
    m,H=_G; fx=np.clip((x-m['x0'])/m['step'],0,m['nx']-1.001); fz=np.clip((z-m['z0'])/m['step'],0,m['nz']-1.001); i=fx.astype(int); j=fz.astype(int); a=fx-i; b=fz-j; g=lambda q,r:H[q,r].astype(float); return (g(j,i)*(1-a)*(1-b)+g(j,i+1)*a*(1-b)+g(j+1,i)*(1-a)*b+g(j+1,i+1)*a*b)*m['scale']+m['offset']
def shader_col(C,M,mats):
    """material.wgsl multiplies by the SQUARE of the vertex colour; the models store it linear. Without the root every paint colour is too dark and too strong. Foliage keeps its wind data"""
    o=C.copy(); k=np.array([m.get('shading')!='foliage' for m in mats])[M]; o[k,:3]=np.round(np.sqrt(C[k,:3]/255.)*255).astype(np.uint8); return o
# Deep rooms one looks into from the street through a door that stands open. The game cuts a large room into pieces and leaves out a piece when the roofs in front of it are higher; the church's own front
# then hides its choir although the door is open. One triangle without area from corner to corner (of the room turned into the world, that is where the game cuts) gives every piece the box of the whole room, so the room is drawn as a whole or not at all.
OPEN_ROOM=('iglesia_milagrosa',)
def one(l,force=False):
    t0=time.time(); id=l['id']; st=stamp(l); po=os.path.join(OUT,id+'.gbin'); side=os.path.join(TMP,'lm_'+id+'.npz')
    if not force and os.path.exists(po) and os.path.exists(side):
        z=np.load(side,allow_pickle=True)
        if str(z['stamp'])==st: return id,side,f'{id}: unchanged'
    meta,arr=read_gbin(os.path.join(PUB,l['model'])); mats=meta['materials']; names=[m['name'] for m in meta['models']]; lens={a['node'] for a in l.get('anim') or [] if a['node'] not in names}; doors={d.get('model') for d in l['doors']}|{a['node'] for a in l.get('anim') or [] if a['node'] in names}; sets=[]
    for nm in names:
        if nm in doors: continue
        kind='int' if nm==l.get('interiorModel') or nm.endswith('_int') else 'main'; m,g=groups(meta,arr,nm,skip=lens); sets.append((kind,nm,m,g))
    LG=[]; tr=[]
    for kind,nm,m,g in sets:
        for i,q in enumerate(g):
            if q is None: continue
            q['seg']=[1.7,3.4,7][min(i,2)] if kind=='int' else [2.4,5,1e9][min(i,2)]; q['kind']=kind; q['nm']=nm; q['lod']=i; q['ref']=i==min(1 if kind=='main' else 0,len(g)-1); LG.append(q)
    turned,doubled,eyes=orient(LG,mats,l)
    for q in LG:
        if q['ref']: tr.append({k:q[k].copy() for k in('V','T','M')})
    lamps=[]
    for q in l['lights']:
        if q['when']=='day' or q['type']=='beam': continue
        cone=np.radians(q.get('cone',180))/2; full=q['type']=='point'; cd=q['lumens']/(4*np.pi) if full else q['lumens']/(2*np.pi*(1-np.cos(min(cone,1.45)))); d=None if full else np.array(q['dir'],float)/np.linalg.norm(q['dir']); lamps.append((np.array(q['pos'],float),cd,d,np.cos(cone),np.cos(cone*.6),q['range']))
    grid=bake(tr,mats,LG,lamps)
    # single moving parts and door leaves keep their own small meshes
    for d in sorted(x for x in doors if x in names):
        m,g=groups(meta,arr,d); 
        for i,q in enumerate(g):
            if q is not None: q.update(kind='door:'+d,lod=i); LG.append(q)
    for nd in lens:
        m,g=groups(meta,arr,sets[0][1],only=nd); n=next(x for x in m['nodes'] if x['name']==nd)
        for i,q in enumerate(g):
            if q is not None: q.update(kind='node:'+nd,lod=i,pivot=n['t']); LG.append(q)
    if id in OPEN_ROOM:
        for q in LG:
            if q['kind']!='int': continue
            b=len(q['V']); cy,sy=np.cos(l['yaw']),np.sin(l['yaw']); w=q['V']@np.array([[cy,0,-sy],[0,1,0],[sy,0,cy]]); ends=np.stack([w.min(0),w.max(0)])@np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]]); q['V']=np.concatenate([q['V'],ends.astype(q['V'].dtype)])
            for k in('N','U','C','L'):
                if k in q: q[k]=np.concatenate([q[k],q[k][:1],q[k][:1]])
            q['T']=np.concatenate([q['T'],np.array([[b,b+1,b+1]],q['T'].dtype)]); q['M']=np.concatenate([q['M'],np.array([np.bincount(q['M']).argmax()],q['M'].dtype)])
    pos=[]; nrm=[]; uv=[]; col=[]; lig=[]; idx=[]; mt=[]; gm=[]; nv=ni=0
    for q in LG:
        o=np.argsort(q['M'],kind='stable'); T=q['T'][o]; M=q['M'][o]; u,j=np.unique(T.reshape(-1),return_inverse=True); vm=np.zeros(len(q['V']),np.int64); bad=len(np.unique(np.stack([T.reshape(-1),np.repeat(M,3)],1),axis=0))!=len(u)
        if bad: k=np.unique(np.stack([T.reshape(-1),np.repeat(M,3)],1),axis=0,return_inverse=True); u=k[0][:,0]; vmat=k[0][:,1]; j=k[1].reshape(-1)
        else: vm[T.reshape(-1)]=np.repeat(M,3); vmat=vm[u]
        if 'L' in q: q['L']=calm(q['V'],q['N'],q['L'].astype(float),q['T'])[0]
        P=q['V'][u]; a=P.min(0); b=P.max(0); ex=np.maximum(b-a,1e-3); pos.append(np.round((P-a)/ex*65535).astype(np.uint16)); nrm.append(np.round(np.clip(q['N'][u],-1,1)*127).astype(np.int8)); uv.append(q['U'][u].astype(np.float32)); col.append(shader_col(q['C'][u],vmat,mats)); lig.append(q['L'][u] if 'L' in q else np.tile(np.array([0,0,255],np.uint8),(len(u),1))); idx.append(j.astype(np.uint32)); mt.append(vmat.astype(np.uint16)); g=dict(kind=q['kind'],lod=q['lod'],dist=q.get('dist'),v=nv,nv=len(u),i=ni,ni=len(j),min=[round(float(x),4) for x in a],ext=[round(float(x),4) for x in ex]); 
        if 'pivot' in q: g['pivot']=q['pivot']
        gm.append(g); nv+=len(u); ni+=len(j)
    out=dict(pos=np.concatenate(pos).ravel(),nrm=np.concatenate(nrm).ravel(),uv=np.concatenate(uv).ravel(),col=np.concatenate(col).ravel(),light=np.concatenate(lig).ravel(),mat=np.concatenate(mt),idx=np.concatenate(idx)); mm=dict(id=id,v=VER,groups=gm)
    if grid is not None: mm['grid']=dict(o=[round(float(x),3) for x in grid['o']],s=[round(float(x),4) for x in grid['s']],n=[int(x) for x in grid['n']]); out['grid']=grid['v'].ravel()
    fresh=os.path.join(TMP,'lm_'+id+'.fresh.gbin'); size=write_gbin(fresh,mm,out,gz=True); import buried; buried.file(fresh)   # columns that start under the floor of a room do not see the sky
    # a new bake takes the place of the old one only if no wall and no floor that people see is lost (landmark_keep.py; reasons for what is meant to go: assets_src/landmarks/keep.json)
    was=os.path.join(PUB,'data/stream/landmarks.gbin'); before=next((q['materials'] for q in read_gbin(was)[0]['list'] if q['id']==id),None) if os.path.exists(po) and os.path.exists(was) else None
    if before:
        import landmark_keep; lost,n=landmark_keep.compare(po,fresh,l,before,mats)
        if lost: raise RuntimeError(f'REFUSED, the old file stays (the new one: {fresh}). '+landmark_keep.say(id,lost,n))
        other,n=landmark_keep.painted(po,fresh,l,before,mats); part=sum(q[2] for q in other)/max(n,1); print(landmark_keep.hues(id,other,n),flush=True)
        if part>landmark_keep.HUES: raise RuntimeError(f'REFUSED, the old file stays (the new one: {fresh}). '+landmark_keep.hues(id,other,n))
    import shutil; shutil.move(fresh,po)
    # far version
    mains=[g for k,_,_,g in sets if k=='main']; last=[x for x in mains[0] if x is not None][-1]; ext=max(l['bounds']['max'][i]-l['bounds']['min'][i] for i in range(3)) if l.get('bounds') else 50; fp,fn,fc,fi=far_mesh(last,mats,int(np.clip(ext*38,1200,6500)))
    c,sn=np.cos(l['yaw']),np.sin(l['yaw']); R=lambda p:[l['pos'][0]+p[0]*c+p[2]*sn,l['pos'][1]+p[1],l['pos'][2]-p[0]*sn+p[2]*c]; pr=[]
    for q in l['props']+(l.get('plants') or []): w=R(q['pos']); g=grid_at(grid,np.array(q['pos'])+[0,.45,0]); pr.append([q['id'],*[round(x,3) for x in w],round(q.get('yaw',0)+l['yaw'],4),q.get('scale',1),q.get('variant',-1),*[int(x) for x in g],q.get('drop',0)])
    keep={k:l.get(k) for k in('id','name','pos','yaw','bounds','doors','lights','fx','anim','zones','interior','footprint')}; keep['doorLight']=[[int(x) for x in grid_at(grid,np.array(d['pos'])+[0,1.2,0])] for d in l['doors']]; keep['materials']=mats; keep['stats']=l.get('stats')
    np.savez(side,stamp=st,meta=json.dumps(keep),fp=fp,fn=fn,fc=fc,fi=fi,props=json.dumps(pr)); return id,side,f"{id}: {size/1e6:.1f} MB, {nv} vertices, light grid {mm.get('grid',{}).get('n')}, far {len(fi)//3} triangles, {turned} faces only seen from behind, {doubled} sheets with two faces (seen from {eyes} places), {time.time()-t0:.0f} s"
def main():
    a=[x for x in sys.argv[1:] if not x.startswith('--')]; force='--force' in sys.argv; os.makedirs(OUT,exist_ok=True); os.makedirs(TMP,exist_ok=True); L=[l for l in json.load(open(os.path.join(PUB,'data/landmarks.json')))['landmarks'] if l['pos'][1] is not None and os.path.exists(os.path.join(PUB,l['model'])) and os.path.exists(os.path.join(PUB,l['walk'])) and l.get('bounds')]
    if a: todo=[l for l in L if l['id'] in a]
    else: todo=L
    if '--check' in sys.argv:
        if a and set(a)!={l['id'] for l in todo}:
            raise SystemExit('A requested landmark is missing source geometry')
        return check_stream(todo)
    with ProcessPoolExecutor(3) as ex:
        for id,side,msg in ex.map(one,todo,[force]*len(todo)): print(msg,flush=True)
    cov=[q for q in (walk(l) for l in L) if q]; write_gbin(os.path.join(PUB,'data/stream/cover.gbin'),dict(v=VER,step=.25,list=[q[0] for q in cov]),dict(c=np.concatenate([q[1] for q in cov])),gz=True)
    TILED=('adobe','cobble','concrete','dust','granite','hydraulic','mosaic','mud','paver','plaster','render','rock','roof','sand','shingle','stone','stucco','terracotta','track','turf','wood_deck','corrugated','church_floor','terrazzo','tile_'); STOCH=('adobe_top','dust','mud_plaster','plaster','render_grey','sand','stucco','concrete_smooth','track')
    CLEAN={'palacio_municipal':('stucco',)}          # freshly painted walls (photographs of Sept 2021): without `metres` the shader draws no dust runs on them; their uv is already in repeats
    def metres(m,id):
        s=m.get('set') or ''
        if not s.startswith('tex/landmarks/'): return m
        n=os.path.basename(s); p=os.path.join(PUB,s)
        if n.startswith(CLEAN.get(id,('-',))): return m
        if n.startswith(TILED) and os.path.exists(p):
            k=float(read_gbin(p)[0].get('metres') or 1)
            if abs(k-1)>.01: m={**m,'metres':round(k,3),'stoch':n.startswith(STOCH)}
        return m
    metas=[]; props=[]; P=[];N=[];C=[];I=[]; nv=ni=0
    for l in L:
        s=os.path.join(TMP,'lm_'+l['id']+'.npz')
        if not os.path.exists(s): continue
        z=np.load(s,allow_pickle=True); m=json.loads(str(z['meta'])); m['materials']=[metres(q,l['id']) for q in m['materials']]; m['stamp']=str(z['stamp']); m['far']=[nv,len(z['fp']),ni,len(z['fi'])]; m['skipDecks']=l.get('skipDecks') or []; m['span']=bool(m['skipDecks']) or l['id']=='muelle_trastienda'; metas.append(m); P.append(z['fp']); N.append(z['fn'][:,:3]); C.append(z['fc']); I.append(z['fi']); nv+=len(z['fp']); ni+=len(z['fi']); props+=json.loads(str(z['props']))
    b=write_gbin(os.path.join(PUB,'data/stream/landmarks.gbin'),dict(v=VER,list=metas),dict(pos=np.concatenate(P).astype(np.float32).ravel(),nrm=np.concatenate(N).ravel(),col=np.concatenate(C).ravel(),idx=np.concatenate(I)),gz=True); json.dump(props,open(os.path.join(TMP,'lmprops.json'),'w')); print(f'{len(metas)} landmarks, index {b/1e6:.2f} MB, far {ni//3} triangles, {len(props)} props')
if __name__=='__main__': main()
