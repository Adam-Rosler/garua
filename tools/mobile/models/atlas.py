"""Transcode only the selected shipped characters' BC7 mip levels into one WebP."""
import gzip
import json
import math
from pathlib import Path
import struct
import sys

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
SOURCE = ROOT / 'public'
OUTPUT = ROOT / 'public/mobile/models/people.webp'


def surface(rel, target, *, regions=False, skin_tint=None):
    """The Pages texture preview and its .mip siblings share a single offset table."""
    path = SOURCE / rel
    buf = gzip.decompress(path.read_bytes())
    header_size = 16 + struct.unpack_from('<I', buf, 8)[0]
    header = json.loads(buf[16:header_size])
    size = 128
    while size < target:
        size *= 2
        buf += gzip.decompress(Path(f'{path}.{size}.mip').read_bytes())

    def get(key, width):
        info = header['meta']['maps'][key]
        assert info['format'].startswith('bc7') and info['width'] == info['height']
        level = int(math.log2(info['width'] / width))
        arr = header['arrays'][f'{key}.{level}']
        start = header_size + arr['o']
        return Image.frombytes('RGBA', (width, width), buf[start:start+arr['n']], 'bcn', 7)

    if regions:
        # The creator needs only the single byte of region data, at half
        # resolution. Discard the material channels as soon as BC7 is read.
        return np.asarray(get('orm', size // 2))[:, :, 3]
    base = np.asarray(get('albedo', size))
    if rel.startswith('tex/vehicles/') or '_eye_' in rel:
        return Image.fromarray(base)
    # Alpha holds a region number, 0 on skin. Resizing RGBA as one picture
    # premultiplies by it and loses the occlusion there: dark skin with pale
    # blocks. The number itself must not blend: between skin and hair lies cloth.
    orm = np.dstack([np.asarray(c.resize((size, size), Image.Resampling.NEAREST if k == 3 else Image.Resampling.BILINEAR))
                     for k, c in enumerate(get('orm', size // 2).split())])
    # Keep ambient occlusion around seams and features even with a single texture fetch.
    ao = .37 + .63 * (orm[:, :, 0:1].astype(np.float32) / 255)
    rgb = base[:, :, :3] * np.sqrt(ao)
    # Skin uses the desktop game's slightly lower saturation in the warm daylight.
    skin = orm[:, :, 3:4] < 28
    luma = np.sum(rgb * np.array([.2126, .7152, .0722], np.float32), axis=2, keepdims=True)
    rgb += (luma - rgb) * skin * .16
    if skin_tint:
        # The cast's own tone, a linear factor as on the desktop.
        rgb = np.where(skin, rgb * np.power(np.array(skin_tint, np.float32), 1 / 2.2), rgb)
    if '/animals/' in rel:
        alpha = np.full((size, size), 255)
    elif rel.endswith('_hair.gtex'):
        alpha = np.round(base[:, :, 3] * (7/255)) * (255/7)
    else:
        # Store one cloth mask in otherwise unused opacity. Hair cards use true coverage.
        alpha = np.where((orm[:, :, 3] > 42) & (orm[:, :, 3] < 87), 120, 255)
    return Image.fromarray(np.dstack((rgb, alpha)).clip(0, 255).astype(np.uint8))


def costume():
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'story'))
    import jose
    return jose


def build(layout):
    atlas = Image.new('RGBA', tuple(layout['size']))
    occupied = np.zeros(layout['size'][::-1], dtype=bool)
    for part in layout['tiles']:
        x, y, w = part['rect']
        style = part.get('style')
        if style == 'strands':
            tile = costume().strands(w)
        else:
            source = surface(part['src'], w, skin_tint=part.get('skin'))
            tile = source.resize((w, w), Image.Resampling.LANCZOS)
        if style == 'check':
            tile = costume().check(tile)
        # Duplicate texels at chart boundaries so mipmapping doesn't pull in a neighbour.
        pad = part['pad']
        slot = occupied[y-pad:y+w+pad, x-pad:x+w+pad]
        assert not slot.any(), 'Overlapping atlas slot for ' + part.get('src', style)
        slot[:] = True
        atlas.paste(Image.fromarray(np.pad(np.asarray(tile),
                    ((pad, pad), (pad, pad), (0, 0)), mode='edge')), (x-pad, y-pad))
    atlas.save(sys.stdout.buffer if '--stdout' in sys.argv else OUTPUT,
               'WEBP', quality=88, method=6, exact=True)


if __name__ == '__main__':
    build(json.load(sys.stdin))
