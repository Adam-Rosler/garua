"""A new bake of a landmark must not lose a wall or a floor that people see.
tools/.venv/bin/python tools/world/landmark_keep.py OLD.gbin NEW.gbin <landmark id> [materials of the old one: its landmarks.gbin]
landmarks.py asks this before a new file takes the place of the old one.  From every standing place of the walk mesh (also rooms that no path reaches) somebody looks round, 15 m far, at every level of detail, and at the last level without its rooms, as the phone draws it.
The game does not draw the back of a face, so a back counts as nothing here too.  Lost: a look that ended on the front of a wall and now goes on for more than a metre, or a floor under one's feet that is not drawn any more (25 cm).  A look that only slips past an edge is no loss: four more looks 3 cm beside it have to say the same.
A wall that is taken away on purpose is written down with its reason in assets_src/landmarks/keep.json:  {"<id>": [{"box": [x0,y0,z0,x1,y1,z1], "why": "…"}]}  (city metres)"""
import sys,os,json,math,numpy as np
from embreex.rtcore_scene import EmbreeScene; from embreex.mesh_construction import TriangleMesh
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(os.path.dirname(HERE)); sys.path[:0]=[HERE,ROOT+'/tools/common']; from gbin import read_gbin; import landmark_eyes
FAR=15.; SOFT=('glass','foliage','hair','water')
def dirs():
    o=[(0,-1,0)]
    for e,n in((0,40),(-18,20),(18,20),(38,8),(70,4)): c,s=math.cos(math.radians(e)),math.sin(math.radians(e)); o+=[(c*math.cos(2*math.pi*(k+.31)/n),s,c*math.sin(2*math.pi*(k+.31)/n)) for k in range(n)]
    return np.array(o)
D=dirs()
def soft(mats):
    """materials one can see through in the game"""
    return np.array([q.get('alphaMode')=='blend' or bool(q.get('transmission')) or q.get('shading') in SOFT or 'glass' in q['name'] or q['name'].startswith('vitral') for q in mats])
class Shape:
    """what the game draws of one level: every face from its front only"""
    def __init__(s,f,mats,lod,kinds):
        m,a=read_gbin(f); P=a['pos'].reshape(-1,3); see=soft(mats); two=np.array([bool(q.get('doubleSided')) for q in mats]); T=[]; B=[]; W=[]
        for g in m['groups']:
            if g['lod']!=lod or g['kind'] not in kinds: continue
            v=slice(g['v'],g['v']+g['nv']); p=P[v]/65535*np.array(g['ext'])+g['min']; i=a['idx'][g['i']:g['i']+g['ni']].reshape(-1,3).astype(np.int64); k=a['mat'][v][i[:,0]]; i=i[~see[k]]; k=k[~see[k]]; T.append(p[i]); B.append(two[k]); W.append(k)
        s.ok=bool(T) and sum(map(len,T))>0
        if not s.ok: return
        T=np.concatenate(T); B=np.concatenate(B); n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); a=np.linalg.norm(n,axis=1); k=a>1e-7; T,B,n=T[k],B[k],n[k]/a[k,None]; W=np.concatenate(W)[k]; s.m=np.concatenate([W,W[B]]); T=np.concatenate([T,T[B][:,::-1]]); n=np.concatenate([n,-n[B]]); s.n=n; s.T=T+n[:,None]*.002; s.s=EmbreeScene(); TriangleMesh(s.s,np.ascontiguousarray((T+n[:,None]*.002).astype(np.float32)))   # two faces back to back in one plane: the one that looks at you is met first
    def look(s,o,d,far,mat=False):
        """distance to the first front, inf if there is none within far"""
        out=np.full(len(o),np.inf); m=np.full(len(o),-1); at=np.zeros(len(o)); live=np.arange(len(o))
        for _ in range(200):
            if not len(live): break
            h=s.s.run(np.ascontiguousarray((o[live]+d[live]*at[live,None]).astype(np.float32)),np.ascontiguousarray(d[live].astype(np.float32)),dists=np.maximum(far[live]-at[live],1e-3).astype(np.float32),output=1); p=h['primID'].astype(np.int64); hit=(p>=0)&(p<len(s.n)); live=live[hit]; p=p[hit]; t=at[live]+h['tfar'][hit]; f=(s.n[p]*d[live]).sum(1)<-1e-4; out[live[f]]=t[f]; m[live[f]]=s.m[p[f]]; at[live[~f]]=t[~f]+.00003; live=live[~f]; live=live[at[live]<far[live]]
        return (out,m) if mat else out
    def exact(s,o,d,far):
        """is there a front within far? Double precision, every face: the ray library works in single precision and misses now and then beside the long edges of very large faces"""
        r=np.zeros(len(o),bool)
        for i in range(len(o)):
            c=s.n@d[i]; k=np.nonzero(c<-1e-4)[0]; T=s.T[k]; n=s.n[k]; t=((T[:,0]-o[i])*n).sum(1)/c[k]; z=(t>0)&(t<far[i]); T=T[z]; n=n[z]; q=o[i]+d[i]*t[z][:,None]; ok=np.ones(len(T),bool)
            for j in range(3): ok&=(np.cross(T[:,(j+1)%3]-T[:,j],q-T[:,j])*n).sum(1)>=0
            r[i]=ok.any()
        return r
    def tie(s,o,d,t,m,names):
        """does a face of material m lie in the same plane (0.6 mm) as the first one at distance t? Then it was chance which of the two one saw. Every material is asked for itself: of two faces in one plane a ray finds only one"""
        r=np.zeros(len(o),bool)
        for x in np.unique(m):
            f=np.nonzero(names[s.m]==x)[0]
            if not len(f): continue
            sc=EmbreeScene(); TriangleMesh(sc,np.ascontiguousarray(s.T[f].astype(np.float32))); live=np.nonzero(m==x)[0]; at=t-.006
            for _ in range(60):
                if not len(live): break
                h=sc.run(np.ascontiguousarray((o[live]+d[live]*at[live,None]).astype(np.float32)),np.ascontiguousarray(d[live].astype(np.float32)),dists=np.maximum(t[live]+.006-at[live],1e-6).astype(np.float32),output=1); p=h['primID'].astype(np.int64); z=(p>=0)&(p<len(f)); live=live[z]; p=f[p[z]]; at[live]+=h['tfar'][z]; v=(s.n[p]*d[live]).sum(1); r[live[(v<-1e-4)&(np.abs(at[live]-t[live])*np.abs(v)<.0006)]]=True; at[live]+=.00005
        return r
def eyes(L,most=6000,seed=5,step=1.5):
    """one standing place per 1.5 m with head room, everywhere on the walk mesh"""
    W=landmark_eyes.walkmesh(os.path.join(ROOT,'public',L['walk']),L['id']); n=np.cross(W[:,1]-W[:,0],W[:,2]-W[:,0]); a=np.linalg.norm(n,axis=1); T=W[np.abs(n[:,1])>.7*np.maximum(a,1e-9)].astype(float); a=np.linalg.norm(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]),axis=1)/2; rng=np.random.default_rng(seed); k=np.repeat(np.arange(len(T)),np.clip(np.ceil(a*3),1,4000).astype(int)); r=np.sqrt(rng.random(len(k))); q=rng.random(len(k)); p=T[k,0]*(1-r)[:,None]+T[k,1]*(r*(1-q))[:,None]+T[k,2]*(r*q)[:,None]
    S=landmark_eyes.scene(W.astype(np.float32)); p=p[landmark_eyes.dist(S,p+[0,.1,0],(0,1,0),1.6)>1.55]; p=p[np.unique(np.round(p/[step,1.,step]).astype(int),axis=0,return_index=True)[1]]; return (p if len(p)<=most else p[rng.permutation(len(p))[:most]])+[0,1.6,0]
def meant(L):
    """boxes (city metres) with walls that are taken away on purpose"""
    f=ROOT+'/assets_src/landmarks/keep.json'; return json.load(open(f)).get(L['id'],[]) if os.path.exists(f) else []
def inside(L,p,boxes):
    """which points (model space) lie in one of the boxes"""
    c,s=math.cos(L['yaw']),math.sin(L['yaw']); q=np.column_stack([L['pos'][0]+p[:,0]*c+p[:,2]*s,L['pos'][1]+p[:,1],L['pos'][2]-p[:,0]*s+p[:,2]*c]); r=np.zeros(len(p),bool)
    for b in boxes: r|=((q>=np.array(b['box'][:3]))&(q<=np.array(b['box'][3:]))).all(1)
    return r
def compare(old,new,L,mold,mnew,levels=None):
    """[(level, place in the city, number of looks)] of what is lost, and how many looks were compared"""
    E=eyes(L); G=landmark_eyes.scene(landmark_eyes.ground(L)) if len(landmark_eyes.ground(L)) else None; o=np.repeat(E,len(D),0); d=np.tile(D,(len(E),1)); down=np.tile(np.arange(len(D))==0,len(E)); far=np.where(down,2.2,FAR)
    if G is not None: far=np.minimum(far,np.concatenate([landmark_eyes.dist(G,E,q,FAR+1) for q in D]).reshape(len(D),-1).T.reshape(-1)+.02)
    lv=sorted({g['lod'] for g in read_gbin(old)[0]['groups'] if g['kind'] in('main','int')}); c,s=math.cos(L['yaw']),math.sin(L['yaw']); X=[]; n=0
    for lod,kinds in [(q,('main','int')) for q in lv]+[(lv[-1],('main',))]:
        A=Shape(old,mold,lod,kinds); B=Shape(new,mnew,lod,kinds)
        if not A.ok: continue
        a=A.look(o,d,far); z=np.nonzero(np.isfinite(a))[0]; n+=len(z); more=np.where(down[z],.25,1.); b=B.look(o[z],d[z],a[z]+more) if B.ok else np.full(len(z),np.inf); z=z[~np.isfinite(b)]
        if not len(z): continue
        u=np.cross(d[z],np.where(np.abs(d[z][:,1:2])>.9,[[1.,0,0]],[[0,1.,0]])); u/=np.linalg.norm(u,axis=1)[:,None]; w=np.cross(u,d[z]); sure=np.ones(len(z),bool); more=np.where(down[z],.25,1.)
        for q in(u,-u,w,-w):
            e=d[z]*a[z,None]+q*.03; r=np.linalg.norm(e,axis=1); e/=r[:,None]; h=A.look(o[z],e,r+.3); sure&=np.isfinite(h)&~np.isfinite(B.look(o[z],e,r+more) if B.ok else np.full(len(z),np.inf))
        z=z[sure]; z=z[~B.exact(o[z],d[z],a[z]+np.where(down[z],.25,1.))] if B.ok and len(z)<2000 else z; p=o[z]+d[z]*a[z,None]; p=np.column_stack([L['pos'][0]+p[:,0]*c+p[:,2]*s,L['pos'][1]+p[:,1],L['pos'][2]-p[:,0]*s+p[:,2]*c]); name=f'{lod}'+('' if 'int' in kinds else ' without rooms'); X+=[(name,*q) for q in p]
    X=[x for x in X if not any(all(q['box'][i]<=x[1+i]<=q['box'][i+3] for i in range(3)) for q in meant(L))]; cell={}
    for x in X: cell.setdefault((x[0],*[round(v/1.5) for v in x[1:]]),[]).append(x[1:])
    return sorted(((k[0],[round(float(v),1) for v in np.mean(q,0)],len(q)) for k,q in cell.items()),key=lambda q:-q[2]),n
HUES=.001      # share of the looks that may show another material than before
def painted(old,new,L,mold,mnew):
    """[(level, place in the city, number of looks, material before, material now)] where the same place (within 3 cm) now shows another material, and how many looks were compared.  A new side a few mm in front of a painted board would hide it: nothing is lost, but the colour is wrong"""
    E=eyes(L); rng=np.random.default_rng(4); E=E[rng.permutation(len(E))[:4000]]; N=len(E)*120; o=np.repeat(E,120,0); a=rng.random(N)*2*np.pi; e=np.radians(rng.triangular(-60,-5,70,N)); d=np.column_stack([np.sin(a)*np.cos(e),np.sin(e),np.cos(a)*np.cos(e)]); far=np.full(N,30.); names={}; nm=lambda M:np.array([names.setdefault(q['name'],len(names)) for q in M]); mo,mn=nm(mold),nm(mnew); c,s=math.cos(L['yaw']),math.sin(L['yaw']); X=[]; n=0
    for lod in sorted({g['lod'] for g in read_gbin(old)[0]['groups'] if g['kind'] in('main','int')}):
        A=Shape(old,mold,lod,('main','int')); B=Shape(new,mnew,lod,('main','int'))
        if not(A.ok and B.ok): continue
        (ta,ma),(tb,mb)=A.look(o,d,far,True),B.look(o,d,far,True); z=np.nonzero(np.isfinite(ta)&np.isfinite(tb))[0]; z=z[np.abs(ta[z]-tb[z])<.03]; n+=len(z); ma=mo[ma[z]]; mb=mn[mb[z]]; k=ma!=mb; k[np.nonzero(k)[0]]=~(A.tie(o[z[k]],d[z[k]],ta[z[k]],mb[k],mo)|B.tie(o[z[k]],d[z[k]],tb[z[k]],ma[k],mn)); p=o[z[k]]+d[z[k]]*ta[z[k],None]; p=np.column_stack([L['pos'][0]+p[:,0]*c+p[:,2]*s,L['pos'][1]+p[:,1],L['pos'][2]-p[:,0]*s+p[:,2]*c]); X+=[(lod,*q,x,y) for q,x,y in zip(p,ma[k],mb[k])]
    X=[x for x in X if not any(all(q['box'][i]<=x[1+i]<=q['box'][i+3] for i in range(3)) for q in meant(L))]; cell={}; name=list(names)
    for x in X: cell.setdefault((x[0],x[4],x[5],*[round(v/2) for v in x[1:4]]),[]).append(x[1:4])
    return sorted(((k[0],[round(float(v),1) for v in np.mean(q,0)],len(q),name[k[1]],name[k[2]]) for k,q in cell.items()),key=lambda q:-q[2]),n
def hues(id,other,n): return f'{id}: {sum(q[2] for q in other)} of {n} looks at the same place show another material ({sum(q[2] for q in other)/max(n,1)*100:.3f} %)'+''.join(f'; level {a} at {tuple(p)} {x} -> {y} ({k})' for a,p,k,x,y in other[:8])
def say(id,lost,n): return f'{id}: {n} looks at walls and floors compared, '+('nothing lost' if not lost else f'{sum(q[2] for q in lost)} lost at {len(lost)} places: '+'; '.join(f'level {a} at {tuple(p)} ({k})' for a,p,k in lost[:12]))
if __name__=='__main__':
    old,new,id=sys.argv[1:4]; L=next(l for l in json.load(open(ROOT+'/public/data/landmarks.json'))['landmarks'] if l['id']==id); M=lambda f:next(l for l in read_gbin(f)[0]['list'] if l['id']==id)['materials']; mo=M(sys.argv[4] if len(sys.argv)>4 else ROOT+'/public/data/stream/landmarks.gbin'); mn=M(sys.argv[5]) if len(sys.argv)>5 else mo
    lost,n=compare(old,new,L,mo,mn); print(say(id,lost,n)); sys.exit(bool(lost))
