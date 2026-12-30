"""Photo-scanned CC0 foods (Poly Haven) as light meshes on ONE shared atlas `a_edible` (16 cells of 256 px).
run: edible.py  -> public/tex/props_custom/a_edible.gtex + assets_src/props_custom/edible.npz ;   use: food('apple',x,y,z,s,ry)"""
import os, sys, json, numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[HERE,HERE+'/../../common']
F=[('apple','food_apple_01',360),('avocado','food_avocado_01',320),('ginger','food_ginger_01',420),('kiwi','food_kiwi_01',260),('lime','food_lime_01',260),('lychee','food_lychee_01',260),('pear','food_pears_asian_01',360),('pomegranate','food_pomegranate_01',420),('banana','bananas',760),('lemon','lemon',280),('croissant','croissant',620),('carrotcake','carrot_cake',1500),('choccake','strawberry_chocolate_cake',1900),('bun','hamburger_buns',480),('camote','sweet_potato',340),('onion','yellow_onion',380)]
SRC=os.path.abspath(HERE+'/../../..')+'/assets_src/props_custom'; NPZ=SRC+'/edible.npz'; _D=None
def gltf(p):
    j=json.load(open(p)); d=os.path.dirname(p); B=[open(f"{d}/{b['uri']}",'rb').read() for b in j['buffers']]; T={5120:np.int8,5121:np.uint8,5123:np.uint16,5125:np.uint32,5126:np.float32}; C=dict(SCALAR=1,VEC2=2,VEC3=3,VEC4=4)
    def acc(i): a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); n=C[a['type']]; t=T[a['componentType']]; assert v.get('byteStride') in(None,0,n*np.dtype(t).itemsize); return np.frombuffer(B[v['buffer']],t,a['count']*n,o).reshape(-1,n)
    out=[]
    def walk(i,M):
        nd=j['nodes'][i]; m=np.eye(4)
        if 'matrix' in nd: m=np.array(nd['matrix']).reshape(4,4).T
        else:
            x,y,z,w=nd.get('rotation',(0,0,0,1)); R=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]); m[:3,:3]=R*np.array(nd.get('scale',(1,1,1))); m[:3,3]=nd.get('translation',(0,0,0))
        M=M@m
        if 'mesh' in nd:
            for p in j['meshes'][nd['mesh']]['primitives']: A=p['attributes']; v=acc(A['POSITION'])@M[:3,:3].T+M[:3,3]; n=acc(A['NORMAL'])@np.linalg.inv(M[:3,:3]); out.append((nd.get('name',str(i)),v,n/np.linalg.norm(n,axis=1,keepdims=True),acc(A['TEXCOORD_0']).astype(float),acc(p['indices']).reshape(-1,3).astype(np.int64),p.get('material')))
        for c in nd.get('children',()): walk(c,M)
    for r in j['scenes'][j.get('scene',0)]['nodes']: walk(r,np.eye(4))
    img=lambda t: None if t is None else f"{d}/{j['images'][j['textures'][t['index']]['source']]['uri']}"
    mt=[]
    for m in j['materials']: q=m.get('pbrMetallicRoughness',{}); mt.append(dict(a=img(q.get('baseColorTexture')),n=img(m.get('normalTexture')),o=img(q.get('metallicRoughnessTexture'))))
    return out,mt
def simp(v,n,uv,f,t):
    import meshoptimizer as mo
    if len(f)<=t: return v,n,uv,f
    o=np.zeros(f.size,np.uint32); k=mo.simplify(o,f.ravel().astype(np.uint32),v.astype(np.float32),target_index_count=t*3,target_error=.25)
    if k>t*3*1.4 or k<30: return transfer(v,n,uv,f,t)
    f=o[:k].reshape(-1,3).astype(np.int64); u,inv=np.unique(f,return_inverse=True); return v[u],n[u],uv[u],inv.reshape(-1,3)
def transfer(v,n,uv,f,t):
    """decimate welded geometry, then give every face the affine UV map of the nearest source triangle"""
    import fast_simplification as fsm; from scipy.spatial import cKDTree
    _,ix,inv=np.unique(np.round(v/1e-6).astype(np.int64),axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); W=v[ix].astype(np.float32); G=inv[f]; G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])]
    W2,G2=W,G.astype(np.uint32)
    for _ in range(5):
        if len(G2)>t*1.15: W2,G2=fsm.simplify(W2,G2,target_reduction=min(.98,1-t/len(G2)),agg=8,lossless=False); G2=G2.astype(np.uint32)
    G2=G2[(G2[:,0]!=G2[:,1])&(G2[:,1]!=G2[:,2])&(G2[:,0]!=G2[:,2])]; T=v[f]; fn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); ar=np.linalg.norm(fn,axis=1); ok=ar>1e-10; T=T[ok];fu=uv[f][ok];fnn=fn[ok]/ar[ok][:,None]; r=np.random.default_rng(0); pick=r.choice(len(T),40000,p=ar[ok]/ar[ok].sum()); b=r.dirichlet((1,1,1),40000); S=(T[pick]*b[...,None]).sum(1); sc=np.ptp(v,0).max(); tr=cKDTree(np.c_[S/sc,fnn[pick]*.35]); Q=W2[G2].astype(float); qn=np.cross(Q[:,1]-Q[:,0],Q[:,2]-Q[:,0]); qn/=np.maximum(np.linalg.norm(qn,axis=1,keepdims=True),1e-12); _,h=tr.query(np.c_[Q.mean(1)/sc,qn*.35]); h=pick[h]; V=[];N=[];U=[]
    vt=cKDTree(v)
    for i in range(len(Q)):
        a,b_,c=T[h[i]]; M=np.c_[b_-a,c-a]; st=np.linalg.lstsq(M,(Q[i]-a).T,rcond=None)[0]; q=fu[h[i]][0]+np.outer(st[0],fu[h[i]][1]-fu[h[i]][0])+np.outer(st[1],fu[h[i]][2]-fu[h[i]][0]); cc=fu[h[i]].mean(0); q=cc+np.clip(q-cc,-.03,.03); V.append(Q[i]);U.append(q);N.append(n[vt.query(Q[i])[1]])
    V=np.concatenate(V);U=np.concatenate(U);N=np.concatenate(N); fl=np.einsum('ij,ij->i',N,np.repeat(qn,3,0))<.2; N[fl]=np.repeat(qn,3,0)[fl]; return V,N,U,np.arange(len(V)).reshape(-1,3)
PICK={'banana':'bunch','bun':'one'}
def main():
    import cv2, gtex; S=1024; c=256; pad=4; alb=np.full((S,S,3),.2,np.float32); nor=np.zeros((S,S,3),np.float32); nor[...,2]=1; orm=np.zeros((S,S,4),np.float32); orm[...,0]=1; orm[...,1]=.6; orm[...,3]=.5; A={}; items={}
    for i,(k,pid,tr) in enumerate(F):
        P,mt=gltf(f'{SRC}/ph_models/{pid}/{pid}.gltf'); mats={p[5] for p in P}; 
        if len(mats)>1: big=max(mats,key=lambda m: sum(len(p[4]) for p in P if p[5]==m)); print(k,'materials',len(mats),'keep',big); P=[p for p in P if p[5]==big]
        if len(P)>1: print(k,'objects',[(p[0],len(p[4]),(np.ptp(p[1],0)).round(2).tolist()) for p in P])
        if k=='banana': P=[max(P,key=lambda p: len(p[4]))]
        if k=='bun': P=P[:1]
        v=np.concatenate([p[1] for p in P]); n=np.concatenate([p[2] for p in P]); uv=np.concatenate([p[3] for p in P]); o=np.cumsum([0]+[len(p[1]) for p in P]); f=np.concatenate([p[4]+o[q] for q,p in enumerate(P)]); lo,hi=v.min(0),v.max(0); v=v-np.array([(lo[0]+hi[0])/2,lo[1],(lo[2]+hi[2])/2])
        m=mt[P[0][5] or 0]; x,y=(i%4)*c,(i//4)*c; w=c-2*pad; rs=lambda im: cv2.resize(im.astype(np.float32),(w,w),interpolation=cv2.INTER_AREA).copy()
        a=rs(gtex._S[cv2.imread(m['a'])[...,::-1]]); nn=rs(cv2.imread(m['n'])[...,::-1]/127.5-1); q=rs(cv2.imread(m['o'])[...,::-1]/255.) if m['o'] else np.dstack([np.ones((w,w)),np.full((w,w),.5),np.zeros((w,w))])
        q0=(uv if (uv.min()>-.01 and uv.max()<1.01) else uv-np.floor(uv.min(0))); mk=np.zeros((w*4,w*4),np.uint8); cv2.fillPoly(mk,list(np.round(q0[f]*w*4).astype(np.int32)),255); mk=cv2.resize(mk,(w,w),interpolation=cv2.INTER_AREA).astype(np.float32)/255; mk=(mk>.98).astype(np.float32)
        for im in(a,nn,q):      # push-pull fill of unused texels so low LODs never sample black
            base=(im*mk[...,None]).sum((0,1))/mk.sum(); fill=np.broadcast_to(base,im.shape).copy()
            for sg in(40,16,7,3,1.2): bw=cv2.GaussianBlur(mk,(0,0),sg)[...,None]; bi=cv2.GaussianBlur(im*mk[...,None],(0,0),sg); t_=np.clip(bw*6,0,1); fill=fill*(1-t_)+bi/np.maximum(bw,1e-4)*t_
            im[:]=im*mk[...,None]+fill*(1-mk[...,None])
        s=np.s_[y+pad:y+pad+w,x+pad:x+pad+w]; alb[s]=a; nor[s]=nn; orm[s][...,:3]=np.dstack([np.ones((w,w)),q[...,1],q[...,2]*0])
        for M in(alb,nor,orm): M[y:y+c,x:x+c]=np.pad(M[s],((pad,pad),(pad,pad),(0,0)),mode='wrap')
        uv=(uv if (uv.min()>-.01 and uv.max()<1.01) else uv-np.floor(uv.min(0))); print(k,'uv',uv.min(0).round(2),uv.max(0).round(2),'tris',len(f),'size',(hi-lo).round(3)); U=np.c_[(x+pad+np.clip(uv[:,0],0,1)*w)/S,(y+pad+np.clip(uv[:,1],0,1)*w)/S]; items[k]=[(x+pad)/S,(y+pad)/S,(x+pad+w)/S,(y+pad+w)/S]
        for l,t in enumerate((tr,int(tr*.36),int(max(36,tr*.13)),int(max(16,tr*.05)))):
            V,N,UU,Fc=simp(v,n,U,f,t); A.update({f'{k}.{l}.v':V.astype(np.float32),f'{k}.{l}.n':N.astype(np.float32),f'{k}.{l}.u':UU.astype(np.float32),f'{k}.{l}.f':Fc.astype(np.int32)})
        A[f'{k}.size']=(hi-lo); print('   lods',[len(A[f'{k}.{l}.f']) for l in range(4)])
    nor/=np.maximum(np.linalg.norm(nor,axis=2,keepdims=True),1e-6); a8=np.concatenate([gtex._enc(np.clip(alb,0,.95)),np.full((S,S,1),255,np.uint8)],2); n8=np.clip((nor+1)*127.5+.5,0,255).astype(np.uint8); o8=np.clip(orm*255+.5,0,255).astype(np.uint8); o8=cv2.resize(o8,(512,512),interpolation=cv2.INTER_AREA)
    O=os.path.abspath(HERE+'/../../..')+'/public/tex/props_custom'; gtex.save_map(f'{O}/a_edible.gtex',{'albedo':(a8,'srgb'),'normal':(n8,'normal'),'orm':(o8,'linear')},{'avgAlbedo':[round(float(v),4) for v in alb.reshape(-1,3).mean(0)],'avgRough':.5,'items':items}); 
    for t,im in(('a',a8[...,[2,1,0,3]]),('n',n8[...,::-1]),('o',o8[...,[2,1,0,3]])): cv2.imwrite(f'{SRC}/png/a_edible_{t}.png',im)
    json.dump(dict(size=S,items=items),open(SRC+'/atlas/a_edible.json','w')); np.savez(NPZ,**A)
def food(k,x,y,z,s=1,ry=0,rx=0,rz=0,tint='',sc=None,L=None):
    """place a scanned food; s = scale (1 = real size), sc=(sx,sy,sz) extra; tint '#rrggbb'"""
    global _D; import kit
    if _D is None: _D={a:b for a,b in np.load(NPZ).items()}
    l=min(3,kit._K.lod+(L or 0)); h=float(_D[k+'.size'][1])/2
    with kit.at(x,y+h*s,z,ry=ry,rx=rx,rz=rz,s=(s*(sc[0] if sc else 1),s*(sc[1] if sc else 1),s*(sc[2] if sc else 1))): kit.emit('a_edible'+tint,_D[f'{k}.{l}.v']-np.array([0,h,0]),_D[f'{k}.{l}.n'],_D[f'{k}.{l}.u'],_D[f'{k}.{l}.f'],raw=True)
def size(k):
    global _D
    if _D is None: _D={a:b for a,b in np.load(NPZ).items()}
    return _D[k+'.size']
if __name__=='__main__': main()
