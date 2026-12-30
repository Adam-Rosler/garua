"""LOD1 and LOD2 that look like LOD0.  python lodfit.py [id ...] [--log]
Fewer and larger cards shade each other less and miss some of the cover.  For every LOD this measures (match.py) opacity, sun light and sky light against a supersampled LOD0 at the distances where the LOD is
used and corrects the size of the cards (per variant), the base colour of the LOD's own leaf material (r g b) and the baked occlusion.  Runs after species.py, before far.py; running it again changes little."""
import os, sys, math, numpy as np
from gpu import *; import gpu, facts; from geom import comps; from match import crown, R, total; from gbin import write_gbin
WIDTH={'palm','grass','lawn','succulent'}; WIDE={'araucaria','banana','papyrus','reed_cliff','potted_b','potted_c'}     # long leaves only get wider, not longer
def dist(id,L,d): a=d[L-1]; b=min(d[L],230.); return math.sqrt(a*max(b,a*1.2))
class Fit:
    def __init__(s,id,pv):
        s.id=id; s.pv=pv; s.f=os.path.join(ROOT,'public/models/veg',id+'.gmdl'); s.meta,arr=read_gbin(s.f); s.arr={k:v.copy() for k,v in arr.items()}; s.pos0=s.arr['pos'].reshape(-1,3).copy(); s.col0=s.arr['col'].reshape(-1,4).copy(); s.wide=facts.F(id)['kind'] in WIDTH or id in WIDE; M=s.meta['materials']; s.base0=[list(m['baseColor']) for m in M]; s.J={}
        for m in s.meta['models']:
            for L in(1,2):
                for p in m['lods'][L]['prims']:
                    if M[p['mat']]['veg']!='leaf': continue
                    a,b=p['baseVertex'],p['baseVertex']+p['vertexCount']; I=s.arr['idx'][p['firstIndex']:p['firstIndex']+p['indexCount']].reshape(-1,3).astype(np.int64); l=comps(I,b-a); lv=np.zeros(b-a,int); lv[I.ravel()]=np.repeat(l,3); n=l.max()+1; w=np.bincount(lv,minlength=n); P=s.pos0[a:b]; C=np.stack([np.bincount(lv,P[:,k],n) for k in range(3)],1)/w[:,None]; ax=None
                    if s.wide: D=P-C[lv]; S=np.stack([[np.bincount(lv,D[:,i]*D[:,j],n) for i in range(3)] for j in range(3)]).transpose(2,0,1); ax=np.linalg.eigh(S)[1][:,:,2][lv]
                    s.J.setdefault((m['name'],L),[]).append((a,b,C[lv],ax,p['mat']))
        s.sc={k:1. for k in s.J}; s.ao={L:1. for L in(1,2)}; s.rgb={i:np.ones(3) for i,m in enumerate(M)}
    def apply(s):
        P=s.arr['pos'].reshape(-1,3); C=s.arr['col'].reshape(-1,4)
        for (n,L),js in s.J.items():
            k=s.sc[(n,L)]
            for a,b,c,ax,_ in js:
                d=s.pos0[a:b]-c
                if ax is None: P[a:b]=c+d*k
                else: t=(d*ax).sum(1,keepdims=True)*ax; P[a:b]=c+t+(d-t)*k*k
                C[a:b,3]=np.clip(s.col0[a:b,3]*s.ao[L]+.5,0,255)
        for i,m in enumerate(s.meta['materials']): m['baseColor']=[round(float(np.clip(x*y,0,2)),4) for x,y in zip(s.base0[i][:3],s.rgb[i])]+[s.base0[i][3]]
        s.pv.load_data(s.meta,s.arr)
    def run(s,its=5,log=False):
        wall=lambda m:m['meta'].get('form')=='wall' or facts.F(s.id)['kind']=='wall'; V=s.meta['models']; s.apply(); D={L:[935/dist(s.id,L,[l['maxDist'] for l in m['lods']]) for m in V] for L in(1,2)}; T={L:[crown(s.pv,s.id,m['name'],m['bounds'],'ref',p,wall=wall(m)) for m,p in zip(V,D[L])] for L in D}; first={}; best={}
        for it in range(its):
            for L in D:
                q=[R(crown(s.pv,s.id,m['name'],m['bounds'],L,p,wall=wall(m)),t) for m,p,t in zip(V,D[L],T[L])]; r=total(q); first.setdefault(L,r); e=abs(np.log(r.sun)).mean()+.6*abs(math.log(r.sky))+np.mean([abs(math.log(max(x.opacity,.05))) for x in q])
                if log: print('  ',s.id,'lod',L,it,r,f'{e:.3f}',flush=True)
                if L not in best or e<best[L][0]: best[L]=(e,{k:v for k,v in s.sc.items() if k[1]==L},s.ao[L],{j[4]:s.rgb[j[4]].copy() for k,js in s.J.items() if k[1]==L for j in js},r)
                if it==its-1: continue
                g=.9 if it<2 else .6
                for m,x in zip(V,q):
                    k=(m['name'],L)
                    if k in s.sc: s.sc[k]=float(np.clip(s.sc[k]*max(x.opacity,.3)**(-.62*g),.82,1.42))
                mats={}
                for m,x in zip(V,q):
                    for j in s.J.get((m['name'],L),[]): mats.setdefault(j[4],[]).append(x)
                o=np.mean([np.log(v).mean() for v in s.rgb.values()])
                for i,x in mats.items(): s.rgb[i]=np.clip(s.rgb[i]*total(x).sun**(-1.08*g),.40,1.9)
                c=float(np.exp(-1.08*g*np.log(r.sun).mean())); s.ao[L]=float(np.clip(s.ao[L]*(1/(r.sky*c))**g,.4,2.4))
            s.apply()
        for L,(e,sc,ao,rgb,r) in best.items(): s.sc.update(sc); s.ao[L]=ao; s.rgb.update(rgb)
        s.apply(); s.meta['lodfit']={str(L):dict(scale=[round(s.sc[(m['name'],L)],3) for m in V if (m['name'],L) in s.sc],ao=round(s.ao[L],3)) for L in D}; t=s.f+'.tmp%d'%os.getpid(); write_gbin(t,s.meta,s.arr,gz=True); os.replace(t,s.f)
        for L in D: print('lodfit',s.id,'lod',L,f'{np.mean(D[L]):.0f} px/m',first[L],'=>',best[L][4],'scale',[round(s.sc[(m['name'],L)],2) for m in V if (m['name'],L) in s.sc],f'ao x{s.ao[L]:.2f}',flush=True)
SKIP={'potted_a','potted_b','potted_c','potted_d','fallen_leaves','grass_blade_patch'}      # pots dominate, ground litter and lawn have no silhouette
if __name__=='__main__':
    st=[]; gpu.guard([a for a in sys.argv[1:] if a[0]!='-'] or [i for i in facts.FACTS if i not in SKIP],lambda i:Fit(i,(st or st.append(Preview(shadow=4096)) or st)[0]).run(log='--log' in sys.argv) if i not in SKIP else None)
