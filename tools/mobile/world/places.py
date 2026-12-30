"""Repack public model LODs, including their source colours, cutouts and normals."""
from collections import defaultdict
from cards import cards
from patches import cells
from pathlib import Path
import numpy as np
from PIL import Image
from common import DEST, SRC, read_json, unpack, save, texture, albedo
from atlas import SURFACES

TREES = ('ficus tipa molle_costeno ficus_topiary palm_washingtonia palm_phoenix palm_royal '
         'jacaranda ponciana ceibo grevillea eucalyptus olive tecoma cypress araucaria '
         'banana young_tree bougainvillea').split()
FLOWERS = ('hibiscus shrub_a shrub_b hedge agave papyrus geranium_bed flower_patch_a '
           'flower_patch_b salvia_red alternanthera iceplant_mat').split()
HERO = ['ficus','tipa','molle_costeno','ficus_topiary','palm_washingtonia','palm_phoenix']
BIG = ['veg/ficus_far','veg/ficus','veg/molle_costeno','veg/palm_washingtonia_far','props_custom/a_signs']
SMALL = (['veg/'+n+'_far' for n in TREES]+['veg/'+n for n in FLOWERS+HERO]
         +['props_custom/'+n for n in ['a_press','a_street','a_food','a_ads']]
         +['landmarks/'+n for n in ['vitral','signs','mall','mall2','art']])
SMALL = [n for n in SMALL if n not in BIG]
ATLAS = {f'tex/{n}.gtex':(i%4*512,i//4*512,512) for i,n in enumerate(BIG)}
ROOM = [(i*256,j*256,256) for j in range(8) for i in range(8) if i//2+4*(j//2)>=len(BIG)]
assert len(ROOM)>=len(SMALL)+2
ATLAS.update({f'tex/{n}.gtex': ROOM[i] for i,n in enumerate(SMALL)})
WHITE=np.array([ROOM[-1][0]+128,ROOM[-1][1]+128])/2048

# Atlas indices for repeatable finishes. Object and landmark pigments still
# come from the original albedo and vertex colours, including their baked AO.
TILED = {name:i for i,name in enumerate(SURFACES)}
TILED.update(dict(
    t_concrete=21, t_soil=11, t_bark=59, wood_old=28, wood_dark=28, wood_brown=28,
    wood_oak=28, timber=28, wood_floor=17, concrete_smooth=24, marble_white=7,
    asphalt_new=0, sidewalk_slab=3, sidewalk_scored=3, pavers=5, granite_dark=7,
    concrete_board=62, concrete_worn=21, concrete_floor=21, stone_slab=7, dust=12,
    adobe_top=12, adobe_shelf=21, adobe_shelf_b=21, mud_plaster=25, dust_gravel=19,
    roof_clay=23, turf=9, grass_dry=10, plaster=24, plaster_worn=25, render_grey=21,
    corrugated=27, stucco=25, tile_blue=18, tile_white=18, granite=7, cobble=6,
))


def vegetation_atlas():
    atlas=Image.new('RGBA',(2048,2048),'white')
    for name,(x,y,size) in ATLAS.items():
        tile=np.asarray(texture(name,size)).astype(float)
        if name.startswith('tex/veg/'):
            # Preserve the canopy's coverage as its many twig cards minify.
            tile[:,:,:3]*=[1.30,1.42,1.39]
            tile[:,:,2]+=8
            # Keep the copied edge colours in WebKit's premultiplied decoder.
            tile[:,:,3]=np.maximum(12,np.round(tile[:,:,3]/32)*32)
        else: tile[:,:,3]=255
        atlas.paste(Image.fromarray(tile.clip(0,255).astype('u1')),(x,y))
    return atlas


def surface(mat, uv, col, veg=False):
    # Store sqrt(linear RGB) in 8 bits, matching the desktop vertex payload.
    tex=mat.get('set')
    factor=np.array(mat.get('baseColor',[1]*4))[:3]
    color=np.ones((len(col),3)) if veg else col[:,:3]/255.
    name=mat['name']
    layer=0
    if tex in ATLAS:
        x,y,size=ATLAS[tex]
        coords=(uv.clip(0,1)*(size-1)+[x+.5,y+.5])/2048
    else:
        coords=np.broadcast_to(WHITE,(len(col),2))
        factor=factor*albedo(tex)
        slot=TILED.get(Path(tex).stem) if tex else None
        if veg and mat.get('veg')=='bark':
            if tex:
                slot=59
            elif 'core' in name:
                factor=np.array([.111,.235,.04])
                slot=31
        if slot is not None:
            layer=slot+1
            # The object shader recovers signed, repeating UVs only for
            # these slots. The remaining atlas coordinates stay normalized.
            center=np.round((uv.min(axis=0)+uv.max(axis=0))*.5)
            scale=.5 if np.ptp(uv,axis=0).max()>509 else 1.
            coords=(uv-center)*scale/512+.5
    if name.startswith(('glass','em_win')):
        factor=np.array([.08,.155,.183])
    if name.startswith('em_'):
        if name in ('em_green','em_walk'): factor=np.array([.08,1.,.47])
        elif name in ('em_red','em_amber','em_dont'): factor=np.array([.09,.034,.018])
        elif name!='em_win':factor=np.maximum(factor,[.77,.62,.38])
    if name in ('em_warm','em_cool','em_soft','em_glow','globe_pc'): layer=100
    if name=='em_win': layer=101
    if name in ('em_green','em_walk'): layer=102
    if mat.get('veg')=='leaf': layer=103
    ao=(.62+.38*col[:,3:4]/255.)
    color=color*np.sqrt(factor)*ao
    if veg and mat.get('veg')=='bark': color*=1.16
    return color,coords,layer


def props():
    atlas=vegetation_atlas()
    ids=set()
    for f in (SRC/'data/props').glob('[-0-9]*.json'):
        ids.update(read_json(f)['types'])
    packs=defaultdict(list)
    for pack in ['props_custom','props_ph']: # the second: boulders, plinths and garden furniture of the parks
        for item in read_json(f'models/{pack}/manifest.json'):
            if item['id'] in ids:
                packs[item['pack']].append((item['id'],item['model'],-1))
    for n in TREES+FLOWERS:
        packs[f'models/veg/{n}.gmdl'].append((n,n+'_v0',-1))
        if n in HERO: packs[f'models/veg/{n}.gmdl'].append((n+'+',n+'_v0',-3 if n=='ficus_topiary' else -2))
    models={}
    pos=[]; normals=[]; colors=[]; uvs=[]; indices=[]; layers=[]
    nv=ni=0
    for file,items in packs.items():
        m,A=unpack(file)
        mesh={q['name']:q for q in m['models']}
        veg=m.get('veg',False)
        for key,name,level in items:
            q=mesh[name]
            lod=q['lods'][level]
            off=nv;first=ni
            for p in lod['prims']:
                mat=m['materials'][p['mat']]
                n=p['vertexCount']; b=p['baseVertex']; group=slice(b,b+n);i=p['firstIndex']
                P=A['pos'].reshape(-1,3)[group]
                N=A['nrm'].reshape(-1,4)[group,:3].copy()
                U=A['uv'].reshape(-1,2)[group]
                C=A['col'].reshape(-1,4)[group] if 'col' in A else np.full((n,4),255)
                I=A['idx'][i:i+p['indexCount']]
                assert I.max()<n
                color,coords,layer=surface(mat,U,C,veg)
                layers.append(np.full(n,layer,dtype='u1'))
                if mat.get('veg')=='leaf':
                    # Light each branch as part of its canopy, never as a flat sheet.
                    soft=N.astype(float)/127
                    soft[:,1]=.65+.3*soft[:,1]
                    soft[:,0]+=.18*P[:,0]
                    soft[:,2]+=.18*P[:,2]
                    soft/=np.maximum(1.e-6,np.linalg.norm(soft,axis=1)[:,None])
                    N=np.round(soft*127)
                    t=np.clip(P[:,1:2]/max(.2,q['bounds']['max'][1]),0,1)
                    color*=.71+.29*t
                elif layer==60:
                    color*=.74+.26*np.clip(P[:,1:2]/1.24,0,1)
                elif mat['name']=='soil':
                    color*=1.06
                pos.append(P);normals.append(N);colors.append(color);uvs.append(coords)
                indices.append(I+(nv-off))
                nv+=n;ni+=len(I)
            # first vertex, vertices, first index, indices, vegetation, radius, height
            models[key]=[off,nv-off,first,ni-first,int(veg),round(max(q['bounds']['max'][::2]),3),q['bounds']['max'][1]]
    cards(atlas,ROOM[-2],models,pos,normals,colors,uvs,indices,layers)
    atlas.save(DEST/'foliage.webp',quality=84,method=4)
    lite=np.array(atlas.resize((1024,1024),Image.Resampling.LANCZOS))
    lite[:,:,3]=np.clip(np.round(lite[:,:,3]/32)*32,12,255)
    Image.fromarray(lite).save(DEST/'foliage-lite.webp',quality=76,method=4)
    pos=np.vstack(pos)
    assert abs(pos).max()<32
    save('props.gbin',dict(models=models),
         pos=np.round(pos*1024).astype('i2'), nrm=np.vstack(normals).astype('i1'),
         col=np.round(np.vstack(colors)*255).clip(0,255).astype('u1'),
         uv=np.round(np.vstack(uvs)*65535).astype('u2'), idx=np.concatenate(indices).astype('u2'),
         skin=np.concatenate(layers))
    print('Props',len(models), 'models', ni//3,'triangles', (DEST/'props.gbin').stat().st_size,'bytes')


def turn(yaw):
    c,s=np.cos(yaw),np.sin(yaw)
    return np.asarray([[c,0,-s],[0,1,0],[s,0,c]])


def place(lm):
    key=lm['id']
    m,A=unpack(f'data/stream/lm/{key}.gbin')
    groups={}
    for g in m['groups']:
        groups[g['kind']]=g # smallest LOD for each group
    parts=[(groups['main'],0,[0,0,0])]
    if key in ('tunel_acantilado','mercado_central','muelle_trastienda') and 'int' in groups:
        parts.append((groups['int'],0,[0,0,0]))
    for d in lm.get('doors',[]):
        part=groups.get('door:'+str(d.get('model')))
        if part:parts.append((part,d.get('yaw',0),d['pos']))
    pos=[];normal=[];colors=[];uvs=[];indices=[];layers=[];nv=0
    for g,yaw,offset in parts:
        sel=slice(g['v'],g['v']+g['nv'])
        P=(A['pos'].reshape(-1,3)[sel]/65535*g['ext'] + g['min']) @ turn(yaw) + offset
        N=A['nrm'].reshape(-1,3)[sel] @ turn(yaw)
        U=A['uv'].reshape(-1,2)[sel]
        C=A['col'].reshape(-1,4)[sel]
        M=A['mat'][sel]
        I=A['idx'][g['i']:g['i']+g['ni']]
        assert I.max()<len(P)
        color=np.ones((len(P),3))
        uv=np.zeros((len(P),2))
        layer=np.zeros(len(P),dtype='u1')
        for i in np.unique(M):
            mat=lm['materials'][i]
            pick=M==i
            color[pick],uv[pick],layer[pick]=surface(mat,U[pick],C[pick])
        pos.append(P @ turn(lm['yaw'])+lm['pos'])
        normal.append(N @ turn(lm['yaw']))
        colors.append(color);uvs.append(uv);layers.append(layer)
        indices.append(I+nv);nv+=len(P)
    P=np.vstack(pos)
    I=np.concatenate(indices)
    # Quantize within the local bounds, not the full city.
    base=P.min(axis=0)
    span=np.maximum(1e-4,P.max(axis=0)-base)
    box=[*base,*(base+span)]
    save(f'places/{key}.gbin',dict(base=base.tolist(),span=span.tolist()),
         pos=np.round((P-base)*65535/span).astype('u2'),
         nrm=np.round(np.vstack(normal)).clip(-127,127).astype('i1'),
         col=np.round(np.vstack(colors)*255).clip(0,255).astype('u1'),
         uv=np.round(np.vstack(uvs)*65535).astype('u2'),
         skin=np.concatenate(layers),
         idx=I.astype('u2' if nv<65535 else 'u4'))
    return dict(id=key,box=[round(float(k),2) for k in box],span=bool(lm.get('span')),pos=lm['pos'],yaw=lm['yaw'])


def structures():
    meta,_=unpack('data/stream/landmarks.gbin')
    places=[place(lm) for lm in meta['list']]
    skip={v for lm in meta['list'] for v in lm.get('skipDecks',[])}
    decks,A=unpack('data/decks.gbin')
    for d in decks['decks']:
        if d['id'] in skip:continue
        v=d['v0'];i=d['i0'];n=d['vn'];count=d['in']
        save(f"places/{d['id']}.gbin",dict(groups=d['groups'],top=d['top']),
             pos=A['pos'][v*3:(v+n)*3], nrm=A['nrm'][v*4:(v+n)*4],
             idx=A['idx'][i:i+count].astype('u2' if n<65535 else 'u4'))
        places.append(dict(id=d['id'],box=d['box'],deck=d['kind'],span=d['kind']!='tunnel'))
    for key,box,groups,top,pos,nrm,idx in cells(*unpack('data/stream/patch.gbin')):
        save(f'places/{key}.gbin',dict(groups=groups,top=top),pos=pos,nrm=nrm,idx=idx)
        places.append(dict(id=key,box=box,deck='patch',span=False))
    save('places.gbin',dict(places=places))
    print('Places',len(places),'files',sum(p.stat().st_size for p in (DEST/'places').glob('*.gbin')),'bytes')
