"""Pack story props from published GMDLs and give small clues readable silhouettes."""
from pathlib import Path
import math
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'world'))
from common import ROOT, read_json, unpack, albedo, texture, save
from PIL import Image
import numpy as np

OUT = ROOT / 'public/mobile/story'
OUT.mkdir(parents=True, exist_ok=True)
atlas = Image.new('RGB', (1024, 1024), 'white')
tiles = {}
catalogue = {v['id']: v for category in ('props_custom', 'props_ph')
             for v in read_json('models/'+category+'/manifest.json')}
models, data = {}, {k: [] for k in ['p', 'n', 'uv', 'rgb', 'idx', 'fx']}
verts = indices = start = first = 0
WHITE = np.array([.98, .98])


def chart(name, uv):
    # Only the small objects that players can pick up need printed detail.
    if not name:
        return WHITE, np.ones(3)
    # The cart sign and the paraglider are small islands of a much larger
    # sheet. Crop them before making mipmaps to keep the lettering sharp.
    if name.endswith(('a_stick.gtex', 'a_street.gtex')):
        lo, hi = uv.min(0), uv.max(0)
        uv = (uv-lo)/np.maximum(hi-lo,.00001)
        size = 1024
        box = tuple(np.rint(np.r_[lo,hi]*size).astype(int))
    else:
        size, box = 128, (0,0,128,128)
    if uv.min() < -.03 or uv.max() > 1.04:
        if '/props_ph/' in name and np.ptp(uv,axis=0).max() < 2.05:
            uv = np.where((uv<-.03)|(uv>1.03), uv%1, uv)
        else:
            return WHITE, albedo(name)
    if name not in tiles:
        assert len(tiles) < 61
        x, y = len(tiles) % 8 * 128, len(tiles) // 8 * 128
        tile = texture(name, size).crop(box).convert('RGB').resize((124, 124), Image.Resampling.LANCZOS)
        atlas.paste(Image.fromarray(np.pad(np.asarray(tile), ((2, 2), (2, 2), (0, 0)), mode='edge')), (x, y))
        tiles[name] = np.array([x, y])
    return (tiles[name] + 2.5 + uv.clip(0, 1) * 123) / 1024, np.ones(3)


def mesh(pos, normals, idx, color, uv=WHITE, effect=0):
    global verts, indices
    n = len(pos)
    data['p'].append(np.asarray(pos))
    data['n'].append(np.asarray(normals))
    data['idx'].append(np.asarray(idx).reshape(-1) + (verts - start))
    data['rgb'].append(np.broadcast_to(color, (n, 3)))
    data['uv'].append(np.broadcast_to(uv, (n, 2)))
    data['fx'].append(np.full(n, effect))
    verts += n
    indices += np.size(idx)


def finish(name, width, depth, drape=False):
    global start, first
    models[name] = [start, verts-start, first, indices-first, width, depth, int(drape)]
    start, first = verts, indices


def yaw_matrix(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def model(name, pos=(0, 0, 0), yaw=0, scale=1, lod=1, tint=(1, 1, 1)):
    entry = catalogue[name]
    g, a = unpack(entry['pack'])
    obj = next(m for m in g['models'] if m['name'] == entry['model'])
    rot = yaw_matrix(yaw)
    for part in obj['lods'][lod]['prims']:
        v, count = part['baseVertex'], part['vertexCount']
        # Shipped PH models share vertices between material ranges.
        # Remap only the referenced vertices to avoid sampling an adjoining
        # material's UVs and duplicating the rest in the mobile stream.
        at = part['firstIndex']
        used, idx = np.unique(a['idx'][at:at+part['indexCount']], return_inverse=True)
        sl = v + used
        count = len(used)
        offset = obj['nodes'][part['node']]['t']
        p = a['pos'].reshape(-1, 3)[sl] + offset
        n = a['nrm'].reshape(-1, 4)[sl, :3] / 127.
        col = a['col'].reshape(-1, 4)[sl] / 255. if 'col' in a else np.ones((count, 4))
        m = g['materials'][part['mat']]
        uv, paint = chart(None if m['name']=='a_games' else m.get('set'), a['uv'].reshape(-1, 2)[sl])
        if m['name'] == 'fruta' and name.endswith('avocados'):
            paint = [.85, 2.42, 1.02]
        if m['name'].startswith('glass'):
            paint = [.14, .28, .32]
        color = (col[:, :3] * (.64 + .36 * col[:, 3:])) ** 2 * paint
        color *= np.asarray(m.get('baseColor', [1, 1, 1]))[:3] * tint
        fx = 0
        if name == 'paraglider_canopy':
            # Lay the full spread wing and its lines along the beach. The
            # mobile player samples the sand under every point of the fabric.
            x, y, z = p.T
            p = np.column_stack((x*.84, .06 + (1-z)*.17 + .095*np.sin(6*x), y*.78-3.55))
            n = np.column_stack((n[:, 0], -n[:, 2], n[:, 1]))
            if m['name'] == 'a_games':
                # Red and white panels match the distress bulletin.
                # Sample along the span to keep stripes crisp on the reduced LOD.
                t = np.linspace(-5, 5, 256)
                band = (np.abs(t)>1.57)&(np.abs(t)<2.59)
                panel = np.where(band[:,None], [244, 242, 229], [234, 39, 28])
                seam = np.where(np.cos(25*t)>.94, .84, 1)
                strip = np.round(panel*seam[:,None]).astype('u1')
                atlas.paste(Image.fromarray(np.repeat(strip[None,:,:],64,0)),(640,918))
                uv = np.column_stack((640.5+(x+5)*25.5, np.full(len(x),950)))/1024
                color = (.89+.1*np.cos(x[:,None]*26)) * col[:,3:]
            fx = 2
        mesh((p*scale)@rot.T+pos, n@rot.T, idx, color, uv, fx)


# Small mission items use the same proportions and colours as the desktop
# game. Bake them alongside the GMDLs so a scene needs a single draw.
def revolved(profile, center, color, segments=16, squeeze=1, axis=(0, 1, 0), fx=0):
    up = np.array(axis, float)
    up /= np.linalg.norm(up)
    right = np.cross(up, [0, 0, 1] if abs(up[2]) < .94 else [0, 1, 0])
    right /= np.linalg.norm(right)
    front = np.cross(right, up)
    p, n, idx = [], [], []
    for i, (rad, h) in enumerate(profile):
        dr, dy = np.subtract(profile[min(i+1, len(profile)-1)], profile[max(i-1, 0)])
        for j in range(segments):
            a = math.tau*j/segments
            s, c = math.sin(a), math.cos(a)
            p.append(center + h*up + rad*(right*c + front*s*squeeze))
            w = dy*(right*c + front*s/squeeze) - dr*up
            n.append(w / max(.00001, np.linalg.norm(w)))
            if i:
                u = (i-1)*segments + j
                v = (i-1)*segments + (j+1) % segments
                idx.extend([u, u+segments, v, v, u+segments, v+segments])
    mesh(p, n, idx, color, effect=fx)


def rod(a, b, r, color, sides=10, fx=0):
    axis = np.subtract(b, a)
    h = np.linalg.norm(axis)
    revolved([(0, 0), (r, 0), (r, h*.08), (r, h*.92), (r, h), (0, h)], a, color, sides, axis=axis, fx=fx)


def slab(center, size, color, yaw=0, fx=0):
    p, n, idx = [], [], []
    for axis in range(3):
        for sign in [-1, 1]:
            v = len(p)
            for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]:
                p.append(np.roll([sign, i, sign*j], axis) * size * .5)
                n.append(np.roll([sign, 0, 0], axis))
            idx.extend([v, v+1, v+2, v, v+2, v+3])
    rot = yaw_matrix(yaw)
    mesh(np.array(p)@rot.T+center, np.array(n)@rot.T, idx, color, effect=fx)


black = [.018, .023, .026]
steel = [.34, .37, .39]
red = [.82, .035, .019]
yellow = [.95, .54, .018]
blue = [.022, .155, .43]
model('cart_emoliente')
finish('cart', 2.5, 1.9)
model('paraglider_canopy')
finish('wing', 0, 0, True)
model('paraglider_harness_pack')
finish('pack', .95, .88)
model('ph:floodlight_tripod', lod=2)
finish('light', 1.36, 1.72)

# Helmet shell, edge, roll cage and chin strap.
revolved([(.136*math.cos(a), .039+.14*math.sin(a)) for a in np.linspace(-.12, math.pi/2, 10)],
         (0, 0, 0), red, 28, 1.2)
revolved([(.118, .006), (.136, .012), (.139, .025), (.134, .033)], (0, 0, 0), black, 28, 1.2)
for side in [-1, 1]:
    rod((side*.12, .03, .02), (side*.087, .024, .18), .009, black)
    rod((side*.087, .024, .18), (0, .017, .184), .009, black)
    rod((side*.134, .045, 0), (side*.139, .045, 0), .012, steel)
finish('helmet', .62, .71)
for k in range(7):
    x, z = .098*(-1)**k, k*.48 - 1.44
    for i in range(7):
        if i == 2:
            continue
        slab((x, .024, z + (i-3)*.043), (.08 if i < 3 or i == 6 else .109, .009, .035), [.125, .086, .06], .16*(-1)**k)
finish('prints', 0, 0, True)
model('ph:table_rustic', lod=0)
model('ph:boots', (.66, .767, -.13), .54)
model('ph:clipboard', (-.44, .767, .04), -.3)
model('camera_dslr', (.34, .767, .12), .16, 1.3, 2)
slab((-.05, .788, .15), (.14, .044, .206), black)
slab((-.05, .812, .17), (.107, .009, .108), [.058, .52, .44], fx=1)
for x in [-.086, -.05, -.014]:
    rod((x, .80, .089), (x, .82, .089), .012, yellow)
finish('evidence', 2.9, 1.67)
model('gas_cylinder', scale=1.18)
finish('cylinder', .78, .78)
model('suitcase', (-.42, 0, 0), -.85)
model('ph:crate_equipment', (.19, 0, .07))
model('ph:notebook_open', (.08, .303, .02), -.1, 1.3)
model('camera_dslr', (.48, .303, .13), .24, 1.14, 2)
finish('luggage', 2.2, 1.2)
model('ph:crate_equipment_open')
slab((0,.161,.175),(.712,.085,.38),[.113,.09,.063])
for i in range(7):
    model('ph:stone_smooth', (-.26+(i%4)*.17, .196, (i//4)*.135+.089), i*1.3, 1.34, 2)
finish('samples', 1.58, 1.2)
model('ph:hand_truck')
model('ph:crate_onions', (.12, .06, .21), 0, 1, 2)
model('ph:crate_avocados', (.15, .35, .21))
model('ph:crate_avocados', (-.49, 0, .21), -.5)
finish('produce', 2.28, 1.72)
model('ph:generator', lod=2)
finish('generator', 1.71, 1.1)
model('ph:table_rustic', lod=0)
model('ph:radio_military', (.52, .765, 0), -.28)
model('laptop', (-.51, .767, -.08), .15, 1.19, 2)
model('ph:clipboard', (-.2, .767, .08), -.44)
rod((0, .77, 0), (0, .802, 0), .091, black, 16)
rod((0, .795, 0), (0, 1.2, -.083), .016, steel)
rod((0, 1.2, -.083), (0, 1.19, .179), .025, black)
rod((0, 1.14, .18), (0, 1.235, .18), .037, black)
revolved([(.036, 0), (.061, .018), (.064, .063), (.052, .087), (.02, .098), (0, .099)],
         (0, 1.205, .18), yellow)
finish('studio', 2.95, 1.55)
model('ph:pipe_valves')
finish('valves', 1.5, .91)
slab((0, .06, 0), (1.28, .12, .62), black)
for x in [-.35, .27]:
    slab((x, .188, 0), (.23, .18, .26), steel)
rod((-.62, .354, 0), (.26, .354, 0), .226, blue, 20)
rod((.16, .354, 0), (.43, .354, 0), .299, blue, 24)
rod((.43, .354, 0), (.71, .354, 0), .096, steel, 16)
rod((.67, .354, 0), (.71, .354, 0), .145, blue, 16)
rod((.29, .47, 0), (.29, .815, 0), .095, steel, 16)
rod((.29, .78, 0), (.29, .82, 0), .141, blue, 16)
for i in range(8):
    x = -.58 + i*.08
    rod((x, .354, 0), (x+.018, .354, 0), .24, blue, 16)
finish('pump', 2.0, 1.26)
slab((0, .45, 0), (1.23, .90, .51), [.13, .17, .165])
slab((0, .97, -.191), (1.26, .49, .13), black)
slab((0, .903, .04), (1.25, .055, .42), black)
for i in range(20):
    for j in range(2):
        x, y = i*.057-.542, .994 + j*.1
        rod((x, y, -.15), (x, y, -.11), .019, red if j else yellow, 6, 1)
for x in [-.53, -.32, -.11, .1]:
    rod((x, .935, .048), (x, .94, .048), .061, steel)
    rod((x, .94, .048), (x, .98, .048), .041, black)
rod((.418, .93, .038), (.418, .978, .038), .102, red, 16)
for x in [-.3, .3]:
    slab((x,.49,.258),(.57,.71,.015),[.08,.11,.106])
    for row in range(7):
        slab((x,.58+.031*row,.273),(.36,.016,.026),black)
    for i in [-1,1]:
        rod((x+i*.23, .192, .254), (x+i*.23, .192, .275), .015, steel, 6)
slab((0,.043,.258),(1.24,.086,.038),black)
finish('console', 2.17, 1.2)
model('ph:crate_equipment')
model('ph:megaphone', (0, .301, .02), .2, 1.05, 2)
finish('speaker', 1.5, 1.14)

packed = {k: np.concatenate(arr) for k, arr in data.items()}
assert np.max(np.abs(packed['p'])) < 7.99
assert all(v[1] < 65536 for v in models.values())
save(OUT / 'evidence.gbin', {'models': models},
     p=np.round(packed['p'] * 4096).astype('<i2'),
     n=np.round(packed['n'].clip(-1, 1) * 127).astype('i1'),
     idx=packed['idx'].astype('<u2'),
     uv=np.round(packed['uv'] * 65535).astype('<u2'),
     rgb=np.round(packed['rgb'].clip(0, 1) * 255).astype('u1'),
     fx=packed['fx'].astype('u1'))
atlas.save(OUT / 'evidence.webp', 'WEBP', quality=88, method=6)
print(len(models), 'objects,', indices//3, 'triangles,', sum(f.stat().st_size for f in OUT.glob('evidence.*')), 'bytes')
