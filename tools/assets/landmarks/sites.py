"""Site table of the 19 landmarks: origin, yaw, footprint (from OSM), replaced OSM ids.  World metres (x east, z south).
 local->world: x = ox + cos(r)*lx + sin(r)*lz ; z = oz - sin(r)*lx + cos(r)*lz      (model faces local +Z, forward=(sin r,0,cos r))"""
import sys,os,json,math,functools,numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import osmq,real_names; from osmq import wf
from shapely.geometry import Polygon,MultiPolygon,Point,LineString,box
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
import shapely
@functools.lru_cache(None)
def _index(): return {e['id']:(f,e,t,q) for f,e,t,q in osmq.feats()}
def osm(i): return _index()[i][3]
def opoly(i):
    P=Polygon(osm(i)); return P if P.is_valid else P.buffer(0)
def face(dx,dz): return math.atan2(dx,dz)       # yaw whose forward is (dx,dz)
def edge_yaw(p,q,inside):
    """yaw of outward normal of edge p-q, inside = a point inside the building"""
    d=np.subtract(q,p); n=np.array([d[1],-d[0]])/np.hypot(*d); return face(*(n if np.dot(n,np.subtract(p,inside))>0 else -n))
@functools.lru_cache(None)
def _bld():
    r=[]
    for f,e,t,q in osmq.feats():
        if f=='buildings' and len(q)>3:
            P=Polygon(q); r.append((e['id'],P if P.is_valid else P.buffer(0)))
    return r
def overlapped(P,frac=.5): return sorted({i for i,b in _bld() if b.area>0 and b.intersects(P) and b.intersection(P).area/b.area>=frac})
def ring(P): return [[round(x,2),round(z,2)] for x,z in list(orient(P,-1).exterior.coords)[:-1]]     # CCW on a north-up map = CW in (x,z)
def close(P,d): 
    P=P.buffer(d,join_style=2).buffer(-d,join_style=2); return max(P.geoms,key=lambda g:g.area) if isinstance(P,MultiPolygon) else P
def polys_(P): return [P] if isinstance(P,Polygon) else list(P.geoms)
S={}
OVALO=[(-28.77,-257.64),(-27.51,-258.14),(-25.84,-258.44),(-24.68,-258.45),(-23.58,-258.22),(-21.99,-257.63),(-20.52,-256.75),(-19.39,-255.68),(-18.12,-254.14),(-17.04,-252.44),(-16.08,-250.44),(-15.23,-248.17),(-14.52,-244.59),(-14.38,-242.48),(-14.38,-240.37),(-14.75,-236.17),(-15.43,-232.95),(-16.5,-229.84),(-18.14,-226.3),(-19.22,-224.33),(-20.44,-222.42),(-21.48,-221.19),(-22.76,-219.96),(-22.1,-219.23),(-24.16,-217.64),(-25.69,-216.8),(-27.16,-216.27),(-29.23,-216.02),(-31.12,-216.32),(-32.29,-216.83),(-33.94,-218.16),(-36.01,-220.98),(-38.2,-225.15),(-39.4,-228.65),(-40.0,-231.72),(-40.36,-235.52),(-40.36,-237.44),(-40.09,-240.99),(-39.52,-244.25),(-38.56,-247.41),(-37.12,-250.26),(-35.35,-252.9),(-32.77,-255.81),(-30.97,-257.31),(-29.21,-258.47)]
def site(id,origin,yaw,foot,extra=(),frac=.5,interior=False): S[id]=dict(id=id,name=real_names.name(id),origin=[round(origin[0],3),round(origin[1],3)],yaw=round(yaw,6),foot=foot,osm=sorted(set(overlapped(foot,frac))|set(extra)),interior=interior)
def build():
    # 1 huaca: yaw 0, origin site centre
    site('huaca_pucllana',(-560,-1120),0,opoly(496000353))
    # 2 church: front edge (-92.8,3.1)-(-68.1,15.8) faces NNE to the park
    c0=(-99.55,44.1); arc=[(c0[0]+8.45*math.cos(t),c0[1]+8.45*math.sin(t)) for t in np.linspace(math.atan2(46.94-c0[1],-91.63-c0[0]),2*math.pi+math.atan2(39.53-c0[1],-106.56-c0[0]),25)]
    site('iglesia_milagrosa',(-82.06,11.17),2.648498,Polygon([(-110.22,36.97),(-107.62,32.12),(-107.08,32.41),(-95.47,10.78),(-92.63,5.49),(-71.49,16.85),(-74.32,22.13),(-85.8,43.84),(-84.8,44.38),(-87.4,49.21),(-91.63,46.94)]+arc[1:-1]+[(-106.56,39.53),(-106.25,39.1)]),extra=[245447349],interior=True)
    # 3 town hall: L of two buildings, main front on Av. Larco (east)
    PM=[(-44.14,32.43),(-47.97,30.44),(-47.32,29.19),(-59.07,23.07),(-59.72,24.32),(-63.55,22.32),(-73.58,41.57),(-61.74,47.72),(-59.79,43.97),(-59.18,44.3),(-56.8,48.8),(-58.1,49.62),(-59.26,51.86),(-60.54,55.25),(-60.28,57.31),(-58.58,58.91),(-58.31,58.62),(-58.69,64.71),(-59.98,64.63),(-60.27,69.32),(-57.58,69.49),(-58.37,82.42),(-40.85,83.49),(-39.78,66.01),(-38.93,65.7),(-38.61,60.45),(-39.41,60.04),(-38.35,42.67),(-37.72,42.31),(-37.6,40.23),(-36.99,39.41),(-39.91,33.84),(-40.65,33.57),(-43.5,32.09)]
    site('palacio_municipal',(-39.6,63.0),1.5097,Polygon(PM),extra=[809630876,11154170])
    site('parque_kennedy_anfiteatro',(-95.15,-61.59),0,Point(-95.15,-61.59).buffer(7.43,quad_segs=16))      # bowl: size measured on the 2022 photo, centre from the survey like the kerbs around it
    site('faro_marina',(-1230.48,256.42),face(.582,-.813),Point(-1230.48,256.42).buffer(14.42,quad_segs=16),interior=True)      # tower axis and slab walk measured on the 2022 photo
    y_=-1.01603; o_=(-738.7,675.0); c_,k_=math.cos(y_),math.sin(y_); site('puente_villena',o_,y_,Polygon([(o_[0]+c_*a+k_*b,o_[1]-k_*a+c_*b) for a,b in((-57.1,-14.3),(56.6,-14.3),(56.6,12.3),(-57.1,12.9))]))        # axis and edges measured on the survey (tg_puentes) and the 2022 photo
    ids=[452786705,452786706,452786707,452786709,452786710,452786728,569396684,569396685,1493719392,1493719393,1493719394,1493719397,1493719398,1493719399,1493719400,1493719401,1493719402,1493719403,1493719404,1497546137,1497546138,1497546139,1497546140,1497546146,1497546149,20422026]
    P=close(unary_union([Polygon(osm(i)).buffer(0) for i in ids]).buffer(.5),4); mf=os.path.join(os.path.dirname(os.path.abspath(__file__)),'mall_foot.json')      # frozen by mall_foot.py from mall_plan.json (traced on the 2022 photo) + own cliff ground + exit ramp
    F=unary_union([Polygon(r).buffer(0) for r in json.load(open(mf))]) if os.path.exists(mf) else P
    site('farallon_plaza',(-171.5,1166.26),-.695,max(polys_(F),key=lambda g:g.area),extra=sorted(set(overlapped(P,.5))|set(i for i in ids if i in _index())|{13546139,13546223,13546224}|{1011846593+k for k in range(8)}),interior=True)
    site('parque_marea',(-838.15,619.78),0,opoly(76738820))      # origin = centre of the round stage (2022 photo)
    P=unary_union([opoly(384435929),opoly(384435928)]); P=close(P.buffer(.4),2); site('muelle_trastienda',(-731,1022),face(-.554,.832),P,extra=[621809853+k for k in range(12)],interior=True)
    site('ovalo_miraflores',(-26.95,-237.65),0,Polygon(OVALO),extra=[129822405])          # outline = tg_area_rec 'Óvalo Central de Miraflores'
    site('parapuerto',(-925,500),face(-.79,.61),opoly(653656473).buffer(1).union(Polygon(osm(670321524)).buffer(2)).convex_hull)
    P=opoly(39555531); site('estadio_bonilla',(-2600,-1230),0,P)
    site('parque_reducto',(658,535),0,opoly(33782571))
    q=osm(406038322); site('casa_museo',(143.5,-326.6),face(1,0),opoly(406038322),interior=True)
    site('mercado_central',(361.5,-371.5),face(-.98,.2),opoly(220048425),interior=True)
    site('via_expresa_station',(546.5,520),face(-.313,-.95),LineString([(521.4,444),(563.7,569.5)]).buffer(4.6,cap_style=2))
    PB=Polygon([(-815.2,783.7),(-798.0,814.4),(-780.6,844.2),(-735.8,919.4),(-742.9,924.9),(-796.6,857.7),(-818.0,830.4),(-838.4,803.6)]); site('costa_verde_club',(-846,800),0,PB,extra=[i for i,b in _bld() if b.intersects(PB) and b.intersection(PB).area>.3*b.area])
    q=osm(636402602); site('farallon_tower',(-140,1033.2),face(.09,.996),opoly(636402602),interior=True)
    site('tunel_acantilado',(-698.6,930.7),-.927,Polygon([(-698.6+math.cos(-.927)*a+math.sin(-.927)*b,930.7-math.sin(-.927)*a+math.cos(-.927)*b) for a,b in((-9.8,10.4),(-9.8,-.6),(-3.8,-6.4),(3.8,-6.4),(9.8,-.6),(9.8,10.4))]),interior=True)        # portal only: everything else lies under the park
    return S
def l2w(s,p):
    p=np.atleast_2d(np.asarray(p,float)); c,k=math.cos(s['yaw']),math.sin(s['yaw']); o=s['origin']; r=p.copy(); r[:,0]=o[0]+c*p[:,0]+k*p[:,-1]; r[:,-1]=o[1]-k*p[:,0]+c*p[:,-1]; return r
def w2l(s,p):
    p=np.atleast_2d(np.asarray(p,float)); c,k=math.cos(s['yaw']),math.sin(s['yaw']); o=s['origin']; dx,dz=p[:,0]-o[0],p[:,-1]-o[1]; r=p.copy(); r[:,0]=c*dx-k*dz; r[:,-1]=k*dx+c*dz; return r
ORDER='huaca_pucllana iglesia_milagrosa palacio_municipal parque_kennedy_anfiteatro faro_marina puente_villena farallon_plaza parque_marea muelle_trastienda ovalo_miraflores parapuerto estadio_bonilla parque_reducto casa_museo mercado_central via_expresa_station costa_verde_club farallon_tower tunel_acantilado'.split()
build()
if __name__=='__main__':
    for i in ORDER: s=S[i]; print(i,s['origin'],'yaw',round(math.degrees(s['yaw']),1),'area',round(s['foot'].area),s['foot'].geom_type,'n',len(ring(s['foot'])),'osm',len(s['osm']))
