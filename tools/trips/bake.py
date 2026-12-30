"""Pack an ODbL road, footprint, shade and scenery database per district.
Client-generated surfaces share the mobile atlas. All play takes place in local
metres. The public database includes no address lookup, private POIs or IDs.
"""
from routes import *
import random, math, time, re, os
from PIL import Image,ImageDraw,ImageFilter
from shapely.ops import nearest_points
from collections import defaultdict
sys.path.insert(0,str(app))
from tools.common.gbin import write_gbin,read_gbin

def shape_to_rings(q):
 return [ring(r) for r in (q.exterior,*q.interiors) if len(r.coords)>=4]
def ring(r):
 return [[round(x,2),round(z,2)] for x,z in list(r.coords)[:-1]]
def patch(shapes):
 return sh.simplify(sh.union_all(shapes,grid_size=.05),.1,preserve_topology=True)
def walkway(lines):
 return patch(sh.buffer([l for l,w in lines],[w*.5 for l,w in lines],quad_segs=2)) if lines else Polygon()
def frontages(shapes,roads):
 # Score long, outward-facing edges in metres from their closest public road.
 # A concave footprint's centroid can lie on another lot.
 tree=sh.STRtree([l for l,*etc in roads])
 roads_a=[l for l,*etc in roads]
 xy=[];counts=[];ends=[]
 for q in shapes:
    pts=np.array(q.exterior.coords)
    a,b=pts[:-1],pts[1:]
    xy.append((a+b)/2);counts.append(len(a));ends.append(b-a)
 if not xy:return []
 xy=np.vstack(xy);edges=np.vstack(ends);midpoints=sh.points(xy)
 indices=tree.nearest(midpoints);near=np.array(roads_a)[indices]
 target=sh.get_coordinates(sh.line_interpolate_point(near,sh.line_locate_point(near,midpoints)))
 nx,nz=edges[:,1],-edges[:,0]
 u,v=(target-xy).T
 length=np.hypot(nx,nz)
 span=np.maximum(.02,np.hypot(u,v))
 angle=(u*nx+v*nz)/np.maximum(length*span,.1)
 frontage=span+20*(1-np.maximum(-.65,angle))+np.maximum(0,3.6-length)*9-np.minimum(length,18)*.32
 result=[];j=0
 for n in counts:
    i=int(frontage[j:j+n].argmin())
    result.append((i,round(float(span[j+i]),1),int(round(length[j+i]))));j+=n
 return result
def forecourt(a):
 # Hand-authored façades face local +Z. Keep sight lines at the doors open
 # without cutting down the block across the street.
 name,x,y,w,d,_,yaw=a
 side,back,front={'utec':(6,4,17),'felipe':(6,6,32),'trujillo':(3,3,15),
                  'kiosko':(0,0,0),'lima-cathedral':(2,3,18),'palace':(3,4,14)}[name]
 q=box(-w/2-side,-d/2-back,w/2+side,d/2+front)
 return affinity.translate(affinity.rotate(q,-yaw,(0,0),use_radians=True),x,y).buffer(.4)

def plan_buildings(z,d,rng,roads,asphalt,extra):
 forbidden=asphalt.buffer(.72,quad_segs=2).union(extra)
 sh.prepare(forbidden)
 shapes=[];info=[]
 if not d['buildings']:raise ValueError(z.name+' missing public footprints')
 for (h,f,sub,cl,col),g in d['buildings']:
    if g.is_empty or g.area<12:continue
    if not g.is_valid:g=g.buffer(0)
    if not g.intersects(z.extra):continue
    # A model replaces its entire source footprint, including any courtyard
    # rings. Clipping just a rectangle leaves a second façade over the doors.
    if not extra.is_empty and g.intersects(extra):
        common=g.intersection(extra).area
        if common>=min(g.area*.32,620):continue
    if g.intersects(forbidden):g=g.difference(forbidden)
    for q in pieces(g):
        if q.area<12 or q.area*4/q.length<1.6:continue
        if not d['earth'].covers(q.representative_point()):continue
        q=sh.set_precision(q.simplify(.23,preserve_topology=True),.05)
        if q.geom_type!='Polygon' or q.is_empty or q.area<12 or q.area>72000:continue
        fl=number(f)or round(number(h)/3)
        if not fl:
            fl=rng.choices((1,2,3,4,5,6),weights=(19,40,23,14,3,1))[0]
            if z.name in ('centro','trujillo','callao') and q.area>230:fl=max(2,fl-1)
            if z.name in ('prado','barranco','olivos') and q.area>290:fl+=rng.randint(2,9 if z.name!='olivos' else 5)
            if q.area<45:fl=min(2,fl)
        fl=max(1,min(34,fl))
        height=round(max(3.35,min(115,max(fl*2.9,number(h) or fl*3.06+.36))),1)
        shapes.append(sh.orient_polygons(q));info.append([fl,height])
 fac=frontages(shapes,roads)
 lots=[]
 for g,j,(idx,breadth,span) in zip(shapes,info,fac):
    shell,*holes=shape_to_rings(g)
    record=[shell,*j,idx,int(breadth<17 and span>3)]
    if holes:record.append(holes)
    lots.append(record)
 return lots,shapes

def tex_shadow(z,lots,anchors):
 # Draw the occlusion/sky shadow of whole buildings into a common raster before
 # splitting it, preventing seams between packets at 512 m tile boundaries.
 x0=math.floor((-z.w-180)/512)*512;z0=math.floor((-z.h-180)/512)*512
 w=-2*x0;h=-2*z0
 canvas=Image.new('L',(w,h),0)
 draw=ImageDraw.Draw(canvas)
 for shell,fl,top,*_ in [*lots,*[[ring(model_area(a).exterior),2,a[5]] for a in anchors]]:
    points=[(round(x-x0),round(y-z0)) for x,y in shell]
    s=(round(top*.64),-round(top*.38))
    draw.polygon(points,222)
    for i,a in enumerate(points):
        b=points[i-1]
        draw.polygon([a,b,(b[0]+s[0],b[1]+s[1]),(a[0]+s[0],a[1]+s[1])],185)
    draw.line(points+[points[0]],231,3)
 data=np.array(canvas.filter(ImageFilter.GaussianBlur(1.0)))
 return {str(x)+','+str(y):data[y-z0:y-z0+512,x-x0:x-x0+512]for x in range(x0,-x0,512)for y in range(z0,-z0,512) if np.max(data[y-z0:y-z0+512,x-x0:x-x0+512])>0}

def terrain(zone,d,roads,asphalt):
 earth=d['earth']
 areas=[
  (21,earth),
  (12,patch(d['sand']).intersection(earth)),
  (9,patch(d['greens']).intersection(earth)),
  (4,patch(d['parks']).intersection(earth)),
  (3,walkway(d['foot']).intersection(earth)),
  (2,walkway([(l,w+3.5)for l,w,*_ in roads]).intersection(earth)),
  (0,asphalt.intersection(earth))]
 tiles=defaultdict(list)
 for use,g in areas:
    if g.is_empty:continue
    # Restrict costly GEOS clips to nearby connected components.
    for p in pieces(g):
        if p.area<.05:continue
        a,b,c,dz=p.bounds
        for y in range(math.floor(b/128),math.floor(dz/128)+1):
            for x in range(math.floor(a/128),math.floor(c/128)+1):
                bbox=(x*128,y*128,x*128+128,y*128+128)
                cut=sh.clip_by_rect(p,*bbox)
                if not cut.is_valid:cut=cut.buffer(0)
                for bit in pieces(cut):
                    if bit.area>.08:tiles[(x,y)].append([use,*shape_to_rings(bit)])
 return [[x,y,t] for (x,y),t in sorted(tiles.items())]

def landscape(z,d,rng,roads,asphalt,shapes,extra):
 props=[];labels={};types=[]; pits=[]
 blocked=asphalt.buffer(.24,quad_segs=2).union(extra)
 sh.prepare(blocked)
 idx=sh.STRtree(shapes)
 occupied=defaultdict(list)
 plants=['jacaranda','tipa','ficus','molle_costeno','palm_washingtonia','palm_royal','ponciana']
 if z.name in ('callao','trujillo','sur','barranco'):plants+=['palm_phoenix','palm_washingtonia','palm_royal']
 def add(name,x,y,yaw=0,scale=1,span=.72,label=None):
    pt=Point(x,y)
    if not d['earth'].contains(pt) or blocked.intersects(pt):return False
    if len(idx.query(pt,predicate='dwithin',distance=min(span,.74))):return False
    a,b=math.floor(x/6),math.floor(y/6)
    for j in range(b-1,b+2):
        for i in range(a-1,a+2):
            if any((x-u)**2+(y-v)**2<max(span,r)**2 for u,v,r in occupied.get((i,j),[])):return False
    occupied[a,b].append((x,y,span))
    if name not in types:types.append(name)
    if label:labels[len(props)]=[label]
    props.append([types.index(name),round(x,2),round(y,2),round(yaw,3),round(scale,2),rng.randint(0,5)])
    return True
 for x,y in d['trees']:add(rng.choice(plants),x,y,rng.random()*6.28,rng.uniform(.76,1.14),2.25)
 for x,y in d['bus']:add('sign_bus_stop',x,y,0,1,.4)
 for park in d['greens']+d['parks']:
    if park.area<90:continue
    u,v,w,h=park.bounds
    for j in range(min(500,1+round(park.area/93))):
        x,y=rng.uniform(u,w),rng.uniform(v,h)
        if park.contains(Point(x,y)):
            name=rng.choice(plants) if j%6 else rng.choice(['street_lamp_park','bench_wood','bin_park','planter_round'])
            add(name,x,y,rng.random()*6.28,rng.uniform(.78,1.08),2.4)
 for line,w,o,name in roads:
    if line.length<14:continue
    def frame(t,side,extra):
        a=line.interpolate(max(0,t-1));b=line.interpolate(min(line.length,t+1));p=line.interpolate(t)
        yaw=atan2(b.x-a.x,b.y-a.y);dx,dz=cos(yaw)*side,-sin(yaw)*side
        return p.x+dx*(w*.5+extra),p.y+dz*(w*.5+extra),atan2(-dx,-dz)
    # Public street names only. Street numbers, businesses and individual POIs
    # never travel to the game.
    if name and line.length>38:
        for side in (1,-1):
            if add('sign_street_name',*frame(11,side,.77),1,.5,name):break
    if line.length>62 and w>=5:
        for side in (1,-1):
            if add(rng.choice(['traffic_light_pole','sign_pare','sign_no_parking']),*frame(line.length-9,side,.7),1,.35):break
    for j,t in enumerate(range(16,round(line.length)-4,13 if z.name in ('barranco','prado','olivos','chaclacayo') else 17)):
        s=rng.choice([1,-1])
        if j%2==0:add('street_lamp_avenue' if w>7 else 'street_lamp_street',*frame(t,s,.78),1,.52)
        if j%3==0:
            item=rng.choice(['bench_wood','bin_street','hydrant','cart_emoliente','cart_fruit','planter_concrete','kiosk_newspaper','sign_speed_40'])
            add(item,*frame(t,-s,1.24),1,1.1)
        for side in (-1,1):
            if rng.random()<.5:add(rng.choice(plants),*frame(t+4,side,1.31),rng.uniform(.7,1),2.1)
    if w>=4.2:
        for delta in range(rng.randint(29,129),int(line.length)-14,165):
            if rng.random()<.47:continue
            p=line.interpolate(delta)
            x,y,_=frame(delta,rng.choice([1,-1]),-w*rng.uniform(.2,.46))
            pits.append([round(x,2),round(y,2),round(rng.uniform(.46,.93),2)])
 return {'types':types,'p':props,'names':labels},pits

def bake(k):
 t=time.time();z=District(k);d=pickle.load((work/(k+'.geo')).open('rb'));rng=random.Random('garua-1/'+k)
 sh.prepare(d['earth']);roads=roadways(z,d)
 runs=itineraries(z,roads)
 models=anchors.get(k,[]);extra=patch([forecourt(a) for a in models])
 asphalt=walkway([(l,w)for l,w,*_ in roads])
 lots,shapes=plan_buildings(z,d,rng,roads,asphalt,extra)
 shadows=tex_shadow(z,lots,models)
 props,pits=landscape(z,d,rng,roads,asphalt,shapes,extra)
 ground=terrain(z,d,roads,asphalt)
 # At least two felt hazards per course. Keep the start, intersections and
 # destination clear. The holes are authored gameplay, not a road survey.
 for key,r in runs.items():
    for a,b in zip(r['indices'],r['indices'][1:]):
        path=LineString(r['trace'][a:b+1])
        for t0 in (59,182):
            if path.length>t0+35:
                p=path.interpolate(t0)
                pits.append([round(p.x+rng.uniform(-.68,.68),2),round(p.y+rng.uniform(-.68,.68),2),round(rng.uniform(.53,.86),2)])
 streets=[[w,o,n,[[round(x,2),round(y,2)]for x,y in l.simplify(.09).coords]]for l,w,o,n in roads]
 # Validate against the same exported collision loops actually sent to JS.
 tree=sh.STRtree([Polygon(l[0],l[5]if len(l)>5 else None)for l in lots]+[model_area(a)for a in models])
 for key,r in runs.items():
    path=LineString(r['trace'])
    assert len(tree.query(path,predicate='dwithin',distance=1.33))==0,key+' overlaps a building'
    assert d['earth'].buffer(.1).covers(path) and path.within(z.region),key+' leaves land'
    assert min(r['lengths'])>=120 and max(r['lengths'])<2000,key+' detour'
    marks=sh.points([[x,y] for _,x,y,*_ in props['p']])
    assert np.min(sh.distance(path,marks))>1.62,key+' props'
 meta={'v':1,'id':k,'w':z.w,'h':z.h,'roads':streets,'lots':lots,'ground':ground,'models':models,'routes':runs,'props':props,'pits':pits,
 'database':'ODbL 1.0 · © OpenStreetMap contributors · Overture Maps Foundation · Microsoft · Google Open Buildings'}
 size=write_gbin(out/(k+'.gbin'),meta,shadows,gz=True)
 assert size<24*1024*1024
 print(k,f'{time.time()-t:.1f}s',len(roads),'roads',len(lots),'buildings',len(props['p']),'props',len(ground),'tiles',f'{size/1048576:.2f}MB',flush=True)
 return k
if __name__=='__main__':
 import concurrent.futures as cf
 with cf.ProcessPoolExecutor(max_workers=5) as pool:
    list(pool.map(bake,sys.argv[1:]or places))
