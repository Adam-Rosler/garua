// A reversible, fixed-topology edit on one rigid model and level of detail.
// GMDL indices are local to each primitive, just as in src/gfx/scene.ts.
// No external references or material libraries are loaded.
import { check, limits, record, uint, utf8 } from './format.mjs';

const maxVertices = 160000, maxFaces = 180000;
const validName = name => typeof name === 'string' && /^[\w-]{1,64}$/.test(name);
const vector = (a, b) => Array.isArray(a) && a.length === b.length && b.every((v, i) => v === a[i]);
function rigid(model) {
  const n = model?.nodes?.[0];
  return model?.nodes?.length === 1 && n?.parent === -1 &&
    vector(n.t, [0, 0, 0]) && vector(n.r, [0, 0, 0, 1]) && vector(n.s, [1, 1, 1]);
}

export function models(doc) {
  const m = doc.meta;
  if (m.kind === 'chess' && record(m.pieces)) return Object.keys(m.pieces).filter(validName).map(name => ({ name, levels: 1 }));
  if (m.kind !== 'gmdl' || !Array.isArray(m.models) || Object.keys(doc.arrays).some(k => !['pos', 'nrm', 'uv', 'idx', 'col'].includes(k))) return [];
  return m.models.filter(v => rigid(v) && validName(v.name) && Array.isArray(v.lods))
    .map(({ name, lods }) => ({ name, levels: lods.length }));
}

function view(doc, { name, lod }) {
  const { meta, blocks, arrays } = doc;
  check(validName(name) && uint(lod, 31), 'Invalid model or level of detail');
  const matches = models(doc).filter(x => x.name === name);
  check(matches.length === 1 && lod < matches[0].levels, 'Expected one rigid model and a valid zero-based LOD. See inspect');
  const chess = meta.kind === 'chess', prefix = chess ? name + '_' : '';
  const array = (key, type, count) => {
    const d = arrays[prefix + key];
    check(d?.t === type && (count == null || count === d.n), 'Invalid mesh array ' + key);
    return blocks.get(prefix + key);
  };
  const pos = array('pos', 'f32'), idx = array('idx', chess ? 'u16' : 'u32');
  const nv = pos.length / 12, ni = idx.length / (chess ? 2 : 4);
  check(uint(nv, limits.file / 12), 'Invalid position count');
  const uv = array('uv', 'f32', nv * 2);
  const nrm = array('nrm', chess ? 'f32' : 'i8', nv * (chess ? 3 : 4));
  if (!chess && arrays.col) array('col', 'u8', nv * 4);

  let groups, bounds, ranges;
  if (chess) {
    check(lod === 0 && nv <= 65535 && ni % 3 === 0, 'Invalid chess mesh');
    bounds = meta.pieces[name];
    groups = ranges = [{ baseVertex: 0, vertexCount: nv, firstIndex: 0, indexCount: ni, mat: 0 }];
  } else {
    const selected = meta.models.find(m => m?.name === name);
    check(rigid(selected) && Array.isArray(meta.materials), 'Unsupported model transform');
    bounds = selected.bounds;
    ranges = [];
    const spans = [];
    for (const model of meta.models) {
      check(Array.isArray(model?.lods) && model.lods.length <= 32, 'Invalid LODs');
      for (const level of model.lods) {
        check(Array.isArray(level?.prims), 'Invalid primitives');
        for (const p of level.prims) {
          check(spans.length < 32768 && uint(p?.baseVertex, nv) && p.vertexCount > 0 &&
            uint(p.vertexCount, nv - p.baseVertex), 'Invalid primitive vertex range');
          spans.push(p);
          if (model === selected) ranges.push(p);
        }
      }
    }
    spans.sort((a, b) => a.baseVertex - b.baseVertex);
    let next = 0;
    for (const p of spans) {
      check(p.baseVertex >= next, 'This pack shares vertices between primitives');
      next = p.baseVertex + p.vertexCount;
    }
    groups = selected.lods[lod].prims;
    for (const p of groups) check(p.node === 0 && uint(p.mat, meta.materials.length - 1) &&
      uint(p.firstIndex, ni) && uint(p.indexCount, ni - p.firstIndex) && p.indexCount > 0 && p.indexCount % 3 === 0,
    'Invalid primitive indices, node or material');
  }
  check(record(bounds), 'Invalid bounds');
  const count = groups.reduce((n, p) => n + p.vertexCount, 0);
  const indices = groups.reduce((n, p) => n + p.indexCount, 0);
  check(count > 0 && count <= maxVertices && indices > 0 && indices <= 3 * maxFaces, 'Invalid or oversized mesh');
  const vertex = new Uint32Array(count), triangles = new Uint32Array(indices);
  let v = 0, i = 0;
  for (const p of groups) {
    for (let j = 0; j < p.indexCount; j++) {
      const offset = p.firstIndex + j;
      const local = chess ? idx.readUInt16LE(2 * offset) : idx.readUInt32LE(4 * offset);
      check(local < p.vertexCount, 'Index outside its primitive');
      triangles[i++] = v + local;
    }
    for (let j = 0; j < p.vertexCount; j++) vertex[v++] = p.baseVertex + j;
  }
  return { chess, pos, uv, nrm, groups, ranges, vertex, triangles };
}

function value(n) {
  check(Number.isFinite(n) && Math.abs(n) <= 100000, 'Invalid mesh coordinate');
  return Object.is(n, -0) ? '-0' : String(n);
}

export function exportOBJ(doc, selection) {
  const { chess, pos, uv, nrm, groups, vertex, triangles } = view(doc, selection);
  const lines = ['# GARUA | See CREDITS.txt for attribution and licensing.',
    '# Preserve vertex order and triangle winding. Metres, Y up.', 'o ' + selection.name];
  for (const v of vertex) lines.push('v ' + [0, 4, 8].map(j => value(pos.readFloatLE(v * 12 + j))).join(' '));
  for (const v of vertex) lines.push('vt ' + value(uv.readFloatLE(v * 8)) + ' ' + value(1 - uv.readFloatLE(v * 8 + 4)));
  for (const v of vertex) lines.push('vn ' + [0, 1, 2].map(k =>
    value(chess ? nrm.readFloatLE(12 * v + k * 4) : Math.max(-1, nrm.readInt8(4 * v + k) / 127))).join(' '));
  const ref = i => [i + 1, i + 1, i + 1].join('/');
  let i = 0;
  for (const p of groups) {
    lines.push('# Material slot ' + p.mat);
    for (let j = 0; j < p.indexCount; j += 3) {
      lines.push('f ' + ref(triangles[i++]) + ' ' + ref(triangles[i++]) + ' ' + ref(triangles[i++]));
    }
  }
  const bytes = Buffer.from(lines.join('\n') + '\n');
  check(bytes.length <= limits.obj, 'OBJ exceeds 32 MiB');
  return bytes;
}

// Cyclic rotations and a different face order are harmless. Flipped or
// rewired faces would break the match to baked UVs and vertex attributes.
function face(a, b, c) {
  if ((b < a || (b === a && c < b)) && b <= c) return b + '/' + c + '/' + a;
  if (c < a || (c === a && b > a)) return c + '/' + a + '/' + b;
  return a + '/' + b + '/' + c;
}

function scalar(s) {
  check(s.length <= 40 && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s), 'Invalid OBJ number');
  const n = Number(s);
  check(Number.isFinite(n) && Math.abs(n) <= 100000, 'OBJ coordinate out of range');
  return n;
}

export function importOBJ(doc, selection, bytes, normals = false) {
  check(bytes.length <= limits.obj, 'OBJ exceeds 32 MiB');
  const { chess, pos, nrm, vertex, triangles, ranges } = view(doc, selection);
  const source = utf8(bytes), faces = new Map();
  for (let j = 0; j < triangles.length; j += 3) {
    const k = face(triangles[j], triangles[j + 1], triangles[j + 2]);
    faces.set(k, (faces.get(k) || 0) + 1);
  }
  const directions = [], assigned = new Map();
  let nv = 0, nu = 0, nn = 0, start = 0, lines = 0, moved = false, changed = false;
  const ref = s => {
    const match = /^([1-9]\d{0,6})(?:\/([1-9]\d{0,6})?\/([1-9]\d{0,6})|\/([1-9]\d{0,6}))?$/.exec(s);
    check(match && +match[1] <= nv && +(match[2] || match[4] || 0) <= nu && +(match[3] || 0) <= nn, 'Invalid OBJ index');
    const i = +match[1] - 1;
    if (normals) {
      const dir = directions[+match[3] - 1];
      check(dir && (!assigned.has(i) || vector(assigned.get(i), dir)), 'Each vertex needs a consistent OBJ normal');
      assigned.set(i, dir);
    }
    return i;
  };
  while (start < source.length) {
    let end = source.indexOf('\n', start);
    if (end < 0) end = source.length;
    check(++lines <= 1500000 && end - start <= 4096, 'OBJ line limit exceeded');
    const line = source.slice(start, end).split('#', 1)[0].trim();
    start = end + 1;
    if (!line) continue;
    const [cmd, ...p] = line.split(/\s+/);
    if (cmd === 'v') {
      check(p.length === 3 && nv < vertex.length, 'Unexpected OBJ vertex');
      const offset = vertex[nv++] * 12;
      for (let k = 0; k < 3; k++) {
        const n = Math.fround(scalar(p[k]));
        if (!Object.is(n, pos.readFloatLE(offset + 4 * k))) moved = true;
        pos.writeFloatLE(n, offset + 4 * k);
      }
    } else if (cmd === 'vt') {
      check(p.length === 2 && ++nu <= maxFaces * 3, 'Invalid OBJ UV');
      p.forEach(scalar);
    } else if (cmd === 'vn') {
      check(p.length === 3 && ++nn <= maxFaces * 3, 'Invalid OBJ normal');
      const xyz = p.map(scalar);
      if (normals) {
        const length = Math.hypot(...xyz);
        check(length > 1e-8, 'Zero OBJ normal');
        directions.push(xyz.map(n => n / length));
      }
    } else if (cmd === 'f') {
      check(p.length === 3, 'Expected OBJ triangles');
      const key = face(...p.map(ref)), count = faces.get(key);
      check(count, 'Triangle order within a face or topology changed');
      if (count === 1) faces.delete(key);
      else faces.set(key, count - 1);
    } else check(['o', 'g', 's'].includes(cmd), 'Unsupported OBJ directive on line ' + lines + '. Disable material export');
  }
  check(nv === vertex.length && !faces.size, 'Missing OBJ vertices or faces');
  for (const [i, dir] of assigned) {
    for (let k = 0; k < 3; k++) {
      const offset = chess ? 12 * vertex[i] + 4 * k : 4 * vertex[i] + k;
      if (chess) {
        if (Math.fround(dir[k]) !== nrm.readFloatLE(offset)) changed = true;
        nrm.writeFloatLE(dir[k], offset);
      } else {
        const n = Math.round(dir[k] * 127);
        if (n !== nrm.readInt8(offset)) changed = true;
        nrm.writeInt8(n, offset);
      }
    }
  }
  if (!moved) return { changed, meta: doc.meta };
  const meta = structuredClone(doc.meta);
  const bounds = chess ? meta.pieces[selection.name] : meta.models.find(m => m.name === selection.name).bounds;
  bounds.min = [Infinity, Infinity, Infinity];
  bounds.max = [-Infinity, -Infinity, -Infinity];
  for (const p of ranges) {
    for (let v = p.baseVertex; v < p.baseVertex + p.vertexCount; v++) {
      for (let k = 0; k < 3; k++) {
        const n = pos.readFloatLE(v * 12 + k * 4);
        check(Number.isFinite(n), 'Invalid position in another LOD');
        bounds.min[k] = Math.min(bounds.min[k], n);
        bounds.max[k] = Math.max(bounds.max[k], n);
      }
    }
  }
  return { changed: true, meta };
}
