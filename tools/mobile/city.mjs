// The phone carries its own bake of the city map (public/mobile/world, public/mobile/nav and four lists in src/mobile).
// This is the check that both belong together. Used by tools/mobile/phone.mjs after a bake and by tools/pack/verify-pages.mjs.
//   node tools/mobile/city.mjs <dist or folder with data/> [folder with mobile/] [game folder]
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { unsort } from '../../src/core/unsort.mjs'

const W = 58, H = 42, X0 = -29, Z0 = -21
/** Lists in the phone's code that are worked out over the map. */
export const lists = ['src/mobile/transit/stops.json', 'src/mobile/barrio/spots.json', 'src/mobile/story/coast.json', 'src/mobile/story/campaign.json']
export const STAMP = 'world/city.json'

const raw = file => { const b = readFileSync(file), r = b[0] === 31 && b[1] === 139 ? gunzipSync(b) : b; return Buffer.from(unsort(r.buffer.slice(r.byteOffset, r.byteOffset + r.length))) }
const sha = b => createHash('sha256').update(b).digest('hex').slice(0, 16)
const under = (dir, sub) => readdirSync(join(dir, sub), { recursive: true, withFileTypes: true }).filter(f => !f.isDirectory()).map(f => join(f.parentPath, f.name).slice(dir.length + 1).replaceAll('\\','/')).sort()
function gbin(file) {
  const b = raw(file), at = 16 + b.readUInt32LE(8), { meta, arrays } = JSON.parse(b.toString('utf8', 16, at))
  return { meta, arrays, bytes: k => { const { t, n, o } = arrays[k]; return b.subarray(at + o, at + o + n * Number(t.slice(1)) / 8) } }
}

/** The pieces that close gaps and cut edges of the ground, one place per 128 m cell (same rule as world/patches.py). */
const patchCells = dir => [...new Set(gbin(join(dir, 'data/stream/patch.gbin')).meta.decks.map(({ box: b }) => `patch_${Math.floor((b[0] + b[3]) / 256)}_${Math.floor((b[2] + b[5]) / 256)}`))]

/** One number for every part of the map the phone bake reads. Compression does not count, contents do. */
export function cityPrint(dir) {
  const h = createHash('sha256')
  // -lite and -l0: the same landmark once more in two halves, added by tools/pack/first-models.mjs after the bake
  const files = ['data/bldg', 'data/props', 'data/ground', 'data/net', 'data/stream/lm'].flatMap(d => under(dir, d)).filter(f => !/-(lite|l0)\.gbin$/.test(f))
  files.push('data/decks.gbin', 'data/height.gbin', 'data/map.json', 'data/stream/grid.gbin', 'data/stream/landmarks.gbin', 'data/stream/surf.gbin', 'data/stream/patch.gbin')
  for (const f of ['models/veg/manifest.json', 'models/props_custom/manifest.json']) if (existsSync(join(dir, f))) files.push(f)
  files.push('data/landmarks.json')
  for (const f of files) h.update(f + '\0').update(raw(join(dir, f)))
  return h.digest('hex').slice(0, 16)
}
/** What a finished bake writes beside the world. */
export function stamp(dir, mobile, game) {
  const files = {}
  for (const f of [...under(mobile, 'nav'), ...under(mobile, 'world')]) if (f !== STAMP) files[f] = sha(readFileSync(join(mobile, f)))
  return { city: cityPrint(dir), files, lists: Object.fromEntries(lists.map(f => [f, sha(readFileSync(join(game, f)))])) }
}

/** Throws with the names of what is stale. `dir` holds data/, `mobile` is the phone's folder, `game` the source of the build. */
export function verifyPhone(dir, mobile = join(dir, 'mobile'), game = resolve(import.meta.dirname, '../..')) {
  const again = '. Verify the matching release packs and source files'
  const none = (list, what) => assert(!list.length, `${list.length} ${what}: ${list.slice(0, 12).join(', ')}${list.length > 12 ? ' …' : ''}${again}`)
  const has = f => existsSync(join(dir, f))
  // 1. Tiles. The grid tells the phone which files to ask for, so a wrong bit is a 404 or a missing block.
  const grid = gbin(join(mobile, 'world/grid.gbin')), bits = grid.bytes('tiles')
  assert.equal(bits.length, W * H, 'Phone grid has another size' + again)
  const ghost = [], lost = [], bare = []
  for (let i = 0; i < bits.length; i++) {
    const key = (i % W + X0) + '_' + (Math.floor(i / W) + Z0)
    for (const [bit, kind] of [[1, 'bldg'], [2, 'props']]) {
      const f = `data/${kind}/${key}.json`, real = has(f)
      if (bits[i] & bit && !real) ghost.push(f); if (!(bits[i] & bit) && real) lost.push(f)
    }
    if (!has(`data/ground/${key}.gbin`)) bare.push(key)
  }
  none(ghost, 'tiles in the phone grid do not exist'); none(lost, 'tiles of the city are missing in the phone grid'); none(bare, 'tiles have no ground')
  const wide = readdirSync(join(dir, 'data/bldg')).concat(readdirSync(join(dir, 'data/props'))).filter(f => { const m = /^(-?\d+)_(-?\d+)\.json$/.exec(f); return m && (m[1] < X0 || m[1] >= X0 + W || m[2] < Z0 || m[2] >= Z0 + H) })
  none(wide, 'tiles lie outside the phone grid')
  assert(grid.bytes('a').equals(gbin(join(dir, 'data/stream/grid.gbin')).bytes('a')), 'The phone knows other kinds of ground' + again)
  // 2. Landmarks and bridges, by name, with a model for each and nothing left over.
  const list = gbin(join(dir, 'data/stream/landmarks.gbin')).meta.list, skip = new Set(list.flatMap(l => l.skipDecks ?? []))
  const real = [...list.map(l => l.id), ...gbin(join(dir, 'data/decks.gbin')).meta.decks.map(d => d.id).filter(id => !skip.has(id)), ...patchCells(dir)]
  const places = gbin(join(mobile, 'world/places.gbin')).meta.places, known = new Set(places.map(p => p.id))
  none(real.filter(id => !known.has(id)), 'landmarks or bridges are missing on the phone'); none([...known].filter(id => !real.includes(id)), 'landmarks or bridges exist only on the phone')
  none(places.filter(p => !p.deck && !has(`data/stream/lm/${p.id}_w.gbin`)).map(p => p.id), 'landmarks have no floor')
  const moved = list.filter(l => { const p = places.find(p => p.id === l.id); return !p?.pos || Math.hypot(...p.pos.map((v, i) => v - l.pos[i])) > .02 || Math.abs(p.yaw - l.yaw) > 1e-3 })
  none(moved.map(l => l.id), 'landmarks stand elsewhere on the phone')
  const models = readdirSync(join(mobile, 'world/places')).sort(), wanted = places.map(p => p.id + '.gbin').sort()
  none(wanted.filter(f => !models.includes(f)), 'landmark models are missing'); none(models.filter(f => !wanted.includes(f)), 'old landmark models are left over')
  // 3. The far districts, each with its shadow picture.
  const zones = new Set(readdirSync(join(mobile, 'world/zones'))), all = []
  for (let z = -24; z < 21; z += 4) for (let x = -32; x < 29; x += 4) all.push(`${x / 4}_${z / 4}.gbin`)
  none(all.filter(f => !zones.has(f)), 'districts are missing')
  for (const f of [...all]) if (gbin(join(mobile, 'world/zones', f)).meta.shadows) all.push(f.replace('.gbin', '.webp'))
  none(all.filter(f => !zones.has(f)), 'district shadows are missing'); none([...zones].filter(f => !all.includes(f)), 'old districts are left over')
  // 4. Roads, pavements and parking of the same map, lane for lane.
  for (const [kind, count] of [['roads', 'l_len'], ['ped', 'e_len'], ['parking', 'p_yaw']]) {
    const a = gbin(join(dir, `data/net/${kind}.gbin`)), b = gbin(join(mobile, `nav/${kind}.gbin`))
    assert(a.meta.build === b.meta.build && a.bytes(count).equals(b.bytes(count)), `The phone's ${kind} come from map ${b.meta.build}, the city has ${a.meta.build}${again}`)
  }
  // 5. Everything else that depends on the map: the bake noted what it read and what it wrote.
  const file = join(mobile, STAMP)
  assert(existsSync(file), 'The phone world does not say which city it was baked from' + again)
  const note = JSON.parse(readFileSync(file)), now = stamp(dir, mobile, game)
  assert.equal(note.city, now.city, 'The city changed after the phone world was baked' + again)
  const odd = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => a[k] !== b[k])
  none(odd(note.files, now.files), 'files of the phone world are not from this bake'); none(odd(note.lists, now.lists), 'lists in src/mobile are not from this bake')
  return { tiles: bits.filter(b => b).length, places: places.length, districts: zones.size, city: now.city }
}

if (process.argv[1] === import.meta.filename) {
  const [dir, mobile, game] = process.argv.slice(2).map(p => resolve(p))
  console.log('Phone and city belong together', JSON.stringify(verifyPhone(dir, mobile && join(mobile, 'mobile'), game)))
}
