import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decode, encode, replaceMeta } from './format.mjs';
import { validateSource, workspace } from './files.mjs';

test('kit checks source paths and workspace names', () => {
  validateSource('public/data/game/chess.gbin');
  validateSource('public/data/city/city-2.gbin');
  for (const s of ['public/../escape.gbin', 'public/data/city/city-8.gbin', '/bad.gmdl']) {
    assert.throws(() => validateSource(s));
  }
  for (const name of ['..', 'COM1', 'new/path']) assert.throws(() => workspace(name));
});

test('metadata edits preserve credits, array descriptors and bytes', () => {
  const meta = { title: 'Demo', license: 'example' };
  const arrays = { value: { t: 'u8', o: 0, n: 1 } };
  const json = Buffer.from(JSON.stringify({ meta, arrays }));
  const length = Math.ceil(json.length / 16) * 16;
  const data = Buffer.alloc(17 + length, 32);
  data.write('GBIN');
  data.writeUInt32LE(1, 4);
  data.writeUInt32LE(length, 8);
  data.writeUInt32LE(0, 12);
  json.copy(data, 16);
  data[data.length - 1] = 42;
  const doc = decode([data]);
  assert.throws(() => replaceMeta(doc, { title: 'Other' }));
  const next = decode(encode(doc, replaceMeta(doc, { ...meta, title: 'Lima' })));
  assert.equal(next.meta.title, 'Lima');
  assert.equal(next.blocks.get('value')[0], 42);
  assert.deepEqual(next.arrays, doc.arrays);
});

test('reordered release data and invalid GBNF ranges', () => {
  const header = Buffer.from(JSON.stringify({ meta: {}, arrays: { x: { t: 'u8', n: 4, o: 0 } } }));
  const len = Math.ceil(header.length / 16) * 16;
  const raw = Buffer.alloc(16 + len + 4, 32);
  raw.write('GBIN');
  raw.writeUInt32LE(1, 4);
  raw.writeUInt32LE(len, 8);
  raw.writeUInt32LE(0, 12);
  header.copy(raw, 16);
  raw.set([1, 3, 2, 4], 16 + len);
  function stored(stride) {
    const table = Buffer.from(JSON.stringify([[16 + len, 4, stride, 0]]));
    const head = Buffer.alloc(16);
    head.write('GBNF');
    head.writeUInt32LE(raw.length, 4);
    head.writeUInt32LE(table.length, 8);
    return Buffer.concat([head, table, raw]);
  }
  const doc = decode([stored(2)]);
  assert.equal(doc.gzip, false);
  assert.deepEqual([...doc.blocks.get('x')], [1, 2, 3, 4]);
  assert.throws(() => decode([stored(0)]), /GBNF/);
  assert.throws(() => decode([stored(3)]), /GBNF/);
});
