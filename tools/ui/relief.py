"""Relief for the interface map: public/data/ui/relief.webp (hill shade, 128 = flat, 4 m per pixel) and public/data/ui/sea.json (depth contours, soundings).
Input: public/data/height.gbin, public/data/map.json (sea polygon). Run again when the ground data changes: tools/.venv/bin/python tools/ui/relief.py"""
import sys, os, json, numpy as np
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); sys.path.insert(0, R + '/tools/common')
import gbin
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom
from skimage.measure import find_contours, approximate_polygon
from shapely.geometry import Polygon, Point
from shapely.prepared import prep
m, a = gbin.read_gbin(R + '/public/data/height.gbin'); H = a['h'].reshape(m['nz'], m['nx']).astype(np.float32) * m['scale'] + m['offset']; M = json.load(open(R + '/public/data/map.json')); X0, Z0, X1, Z1 = M['box']
st = 4.0; xs = np.arange(X0, X1, st) + st / 2; zs = np.arange(Z0, Z1, st) + st / 2
from scipy.ndimage import map_coordinates
def sample(f, x, z): X, Z = np.meshgrid((x - m['x0']) / m['step'], (z - m['z0']) / m['step']); return map_coordinates(f, [Z, X], order=1, mode='nearest')
h = sample(gaussian_filter(H, 1.0), xs, zs); gz, gx = np.gradient(h, st); sl = np.hypot(gx, gz)
def shade(az, alt, k): l = np.array([np.sin(az) * np.cos(alt), np.sin(alt), -np.cos(az) * np.cos(alt)]); n = np.stack([-gx * k, np.ones_like(gx), -gz * k], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return n @ l
flat = np.sin(np.radians(42)); s = .65 * shade(np.radians(315), np.radians(42), 1.5) + .35 * shade(np.radians(20), np.radians(42), 1.5); v = (s - flat) / flat; v = np.sign(v) * np.abs(v) ** .85
soft = shade(np.radians(315), np.radians(42), 9) ; soft = gaussian_filter((soft - flat) / flat, 2) * .22 * (sl < .12)      # makes the gentle fan of the plateau readable
out = np.clip(128 + 96 * np.tanh(v * 1.35) + soft * 127, 0, 255).astype(np.uint8); os.makedirs(R + '/public/data/ui', exist_ok=True); Image.fromarray(out).save(R + '/public/data/ui/relief.webp', quality=82, method=6)
# sea
sea = [Polygon(np.reshape(r, (-1, 2))) for r in M['sea']]; S = max(sea, key=lambda p: p.area).buffer(0); P = prep(S.buffer(-14)); c8 = 8.0; xs8 = np.arange(X0, X1, c8); zs8 = np.arange(Z0, Z1, c8); D = gaussian_filter(sample(gaussian_filter(H, 3), xs8, zs8), 2.5); lines = []
for lv in (-2, -5, -9, -13):
    for c in find_contours(D, lv):
        if len(c) < 14: continue
        q = approximate_polygon(c, .55); pts = [(X0 + p[1] * c8, Z0 + p[0] * c8) for p in q]; run = []
        for p in pts + [None]:
            if p is not None and P.contains(Point(p)): run.append(p); continue
            if len(run) > 5: lines.append({'d': -lv, 'p': [round(float(v), 1) for q2 in run for v in q2]})
            run = []
snd = []
rng = np.random.default_rng(12)
for i, z in enumerate(np.arange(Z0 + 120, Z1, 235)):
    for x in np.arange(X0 + 90 + (i % 2) * 150, X1, 300):
        px, pz = x + rng.uniform(-60, 60), z + rng.uniform(-50, 50)
        if P.contains(Point(px, pz)):
            d = -float(sample(H, np.array([px]), np.array([pz]))[0, 0])
            if d > .6 and (d < 13.4 or rng.random() < .3): snd.append([round(px), round(pz), round(d, 1)])
json.dump({'contours': lines, 'soundings': snd}, open(R + '/public/data/ui/sea.json', 'w'), separators=(',', ':')); print(out.shape, os.path.getsize(R + '/public/data/ui/relief.webp') // 1024, 'KB', len(lines), 'contours', len(snd), 'soundings', os.path.getsize(R + '/public/data/ui/sea.json') // 1024, 'KB')
if len(sys.argv) > 1: Image.fromarray(out).save(sys.argv[1])
