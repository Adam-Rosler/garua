"""Landmark builder base: collects meshes, doors, lights, props, nav points and preview cameras; finish() writes gmdl + walk gmdl + json fragment.
All coordinates are landmark-local (metres, y relative to the landmark origin)."""
import os,sys,json,math,time,numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import kit,mats,export,sites,ground
from kit import *
from shapely.geometry import Polygon,LineString,Point,MultiPolygon,box as sbox
from shapely.ops import unary_union
class LM:
    def __init__(s,id,y0=None,lift=.15):
        """lift: visible ground above the DTM (blocks/parks/sidewalks sit +0.15 m above the road-level DTM, beaches/trench 0)"""
        s.id=id; s.lift=lift; s.site=sites.S[id]; s.y0=round(ground.H(*s.site['origin'])+lift,2) if y0 is None else y0; s.m=Mesh(id); s.i=Mesh(id+'_int'); s.extra=[]; s.doors=[]; s.lights=[]; s.props=[]; s.nav=[]; s.cams=[]; s.col=[]; s.holes=[]; s.cuts=[]; s.notes=''; s.t=time.time(); s.gh=ground.local(s.site,s.y0-lift); s.anim=[]; s.zones=[]; s.plants=[]; s.sun=None; s.fx=[]; s.more={}       # more: further top-level fields of the entry
    def cut(s,P,mode='hole',y=None,depth=None):
        """terrain interface: polygon(s) in local plan coords; y local height for flat/floor"""
        for g in kit.polys(P if hasattr(P,'geom_type') else Polygon(P)):
            g=Polygon(g.exterior).simplify(.02); q=[tuple(v) for v in np.asarray(g.exterior.coords)[:-1]]; s.holes.append(q); s.cuts.append(dict(poly=q,mode=mode,y=y,depth=depth))
    def foot(s): return Polygon(sites.w2l(s.site,np.asarray(s.site['foot'].exterior.coords)[:-1]))
    def l(s,pts): return sites.w2l(s.site,np.asarray(pts,float))            # world plan -> local
    def osm(s,i): return s.l(sites.osm(i))
    def prop(s,id,x,y,z,yaw=0.,scale=None,variant=None,**k): s.props.append({'id':id,'pos':[round(float(x),3),round(float(y),3),round(float(z),3)],'yaw':round(float(yaw)%(2*PI),4),**({'scale':scale} if scale else {}),**({'variant':variant} if variant is not None else {}),**k})
    def plant(s,sp,x,z,y=None,yaw=None,scale=1.,**k):
        """vegetation placement (species id of the vegetation worker); y None -> visible ground"""
        y=float(s.gh(np.array([x]),np.array([z]))[0]) if y is None else y; s.plants.append({'id':sp,'pos':[round(float(x),2),round(y,2),round(float(z),2)],'yaw':round(float(yaw if yaw is not None else (x*7.3+z*3.1)%6.283),3),'scale':round(scale,3),**k})
    def light(s,x,y,z,lumens=900,color=(1,.80,.55),range=8,type='point',when='night',**k): s.lights.append({'type':type,'pos':[round(float(v),3) for v in(x,y,z)],'lumens':lumens,'color':list(color),'range':range,'when':when,**k})
    def np(s,id,x,y,z,kind='path',yaw=None,links=()): s.nav.append({'id':id,'pos':[round(float(v),2) for v in(x,y,z)],'kind':kind,**({'yaw':round(yaw,3)} if yaw is not None else {}),**({'links':list(links)} if links else {})})
    def cam(s,name,eye,at,fov=62,**k): s.cams.append({'name':name,'eye':list(map(float,eye)),'at':list(map(float,at)),'fov':fov,**k})
    def door(s,id,x,y,z,yaw,w,h,mesh=None,kind='swing',hinge='left',open=1.6,locked=False,**k):
        """door leaf: mesh modelled with hinge line at local x=0 (leaf spans +x for hinge=left, -x for right), bottom y=0, facing +Z"""
        d={'id':id,'pos':[round(float(v),3) for v in(x,y,z)],'yaw':round(float(yaw),4),'w':round(w,3),'h':round(h,3),'kind':kind,'hinge':hinge,'open':open,'locked':locked,**k}
        if mesh is not None: d['model']=mesh.name; (s.extra.append(mesh) if mesh.name not in [m.name for m in s.extra] else None)
        s.doors.append(d)
    def pad(s,P,y,mat=None,grid=2.,kerb='granite',kw=.25,kh=.02,deep=1.2,uvrot=0.,cut=True,m=None,sf='stone',seg=2.,over=.02,c=None):
        """level paved area at height y with a kerb that rises over high ground and skirts down over low ground; cuts the terrain below"""
        import shapely; m=m or s.m; P=P if hasattr(P,'geom_type') else Polygon(P)
        for g in kit.polys(P):
            for r,hole in [(g.exterior,0)]+[(q,1) for q in g.interiors]:
                q=np.asarray(kit.orient(Polygon(shapely.segmentize(r,seg)),-1. if not hole else 1.).exterior.coords)[:-1]; t=np.maximum(y+kh,s.gh(q[:,0],q[:,1])+over) if s.gh is not None else np.full(len(q),y+kh); path=np.column_stack([q[:,0],t,q[:,1]])
                with m.nosolid(): m.sweep([(0,-deep),(0,0),(-kw,0.),(-kw,-.6)],path,kerb,closed=True,smooth=20)
                n=len(q); a=np.arange(n); b=(a+1)%n; v=np.concatenate([path-[0,deep,0],path]); m.wtri(v,np.concatenate([np.stack([a,b,b+n],1),np.stack([a,b+n,a+n],1)]),sf)
            if mat:
                with m.solid(sf): m.floor(g.buffer(-kw*.6,join_style=2),y,mat,grid,uvrot=uvrot,c=c)
            if cut: s.cut(g.buffer(-.08,join_style=2))
    def finish(s,rays=40,dirt=1.,lods=None,maxd=None,int_lods=None,int_maxd=(30,70,110),ground_fn='auto',occl=None,dist=6.,meta=None):
        gf=s.gh if ground_fn=='auto' else ground_fn; models=[s.m]+([s.i] if s.i.parts else [])+s.extra
        # terrain patch as occluder
        gt=None
        if gf is not None:
            f=s.foot().buffer(6); x0,z0,x1,z1=f.bounds; st=max(1.,max(x1-x0,z1-z0)/120); X,Z=np.meshgrid(np.arange(x0,x1+st,st),np.arange(z0,z1+st,st)); Y=gf(X,Z); n=X.shape[1]; k=np.arange(X.size).reshape(X.shape); a,b,c,d=k[:-1,:-1].ravel(),k[:-1,1:].ravel(),k[1:,1:].ravel(),k[1:,:-1].ravel(); T_=np.concatenate([np.stack([a,d,c],1),np.stack([a,c,b],1)]); P=np.column_stack([X.ravel(),Y.ravel()-.03,Z.ravel()]); cen=P[T_].mean(1)
            if s.holes: import shapely; hh=shapely.union_all([Polygon(h) for h in s.holes]).buffer(st); T_=T_[~shapely.contains_xy(hh,cen[:,0],cen[:,2])]
            gt=P[T_]
        if occl is not None: gt=occl if gt is None else np.concatenate([gt,occl])
        export.shade(models,ground=gf,rays=rays,dirt=dirt,ground_tris=gt,dist=dist)
        L=lods or ((1,None),(2,(.35,.03)),(4,(.10,.18))); D=maxd or (45,140,None); out=[(s.m,dict(lods=L,maxd=D))]
        if s.i.parts: out.append((s.i,dict(lods=int_lods or L,maxd=int_maxd)))
        for m in s.extra: out.append((m,dict(lods=((1,None),(2,(.5,.01)),(4,(.2,.03))),maxd=(20,60,None))))
        os.makedirs(export.BUILD,exist_ok=True); r=export.write(f'{export.PUB}/{s.id}.gmdl',out,meta=meta); w=export.write_walk(f'{export.PUB}/{s.id}_walk.gmdl',[s.m,s.i],s.id+'_walk')
        allp=np.concatenate([q['p'] for q in s.m.parts+s.i.parts]); cuts=[{'poly':sites.ring(Polygon(sites.l2w(s.site,c['poly']))),'mode':c['mode'],**({'y':None if c['y'] is None else round(c['y']+s.y0,3)} if c['mode']!='hole' else {}),**({'depth':c['depth']} if c['depth'] else {}),**({'surface':c['surface']} if c.get('surface') else {})} for c in s.cuts]
        fr=dict(pos=[round(float(s.site['origin'][0]),3),s.y0,round(float(s.site['origin'][1]),3)],bounds={'min':allp.min(0).round(2).tolist(),'max':allp.max(0).round(2).tolist()},interiorModel=s.id+'_int' if s.i.parts else None,colliders=[{'type':'mesh','file':f'models/landmarks/{s.id}_walk.gmdl'}]+s.col if w else s.col,doors=s.doors,lights=s.lights,navPoints=s.nav,props=s.props,plants=s.plants,groundCut=cuts,groundLift=s.lift,notes=s.notes,sun=s.sun,cams=s.cams,stats={'tris':r['models'],'mb':r['mb'],'walkTris':w and w['tris'],'materials':r['mats']})
        if s.anim: fr['anim']=s.anim
        if s.zones: fr['zones']=s.zones
        if s.fx: fr['fx']=s.fx
        fr.update(s.more)
        json.dump(fr,open(f'{export.BUILD}/{s.id}.json','w'),ensure_ascii=False); print(s.id,r,'walk',w,'props',len(s.props),'lights',len(s.lights),f'{time.time()-s.t:.1f}s'); return r
