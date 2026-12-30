import { unzipAsset } from '../common/unzip-asset.mjs';

// Shrink the public lane / pedestrian graphs for the phone worker. No desktop
// simulation-only tables. Preserve every vertex, quantized to two centimetres.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { mobileChart, privateOnly } from './chart.mjs';

const base = resolve(process.argv[2] || 'public');
if(!existsSync(join(base,'data/city/city-0.gbin')))throw Error('Install the release packs first');
const out = resolve('public/mobile/nav');
mkdirSync(out, { recursive:true });
const keep = {
  roads: 'l_off pt l_len l_w l_v l_kind l_cls l_turn l_ctl l_road l_flags l_name s_off succ p_off pred r_lane0 r_n t_key t_off t_id t_a t_b',
  ped: 'n_pos e_a e_b e_off pt e_len e_type e_flags a_off a_edge t_key t_off t_id t_a t_b u_key',
  parking: 'p_pos p_yaw p_type p_len p_lane p_s t_key t_off t_id'
};
let restricted;
for (const [kind,keys] of Object.entries(keep)) {
  const src = readFileSync(join(base,'data/net',kind+'.gbin'));
  const raw = unzipAsset(src), start = 16 + raw.readUInt32LE(8);
  const {meta, arrays} = JSON.parse(raw.toString('utf8',16,start));
  if(kind==='roads')restricted=privateOnly(raw,start,meta,arrays);
  const chunks = [], desc = {}, delta = {};
  let size = 0;
  function add(name,t,n,buffer) {
    desc[name] = {t,n,o:size};
    const align = (4 - buffer.length%4)%4;
    chunks.push(buffer,Buffer.alloc(align));
    size += buffer.length + align;
  }
  for (const name of keys.split(' ')) {
    const {t,n,o} = arrays[name];
    const data = raw.subarray(start+o,start+o+n*Number(t.substring(1))/8);
    if (!['pt','n_pos','p_pos'].includes(name)) { add(name,t,n,data); continue; }
    // Zigzag-encoded deltas per axis. Nearby samples typically fit in 1 byte.
    let k = 0;
    const enc = Buffer.alloc(n*5);
    const prev = [0,0,0];
    for(let i=0;i<n;i++) {
      const p = Math.round(data.readFloatLE(4*i)*50);
      const d = p - prev[i%3]; prev[i%3] = p;
      let x = ((d << 1) ^ (d >> 31)) >>> 0;
      while (x >= 128) { enc[k++] = (x & 127)|128; x >>>= 7; }
      enc[k++] = x;
    }
    delta[name] = n;
    add(name,'u8',k,enc.subarray(0,k));
  }
  const json = Buffer.from(JSON.stringify({meta:{...meta,delta},arrays:desc}));
  const pad = (4-json.length%4)%4;
  const hdr = Buffer.from(raw.subarray(0,16));
  hdr.writeUInt32LE(json.length+pad,8);
  hdr.writeUInt32LE(size,12);
  const compact = gzipSync(Buffer.concat([hdr,json,Buffer.alloc(pad,32),...chunks]),{level:9});
  writeFileSync(join(out,kind+'.gbin'),compact);
  console.log(kind,src.length,'→',compact.length);
}

// Keep the public chart independent of the building overlay downloaded on zoom.
const map = JSON.parse(readFileSync(join(base,'data/map.json')));
const chart=mobileChart(map,restricted);
const {buildingCell}=chart;
console.log('Public chart',chart.publicStreets.length,'searchable streets,',chart.pois.length,'places,',chart.zones.length,'zones');
writeFileSync(join(out,'chart.json'),JSON.stringify(chart));
const blocks=[],points=[];
for(const [key,rows] of Object.entries(map.buildings)) {
  const [tx,tz]=key.split('_').map(Number),start=points.length;
  for(const row of rows) {
    points.push(row.length-1);
    for(let i=1;i<row.length;i++) {
      assert(Number.isInteger(row[i]) && row[i]>=-32768 && row[i]<=32767);
      points.push(row[i]);
    }
  }
  blocks.push([tx*buildingCell,tz*buildingCell,start,points.length]);
}
const meta=JSON.stringify({meta:{blocks},arrays:{points:{t:'i16',o:0,n:points.length}}});
const header=Buffer.alloc(16); header.write('GBIN');
header.writeUInt32LE(1,4);header.writeUInt32LE(4*Math.ceil(meta.length/4),8);header.writeUInt32LE(points.length*2,12);
const coords=new Int16Array(points);
writeFileSync(join(out,'blocks.gbin'),gzipSync(Buffer.concat([header,Buffer.from(meta.padEnd(header.readUInt32LE(8))),Buffer.from(coords.buffer)]),{level:9}));
console.log('radar',gzipSync(JSON.stringify(chart)).length,'bytes compressed.',blocks.length,'building cells on demand.');
