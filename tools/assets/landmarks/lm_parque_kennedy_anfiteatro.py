"""Parque Kennedy / 7 de Junio, everything that is built (survey frame, 2022): shallow stepped bowl, raised craft rotunda, curved pergola of the north plaza,
stool plaza, ring fountain in its hedge, salmon granite benches in the official lawn notches, painted jar (original pattern), cat shelters."""
from yard import *; from stalls import *
OX,OZ=sites.S['parque_kennedy_anfiteatro']['origin']; W=lambda *q:[(x-OX,z-OZ) for x,z in q]
CREAM,SALMON,SLATE='terrazzo~D4C2B5','terrazzo~D4B8A7','w:pavers_grey~706C67'; GR,STEP,PLATE='terrazzo~D9C7BA','w:sidewalk_slab~7E7B79','metal_plate#dgrey'       # granite of the built parts; dark steps
def pan(r,a,y=0.): return (r*math.sin(a),y,r*math.cos(a))                                      # lathe angle convention: 0 = +Z (south), towards +X (east)
def ann(r0,r1,a0=0.,a1=2*PI,n=64): t=np.linspace(a0,a1,n); return Polygon([pan(r1,a)[::2] for a in t]+[pan(r0,a)[::2] for a in t[::-1]]) if a1-a0<2*PI-1e-6 else Polygon(circle(0,0,r1,n)).difference(Polygon(circle(0,0,r0,n)))
def riser_walk(m,r,y0,y1,a0=0.,a1=2*PI,n=40,s='stone'):
    t=np.linspace(a0,a1,n+1); P=np.array([pan(r,a,y0) for a in t]+[pan(r,a,y1) for a in t]); k=np.arange(n); F=np.concatenate([np.stack([k,k+1,k+n+2],1),np.stack([k,k+n+2,k+n+1],1)]); m.wtri(P,np.concatenate([F,F[:,[0,2,1]]]),s)
def bench_mesh(L=2.2):
    """salmon granite bench: two upright end blocks, solid seat on a set-back base, two black tubes as back; front +Z"""
    s=Mesh('kbench'); s._solid='stone'
    for q in(-1,1): s.box(q*(L/2-.115)-.115,q*(L/2-.115)+.115,-.12,.74,-.36,.40,SALMON,bevel=.012)
    s.box(-L/2+.23,L/2-.23,.30,.45,-.20,.36,SALMON,bevel=.012); s.box(-L/2+.23,L/2-.23,-.12,.30,-.10,.24,SALMON,c=(.62,.60,.58))
    with s.nosolid(): [s.tube([(-L/2+.2,y,-.27),(L/2-.2,y,-.27)],.021,'iron',n=8) for y in(.58,.70)]
    s._solid=None; return s
def mast(m,x,z,y,h):
    """white stepped steel flagpole (three tubes, thickness from the 1 May 2022 photograph)"""
    with m.at(x,0,z):
        for r,a,b in((.085,-.3,2.95),(.064,2.95,6.85),(.046,6.85,h-.10)): m.cyl(0,0,r,y+a,y+b,'metal_paint~E4E6E6',n=14,solid=a<0)
        with m.nosolid(): m.lathe([(.046,y+h-.10),(.075,y+h-.08),(.06,y+h-.02),(0,y+h)],10,'metal_paint~E4E6E6')
def notches():
    """bench notches of the official lawn outlines (tg_area_rec): [(x,z,yaw to the path,length,kind)]; kind D two benches, T two benches + bin pad, S one"""
    sys.path[:0]=[sites.wf.path('tools/survey')]; import muni; Bx=sbox(-250,-215,-20,130); G,Q=[],[]
    for g,p in muni.layer('tg_area_rec'):
        if g.intersects(Bx) and ('Keneddy' in(p.get('denominacion') or '') or '7 De Junio' in(p.get('denominacion') or '')): (Q if p.get('tipo_uso')=='PISO' else G).extend(getattr(g,'geoms',[g]))
    U=unary_union(G); Ub=U.buffer(.05); N=U.buffer(1.6,join_style=2).buffer(-1.6,join_style=2).difference(U.buffer(.02)); small=[q for q in Q if q.area<9]; C=[(q,1) for q in small if 4.8<q.area<8.2]+[(q,0) for q in polys(N) if 2.40<q.area<3.4 and not any(q.intersection(z).area>.4 for z in small)]; R=[]
    for q,big in C:
        r=q.minimum_rotated_rectangle; c=np.array(r.exterior.coords); e=np.hypot(*(np.diff(c,axis=0)).T); k=int(e[1]>e[0]); L,w=e[k],e[1-k]
        if not 1.05<w<1.45 or L<2.0: continue
        u=(c[k+1]-c[k])/L; o=np.array(r.centroid.coords[0]); n=np.array([u[1],-u[0]]); s=[np.mean([Ub.contains(Point(*(o+n*g*(w/2+.35)+u*t*L))) for t in(-.35,-.15,.15,.35)]) for g in(1,-1)]; f=n if s[0]<s[1] else -n; kind='T' if L>5.5 else 'D' if big else 'S'
        if kind=='T': u=u if u[1]>0 else -u; o=o+u*.88                    # the bin pad is the northern end
        R.append((float(o[0]),float(o[1]),math.atan2(f[0],f[1]),kind))
    return R
def build():
    B=LM('parque_kennedy_anfiteatro'); m=B.m; gs=lambda x,z:float(B.gh(np.array([x]),np.array([z]))[0]); F_=[]
    # ================================================================ bowl (centre = origin): raised ring +0.36, rings at 0 / -0.36 / -0.72, floor -1.08
    a=np.linspace(0,2*PI,33)[:-1]; g0=float(np.mean(B.gh(7.45*np.sin(a),7.45*np.cos(a)))); R=[7.43,6.52,5.70,4.91,4.12]; Y=[g0+.36,g0,g0-.36,g0-.72,g0-1.08]; EN=[math.atan2(6.48,-2.66),math.atan2(-6.22,3.44)+2*PI]; hw=1.15/6.95
    A=[(EN[0]+hw,EN[1]-hw),(EN[1]+hw,EN[0]-hw+2*PI)]; B.cut(Polygon(circle(0,0,7.43,64)).buffer(-.04))
    with m.nosolid():
        for a0,a1 in A:                                                     # raised outer ring in two arcs, open ends closed
            k=max(8,int((a1-a0)*11)); m.lathe([(R[0],g0-.55),(R[0],Y[0]-.02),(R[0]-.02,Y[0]),(R[1]+.02,Y[0]),(R[1],Y[0]-.02),(R[1],Y[1])],k,CREAM,a0,a1,smooth=50)
            for t,s in((a0,-1),(a1,1)): p,q=pan(R[1],t),pan(R[0],t); (m.quad((p[0],g0-.3,p[2]),(q[0],g0-.3,q[2]),(q[0],Y[0],q[2]),(p[0],Y[0],p[2]),CREAM) if s>0 else m.quad((q[0],g0-.3,q[2]),(p[0],g0-.3,p[2]),(p[0],Y[0],p[2]),(q[0],Y[0],q[2]),CREAM))
        m.lathe([(R[1],Y[1]),(R[2]+.02,Y[1]),(R[2],Y[1]-.02),(R[2],Y[2]),(R[3]+.02,Y[2]),(R[3],Y[2]-.02),(R[3],Y[3]),(R[4]+.02,Y[3]),(R[4],Y[3]-.02),(R[4],Y[4])],72,CREAM,smooth=50)
        for r,y in((R[1],Y[1]),(R[2],Y[2]),(R[3],Y[3]),(R[4],Y[4])): m.lathe([(r-.004,y+.002),(r-.030,y+.002)],72,'plaster_hole')           # dirt line in the inner corner
        for t in np.arange(36)*PI/18+.04:                                   # joints of the slabs
            for r0,r1,y in((R[1],R[2]+.02,Y[1]),(R[2],R[3]+.02,Y[2]),(R[3],R[4]+.02,Y[3])): m.floor(Polygon([pan(r0,t-.004/r0)[::2],pan(r0,t+.004/r0)[::2],pan(r1,t+.004/r1)[::2],pan(r1,t-.004/r1)[::2]]),y+.0025,'plaster_hole',c=(9,8,7))
            if any(a0+.02<t+o<a1-.02 for a0,a1 in A for o in(0,2*PI)): m.floor(Polygon([pan(R[1],t-.004/6.5)[::2],pan(R[1],t+.004/6.5)[::2],pan(R[0],t+.004/7.4)[::2],pan(R[0],t-.004/7.4)[::2]]),Y[0]+.0025,'plaster_hole',c=(9,8,7))
    with m.solid('stone'): m.floor(Polygon(circle(0,0,R[4],64)),Y[4],SLATE,grid=1.1)
    for r0,r1,y in((R[2],R[1],Y[1]),(R[3],R[2],Y[2]),(R[4],R[3],Y[3])):     # walk mesh: rings and risers, the pit stays open
        for q in polys(ann(r0,r1,n=40)): p,i=tess(q); m.wtri([(x,y,z) for x,z in p],np.concatenate([i,i[:,[0,2,1]]]) if False else i[:,[0,2,1]] if np.cross(np.append(p[i[0][1]]-p[i[0][0]],0),np.append(p[i[0][2]]-p[i[0][0]],0))[2]>0 else i,'stone')
    for r,k in((R[2],1),(R[3],2),(R[4],3)): riser_walk(m,r,Y[k+1],Y[k])
    for a0,a1 in A: 
        k=20; t=np.linspace(a0,a1,k+1); P=np.array([pan(R[1],x,Y[0]) for x in t]+[pan(R[0],x,Y[0]) for x in t]); j=np.arange(k); m.wtri(P,np.concatenate([np.stack([j,j+k+1,j+k+2],1),np.stack([j,j+k+2,j+1],1)]),'stone'); riser_walk(m,R[1],Y[1],Y[0],a0,a1,20); riser_walk(m,R[0],g0-.5,Y[0],a0,a1,20)
        for t in(a0,a1): p,q=pan(R[1],t),pan(R[0],t); m.wtri([(p[0],g0-.3,p[2]),(q[0],g0-.3,q[2]),(q[0],Y[0],q[2]),(p[0],Y[0],p[2])],[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'stone')
    for q,t in enumerate(EN):                                               # two entries: threshold follows the paving, half steps, one handrail in the middle
        with m.at(yaw=t):                                                   # local +Z = outward
            o=gs(*pan(R[0]+.05,t)[::2]); s=1.02
            with m.solid('stone'): m.floor((-1.24,R[1]-.12,1.24,R[0]+.02),lambda x,z:np.where(z>R[0]-.4,o,g0+(o-g0)*np.clip((z-R[1])/(R[0]-R[1]-.4),0,1)),CREAM,grid=.4)
            with m.nosolid():
                for k in(1,2,3): r=R[k+1]; m.box(-s,s,Y[k+1],Y[k+1]+.18,math.sqrt(r*r-s*s)-.40,r+.01,CREAM,bevel=.012)
            m.wtri([(-s,g0,R[2]+.05),(s,g0,R[2]+.05),(s,Y[4],R[4]-.75),(-s,Y[4],R[4]-.75)],[(0,1,2),(0,2,3)],'stone')
            with m.nosolid():
                h=.92; za,zb=R[1]-.30,R[4]-.50; ya,yb=g0+h,Y[4]+h; cu=lambda z,y,s:[(0,y-.11+.11*math.cos(t),z+s*.11*math.sin(t)) for t in np.linspace(0,PI*1.15,9)]
                m.tube(cu(za,ya,1)[::-1]+[(0,ya,za-.05),(0,yb,zb+.05)]+cu(zb,yb,-1),.026,'iron',n=9); f=lambda z:yb+(ya-yb)*(z-zb)/(za-zb)
                for z,y in((za-.12,g0),((za+zb)/2,Y[2] if (za+zb)/2>R[3] else Y[3]),(zb+.10,Y[4])): m.tube([(0,y,z),(0,f(z),z)],.022,'iron',n=8)
        B.np(f'in{q}',*(lambda p:(p[0],gs(*p),p[1]))(pan(8.6,t)[::2]),'entrance'); B.np(f'rim{q}',*pan(7.0,t,g0),'path',links=[f'in{q}']); B.np(f'st{q}',*pan(3.0,t,Y[4]),'path',links=[f'rim{q}'])
    B.np('stage',0,Y[4],0,'stage',links=['st0','st1'])
    for k in range(20):
        t=k*2*PI/20+.16; j=k%3
        if min(abs((t-e+PI)%(2*PI)-PI) for e in EN)<.24: continue
        B.np(f'seat{k}',*pan([6.35,5.52,4.74][j],t,Y[j+1]+.0),'sit',yaw=t+PI)
    for k in range(4): t=PI/4+k*PI/2+.35; p=pan(6.0,t); B.light(p[0],g0+4.2,p[2],2600,(1,.84,.62),14,'spot',dir=[round(-p[0]*.09,3),-.8,round(-p[2]*.09,3)],cone=95,note='from the park lamps around the bowl')
    # ================================================================ rotunda of the craft sellers
    c=W((-166.25,34.45))[0]; a=np.linspace(0,2*PI,33)[:-1]; G=B.gh(c[0]+10.1*np.sin(a),c[1]+10.1*np.cos(a)); yo=gs(c[0]+10.4*math.sin(math.radians(-26)),c[1]+10.4*math.cos(math.radians(-26))); yr=yo+.42; ys,yt=yo+.43,yo+1.27; SG='terrazzo~B59680'      # ground at the south-west steps; floor, seat, top of the wall (aerial photo 2022, photograph of 31 Mar 2012: salmon granite on the upright faces)
    WA=[(math.radians(165.9),math.radians(322.5)),(math.radians(350.2),math.radians(503.1))]; B.cut(Polygon(circle(c[0],c[1],10.14,72)))
    with m.at(c[0],0,c[1]):
        for a0,a1 in WA:
            k=int((a1-a0)*14); [m.lathe(q,k,c_,a0,a1,smooth=40,solid=False) for q,c_ in(([(10.15,yo-.6),(10.15,ys-.02)],SG),([(10.15,ys-.02),(10.13,ys),(9.40,ys),(9.38,ys+.01)],GR),([(9.38,ys+.01),(9.38,yt-.02)],SG),([(9.38,yt-.02),(9.36,yt),(8.97,yt),(8.95,yt-.02)],GR),([(8.95,yt-.02),(8.95,yr)],SG))]
            riser_walk(m,10.15,yo-.6,ys,a0,a1,24); riser_walk(m,9.38,ys,yt,a0,a1,24); riser_walk(m,8.95,yr,yt,a0,a1,24); t=np.linspace(a0,a1,25); j=np.arange(24)
            for r0,r1,y in((9.38,10.15,ys),(8.95,9.38,yt)): m.wtri(np.array([pan(r0,x,y) for x in t]+[pan(r1,x,y) for x in t]),np.concatenate([np.stack([j,j+25,j+26],1),np.stack([j,j+26,j+1],1)]),'stone')
            for t,s in((a0,-1),(a1,1)):
                with m.at(yaw=t-PI/2):                                       # end faces (local +X = outward)
                    pf=Polygon([(8.95,yr-.5),(10.15,yr-.9),(10.15,ys),(9.38,ys),(9.38,yt),(8.95,yt)]); m.panel(pf,SG,0,back=s>0,solid='stone')
            with m.nosolid():
                n=round((a1-a0)*9.38/.95)                                # slabs about 0.95 m long, one joint through seat and back
                for x in a0+(a1-a0)*np.arange(1,n)/n:
                    d=(math.cos(x)*.0025,-math.sin(x)*.0025)
                    for r,f,y0,y1 in((10.152,1,yo-.3,ys-.02),(9.382,1,ys+.01,yt-.02),(8.948,-1,yr,yt-.02)): p=pan(r,x); m.quad((p[0]-d[0]*f,y0,p[2]-d[1]*f),(p[0]+d[0]*f,y0,p[2]+d[1]*f),(p[0]+d[0]*f,y1,p[2]+d[1]*f),(p[0]-d[0]*f,y1,p[2]-d[1]*f),'plaster_hole')
                    for r0,r1,y in((9.39,10.13,ys),(8.97,9.36,yt)): m.floor(Polygon([pan(r0,x-.0025/r0)[::2],pan(r0,x+.0025/r0)[::2],pan(r1,x+.0025/r1)[::2],pan(r1,x-.0025/r1)[::2]]),y+.0025,'plaster_hole')
        with m.solid('stone'):
            m.floor(Polygon(circle(0,0,8.97,72)).difference(Polygon(circle(0,0,.45,16))),yr,'w:pavers_grey~979090',grid=1.5)
            for a0,a1 in((math.radians(143.1),math.radians(165.9)),(math.radians(322.5),math.radians(350.2))):           # steps in the two openings
                t=(a0+a1)/2; w=9.6*math.sin((a1-a0)/2); 
                with m.at(yaw=t):
                    y0=gs(c[0]+10.2*math.sin(t),c[1]+10.2*math.cos(t)); n=max(1,round((yr-y0)/.15)); m.floor((-w-.05,8.6,w+.05,9.62),yr+.001,'w:pavers_grey~979090',grid=1.3); h=(yr-y0)/n
                    for k in range(n): m.box(-w-.11,w+.11,y0-.4,yr-k*h,9.62+k*.34-(.34 if k else .01),9.62+k*.34,STEP,bevel=.01,solid=None) if k else m.box(-w-.05,w+.05,y0-.4,yr,9.50,9.62,STEP,bevel=.01)
                    if abs(math.degrees(t)-336.35)<5:                       # ramp plate over the south-west steps
                        with m.nosolid():                                 # dark plate .92 x 1.3 m lying on the steps in the middle of the opening (aerial photo 2022; 2012 photograph: same place)
                            A=[(9.42,yr+.03),(9.62,yr+.03),(10.80,y0+.03)]; x0_,x1_=-.46,.46
                            for (r0,h0),(r1,h1) in zip(A,A[1:]):
                                m.quad((x0_,h0,r0),(x0_,h1,r1),(x1_,h1,r1),(x1_,h0,r0),PLATE); m.quad((x0_,h0-.03,r0),(x1_,h0-.03,r0),(x1_,h1-.03,r1),(x0_,h1-.03,r1),PLATE)
                                m.quad((x1_,h0,r0),(x1_,h1,r1),(x1_,h1-.03,r1),(x1_,h0-.03,r0),PLATE); m.quad((x0_,h0,r0),(x0_,h0-.03,r0),(x0_,h1-.03,r1),(x0_,h1,r1),PLATE)
                            m.quad((x0_,A[0][1],A[0][0]),(x1_,A[0][1],A[0][0]),(x1_,A[0][1]-.03,A[0][0]),(x0_,A[0][1]-.03,A[0][0]),PLATE); m.quad((x0_,A[2][1],A[2][0]),(x0_,A[2][1]-.03,A[2][0]),(x1_,A[2][1]-.03,A[2][0]),(x1_,A[2][1],A[2][0]),PLATE)
                    m.wtri([(-w,yr,9.6),(w,yr,9.6),(w,y0,9.62+n*.34),(-w,y0,9.62+n*.34)],[(0,2,1),(0,3,2)],'stone')
            # mast with four projectors
            m.cyl(0,0,.45,yr-.2,yr+.12,'concrete_worn',n=16); m.cyl(0,0,.11,yr,yr+8.6,'metal_paint#dgrey',n=14,r1=.07)
        with m.nosolid(),m.at(0,yr+8.3,0):
            for k in range(4):
                with m.at(yaw=k*PI/2+PI/4): m.box(-.03,.03,-.03,.03,0,.72,'metal_paint#dgrey'); m.at(0,0,0)
                with m.at(yaw=k*PI/2+PI/4),m.at(0,.02,.78,pitch=.95): m.box(-.27,.27,-.20,.20,-.12,.10,'metal_paint#dgrey',bevel=.02); m.panel((-.23,-.16,.23,.16),'em_cool',.103)
                t=k*PI/2+PI/4; B.light(c[0]+.8*math.sin(t),yr+8.2,c[1]+.8*math.cos(t),9000,(1,.93,.82),18,'spot',dir=[round(math.sin(t)*.5,3),-.86,round(math.cos(t)*.5,3)],cone=95)
    V=[]; cs=(('E8DCC4','A8283A'),('D3C8B2','2E7D6B'),('CDBB95','C98A2C'),('D8CBB0','2F62A3')); V=[stall(k%4,k,c=cs[k%4][0],trim=cs[k%4][1]) for k in range(8)]; S_=[]; k=0
    for a0,a1 in WA:
        for t in np.linspace(a0+.16,a1-.16,6):
            p=pan(7.35,t); S_.append((k%8,T(c[0]+p[0],yr,c[1]+p[2],yaw=t+PI))); k+=1; B.light(c[0]+p[0]*.98,yr+1.9,c[1]+p[2]*.98,260,(1,.70,.36),4.5,note='stall bulbs'); q=pan(6.0,t); B.np(f'stall{k}',c[0]+q[0],yr,c[1]+q[2],'browse',yaw=t); q=pan(8.35,t+.02); B.prop('plastic_chair',c[0]+q[0],yr,c[1]+q[2],t+PI)
    for v in range(8): m.inst(V[v],[M for a_,M in S_ if a_==v])
    for k,t in enumerate((math.radians(154.5),math.radians(336.3))): p,q=pan(11.4,t),pan(8.6,t); B.np(f'rot_in{k}',c[0]+p[0],gs(c[0]+p[0],c[1]+p[2]),c[1]+p[2],'entrance'); B.np(f'rot{k}',c[0]+q[0],yr,c[1]+q[2],'path',links=[f'rot_in{k}'])
    for k in range(8): p=pan(5.2,k*PI/4); B.np(f'rr{k}',c[0]+p[0],yr,c[1]+p[2],'path',links=[f'rr{(k+1)%8}']+(['rot0'] if k==3 else [])+(['rot1'] if k==7 else []))
    # ================================================================ stool plaza
    ST=[(-59.15,-85.2),(-57.45,-85.1),(-60.65,-84.8),(-55.95,-84.4),(-62.0,-83.8),(-59.55,-83.5),(-57.9,-83.55),(-62.9,-82.4),(-60.85,-82.65),(-58.3,-81.95),(-63.35,-80.75),(-61.65,-81.2),(-59.8,-81.55),(-57.15,-80.8),(-55.65,-81.25),(-60.15,-80.0),(-58.65,-80.4),(-63.1,-79.1),(-61.65,-79.55),(-57.5,-79.25),(-55.5,-79.65),(-59.05,-78.9),(-62.35,-77.6),(-60.75,-78.15),(-56.3,-78.25),(-54.2,-78.5),(-61.15,-76.45),(-59.45,-77.4),(-57.8,-77.4),(-55.2,-77.15),(-59.8,-75.85),(-58.1,-75.7),(-56.55,-76.2)]
    s=Mesh('stool'); s.cyl(0,0,.262,-.15,.05,'granite_dark',n=22,cap=False); s.lathe([(.27,.05),(.27,.435),(.255,.45),(0,.45)],22,'granite_dark',smooth=50); m.inst(s,[T(x,gs(x,z),z,yaw=i*1.7) for i,(x,z) in enumerate(W(*ST))],solid='stone')
    for i,(x,z) in enumerate(W(*ST)):
        F_.append(dict(kind='stool',x=ST[i][0],z=ST[i][1],r=.27,h=.45))
        if i%4==0: B.np(f'stool{i//4}',x,gs(x,z)+.45,z,'sit',yaw=(i*1.7)%6.28)
    # ================================================================ ring fountain in its hedge
    x,z=W((-40.9,2.55))[0]; y=gs(x,z); B.cut(Polygon(circle(x,z,3.08,48)))
    with m.at(x,y,z):
        m.lathe([(2.12,-.4),(2.12,.40),(2.09,.43),(1.83,.43),(1.80,.40),(1.80,-.10)],56,CREAM,solid=False); riser_walk(m,2.12,-.3,.43,n=20); m.floor(Polygon(circle(0,0,1.82,40)),-.10,'w:pool_tile~7FB9C4',grid=1.)
        with m.solid('dirt'): m.floor(ann(2.10,3.0,n=48),.03,'w:soil',grid=1.)
        m.lathe([(3.10,-.3),(3.10,.10),(3.0,.10),(3.0,0)],48,CREAM,solid=False)
        with m.nosolid():
            m.floor(Polygon(circle(0,0,1.80,40)),.27,'water_clear',grid=1.); m.tube([pan(1.2,t,-.02) for t in np.linspace(0,2*PI,33)[:-1]],.022,'steel_dark',n=5,closed=True); m.box(-.14,.14,-.10,.22,-.14,.14,'granite_dark',bevel=.01)
            for k in range(8): p=pan(1.2,k*PI/4); m.cyl(p[0],p[2],.02,-.05,.30,'bronze',n=7); B.fx.append(dict(type='fountain_jet',pos=[round(x+p[0],2),round(y+.30,2),round(z+p[2],2)],height=.95,radius=.018))
            m.cyl(0,0,.035,.2,.34,'bronze',n=8)
        B.fx.append(dict(type='fountain_jet',pos=[round(x,2),round(y+.34,2),round(z,2)],height=1.9,radius=.04))
        for r,n in((2.36,15),(2.76,17)):
            for k in range(n): t=2*PI*(k+.5*(r>2.5))/n; p=pan(r,t); B.plant('hedge',x+p[0],z+p[2],y+.02,t+(PI if k%2 else 0),1.,variant=4)
    for t in(.6,2.7,4.8): p=pan(1.55,t); B.light(x+p[0],y+.15,z+p[2],900,(.66,.88,1.),4,note='underwater')
    p=pan(4.1,.9); B.np('fuente',x+p[0],gs(x+p[0],z+p[2]),z+p[2],'viewpoint',yaw=.9+PI)
    # round pots with clipped green
    pt=Mesh('pot'); pt.lathe([(.30,0),(.40,.04),(.55,.36),(.585,.50),(.60,.52),(.60,.58),(.52,.58),(.50,.50)],26,'concrete_smooth~8F948C',smooth=50); pt.floor(Polygon(circle(0,0,.52,20)),.51,'w:soil'); PP=[(-36.75,-4.9),(-33.9,-4.4),(-47.8,-1.3),(-47.9,.5),(-47.6,-175.4),(-44.9,-173.1),(-34.1,-171.75),(-32.2,-170.2)]
    m.inst(pt,[T(a_,gs(a_,b),b) for a_,b in W(*PP)],solid='stone')
    for (a_,b),(u,v) in zip(W(*PP),PP): B.plant('shrub_a',a_,b,gs(a_,b)+.46,None,.72,variant=3); F_.append(dict(kind='planter_pot',x=u,z=v,r=.6,h=.58))
    # ================================================================ pergola of the north plaza
    portal(B,m,gs,(-34.81,-187.49),17.69,(-55.9,-41.6,-27.6,-13.7,.2,14.2),(-59.3,17.5)); B.np('pergola',*(lambda p:(p[0],gs(*p),p[1]))(W((-41.0,-175.6))[0]),'viewpoint',yaw=.2)
    portal(B,m,gs,(-35.05,13.76),20.58,(-133.4,-145.15,-157.0,-168.8,-180.6),(-130.4,-183.9),text=('“2022 Miraflores rumbo al parque Bicentenario”',-133.7,-166.5))
    # ================================================================ flagpoles of the square: two photographs of 27 Jul 2022; both flags are up on the aerial photo
    x,z=W((-44.95,4.02))[0]; B.prop('flagpole',x,gs(x,z),z,-1.77,scale=1.22); x,z=W((-37.17,1.15))[0]; y=gs(x,z); mast(m,x,z,y,11.0)
    with m.nosolid(),m.at(x,0,z,yaw=.4):                                     # municipal flag hanging down, plain yellow
        t=np.linspace(0,1,15); zz=.055*np.sin(t*17)*(.4+t); w=.62
        for a,b,za,zb in zip(t,t[1:],zz,zz[1:]):
            q=[(.05+a*w,y+8.15-.25*a,za),(.05+b*w,y+8.15-.25*b,zb),(.05+b*w*.72,y+10.85-.5*b,zb*.6),(.05+a*w*.72,y+10.85-.5*a,za*.6)]; m.quad(*q,'fabric~DDB91C'); m.quad(*q[::-1],'fabric~DDB91C')
    F_+=[dict(kind='flagpole',x=-38.24,z=.67,r=.5),dict(kind='flagpole',x=-43.32,z=4.82,r=.5)]
    # ================================================================ benches in the lawn notches
    bm=bench_mesh(); Ms=[]; k=0
    for (wx,wz,ya,kind) in notches():
        q=W((wx,wz))[0]; u=np.array([math.cos(ya),-math.sin(ya)]); f=np.array([math.sin(ya),math.cos(ya)])
        for o in((-1.1,1.1) if kind!='S' else (0,)): p=np.array(q)+u*o+f*.10; Ms.append(T(p[0],gs(*p),p[1],yaw=ya)); F_.append(dict(kind='bench',x=round(p[0]+OX,2),z=round(p[1]+OZ,2),yaw=round(ya,3),l=2.2,w=.76,h=.74)); [B.np(f'banco{k}_{j}',*(lambda e:(e[0],gs(*e)+.45,e[1]))(p+u*j*.5+f*.12),'sit',yaw=ya) for j in(-1,1)]; k+=1
    m.inst(bm,Ms,solid='stone'); print('benches',k)
    # ================================================================ painted jar (original pattern) and cats
    x,z=W((-74.1,-59.2))[0]; y=gs(x,z)
    with m.at(x,y,z),m.solid('stone'):
        pr=[(.0,-.05),(.52,0),(.80,.20),(1.06,.58),(1.15,.84),(1.13,.98),(.98,1.18),(.76,1.36),(.62,1.50),(.565,1.74),(.525,2.02),(.56,2.18),(.545,2.21),(.50,2.19),(.47,2.0)]; n0=len(m.parts); m.lathe(pr,56,'vasija',smooth=70,solid=False); m.cyl(0,0,1.0,0,1.9,'plaster_hole',n=10,solid=True,cap=False,r1=.5) if False else m.wbox(-.8,.8,0,1.4,-.8,.8)
        for q in m.parts[n0:]: v=q['p']-np.array([x,y,z]); q['uv']=np.column_stack([(np.arctan2(v[:,0],v[:,2])/(2*PI)%1.)*2,1-np.clip(v[:,1]/2.21,0,1)]); 
        for q in m.parts[n0:]:                                              # keep the texture seam continuous
            t=q['uv'][q['i']][:,:,0]; s_=(t.max(1)-t.min(1))>1.; k_=q['i'][s_].ravel(); k_=np.unique(k_[q['uv'][k_,0]<1.]); q['uv']=q['uv'].copy(); q['uv'][k_,0]+=2. if len(k_) else 0.
    F_.append(dict(kind='sculpture',x=-74.1,z=-59.2,r=1.15,h=2.2))
    for (wx,wz),ya in zip(((-82.6,-73.6),(-84.4,-74.9),(-106.4,-47.4),(-108.0,-48.6),(-104.6,-75.9)),(.5,.8,3.6,3.9,-.4)): x,z=W((wx,wz))[0]; B.prop('cat_shelter',x,gs(x,z),z,ya); B.prop('cat_bowl',x+.75*math.sin(ya)+.3,gs(x,z),z+.75*math.cos(ya),ya); B.np(f'gato{len([n for n in B.nav if n["id"].startswith("gato")])}',x+.9*math.sin(ya),gs(x,z),z+.9*math.cos(ya),'cat')
    x,z=W((-81.0,-70.9))[0]
    with m.at(x,gs(x,z),z,yaw=.35): [m.box(q*.42-.025,q*.42+.025,-.2,1.35,-.025,.025,'steel_dark') for q in(-1,1)]; art(m,'info_gatos',0,1.12,.035,box_=.03)
    B.more['furniture']=F_
    B.cam('rim',(7.9,1.75+g0,-1.2),(-1.5,-.4+g0,.8),76); B.cam('stage',(1.9,Y[4]+1.6,2.2),(-4,g0+.6,-5),78); B.cam('aerial',(13,14,15),(0,-1,0),52); q=W((-52.5,-187.5),(-38.5,-171.5)); B.cam('pergola',(q[0][0],gs(*q[0])+1.7,q[0][1]),(q[1][0],gs(*q[1])+2.6,q[1][1]),66)
    B.cam('rotonda',(c[0]+6.8,yr+7.5,c[1]+19),(c[0],yr+.4,c[1]),58); B.cam('rotonda_in',(c[0]+1.6,yr+1.65,c[1]+3.4),(c[0]-5.5,yr+1.1,c[1]-3.0),76); q=W((-65.2,-88.2),(-58.5,-80.5)); B.cam('stools',(q[0][0],gs(*q[0])+1.9,q[0][1]),(q[1][0],gs(*q[1])+.2,q[1][1]),64); q=W((-36.6,7.6),(-40.9,2.5)); B.cam('fountain',(q[0][0],gs(*q[0])+1.7,q[0][1]),(q[1][0],gs(*q[1])+.4,q[1][1]),60)
    q=W((-28.6,-153.6),(-30.3,-156.6)); B.cam('bench',(q[0][0]+.9,gs(*q[0])+1.5,q[0][1]),(q[1][0],gs(*q[1])+.35,q[1][1]),58); q=W((-70.6,-55.6),(-74.1,-59.2)); B.cam('jar',(q[0][0],gs(*q[0])+1.7,q[0][1]),(q[1][0],gs(*q[1])+1.1,q[1][1]),50)
    B.sun=[52,20]; B.notes='Positions from the 2022 aerial photo (survey frame) and the official park outlines: bowl r 7.43 with its real four rings and 1.08 m deep floor, rotunda r 10.15, 6-pillar pergola, 33 granite stools, ring fountain, all granite benches in their notches. Step heights from shadow lengths (+-0.04 m). Lawns, paving, kerbs, chains, bins and lamps belong to the ground/furniture data; "furniture" lists what this model already contains. The jar stands where the real one stands but carries an original pattern.'; return B
def portal(B,m,gs,C,R,A,E,text=None):
    """curved granite beam on blade pillars. North: 2024 photograph 156162916 + aerial photo 2022; flag square: two photographs of 27 Jul 2022 (circle fitted to 0.03 m).
    pillars 1.47 x 0.45 x 3.75 m, beam 3.95 to 5.48 m above the ground (+-0.15), 0.36 thick. angles in degrees from +Z towards +X"""
    c=W(C)[0]; A=[math.radians(a) for a in A]; e0,e1=sorted(math.radians(a) for a in E); pt=lambda a,r=R:(c[0]+r*math.sin(a),c[1]+r*math.cos(a)); y=float(np.mean([gs(*pt(a)) for a in A])); bot,top=y+3.95,y+5.48
    for a in A:
        o=pt(a); g=min(gs(*pt(a,R-.7)),gs(*pt(a,R+.7)))
        with m.at(o[0],0,o[1],yaw=a):                                      # local X along the beam, Z radial
            m.box(-.225,.225,g-.3,y+3.75,-.735,.735,GR,bevel=.012,solid='stone')
            with m.nosolid():
                for q in(1.25,2.50): m.box(-.227,.227,y+q,y+q+.010,-.737,.737,'plaster_hole')
                m.box(-.10,.10,y+3.72,bot+.02,-.16,.16,'steel_dark')
        if R<18: s=-1.; B.light(o[0]+1.1*s*math.sin(a),g+.4,o[1]+1.1*s*math.cos(a),700,(1,.80,.55),6,'spot',dir=[0,1,0],cone=70,note='uplight')
    n=round((e1-e0)*R/2.1); P=lambda a0,a1,r0,r1,k:Polygon([pt(a,r0) for a in np.linspace(a0,a1,k)]+[pt(a,r1) for a in np.linspace(a1,a0,k)]); d=.004/R
    with m.nosolid():
        for k in range(n): a0,a1=e0+(e1-e0)*k/n+d,e0+(e1-e0)*(k+1)/n-d; m.extrude(P(a0,a1,R-.18,R+.18,7),bot,top,GR,bot=GR,bevel=.008)
        m.extrude(P(e0+.006,e1-.006,R-.165,R+.165,40),bot+.02,top-.02,'plaster_hole')
        for q in(.22,1.26):                                                # two grooves along both faces
            for r,f in((R-.1815,1),(R+.1815,0)):
                t=np.linspace(e0,e1,49)
                for a,b in zip(t,t[1:]): u,v=pt(a,r),pt(b,r); w=[(u[0],bot+q,u[1]),(v[0],bot+q,v[1]),(v[0],bot+q+.012,v[1]),(u[0],bot+q+.012,u[1])]; m.quad(*(w[::-1] if f else w),'plaster_hole')
    if text:
        T_,ta,tb=text; ta,tb=math.radians(ta),math.radians(tb); G=[glyph('DMSerifText',ch,3) for ch in T_]; h=.43; L=sum(a for _,a in G)*h; k=abs(tb-ta)*(R-.18)/L; s=0.
        for g,a in G:                                                      # letters on the hollow side, read from the centre of the circle
            q=ta+(tb-ta)*(s+a*h*k/2)/(abs(tb-ta)*(R-.18)); s+=a*h*k
            if g.is_empty: continue
            o=pt(q,R-.182)
            with m.at(o[0],bot+.50,o[1],yaw=q+PI),m.nosolid(),m.lod(MID):
                from shapely.affinity import affine_transform
                m.prism(affine_transform(g,[h*min(k,1.12),h*.16,0,h,-a*h*min(k,1.12)/2,0]),0,.03,'metal_paint#dgrey')
    t=np.linspace(e0,e1,25); pa=[pt(a) for a in t]
    m.wtri(np.concatenate([[(x,bot,z) for x,z in pa],[(x,top,z) for x,z in pa]]),(lambda k,n:np.concatenate([np.stack([k,k+1,k+n+1],1),np.stack([k,k+n+1,k+n],1),np.stack([k,k+n+1,k+1],1),np.stack([k,k+n,k+n+1],1)]))(np.arange(len(pa)-1),len(pa)),'stone')
if __name__=='__main__': build().finish(rays=30,dist=4.,lods=((1,None),(2,(.45,.02)),(4,(.14,.2))),maxd=(35,110,None),dirt=.15)
