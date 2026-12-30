"""GBIN container: 'GBIN' u32 ver, u32 jsonLen, u32 0, json (space padded so data starts %16), then 16-byte aligned arrays.
json = {"meta":{...},"arrays":{name:{"t":"f32","o":byteOffsetFromDataStart,"n":elementCount(scalars)}}}
write_gbin(path, meta, {name: np.ndarray}, gz=False)   read_gbin(path) -> (meta, {name: np.ndarray})"""
import json, struct, gzip, os, numpy as np
_T={np.dtype('float32'):'f32',np.dtype('float16'):'f16',np.dtype('int8'):'i8',np.dtype('uint8'):'u8',np.dtype('int16'):'i16',np.dtype('uint16'):'u16',np.dtype('int32'):'i32',np.dtype('uint32'):'u32'}
_R={v:k for k,v in _T.items()}
def write_gbin(path, meta, arrays, gz=False):
    os.makedirs(os.path.dirname(os.path.abspath(path)),exist_ok=True)
    desc={}; off=0; chunks=[]
    for k,a in arrays.items():
        a=np.ascontiguousarray(a)
        if a.dtype not in _T: raise TypeError(f'{k}: {a.dtype} unsupported')
        b=a.tobytes(); desc[k]={'t':_T[a.dtype],'o':off,'n':int(a.size)}; pad=(-len(b))%16; chunks.append(b+b'\0'*pad); off+=len(b)+pad
    j=json.dumps({'meta':meta,'arrays':desc},separators=(',',':'),ensure_ascii=False).encode('utf8'); j+=b' '*((-(16+len(j)))%16)
    data=struct.pack('<4sIII',b'GBIN',1,len(j),0)+j+b''.join(chunks)
    if gz: data=gzip.compress(data,6)
    with open(path,'wb') as f: f.write(data)
    return len(data)

def unsort(data):
    """Decode the release layout used by src/core/unsort.mjs, after gunzip."""
    if data[:4] != b'GBNF':
        return data
    size, length, reserved = struct.unpack_from('<III', data, 4)
    base = 16 + length
    if len(data) != base + size or reserved:
        raise ValueError('Incomplete GBNF container')
    result = bytearray(data[base:])
    previous = 0
    for start, n, stride, word in json.loads(data[16:base]):
        if (word not in (0, 1, 2, 4) or stride <= 0 or n <= 0 or n % stride
                or stride % (word or 1) or start < previous or start+n > size):
            raise ValueError('Invalid GBNF array table')
        previous = start+n
        # One row per byte position on disk, one row per record in memory.
        rows = np.frombuffer(data, dtype='u1', count=n, offset=base+start)
        rows = rows.reshape(stride, n//stride).T.copy()
        if word:
            # Zigzag deltas, followed by unsigned modular sums per field.
            words = rows.view(f'<u{word}')
            delta = (words >> 1) ^ np.negative(words & 1)
            np.cumsum(delta, axis=0, dtype=words.dtype, out=words)
        result[start:previous] = rows.tobytes()
    return bytes(result)

def read_gbin(path):
    d=open(path,'rb').read()
    if d[:2]==b'\x1f\x8b': d=gzip.decompress(d)
    d=unsort(d)
    m,v,n,_=struct.unpack('<4sIII',d[:16]); assert m==b'GBIN',path
    j=json.loads(d[16:16+n]); base=16+n
    return j['meta'],{k:np.frombuffer(d,dtype=_R[s['t']],count=s['n'],offset=base+s['o']) for k,s in j['arrays'].items()}
