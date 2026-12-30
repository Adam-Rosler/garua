"""Central oval of the roundabout as surveyed in 2022: garden with flower beds, four-armed slate plaza (official outline), sunken blue oval basin with two jet rings, stone light lines in the arms."""
from yard import *
W=lambda *q:[(x+26.95,z+237.65) for x,z in q]; P_=lambda *q:Polygon(W(*q)).buffer(0)
CROSS=W((-26.19,-227.15),(-26.33,-226.44),(-29.12,-226.71),(-29.18,-228.14),(-29.41,-229.57),(-29.82,-230.94),(-30.39,-232.26),(-31.12,-233.5),(-32.01,-234.63),(-33.02,-235.65),(-33.57,-236.11),(-34.76,-236.92),(-34.46,-239.9),(-33.14,-240.47),(-31.91,-241.2),(-30.77,-242.07),(-30.24,-242.56),(-29.29,-243.63),(-28.47,-244.81),(-27.8,-246.09),(-27.3,-247.43),(-26.97,-248.83),(-24.18,-248.56),(-24.12,-247.12),(-23.89,-245.7),(-23.71,-245.01),(-23.22,-243.66),(-22.56,-242.38),(-21.76,-241.19),(-20.8,-240.12),(-19.73,-239.16),(-18.54,-238.35),(-18.84,-235.37),(-20.16,-234.8),(-21.39,-234.07),(-22.53,-233.2),(-23.55,-232.19),(-24.45,-231.06),(-25.19,-229.83),(-25.77,-228.52))
BEDS=[('orange',P_((-30.9,-256.8),(-29.2,-257),(-28.9,-255.9),(-28.2,-254.8),(-28.3,-252.6),(-28.6,-251),(-30.2,-249.4),(-31.3,-247.8),(-32.6,-246.7),(-33.4,-245.7),(-34,-246),(-33.9,-247.6),(-32.7,-248.9),(-31.6,-250),(-31.3,-251.5),(-30.4,-252.8),(-30.8,-254.9))),('orange',P_((-33.95,-243),(-33.4,-243),(-33.05,-242.2),(-33.4,-241.6),(-33.8,-241.9))),
 ('purple',P_((-35.2,-252),(-33.2,-252.2),(-31.8,-251),(-32,-249.5),(-33,-248.6),(-34.3,-247.3),(-35.7,-247),(-36,-249))),('lilac',P_((-36.4,-243.2),(-34.4,-243.3),(-34.3,-240.6),(-35.0,-240.2),(-35.9,-241.4))),
 ('yellow',P_((-23,-255.8),(-21.5,-256),(-21.7,-254),(-22.2,-252.5),(-22.6,-250.6),(-21.5,-249.7),(-20.4,-249.8),(-19.6,-248.2),(-18.8,-246),(-19.2,-244.5),(-20.2,-245),(-21.5,-246.3),(-22.3,-248),(-23.6,-249.7),(-24.2,-251.4),(-24.2,-253.3))),('yellow',P_((-20.6,-242.5),(-19.5,-242.7),(-19.4,-241.2),(-20.2,-240.3),(-20.8,-240.7))),
 ('purple',P_((-19.7,-249.9),(-18.5,-250.4),(-17.6,-248),(-16.9,-246.5),(-17.3,-244.6),(-18.5,-244.4),(-18.4,-246.4),(-19.3,-248.3))),('lilac',P_((-19.2,-242.9),(-17.8,-243),(-17.8,-240.6),(-18.6,-239.2),(-19.4,-239.4),(-19.3,-241))),
 ('yellow',P_((-33.7,-235.1),(-32.75,-234.8),(-33.2,-233),(-34.5,-231.6),(-35.4,-230.4),(-35.8,-231.3),(-34.8,-232.5),(-34.1,-233.6))),('purple',P_((-35.5,-236.1),(-34.1,-236.2),(-34.2,-234.5),(-34.9,-232.6),(-35.9,-231.2),(-36.6,-229),(-37.7,-227.5),(-37.6,-230),(-36.7,-232.5),(-36.2,-234.6))),
 ('yellow',P_((-36.1,-228.4),(-34.6,-229.2),(-33.6,-228),(-32.3,-227.4),(-31.8,-225.8),(-33,-224.8),(-33.8,-225.4),(-34.5,-226.9),(-35.6,-227.6))),('yellow',P_((-31.9,-224.6),(-30.6,-224.8),(-30.1,-222.6),(-30.2,-220),(-31.4,-219),(-32.5,-219.1),(-32.6,-220.4),(-31.9,-222))),('purple',P_((-36.8,-226.9),(-35.7,-227.4),(-34.7,-226.6),(-34,-225.2),(-34.9,-224.4),(-36.2,-225.2))),
 ('lilac',P_((-35.7,-222.4),(-33.6,-222.3),(-33,-221.4),(-33.5,-220.7),(-34.8,-220.8))),('yellow',P_((-27.4,-223.6),(-26.2,-222.9),(-25.2,-221.5),(-24.9,-219.2),(-25.9,-218.1),(-26.8,-218.4),(-26.9,-220),(-27.7,-221.3))),('yellow',P_((-25.9,-226.0),(-24.5,-226.9),(-22.6,-227.6),(-22.5,-229.2),(-21.4,-229.2),(-21.3,-227.5),(-21.9,-226),(-23.5,-225.2),(-25,-225),(-26,-225.2))),('purple',P_((-20.8,-229.2),(-19.6,-228.3),(-20,-226),(-21.6,-223.6),(-22.5,-223.3),(-21.6,-225.5),(-20.9,-227))),('purple',P_((-20.4,-233.8),(-19.3,-234.5),(-19.1,-233),(-19.8,-232.2),(-20.6,-232.6)))]
TILT=math.radians(5.7)
def ell(a,b,n=72,dx=0,dz=0): c,s=math.cos(TILT),math.sin(TILT); return [(dx+a*math.cos(t)*c+b*math.sin(t)*-s*-1*-1,dz+a*math.cos(t)*s+b*math.sin(t)*c) for t in np.linspace(0,2*PI,n,endpoint=False)]
def mast(m,x,z,y,h):
    """white stepped steel flagpole (three tubes, thickness from the 1 May 2022 photograph)"""
    with m.at(x,0,z):
        for r,a,b in((.085,-.3,2.95),(.064,2.95,6.85),(.046,6.85,h-.10)): m.cyl(0,0,r,y+a,y+b,'metal_paint~E4E6E6',n=14,solid=a<0)
        with m.nosolid(): m.lathe([(.046,y+h-.10),(.075,y+h-.08),(.06,y+h-.02),(0,y+h)],10,'metal_paint~E4E6E6')
def build():
    B=LM('ovalo_miraflores'); m=B.m; gs=lambda x,z:float(B.gh(np.array([x]),np.array([z]))[0]); C=Polygon(CROSS).buffer(0); Y=float(np.mean(B.gh(np.array(CROSS)[:,0],np.array(CROSS)[:,1])))+.03
    O=Polygon(ell(4.07,5.6)); O1=Polygon(ell(3.98,5.51)); I=Polygon(ell(3.08,4.72)); B.cut(C.buffer(-.04))
    with m.solid('stone'):
        # slate paving; the seaward (south) part is bleached by lime as on the photo: base = light, vertex colour darkens
        m.floor(C.difference(O),Y,'stone_slab~D9D0C0',grid=.8,uvrot=TILT); f=m.parts[-1]; x,z=f['p'][:,0],f['p'][:,2]; n=noise(f['p'][:,[0,2]],2.2,5,3)-.5
        k=np.clip((z-1.6+n*2.4-np.abs(x)*.30)/3.2,0,1)[:,None]; k=np.maximum(k,np.clip((z*.45-x*.62-4.6+n*1.6)/2.2,0,.8)[:,None]); f['c'][:,:3]*=k+(1-k)*np.array([.265,.29,.345])
        q=ring_xz(C); m.sweep([(.0,-.35),(.0,.015),(-.10,.015),(-.10,-.35)],[(a,Y,b) for a,b in q],'granite_dark',closed=True,solid=False)
        # basin: thin raised lip, sloped side, floor, water
        ring=lambda P,y:[(a,y,b) for a,b in P]
        A,Bb,D=ell(4.13,5.66),ell(3.98,5.51),ell(3.08,4.72); m.loft(np.stack([np.array(r+[r[0]]) for r in(ring(A,Y-.05),ring(A,Y+.10),ring(Bb,Y+.10),ring(Bb,Y+.02))]),'w:pool_tile~9FD8E6',flip=True,solid=True); m.loft(np.stack([np.array(r+[r[0]]) for r in(ring(Bb,Y+.02),ring(D,Y-.38))]),'w:pool_tile~4FAFCF',flip=True,solid=True)
        for pr in m.parts[-2:]:
            if pr['n'][:,1].mean()<0: pr['n']*=-1; pr['i']=pr['i'][:,[0,2,1]]
        m.floor(Polygon(D),Y-.38,'w:pool_tile~8CCFE2',grid=1.2)
    with m.nosolid():
        m.floor(Polygon(ell(3.86,5.39)),Y-.07,'water_clear',grid=1.4)
        for r,h in((1.62,.02),(1.50,.02),(.90,.02)): m.tube([(r*math.cos(t)-.1,Y-.34,r*math.sin(t)+.05) for t in np.linspace(0,2*PI,40,endpoint=False)],.022,'steel_dark',n=5,closed=True)
        B.fx=[]
        for r,n_,h in((1.56,24,1.7),(.90,12,2.6)):
            for k in range(n_): t=2*PI*k/n_; p=(r*math.cos(t)-.1,r*math.sin(t)+.05); m.cyl(p[0],p[1],.018,Y-.36,Y-.04,'bronze',n=6); B.fx.append(dict(type='fountain_jet',pos=[round(p[0],2),round(Y-.03,2),round(p[1],2)],height=h,radius=.014))
        m.cyl(-.1,.05,.05,Y-.38,Y-.02,'bronze',n=10); m.tube([(-.6,Y-.33,-.1),(.45,Y-.33,.2)],.02,'steel_dark',n=5); B.fx.append(dict(type='fountain_jet',pos=[-.1,round(Y-.01,2),.05],height=4.6,radius=.05))
        # light line under the lip
        m.loft(np.stack([np.array(r+[r[0]]) for r in(ring(ell(3.975,5.505),Y+.035),ring(ell(3.975,5.505),Y+.06))]),'em_cool',flip=False)
    for t in np.arange(8)*PI/4+.3: p=(3.4*math.cos(t),4.9*math.sin(t)); B.light(p[0],Y-.2,p[1],650,(.62,.86,1.),4.5,note='underwater')
    # stone markers with a light line in the four arms
    with m.solid('stone'):
        for a,b in((W((-26.1,-245.3),(-25.93,-248.65))),(W((-27.8,-230.0),(-28.03,-226.5))),(W((-33.55,-238.3),(-34.95,-238.42))),(W((-20.35,-236.95),(-18.8,-236.85)))):
            L=math.dist(a,b); yaw=math.atan2(b[0]-a[0],b[1]-a[1])
            with m.at(a[0],Y,a[1],yaw=yaw):
                m.box(-.21,.21,-.1,.40,-.20,.20,'stone_white~D8CFB6',bevel=.03); m.box(-.09,.09,-.1,.07,.2,L-.06,'stone_white~D8CFB6',bevel=.02)
                with m.nosolid(): m.panel((-.13,.12,.13,.28),'em_soft',-.202,back=True); m.floor((-.025,.24,.025,L-.1),.0725,'em_soft')
            B.light(a[0]-.5*math.sin(yaw),Y+.3,a[1]-.5*math.cos(yaw),260,(1,.80,.55),4)
        # floodlight boxes around the basin
        for (x,z) in W((-28.75,-243.1),(-24.15,-242.65),(-31.2,-240.75),(-22.1,-239.85),(-31.7,-235.5),(-29.7,-232.7),(-25.5,-232.05),(-29.55,-243.85)):
            yaw=math.atan2(-x,-z)
            with m.at(x,Y,z,yaw=yaw): m.box(-.19,.19,-.02,.05,-.13,.13,'metal_paint#dgrey'); m.at(0,0,0)
            with m.at(x,Y+.15,z,yaw=yaw),m.at(pitch=-.6):
                m.box(-.18,.18,-.10,.10,-.09,.07,'metal_paint~8D8C8A',bevel=.015); 
                with m.nosolid(): m.panel((-.15,-.075,.15,.075),'em_cool',.072)
            l=math.hypot(x,z); B.light(x,Y+.24,z,1500,(.80,.90,1.),11,'spot',dir=[round(-x/l*.75,3),.66,round(-z/l*.75,3)],cone=62)
        # access cover in the lawn
        x,z=W((-33.85,-230.7))[0]; y=gs(x,z); B.cut(sbox(x-.45,z-.45,x+.45,z+.45)); m.box(x-.48,x+.48,y-.3,y+.05,z-.48,z+.48,'concrete_worn'); m.floor((x-.36,z-.36,x+.36,z+.36),y+.054,'metal_grille' if False else 'mesh_grille',solid=False); m.floor((x-.36,z-.36,x+.36,z+.36),y+.052,'plaster_hole',solid=False)
    for k,(c,P) in enumerate(BEDS): bed(B,P,c,seed=k)
    # flagpoles: four measured on photograph 118463265 (1 May 2022, no flags up), the two at the ends of the island from the survey of the aerial photo
    MA=[(-36.81,-238.76,11.4),(-37.01,-235.90,11.4),(-16.82,-237.64,11.9),(-16.99,-234.49,10.8),(-28.4,-221.55,11.4),(-26.3,-255.5,11.4)]
    for a,b,h in MA: x,z=W((a,b))[0]; mast(m,x,z,gs(x,z),h)
    # street furniture this model already contains or that the photographs do not show (tall mosaic fountain, lamp posts in place of the flagpoles, second set of floodlights)
    B.more['furniture']=[dict(kind='fountain_small',x=-26.95,z=-237.55,r=.5)]+[dict(kind='street_lamp_double',x=a,z=b,r=.5) for a,b,_ in MA]+[dict(kind='floodlight',x=a,z=b,r=.6) for a,b in((-28.75,-243.1),(-24.15,-242.65),(-31.2,-240.75),(-22.1,-239.85),(-31.7,-235.5),(-29.7,-232.7),(-25.5,-232.05),(-29.55,-243.85),(-26.1,-245.3),(-27.8,-230.0),(-33.55,-238.3),(-20.35,-236.95),(-21.0,-235.0),(-21.89,-241.12),(-22.85,-242.65))]
    B.more['beds']=[{'kind':c,'poly':[[round(a-26.95,2),round(b-237.65,2)] for a,b in ring_xz(P)]} for c,P in BEDS]
    # way points: round the basin and out through the arms (the oval has no pedestrian crossing; people reach it along the cycle crossing)
    R=[(5.3*math.cos(t),6.9*math.sin(t)) for t in np.arange(8)*PI/4+PI/8]; R=[(a,b) if C.buffer(-.3).contains(Point(a,b)) else tuple(np.array(LineString([(a,b),(0,0)]).intersection(C.buffer(-.35)).coords[0])) for a,b in R]
    for k,(a,b) in enumerate(R): B.np(f'r{k}',a,Y,b,'path',links=[f'r{(k+1)%8}'])
    for id,p,l in(('arm_n',(-25.6,-248.3),'r5'),('arm_s',(-27.8,-227.0),'r1'),('arm_w',(-34.3,-237.8),'r3'),('arm_e',(-19.0,-237.4),'r7')): p=W(p)[0]; B.np(id,p[0],Y,p[1],'entrance',links=[l])
    for k,(a,b) in enumerate(W((-26.9,-244.4),(-28.6,-231.0),(-32.5,-237.2),(-21.4,-238.1))): B.np(f'look{k}',a,Y,b,'viewpoint',yaw=math.atan2(-a,-b))
    B.cam('south',(-1.0,1.75+Y,13.5),(-.1,1.0+Y,0),66); B.cam('aerial',(17,24,27),(0,-1,1),52); B.cam('north',(2.2,1.7+Y,-9.6),(-1.5,.9+Y,2),70); B.cam('west',(-9.5,1.7+Y,-1.5),(1,.6+Y,1),66); B.cam('beds',(-9.0,1.7+Y,-15.5),(-3,.2+Y,-8),66); B.cam('basin',(-3.9,1.5+Y,4.6),(.8,.0+Y,-1.4),66)
    B.sun=[56,95]; B.notes='Plaza and lawn outline are the official polygons (tg_area_rec); basin, jet rings, markers, floodlights and flower beds measured on the 2022 photo (3 cm crop, moved into the survey frame). Lawn, kerbs, cycle track, pavement strip and palms belong to the ground/vegetation data. Marker height and jet heights are estimates.'
    return B
if __name__=='__main__': build().finish(rays=30,dist=4.,lods=((1,None),(2,(.42,.02)),(4,(.2,.2))),maxd=(35,110,None),dirt=.4)
