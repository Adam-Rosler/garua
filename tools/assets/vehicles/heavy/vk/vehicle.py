"""vk.vehicle - assembly, AO, LODs, GMDL + JSON export"""
import numpy as np, math, json, os, sys
from .mesh import *
from .mesh import _uniq_rows
from .mopt import simp
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../../../../..')); sys.path.insert(0,os.path.join(ROOT,'tools/common'))
from gbin import write_gbin, read_gbin
OUT=os.path.join(ROOT,'public/models/vehicles'); TEX='tex/vehicles'

def M(base,rough,metal=0.0,cc=0.0,tr=0.0,em=(0,0,0),alpha=1.0,mode='opaque',ds=False,shading='default',ns=1.0,set=None,cut=.5):
    return dict(set=set,baseColor=[*base,alpha],roughness=rough,metalness=metal,normalScale=ns,alphaMode=mode,alphaCutoff=cut,doubleSided=ds,emissive=list(em),clearcoat=cc,transmission=tr,shading=shading)
T=lambda n: f'{TEX}/h_{n}.gtex'
MATS={ # linear RGB
 'paint':M((.75,.75,.74),.38,0,1.0,shading='carpaint'),'paint2':M((.75,.75,.74),.42,0,.8,shading='carpaint'),
 'glass':M((.86,.9,.88),.02,0,tr=.92,alpha=.16,mode='blend',ds=True,shading='glass'),'glass_tint':M((.10,.12,.12),.02,0,tr=.55,alpha=.62,mode='blend',ds=True,shading='glass'),
 'glass_frost':M((.80,.83,.83),.55,0,tr=.45,alpha=.88,mode='blend',ds=True,shading='glass'),'carton':M((.38,.25,.14),.88),
 'chrome':M((.82,.82,.82),.07,1.0),'alu':M((.62,.63,.64),.34,1.0,set=T('alu')),'steel':M((.42,.42,.43),.42,1.0,set=T('alu')),
 'plastic_black':M((.028,.028,.029),.62,set=T('plastic')),'plastic_grey':M((.17,.17,.175),.62,set=T('plastic')),'plastic_light':M((.42,.41,.39),.6,set=T('plastic')),'plastic_gloss':M((.012,.012,.013),.12,cc=.5),
 'rubber':M((.022,.022,.022),.85,set=T('rubber')),'tyre':M((.9,.9,.9),.9,set=T('tyre_van')),
 'leather':M((.045,.043,.042),.5,set=T('leather')),'fabric':M((1,1,1),.92,set=T('fabric'),shading='cloth'),'carpet':M((.06,.06,.063),.95,set=T('carpet'),shading='cloth'),'floor':M((1,1,1),.7,set=T('floor')),
 'screen':M((1,1,1),.18,em=(1.6,1.6,1.6),set=T('screen'),shading='emissive'),
 'lens_clear':M((.93,.95,.95),.03,tr=.94,alpha=.12,mode='blend',ds=True,shading='glass'),'lens_red':M((.55,.012,.01),.06,tr=.35,alpha=.86,mode='blend',shading='glass'),'lens_amber':M((.85,.23,.01),.06,tr=.4,alpha=.82,mode='blend',shading='glass'),
 'em_head':M((.9,.92,.95),.2,em=(1.,.96,.90),shading='emissive'),'em_tail':M((.5,.02,.015),.25,em=(1.,.03,.015),shading='emissive'),'em_brake':M((.55,.02,.015),.25,em=(1.,.035,.015),shading='emissive'),'em_ind':M((.8,.28,.03),.25,em=(1.,.42,.03),shading='emissive'),'em_rev':M((.85,.85,.83),.25,em=(1.,.97,.92),shading='emissive'),
 'em_taxi':M((.9,.85,.6),.3,em=(1.,.78,.28),shading='emissive'),'em_blue':M((.03,.09,.8),.15,em=(.03,.16,1.),shading='emissive'),'em_red':M((.75,.02,.015),.15,em=(1.,.025,.015),shading='emissive'),'em_lamp':M((.9,.9,.86),.35,em=(1.,.95,.86),shading='emissive'),
 'lens_blue':M((.02,.08,.62),.05,tr=.45,alpha=.80,mode='blend',shading='glass'),'plastic_yellow':M((.78,.42,.02),.4,cc=.3),'webbing':M((.03,.03,.032),.85,set=T('webbing'),shading='cloth'),'wood':M((1,1,1),.6,set=T('wood')),'mirror':M((.88,.89,.90),.02,1.0),'plastic_red':M((.50,.02,.015),.4),'plastic_white':M((.72,.72,.70),.42),'rust':M((1,1,1),1.0,1.0,set=T('rust')),
 'rust_pipe':M((.115,.075,.055),.75,.6,set=T('under')),
 'rim_silver':M((.46,.47,.48),.46,.75,set=T('alu')),'rim_white':M((.60,.60,.58),.5,0,.4,set=T('alu')),'rim_black':M((.02,.02,.021),.42,0,.5),'fabric_bus':M((1,1,1),.92,set=T('fabric_bus'),shading='cloth'),'checker':M((.62,.62,.63),.5,1.0,set=T('checker')),'plastic_blue':M((.02,.09,.30),.4),'canvas':M((.10,.11,.12),.9,set=T('webbing'),shading='cloth'),
 'disc':M((.38,.37,.36),.36,1.0,set=T('disc')),'under':M((.035,.033,.031),.88,set=T('under')),'plate':M((1,1,1),.42,set=T('plate')),
}
# metres per texture repeat of the tileable sets (vertex uv leave the kernel in metres)
TILE={**{k:.15 for k in('plastic_black','plastic_grey','plastic_light','plastic_yellow','plastic_red','plastic_white','plastic_blue','rubber')},'alu':.4,'steel':.4,'rim_silver':.4,'rim_white':.4,'rim_black':.4,'leather':.25,'fabric':.35,'fabric_bus':.35,'carpet':.35,'floor':.5,'under':.6,'rust_pipe':.3,'rust':.6,'wood':1.3,'webbing':.05,'disc':.3,'checker':.55,'canvas':.045,'harness_red':.045,'harness_orange':.045,'rope':.05,'rope_blue':.05,'net':.10,'foam_orange':.15,'galva':.4,'eva':.15}
PALE=('paint','paint2','plastic_white','plastic_light','plastic_yellow','canvas','foam_orange')   # light surfaces: errors of the occlusion show
def faithful(F,m,a,vis,ws,tgt,err,opts,tol,it=4,eps=.02):
    """simplify; where the occlusion of a dropped (and visible) vertex is not reproduced within tol, lock that vertex and try again (the quadrics are weighted by area, thin contact shadows get lost)"""
    from .mesh import _embree
    at=np.concatenate([m.N,a[:,None]],1); G=simp(F,m.V,at,ws,tgt,err,opts)[0]; u=np.unique(F); lock=np.zeros(len(m.V),np.uint8); n0=len(G)
    if len(F)<60: return G
    for _ in range(it):
        q=u[~np.isin(u,np.unique(G))]; q=q[vis[q]&(a[q]>.2)]
        if not len(q) or not len(G): break
        r=_embree(Mesh(m.V,G,m.N,m.UV)).run((m.V[q]+m.N[q]*eps).astype(np.float32),(-m.N[q]).astype(np.float32),output=True); t=np.asarray(r['primID']); ok=t>=0; g=G[t[ok]]; x,y=np.asarray(r['u'])[ok],np.asarray(r['v'])[ok]
        P=m.V[g[:,0]]*(1-x-y)[:,None]+m.V[g[:,1]]*x[:,None]+m.V[g[:,2]]*y[:,None]; near=np.linalg.norm(P-m.V[q[ok]],axis=1)<.004; bad=q[ok][near&(np.abs(a[g[:,0]]*(1-x-y)+a[g[:,1]]*x+a[g[:,2]]*y-a[q[ok]])>tol)]
        if len(bad)<2: break
        lock[bad]=1; G=simp(F,m.V,at,ws,tgt,err,opts,lock)[0]
    return G
GLOSSY=('paint','paint2','glass','glass_tint','plastic_gloss','plastic_white','lens_clear','mirror','optic')
class Vehicle:
    def __init__(s,id,mats=None): s.id=id; s.nodes={}; s.order=[]; s.parts=[]; s.mats={k:dict(v) for k,v in MATS.items()}; s.low=[]; s.info={}; s.lv=None; s.gr=(.12,.75,.75,.18); s.node('body')
    def node(s,name,pivot=(0,0,0),parent=None,R=None,**extra):
        """pivot / R in vehicle space (closed pose); parent defaults to body except for body itself"""
        if name in s.nodes: return name
        s.nodes[name]=dict(name=name,parent=(None if name=='body' else ('body' if parent is None else (None if parent=='' else parent))),p=np.asarray(pivot,float),R=np.eye(3) if R is None else np.asarray(R,float),extra=extra); s.order.append(name); return name
    def add(s,mesh,mat,node='body',lod=3,ao=1.0,col=None,tol=1.0,uvok=False,face=None,flap=None):
        """lod = last LOD that still contains the part; ao = AO strength"""
        if mesh is None or not len(mesh.F): return
        if node not in s.nodes: s.node(node,mesh.V.mean(0))
        if mat not in s.mats: raise KeyError(mat)
        if mat in TILE and not uvok:
            mesh=mesh.norm(); mesh=mesh.box_uv() if not np.abs(mesh.UV).max()>1e-9 else mesh.copy(); mesh.UV=mesh.UV/TILE[mat]
        if mat=='paint' and s.lv is not None and not uvok: mesh=s.lv.uv(mesh,force=None if face is True else face) if face else s.lv.blank(mesh)
        s.parts.append(dict(m=mesh.norm(),mat=mat,node=node,lod=lod,ao=ao,col=col,tol=tol,flap=flap))
    def add_low(s,mesh,mat,node='body',lod=3,flap=None): s.low.append(dict(m=mesh.norm(),mat=mat,node=node,lod=lod,flap=flap))
    def tris(s): return sum(len(p['m'].F) for p in s.parts)
    def stats(s,top=18):
        d={}
        for p in s.parts: k=(p['node'],p['mat']); d[k]=d.get(k,0)+len(p['m'].F)
        for k,n in sorted(d.items(),key=lambda t:-t[1])[:top]: print('   ',n,k)
    def bounds(s): V=np.concatenate([p['m'].V for p in s.parts]); return V.min(0),V.max(0)
    # ---- ambient occlusion
    fine=1.0   # >1: coarser refinement of the occlusion on large panels (big vehicles)
    lmax=9.0   # edges longer than this are always split before the occlusion is judged (big flat boxes)
    def bake_ao(s,rays=64,dmax=.8,ground=True,refine=True,skip=('glass','glass_tint','lens_clear')):
        from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
        occ=[p for p in s.parts if p['mat'] not in skip and p.get('occ',True)]; V=np.concatenate([p['m'].V[p['m'].F].reshape(-1,3) for p in occ]).astype(np.float32); sc=rs.EmbreeScene(); 
        if ground: g=20.; V=np.concatenate([V,np.array([[-g,0,-g],[-g,0,g],[g,0,g],[-g,0,-g],[g,0,g],[g,0,-g]],np.float32)])
        TriangleMesh(sc,V.reshape(-1,3,3)); rng=np.random.default_rng(1); i=np.arange(rays)+.5; r=np.sqrt(i/rays); th=np.pi*(1+5**.5)*i; L=np.stack([r*np.cos(th),r*np.sin(th),np.sqrt(np.maximum(1-r*r,.0004))],1)
        def ao(P,N,k_):
            """occlusion of points with normals; equal points get equal values"""
            key=np.round(np.concatenate([P*2e3,N*20],1)).astype(np.int64); ui,inv=_uniq_rows(key); P,N=P[ui],N[ui]; out=np.empty(len(ui))
            for q0 in range(0,len(ui),60000):
                Pq,Nq=P[q0:q0+60000],N[q0:q0+60000]; k=len(Pq); a=np.where(np.abs(Nq[:,[1]])<.9,[[0,1.,0]],[[1.,0,0]]); X=unit(np.cross(a,Nq)); Y=np.cross(Nq,X); ph=rng.random(k)*2*np.pi; c,s_=np.cos(ph)[:,None],np.sin(ph)[:,None]; X,Y=X*c+Y*s_,Y*c-X*s_
                D=(L[None,:,0,None]*X[:,None]+L[None,:,1,None]*Y[:,None]+L[None,:,2,None]*Nq[:,None]).reshape(-1,3).astype(np.float32); O=np.repeat(Pq+Nq*.0015,rays,0).astype(np.float32)
                d=np.asarray(sc.run(O,D,query='DISTANCE')).reshape(k,rays); d=np.where((d>=0)&(d<dmax),d,dmax); out[q0:q0+60000]=1-((1-d/dmax)**1.5).mean(1)*1.15*k_
            return np.clip(out,.04,1)[inv]
        def buried(P,N,dmax=.16):
            """True where a point lies inside another solid: a ray along its normal leaves through the back of a face"""
            key=np.round(np.concatenate([P*2e3,N*20],1)).astype(np.int64); ui,inv=_uniq_rows(key); P,N=P[ui],N[ui]; k=np.zeros(len(P)); a=np.where(np.abs(N[:,[1]])<.9,[[0,1.,0]],[[1.,0,0]]); X=unit(np.cross(a,N)); Y=np.cross(N,X)
            for c,q in ((0,0),(.42,0),(-.42,0),(0,.42),(0,-.42)):
                D=unit(N+X*c+Y*q); r=sc.run((P+N*.0015).astype(np.float32),D.astype(np.float32),output=True); hit=(np.asarray(r['primID'])>=0)&(np.asarray(r['tfar'])<dmax); k+=hit&((np.asarray(r['Ng'])*D).sum(1)>0)
            return (k>=4)[inv]
        for p in s.parts:
            p['aov']=ao(p['m'].V,p['m'].N,p['ao']); p['hid']=np.zeros(len(p['m'].V),bool) if p.get('copy') else buried(p['m'].V,p['m'].N); s._fill(p)
            if refine and p['mat'] not in skip and p['lod']>0 and not p.get('fixed') and not p.get('copy'): s._refine(p,lambda P,N: (ao(P,N,p['ao']),np.zeros(len(P),bool) if p.get('copy') else buried(P,N)),*(np.array((.09,.07) if p['mat'] in ('paint','paint2') else (.14,.11))*s.fine),lmax=s.lmax)
            s._fill(p,True); s._spots(p)
    @staticmethod
    def _fill(p,soft=False):
        """vertices inside another part carry the occlusion of their visible neighbours: no dark smears around trims, ribs and rails"""
        h=p['hid']; m=p['m']
        if not h.any(): return
        if h.all(): p['aov']=np.maximum(p['aov'],.5); return   # only its edges can be seen (bolt heads, rings): never black
        w=_uniq_rows(np.round(m.V*1e5).astype(np.int64))[1]; n=int(w.max())+1; vis=np.bincount(w,~h,n)>0; A=np.bincount(w,np.where(h,0,p['aov']),n)/np.maximum(np.bincount(w,~h,n),1); E=np.stack([m.F[:,[0,1]],m.F[:,[1,2]],m.F[:,[2,0]]],1).reshape(-1,2); e=w[E]; e=np.concatenate([e,e[:,::-1]]); known=vis.copy()
        for _ in range(60):
            k=known[e[:,1]]&~known[e[:,0]]
            if not k.any(): break
            c=np.bincount(e[k,0],minlength=n); t=np.bincount(e[k,0],A[e[k,1]],n); q=c>0; A[q]=t[q]/c[q]; known|=q
        p['aov']=np.where(h&known[w],A[w]*np.where(vis[w],1,.82),np.where(h,np.maximum(p['aov'],.5),p['aov']))   # x .82: a soft contact shadow along the edge of the covering part
        if soft:   # vertices along that edge: even out the jagged change between covered and visible ones
            A=np.bincount(w,p['aov'],n)/np.maximum(np.bincount(w,minlength=n),1); c=np.maximum(np.bincount(e[:,0],minlength=n),1); near=~vis|(np.bincount(e[:,0],~vis[e[:,1]],n)>0)
            for _ in range(2): A=np.where(near,.4*A+.6*np.bincount(e[:,0],A[e[:,1]],n)/c,A)
            p['aov']=np.where(near[w],A[w],p['aov'])
    @staticmethod
    def _spots(p):
        """a single vertex that happens to lie under a small add-on (lamp, badge, bolt) must not darken the big triangles around it"""
        m=p['m']; F=m.F; w=_uniq_rows(np.round(m.V*1e5).astype(np.int64))[1]; n=int(w.max())+1; a=p['aov']; A=np.bincount(w,a,n)/np.maximum(np.bincount(w,minlength=n),1)
        E=np.stack([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]],1).reshape(-1,2); ln=np.linalg.norm(m.V[E[:,0]]-m.V[E[:,1]],axis=1); e=w[E]; lo=np.full(n,9.); nb=np.full(n,9.)
        for i,j in((0,1),(1,0)): np.minimum.at(lo,e[:,i],A[e[:,j]]); np.minimum.at(nb,e[:,i],ln)
        bad=(A<lo-.10)&(lo<2)&(nb>.03); p['aov']=np.where(bad[w],lo[w],a)
    @staticmethod
    def _refine(p,ao,lmin,tol,it=5,lmax=9.0):
        """split long edges (> lmin metres) along which the occlusion is not linear, so that contact shadows keep their shape on big flat panels"""
        for _ in range(it):
            m=p['m']; F=m.F; w=_uniq_rows(np.round(m.V*1e5).astype(np.int64))[1]; E=np.stack([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]],1).reshape(-1,2); ln=np.linalg.norm(m.V[E[:,0]]-m.V[E[:,1]],axis=1); c=np.nonzero(ln>lmin)[0]
            if not len(c): return
            e=E[c]; P=(m.V[e[:,0]]+m.V[e[:,1]])/2; N=unit(m.N[e[:,0]]+m.N[e[:,1]]); a,h_=ao(P,N); bad=(np.abs(a-(p['aov'][e[:,0]]+p['aov'][e[:,1]])/2)>tol)&~h_|(ln[c]>lmax); k=np.sort(w[E],1); key=k[:,0]*(int(w.max())+1)+k[:,1]; hit=np.zeros(len(E),bool); hit[np.isin(key,np.unique(key[c[bad]]))&(ln>lmin)]=True
            if not hit.any(): return
            se=np.sort(E,1); vk_=se[:,0]*len(m.V)+se[:,1]; u,first,inv=np.unique(vk_[hit],return_index=True,return_inverse=True); q=se[hit][first]; n0=len(m.V); V2=(m.V[q[:,0]]+m.V[q[:,1]])/2; N2=unit(m.N[q[:,0]]+m.N[q[:,1]]); U2=(m.UV[q[:,0]]+m.UV[q[:,1]])/2; mid=np.full(len(E),-1,np.int64); mid[hit]=n0+inv.ravel(); mid=mid.reshape(-1,3); cnt=(mid>=0).sum(1); out=[F[cnt==0]]
            j=np.nonzero(cnt==3)[0]; f,g=F[j],mid[j]; out+=[np.stack(x,1) for x in ((f[:,0],g[:,0],g[:,2]),(g[:,0],f[:,1],g[:,1]),(g[:,2],g[:,1],f[:,2]),(g[:,0],g[:,1],g[:,2]))]
            for r in range(3):   # rotate so that the split edge(s) come first
                o=[r,(r+1)%3,(r+2)%3]; f,g=F[:,o],mid[:,o]; j=(cnt==1)&(g[:,0]>=0); out+=[np.stack([f[j,0],g[j,0],f[j,2]],1),np.stack([g[j,0],f[j,1],f[j,2]],1)]
                j=(cnt==2)&(g[:,0]>=0)&(g[:,1]>=0); f,g=f[j],g[j]; out.append(np.stack([g[:,0],f[:,1],g[:,1]],1)); s1=np.linalg.norm(m.V[f[:,0]]-V2[g[:,1]-n0],axis=1)<np.linalg.norm(V2[g[:,0]-n0]-m.V[f[:,2]],axis=1) if len(f) else np.zeros(0,bool)
                out+=[np.stack([f[s1,0],g[s1,0],g[s1,1]],1),np.stack([f[s1,0],g[s1,1],f[s1,2]],1),np.stack([f[~s1,0],g[~s1,0],f[~s1,2]],1),np.stack([g[~s1,0],g[~s1,1],f[~s1,2]],1)]
            a,h_=ao(V2,N2); p['aov']=np.concatenate([p['aov'],np.where(h_,(p['aov'][q[:,0]]+p['aov'][q[:,1]])/2,a)]); p['hid']=np.concatenate([p['hid'],h_])
            if p['col'] is not None: p['col']=np.concatenate([p['col'],(p['col'][q[:,0]]+p['col'][q[:,1]])/2])
            p['m']=Mesh(np.concatenate([m.V,V2]),np.concatenate(out),np.concatenate([m.N,N2]),np.concatenate([m.UV,U2]))
    def _grime(s,V,N,ao):
        """0..1 dirt: road spray low down, dust on ledges, crevices"""
        a,b,c,d=s.gr; low=np.clip(1-(V[:,1]-a)/b,0,1)**1.6*c; up=np.clip(N[:,1],0,1)**3*d; return np.clip(low+up+(1-ao)*.45,0,1)
    # ---- export
    def export(s,ratios=(1,.32,.085),errs=None,lod3_err=.05,lod3_budget=800,maxd=(14,40,110),out=None,ao=True,verbose=True,clean=1.0,sides=True):
        if sides:
            from .twoside import close_backs,close_low,patch_holes; close_backs(s); close_low(s,lod3_budget) if any(p['lod']==3 for p in s.low) else None
        if ao: s.bake_ao()
        errs=errs or (0,min(max(.0005*maxd[0],.004),.010),min(max(.0005*maxd[1],.012),.028))   # about half a pixel (1080p, 60 deg) at the switch distance
        # stable node order: parents first
        names=[]; 
        def push(n):
            if n in names: return
            p=s.nodes[n]['parent']
            if p: push(p)
            names.append(n)
        for n in s.order: push(n)
        used={p['node'] for p in s.parts+s.low}; keep=set()
        for n in names:
            if n in used or s.nodes[n]['extra'].get('keep'):
                while n: keep.add(n); n=s.nodes[n]['parent']
        names=[n for n in names if n in keep or n=='body']; ni={n:i for i,n in enumerate(names)}; nodes=[]
        for n in names:
            d=s.nodes[n]; p=d['parent']; R,t=d['R'],d['p']
            if p: q=s.nodes[p]; t=q['R'].T@(t-q['p']); R=q['R'].T@R
            e=dict(name=n,parent=ni[p] if p else -1,t=[round(float(x),6) for x in t],r=[round(float(x),7) for x in m2q(R)],s=[1,1,1]); ex={k:v for k,v in d['extra'].items() if k!='keep'}
            if ex: e['extras']=ex
            nodes.append(e)
        mats=[]; mi={}
        P,Nn,N16,U,C,I,FL=[],[],[],[],[],[],[]; hasfl=any(callable(p.get('flap')) for p in s.parts); fl8=lambda ps: np.concatenate([(np.clip(p['flap'](p['m'].V),0,1)*255+.5).astype(np.uint8) if callable(p.get('flap')) else np.zeros((len(p['m'].V),4),np.uint8) for p in ps]); nv=ni_=0; lods=[dict(prims=[],tris=0) for _ in range(4)]; bmin,bmax=np.full(3,1e9),np.full(3,-1e9); cache={}
        def local(node,m): d=s.nodes[node]; return (m.V-d['p'])@d['R'],m.N@d['R']
        def block(node,m,col):
            nonlocal nv
            V,N=local(node,m); P.append(V.astype(np.float32)); Nn.append(quant_normals(N)); N16.append(q16(N)); U.append(m.UV.astype(np.float32)); C.append(col); b=nv; nv+=len(V); return b
        def prim(l,node,mat,F,base,cnt):
            nonlocal ni_
            if not len(F): return
            if mat not in mi: mi[mat]=len(mats); mats.append(dict(name=mat,asset=s.id,**s.mats[mat]))
            F=opt_order(F); lods[l]['prims'].append(dict(node=ni[node],mat=mi[mat],firstIndex=ni_,indexCount=int(F.size),baseVertex=base,vertexCount=cnt)); I.append(F.astype(np.uint32).ravel()); ni_+=F.size; lods[l]['tris']+=len(F)
        groups={}
        for p in s.parts: groups.setdefault((p['node'],p['mat']),[]).append(p)
        has3=any(p['lod']==3 for p in s.low); has2=any(p['lod']==2 for p in s.low); rest3=[]
        store=[]
        for (node,mat),ps in groups.items():
            ps=sorted(ps,key=lambda p:-p['lod']); m=merge([p['m'] for p in ps]); aov=np.concatenate([p.get('aov',np.ones(len(p['m'].V))) for p in ps]); vis=~np.concatenate([p.get('hid',np.zeros(len(p['m'].V),bool)) for p in ps]); cust=np.concatenate([p['col'] if p['col'] is not None else np.full((len(p['m'].V),4),-1.0) for p in ps])
            bmin=np.minimum(bmin,m.V.min(0)); bmax=np.maximum(bmax,m.V.max(0)); g=s._grime(m.V,m.N,aov); col=np.stack([aov,aov,aov,1-g],1); col=np.where(cust>=0,cust,col); col=(np.clip(col,0,1)*255+.5).astype(np.uint8)
            ext=float((m.V.max(0)-m.V.min(0)).max()) or 1; cnt=[len(p['m'].F) for p in ps]; lod=np.repeat([p['lod'] for p in ps],cnt); tol=min(p['tol'] for p in ps); at=np.concatenate([m.N,aov[:,None]],1); fl=fl8(ps) if hasfl else None
            # LOD 0: only what nobody can see (0.15 mm / 1.2 deg on glossy skins, 0.4 mm / 4 deg elsewhere; occlusion is an attribute too)
            e,dg=(1.5e-4,1.2) if mat in GLOSSY else (4e-4,4.); e*=clean; Fs={0:faithful(m.F,m,aov,vis,[(e/ext)/math.radians(dg)]*3+[e/ext/.07],2,e/ext,0,.055 if mat in PALE else .2) if clean and e>0 else m.F}
            for l in (1,2,3):
                if l==3 and has3: break
                if l==2 and has2: continue
                F=m.F[lod>=l]
                if not len(F): continue
                e=(errs[l] if l<3 else lod3_err)*tol; w=(e/ext)/math.radians((0,7,16,40)[l]); ratio=ratios[l] if l<3 else .012
                wa=[w]*3+[(e/ext)/(0,.12,.35,1.)[l]]; tg=max(2,int(len(F)*ratio*.6)); Fs[l]=faithful(F,m,aov,vis,wa,tg,e/ext,8,.3,3) if l==1 and mat in PALE else simp(F,m.V,at,wa,tg,e/ext,8)[0]
            store.append([node,mat,m,col,fl,Fs])
        if sides: patch_holes(s,store)
        for node,mat,m,col,fl,Fs in store:
            u,inv=np.unique(np.concatenate([g.ravel() for g in Fs.values()]),return_inverse=True); m=Mesh(m.V[u],np.zeros((0,3),int),m.N[u],m.UV[u]); base=block(node,m,col[u]); FL.append(fl[u]) if hasfl else None; o=0
            for l,g in Fs.items():
                g=inv[o:o+g.size].reshape(-1,3); o+=g.size
                if l<3: prim(l,node,mat,g,base,len(u))
                else: rest3.append((node,mat,m,g,base))
        if not has3:   # shrink to budget, dropping the smallest contributors
            tot=sum(len(r[3]) for r in rest3)
            if tot>lod3_budget:
                k=lod3_budget/tot; rest3=[(n,mt,m,simp(G,m.V,m.N,[1e-5]*3,max(1,int(len(G)*k)),.25,8)[0],b) for n,mt,m,G,b in rest3]; ar=[(Mesh(r[2].V,r[3]).area() if len(r[3]) else 0) for r in rest3]; o=np.argsort(ar)[::-1]; acc=0; kp=[]
                for i in o:
                    if acc+len(rest3[i][3])<=lod3_budget: kp.append(rest3[i]); acc+=len(rest3[i][3])
                rest3=kp
            for n,mt,m,G,b in rest3: prim(3,n,mt,G,b,len(m.V))
        lg={}
        for p in s.low: lg.setdefault((p['lod'],p['node'],p['mat']),[]).append(p)
        for (l,node,mat),ps in lg.items():
            m=merge([p['m'] for p in ps]); FL.append(fl8(ps)) if hasfl else None; g=s._grime(m.V,m.N,np.ones(len(m.V))); a=np.clip(.35+.65*np.clip((m.V[:,1]-.05)/.6,0,1),0,1); a=np.where(m.N[:,1]<-.5,a*.4,a); col=(np.stack([a,a,a,1-g],1)*255+.5).astype(np.uint8); base=block(node,m,col); prim(l,node,mat,m.F,base,len(m.V))
        for l in range(1,4):
            lods[l-1]['maxDist']=maxd[l-1]
        lods=[l for l in lods if l['prims']]; path=out or os.path.join(OUT,f'{s.id}.gmdl')
        model=dict(name=s.id,bounds=dict(min=[round(float(x),4) for x in bmin],max=[round(float(x),4) for x in bmax]),nodes=nodes,lods=lods,meta=dict(area='vehicles_heavy'))
        n=write_gbin(path,dict(kind='gmdl',models=[model],materials=mats),dict(pos=np.concatenate(P).ravel(),nrm=np.concatenate(Nn).ravel(),uv=np.concatenate(U).ravel(),idx=np.concatenate(I),col=np.concatenate(C).ravel(),nrm16=np.concatenate(N16).ravel(),**(dict(flap=np.concatenate(FL).ravel()) if hasfl else {})))
        if verbose: print(f"{s.id}: {n/1e6:.2f} MB verts {nv} tris {[l['tris'] for l in lods]} size {np.round(bmax-bmin,3)} nodes {len(nodes)} mats {len(mats)}",flush=True)
        s.bmin,s.bmax=bmin,bmax; return path
def m2q(R):
    from scipy.spatial.transform import Rotation as Ro; q=Ro.from_matrix(R).as_quat(); return q if q[3]>=0 else -q
def quant_normals(N):
    """best-fit i8 normals: pick the vector length 0.86..1 with the least angular error (shader must normalise)"""
    N=unit(N); best=np.full(len(N),9.0); o=np.zeros((len(N),4),np.int8)
    for k in np.linspace(127,109,19):
        q=np.round(N*k); e=np.linalg.norm(unit(q)-N,axis=1); b=e<best-1e-9; best[b]=e[b]; o[b,:3]=q[b]
    return o
def q16(N): o=np.zeros((len(N),4),np.int16); o[:,:3]=np.round(np.clip(unit(N),-1,1)*32767); return o
def opt_order(F):
    try:
        import meshoptimizer as mo, ctypes as C
        from meshoptimizer._loader import lib
        u,inv=np.unique(F,return_inverse=True); i=inv.astype(np.uint32).ravel(); d=np.zeros_like(i); p=C.POINTER(C.c_uint); lib.meshopt_optimizeVertexCache(d.ctypes.data_as(p),i.ctypes.data_as(p),len(i),len(u)); return u[d].reshape(-1,3)
    except Exception: return F
