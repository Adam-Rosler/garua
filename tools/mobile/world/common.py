"""Public release GBIN / split BC7 readers. Nothing in this bake reads source artwork."""
from pathlib import Path
from functools import lru_cache
import json, struct, gzip, os
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
import sys
sys.path.insert(0, str(ROOT / 'tools' / 'common'))
from gbin import unsort

SRC = Path(os.environ.get('GARUA_PAGES_BASE', ROOT / 'public')).resolve()
if not (SRC / 'data/city/city-0.gbin').is_file():
    raise ValueError(f'Use a verified Pages export for the mobile world: {SRC}')
DEST = ROOT / 'public' / 'mobile' / 'world'
TYPES = {'f32':'<f4', 'u8':'u1', 'i8':'i1', 'u16':'<u2', 'i16':'<i2', 'u32':'<u4'}
TAG = {np.dtype(v):k for k,v in TYPES.items()}


def read_json(name):
    return json.loads((SRC/name).read_bytes())


def unpack(name, mips=0):
    source = SRC/name
    data = source.read_bytes()
    if data[:2] == b'\x1f\x8b':
        data = gzip.decompress(data)
    data = unsort(data)
    magic, _, size, _ = struct.unpack_from('<4I', data)
    assert magic == 0x4e494247
    header = json.loads(data[16:16+size])
    for n in [256, 512, 1024, 2048]:
        seg = source.with_suffix(f'.gtex.{n}.mip')
        if n <= mips and seg.exists():
            payload = seg.read_bytes()
            data += gzip.decompress(payload) if payload[:2] == bytes((31,139)) else payload
    arrays = {k: np.frombuffer(data, offset=16+size+d['o'], count=d['n'], dtype=TYPES[d['t']])
              for k,d in header['arrays'].items() if 16+size+d['o'] < len(data)}
    return header['meta'], arrays


def save(name, meta, **arrays):
    desc = {}
    content = bytearray()
    for key, value in arrays.items():
        content.extend(b'\x00' * (-len(content) % 4))
        desc[key] = {'t':TAG[value.dtype], 'o':len(content), 'n':value.size}
        content.extend(value.tobytes())
    header = json.dumps(dict(meta=meta, arrays=desc), separators=(',',':'), ensure_ascii=False).encode()
    header += b' ' * (-len(header) % 4)
    payload = struct.pack('<4I', 0x4e494247,1,len(header),0) + header + content
    path = DEST/name
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_bytes(gzip.compress(payload, compresslevel=8, mtime=0))


@lru_cache(None)
def texture(name, size):
    m, arrays = unpack(name, size)
    info = m['maps']['albedo']
    mips = sorted(int(k[7:]) for k in arrays if k.startswith('albedo.'))
    # The website splits off the large levels, the game's own files hold them all: take the same level from both.
    mip = next((i for i in mips if max(info['width'], info['height']) >> i <= size), mips[-1])
    w, h = max(1, info['width'] >> mip), max(1, info['height'] >> mip)
    raw = arrays[f'albedo.{mip}']
    assert info['format'].startswith('bc7'), (name,info)
    im = Image.frombytes('RGBA',(w,h),raw,'bcn',7)
    return im if (w,h)==(size,size) else im.resize((size,size),Image.Resampling.LANCZOS)


@lru_cache(None)
def albedo(name):
    if not name or not (SRC/name).exists():
        return np.ones(3)
    m,_ = unpack(name)
    return np.asarray(m.get('avgAlbedo',[.7,.7,.7]))[:3]
