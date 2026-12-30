"""vk.parts - reusable vehicle components.  Every function returns [(mesh, material), ...] unless noted.  L = +X."""
import numpy as np, math
from .mesh import *
from .skin import *
from .vehicle import ROOT
PM=lambda *a: list(a)
def pieces(v,ps,node='body',lod=3,M=None,mirror=False,**k):
    for m,mat in ps:
        if m is None or not len(m.F): continue
        q=m if M is None else m.xf(M); v.add(q.mirror() if mirror else q,mat,node,lod=lod,**k)
def both(v,ps,nl,nr=None,lod=3,**k):
    pieces(v,ps,nl,lod,**k); pieces(v,ps,nr or nl,lod,mirror=True,**k)
def xfp(ps,M): return [(m.xf(M),mat) for m,mat in ps]

# ---------------------------------------------------------------- wheels (axis X, outboard = +X, centre at origin)
def tyre(R,w,Rr,n=34,kind='van',grooves=(-.27,-.09,.09,.27),gd=.007,gw=.008,crown=.010,bulge=.03,sq=.86):
    """v 0..1 across profile (0-.25 outer sidewall, .25-.75 tread, .75-1 inner), u 4 repeats round"""
    h=R-Rr; hw=w/2; tw=hw*sq; side_=[(hw*.80,Rr-.004),(hw*.90,Rr+.006),(hw*.965,Rr+h*.13),(hw*(1+bulge),Rr+h*.45),(hw*(1+bulge*.7),Rr+h*.62),(hw*.985,Rr+h*.80),(tw+.010,R-crown-.012)]
    sp=spline_path(side_,7); L=[(x,r) for x,r in sp]; tv=[]; xs=[tw]
    for g in sorted(grooves,reverse=True): xs+= [g*w+gw/2+.0006,g*w+gw/2-.0012,g*w-gw/2+.0012,g*w-gw/2-.0006]
    xs.append(-tw); cr=lambda x: R-crown*(abs(x)/tw)**2.2
    for i,x in enumerate(xs): d=gd if (i>0 and i<len(xs)-1 and (i-1)%4 in(1,2)) else 0; tv.append((x,cr(x)-d))
    L2=[(x,r) for x,r in spline_path(side_,4)]; prof=L+tv+[(-x,r) for x,r in L2[::-1]]; prof=np.array(prof); nl=len(L); nt=len(tv); ds=lambda Q:(lambda d:.25*d/d[-1])(np.r_[0,np.cumsum(np.linalg.norm(np.diff(np.array(Q),axis=0),axis=1))]); vt=.25+.5*(tw-prof[nl:nl+nt,0])/(2*tw); vv=np.r_[ds(L),vt,1-ds(L2)[::-1]]
    a=np.arange(n+1)/n*2*np.pi; G=np.stack([np.repeat(prof[:,0][:,None],n+1,1),prof[:,1][:,None]*np.cos(a),prof[:,1][:,None]*np.sin(a)],-1); uv=np.stack(np.meshgrid(a/(2*np.pi)*4,vv,indexing='xy'),-1)
    m=grid(G,smooth=42,uv=uv); s=np.sign((m.N*(m.V*np.array([0,1,1])))[np.abs(m.V[:,0])<tw*.5].sum()); return m if s>0 else grid(G,smooth=42,uv=uv,flip=True)
def _facefn(pts): return pchip([p[0] for p in pts],[p[1] for p in pts])
def rim_disc(face,holes=(),n=48,nr=None,hr=.003,hd=.010,tol=.0009):
    """disc face from radial profile [(r,x)...] with cut holes (Shape in (z,y))"""
    r0,r1=face[0][0],face[-1][0]; f=_facefn(face); rs=np.linspace(r0,r1,nr or max(8,int((r1-r0)/.009))); a=np.arange(n)/n*2*np.pi
    G=np.stack([np.repeat(f(rs)[:,None],n,1),rs[:,None]*np.cos(a),rs[:,None]*np.sin(a)],-1); m=grid(G,False,True); 
    if m.N[:,0].mean()<0: m=m.flip()
    if not len(holes): return m
    S=Skin.from_mesh(m); names=[]
    for i,h in enumerate(holes): S.cut(f'h{i}',h,both_sides(-1e9),kind='edge',r_in=0,r_out=hr,tol=2.5e-4); names.append(f'h{i}')
    return S.take([],names,depth=hd,pos=tol*1.3,ang=8.0,maxang=14,seg=1)
def barrel(Rr,w,xface,rf,lip=.012,n=48,deep=.018):
    """rim barrel: outer lip -> drop centre -> inner lip; plus outer visible ring from lip to disc radius rf at x=xface"""
    hw=w/2; o=[(rf,xface),(rf+.004,xface+(hw-xface)*.35),(Rr-.020,hw*.62),(Rr-.012,hw-.010),(Rr+.002,hw-.004),(Rr+lip,hw-.001),(Rr+lip+.002,hw+.004),(Rr+lip-.001,hw+.008),(Rr+lip-.006,hw+.008)]
    a=lathe([(r,x) for r,x in o],n,'x',smooth=50); inn=[(Rr+lip-.006,-hw-.008),(Rr+lip+.002,-hw-.004),(Rr+.002,-hw+.004),(Rr-.014,-hw+.014),(Rr-.022,-hw*.5),(rf+.006,xface-.02),(rf-.01,xface-.012)]
    b=lathe([(r,x) for r,x in inn],n,'x',smooth=50); 
    # orient: a faces axis/outboard, b faces axis/inboard
    def orient(m): s=(m.N*np.concatenate([np.zeros((len(m.V),1)),m.V[:,1:]],1)).sum(); return m.flip() if s>0 else m
    return merge([orient(a),orient(b)])
def nut(r=.0105,h=.016,x=0.0,cap=True):
    a=np.arange(6)/6*2*np.pi; hexp=np.stack([np.cos(a)*r*1.12,np.sin(a)*r*1.12],1); m=extrude(hexp,h*.7,0,1,back=False); w=lathe([(r*1.45,0),(r*1.1,.0030)],8); out=[m,w]
    if cap: out.append(lathe([(r*.62,h*.7),(r*.55,h),(0,h*1.05)],6))
    return merge(out).xf(np.array([[0,0,1,x],[1,0,0,0],[0,1,0,0],[0,0,0,1.]]))
def nuts(n,pcd,x,r=.0105,h=.016,ph=0): m=nut(r,h); return merge([m.tr(x,pcd*math.cos(a),pcd*math.sin(a)) for a in ph+np.arange(n)/n*2*np.pi])
def slot(rc,ang,L,W,k=4):
    """rounded slot hole tangent at radius rc, angle ang (0=+Y towards +Z); returned in (z,y)"""
    c,s=math.cos(ang),math.sin(ang); u=np.array([-s,c]); p=np.array([c,s])*rc; q=sg.LineString([p-u*(L-W)/2,p+u*(L-W)/2]).buffer(W/2,quad_segs=k); return Shape(np.asarray(q.exterior.coords)[:-1][:,[1,0]])
def disc_brake(r,x=-.05,hat=.075,t=.022,n=28): 
    m=lathe([(hat,x+t/2+.03),(hat+.002,x+t/2+.03),(hat+.004,x+t/2),(r-.001,x+t/2),(r,x+t/2-.001),(r,x+t*.12),(r-.012,x+t*.1),(r-.012,x-t*.1),(r,x-t*.12),(r,x-t/2+.001),(r-.001,x-t/2),(hat,x-t/2)],n,'x'); s=(m.N[:,1:]*m.V[:,1:]).sum(); return [(m if s>0 else m.flip(),'disc'),(lathe([(0,x+t/2+.03),(hat,x+t/2+.03)],n,'x'),'steel')]
def caliper(r,x=-.05,ang=200,w=.07): 
    a=np.radians(np.linspace(ang-26,ang+26,9)); G=[]
    prof=rect(-w/2,-.034,w/2,.030,.010,3); p=np.stack([np.full(9,x),np.cos(a)*(r-.018),np.sin(a)*(r-.018)],1); return [(sweep(p,prof,up=(1,0,0),smooth=35),'steel')]
def drum(r,x=-.05,w=.10,n=28): m=lathe([(0,x+w/2),(r-.02,x+w/2),(r-.004,x+w/2-.006),(r,x+w/2-.02),(r,x-w/2+.03),(r+.008,x-w/2+.025),(r+.008,x-w/2),(0,x-w/2)],n,'x'); s=(m.N[:,1:]*m.V[:,1:]).sum(); return [(m if s>0 else m.flip(),'under')]
def orient_x(m,sgn=1): return m if (m.N[:,0]*np.ones(len(m.V))).sum()*sgn>=0 else m.flip()

def wheel_steel(R=.327,w=.195,Rr=.1905,mat='rim_silver',nv=10,nn=6,cap=True,tread='tyre',n=34,x0=.022,brake='disc',rw=None):
    """van steel wheel"""
    rw=rw or w*.82; k=Rr/.1905; face=[(.030*k,x0+.004),(.052*k,x0+.004),(.060*k,x0-.004),(.092*k,x0-.004),(.104*k,x0+.010),(.118*k,x0+.016),(.134*k,x0+.013),(.152*k,x0+.003),(.166*k,x0-.012),(.172*k,x0-.016)]
    hs=[slot(.137*k,a,.036*k*(10/nv)**.5,.021*k) for a in np.arange(nv)/nv*2*np.pi]; out=[(tyre(R,w,Rr,n),tread),(rim_disc(face,hs),mat),(barrel(Rr,rw,x0-.016,.172*k,n=n),mat),(nuts(nn,.0695*k,x0-.004,.0100,.017),'chrome')]
    if cap: c=lathe([(0,x0+.030),(.012,x0+.0295),(.022*k,x0+.026),(.029*k,x0+.018),(.031*k,x0+.004)],24,'x'); out.append((orient_x(c),'plastic_grey'))
    out.append((orient_x(lathe([(0,x0-.03),(.17*k,x0-.03)],n//2,'x'),-1),'under')); out+=disc_brake(.135*k,-.045) if brake=='disc' else drum(.13*k,-.05,.09); return out
def wheel_truck(R=.385,w=.225,Rr=.2225,mat='rim_white',nn=6,front=True,nv=6,tread='tyre',n=34,inner=False,pcd=None,hub=True):
    """commercial wheel: front = convex disc with visible hub, rear = deep dish; inner = simplified inner twin"""
    k=Rr/.2857; rw=w*.80; pcd=pcd or .1675*k; out=[(tyre(R,w,Rr,n,grooves=(-.25,0,.25) if w<.26 else (-.28,-.10,.10,.28),gd=.012,gw=.010,crown=.008,sq=.88),tread)]
    if inner: out+= [(barrel(Rr,rw,-rw*.1,.80*Rr,n=n//2),mat),(orient_x(lathe([(.35*Rr,-.02),(.80*Rr,-.02)],n//2,'x')),mat)]; return out
    s=1 if front else -1; x0=rw*.5-.012 if front else -rw*.10
    face=[(.105*k,x0),(.205*k,x0),(.218*k,x0-.004*k),(.236*k,x0-s*.018*k),(.254*k,x0-s*.040*k)] if front else [(.105*k,x0),(.205*k,x0),(.216*k,x0+.004*k),(.236*k,x0+.026*k),(.254*k,x0+.045*k)]
    hs=[scirc(math.sin(a)*.228*k,math.cos(a)*.228*k,.0235*k,16) for a in np.arange(nv)/nv*2*np.pi]; out+= [(rim_disc(face,hs),mat),(barrel(Rr,rw,face[-1][1],.254*k,n=n),mat),(nuts(nn,pcd,x0,.0150*k**.5,.030),'steel')]
    if front: h=[(0,x0+.075*k),(.045*k,x0+.075*k),(.060*k,x0+.068*k),(.066*k,x0+.055*k),(.070*k,x0+.016*k),(.100*k,x0+.012*k),(.106*k,x0+.002)]
    else: h=[(0,x0+.150*k),(.050*k,x0+.150*k),(.082*k,x0+.140*k),(.088*k,x0+.125*k),(.090*k,x0+.02),(.104*k,x0+.014),(.106*k,x0)]
    out.append((orient_x(lathe(h,28,'x')),'under' if not front else 'steel')); 
    if not front: out.append((merge([nut(.007,.010).tr(x0+.140*k,.070*k*math.cos(a),.070*k*math.sin(a)) for a in np.arange(8)/8*2*np.pi]),'steel'))
    out+=drum(.200*k,x0-.10,.14,32); return out

# ---------------------------------------------------------------- text / badges
_fonts={}
def text_poly(s,font,h,track=0.0):
    """shapely multipolygon of a string; h = cap height (m); origin left baseline"""
    from fontTools.ttLib import TTFont; from fontTools.pens.recordingPen import DecomposingRecordingPen; import os
    p=os.path.join(ROOT,'assets_src/vehicles/heavy/fonts',font+'.ttf'); f=_fonts.setdefault(font,TTFont(p)); gs=f.getGlyphSet(); cm=f.getBestCmap(); cap=getattr(f['OS/2'],'sCapHeight',0) or 700; k=h/cap; x=0; geo=[]
    for ch in s:
        g=cm.get(ord(ch)); 
        if g is None: x+=300*k; continue
        pen=DecomposingRecordingPen(gs); gs[g].draw(pen); cur=[];rings=[];last=None
        for op,a in pen.value:
            if op=='moveTo': cur=[a[0]]; last=a[0]
            elif op=='lineTo': cur.append(a[0]); last=a[0]
            elif op=='qCurveTo':
                pts=list(a); 
                if pts[-1] is None: pts[-1]=pts[0]
                on=[last]
                for i in range(len(pts)-1):
                    c=pts[i]; e=pts[i+1] if i==len(pts)-2 else ((pts[i][0]+pts[i+1][0])/2,(pts[i][1]+pts[i+1][1])/2); p0=on[-1]
                    for t in (.25,.5,.75,1): on.append(((1-t)**2*p0[0]+2*t*(1-t)*c[0]+t*t*e[0],(1-t)**2*p0[1]+2*t*(1-t)*c[1]+t*t*e[1]))
                cur+=on[1:]; last=pts[-1]
            elif op=='curveTo':
                p0,p1,p2,p3=last,*a
                for t in (.2,.4,.6,.8,1): cur.append(tuple((1-t)**3*p0[i]+3*t*(1-t)**2*p1[i]+3*t*t*(1-t)*p2[i]+t**3*p3[i] for i in(0,1)))
                last=p3
            elif op in('closePath','endPath'):
                if len(cur)>2: rings.append(cur)
                cur=[]
        poly=sg.Polygon()
        for r in rings: q=sg.Polygon(r).buffer(0); poly=poly.symmetric_difference(q)
        from shapely import affinity; geo.append(affinity.translate(affinity.scale(poly,k,k,origin=(0,0)),x,0)); x+=gs[g].width*k+track
    return shapely.union_all(geo),x-track
def letters(s,font,h,t=.0025,bevel=0,center=True,track=0.0):
    p,w=text_poly(s,font,h,track); m=extrude(p.simplify(h*.018),t,bevel,1,smooth=40,back=False); return m.tr(-w/2 if center else 0,0,0)
def andamio_badge(s=.09,t=.006):
    """original maker mark: scaffold 'A' in a rounded hexagon ring"""
    a=np.arange(6)/6*2*np.pi+np.pi/6; hx=sg.Polygon(np.stack([np.cos(a),np.sin(a)],1)*s/2*1.05).buffer(-s*.08).buffer(s*.08); ring=hx.difference(hx.buffer(-s*.075)); bars=[sg.LineString([(-.24*s,-.30*s),(-.02*s,.30*s)]).buffer(s*.045),sg.LineString([(.24*s,-.30*s),(.02*s,.30*s)]).buffer(s*.045),sg.LineString([(-.30*s,-.10*s),(.30*s,-.10*s)]).buffer(s*.036),sg.LineString([(-.10*s,.12*s),(.10*s,.12*s)]).buffer(s*.03)]
    g=shapely.union_all([ring]+bars).intersection(hx); return [(extrude(g.simplify(s*.004),t,.0010,1,back=False),'chrome'),(extrude(hx.simplify(s*.004),t*.45,0,1,back=False),'plastic_gloss')]

# ---------------------------------------------------------------- seats
def seat_bucket(w=.50,style='van',mat='fabric',tilt=14,headrest=True,h=.62,base=.30):
    """front seat; origin on the floor below the H-point, facing +Z; cushion top ~ base+.14"""
    out=[]; ucm=.32
    cu=pad(w,.50,.13,.045,3,10,10,.012,.022,.085,ch=(-.10,.02),chd=.006).rot('x',-90).rot('x',-7); cu=cu.tr(0,base+.01,.02); 
    bk=pad(w*.96,h,.11,.045,3,10,14,.010,.026,.085,ch=(-.12,.02,.16),chd=.006,taper=.10).tr(0,h/2,0).rot('x',-tilt).tr(0,base+.10,-.24)
    out+= [(cu.box_uv(.35),mat),(bk.box_uv(.35),mat)]
    if headrest:
        M=rotm('x',-tilt); hr=pad(.27,.17,.085,.035,3,6,5,.012).tr(0,h+.125,.01).xf(M).tr(0,base+.10,-.24); out.append((hr.box_uv(.35),mat))
        for x in(-.055,.055): out.append((cyl((x,h-.04,.05),(x,h+.09,.05),.006,8).xf(M).tr(0,base+.10,-.24),'chrome'))
    M=rotm('x',-tilt); out.append((rbox(w*.86,h*.95,.012,.005,1,(0,h/2,-.003)).xf(M).tr(0,base+.10,-.24),'plastic_black'))   # back shell
    if headrest: out.append((rbox(.235,.14,.006,.002,1,(0,h+.125,.009)).xf(M).tr(0,base+.10,-.24),'plastic_black'))
    out+= [(rbox(w*.84,.05,.44,.012,2,(0,base-.02,.02)),'plastic_black'),(rbox(w*.60,max(base-.06,.04),.36,.02,1,(0,(base-.05)/2,.0)),'plastic_black')]
    for s in(1,-1): out.append((extrude(rpoly([(-.27,base-.03,.02),(.20,base-.03,.03),(.20,base+.045,.03),(-.12,base+.06,.03),(-.24,base+.20,.03),(-.30,base+.18,.03)]),.022,.006,2).xf(np.array([[0,0,s,s*(w/2-.012)],[0,1,0,0],[1,0,0,0],[0,0,0,1.]])),'plastic_black'))
    return out
def seat_bench(w=1.25,n=3,mat='fabric',h=.60,base=.34,headrest=True,legs=True,handle=True):
    """passenger bench facing +Z, origin floor centre under cushion"""
    out=[]; pw=w/n
    for i in range(n):
        x=-w/2+pw*(i+.5); cu=pad(pw-.004,.42,.10,.035,2,4,5,.012,ch=(.04,),chd=.005,q=.0026).rot('x',-90).rot('x',-5).tr(x,base,.0); bk=pad(pw-.004,h,.085,.035,2,4,7,.012,ch=(-.10,.10),chd=.005,taper=.04,q=.0026).tr(0,h/2,0).rot('x',-13).tr(x,base+.07,-.215); out+= [(cu.box_uv(.35),mat),(bk.box_uv(.35),mat)]
        if headrest: out+= [(pad(pw*.62,.15,.07,.03,2,2,2,.008,q=.0026).tr(0,h+.085,.008).rot('x',-13).tr(x,base+.07,-.215).box_uv(.35),mat),(rbox(pw*.52,.12,.005,.002,0,(0,h+.085,.0075)).rot('x',-13).tr(x,base+.07,-.215),'plastic_grey')]
    out.append((rbox(w*.96,.03,.40,.008,1,(0,base-.005,0)),'plastic_black')); M=rotm('x',-13); out.append((rbox(w*.97,h*.9,.012,.005,1,(0,h/2,-.004)).xf(M).tr(0,base+.07,-.215),'plastic_grey'))
    if legs:
        for x in(-w*.36,w*.36): out+= [(tube(fillet_path([(x,0,.17),(x,base-.03,.13),(x,base-.03,-.15),(x,0,-.19)],.04,3),.0125,6),'steel'),(rbox(.05,.008,.42,.002,1,(x,.004,0)),'steel')]
    if handle: out.append((tube(fillet_path([(-w*.40,h*.86,-.02),(-w*.40,h+.035,-.045),(w*.40,h+.035,-.045),(w*.40,h*.86,-.02)],.03,4),.011,8).xf(M).tr(0,base+.07,-.215),'chrome'))
    return out
def seat_bus(mat='fabric',shell='plastic_grey',w=.44,base=.40,rail=True,leg=True):
    """city bus shell seat, origin floor centre (about 450 triangles, there are 33 of them in a bus)"""
    out=[]; h=.56
    # moulded shell: side profile swept in x with curled edges
    prof=fillet_path([(.215,base+.005),(-.10,base-.012),(-.185,base+.02),(-.30,base+h)],[.0,.12,.07,0],4); us=np.array([-1,-.86,-.45,0,.45,.86,1]); G=[]; n=9
    P=resample(prof,n); T=unit(np.gradient(P,axis=0)); Nn=np.stack([-T[:,1],T[:,0]],1)   # points up/forward
    wid=w/2*(1-.10*np.clip((np.arange(n)/(n-1)-.64)/.36,0,1)**2)
    for i in range(n): G.append([[u*wid[i],P[i,1]+Nn[i,1]*(.028*abs(u)**4),P[i,0]+Nn[i,0]*(.028*abs(u)**4)] for u in us])
    g=grid(np.array(G),smooth=60); g=g if g.N[len(g.N)//4,1]>0 else g.flip(); up=(g.N[:,1].mean()+g.N[:,2].mean())>0; g=g if up else g.flip(); out.append((thicken(g,.012),shell))
    cu=pad(w*.86,.36,.030,.014,1,2,2,.006).rot('x',-90).rot('x',-3).tr(0,base+.002,.02); bk=pad(w*.82,h*.80,.030,.014,1,2,3,.006).tr(0,h*.47,.004).rot('x',-12.5).tr(0,base+.035,-.190); out+= [(cu.box_uv(.30),mat),(bk.box_uv(.30),mat)]
    if rail: out.append((tube(fillet_path([(-w*.44,h*.62,-.02),(-w*.44,h+.03,-.035),(w*.44,h+.03,-.035),(w*.44,h*.62,-.02)],.04,3),.013,6,caps=False).rot('x',-12.5).tr(0,base+.035,-.190),'plastic_yellow'))
    if leg: out+= [(tube(fillet_path([(x,base-.02,.13),(x,.012,.13),(x,.012,-.16)],.03,2),.014,6,caps=False),'steel') for x in(-w*.30,w*.30)]
    return out
# ---------------------------------------------------------------- controls
def steering_wheel(R=.195,r=.0145,spokes=4,tilt=0,mat='leather',hubw=.12):
    """in local frame: rim in XY plane, axis +Z towards the driver, centre origin"""
    out=[(tube(np.stack([np.cos(a)*R for a in [np.arange(40)/40*2*np.pi]]+[np.sin(np.arange(40)/40*2*np.pi)*R,np.zeros(40)],1),r,9,closed=True,up=(0,0,1)),mat)]
    hub=sg.Point(0,-.005).buffer(hubw/2,quad_segs=8).union(sg.box(-hubw*.62,-hubw*.42,hubw*.62,hubw*.18)).buffer(.02).buffer(-.02); out.append((extrude(hub,.035,.012,3).tr(0,0,-.030),'plastic_black'))
    an={2:(0,180),3:(0,180,270),4:(12,168,235,305)}[spokes]
    for a in an: c,s=math.cos(math.radians(a)),math.sin(math.radians(a)); out.append((sweep([(c*hubw*.42,s*hubw*.42,-.018),(c*R*.72,s*R*.72,-.010),(c*(R-.004),s*(R-.004),0)],rect(-.018,-.005,.018,.005,.004,2),up=(0,0,1),scale=[1.25,1,.8]),'plastic_black'))
    out.append((extrude(sg.Point(0,0).buffer(.017,quad_segs=6),.003,.001,1).tr(0,.0,.005),'chrome')); out.append((lathe([(.050,-.16),(.055,-.05),(.045,-.03)],16),'plastic_black')); return out
def stalks(l=.13): return [(tube([(.03,0,-.05),(.09,.005,-.045),(l+.03,.02,-.035)],[.007,.006,.0085],8,round_caps=True),'plastic_black'),(tube([(-.03,0,-.05),(-.09,.005,-.045),(-l-.03,.02,-.035)],[.007,.006,.0085],8,round_caps=True),'plastic_black')]
def pedal(w=.05,h=.07,L=.18): return [(rbox(w,h,.012,.004,1).rot('x',-35).tr(0,.09,0),'rubber'),(tube([(0,.09,.005),(0,.14,.05),(0,.14+L,.09)],.007,6),'steel')]
def gear_lever(h=.30): return [(tube([(0,0,0),(0,h*.5,-.01),(0,h,-.05)],[.008,.007,.006],8),'chrome'),(ellipsoid(.024,.032,.024,12,8,(0,h+.02,-.056)),'plastic_black'),(lathe([(.055,0),(.045,.03),(.030,.055),(.036,.07),(.018,.10),(.010,.12)],14,'y'),'rubber')]
def belt(p0,p1,w=.047,n=10,sag=.0,normal=(0,0,1)):
    p=np.linspace(np.asarray(p0,float),np.asarray(p1,float),n); p[:,1]-=sag*np.sin(np.linspace(0,np.pi,n)); return [(sweep(p,rect(-w/2,-.0008,w/2,.0008,0,1),up=normal,smooth=30),'webbing')]
def harness(seat,base,h,tilt=14,w=.46):
    """four-point harness lying on a seat_bucket(w,base,h): straps come over the shoulder of the backrest, rotary buckle in the lap"""
    from .moto import hit
    M=rotm('x',-tilt); M=M.copy(); M[:3,3]=(0,base+.10,-.24); S=merge([m for m,_ in seat[:2]]); d=-M[:3,2]; out=[]
    def on(xy): O=[(M@np.array([x,y,.6,1.]))[:3] for x,y in xy]; P,N,ok=hit(S,O,d); return P-d*.0035
    L=lambda q: (M@np.array([*q,1.]))[:3]
    for q in(1,-1):
        a=[L((q*.100,h-.17,-.006)),L((q*.100,h-.03,-.007)),L((q*.100,h+.006,.018)),L((q*.099,h+.004,.055))]; b=on([(q*(.030+.066*t),.105+(h-.165)*t) for t in np.linspace(1,0,8)]); p=spline_path(np.concatenate([a,b]),26); out.append((sweep(p,rect(-.022,-.0008,.022,.0008,0,1),up=tuple(d),smooth=30),'webbing'))
        b=on([(q*x,y) for x,y in((w*.40,.050),(w*.26,.075),(.030,.088))]); p=spline_path(np.concatenate([[L((q*w*.50,.0,.03))],b]),10); out.append((sweep(p,rect(-.022,-.0008,.022,.0008,0,1),up=tuple(-d),smooth=30),'webbing'))
    c=on([(0,.092)])[0]; out+= [(cyl(c,c-d*.020,.030,18,.004,2),'plastic_grey'),(cyl(c-d*.019,c-d*.025,.018,14,.002,1),'chrome')]; return out
def handle_pull(L=.17,h=.030,d=.040,mat='plastic_black'):
    """exterior pull handle: outward +Z, along X"""
    p=fillet_path([(-L/2,0,.004),(-L/2+.012,0,d*.82),(L/2-.030,0,d),(L/2,0,.004)],[0,.016,.022,0],5); bar=sweep(p,rect(-h/2,-.006,h/2,.006,.005,3),up=(0,1,0) if False else (0,0,1),smooth=50); cup=ellipsoid(L*.36,h*.95,.018,20,10); cup=Mesh(cup.V,cup.F,cup.N).flip().select(cup.V[cup.F].mean(1)[:,2]<0); esc=extrude(sg.box(-L/2-.014,-h*.75,L/2+.014,h*.75).buffer(-.010).buffer(.010).difference(sg.Point(0,0).buffer(1).intersection(sg.Polygon(np.stack([np.cos(np.linspace(0,2*np.pi,40))*L*.36,np.sin(np.linspace(0,2*np.pi,40))*h*.95],1)))),.004,.0015,1); return [(bar,mat),(esc,mat),(cup.tr(0,0,.003),mat)]
def wiper(root,tip,blade_c,blade_dir,blade_L,n,w=.014):
    """arm root->tip, blade centred at blade_c along blade_dir, n = glass normal"""
    root,tip,blade_c,n=map(lambda q:np.asarray(q,float),(root,tip,blade_c,n)); n=unit(n); d=unit(np.asarray(blade_dir,float)-np.dot(blade_dir,n)*n); out=[(cyl(root-n*.012,root+n*.022,.014,14,.004,2),'plastic_black')]
    out.append((sweep([root+n*.018,root*.72+tip*.28+n*.022,root*.3+tip*.7+n*.020,tip+n*.022],rect(-w/2,-.004,w/2,.004,.003,2),up=n,scale=[1.25,1.1,.75,.6],smooth=40),'plastic_black')); s=np.linspace(-.5,.5,9)[:,None]; base=blade_c+d*s*blade_L
    out.append((sweep(base+n*(.011+.004*np.cos(s*np.pi)),rect(-.006,-.003,.006,.0045,.0025,2),up=n,scale=np.r_[.5,.9,1,1.05,1.15,1.05,1,.9,.5]),'plastic_black')); out.append((sweep(base+n*.0055,rect(-.002,-.0045,.002,.0045,0,1),up=n),'rubber')); out.append((rbox(.03,.016,.05,.004,1).xf(frame(blade_c+n*.018,d,n)),'plastic_black')); return out
def plate(w=.30,h=.15,holder=True):
    """facing +Z centred at origin"""
    q=extrude(rect(-w/2,-h/2,w/2,h/2,.012,3),.0022,.0006,1,back=False).tr(0,0,.004); m=q.copy(); m.UV=np.stack([m.V[:,0]/w+.5,.5-m.V[:,1]/h],1); out=[(m,'plate')]
    if holder: out.append((extrude(rect(-w/2-.008,-h/2-.008,w/2+.008,h/2+.008,.014,3),.004,.0015,1,back=False),'plastic_black'))
    for x in(-w*.36,w*.36): out.append((cyl((x,h*.36,.006),(x,h*.36,.0085),.005,8,.001),'steel'))
    return out
def antenna(p,L=.45,rake=-30): return [(lathe([(.018,0),(.016,.012),(.008,.03),(.004,.05)],12,'y').tr(*p),'rubber'),(tube([p,(p[0],p[1]+L*math.cos(math.radians(rake)),p[2]+L*math.sin(math.radians(rake)))],[.0032,.0014],6),'plastic_black')]
# ---------------------------------------------------------------- lamps
def bowl(lens,depth=.07,inset=.003,taper=.90,dirn=(0,0,-1),mat='plastic_gloss',back=True,steps=1,center=None):
    """lamp housing behind an (open) lens piece: walls from its border along dirn + back plate. faces look at the viewer"""
    L=loops(lens)[0]; P=lens.V[L]; d=unit(np.asarray(dirn,float)); c=P.mean(0) if center is None else np.asarray(center,float); e=P-c; e=e-np.outer(e@d,d); ln=np.linalg.norm(e,axis=1); P0=P-e/np.maximum(ln,1e-6)[:,None]*inset; base=c+d*depth; 
    def flat(P,k): q=c+e*k; return q-np.outer((q-base)@d,d)
    rings=[P0,P0+d*.006]; P1=flat(P,taper)
    if steps>1: rings+= [P0*.45+flat(P,(1+taper)/2)*.55,flat(P,(1+taper)/2-.05)*.6+P0*.4-0*d,P1]
    else: rings.append(P1)
    m=grid(np.array(rings),False,True,smooth=35); ce=(m.N*(c-m.V)).sum(); m=m if ce>0 else m.flip(); out=[(m,mat)]
    if back: 
        x=unit(np.cross((0,1,0),-d)); y=np.cross(-d,x); q=np.stack([(P1-base)@x,(P1-base)@y],1); pm=poly_mesh(sg.Polygon(q).buffer(0)); M=np.eye(4); M[:3,0]=x; M[:3,1]=y; M[:3,2]=-d; M[:3,3]=base; out.append((pm.xf(M),mat))
    return out
def reflector(c,r,depth,dirn=(0,0,1),mat='chrome',n=28,bulb='em_head',rb=.010):
    """parabolic reflector opening towards dirn at c (rim plane)"""
    q=np.linspace(0,1,8); m=lathe([(r*t+1e-4,-depth*(1-t*t)) for t in q]+[(r+.004,.002),(r+.004,-.01)],n,smooth=50); m=m if m.N[:n,2].sum()>0 else m.flip(); M=frame(c,dirn); return [(m.xf(M),mat),(cyl((0,0,-depth),(0,0,-depth*.35),rb,12,rb*.6,2).xf(M),bulb)]
def projector(c,r,dirn=(0,0,1),n=24,em='em_head'):
    M=frame(c,dirn); ring=lathe([(r*.98,-.035),(r*1.0,-.004),(r*1.06,.004),(r*1.16,.004),(r*1.22,-.004),(r*1.22,-.05)],n,smooth=40); ring=ring if (ring.N[:,2]).sum()>0 else ring.flip(); dome=lathe([(0,.013),(r*.35,.0118),(r*.65,.008),(r*.86,.0025),(r*.98,-.006)],n); dome=dome if dome.N[:,2].sum()>0 else dome.flip(); return [(ring.xf(M),'chrome'),(dome.xf(M),'lens_clear'),(lathe([(0,-.012),(r*.97,-.012)],n).xf(M),em)]
def led_strip(path,w=.012,t=.006,mat='em_head',up=(0,0,1)): return [(sweep(path,rect(-w/2,-t/2,w/2,t/2,min(w,t)*.3,2),up=up,smooth=50),mat)]
def slats(shape,ys,zf,depth=.03,h=.014,recess=.02,step=.10,mat='plastic_black',shape_pad=.004,tilt=-18,n=2):
    """horizontal grille bars following the front surface z=zf(x,y), clipped to a (x,y) polygon"""
    out=[]; poly=shape.poly.buffer(shape_pad)
    for y in ys:
        g=poly.intersection(sg.LineString([(-3,y),(3,y)])); 
        for s in ([g] if g.geom_type=='LineString' else getattr(g,'geoms',[])):
            if s.is_empty or s.length<.02: continue
            x0,x1=s.bounds[0],s.bounds[2]; k=max(2,int(abs(x1-x0)/step)+1); x=np.linspace(x0,x1,k); z=zf(x,np.full(k,y))-recess-depth/2; pr=rect(-depth/2,-h/2,depth/2,h/2,h*.32,n); a=math.radians(tilt); pr=np.stack([pr[:,0]*math.cos(a)-pr[:,1]*math.sin(a),pr[:,0]*math.sin(a)+pr[:,1]*math.cos(a)],1)
            path=np.stack([x,np.full(k,y),z],1); X=np.array([0,0,1.]); 
            G=path[:,None]+pr[None,:,0,None]*X+pr[None,:,1,None]*np.array([0,1.,0]); m=grid(G,False,True,smooth=40); c=path.mean(0); m=m if ((m.V-np.stack([m.V[:,0],np.full(len(m.V),y),np.interp(m.V[:,0],x,z)],1))*m.N).sum()>0 else m.flip(); out.append(m)
    return [(merge(out),mat)]
def lightbar(L=1.25,w=.30,h=.095,feet=True,colors=('em_blue','em_red'),center=True):
    """low-profile beacon bar, origin bottom centre, long axis X"""
    from shapely import affinity
    oc=sg.box(-L/2,-w/2,L/2,w/2).buffer(-.10).buffer(.10,quad_segs=8); base=extrude(oc,.030,.008,2).xf(np.array([[1,0,0,0],[0,0,1,.012],[0,-1,0,0],[0,0,0,1.]])); out=[(base,'plastic_black')]; lid=lambda poly,mat: out.append((extrude(poly,h-.044,.020,4,back=False).xf(np.array([[1,0,0,0],[0,0,1,.043],[0,-1,0,0],[0,0,0,1.]])),mat))
    in_=oc.buffer(-.004); c=.16 if center else .003; LC={'em_red':'lens_red','em_blue':'lens_blue','em_ind':'lens_amber'}; lid(in_.intersection(sg.box(c,-1,2,1)),LC[colors[0]]); lid(in_.intersection(sg.box(-2,-1,-c,1)),LC[colors[1]])
    if center: lid(in_.intersection(sg.box(-c+.003,-1,c-.003,1)),'plastic_black')
    for s,cm in((1,colors[0]),(-1,colors[1])):
        n=max(2,int((L/2-c-.09)/.085))
        for i in range(n):
            x=s*(c+.055+i*(L/2-c-.12)/max(n-1,1))
            for z,f in((w/2-.035,1),(-w/2+.035,-1)): out+= [(rbox(.066,.030,.010,0,0,(x,.066,z)),cm),(rbox(.074,.040,.006,0,0,(x,.066,z-f*.008)),'chrome')]
        out.append((rbox(.010,.030,w-.10,.003,1,(s*(L/2-.035),.066,0)),cm))
    if feet:
        for x in(-L*.36,L*.36): out.append((rbox(.06,.02,w*.8,.004,1,(x,.006,0)),'plastic_black'))
    return out
