"""The phone keeps every person's own skin: python3 -B tools/mobile/models/skin_test.py
Compares what atlas.py makes of each face with the desktop texture it comes from."""
import gzip
import json
from pathlib import Path
import re
import numpy as np
import atlas

HERE = Path(__file__).resolve().parent
names = set(re.findall(r"'((?:[mf]_[a-z]+_\d\d))'", (HERE / 'people.mjs').read_text()
            + (HERE.parent / 'story/character-models.mjs').read_text())) | {'maca', 'teo'}
assert len(names) >= 23, names


def source(rel, key, width):
    buf = gzip.decompress((atlas.SOURCE / rel).read_bytes())
    end = 16 + int.from_bytes(buf[8:12], 'little')
    head = json.loads(buf[16:end])
    info = head['meta']['maps'][key]
    level = head['arrays'][f"{key}.{int(np.log2(info['width'] / width))}"]
    return np.asarray(atlas.Image.frombytes('RGBA', (width, width), buf[end+level['o']:end+level['o']+level['n']], 'bcn', 7))


for name in sorted(names):
    rel = f'tex/chars/{name}_head.gtex'
    made = np.asarray(atlas.surface(rel, 128)).astype(float)
    albedo, orm = source(rel, 'albedo', 128).astype(float), source(rel, 'orm', 64).repeat(2, 0).repeat(2, 1)
    # Open skin only: no crease, no hair, no mouth.
    skin = (orm[:, :, 3] < 8) & (orm[:, :, 0] > 215) & (albedo[:, :, :3].sum(2) > 150)
    assert skin.sum() > 900, name
    light = made[skin][:, :3].sum(1) / albedo[skin][:, :3].sum(1)
    low, mid, high = np.percentile(light, [2, 50, 98])
    print(f'{name:14} {mid:.3f}  {low:.3f} to {high:.3f}')
    assert .95 < mid < 1.01, f'{name}: skin is not as light as on the desktop'
    assert high - low < .12, f'{name}: patches'
print(len(names), 'faces keep their tone')
