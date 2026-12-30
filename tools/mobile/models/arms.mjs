import { unzipAsset } from '../../common/unzip-asset.mjs';
import { tmpdir } from 'node:os';
// Pistol, stun gun and bat for the phone: the desktop's own models with the colour
// of their pictures in the vertices, and the three moves of the body that go with them.
// node tools/mobile/models/arms.mjs   (needs tools/.venv with texture2ddecoder)
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync, mkdtempSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import * as T from 'three'
import { MeshoptEncoder } from 'meshoptimizer/encoder'
import { source, write } from './source.mjs'
import { packer } from './pack.mjs'

const arrays = {}, pack = packer(arrays), props = {}
const root = fileURLToPath(new URL('../../../', import.meta.url))
const dist = fileURLToPath(new URL('../../../public/', import.meta.url))
const tmp = mkdtempSync(tmpdir()+'/garua-arms-')
const python = process.env.GARUA_PYTHON ?? root + 'tools/.venv/bin/python'
/** Colour and roughness of a texture set at 512 pixels. */
function picture(set) {
  // The published picture comes in parts, coarse to fine. Joined they are one file again.
  const whole = Buffer.concat(['', '.256.mip', '.512.mip', '.1024.mip'].map(s => dist + set + s).filter(existsSync).map(f => { const b = readFileSync(f); return b[0] === 31 && b[1] === 139 ? unzipAsset(b) : b }))
  const from = 16 + whole.readUInt32LE(8), { meta, arrays: list } = JSON.parse(whole.toString('utf8', 16, from)), out = {}
  for (const map of ['albedo', 'orm']) {
    const m = meta.maps[map], level = Math.max(0, Math.round(Math.log2(m.width / 512))), size = m.width >> level
    const d = list[map + '.' + level], bytes = whole.subarray(from + d.o, from + d.o + d.n)
    if (bytes.length !== d.n) throw Error('Picture of ' + set + ' is not complete')
    const file = tmp + '/block'
    execFileSync(python, ['-c', 'import sys,texture2ddecoder as t;open(sys.argv[1],"wb").write(t.decode_bc7(sys.stdin.buffer.read(),int(sys.argv[2]),int(sys.argv[2])))', file, String(size)], { input: bytes })
    out[map] = { size, px: readFileSync(file) } // blue, green, red, alpha
  }
  const linear = c => (c /= 255) <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4
  const at = ({ size, px }, u, v) => { const k = x => Math.min(size - 1, Math.floor((x - Math.floor(x)) * size)), i = (k(v) * size + k(u)) * 4; return [px[i+2], px[i+1], px[i]] }
  return (u, v) => { const orm = at(out.orm, u, v); return { rgb: at(out.albedo, u, v).map(linear), ao: orm[0] / 255, rough: orm[1] / 255 } }
}
/** One piece of a model. `move` brings it into the frame of the fist: origin in the palm, +Z out of it, +Y up. */
function piece(name, file, model, lod, nodes, set, move) {
  const { meta, arr: a } = source(file), m = meta.models.find(x => x.name === model), color = picture(set)
  const verts = [], ix = [], p = new T.Vector3(), n = new T.Vector3()
  for (const prim of m.lods[lod].prims) {
    const node = m.nodes[prim.node]
    if (!nodes.includes(node.name)) continue
    const at = new T.Matrix4().compose(new T.Vector3(...node.t), new T.Quaternion(...node.r), new T.Vector3(...node.s))
    at.premultiply(move ?? new T.Matrix4())
    const base = verts.length
    for (let j = prim.baseVertex; j < prim.baseVertex + prim.vertexCount; j++) {
      p.fromArray(a.pos, j * 3).applyMatrix4(at)
      n.fromArray(a.nrm16 ?? a.nrm, j * 4).transformDirection(at)
      const c = color(a.uv[j*2], a.uv[j*2+1])
      verts.push({ xyz: p.toArray(), normal: n.toArray().map(k => Math.round(k * 127)), part: c.rough < .55 ? 1 : 0,
        paint: [...c.rgb.map(k => Math.round(255 * Math.sqrt(Math.min(1, k * (.45 + .55 * c.ao))))), 0], uv: [0, 0] })
    }
    for (let j = prim.firstIndex; j < prim.firstIndex + prim.indexCount; j++) ix.push(base + a.idx[j])
  }
  if (!ix.length) throw Error('Nothing to pack for ' + name)
  props[name] = pack(verts, ix, false)
}
await MeshoptEncoder.ready
const gear = 'models/combat/gear.gmdl', gun = 'tex/combat/gear_b.gtex'
const node = part => source(gear).meta.models.find(x => x.name === 'service_pistol').nodes.find(x => x.name === 'service_pistol_' + part).t
const home = part => new T.Matrix4().makeTranslation(...node(part).map(x => -x))
piece('pistol_body', gear, 'service_pistol', 1, ['service_pistol_frame', 'service_pistol_trigger'], gun)
piece('pistol_slide', gear, 'service_pistol', 1, ['service_pistol_slide'], gun, home('slide'))
piece('pistol_mag', gear, 'service_pistol', 1, ['service_pistol_mag'], gun, home('mag'))
piece('stun', gear, 'stun_gun', 1, ['stun_gun_body', 'stun_gun_trigger'], gun)
// The bat stands on its knob. It is held ten centimetres up and points out of the fist.
const turn = new T.Matrix4().makeRotationX(Math.PI / 2).multiply(new T.Matrix4().makeRotationY(Math.PI))
piece('bat', 'models/props_ph/small.gmdl', 'bat', 0, ['root'], 'tex/props_ph/baseball_bat.gtex', turn.multiply(new T.Matrix4().makeTranslation(0, -.1, 0)))

const human = source('anim/human.gbin'), pelvis = source('chars/skeleton.json').classes.m.pelvisHeight, clips = {}
function motion(name, step, dur) {
  const clip = human.meta.clips.find(c => c.name === name), from = 54, joints = 26, frames = Math.ceil(clip.frames / step), stride = joints*4 + 3
  const values = new Int16Array(frames * stride), end = clip.loop ? 0 : 1
  for (let f = 0; f < frames; f++) {
    const src = Math.round(f * (clip.frames - end) / (frames - end)), r = clip.rotOfs + from*4*src
    values.set(human.arr.rot.subarray(r, r + joints*4), f*stride)
    for (let j = 0; j < 3; j++) values[f*stride + joints*4 + j] = Math.round(8192 * human.arr.pelvis[(src + clip.first)*3 + j])
  }
  for (let j = values.length - 1; j >= stride; j--) values[j] -= values[j - stride]
  arrays[name] = values
  clips[name] = { joints, frames, h: pelvis, dur: dur ?? clip.dur, speed: 0, left: 0, loop: !!clip.loop }
}
// The blow lands 0.26 s after the button, as the game counts it.
motion('swing_2h_a', 1, .58); motion('swing_2h_b', 1, .58); motion('pistol_aim', 4)
write('arms.gbin', { props, clips, at: { slide: node('slide'), mag: node('mag') } }, arrays)
rmSync(tmp, { recursive: true })
for (const [k, p] of Object.entries(props)) console.log(' ', k, p.count, 'points', p.indices / 3, 'triangles')
