"""Shipped landmark (straight down) against the official 5 cm aerial photo and the survey outlines.
 python plan.py <id> [--pad 12] [--res .1] [--crop x0,z0,x1,z1] [--photo] [--lay build,lots,rec,via,trees] [--cut y] [--local] -> assets_src/landmarks/shots/<id>_plan.jpg
 left = photo, middle = model, right = photo with the model's edges (red = steps/walls, cyan = material borders, yellow = footprint, white dashes = official outlines)
 --photo: only the photo (with outlines); --local: axes of the picture = local axes of the landmark; --cut y: remove everything above local height y
 The photo is only measured, never shipped."""
import sys,os,json,math,functools,numpy as np,cv2
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE); import sites,ground,mats; from sites import wf,S
sys.path[:0]=[wf.path('tools/common'),wf.path('tools/survey')]; from gbin import read_gbin; import muni
from shapely.geometry import box,Polygon
SH=wf.path('assets_src/landmarks/shots'); BUILD=wf.path('assets_src/landmarks/build')
LAY=dict(build=('tg_construccion',(0,90,255)),lots=('tg_lotes',(255,255,0)),rec=('tg_area_rec',(90,255,90)),via=('tg_comp_via',(255,170,60)),mon=('tg_monumento',(255,0,255)),trees=('tg_componente_vegetacion',(0,255,0)),lamps=('tg_componente_farola_ornamental',(180,255,255)),poles=('tg_componente_postes_alumbrado',(0,255,255)),bins=('tg_componente_tacho_basura',(200,100,100)),refl=('tg_componente_reflector',(0,200,255)))
def tris(id,cut=None):
    """LOD0 of everything that is shipped, placed, in local coordinates: triangles, linear colours, material index"""
    f=json.load(open(f'{BUILD}/{id}.json')); meta,A=read_gbin(wf.path(f'public/models/landmarks/{id}.gmdl')); P,I,C=A['pos'].reshape(-1,3),A['idx'],A['col'].reshape(-1,4)/255.; T,K,M=[],[],[]
    col=[]
    for m in meta['materials']:
        c=np.array(m['baseColor'][:3],float)
        if m['set']:
            n=os.path.basename(m['set'])[:-5]; a=(mats.WORLD.get('w:'+n) or {}).get('avg') if '/world/' in m['set'] else None
            if a is None: a=_avg(m['set'])
            c=c*np.array(a)
        col.append(np.clip(c,0,1.2))
    doors={}
    for d in f.get('doors',[]):
        if d.get('model'): doors.setdefault(d['model'],[]).append((d['pos'],d.get('yaw',0)))
    for a in f.get('anim',[]) or []:
        if a.get('pos') is not None: doors.setdefault(a['node'],[]).append((a['pos'],a.get('yaw',0)))
    for md in meta['models']:
        pl=doors.get(md['name'],[([0,0,0],0)])
        for q in md['lods'][0]['prims']:
            if meta['materials'][q['mat']]['alphaMode']=='blend' and meta['materials'][q['mat']]['baseColor'][3]<.4: continue
            nd=md['nodes'][q['node']]; i=I[q['firstIndex']:q['firstIndex']+q['indexCount']]+q['baseVertex']; t=P[i].reshape(-1,3,3)
            if nd['name']!='root' and any(nd['t']): t=t+np.array(nd['t'])
            for ps,yw in pl:
                c,s=math.cos(yw),math.sin(yw); w=np.stack([ps[0]+c*t[...,0]+s*t[...,2],ps[1]+t[...,1],ps[2]-s*t[...,0]+c*t[...,2]],-1); T.append(w); K.append(np.clip(C[i,:3].reshape(-1,3,3).mean(1)*col[q['mat']],0,1.)); M.append(np.full(len(w),q['mat']))
    T,K,M=np.concatenate(T),np.concatenate(K),np.concatenate(M)
    if cut is not None: k=T[...,1].min(1)<cut; T,K,M=T[k],K[k],M[k]
    return f,T,K,M
@functools.lru_cache(None)
def _avg(st):
    p=wf.path('public',st)
    try: m,_=read_gbin(p); return tuple(m.get('avgAlbedo') or (.5,.5,.5))
    except Exception: return (.5,.5,.5)
def cast(T,X,Z,top=400.):
    from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    sc=rs.EmbreeScene(); TriangleMesh(sc,T.astype(np.float32)); n=X.size; o=np.column_stack([X.ravel(),np.full(n,top),Z.ravel()]).astype(np.float32); d=np.tile(np.array([[0,-1,0]],np.float32),(n,1)); r=sc.run(o,d,output=True); t=r['primID']; y=np.where(t>=0,top-r['tfar'],np.nan); return t.reshape(X.shape),y.reshape(X.shape)
def srgb(c): c=np.clip(c,0,1); return np.where(c<=.0031308,c*12.92,1.055*c**(1/2.4)-.055)
def grid(id,crop=None,pad=12,res=.1,loc=False):
    """pixel grid: world X,Z arrays + function world->pixel"""
    s=S[id]
    if loc:
        q=sites.w2l(s,np.array(s['foot'].exterior.coords)); x0,z0,x1,z1=crop or (q[:,0].min()-pad,q[:,1].min()-pad,q[:,0].max()+pad,q[:,1].max()+pad)
    else: b=s['foot'].bounds; x0,z0,x1,z1=crop or (b[0]-pad,b[1]-pad,b[2]+pad,b[3]+pad)
    W,H=int(round((x1-x0)/res)),int(round((z1-z0)/res)); U,V=np.meshgrid(x0+(np.arange(W)+.5)*res,z0+(np.arange(H)+.5)*res)
    if loc: w=sites.l2w(s,np.column_stack([U.ravel(),V.ravel()])); return w[:,0].reshape(U.shape),w[:,1].reshape(U.shape),(lambda p:(sites.w2l(s,np.asarray(p,float)[:,:2])-[x0,z0])/res),(x0,z0,x1,z1)
    return U,V,(lambda p:(np.asarray(p,float)[:,:2]-[x0,z0])/res),(x0,z0,x1,z1)
@functools.lru_cache(None)
def _shift():
    try: d=np.load(wf.path('geo/build/ground/photo_shift.npz')); return d['D'].astype(np.float32),float(d['x0']),float(d['z0'])
    except Exception: return None
def shift(X,Z):
    """displacement of the photo against the survey (ground team's measurement): photo position = survey position + shift"""
    q=_shift()
    if q is None: return np.zeros(X.shape+(2,),np.float32)
    D,x0,z0=q; u=((X-x0)/64).astype(np.float32); v=((Z-z0)/64).astype(np.float32); return np.stack([cv2.remap(D[...,k],u,v,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE) for k in(0,1)],-1)
def photo(X,Z,res):
    """aerial photo resampled at SURVEY coordinates X,Z"""
    X=np.asarray(X,float); Z=np.asarray(Z,float); d=shift(X,Z); X=X+d[...,0]; Z=Z+d[...,1]
    x0,z0,x1,z1=X.min()-1,Z.min()-1,X.max()+1,Z.max()+1; r=.05 if res<.075 else .1 if res<.15 else res; im=muni.photo(x0,z0,x1,z1,r); return cv2.remap(im,((X-x0)/r-.5).astype(np.float32),((Z-z0)/r-.5).astype(np.float32),cv2.INTER_LINEAR)
def outlines(im,px,B,lay,s=None):
    for k in lay:
        n,c=LAY[k]
        for g,p in muni.layer(n):
            if not g.intersects(B): continue
            for q in getattr(g,'geoms',[g]):
                if q.geom_type=='Point': u=px(np.array(q.coords))[0]; cv2.circle(im,(int(u[0]),int(u[1])),5,c,1,cv2.LINE_AA)
                else:
                    for r in([q.exterior]+list(q.interiors) if q.geom_type=='Polygon' else [q]): cv2.polylines(im,[np.round(px(np.array(r.coords))).astype(np.int32)],False,c,1,cv2.LINE_AA)
def plan(id,crop=None,pad=12,res=.1,lay=('build','rec'),cut=None,loc=False,onlyphoto=False,plants=True,out=None,ticks=True):
    s=S[id]; X,Z,px,ext=grid(id,crop,pad,res,loc); ph=photo(X,Z,res); B=box(X.min(),Z.min(),X.max(),Z.max()); H,W=X.shape; a=ph.copy(); outlines(a,px,B,lay)
    def axes(im):
        if not ticks: return im
        st=next(t for t in(1,2,5,10,20,50,100) if (ext[2]-ext[0])/t<=16)
        for v in np.arange(math.ceil(ext[0]/st)*st,ext[2],st): u=int((v-ext[0])/res); cv2.line(im,(u,0),(u,6),(255,255,255),2); cv2.putText(im,f'{v:g}',(u+2,16),0,.42,(0,0,0),3); cv2.putText(im,f'{v:g}',(u+2,16),0,.42,(255,255,255),1,cv2.LINE_AA)
        for v in np.arange(math.ceil(ext[1]/st)*st,ext[3],st): u=int((v-ext[1])/res); cv2.line(im,(0,u),(6,u),(255,255,255),2); cv2.putText(im,f'{v:g}',(8,u+4),0,.42,(0,0,0),3); cv2.putText(im,f'{v:g}',(8,u+4),0,.42,(255,255,255),1,cv2.LINE_AA)
        return im
    out=out or f'{SH}/{id}_plan.jpg'
    if onlyphoto: cv2.imwrite(out,axes(a),[1,90]); return out,a.shape
    f,T,K,M=tris(id,cut); L=sites.w2l(s,np.column_stack([X.ravel(),Z.ravel()])); t,y=cast(T,L[:,0].reshape(X.shape),L[:,1].reshape(X.shape)); ok=t>=0; n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9); sh=.55+.45*np.abs(n[:,1]); im=np.full((H,W,3),60,np.uint8); c=srgb(K*sh[:,None]*1.15)[:,::-1]*255; im[ok]=c[t[ok]].astype(np.uint8)
    yy=np.where(ok,y,-99.); e=np.zeros((H,W),bool); e[:,1:]|=np.abs(np.diff(yy,axis=1))>.12+res*.6; e[1:]|=np.abs(np.diff(yy,axis=0))>.12+res*.6; mm=np.where(ok,M[np.maximum(t,0)],-1); g=np.zeros((H,W),bool); g[:,1:]|=mm[:,1:]!=mm[:,:-1]; g[1:]|=mm[1:]!=mm[:-1]; o=ph.copy(); o[g&~e]=(255,255,0); o[e]=(0,0,255); im[e]=(im[e]*.45).astype(np.uint8)
    if plants:
        for p in f.get('plants',[]) or []: u=px(sites.l2w(s,[[p['pos'][0],p['pos'][2]]]))[0]; cv2.circle(im,(int(u[0]),int(u[1])),max(2,int(.8/res)),(40,120,40),1,cv2.LINE_AA)
        for p in f.get('props',[]) or []: u=px(sites.l2w(s,[[p['pos'][0],p['pos'][2]]]))[0]; cv2.circle(im,(int(u[0]),int(u[1])),max(1,int(.3/res)),(200,60,200),-1)
    fp=np.round(px(np.array(s['foot'].exterior.coords))).astype(np.int32); cv2.polylines(o,[fp],True,(0,255,255),1,cv2.LINE_AA); outlines(o,px,B,lay); sep=np.full((H,6,3),255,np.uint8); r=np.hstack([axes(a),sep,axes(im),sep,axes(o)]); cv2.imwrite(out,r,[1,88]); return out,r.shape
if __name__=='__main__':
    a=sys.argv[1:]; a=[x for v in a for x in(v.split('=',1) if v.startswith('--') and '=' in v else [v])]; o=lambda k,d=None:(a[a.index(k)+1] if k in a else d); c=o('--crop'); print(plan(a[0],tuple(map(float,c.split(','))) if c else None,float(o('--pad',12)),float(o('--res',.1)),[t for t in o('--lay','build,rec').split(',') if t],float(o('--cut')) if '--cut' in a else None,'--local' in a,'--photo' in a,out=o('--out')))
