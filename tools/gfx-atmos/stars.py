"""Build both GARÚA star tables offline from CC0 Wikidata statements.

    python3 tools/gfx-atmos/stars.py          # Python + NumPy
    python3 tools/gfx-atmos/stars.py --check  # compare to the checked-in GBINs
"""
import argparse
import csv
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools/common'))
from gbin import read_gbin, write_gbin

CATALOGUE = ROOT / 'docs/open/components/sky/stars.csv'
SOURCE = 'Wikidata contributors, CC0 1.0 (docs/open/components/sky/stars.csv)'
# Approximate display colour only where a separate B measurement is missing.
FALLBACK_BV = {'O': -.32, 'B': -.20, 'A': .08, 'F': .40, 'G': .68,
               'K': 1.10, 'M': 1.60, 'C': 1.90, 'S': 1.60, 'W': -.25}


def catalogue():
    rows, names = [], []
    with CATALOGUE.open(encoding='utf-8', newline='') as stream:
        for r in csv.DictReader(stream):
            ra, dec, v = (float(r[k]) for k in ('ra_deg', 'dec_deg', 'v_mag'))
            bv = float(r['b_mag']) - v if r['b_mag'] else FALLBACK_BV.get(r['class'], .4)
            if not (0 <= ra < 360 and -90 <= dec <= 90 and -2 < v <= 6.6 and np.isfinite(bv)):
                raise ValueError(f"Bad photometry or position for {r['item']}")
            rows.append((ra, dec, v, bv))
            if len(names) < 60:
                names.append(r['name'] or r['item'])
    stars = np.asarray(rows, dtype=np.float64)
    if len(rows) < 60 or np.any(np.diff(stars[:, 2]) < 0):
        raise ValueError('Expected a full star list sorted brightest first')
    ra, dec = np.deg2rad(stars[:, :2]).T
    xyz = np.column_stack((np.cos(dec) * np.cos(ra), np.cos(dec) * np.sin(ra), np.sin(dec)))
    return stars, names, xyz.astype(np.float32)


def colours(bv):
    """Approximate linear RGB from colour index, relative to a 6504 K reference."""
    bv = np.clip(bv, -.4, 2)
    temperature = 4600 * (1 / (.92 * bv + 1.7) + 1 / (.92 * bv + .62))
    wavelengths = np.array([612., 549., 465.]) * 1e-9

    def radiance(t):
        return 1 / (wavelengths ** 5 * np.expm1(1.4388e-2 / (wavelengths * t)))

    rgb = (radiance(temperature[:, None]) / radiance(6504.)) ** .85
    return rgb / (rgb @ np.array([.2126, .7152, .0722]))[:, None]


def save(path, meta, arrays, check):
    if check:
        m, a = read_gbin(path)
        if m != meta or a.keys() != arrays.keys():
            raise ValueError(f'{path} metadata or fields have changed')
        for key, data in arrays.items():
            if a[key].dtype != data.dtype or not np.array_equal(a[key], data.ravel()):
                raise ValueError(f'{path} differs in {key}')
    else:
        # Readers must see either the old file or the complete replacement.
        path.parent.mkdir(parents=True, exist_ok=True)
        with TemporaryDirectory(dir=path.parent) as stage:
            temp = Path(stage) / path.name
            write_gbin(temp, meta, arrays)
            temp.replace(path)
    print(f"{path.name} ({path.parent.name})  {meta['count']} stars  {path.stat().st_size} bytes")


def build_atmos(check=False):
    stars, _, xyz = catalogue()
    n = int(np.searchsorted(stars[:, 2], 5.6, side='right'))
    # The GPU packs magnitude and colour in one float, so leave B-V unencoded here.
    save(ROOT / 'public/tex/atmos/stars.gbin',
         {'kind': 'stars', 'count': n, 'source': SOURCE},
         {'star': np.column_stack((xyz[:n], stars[:n, 2])).astype(np.float32),
          'bv': stars[:n, 3].astype(np.float32)}, check)


def build_env(check=False):
    stars, names, xyz = catalogue()
    rgb = colours(stars[:, 3])
    rgba = np.full((len(xyz), 4), 255, dtype=np.uint8)
    rgba[:, :3] = np.floor(255 * rgb / rgb.max(axis=1, keepdims=True) + .5).astype(np.uint8)
    meta = {'kind': 'stars', 'name': 'stars', 'count': len(stars), 'source': SOURCE,
            'frame': 'equatorial J2000: x = vernal equinox (RA 0h, Dec 0), y = RA 6h, z = north celestial pole',
            'sorted': 'brightest first', 'illuminance': 'E = 10^(-0.4*(mag+13.98)) lux (outside the atmosphere)',
            'names': names,
            'arrays': 'dir f32x3 unit vector; mag f32 visual magnitude; rgba u8x4 linear colour with max channel 1 (a unused = 255)'}
    save(ROOT / 'public/tex/env/stars.gbin', meta,
         {'dir': xyz, 'mag': stars[:, 2].astype(np.float32), 'rgba': rgba}, check)
    return stars, xyz, rgb  # Also used by the southern sky preview in env.py.


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='check for drift without writing')
    args = parser.parse_args()
    build_atmos(args.check)
    build_env(args.check)
