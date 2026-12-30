"""Small local skyline / height previews and direct + contact light for pavement."""
import math
import random
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageChops
from common import DEST, SRC, read_json, save, unpack

SIDE = 512
PIX = 2
PAD = 10
SPAN = SIDE * PIX
SUN_X = .5 / .8
SUN_Z = -.38 / .8


@lru_cache(160)
def records(tx,tz):
    key=f'{tx}_{tz}.json'
    buildings=[]
    for b in read_json('data/bldg/'+key) if (SRC/'data/bldg'/key).exists() else ():
        buildings.append((b['poly'],b['h'],b['fl'],b['col'],b.get('lm'),b['door']))
    plants=[]
    if (SRC/'data/props'/key).exists():
        p=read_json('data/props/'+key)
        for row in p['p']:
            name=p['types'][row[0]]
            plants.append((name,row[1],row[2],row[4]))
    return buildings, plants


def shade(tx,tz,veg):
    W=SPAN+2*PAD
    layers=[Image.new('L',(W,W)) for i in range(3)]
    hard,near,canopy=[ImageDraw.Draw(l) for l in layers]
    for iz in range(tz-1,tz+5):
        for ix in range(tx-1,tx+5):
            blds,plants=records(ix,iz)
            for poly,height,_,_,lm,_ in blds:
                poly=[((x-tx*128)*PIX+PAD,(z-tz*128)*PIX+PAD) for x,z in poly]
                if (min(x for x,_ in poly)>W+8 or max(x for x,_ in poly)<-height*PIX or
                    min(z for _,z in poly)>W+height*PIX or max(z for _,z in poly)<-8): continue
                height=min(90,height)
                top=[(x+height*PIX*SUN_X,z+height*PIX*SUN_Z) for x,z in poly]
                hard.polygon(top,fill=202)
                for i,p in enumerate(poly):
                    hard.polygon([poly[i-1],p,top[i],top[i-1]],fill=202)
                near.polygon(poly,fill=244)
                near.line(poly+[poly[0]],fill=245,width=3,joint='curve')
            for name,x,z,scale in plants:
                X=(x-tx*128)*PIX+PAD
                Z=(z-tz*128)*PIX+PAD
                if X < -42 or X>W+38 or Z < -36 or Z>W+38:continue
                if name in veg:
                    d=veg[name]
                    h=d.get('height',1)*scale
                    a=scale*d.get('crownRadius',.7)
                    if h>2.2 and a>.38:
                        tip=(X+SUN_X*h*PIX*.72,Z+SUN_Z*h*PIX*.72)
                        hard.line([(X,Z),tip],fill=124,width=max(1,round(PIX*d.get('trunkRadius',.12)*scale)))
                        r=max(1,a*PIX)
                        # Dapple the penumbra with small, stable canopy lobes.
                        rand=random.Random(round(x*1738)+round(z*533))
                        for k in range(17):
                            t=k*2.4
                            offset=(rand.random()*.65+.2)*r
                            px=tip[0]+math.cos(t)*offset
                            pz=tip[1]+math.sin(t)*offset
                            rad=r*(rand.random()*.29+.14)
                            canopy.ellipse((px-rad,pz-rad,px+rad,pz+rad),fill=rand.randint(100,213))
                    radius=max(.6,min(1.,a*.44))*PIX
                    near.ellipse((X-radius,Z-radius,X+radius,Z+radius),fill=180)
                elif name.startswith(('street_lamp','telephone_pole','utility_pole','traffic_light')):
                    h=8.4 if not name.startswith('street_lamp_park') else 3.8
                    canopy.line([(X,Z),(X+SUN_X*h*PIX,Z+SUN_Z*h*PIX)],fill=136,width=1)
                    near.ellipse((X-1,Z-1,X+1,Z+1),fill=145)
                elif name.startswith(('kiosk','bench_','cart_','bin_','planter')):
                    r=PIX*(1.35 if name.startswith('kiosk') else .7)
                    near.ellipse((X-r,Z-r,X+r,Z+r),fill=198)
    if not any(l.getbbox() for l in layers):return False
    light=ImageChops.lighter(layers[0].filter(ImageFilter.GaussianBlur(.92)),
                             layers[2].filter(ImageFilter.GaussianBlur(.57)))
    light=ImageChops.lighter(light,layers[1].filter(ImageFilter.GaussianBlur(1.6)))
    light=light.crop((PAD,PAD,W-PAD,W-PAD))
    light.save(DEST/f'zones/{tx//4}_{tz//4}.webp',quality=78,method=3)
    return True


def simplify(poly):
    # A half metre of error at 200+ m is enough to drop party-wall vertices.
    ring=[(round(x*2),round(z*2)) for x,z in poly]
    while len(ring)>4:
        changed=False
        for i,(x,z) in enumerate(ring):
            x0,z0=ring[i-1];dx,dz=ring[(i+1)%len(ring)]
            dx-=x0;dz-=z0
            if abs((x-x0)*dz-(z-z0)*dx)<=math.hypot(dx,dz):
                ring.pop(i);changed=True;break
        if not changed: break
    return ring


def ground():
    h,arrays=unpack('data/height.gbin')
    s,a=unpack('data/stream/surf.gbin')
    return h,arrays['h'].reshape(h['nz'],h['nx']),s,a['s'].reshape(s['nz'],s['nx'])


def row(tz):
    """One strip of districts. Every worker process reads the city for itself."""
    veg = {q['id']:q for q in read_json('models/veg/manifest.json')}
    h,H,s,S=ground()
    def height(x,z):
        i=round((x-h['x0'])/h['step']);j=round((z-h['z0'])/h['step'])
        return int(round((H[j,i]*h['scale']+h['offset'])*20))
    for tx in range(-32,29,4):
        axis=np.arange(65)*8
        px=((tx*128+axis-h['x0'])/h['step']).astype(int).clip(0,h['nx']-1)
        pz=((tz*128+axis-h['z0'])/h['step']).astype(int).clip(0,h['nz']-1)
        grid=np.round((H[np.ix_(pz,px)]*h['scale']+h['offset'])*20).astype('i2')
        px=((tx*128+axis-s['x0'])/s['step']).astype(int).clip(0,s['nx']-1)
        pz=((tz*128+axis-s['z0'])/s['step']).astype(int).clip(0,s['nz']-1)
        surf=S[np.ix_(pz,px)]
        offsets=[]
        skyline=[]
        for j in range(4):
            for i in range(4):
                offsets.append(len(skyline))
                blds,_=records(tx+i,tz+j)
                for poly,ht,fl,col,lm,door in blds:
                    if lm or ht<2:continue
                    ring=simplify(poly)
                    v,t=door
                    x0,z0=poly[v];x1,z1=poly[(v+1)%len(poly)]
                    y=height(x0+t*(x1-x0),z0+t*(z1-z0))
                    skyline.extend([len(ring),y,round(ht*20),fl,*[round(251*math.sqrt(c)) for c in col]])
                    for p in ring:skyline.extend(p)
        offsets.append(len(skyline))
        shadows=shade(tx,tz,veg)
        save(f'zones/{tx//4}_{tz//4}.gbin',dict(shadows=shadows),h=grid,s=surf,
             offsets=np.asarray(offsets,dtype='u4'),blocks=np.asarray(skyline,dtype='i2'))
    return tz


def districts():
    _,grid=unpack('data/stream/grid.gbin')
    masks=np.zeros(58*42,dtype='u1')
    for i in range(len(masks)):
        key=f'{i%58-29}_{i//58-21}.json'
        masks[i]=int((SRC/'data/bldg'/key).exists())+2*int((SRC/'data/props'/key).exists())
    save('grid.gbin',{},tiles=masks,a=grid['a'])
    (DEST/'zones').mkdir(exist_ok=True)
    with ProcessPoolExecutor(6) as pool:
        for tz in pool.map(row,range(-24,21,4)):
            print('District row',tz,flush=True)
