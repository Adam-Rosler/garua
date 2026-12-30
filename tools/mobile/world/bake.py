#!/usr/bin/env python3
"""Run with Python 3.10+, NumPy and Pillow (BC7 & WebP support).
Input is the sanitized public release only.
Output is public/mobile/world, copied into the distribution alongside data/.
"""
import json, subprocess, sys
from pathlib import Path
from common import DEST, SRC, save, unpack
from atlas import finishes
from places import props, structures
from districts import districts


def furniture():
    meta, arrays = unpack(DEST / 'props.gbin')
    script = Path(__file__).with_name('prop-floors.mjs')
    result = subprocess.run(['node', script, SRC], input=json.dumps(meta['models']),
                            stdout=subprocess.PIPE, text=True, check=True)
    meta['placements'] = json.loads(result.stdout)
    save('props.gbin', meta, **arrays)


def build():
    if not (SRC/'data/ground/-2_-1.gbin').is_file():
        raise SystemExit('Sanitized release missing at public')
    DEST.mkdir(parents=True,exist_ok=True)
    parts = set(sys.argv[1:]) or {'atlas','props','places','districts'}
    if 'atlas' in parts: finishes()
    if 'props' in parts:
        props()
        furniture()
    if 'places' in parts: structures()
    if 'districts' in parts: districts()
    print('Mobile world %.2f MiB' % (sum(p.stat().st_size for p in DEST.rglob('*') if p.is_file())/2**20))


if __name__ == '__main__':
    build()
