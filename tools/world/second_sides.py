"""second_sides.py GAME ONLINE OUT id,id,...   gives walls their second side back.
Wall sheets that were drawn on a side in ONLINE (public folder) and are not drawn on that side in GAME, although the wall is there, get a second face: the same three corners, turned round. No corner moves, no wall is new, nothing is taken away. Writes OUT/data/stream/lm/<id>.gbin; the walk files are not touched.
CHECK=1 only counts."""
import sys,os,numpy as np; HERE=os.path.dirname(os.path.abspath(__file__))
G,O,OUT,IDS=sys.argv[1:5]; sys.path.insert(0,os.environ.get('GARUA_COMMON') or os.path.join(HERE,'../common')); from gbin import read_gbin,write_gbin
from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh; from scipy.spatial import cKDTree
def load(P,i):
    l=[l for l in read_gbin(P+'/data/stream/landmarks.gbin')[0]['list'] if l['id']==i]
    if not l: return None
    m,a=read_gbin(P+f'/data/stream/lm/{i}.gbin'); return l[0],m,a
def group(l,a,g):
    s=slice(g['v'],g['v']+g['nv']); p=a['pos'].reshape(-1,3)[s]/65535*np.array(g['ext'])+g['min']; return p,a['idx'][g['i']:g['i']+g['ni']].reshape(-1,3).astype(np.int64),a['mat'][s]
unit=lambda T:(lambda n:n/(np.linalg.norm(n,axis=1)[:,None]+1e-15))(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0])); area=lambda T:np.linalg.norm(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]),axis=1)/2
class Sheets:
    """which sides of a wall are drawn at a place: every face is pushed 4 mm forward, so of two faces in one place the ray meets the one that looks at it"""
    def __init__(s,T,two):
        n=unit(T); k=area(T)>1e-7; T,n,two=T[k],n[k],two[k]; T=np.concatenate([T,T[two][:,::-1]]); n=np.concatenate([n,-n[two]]); s.n=n; s.src=np.concatenate([np.nonzero(k)[0],np.nonzero(k)[0][two]]); s.s=rs.EmbreeScene(); TriangleMesh(s.s,(T+n[:,None]*.004).astype(np.float32))
    def drawn(s,p,d,tol,cos=.9,st=.02):   # is there a face at p that looks along d?
        out=np.full(len(p),-1); at=np.zeros(len(p)); live=np.arange(len(p))   # a face seen from behind is not drawn by the game, so the look goes on through it; so it does past end faces that are only grazed
        for _ in range(40):
            if not len(live): break
            o=p[live]+d[live]*(st-at[live])[:,None]; r=s.s.run(o.astype(np.float32),(-d[live]).astype(np.float32),output=True); f=r['primID']; t=at[live]+r['tfar']; hit=(f>=0)&(t<st+tol); c=np.where(hit,(s.n[f]*d[live]).sum(1),0); front=hit&(c>cos); out[live[front]]=s.src[f[front]]; go=hit&~front; at[live[go]]=t[go]+2e-5; live=live[go]
        return out
def opaque(l): return np.array([m.get('alphaMode')!='blend' and not m.get('transmission') for m in l['materials']]),np.array([bool(m.get('doubleSided')) for m in l['materials']])
FINE=[(a/9+1/27,b/9+1/27,1-a/9-b/9-2/27) for a in range(9) for b in range(9-a)]; total={}
for i in IDS.split(','):
    A=load(G,i); B=load(O,i); l,m,a=A
    if B is None: print(i,'is not online, nothing to compare'); continue
    lb,mb,ab=B; pos=np.array(l['pos'])-lb['pos']; assert abs(l['yaw']-lb['yaw'])<1e-6; op,two=opaque(l); opb,twob=opaque(lb); add={}; rep=[]; lost={}; chg={}; held=[0,0.]; rest_=[0]; moved_=[0,0.]; seen_={}
    levels=sorted({g['lod'] for g in m['groups']})
    for lod,kinds in [(q,('main','int')) for q in levels]+[(levels[-1],('main',))]:   # the phone draws the last level of 'main' alone
        S=[]; 
        for (ll,mm,aa,o_,t_,off) in((l,m,a,op,two,0),(lb,mb,ab,opb,twob,-pos)):
            T=[];W=[];VP=[];VN=[];VL=[];TU=[];TM=[]
            for g in mm['groups']:
                if g['lod']!=min(lod,max(q['lod'] for q in mm['groups'])) or g['kind'] not in kinds: continue
                p,I,M=group(ll,aa,g); p=p+off; k=o_[M[I[:,0]]]; T.append(p[I[k]]); W.append(t_[M[I[k,0]]]); s=slice(g['v'],g['v']+g['nv']); TU.append(np.concatenate([aa['uv'].reshape(-1,2)[s][I[k]],aa['col'].reshape(-1,4)[s][I[k]].astype(float)],2)); TM.append(M[I[k,0]]); VP.append(p); VN.append(aa['nrm'].reshape(-1,3)[s]/127.); VL.append(aa['light'].reshape(-1,3)[s])
            S.append((Sheets(np.concatenate(T),np.concatenate(W)),np.concatenate(VP),np.concatenate(VN),np.concatenate(VL),np.concatenate(T),np.concatenate(TU),np.concatenate(TM)))
        new,old=S; tree=cKDTree(old[1]); whole=new[0] if len(kinds)>1 else whole
        for gi,g in enumerate(m['groups']):
            if g['lod']!=lod or g['kind'] not in kinds: continue
            p,I,M=group(l,a,g); T=p[I]; n=unit(T); ar=area(T); ok=np.nonzero((ar>4e-5)&op[M[I[:,0]]]&~two[M[I[:,0]]])[0]; miss=np.zeros(len(ok),bool); on=np.full(len(ok),-1)
            for w in((1/3,1/3,1/3),(.7,.15,.15),(.15,.7,.15),(.15,.15,.7)):
                c=(T[ok]*np.array(w)[None,:,None]).sum(1); d=-n[ok]; o=old[0].drawn(c,d,.012); h=(o>=0)&(new[0].drawn(c,d,.018,.17)<0); on[h&~miss]=o[h&~miss]; miss|=h
            near_=miss.copy()   # walls that stand up to 35 cm elsewhere than online: closed from this side there, only a back here
            for w in((1/3,1/3,1/3),(.7,.15,.15),(.15,.7,.15),(.15,.15,.7)):
                c=(T[ok]*np.array(w)[None,:,None]).sum(1); d=-n[ok]; z=np.nonzero(~miss&(n[ok,1]<.7))[0]
                if not len(z): break
                q=new[0].drawn(c[z],d[z],.35,.17,.35)<0; z=z[q]
                if not len(z): continue
                o=old[0].drawn(c[z],d[z],.35,.8,.35); z=z[o>=0]; on[z]=o[o>=0]; miss[z]=True
            moved_[0]+=int((miss&~near_).sum()); moved_[1]+=float(ar[ok][miss&~near_].sum())
            if os.environ.get('LIST') and lod==0:
                for q in ok[miss][np.argsort(-ar[ok[miss]])][:12]: print('     at',(T[q].mean(0)).round(2).tolist(),'looks',(-n[q]).round(2).tolist(),round(float(ar[q]),3),'m2',l['materials'][M[I[q,0]]]['name'])
            ef=os.path.join(os.environ.get('EXTRA','-'),i+'.npz')   # measured looks: somebody stands in the city and meets this back, online a wall was in the way
            if os.path.exists(ef) and len(ok):
                z=np.load(ef); pp,dd_,tag=z['p'],z['d'],z['lod']; own=rs.EmbreeScene(); TriangleMesh(own,T[ok].astype(np.float32)); pp,dd_,tl=[q[(tag==2) if len(kinds)==1 else (tag==0) if lod<2 else (tag>=0)] for q in(pp,dd_,tag)]; tolx=np.where((tl==0)&(lod==0)|(tl==2)&(lod==2),.008,.05); at=np.zeros(len(pp)); live=np.arange(len(pp)); hitf=np.zeros(len(ok),bool)
                for _ in range(30):
                    if not len(live): break
                    r=own.run((pp[live]+dd_[live]*(at[live]-.06)[:,None]).astype(np.float32),dd_[live].astype(np.float32),output=True); h=r['primID']; t=at[live]+r['tfar']; g_=(h>=0)&(t<.06+tolx[live]); live,h,t=live[g_],h[g_],t[g_]; use=(np.abs(t-.06)<tolx[live])&((n[ok][h]*dd_[live]).sum(1)>.01); hitf[h[use]]=True; at[live]=t+2e-5
                if hitf.any():
                    c=T[ok].mean(1); d=-n[ok]; hitf&=whole.drawn(c,d,.006,.17,.006)<0 if os.environ.get('CHECK')!='1' else True; fresh_=hitf&~miss; moved_[0]+=int(fresh_.sum()); moved_[1]+=float(ar[ok][fresh_].sum()); on[fresh_]=0; miss|=fresh_
            f=ok[miss]; rep.append((lod if len(kinds)>1 else 'phone',g['kind'],len(f),float(ar[f].sum())))
            if len(f):
                # corners: place from the game's face; surface, colour and pattern from the face online (its pattern carried on over the plane), light from the nearest corner online that looks the same way
                src=on[miss]; X=T[f]; OT=old[4][src]; OU=old[5][src]; name=[q['name'] for q in l['materials']]; to=np.array([name.index(q['name']) if q['name'] in name else -1 for q in lb['materials']]); mo=to[old[6][src]]; mg=M[I[f,0]]; gone=mo<0; mo=np.where((miss&~near_)[miss],-1,mo); diff=(mo>=0)&(mo!=mg)
                for q in np.unique(old[6][src[gone]]): lost[lb['materials'][q]['name']]=lost.get(lb['materials'][q]['name'],0)+float(ar[f][gone&(old[6][src]==q)].sum())
                under=np.zeros(len(f),bool)   # part of the new face lies together with a face of the game that looks the same way: then it is set back, so that the old one always wins and nothing flickers
                for w in FINE:
                    c=(X*np.array(w)[None,:,None]).sum(1); d=-n[f]; r=whole.s.run((c+d*.012).astype(np.float32),(-d).astype(np.float32),output=True); h=r['primID']; under|=(h>=0)&((whole.n[h]*d).sum(1)>.95)&(np.abs(.008-r['tfar'])<.0045)
                diff|=under; held[0]+=int(under.sum()); held[1]+=float(ar[f][under].sum()); ds=f[~diff]; dd=np.nonzero(diff)[0]; at=[];xi=[];nn=0
                if len(ds):
                    u,x=np.unique(I[ds],return_inverse=True); x=x.reshape(-1,3); fn=np.zeros((len(u),3)); np.add.at(fn,x.reshape(-1),np.repeat(-n[ds]*ar[ds][:,None],3,0)); nr=-a['nrm'].reshape(-1,3)[g['v']+u].astype(np.int16); nr[(nr*fn).sum(1)<0]*=-1
                    at.append((a['pos'].reshape(-1,3)[g['v']+u],nr,a['uv'].reshape(-1,2)[g['v']+u],a['col'].reshape(-1,4)[g['v']+u],a['mat'][g['v']+u],p[u],fn,a['light'].reshape(-1,3)[g['v']+u])); xi.append(x[:,::-1]); nn=len(u)
                if len(dd):
                    E1=OT[dd,1]-OT[dd,0]; E2=OT[dd,2]-OT[dd,0]; R=X[dd]-OT[dd][:,:1]; d11=(E1*E1).sum(1)[:,None]; d12=(E1*E2).sum(1)[:,None]; d22=(E2*E2).sum(1)[:,None]; r1=(R*E1[:,None]).sum(2); r2=(R*E2[:,None]).sum(2); D=d11*d22-d12*d12; b1=(d22*r1-d12*r2)/D; b2=(d11*r2-d12*r1)/D; U=OU[dd]; V=U[:,:1]+b1[...,None]*(U[:,1:2]-U[:,:1])+b2[...,None]*(U[:,2:]-U[:,:1]); lo,hi=U[...,2:].min(1),U[...,2:].max(1); col=np.clip(V[...,2:],lo[:,None],hi[:,None]).round().astype(np.uint8); k=len(dd)*3; fd=f[dd]; fn=np.repeat(-n[fd],3,0); own=mo[dd]<0; uvn=V[...,:2].copy(); uvn[own]=a['uv'].reshape(-1,2)[g['v']+I[fd[own]]]; col[own]=a['col'].reshape(-1,4)[g['v']+I[fd[own]]]; mm_=np.where(own,mg[dd],mo[dd]); pq=a['pos'].reshape(-1,3)[g['v']+I[fd]].astype(np.int64); u_=under[dd]; step=np.array(g['ext'])/65535; 
                    if u_.any():
                        XX=X[dd][u_]; nn_=n[fd[u_]]; q1=max(.006,0); base_=np.maximum(q1,1.6*(np.abs(nn_)*step).sum(1)); best=np.full(len(XX),1e9); keep_=np.zeros((len(XX),3,3),np.int64)
                        for more in(0,.002,.004,.006,-.002,.0085):   # the first depth at which it lies together with nothing
                            pt=np.clip(np.round((XX+nn_[:,None]*(base_+more)[:,None,None]-g['min'])/step),0,65535); Y=pt*step+g['min']; my=unit(Y); bad=np.zeros(len(XX))
                            for w in FINE:
                                c=(Y*np.array(w)[None,:,None]).sum(1); d=-nn_
                                for far_ in(.012,.0065): r=whole.s.run((c+d*far_).astype(np.float32),(-d).astype(np.float32),output=True); h=r['primID']; bad+=(h>=0)&((whole.n[h]*d).sum(1)>.95)&(np.abs(far_-.004-r['tfar'])<.0022)
                            bad+=((my*nn_).sum(1)<.95)*50; b_=bad<best-1e-9; best[b_]=bad[b_]; keep_[b_]=pt[b_]
                        pq[u_]=keep_; rest_[0]+=int((best>0).sum())
                    at.append((pq.reshape(-1,3),np.round(fn*127).astype(np.int16),uvn.reshape(-1,2),col.reshape(-1,4),np.repeat(mm_,3),X[dd].reshape(-1,3),fn,a['light'].reshape(-1,3)[g['v']+I[fd]].reshape(-1,3))); xi.append((np.arange(k).reshape(-1,3)+nn)[:,::-1])
                    for q in range(len(dd)): kk=(name[mg[dd[q]]],name[mm_[q]]); chg[kk]=chg.get(kk,0)+float(ar[f[dd[q]]])
                po,nr,uv,col,mt,xyz,fn,lt=(np.concatenate(q) for q in zip(*at)); lt=lt.copy(); fn=fn/(np.linalg.norm(fn,axis=1)[:,None]+1e-12); D,J=tree.query(xyz,k=24,distance_upper_bound=.6,workers=2); done=np.zeros(len(xyz),bool)
                for q in range(24):
                    j=J[:,q]; h=(j<len(old[1]))&~done; h[h]&=(old[2][j[h]]*fn[h]).sum(1)>.7; lt[h]=old[3][j[h]]; done|=h
                if gi in add:   # found before for the whole building, now for the phone: only faces that are not there yet
                    e,ex_,q_=add[gi]; have=seen_[gi]; xx=np.concatenate(xi); ord_=np.concatenate([ds,f[dd]]); fresh=np.array([int(z) not in have for z in ord_],bool); have.update(map(int,ord_)); xi=[xx[fresh]+len(e['pos'])]; new_=dict(pos=po,nrm=np.clip(nr,-127,127),uv=uv,col=col,light=lt,mat=mt[:,None]); add[gi]=({k:np.concatenate([e[k],new_[k]]) for k in e},np.concatenate([ex_,xi[0]]),q_+int(done.sum())); continue
                seen_[gi]=set(map(int,f)); add[gi]=({'pos':po,'nrm':np.clip(nr,-127,127),'uv':uv,'col':col,'light':lt,'mat':mt[:,None]},np.concatenate(xi),int(done.sum()))
    for lod in sorted({r[0] for r in rep},key=str): print(i,'lod',lod,'closed online, open now:',sum(r[2] for r in rep if r[0]==lod),'faces',round(sum(r[3] for r in rep if r[0]==lod),2),'m2')
    if os.environ.get('CHECK')=='1': print(i,'of these beside a wall that moved:',moved_)
    if os.environ.get('CHECK')=='1' or not add: continue
    cols={k:[] for k in('pos','nrm','uv','col','light','mat')}; idx=[]; v=ii=0; wd={'pos':3,'nrm':3,'uv':2,'col':4,'light':3,'mat':1}; mats={}
    for gi,g in enumerate(m['groups']):
        s=slice(g['v'],g['v']+g['nv']); part={k:a[k].reshape(-1,wd[k])[s] for k in cols}; I=a['idx'][g['i']:g['i']+g['ni']]; nv=g['nv']
        if gi in add:
            ex,x,_=add[gi]; part={k:np.concatenate([part[k],ex[k].astype(part[k].dtype)]) for k in cols}; I=np.concatenate([I,(x+nv).reshape(-1).astype(I.dtype)])
            for q in ex['mat'][x[:,0],0]: mats[l['materials'][q]['name']]=mats.get(l['materials'][q]['name'],0)+1
        for k in cols: cols[k].append(part[k])
        idx.append(I); g['v'],g['nv'],g['i'],g['ni']=v,len(part['mat']),ii,len(I); v+=len(part['mat']); ii+=len(I)
    out={k:(np.concatenate(cols[k]).reshape(-1) if k in cols else np.concatenate(idx) if k=='idx' else a[k]) for k in a}; assert len(m['groups'])==len(idx); f=OUT+f'/data/stream/lm/{i}.gbin'; os.makedirs(os.path.dirname(f),exist_ok=True); write_gbin(f,m,out,gz=True); print('   written',os.path.getsize(f),'bytes, before',os.path.getsize(G+f'/data/stream/lm/{i}.gbin'),'| light from online for',sum(q[2] for q in add.values()),'of',sum(len(q[0]['pos']) for q in add.values()),'corners | surfaces:',sorted(mats.items(),key=lambda q:-q[1])[:14])

    print('   other surface than the front (front, back) m2:',sorted(((k,round(v,2)) for k,v in chg.items()),key=lambda q:-q[1])[:16]); print('   surface online that the game no longer has, front surface used m2:',{k:round(v,2) for k,v in lost.items()}); print('   set back behind a face that looks the same way:',held[0],'faces',round(held[1],2),'m2, still together with one:',rest_[0],'| walls that moved: ',moved_)
