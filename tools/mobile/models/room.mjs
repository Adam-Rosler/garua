// Bake only the optional multiplayer/Teo pack from the public Pages export.
// Run with node tools/mobile/models/room.mjs. Same prerequisites as bake.mjs.
import { write } from './source.mjs'
import { cars } from './cars.mjs'
import { people } from './people.mjs'
import { poses } from './poses.mjs'
import { packer } from './pack.mjs'

const arrays = {}, pack = packer(arrays)
const meta = { ...people(pack, arrays), ...poses(arrays, true), cars: cars(pack, true) }
write('room.gbin', meta, arrays)
