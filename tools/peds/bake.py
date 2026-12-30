"""Bake the compact city table of the life model: public/data/peds/city.gbin (docs/formats/peds.md).
  tools/.venv/bin/python tools/peds/bake.py            from public/data/bldg, public/data/net, public/data/props, geo/build/network/osm.pkl
Run it again whenever building, network or prop data changes (≈25 s). Falls back to the buildings pipeline cache when no tiles have been written yet."""
import os, sys, math, json, glob, pickle, re, collections, hashlib, time, numpy as np, shapely
sys.dont_write_bytecode=True
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..')); sys.path[:0]=[HERE,os.path.join(ROOT,'tools/common')]
from shapely.geometry import Polygon, Point, LineString
from shapely.strtree import STRtree
from scipy.spatial import cKDTree
from gbin import write_gbin, read_gbin
from worldframe import PLAY
import venues as VN
import post_space
from venues import h01, rng, yaw
R=lambda *a: os.path.join(ROOT,*a); T0=time.time()
def log(*a): print(f'[{time.time()-T0:5.1f}s]',*a,flush=True)
def enum(name):
    """the enumerations live in src/ai/peds/city.ts; read them from there so both sides can never disagree"""
    s=open(R('src/ai/peds/city.ts')).read(); m=re.search(r'export const '+name+r' = \[(.*?)\] as const',s,re.S); return re.findall(r"'([a-z_]+)'",m.group(1))
USES,SHOPS,VENUES,SPOTS=map(enum,('USES','SHOPS','VENUES','SPOTS')); U,C,V,S=[{k:i for i,k in enumerate(l)} for l in (USES,SHOPS,VENUES,SPOTS)]
MAP={}
for k,v in dict(restaurant='ceviche chifa pollo criollo grill italian burger nikkei sandwich mexican veggie world regional breakfast restaurant',cafe='cafe juice',icecream='icecream',bar='bar club',bakery='bakery',bank='bank',shop='exchange shoes jewelry optician gifts florist sports telecom post shop',supermarket='supermarket',bodega='convenience liquor greengrocer butcher bodega',
 pharmacy='pharmacy',clothes='clothes',books='books stationery copyshop',electronics='electronics',beauty='salon spa',gym='gym',health='clinic dentist hospital',pet='vet pets',laundry='laundry tailor',hardware='hardware furniture homeware autoparts',office='office notary realestate gov',hotel='hotel hostel guesthouse',school='school kindergarten university language',cinema='cinema',casino='casino bookmaker',church='church',market='market mall',
 garage='garage tyres moto carwash cardealer carrental',fuel='fuel',travel='travel',culture='gallery museum theatre community').items():
    for a in v.split(): MAP[a]=C[k]
# ---------------------------------------------------------------- inputs
def load_buildings():
    f=sorted(glob.glob(R('public/data/bldg/*_*.json')))
    if f:
        o=[]
        for p in f:
            j=json.load(open(p)); o+=j if isinstance(j,list) else j.get('b',j.get('buildings',[]))
        log('buildings from',len(f),'tiles:',len(o)); return o,'tiles'
    p=R('geo/build/buildings/cache/s6.pkl'); sys.path.insert(0,R('tools/geo/buildings')); O=pickle.load(open(p,'rb')); o=[]
    for b in O:
        l=b.get('lotrec'); o.append(dict(id=b['id'],poly=[[float(x),float(z)] for x,z in b['ring']],h=b['h'],fl=b['fl'],use=b['use'],style=b['style'],seed=int.from_bytes(hashlib.blake2b(b['id'].encode(),digest_size=4).digest(),'little'),front=b['front'],door=b['door'],garage=b['garage'],street=b['street'],num=b['num'],name=b.get('name'),lm=b.get('lm'),shops=b['shops'],
            lot=dict(poly=[list(c) for c in np.asarray(l['poly'].exterior.coords)[:-1]],front=l['front'],gates=l['gates']) if l else None))
    log('DRAFT buildings from the pipeline cache:',len(o)); return o,'draft'
def load_props():
    P=[]; idx=json.load(open(R('public/data/props/index.json'))); size=idx['size']
    for k in idx['tiles']:
        j=json.load(open(R('public/data/props',k+'.json')))
        for q in j['p']: t=j['types'][q[0]]; s=size.get(t,[1,1,1]); P.append((t,q[1],q[2],q[3],max(.15,min(1.4,max(s[0],s[1])/2)) if t not in idx['trees'] else .35,s))
    return P
class Roads:
    def __init__(s):
        m,A=read_gbin(R('public/data/net/roads.gbin')); s.m=m; s.A=A; pt=A['pt'].reshape(-1,3); off=A['l_off']; n=len(off)-1; s.names=m['names']; ln=np.repeat(np.arange(n),np.diff(off)); keep=(A['l_kind'][ln]==0)
        s.p=pt[keep][:,[0,2]]; s.l=ln[keep]; s.t=cKDTree(s.p); s.cls=m['classes']; k0=A['r_lane0']; s.rcls=A['l_cls'][k0]; s.lname=A['l_name']; s.lroad=A['l_road']
        d=[s.p]; 
    def at(s,x,z,r=60): d,i=s.t.query([x,z],distance_upper_bound=r); return (None,99) if not np.isfinite(d) else (int(s.l[i]),float(d))
    def name(s,x,z,r=70):
        d,i=s.t.query([x,z],k=12,distance_upper_bound=r)
        for a,b in zip(d,i):
            if np.isfinite(a) and s.names[s.lname[s.l[b]]]: return s.names[s.lname[s.l[b]]]
        return ''
def hilbert(p,n=1024):
    """neighbouring buildings get neighbouring numbers: people with close numbers live close to each other"""
    x=int(min(n-1,max(0,(p[0]-PLAY['minX'])/8))); y=int(min(n-1,max(0,(p[1]-PLAY['minZ'])/8))); d=0; s=n//2
    while s>0:
        rx=1 if x&s else 0; ry=1 if y&s else 0; d+=s*s*((3*rx)^ry)
        if ry==0:
            if rx==1: x,y=n-1-x,n-1-y
            x,y=y,x
        s//=2
    return d
def area2(p): x,z=p[:,0],p[:,1]; return float((x*np.roll(z,-1)-np.roll(x,-1)*z).sum())
def onedge(p,j,t,sg,off):
    a,b=p[j],p[(j+1)%len(p)]; d=b-a; L=np.hypot(*d) or 1; d=d/L; n=np.array([d[1],-d[0]])*sg; q=a+d*L*t+n*off; return float(q[0]),float(q[1]),yaw(n[0],n[1])
# ---------------------------------------------------------------- main
def main():
    B,src=load_buildings(); PR=load_props(); ped=read_gbin(R('public/data/net/ped.gbin')); RD=Roads(); log('props',len(PR)); hm=None
    m,A=ped; npos=A['n_pos'].reshape(-1,3); ht=cKDTree(npos[:,[0,2]]); height=lambda x,z: float(npos[ht.query([x,z])[1],1]); SA=lambda x,z: RD.name(x,z,90)
    VS=VN.build(ped,PR,SA,height); log('venues')
    osm=pickle.load(open(R('geo/build/network/osm.pkl'),'rb')); dist=osm['district']; coast=shapely.unary_union([LineString(g) for i,t,g,p in osm['land'] if t.get('natural')=='coastline' and g is not None and len(g)>1]); shapely.prepare(dist)
    # ------------------------------------------------ transit
    rt=json.load(open(R('public/data/net/routes.json'))); st=rt['stops']; tx=np.array([s['pos'][0] for s in st],np.float32); tz=np.array([s['pos'][2] for s in st],np.float32); served=np.array([bool(s['lines']) or s.get('kind')=='station' for s in st]); ttree=cKDTree(np.stack([tx,tz],1)[served]); tid=np.nonzero(served)[0]
    stop=lambda P: tid[ttree.query(np.asarray(P))[1]].astype(np.uint16)
    # ------------------------------------------------ buildings
    B=[b for b in B if len(b['poly'])>=3]; B.sort(key=lambda b:(hilbert(np.mean(np.asarray(b['poly'],float),0)),b['id'])); n=len(B); o={k:np.zeros(n,np.float32) for k in('bx','bz','dx','dz','da','ex','ez','ar')}; use=np.zeros(n,np.uint8); fl=np.zeros(n,np.uint8); sd=np.zeros(n,np.uint32); un=np.zeros(n,np.uint16); we=np.zeros(n,np.uint8); sti=np.zeros(n,np.uint16); no=np.zeros(n,np.uint16); streets=['']; six={'':0}; bname={}
    sh=dict(sb=[],sc=[],sx=[],sz=[],sa=[],s0=[],s1=[],sq=[],sf=[],sl=[],sname=[]); so=np.zeros(n+1,np.uint32)
    def shop(b,c,x,z,a,h0,h1,q,name,off=0,lvl=0):
        for k,v in zip(('sb','sc','sx','sz','sa','s0','s1','sq','sf','sl','sname'),(b,c,x,z,a,int(round(h0*2)),int(round(h1*2)),int(max(1,min(255,q))),off,lvl,name)): sh[k].append(v)
    P=[np.asarray(b['poly'],float) for b in B]; cen=np.array([p.mean(0) for p in P]); inside=shapely.contains_xy(dist,cen[:,0],cen[:,1]); dc=shapely.distance(shapely.points(cen),coast)
    for i,b in enumerate(B):
        p=P[i]; a2=area2(p); sg=1 if a2>0 else -1; ar=abs(a2)/2; u=b['use']; j,t=(b.get('door') or [b.get('front',0),.5])[:2]; x,z,a=onedge(p,int(j),float(t),sg,.75); o['ex'][i],o['ez'][i]=x,z; gx,gz,ga=x,z,a
        lot=b.get('lot')
        if lot and lot.get('front') not in(None,'none') and lot.get('gates'):
            q=np.asarray(lot['poly'],float); s2=1 if area2(q)>0 else -1; g=next((g for g in lot['gates'] if (g[2] if len(g)>2 else 'ped')=='ped'),lot['gates'][0]); gx,gz,ga=onedge(q,int(g[0]),float(g[1]),s2,.75)
        o['bx'][i],o['bz'][i]=cen[i]; o['dx'][i],o['dz'][i],o['da'][i]=gx,gz,ga; o['ar'][i]=ar; use[i]=U.get(u,U['shed']); fl[i]=max(1,min(255,int(b['fl']))); sd[i]=int(b.get('seed',0))&0xffffffff; no[i]=min(65535,int(b.get('num') or 0)); s=b.get('street') or ''
        if s not in six: six[s]=len(streets); streets.append(s)
        sti[i]=six[s]
        if b.get('name'): bname[i]=b['name']
        # wealth by district and distance to the cliff
        X,Z=cen[i]; w=.62+.28*math.exp(-dc[i]/420) if inside[i] else (.86 if Z<-1450 and X<-300 else .34 if X>250 and Z<250 else .5 if Z>1500 else .66)
        if inside[i] and -2150<X<-1050 and -980<Z<-260: w-=.16
        if u in('house',) and ar>220: w+=.1
        if b.get('style') in('modern_balcony','modern_glass','modern_house','colonial_revival','tudor_house'): w+=.05
        if b.get('style')=='simple_house': w-=.08
        w=min(1,max(.05,w)); we[i]=int(w*255)
        L=max(1,int(b['fl'])); lm=b.get('lm')
        if u in('house','townhouse') and not lm: un[i]=1 if ar>26 else 0
        elif u in('apartments','mixed') and not lm: per=max(1,round(ar*.70/(84+44*w))) if ar>150 else 1; un[i]=min(1200,per*max(1,L-(1 if u=='mixed' or L>=7 else 0)))
        elif u=='hotel' and not lm: un[i]=min(420,max(3,round(ar*L*.60/40)))
        so[i]=len(sh['sb'])
        for s in b.get('shops') or []:
            cat=s.get('cat') or s.get('c'); k=MAP.get(cat)
            if k is None or cat in('vacant','atm','parking'): continue
            f=int(s.get('floor',s.get('f',0))); e=int(s.get('edge',s.get('e',b.get('front',0)))); t=s.get('t',[.4,.6]); x,z,a=onedge(p,e,(t[0]+t[1])/2,sg,.8); h=s.get('open') or s.get('h') or [9,19]; off=sum(1<<int(d) for d in str(s.get('closed',s.get('off',''))) if d.isdigit())
            if f>0: x,z,a=float(o['ex'][i]),float(o['ez'][i]),float(o['da'][i])
            shop(i,k,x,z,a,h[0],h[1],s.get('cap',12),s.get('name') or s.get('n') or '',off,max(-3,min(120,f)))
    so[n]=len(sh['sb'])
    # institutions of several buildings (schools, hospitals, parishes …) are one workplace: the biggest building carries the floor area of all
    wa=o['ar']*fl; G=collections.defaultdict(list)
    for i,b in enumerate(B):
        if b.get('name') and b['use'] in('school','kindergarten','university','hospital','clinic','church','police','gov','mall','gym','museum','embassy','fire','industrial','office','hotel') and b.get('name'): G[(b['name'],b['use'])].append(i)
    for (nm,u),l in G.items():
        left=sorted(l,key=lambda i:-wa[i])
        while left:
            a=left.pop(0); near=[i for i in left if np.hypot(*(cen[i]-cen[a]))<260]
            if u in('office','hotel'): near=[]
            for i in near: wa[a]+=wa[i]; wa[i]=0; left.remove(i)
    log('buildings',n,'units',int(un.sum()),'shops',len(sh['sb']),dict(collections.Counter(USES[k] for k in use)))
    # ------------------------------------------------ street posts
    T=m['types']; pt=A['pt'].reshape(-1,3)[:,[0,2]]; off=A['e_off']; ety=np.array(T)[A['e_type']]; rank={c:i for i,c in enumerate(RD.cls)}; imp={'primary':3,'secondary':3,'tertiary':2,'residential':1,'living':1,'unclassified':1,'service':0,'trunk':2}
    er=np.array([0 if r<0 else imp.get(RD.cls[RD.rcls[r]],0) for r in A['e_road']]); ew=A['e_w']; el=A['e_len']; walk=[i for i in range(len(ety)) if ety[i]=='sidewalk']
    def at(e,s):
        g=pt[off[e]:off[e+1]]; d=np.r_[0,np.cumsum(np.hypot(*np.diff(g,axis=0).T))]; s=min(max(s,0),d[-1]); k=min(int(np.searchsorted(d,s,side='right')-1),len(g)-2); f=(s-d[k])/max(d[k+1]-d[k],1e-6); q=g[k]+(g[k+1]-g[k])*f; t=(g[k+1]-g[k])/max(d[k+1]-d[k],1e-6); return q,t
    def kerb(e,s,inset=0.):
        """a place at the kerb side of the pavement, looking at the people who walk by"""
        q,t=at(e,s); _,i=RD.t.query(q); r=np.array([t[1],-t[0]]); sg=1 if (RD.p[i]-q)@r>0 else -1; n=r*sg; h=q+n*max(.55,ew[e]/2+.12-inset); return float(h[0]),float(h[1]),yaw(-n[0],-n[1])
    et=STRtree([LineString(pt[off[i]:off[i+1]]) for i in walk])
    def nearest(x,z,r=40):
        q=et.query_nearest(Point(x,z),max_distance=r,all_matches=False)
        if len(q)==0: return None
        k=int(q[0]); return walk[k],float(et.geometries[k].project(Point(x,z)))
    taken=[]
    def spaced(c,x,z,d):
        """far enough from the next one of the same trade and not on top of anybody else"""
        return not any((x-a)**2+(z-b)**2<(d*d if k==c else 4.8) for a,b,k in taken)
    cnt=collections.Counter()
    def post(c,x,z,a,h0,h1,name,q=6,days=0): shop(0xffffffff,C[c],x,z,a,h0,h1,q,name,days); taken.append((x,z,c)); cnt[c]+=1
    anchors={}
    for prop in PR:
        t,x,z,y,r,s=prop; index=len(sh['sb'])
        k=h01('post',round(x*4),round(z*4)); d=s[1]/2+.35; bx,bz=x-math.sin(y)*d,z-math.cos(y)*d
        if t=='cart_emoliente': post(t,bx,bz,y,*((5.5,11) if k<.6 else (17,23)),'Emoliente')
        elif t=='cart_churros': post(t,bx,bz,y,15 if k<.8 else 11,23.5,'Churros')
        elif t=='cart_fruit': post(t,bx,bz,y,8,18.5,'Fruta y jugos')
        elif t=='cart_anticucho': post(t,bx,bz,y,17.5,24,'Anticuchos')
        elif t=='kiosk_newspaper': post('kiosk_news',bx,bz,y,5.5,21,'Quiosco de diarios')
        elif t=='kiosk_snack': post(t,bx,bz,y,8,21,'Quiosco')
        elif t=='guard_booth': post('booth',x+math.sin(y)*(s[1]/2+.5),z+math.cos(y)*(s[1]/2+.5),y,0,24,'Caseta de vigilancia')
        elif t=='lifeguard_tower': post('lifeguard',x+math.sin(y)*1.6,z+math.cos(y)*1.6,y,9,18,'Salvavidas')
        if len(sh['sb'])>index: anchors[index]=prop
    # municipal watch and traffic police at the junctions
    sig=json.load(open(R('public/data/net/signals.json')))['junctions']; js=sorted(sig,key=lambda j:-sum(len(g['lanes']) for g in j['groups'])-h01('js',j['id'])); cop=0; ser=0
    for j in js:
        x,_,z=j['pos']; in_=dist.contains(Point(x,z)); e=nearest(x+(h01('sx',j['id'])-.5)*18,z+(h01('sz',j['id'])-.5)*18,40)
        if e is None: continue
        q=kerb(e[0],e[1])
        if cop<16 and sum(len(g['lanes']) for g in j['groups'])>=5 and spaced('trafficcop',q[0],q[1],160): post('trafficcop',*q,6.5,21,'Policía de tránsito'); cop+=1
        elif in_ and ser<90 and spaced('sereno',q[0],q[1],170): post('sereno',*q,0,24,'Serenazgo'); ser+=1
    # money changers, shoe shiners: near banks and exchange offices of the centre
    bank=[(sh['sx'][i],sh['sz'][i],i) for i in range(len(sh['sc'])) if sh['sc'][i]==C['bank']]; bank.sort(key=lambda b:math.hypot(b[0]+30,b[1]-60)); a=b=0
    for x,z,i in bank:
        e=nearest(x,z,20)
        if e is None or er[e[0]]<2: continue
        q=kerb(e[0],e[1]+h01('ca',i)*9-4.5)
        if a<34 and spaced('cambista',q[0],q[1],30): post('cambista',*q,9,19,'Cambista'); a+=1
        elif b<16 and spaced('shoeshine',q[0],q[1],26): post('shoeshine',*q,8,18,'Lustrabotas'); b+=1
    for x,z in((-100,-150),(-52,-20),(-140,20),(-18,-200)):
        e=nearest(x,z,90)
        if e: q=kerb(e[0],e[1]); post('shoeshine',*q,8,18,'Lustrabotas')
    # the park of the painters, craft stalls, balloons, musicians
    path=[i for i in range(len(ety)) if ety[i] in('path','plaza','promenade')]; pst=STRtree([LineString(pt[off[i]:off[i+1]]) for i in path])
    def row(x,z,rad,num,gap,c,h0,h1,name,seed,days=0):
        got=0; l=sorted(pst.query(Point(x,z).buffer(rad),predicate='intersects'),key=lambda k:-pst.geometries[int(k)].length)
        for k in l:
            e=path[int(k)]; s=2.4
            while s<el[e]-2.4 and got<num:
                q,t=at(e,s); sd=1 if h01(seed,e)<.5 else -1; r=np.array([t[1],-t[0]])*sd; h=q+r*(ew[e]/2+.75); s+=gap
                if math.hypot(h[0]-x,h[1]-z)>rad or not spaced(c,h[0],h[1],min(gap,2.4)*.95): continue
                post(c,float(h[0]),float(h[1]),yaw(-r[0],-r[1]),h0,h1,name,days=days); got+=1
        return got
    row(-55,10,46,9,3.4,'painter',11,22,'Pintores del parque','pn'); row(-120,75,50,9,2.9,'artisan',15,23,'Artesanías','ar'); row(-72,-120,46,4,3.2,'artisan',12,22,'Artesanías','a2')
    for i in range(len(A['s_type'])):
        if m['spotTypes'][A['s_type'][i]]=='busk': x,_,z=A['s_pos'][i*3:i*3+3]; post('musician',float(x),float(z),float(A['s_yaw'][i]),16,23,'Músico')
    big=[v for v in VS if v['k'] in('malecon','park','boulevard')]; big.sort(key=lambda v:-len(v['sp']))
    for i,v in enumerate(big[:46]):
        e=pst.query_nearest(Point(v['x'],v['z']),all_matches=False)
        if len(e)==0: continue
        k=int(e[0]); g=pst.geometries[k]; s=g.project(Point(v['x'],v['z'])); q,t=at(path[k],s); r=np.array([t[1],-t[0]]); h=q+r*(ew[path[k]]/2+.6)
        c=('balloons','musician','gardener','balloons','gardener')[i%5]; post(c,float(h[0]),float(h[1]),yaw(-r[0],-r[1]),*dict(balloons=(15,20.5),musician=(17,22.5),gardener=(7,13))[c],dict(balloons='Globos',musician='Músico',gardener='Jardinería')[c],days=0b0011111 if c=='balloons' and i%2 else 0)
    for i,v in enumerate(v for v in VS if v['k'] in('park','plaza') and v['a']>1500):
        if h01('gd',v['x'])<.4: post('gardener',v['x']+2.2,v['z']+1.4,h01('ga',v['x'])*6.28,7,13,'Jardinería',days=0b1000000)
    # beach life
    bv=[v for v in VS if v['k']=='beach']
    for v in bv:
        if v['n'] in('Playa Makaha','Playa Waikiki','Playa Redondo'):
            for k in range(2): a=h01('ss',v['x'],k)*6.28; post('surfschool',v['x']+math.sin(a)*(4+3*k),v['z']+math.cos(a)*(4+3*k),a+3.14,6,17.5,'Escuela de surf')
        if spaced('lifeguard',v['x'],v['z'],110) and h01('lg',v['x'])<.7: post('lifeguard',v['x']+3,v['z'],h01('lh',v['x'])*6.28,9,18,'Salvavidas')
    pv=next((v for v in VS if v['k']=='parapuerto'),None)
    if pv: post('paraglide',pv['x']+2.5,pv['z']+1.5,yaw(-.62,.78),10,18,'Vuelos en parapente')
    k=0
    for v in VS:
        if v['k']=='malecon' and k<4 and spaced('bikerental',v['x'],v['z'],500): post('bikerental',v['x']+1.6,v['z']-1.6,h01('bi',v['x'])*6.28,8,19,'Alquiler de bicicletas'); k+=1
    # valets in front of big restaurants
    rs=sorted([(-sh['sq'][i],i) for i in range(len(sh['sc'])) if sh['sc'][i] in(C['restaurant'],C['casino']) and sh['sb'][i]!=0xffffffff and sh['sl'][i]==0]); k=0
    for q_,i in rs:
        if k>=46 or q_>-45: break
        e=nearest(sh['sx'][i],sh['sz'][i],16)
        if e is None: continue
        q=kerb(e[0],e[1]+3.5)
        if spaced('valet',q[0],q[1],24): post('valet',*q,max(12,sh['s0'][i]/2),min(25,sh['s1'][i]/2),'Valet'); k+=1
    # breakfast on wheels: tamales, bread; sweepers along the avenues
    # only where the ground carries the pavement: at a bridge the place beside the edge line hangs over the road below
    HM,HA=read_gbin(R('public/data/height.gbin')); HG=HA['h'].reshape(HM['nz'],HM['nx']); ey=A['pt'].reshape(-1,3)[:,1]
    def grounded(e,q): return abs(float(HG[int(round((q[1]-HM['z0'])/HM['step'])),int(round((q[0]-HM['x0'])/HM['step']))])*HM['scale']+HM['offset']-float(ey[(off[e]+off[e+1])//2]))<2.2+el[e]*.12
    W=[e for e in walk if el[e]>18]; Rg=rng('posts'); order=Rg.permutation(len(W)); k=s_=0
    for i in order:
        e=W[i]; q=kerb(e,el[e]*(.2+.6*Rg.random())); inn=dist.contains(Point(q[0],q[1]))
        if k<95 and er[e]>=1 and Rg.random()<(.09 if er[e]>1 else .035) and spaced('tamalero',q[0],q[1],90) and grounded(e,q): post('tamalero',*q,*((6,10) if Rg.random()<.62 else (16.5,20)),'Tamales' if Rg.random()<.6 else 'Pan caliente'); k+=1
        elif s_<210 and er[e]>=2 and Rg.random()<.1 and spaced('sweeper',q[0],q[1],110) and grounded(e,q): post('sweeper',*q,*((5.5,10.5) if Rg.random()<.7 else (14,18)),'Limpieza pública'); s_+=1
        if k>=95 and s_>=210: break
    parking=read_gbin(R('public/data/net/parking.gbin'))[1]
    moved=post_space.place(sh,SHOPS,anchors,ped,(RD.m,RD.A),parking,B,PR)
    log('posts',dict(cnt),'resited',moved)
    # ------------------------------------------------ venues → arrays
    VS=[v for v in VS if True]; nv=len(VS); vo=np.zeros(nv+1,np.uint32); sp=[]
    for i,v in enumerate(VS): vo[i]=len(sp); sp+=[(s,i) for s in v['sp']]
    vo[nv]=len(sp); vn=lambda k,t: np.array([v[k] for v in VS],t); nS=len(sh['sb']); F=np.float32
    arr=dict(bx=o['bx'],bz=o['bz'],dx=o['dx'],dz=o['dz'],da=o['da'],ex=o['ex'],ez=o['ez'],ar=o['ar'],use=use,fl=fl,sd=sd,un=un,we=we,wa=wa.astype(np.float32),st=sti,no=no,bs=stop(np.stack([o['dx'],o['dz']],1)),so=so,
        sb=np.array(sh['sb'],np.uint32),sc=np.array(sh['sc'],np.uint8),sx=np.array(sh['sx'],F),sz=np.array(sh['sz'],F),sa=np.array(sh['sa'],F),s0=np.array(sh['s0'],np.uint8),s1=np.array(sh['s1'],np.uint8),sq=np.array(sh['sq'],np.uint8),sf=np.array(sh['sf'],np.uint8),sl=np.array(sh['sl'],np.int8),ss=stop(np.stack([sh['sx'],sh['sz']],1)),
        vx=vn('x',F),vz=vn('z',F),vr=vn('r',F),vk=np.array([V[v['k']] for v in VS],np.uint8),vc=np.array([min(65535,max(6,len(v['sp']))) for v in VS],np.uint16),vo=vo,vs=stop(np.stack([vn('x',F),vn('z',F)],1)),
        px=np.array([s[1] for s,_ in sp],F),pz=np.array([s[2] for s,_ in sp],F),pa=np.array([s[3] for s,_ in sp],F),pk=np.array([S[s[0]] for s,_ in sp],np.uint8),pv=np.array([i for _,i in sp],np.uint32),tx=tx,tz=tz,tk=np.array([1 if s.get('kind')=='station' else 0 for s in st],np.uint8))
    stamp=f"{n}-{hashlib.blake2b(''.join(b['id'] for b in B).encode(),digest_size=6).hexdigest()}"
    meta=dict(kind='pedcity',version=1,nB=n,nS=nS,nV=nv,nP=len(sp),nT=len(st),bid=[b['id'] for b in B],sname=sh['sname'],vname=[v['n'] for v in VS],tname=[s['name'] for s in st],streets=streets,bname={str(k):v for k,v in bname.items()},stamp=stamp,source=src,uses=USES,shops=SHOPS,venues=VENUES,spots=SPOTS)
    p=R('public/data/peds/city.gbin'); write_gbin(p,meta,arr,gz=True); log('city.gbin',round(os.path.getsize(p)/1e6,2),'MB',stamp,'buildings',n,'shops',nS,'venues',nv,'spots',len(sp),'stops',len(st))
if __name__=='__main__': main()
