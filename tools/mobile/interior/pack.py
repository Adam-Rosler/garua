"""Bake mobile interior props strictly from the sanitized public release.
  tools/.venv/bin/python tools/mobile/interior/pack.py
"""
from collections import defaultdict
from pathlib import Path
import sys
import json
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'world'))
from common import ROOT, read_json, unpack, save, albedo, texture

DEST = ROOT/'public/mobile/interior'
DEST.mkdir(exist_ok=True, parents=True)
# Keep the authored UVs on textured objects and shop products. Small tiled
# materials (metal, plastic etc.) use their public average albedo and baked AO.
SELECT = """
sofa_a sofa_c ph:pillow_a ph:pillow_b armchair_a armchair_b coffee_table_a chair_restaurant
table_restaurant_2 bar_stool bed_double nightstand_a dresser bookshelf_a bookshelf_b
plant_pot_a plant_pot_b plant_pot_c plant_pot_d books_stack bread_basket
coffee_cup cash_register barber_chair ph:vase_ceramic_c ph:vase_ceramic_a ph:cat_figure ph:statue_ray ph:statue_whale
wardrobe tv_flat fridge kitchen_counter kitchen_counter_sink kitchen_wall_cabinet
stove_gas range_hood microwave kettle fruit_bowl office_chair
counter_shop pos_terminal shelf_gondola_food shelf_gondola_drinks
shelf_gondola_pharmacy fridge_display clothes_rack clothes_table book_display
bakery_case chicken_rotisserie coffee_machine coffee_grinder bar_counter bar_shelf
desk_office filing_cabinet printer reception_desk waiting_chairs
water_cooler atm teller_counter medical_cabinet dentist_chair exam_table salon_mirror
treadmill spin_bike bench_press dumbbell_rack locker_row pew altar
pallet_boxes car_lift art_easel arcade_cabinet pool_table luggage_cart
school_desk school_chair chalkboard anticucho_plate picarones_plate coffee_togo fire_hose_cabinet
""".split()
HERO = {'sofa_a','sofa_c','bed_double','bar_shelf','fridge_display','bakery_case','coffee_machine'}
files = defaultdict(list)
for pack in ['props_ph','props_custom']:
    for item in read_json('models/'+pack+'/manifest.json'):
        if item['id'] in SELECT: files[item['pack']].append(item)

atlas = Image.new('RGBA',(2048,2048),'white')
tiles = {}
colors, coords, normals, pos, idx = [], [], [], [], []
sizes = {}
models = {}
nv = ni = 0

def surface(mat, uv, col):
    tex = mat.get('set') or ''
    color = (col[:,:3] / 255) * (.68 + .32 * col[:,3:4] / 255)
    factor = np.array(mat.get('baseColor',[1,1,1,1]))[:3]
    if (tex.startswith('tex/props_ph/') or tex.startswith('tex/props_custom/a_')) and uv.min() > -.12 and uv.max() < 1.14:
        if tex not in tiles:
            index = len(tiles)
            assert index < 63, tex
            tile = texture(tex,256)
            if mat.get('alphaMode') == 'opaque':
                tile = tile.convert('RGB')
            tiles[tex] = (index % 8 * 256,index // 8 * 256)
            atlas.paste(tile, tiles[tex])
        uv = (uv.clip(.005,.995) * 255 + np.array(tiles[tex]) + .5)/2048
    else:
        factor = factor * albedo(tex)
        uv = np.full_like(uv, 1920/2048)
    if mat['name'].startswith('em_'):
        factor = np.maximum(factor, [.95,.78,.55])
    elif mat['name'].startswith('glass'):
        factor = np.array([.20,.40,.44])
    return color * np.sqrt(factor), uv

for file, items in files.items():
    meta, arrays = unpack(file)
    contents = {m['name']:m for m in meta['models']}
    for item in items:
        key = item['id']
        model = contents[item['model']]
        minimum, maximum = (np.array(item[k]) for k in ('min','max'))
        center = (minimum+maximum)/2
        center[1] = minimum[1]
        lods = model['lods']
        budget = 3450 if key in HERO else 1600
        if key in ('fridge','wardrobe','barber_chair'): budget = 4500
        if key in ('school_desk','school_chair','plant_pot_c','coffee_togo','picarones_plate'): budget = 750
        lod = next((q for q in lods if q['tris'] <= budget),lods[-1])
        v0, i0 = nv, ni
        for p in lod['prims']:
            mat = meta['materials'][p['mat']]
            if mat['name'].startswith('glass') and key in ('fridge_display','bakery_case','counter_glass'): continue
            n = p['vertexCount']
            b = p['baseVertex']
            i = p['firstIndex']
            sl = slice(b,b+n)
            # GMDL positions are local to movable partitions. Put the fridge
            # doors, cabinet fronts, barbell etc. back on their original pivots.
            shift = -center
            node_index = p['node']
            while node_index >= 0:
                node = model['nodes'][node_index]
                assert node['r'] == [0,0,0,1] and node['s'] == [1,1,1], (key, node)
                shift = shift + node['t']
                node_index = node['parent']
            P = arrays['pos'].reshape(-1,3)[sl] + shift
            assert np.min(P[:,1]) > -.012, (key, P[:,1].min())
            N = arrays['nrm'].reshape(-1,4)[sl,:3]
            C = arrays['col'].reshape(-1,4)[sl]
            UV = arrays['uv'].reshape(-1,2)[sl]
            I = arrays['idx'][i:i+p['indexCount']]
            assert I.max() < n
            col, uv = surface(mat,UV,C)
            pos.append(P)
            coords.append(uv)
            colors.append(col)
            normals.append(N)
            idx.append(I+(nv-v0))
            nv += n
            ni += len(I)
        name = key.replace('ph:','')
        models[name] = [v0,nv-v0,i0,ni-i0]
        sizes[name] = item['size']
        assert nv-v0 < 65536
        print(name,*item['size'], (ni-i0)//3,sep=' ')

assert len(sizes) == len(SELECT), set(SELECT)-set(sizes)
atlas.save(DEST/'furniture.webp',quality=81,method=5)
positions = np.vstack(pos)
assert np.abs(positions).max() < 8
save(DEST/'furniture.gbin',dict(models=models),
     pos=np.round(positions*4096).astype('i2'), nrm=np.vstack(normals).astype('i1'),
     col=np.round(np.vstack(colors)*255).clip(0,255).astype('u1'),
     uv=np.round(np.vstack(coords)*65535).astype('u2'),idx=np.concatenate(idx).astype('u2'))
source = '// Generated by tools/mobile/interior/pack.py. Local width, height and depth in metres.\n'
source += 'export const sizes = {\n'
for name,size in sorted(sizes.items()):
    source += '  '+name+': '+json.dumps(size)+',\n'
source += '} as const;\n'
(ROOT / 'src/mobile/interior/sizes.ts').write_text(source)
print('atlas tiles',len(tiles),'vertices',nv,'faces',ni//3)
