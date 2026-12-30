"""Reference reader for the SHIPPED character files (gmdl, gtex, skeleton.json, *.gbin animation packs) - pure numpy, no dependency on the build pipeline.
This is the exact maths a runtime needs: decode clip -> local rotations -> FK with the avatar class' bind offsets -> skin matrices -> linear blend skinning."""
import os, sys, json, gzip, struct, numpy as np
ROOT=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..')); PUB=os.path.join(ROOT,'public')
_T={'f32':np.float32,'f16':np.float16,'i8':np.int8,'u8':np.uint8,'i16':np.int16,'u16':np.uint16,'i32':np.int32,'u32':np.uint32}
def gbin(path):
    d=open(path,'rb').read(); d=gzip.decompress(d) if d[:2]==b'\x1f\x8b' else d; m,v,n,_=struct.unpack('<4sIII',d[:16]); assert m==b'GBIN',path
    j=json.loads(d[16:16+n]); return j['meta'],{k:np.frombuffer(d,_T[s['t']],s['n'],16+n+s['o']) for k,s in j['arrays'].items()}
def qmul(a,b):
    ax,ay,az,aw=np.moveaxis(a,-1,0); bx,by,bz,bw=np.moveaxis(b,-1,0); return np.stack([aw*bx+ax*bw+ay*bz-az*by,aw*by-ax*bz+ay*bw+az*bx,aw*bz+ax*by-ay*bx+az*bw,aw*bw-ax*bx-ay*by-az*bz],-1)
def qrot(q,v): u=q[...,:3]; t=2*np.cross(u,v); return v+q[...,3:]*t+np.cross(u,t)
def qmat(q):
    x,y,z,w=np.moveaxis(q,-1,0); return np.stack([np.stack([1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],-1),np.stack([2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],-1),np.stack([2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)],-1)],-2)
class Skeleton:
    def __init__(s,js,cls=None):
        s.names=[j['name'] for j in js['joints']]; s.parent=[j['parent'] for j in js['joints']]; s.ix={n:i for i,n in enumerate(s.names)}; c=js['classes'][cls] if cls else js; n=len(s.names); s.js=js; s.cls=cls
        s.t=np.array(c['t'],float).reshape(n,3); s.r=np.array(c['r'],float).reshape(n,4); s.ib=np.array(c['invBind'],float).reshape(n,3,4); s.h=c['pelvisHeight']
_sk={}
def human(cls):
    if 'js' not in _sk: _sk['js']=json.load(open(os.path.join(PUB,'chars/skeleton.json')))
    return Skeleton(_sk['js'],cls)
def fk(sk,rot,root):
    """rot (F,J,4) local, root (F,3) pelvis position -> world pos (F,J,3), rot (F,J,4)"""
    F=len(rot); J=len(sk.parent); P=np.zeros((F,J,3)); Q=np.zeros((F,J,4))
    for i,p in enumerate(sk.parent):
        if p<0: P[:,i]=root; Q[:,i]=rot[:,i]
        else: P[:,i]=P[:,p]+qrot(Q[:,p],np.broadcast_to(sk.t[i],(F,3))); Q[:,i]=qmul(Q[:,p],rot[:,i])
    return P,Q
class Pack:
    """animation pack (human.gbin / animals.gbin)"""
    def __init__(s,path): s.meta,s.a=gbin(path); s.clips={c['name']:c for c in s.meta['clips']}; s.nj=len(s.meta['joints']) if 'joints' in s.meta else None
    def sample(s,name,frames=None,sk=None,root_motion=True):
        """-> (rot (F,J,4), pelvis world (F,3), yaw) for integer frames; J = skeleton joints (missing joints = bind)"""
        c=s.clips[name]; J=c.get('joints',s.nj); N=c['frames']; f=np.arange(N) if frames is None else np.asarray(frames); L=f//N if c['loop'] else np.zeros(len(f),int); k=(f%N) if c['loop'] else np.clip(f,0,N-1)
        q=s.a['rot'].reshape(-1)[c['rotOfs']:c['rotOfs']+N*J*4].reshape(N,J,4)[k].astype(float)/32767; q/=np.linalg.norm(q,axis=-1,keepdims=True); rot=np.tile(sk.r,(len(f),1,1)); n=min(J,rot.shape[1]); rot[:,:n]=q[:,:n]
        if 'faceOfs' in c and sk is not None and len(sk.names)>=64: fq=s.a['face'].reshape(-1)[c['faceOfs']:c['faceOfs']+N*70].reshape(N,10,7)[k].astype(float); rot[:,54:64]=fq[...,:4]/32767; s.fpos=fq[...,4:]/32767*.02
        else: s.fpos=None
        pel=s.a['pelvis'].reshape(-1,3)[c['first']:c['first']+N][k].astype(float); R=s.a['root'].reshape(-1,4)[c['first']:c['first']+N].astype(float); r=R[k].copy(); hs=sk.h/s.meta['skeletons'][c['skeleton']]['pelvisHeight'] if 'skeleton' in c else sk.h/s.meta['pelvisHeight']
        if c['loop'] and root_motion: end=np.array(c['rootEnd']); r=r+L[:,None]*end[None]   # straight loops only (yaw loops handled by runtime)
        if not root_motion: r[:]=0   # keep in place
        ya=np.stack([np.zeros(len(f)),np.sin(r[:,3]/2),np.zeros(len(f)),np.cos(r[:,3]/2)],-1); pw=qrot(ya,pel*hs)+np.stack([r[:,0]*hs,r[:,1],r[:,2]*hs],-1); rot[:,0]=qmul(ya,rot[:,0]); return rot,pw,r
def fill_twist(sk,rot):
    """procedural twist joints from arm + hand rotations (already baked in the packs; needed after IK / layering)"""
    tw=lambda q: 2*np.arctan2(q[...,0]*np.where(q[...,3]<0,-1,1),np.abs(q[...,3])); inv=lambda q: q*np.array([-1,-1,-1,1.]); qx=lambda a: np.stack([np.sin(a/2),0*a,0*a,np.cos(a/2)],-1); T=sk.js['twist']
    for t,u in T['upper']: rot[:,t]=qx(-tw(qmul(np.broadcast_to(inv(sk.r[u]),rot[:,u].shape),rot[:,u])))
    for t,h in T['fore']: rot[:,t]=qx(T['foreShare']*tw(qmul(rot[:,h],np.broadcast_to(inv(sk.r[h]),rot[:,h].shape))))
    return rot
def pose(sk,rot,pw,fpos=None):
    F=len(rot); P=np.zeros((F,len(sk.parent),3)); Q=np.zeros((F,len(sk.parent),4))
    for i,p in enumerate(sk.parent):
        t=np.broadcast_to(sk.t[i],(F,3))
        if fpos is not None and 54<=i<64: t=t+fpos[:,i-54]
        if p<0: P[:,i]=pw; Q[:,i]=rot[:,i]
        else: P[:,i]=P[:,p]+qrot(Q[:,p],t); Q[:,i]=qmul(Q[:,p],rot[:,i])
    M=np.concatenate([qmat(Q),P[...,None]],-1); A=np.zeros((F,len(sk.parent),3,4)); A[...,:3]=M[...,:3]@sk.ib[None,...,:3]; A[...,3]=np.einsum('fjab,jb->fja',M[...,:3],sk.ib[...,3])+M[...,3]; return P,Q,A
class Model:
    def __init__(s,path):
        s.meta,s.a=gbin(path); s.m=s.meta['models'][0]; s.mats=s.meta['materials']; s.pos=s.a['pos'].reshape(-1,3); s.nrm=s.a['nrm'].reshape(-1,4)[:,:3]/127.; s.uv=s.a['uv'].reshape(-1,2); s.idx=s.a['idx']; s.jnt=s.a['jnt'].reshape(-1,4) if 'jnt' in s.a else None; s.wgt=s.a['wgt'].reshape(-1,4)/255. if 'wgt' in s.a else None; mt=s.m.get('meta') or {}
        s.sk=human(mt['class']) if mt.get('skeleton')=='chars/skeleton.json' else Skeleton(mt['skeleton']) if isinstance(mt.get('skeleton'),dict) else None; s.info=mt
    def lod(s,k):
        """-> vertex slice arrays and triangle list + material per triangle for LOD k"""
        L=s.m['lods'][k]['prims']; v=[];f=[];m=[];o=0
        for p in L: r=np.arange(p['baseVertex'],p['baseVertex']+p['vertexCount']); v.append(r); f.append(s.idx[p['firstIndex']:p['firstIndex']+p['indexCount']].astype(np.int64).reshape(-1,3)+o); m.append(np.full(p['indexCount']//3,p['mat'])); o+=len(r)
        return np.concatenate(v),np.concatenate(f),np.concatenate(m)
    def skin(s,vi,A):
        """A (J,3,4) skin matrices -> positions, normals"""
        w=s.wgt[vi][...,None,None]; M=(A[s.jnt[vi]]*w).sum(1); p=np.einsum('nab,nb->na',M[...,:3],s.pos[vi])+M[...,3]; n=np.einsum('nab,nb->na',M[...,:3],s.nrm[vi]); return p,n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
def tex(path,maps=('albedo','normal','orm'),minmip=0):
    """decode a gtex to {map: (H,W,4) uint8 RGBA}"""
    import texture2ddecoder as T; me,a=gbin(path); o={}
    for n in maps:
        if n not in me['maps']: continue
        q=me['maps'][n]; k=min(minmip,q['mips']-1); w,h=max(q['width']>>k,4),max(q['height']>>k,4); d=a[f'{n}.{k}'].tobytes(); b=(T.decode_bc5 if 'bc5' in q['format'] else T.decode_bc7)(d,w,h); o[n]=np.frombuffer(b,np.uint8).reshape(h,w,4)[...,[2,1,0,3]].copy()
    return o
