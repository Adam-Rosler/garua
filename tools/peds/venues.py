"""Outdoor places where people spend time: parks, plazas, malecón, beaches, playgrounds, pitches, surf … with their spots (bench seats, lawn, dance floor …).
build(ped meta/arrays, props) -> list of dict(k kind, n name, x, z anchor on the walking net, r radius, a area, sp [[spot type, x, z, yaw], …]).  Used by bake.py"""
import os, sys, math, re, json, hashlib, collections, pickle, numpy as np, shapely
import shapely.prepared
from shapely.geometry import Polygon, Point, LineString, box
from shapely.strtree import STRtree
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..')); sys.path[:0]=[os.path.join(ROOT,'tools/common')]
from worldframe import PLAY
BOX=box(PLAY['minX'],PLAY['minZ'],PLAY['maxX'],PLAY['maxZ'])
def h01(*k): return int.from_bytes(hashlib.blake2b(repr(k).encode(),digest_size=6).digest(),'little')/2**48
def rng(*k): return np.random.default_rng(int.from_bytes(hashlib.blake2b(repr(k).encode(),digest_size=8).digest(),'little'))
def yaw(dx,dz): return math.atan2(dx,dz)
def polys(g): return [] if g is None or g.is_empty else [g] if g.geom_type=='Polygon' else [p for s in g.geoms for p in polys(s)] if hasattr(g,'geoms') else []
BAD=re.compile(r'golf|privad|club|colegio|residencial|condominio',re.I)
SPORT={'soccer':'Cancha de fútbol','futsal':'Losa de fulbito','basketball':'Cancha de básquet','volleyball':'Cancha de vóley','tennis':'Cancha de tenis','skateboard':'Skatepark','multi':'Losa deportiva','paddle_tennis':'Cancha de paleta','athletics':'Pista atlética','running':'Pista atlética'}
FIX={'Domodossola':'Parque Domodossola','Alfredo Salazar':'Parque Salazar','Tres Picos':'Parque Tres Picos','Parque Alberto Andrade Carmona':'Parque Marea','Parque Yitzhac Rabin':'Parque Itzhak Rabin','Santa Camela':'Parque Santa Camela','Parque Franciso Miranda':'Parque Francisco Miranda','Ovalo de Miraflores':'Óvalo de Miraflores','Parque chino':'Parque Chino','Parque malecón de la Marina':'Malecón de la Marina','Playa Redondo':'Playa Redondo'}
SURF=[('Playa Makaha',-900,880),('Playa Waikiki',-1040,690),('Playa La Pampilla',-1440,330),('Punta Roquitas',-1740,150),('Playa Tres Picos',-1980,-190),('Playa Redondo',-560,1220),('Playa La Estrella',-215,1480),('Playa Barranquito',215,2510)]
def build(ped,props,streets_at,height):
    meta,A=ped; O=pickle.load(open(os.path.join(ROOT,'geo/build/network/osm.pkl'),'rb')); T=meta['types']; ST=meta['spotTypes']; pt=A['pt'].reshape(-1,3); off=A['e_off']; ety=A['e_type']
    foot=[i for i in range(len(ety)) if not T[ety[i]].startswith('crossing') and T[ety[i]]!='cycleway']; ls=[LineString(pt[off[i]:off[i+1]][:,[0,2]]) for i in foot]; et=STRtree(ls); ew=A['e_w'][foot]
    sp=A['s_pos'].reshape(-1,3); sy=A['s_yaw']; sk=A['s_type']; used=np.zeros(len(sk),bool); pp=np.array([[p[1],p[2]] for p in props]); pr=np.array([p[4] for p in props]); ptr=STRtree(shapely.points(pp)); byt=collections.defaultdict(list)
    for i,p in enumerate(props): byt[p[0]].append(i)
    bench=[(float(sp[i,0]),float(sp[i,2]),float(sy[i])) for i in range(len(sk)) if ST[sk[i]]=='sit']; V=[]
    def anchor(x,z,maxd=120):
        q=et.query_nearest(Point(x,z),max_distance=maxd,all_matches=False)
        if len(q)==0: return None
        l=ls[int(q[0])]; a=l.interpolate(l.project(Point(x,z))); return a.x,a.y
    MAP=dict(sit='sit',stand='stand',talk='stand',exercise='exercise',sunbathe='sunbathe',surf='surf',fish='fish',photo='photo',dogwalk='dogwalk',paraglide='paraglide',cat='cat',chess='chess',play='play',busk='stand')
    allp=shapely.points(sp[:,[0,2]]); stt=STRtree(allp)
    def take(poly,only=None):
        out=[]
        for i in stt.query(poly,predicate='intersects'):
            t=MAP.get(ST[sk[i]])
            if t is None or used[i] or (only and t not in only): continue
            used[i]=True; out.append([t,round(float(sp[i,0]),2),round(float(sp[i,2]),2),round(float(sy[i]),2)])
        return out
    def lawn(poly,n,key,t='lawn',clear=1.7,edge=2.6):
        """free grass: away from paths, trees, furniture"""
        q=poly.buffer(-1.5); out=[]
        if q.is_empty: return out
        R=rng('lawn',key); b=q.bounds; pq=shapely.prepared.prep(q); tries=0
        while len(out)<n and tries<n*14:
            tries+=1; x,z=R.uniform(b[0],b[2]),R.uniform(b[1],b[3]); p=Point(x,z)
            if not pq.contains(p): continue
            j=et.query_nearest(p,all_matches=False,return_distance=True); 
            if len(j[0]) and j[1][0]<edge: continue
            k=ptr.query(p.buffer(clear+1.2)); 
            if any(np.hypot(*(pp[a]-(x,z)))<clear*.5+pr[a] for a in k): continue
            if any(math.hypot(x-o[1],z-o[2])<1.9 for o in out): continue
            out.append([t,round(x,2),round(z,2),round(float(R.uniform(-math.pi,math.pi)),2)])
        return out
    def add(k,n,poly,sp_,x=None,z=None,**o):
        c=poly.representative_point() if poly is not None else Point(x,z); x=c.x if x is None else x; z=c.y if z is None else z; a=anchor(x,z)
        if a is None: return None
        ar=poly.area if poly is not None else 400.; V.append(dict(k=k,n=n,x=round(a[0],2),z=round(a[1],2),r=round(o.get('r',max(6,min(90,math.sqrt(ar/math.pi)))),1),a=round(ar),sp=sp_)); return V[-1]
    coast=shapely.unary_union([LineString(g) for i,t,g,p in O['land'] if t.get('natural')=='coastline' and g is not None and len(g)>1])
    land=[(i,t,g,p) for i,t,g,p in O['land'] if p is not None and not p.is_empty]
    # ---- small things first, so their spots belong to them and not to the park around them
    def clusters(types,R):
        ids=[i for t in types for i in byt.get(t,[])]; out=[]; left=set(ids)
        while left:
            s=[left.pop()]; q=[s[0]]
            while q:
                a=q.pop(); nb=[b for b in left if np.hypot(*(pp[a]-pp[b]))<R]
                for b in nb: left.discard(b); s.append(b); q.append(b)
            out.append(s)
        return out
    for s in clusters(['chess_table'],14):
        c=pp[s].mean(0); add('plaza','Mesas de ajedrez',Point(*c).buffer(9),take(Point(*c).buffer(9)))
    for s in clusters(['playground_slide','playground_swing','playground_climber','playground_seesaw'],22):
        c=pp[s].mean(0); R=max(9,max(np.hypot(*(pp[i]-c)) for i in s)+5); q=Point(*c).buffer(R); sps=take(q)
        for k,(x,z,y) in enumerate(bench):
            pass
        for i in s:
            for k in range(2): a=h01('pg',i,k)*6.283; d=pr[i]+.9+h01('pd',i,k)*1.6; sps.append(['play',round(float(pp[i][0]+math.sin(a)*d),2),round(float(pp[i][1]+math.cos(a)*d),2),round(a+math.pi,2)])
        for k in range(5): a=h01('ps',s[0],k)*6.283; sps.append(['stand',round(float(c[0]+math.sin(a)*(R-1.4)),2),round(float(c[1]+math.cos(a)*(R-1.4)),2),round(a+math.pi,2)])
        add('playground','Juegos infantiles',q,sps,r=R)
    for s in clusters(['gym_out_a','gym_out_b','gym_out_c'],18):
        c=pp[s].mean(0); R=max(6,max(np.hypot(*(pp[i]-c)) for i in s)+4); q=Point(*c).buffer(R); sps=take(q); add('gymout','Gimnasio al aire libre',q,sps,r=R)
    # the round amphitheatre of Parque Kennedy: steps around, dancers in the middle
    cx,cz=-95.1,-63.7; sps=[]
    for ring,(rad,n) in enumerate([(7.6,15),(8.9,19)]):
        for k in range(n): a=(k+.5*ring)/n*6.283+h01('af',ring,k)*.12; sps.append(['step',round(cx+math.sin(a)*rad,2),round(cz+math.cos(a)*rad,2),round(a+math.pi,2)])
    for k in range(18): R_=rng('dance',k); a,d=R_.uniform(0,6.283),4.6*math.sqrt(R_.random()); sps.append(['dance',round(cx+math.sin(a)*d,2),round(cz+math.cos(a)*d,2),round(float(R_.uniform(-3.14,3.14)),2)])
    add('amphitheatre','Anfiteatro del Parque Kennedy',Point(cx,cz).buffer(10),sps,x=cx,z=cz,r=10)
    # paraglider take-off
    q=Polygon([(-960,470),(-880,470),(-880,545),(-960,545)]); s_=take(q,{'paraglide','photo','stand','sit'}); s_+=[['stand',round(-905+rng('pp',k).uniform(-14,10),2),round(486+rng('pq',k).uniform(-9,12),2),round(yaw(-.62,.78)+rng('pr',k).uniform(-.8,.8),2)] for k in range(14)]
    add('parapuerto','Parapuerto',q,s_,x=-912,z=492,r=28)
    # ---- pitches
    for i,t,g,p in land:
        if t.get('leisure')!='pitch' or not BOX.contains(p) or p.area<60 or p.area>14000: continue
        s=(t.get('sport') or 'multi').split(';')[0]
        if s in('golf','equestrian','swimming'): continue
        n=t.get('name'); n=SPORT.get(s,'Losa deportiva'); c=p.centroid; q=p.buffer(-1.6)
        if q.is_empty: continue
        m={'soccer':14,'futsal':10,'basketball':8,'volleyball':8,'tennis':2,'paddle_tennis':4,'skateboard':9}.get(s,8); R=rng('court',i); b=q.bounds; pq=shapely.prepared.prep(q); sps=[]
        for _ in range(300):
            x,z=R.uniform(b[0],b[2]),R.uniform(b[1],b[3])
            if pq.contains(Point(x,z)) and all(math.hypot(x-o[1],z-o[2])>1.8 for o in sps): sps.append(['ball',round(x,2),round(z,2),round(yaw(c.x-x,c.y-z),2)])
            if len(sps)>=m: break
        ex=p.buffer(1.4).exterior
        for k in range(4): a=ex.interpolate(h01('ce',i,k),normalized=True); sps.append(['stand',round(a.x,2),round(a.y,2),round(yaw(c.x-a.x,c.y-a.y),2)])
        add('court',n,p,sps)
    # ---- parks, gardens, malecón
    def pub(t): return t.get('access') not in('private','no','customers') and not BAD.search(t.get('name') or '')
    P=[]
    for i,t,g,p in land:
        l=t.get('leisure')
        if (l=='park' or l=='garden' and p.area>900 or t.get('landuse')=='recreation_ground') and pub(t) and p.area>300:
            q=p.intersection(BOX)
            if q.area>300: P.append((i,t,q))
    P.sort(key=lambda q:-q[2].area); seen=[]
    for i,t,p in P:
        if any(p.intersection(s).area>.6*p.area for s in seen): continue
        seen.append(p); c=p.representative_point(); n=t.get('name'); n=FIX.get(n,n); d=p.distance(coast); h=height(c.x,c.y)
        k='malecon' if d<330 and h>30 and (p.area>1200) else 'plaza' if n and re.match(r'(Plaza|[ÓO]valo|Plazuela)',n) else 'park'
        if n in('Playa Redondo',): k='beach'
        if not n: n=('Malecón' if k=='malecon' else 'Parque')+' '+re.sub(r'^(Avenida|Calle|Jirón|Pasaje|Malecón|Av\.|Ca\.) ','',streets_at(c.x,c.y) or 'del barrio')
        n=re.sub(r'^Malecón Malecón','Malecón',n); sps=take(p.buffer(3)); sps+=lawn(p,int(min(70,p.area/210)),i); add(k,n,p,sps)
        # big parks: people spread over several meeting points along the paths
        if p.area>9000:
            m=min(5,int(p.area/7000)); R=rng('sub',i); pl=shapely.prepared.prep(p.buffer(-2)); got=[(V[-1]['x'],V[-1]['z'])] if V else []
            cand=[ls[int(a)].interpolate(.5,normalized=True) for a in et.query(p,predicate='intersects')]; cand=[(q.x,q.y) for q in cand if pl.contains(q)]
            for _ in range(m-1):
                if not cand: break
                x=max(cand,key=lambda q:min(math.hypot(q[0]-g_[0],q[1]-g_[1]) for g_ in got)+R.random()*3)
                if min(math.hypot(x[0]-g_[0],x[1]-g_[1]) for g_ in got)<38: break
                got.append(x)
            if len(got)>1:
                base=V.pop(); C=[[] for _ in got]
                for s in base['sp']: C[int(np.argmin([math.hypot(s[1]-g_[0],s[2]-g_[1]) for g_ in got]))].append(s)
                for (x,z),s in zip(got,C): V.append(dict(k=k,n=n,x=round(x,2),z=round(z,2),r=round(min(45,math.sqrt(p.area/len(got)/math.pi)),1),a=round(p.area/len(got)),sp=s))
    # ---- malecón: promenade stretches without a park polygon, benches and railings along the cliff
    left=[i for i in range(len(sk)) if not used[i] and ST[sk[i]] in('sit','photo','stand') and Point(sp[i,0],sp[i,2]).distance(coast)<360 and sp[i,1]>30]; left=set(left)
    while left:
        s=[left.pop()]; q=[s[0]]
        while q:
            a=q.pop(); nb=[b for b in left if np.hypot(sp[a,0]-sp[b,0],sp[a,2]-sp[b,2])<34]
            for b in nb: left.discard(b); s.append(b); q.append(b)
            if len(s)>30: break
        if len(s)<3: continue
        c=sp[s].mean(0); m=min(s,key=lambda i:np.hypot(sp[i,0]-c[0],sp[i,2]-c[2]))
        for i in s: used[i]=True
        add('malecon',(streets_at(sp[m,0],sp[m,2]) or 'Malecón'),None,[[MAP[ST[sk[i]]],round(float(sp[i,0]),2),round(float(sp[i,2]),2),round(float(sy[i]),2)] for i in s],x=float(sp[m,0]),z=float(sp[m,2]),r=30)
    # ---- squares, pedestrian streets
    for w,t,g,nn in O['ways']:
        if t.get('highway')!='pedestrian': continue
        n=t.get('name'); L=LineString(g)
        if not L.intersects(BOX): continue
        if t.get('area')=='yes' and len(g)>3:
            p=Polygon(g); 
            if not p.is_valid or p.area<150 or any(p.intersection(s).area>.5*p.area for s in seen): continue
            sps=take(p.buffer(2)); add('plaza',n or 'Plazuela '+re.sub(r'^(Avenida|Calle|Jirón|Pasaje) ','',streets_at(p.centroid.x,p.centroid.y) or ''),p,sps)
        elif n and L.length>45: q=L.buffer(5); m=L.interpolate(.5,normalized=True); add('boulevard',n,q,take(q),x=m.x,z=m.y,r=min(60,L.length/2))
    # ---- beaches, surf, pier, fishing
    nb=0
    for i,t,g,p in land:
        if t.get('natural')!='beach' and not(t.get('natural')=='sand' and p.area>9000 and t.get('golf') is None): continue
        q=p.intersection(BOX)
        if q.area<900: continue
        n=t.get('name') or min(SURF,key=lambda s:math.hypot(s[1]-q.centroid.x,s[2]-q.centroid.y))[0]; n=n if n.startswith(('Playa','Punta')) else 'Playa '+n; nb+=1
        S=take(q.buffer(4),{'sunbathe','stand','sit','photo'}); hi=q.buffer(-2.5); hi=Polygon() if hi.is_empty else hi; R=rng('sand',i); b_=q.bounds; pq=shapely.prepared.prep(hi) if not hi.is_empty else None; want=int(min(110,q.area/110)); tr_=0
        while pq is not None and len(S)<want and tr_<want*30:
            tr_+=1; x,z=R.uniform(b_[0],b_[2]),R.uniform(b_[1],b_[3]); a_=[Point(x,z).distance(coast)]
            if not pq.contains(Point(x,z)) or a_[0]<7 or any(math.hypot(x-o[1],z-o[2])<2.3 for o in S): continue
            S.append(['sunbathe',round(x,2),round(z,2),round(float(R.uniform(-math.pi,math.pi)),2)])
        L=max(q.minimum_rotated_rectangle.exterior.length/2,1); k=max(1,min(4,int(L/170))); rc=np.array(q.minimum_rotated_rectangle.exterior.coords); a,b=(rc[1]-rc[0],rc[2]-rc[1]); u=a if np.hypot(*a)>np.hypot(*b) else b; u=u/np.hypot(*u); c=np.array(q.centroid.coords[0]); ext=max(np.hypot(*a),np.hypot(*b))
        for j in range(k):
            s=(j+.5)/k-.5; x=c+u*s*ext; m=[o for o in S if abs((np.array(o[1:3])-c)@u/ext-s)<=.5/k+1e-6]
            add('beach',n,None,m,x=float(x[0]),z=float(x[1]),r=min(70,ext/k/2))
            if V: V[-1]['a']=round(q.area/k)
    ss=[i for i in range(len(sk)) if ST[sk[i]] in('surf','swim')]; own=collections.defaultdict(list)
    for i in ss: own[min(range(len(SURF)),key=lambda j:math.hypot(SURF[j][1]-sp[i,0],SURF[j][2]-sp[i,2]))].append(i)
    for j,l in own.items():
        n,x,z=SURF[j]; add('surf',n,None,[['surf',round(float(sp[i,0]),2),round(float(sp[i,2]),2),round(float(sy[i]),2)] for i in l if ST[sk[i]]=='surf'],x=x,z=z,r=60)
    fs=[i for i in range(len(sk)) if ST[sk[i]]=='fish' and not used[i]]; left=set(fs)
    while left:
        s=[left.pop()]; q=[s[0]]
        while q:
            a=q.pop(); nb_=[b for b in left if np.hypot(sp[a,0]-sp[b,0],sp[a,2]-sp[b,2])<40]
            for b in nb_: left.discard(b); s.append(b); q.append(b)
        c=sp[s].mean(0); near=math.hypot(c[0]+731,c[2]-1022)<220; add('pier','Muelle' if near else 'Espigón',None,[['fish',round(float(sp[i,0]),2),round(float(sp[i,2]),2),round(float(sy[i]),2)] for i in s],x=float(c[0]),z=float(c[2]),r=40)
    # ---- viewpoints
    for q in O['nodes']:
        if q[1].get('tourism')!='viewpoint' or not BOX.contains(Point(q[2],q[3])): continue
        c=Point(q[2],q[3]).buffer(14); sps=take(c); a=coast.interpolate(coast.project(Point(q[2],q[3]))); y=yaw(a.x-q[2],a.y-q[3])
        for k in range(7): R=rng('vp',q[0],k); sps.append(['photo',round(q[2]+R.uniform(-6,6)*math.cos(y),2),round(q[3]-R.uniform(-6,6)*math.sin(y),2),round(y+R.uniform(-.3,.3),2)])
        add('viewpoint',q[1].get('name') or 'Mirador '+re.sub(r'^(Avenida|Calle|Malecón) ','',streets_at(q[2],q[3]) or ''),c,sps,r=12)
    print('venues',len(V),dict(collections.Counter(v['k'] for v in V)),'spots',sum(len(v['sp']) for v in V),dict(collections.Counter(s[0] for v in V for s in v['sp']))); return V
