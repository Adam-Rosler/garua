"""Fast CPU preview of BUILT props (assets_src/props_custom/build/*.npz) with the shipped texture masters: Embree rays, sun with soft shadow, sky, occlusion, simple GGX.
Seconds instead of minutes per picture; prev.py (Blender Cycles on the shipped packs) stays the reference for the final look.
quick.py sheet out.jpg [ids|pack:x|mod:x] [--w 300 --h 300 --cols 6 --az 30 --el 14 --lod 0 --ss 2 --lit 0 --floor concrete]
quick.py lods out.jpg ids...        quick.py shots out.jpg cols w h "id az el dist lens tx ty tz [lit] [lod]" ..."""
import sys, os, json, math, functools, numpy as np, concurrent.futures as cf
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[HERE,HERE+'/../../common']
import kit, mats, build, fetch; from PIL import Image, ImageDraw
PNG=fetch.SRC+'/png/'; SUN=np.array([.50,.62,.60]); SUN/=np.linalg.norm(SUN)
_L=np.arange(256)/255; _L=np.where(_L<=.04045,_L/12.92,((_L+.055)/1.055)**2.4)
@functools.lru_cache(96)
def tex(n):
    p=PNG+n+'.png'
    if not os.path.exists(p): return None
    a=np.asarray(Image.open(p)); return a if a.ndim==3 else np.repeat(a[...,None],3,2)
def samp(a,uv):
    h,w=a.shape[:2]; x=uv[:,0]*w-.5; y=uv[:,1]*h-.5; i=np.floor(x).astype(int); j=np.floor(y).astype(int); fx=(x-i)[:,None]; fy=(y-j)[:,None]; t=lambda u,v:a[v%h,u%w].astype(np.float32); return (t(i,j)*(1-fx)+t(i+1,j)*fx)*(1-fy)+(t(i,j+1)*(1-fx)+t(i+1,j+1)*fx)*fy
def sky(d,rough=0.):
    """linear radiance of a hazy coastal sky with a dark street line near the horizon"""
    y=d[:,1:2]; s=.10+.55*rough; k=np.clip(y/s*.5+.5,0,1); up=np.array([.62,.74,.92])*(1-.35*np.clip(y,0,1)**.6)+np.array([.55,.50,.42])*np.exp(-np.abs(y)*4); gr=np.array([.27,.25,.23]); g=(d@SUN)[:,None]; glow=np.array([1,.9,.75])*np.clip(g,0,1)**(6+20*(1-rough))*.8
    return gr*(1-k)+(up+glow)*k
@functools.lru_cache(1)
def tones():
    p=build.OUT+'/tone.json'; return json.load(open(p)) if os.path.exists(p) else {}
class Scene:
    def __init__(s,items,floor='concrete',tone=True):
        tf=tones() if tone else {}
        P=[];N=[];U=[];C=[];M=[];T=[]; s.mats=[]; lo=np.full(3,9e9); hi=-lo
        for pid,lod,off,*yw in items:
            c_,s_=math.cos(math.radians(yw[0] if yw else 0)),math.sin(math.radians(yw[0] if yw else 0)); RY=np.array([[c_,0,s_],[0,1,0],[-s_,0,c_]]); z=np.load(f'{build.OUT}/{pid}.npz'); me=json.loads(str(z['meta'])); lod=min(lod,len(me['lods'])-1); a,b=np.array(me['lo'])+off,np.array(me['hi'])+off; lo=np.minimum(lo,a);hi=np.maximum(hi,b)
            piv={k['name']:k['pivot'] for k in me['nodes']} if isinstance(me.get('nodes'),list) else {k:v.get('pivot',(0,0,0)) for k,v in (me.get('nodes') or {}).items()}
            for p in me['lods'][lod]['prims']:
                g={x:z[f"{lod}.{p['i']}.{x}"] for x in('pos','nrm','uv','col','idx')}; f=g['idx'].reshape(-1,3); pv=np.array(piv.get(p.get('node','root'),(0,0,0)),float); P.append((g['pos'][f]+pv)@RY.T+off);N.append(g['nrm'][f]@RY.T);U.append(g['uv'][f]);C.append(np.minimum(g['col'][f]*np.array(tf.get(pid,{}).get('f',[{}]*9)[lod].get(p['mat'],[1,1,1,1])),1) if lod and tf else g['col'][f]);M.append(np.full(len(f),len(s.mats))); s.mats.append((p['mat'],mats.get(p['mat'])))
            s.mount=kit.REG[pid]['mount']; s.tris=me['lods'][lod]['tris']
        if floor and s.mount in('floor','table','handheld'):
            y=0. if s.mount=='floor' else float(lo[1]); q=60.; c=(lo+hi)/2; v=np.array([[c[0]-q,y-.0005,c[2]-q],[c[0]-q,y-.0005,c[2]+q],[c[0]+q,y-.0005,c[2]+q],[c[0]+q,y-.0005,c[2]-q]]); f=np.array([[0,1,2],[0,2,3]]); d=mats.get(floor); m=d.get('metres',1.)
            P.append(v[f]);N.append(np.tile([0,1.,0],(2,3,1)));U.append(v[f][...,[0,2]]/m);C.append(np.tile([.62,.62,.60,1.],(2,3,1)));M.append(np.full(2,len(s.mats)));s.mats.append((floor,d))
        s.P,s.N,s.U,s.C,s.M=(np.concatenate(x).astype(np.float32 if i<4 else int) for i,x in enumerate((P,N,U,C,M))); s.lo,s.hi=lo,hi
        from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
        s.sc=rs.EmbreeScene(); TriangleMesh(s.sc,s.P)
        e1=s.P[:,1]-s.P[:,0];e2=s.P[:,2]-s.P[:,0];d1=s.U[:,1]-s.U[:,0];d2=s.U[:,2]-s.U[:,0]; r=d1[:,0]*d2[:,1]-d1[:,1]*d2[:,0]; r=np.where(np.abs(r)<1e-12,1e-12,r)[:,None]; s.T=(e1*d2[:,1:]-e2*d1[:,1:])/r; s.B=(e2*d1[:,:1]-e1*d2[:,:1])/r
        s.G=np.cross(e1,e2); s.G/=np.maximum(np.linalg.norm(s.G,axis=1,keepdims=True),1e-20); s.two=np.array([m['doubleSided'] or m['shading']=='glass' for _,m in s.mats])
    def opaque_occl(s,O,D):
        """1 where a ray is blocked by something that is not glass"""
        blk=np.zeros(len(O),bool); idx=np.arange(len(O)); o=O.copy(); gl=np.array([m['shading']=='glass' or m['alphaMode']!='opaque' for _,m in s.mats])
        for _ in range(3):
            if not len(idx): break
            h=s.sc.run(o.astype(np.float32),D[idx].astype(np.float32),query='INTERSECT',output=1); hit=h['primID']>=0; g=np.zeros(len(idx),bool); g[hit]=gl[s.M[h['primID'][hit]]]; blk[idx[hit&~g]]=True; k=hit&g; o=o[k]+D[idx[k]]*(h['tfar'][k][:,None]+1e-3); idx=idx[k]
        return blk
    def shade(s,O,D,lit,rng):
        n=len(O); col=np.zeros((n,3)); thr=np.ones((n,1)); act=np.arange(n); o=O.copy()
        for layer in range(10):
            if not len(act): break
            h=s.sc.run(o.astype(np.float32),D[act].astype(np.float32),query='INTERSECT',output=1); pr=h['primID']; hit=pr>=0
            if (~hit).any(): a=act[~hit]; col[a]+=thr[a]*np.array([.80,.84,.88])*(.92+.1*D[a,1:2])
            act=act[hit]; o=o[hit]; pr=pr[hit]; u,v=h['u'][hit],h['v'][hit]; t=h['tfar'][hit]
            if not len(act): break
            w=np.c_[1-u-v,u,v][:,:,None]; d=D[act]; X=o+d*t[:,None]; Ng=s.G[pr]; N=(s.N[pr]*w).sum(1); N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9); uv=(s.U[pr]*w).sum(1); vc=(s.C[pr]*w).sum(1); mi=s.M[pr]; back=(Ng*d).sum(1)>0
            skip=back&~s.two[mi]; N=np.where(back[:,None],-N,N)
            alb=np.ones((len(act),3)); al=np.ones(len(act)); ro=np.full(len(act),.6); me=np.zeros(len(act)); ao=vc[:,3].copy(); em=np.zeros((len(act),3)); glass=np.zeros(len(act),bool)
            for k in np.unique(mi):
                q=mi==k; name,m=s.mats[k]; alb[q]=np.array(m['baseColor'][:3])*vc[q,:3]; al[q]=m['baseColor'][3]; ro[q]=m['roughness']; me[q]=m['metalness']; st=m['set'] and os.path.basename(m['set'])[:-5]
                if st:
                    a=tex(st+'_a')
                    if a is not None:
                        c=samp(a,uv[q]); alb[q]*=_L[np.clip(c[:,:3],0,255).astype(int)]
                        if m['alphaMode']!='opaque' and a.shape[2]>3: al[q]*=np.where(c[:,3]/255>m['alphaCutoff'],1,0) if m['alphaMode']=='mask' else c[:,3]/255
                    r=tex(st+'_o')
                    if r is not None: c=samp(r,uv[q])/255; ao[q]*=c[:,0]; ro[q]*=c[:,1]; me[q]*=c[:,2]
                    nm=tex(st+'_n')
                    if nm is not None:
                        c=samp(nm,uv[q])[:,:3]/127.5-1; T=s.T[pr[q]]; Bt=s.B[pr[q]]; Nq=N[q]; T=T-Nq*(T*Nq).sum(1,keepdims=True); T/=np.maximum(np.linalg.norm(T,axis=1,keepdims=True),1e-9); Bt=Bt-Nq*(Bt*Nq).sum(1,keepdims=True); Bt/=np.maximum(np.linalg.norm(Bt,axis=1,keepdims=True),1e-9); x=T*c[:,:1]*m['normalScale']-Bt*c[:,1:2]*m['normalScale']+Nq*np.maximum(c[:,2:3],.05); N[q]=x/np.linalg.norm(x,axis=1,keepdims=True)
                if m['shading']=='emissive' and lit: em[q]=np.array(m['emissive'])*.35*(alb[q] if st else 1)*lit
                if m['shading']=='glass': glass[q]=True
            V=-d; nv=np.clip((N*V).sum(1),.02,1);
            # sun with soft shadow, sky occlusion
            js=SUN+rng.normal(0,.018,(len(act),3)); js/=np.linalg.norm(js,axis=1,keepdims=True); nl=np.clip((N*js).sum(1),0,1); Oe=X+np.where(back[:,None],-Ng,Ng)*2e-3; vis=np.zeros(len(act)); q=nl>0; vis[q]=~s.opaque_occl(Oe[q],js[q])
            r1,r2=rng.random(len(act)),rng.random(len(act)); ph=2*np.pi*r1; sr=np.sqrt(r2); a_=np.where(np.abs(N[:,1:2])<.9,[[0,1.,0]],[[1.,0,0]]); T=np.cross(a_,N); T/=np.maximum(np.linalg.norm(T,axis=1,keepdims=True),1e-9); Bt=np.cross(N,T); hd=T*(sr*np.cos(ph))[:,None]+Bt*(sr*np.sin(ph))[:,None]+N*np.sqrt(1-r2)[:,None]
            oc=s.opaque_occl(Oe,hd); amb=np.where(oc[:,None],np.array([.13,.125,.12]),sky(hd,.3)); F0=.04*(1-me)[:,None]+alb*me[:,None]; a2=np.clip(ro,.05,1)**4; H=js+V; H/=np.linalg.norm(H,axis=1,keepdims=True); nh=np.clip((N*H).sum(1),0,1); Dg=a2/(np.pi*(nh*nh*(a2-1)+1)**2); k_=(ro+1)**2/8; Gv=1/((nl*(1-k_)+k_)*(nv*(1-k_)+k_)*4+1e-6); Fr=F0+(1-F0)*(1-np.clip((H*V).sum(1),0,1))[:,None]**5
            R=d-2*(d*N).sum(1,keepdims=True)*N; R=R+rng.normal(0,1,R.shape)*(ro**2*.55)[:,None]; R/=np.linalg.norm(R,axis=1,keepdims=True); bad=(R*N).sum(1)<=0; R[bad]=N[bad]; ro_=s.opaque_occl(Oe,R); Fe=F0+(np.maximum(1-ro[:,None],F0)-F0)*(1-nv)[:,None]**5; spec=np.where(ro_[:,None],np.array([.10,.10,.10]),sky(R,1.0*0+.15))*Fe
            c=alb*(1-me)[:,None]*(amb*ao[:,None]+3.1*np.array([1,.93,.82])*(nl*vis)[:,None]/np.pi*1.25)+spec*np.sqrt(ao)[:,None]+(Dg*Gv*nl*vis)[:,None]*Fr*3.1*np.array([1,.93,.82])*.8+em
            c=np.minimum(c,40); al=np.where(glass,np.clip(al*.55+Fe[:,0]*1.3,0,1),al); c=np.where(glass[:,None],c/np.maximum(al,.05)[:,None]*.75,c); al=np.where(skip,0,al)
            col[act]+=thr[act]*c*al[:,None]; thr[act]*=(1-al)[:,None]; keep=thr[act][:,0]>.02; act=act[keep]; o=X[keep]+d[keep]*8e-4
        return col
def view(pid,out,w=300,h=300,az=30,el=14,lens=50,dist=None,target=None,lod=0,ss=2,lit=0.,floor='concrete',fit=1.08,items=None,ev=1.0):
    S=Scene(items or [(pid,lod,np.zeros(3))],floor); c=(S.lo+S.hi)/2 if target is None else np.array(target,float); A,E=math.radians(az),math.radians(el); dv=np.array([math.sin(A)*math.cos(E),math.sin(E),math.cos(A)*math.cos(E)]); tf=18/lens   # 36 mm sensor on the longer side
    f=-dv; r=np.cross(f,[0,1,0]); r/=np.linalg.norm(r); u=np.cross(r,f); m=max(w,h); tx,ty=tf*w/m,tf*h/m
    if dist is None:
        q=np.array([[x,y,z] for x in(S.lo[0],S.hi[0]) for y in(S.lo[1],S.hi[1]) for z in(S.lo[2],S.hi[2])])-c; dist=max(float(np.max(np.abs(q@r)/tx-q@f)),float(np.max(np.abs(q@u)/ty-q@f)))*fit
    eye=c+dv*dist; rng=np.random.default_rng(3); yy,xx=np.meshgrid(np.arange(h),np.arange(w),indexing='ij'); acc=np.zeros((h*w,3))
    for i in range(ss):
        for j in range(ss):
            X=(xx.ravel()+(i+rng.random(h*w))/ss)/w*2-1; Y=1-(yy.ravel()+(j+rng.random(h*w))/ss)/h*2; D=f+r*(X*tx)[:,None]+u*(Y*ty)[:,None]; D/=np.linalg.norm(D,axis=1,keepdims=True)
            for a in range(0,h*w,120000): e=slice(a,a+120000); acc[e]+=np.minimum(S.shade(np.tile(eye,(len(D[e]),1)),D[e],lit,rng),6)
    x=acc/ss**2*ev; x=x*.80; x=np.clip((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0,1); x=np.where(x<=.0031308,x*12.92,1.055*x**(1/2.4)-.055); im=(x*255+.5).astype(np.uint8).reshape(h,w,3); Image.fromarray(im).save(out,quality=93); return S.tris
def _one(a): build.load_defs() if not kit.REG else None; return view(**a)
def sheet(jobs,out,w,h,cols,j=5):
    import tempfile; tmp=tempfile.mkdtemp(dir=os.environ.get('SP')); J=[{**{k:v for k,v in x.items() if k!='name'},'out':f'{tmp}/{i:03d}.png','w':w,'h':h} for i,x in enumerate(jobs)]
    with cf.ProcessPoolExecutor(j) as ex: T=list(ex.map(_one,J))
    rows=-(-len(jobs)//cols); I=Image.new('RGB',(cols*w,rows*(h+14)),(30,30,30)); d=ImageDraw.Draw(I)
    for i,(x,t) in enumerate(zip(jobs,T)): I.paste(Image.open(J[i]['out']),((i%cols)*w,(i//cols)*(h+14))); d.text(((i%cols)*w+3,(i//cols)*(h+14)+h+1),f"{x['name']} {t}",fill=(255,230,150)); os.remove(J[i]['out'])
    os.rmdir(tmp); I.save(out,quality=88); print(I.size)
if __name__=='__main__':
    build.load_defs(); mode,out,*r=sys.argv[1:]; o={};ids=[];i=0
    if mode=='shots':
        cols,w,h=map(int,r[:3]); J=[]
        for a in r[3:]:          # the id may be a composite "id+id@yaw+id@yaw"
            p=a.split(); q=[float(x) for x in p[1:]]+[0]*(10-len(p)); it=[(k.split('@')[0],int(q[8]),np.zeros(3),float(k.split('@')[1]) if '@' in k else 0.) for k in p[0].split('+')]; J.append(dict(pid=it[0][0],name=p[0],az=q[0],el=q[1],dist=q[2],lens=q[3],target=q[4:7],lit=q[7],items=it))
        sheet(J,out,w,h,cols); sys.exit()
    while i<len(r):
        if r[i].startswith('--'): o[r[i][2:]]=r[i+1]; i+=2
        else: ids.append(r[i]); i+=1
    F=lambda k,d: type(d)(o.get(k,d)); ids=build.select(ids); w,h=F('w',300),F('h',int(o.get('w',300))); K=dict(az=F('az',30.),el=F('el',14.),ss=F('ss',2),lit=F('lit',0.),lens=F('lens',50.),floor=None if o.get('floor')=='none' else F('floor','concrete'))
    if mode=='lods': J=[dict(pid=p,name=f'{p} L{l}',lod=l,**K) for p in ids for l in range(4)]; sheet(J,out,w,h,F('cols',4))
    else: sheet([dict(pid=p,name=p,lod=F('lod',0),**K) for p in ids],out,w,h,F('cols',6))
