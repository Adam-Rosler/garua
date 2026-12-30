// Run from garua with node tools/mobile/models/bake.mjs
// Python 3 with Pillow (BC7 + WebP) and numpy is needed for atlas.py.
import { write } from './source.mjs'
import { cars } from './cars.mjs'
import { people } from './people.mjs'
import { poses } from './poses.mjs'
import { packer } from './pack.mjs'

const cast = {}, fleet = {}
write('cast.gbin',{ ...people(packer(cast)), ...poses(cast) },cast)
write('fleet.gbin',{ cars: cars(packer(fleet)) },fleet)
