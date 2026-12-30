"""Do all LODs of a prop look alike?  Every built LOD is seen from 16 directions (rays with real textures, no light): albedo, occlusion, covered area.
tone.py [ids] [-j 5] -> assets_src/props_custom/build/tone.json: factors (r,g,b,ao) per LOD and material that pack.py multiplies into the vertex colours, so that a level change does not
jump in brightness.  A factor compares only rays that meet LOD0 and the coarser level at the same depth, so parts that a coarse level leaves out do not count."""
import os, sys, json, math, numpy as np, concurrent.futures as cf
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[HERE,HERE+'/../../common']
import kit, build, quick
OUT=build.OUT+'/tone.json'
def rays(lo,hi,mount,n=56):
    """16 parallel bundles that just cover the box: 8 headings, two heights (wall items only from the front, ceiling items from below)"""
    c=(lo+hi)/2; r=np.random.default_rng(5); O=[];D=[]; Q=np.array([[X,Y,Z] for X in(lo[0],hi[0]) for Y in(lo[1],hi[1]) for Z in(lo[2],hi[2])])-c
    for i in range(16):
        a=math.radians((-70+140*(i%8)/7) if mount=='wall' else i%8*45+20); e=math.radians((8,38)[i//8]*(-1 if mount=='ceiling' else 1)); d=-np.array([math.sin(a)*math.cos(e),math.sin(e),math.cos(a)*math.cos(e)]); x=np.cross(d,[0,1,0]); x/=np.linalg.norm(x); y=np.cross(x,d)
        u=(np.arange(n)+r.random((n,n)))/n; v=(np.arange(n)[:,None]+r.random((n,n)))/n; O.append(c-d*float(np.linalg.norm(hi-lo)+.1)+x*((u.ravel()*2-1)*np.abs(Q@x).max())[:,None]+y*((v.ravel()*2-1)*np.abs(Q@y).max())[:,None]); D.append(np.tile(d,(n*n,1)))
    return np.concatenate(O),np.concatenate(D)
def look(S,O,D):
    """first opaque surface along each ray (glass, lamps and holes in cut-outs are passed): albedo with texture and vertex colour, occlusion, depth, material index or -1"""
    n=len(O); alb=np.zeros((n,3)); ao=np.zeros(n); far=np.zeros(n); mat=np.full(n,-1); act=np.arange(n); o=O.copy(); t0=np.zeros(n)
    for _ in range(12):
        if not len(act): break
        h=S.sc.run(o.astype(np.float32),D[act].astype(np.float32),query='INTERSECT',output=1); pr=h['primID']; g=pr>=0; act,o,pr=act[g],o[g],pr[g]
        if not len(act): break
        u,v,t=h['u'][g],h['v'][g],h['tfar'][g]; w=np.c_[1-u-v,u,v][:,:,None]; uv=(S.U[pr]*w).sum(1); vc=(S.C[pr]*w).sum(1); mi=S.M[pr]; go=((S.G[pr]*D[act]).sum(1)>0)&~S.two[mi]; A=np.ones((len(act),3)); t0[act]+=t+1e-4
        for k in np.unique(mi):
            q=mi==k; m=S.mats[k][1]
            if m['shading'] in('glass','emissive'): go[q]=True; continue
            A[q]=np.array(m['baseColor'][:3])*vc[q,:3]; st=m['set'] and os.path.basename(m['set'])[:-5]; x=quick.tex(st+'_a') if st else None
            if x is not None:
                c=quick.samp(x,uv[q]); A[q]*=quick._L[np.clip(c[:,:3],0,255).astype(int)]
                if m['alphaMode']=='mask' and x.shape[2]>3: go[np.where(q)[0][c[:,3]/255<=m['alphaCutoff']]]=True
        k=act[~go]; alb[k]=A[~go]; ao[k]=vc[~go,3]; mat[k]=mi[~go]; far[k]=t0[k]; o=(o+D[act]*(t+1e-4)[:,None])[go]; act=act[go]
    return alb,ao,far,mat
def measure(pid):
    if not kit.REG: build.load_defs()
    f=f'{build.OUT}/{pid}.npz'; z=json.loads(str(np.load(f)['meta'])); lo,hi=np.array(z['lo']),np.array(z['hi']); O,D=rays(lo,hi,kit.REG[pid]['mount']); tol=max(.004,.03*float(np.linalg.norm(hi-lo))); F=[{}]; Q=[]
    for l in range(len(z['lods'])):
        S=quick.Scene([(pid,l,np.zeros(3))],None,tone=False); a,o,t,m=look(S,O,D); k=m>=0; c=float(k.mean())
        if l==0: a0,o0,t0,k0=a,o,t,k; Q.append(dict(area=c)); continue
        same=k&k0&(np.abs(t-t0)<tol); f_={}; B=a.copy(); P=o.copy()
        for i in np.unique(m[same]):
            q=same&(m==i)
            if q.sum()<40: continue
            r=np.r_[np.clip((a0[q].mean(0)+2e-3)/(a[q].mean(0)+2e-3),.5,2.2),np.clip((o0[q].mean()+.02)/(o[q].mean()+.02),.6,1.7)]; f_[S.mats[i][0]]=[round(float(x),3) for x in r]; B[m==i]*=r[:3]; P[m==i]=np.minimum(P[m==i]*r[3],1)
        ev=lambda A,W: float(np.log2(((np.minimum(A[same],1).mean(1)*W[same]).mean()+1e-3)/((a0[same].mean(1)*o0[same]).mean()+1e-3))) if same.sum()>40 else 0.
        F.append(f_); Q.append(dict(area=c,same=float(same.mean()),before=ev(a,o),after=ev(B,P)))
    return pid,os.path.getmtime(f),F,Q
if __name__=='__main__':
    a=sys.argv[1:]; j=5
    if '-j' in a: i=a.index('-j'); j=int(a[i+1]); a=a[:i]+a[i+2:]
    ids=build.select(a); T=json.load(open(OUT)) if os.path.exists(OUT) and a else {}
    with cf.ProcessPoolExecutor(j,initializer=build.load_defs) as ex:
        for pid,t,F,Q in ex.map(measure,ids,chunksize=4): T[pid]=dict(mtime=t,f=F,q=Q)
    json.dump(T,open(OUT,'w')); L=[(i,l,q) for i in ids for l,q in enumerate(T[i]['q']) if l]
    for w in('before','after'): e=np.array([q[w] for *_,q in L]); print(f'{len(ids)} props, {len(e)} lower LODs, brightness against LOD0 {w} matching: mean {e.mean():+.3f} EV, rms {(e**2).mean()**.5:.3f}, over 0.25 EV: {(abs(e)>.25).sum()}, over 0.5 EV: {(abs(e)>.5).sum()}')
    c=[(q['area']/max(T[i]['q'][0]['area'],1e-6)-1,i,l) for i,l,q in L]; v=np.array([x[0] for x in c]); print(f'covered area: mean {v.mean():+.3f}, rms {(v**2).mean()**.5:.3f}, over 15 %: {(abs(v)>.15).sum()}')
    print('brightness after',[(i,l,round(q['after'],2)) for i,l,q in sorted(L,key=lambda x:-abs(x[2]['after']))[:14]]); print('area',[(i,l,round(x,2)) for x,i,l in sorted(c,key=lambda x:-abs(x[0]))[:18]])
