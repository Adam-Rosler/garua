// Turns a copy without maps/municipal into a complete edition of its own: phone lists, one mission,
// one test, tables traced from the survey, and every page that describes the map.
// Run by without-survey.sh inside the new folder. It stops if a text is not what it expects.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Tables behind the mall, the cliff and Parque Marea, mostly traced on the municipal aerial photo. Only the offline scripts of these models use them. */
export const traced = ['cliff_tone', 'cliff_green', 'mall_plan', 'mall_foot', 'mall_seals', 'marea_bank', 'wavy_curve', 'wavy_ribs', 'lattice_ribs'];

const notes = {
  en: `### What this copy leaves out

The official game uses a more exact city. Part of its sources have no confirmed licence, so they are not in this copy: building outlines, storeys, kerbs, trees and street objects of the municipal survey, storeys from IMP, Santiago de Surco and Surquillo, the GeoPerú school layers, and colours, brightness and positions measured on the municipality's aerial photo of 2022. The city here is made from OpenStreetMap, Overture, Google Open Buildings and the donated records, with estimated outlines and colours based on the terrain.

**What still goes back to the survey.** We drew the landmark and park models ourselves. For some of them we measured the ground plan and sizes on that aerial photo, or compared them with the survey. The same is true for a few positions in the missions. The photo and the survey files are not included. Nobody has confirmed a licence for these measurements. The tables behind the mall, the cliff and Parque Marea are left out too, so the scripts for these models cannot run here.
`,
  education: 'School names and places combine OpenStreetMap with two open lists: [Listado de Servicios Educativos escolarizados](https://catalogo.datosabiertos.gob.pe/dataset/listado-de-servicios-educativos-escolarizados) of the Ministerio de Educación and [Programas Académicos](https://catalogo.datosabiertos.gob.pe/dataset/sunedu-programas-academicos) of SUNEDU, both under the [Open Data Commons Attribution License 1.0](https://opendatacommons.org/licenses/by/1-0/). Campus boundaries come from OpenStreetMap and the donated Miraflores plots. A dashed circle marks a place whose boundary is unknown. The game includes no student records or child characters.'
};

export function openMap(root) {
  const at = f => path.join(root, f), read = f => fs.readFileSync(at(f), 'utf8');
  assert(!fs.existsSync(at('maps/municipal')), 'Remove maps/municipal first');
  /** Each change must fit exactly once. */
  const edit = (file, ...changes) => {
    let s = read(file);
    for (const [from, to] of changes) {
      const n = typeof from === 'string' ? s.split(from).length - 1 : [...s.matchAll(new RegExp(from, from.flags.includes('g') ? from.flags : from.flags + 'g'))].length;
      assert.equal(n, 1, `${file}: expected one place for ${from}`);
      s = s.replace(from, () => to);
    }
    fs.writeFileSync(at(file), s);
  };

  // The phone's stops, spots and campaign and the places of the potholes belong to the map.
  fs.cpSync(at('tools/open/alternate/src'), at('src'), { recursive: true });
  fs.rmSync(at('tools/open/alternate'), { recursive: true });
  for (const n of traced) fs.rmSync(at(`tools/assets/landmarks/${n}.json`));

  // The coast road is ten metres lower here. The last mission takes the height of its finish from the road.
  edit('src/game/story/m18.ts', ['await m.goTo(END, { car: cab, r: 13, h: 7,', 'await m.goTo([END[0], W.P.at(W.end)[1], END[2]], { car: cab, r: 13, h: 7,']);
  // The path in Parque Raimondi runs 5.1 m from the band here, 5 m or less in the detailed city.
  edit('tests/game/pena.test.ts', ['ped.nearest(p.pos[0],p.pos[2],5,', 'ped.nearest(p.pos[0],p.pos[2],5.5,']);

  // Potholes are placed on the lanes of this map.
  edit('tests/vehicles/potholes.test.mjs',
    ['b01bad154d2f44f8f62c0c93073f0bad19b86883a9b4d73e43ca0c9e2335f8a9', '3234503b111257b8a196f596745da46c03f42ad612d0d0ad109c9d13d583c206'],
    ['new Set([43, 113, 144])', 'new Set()'],
    // Until now the garage test, which loads first, gave the asset reader its address.
    ["import { fine, ok, root, world } from './lib.mjs';", "import { fine, ok, root, world } from './lib.mjs';\nglobalThis.__GARUA_BASE ??= '';"],
    [/ {4}\/\/ The playable map omits some survey points[\s\S]*?check every field\.\n/, '    // Verify the entire ordered input, then check every field.\n']);
  // The street above the shopping terraces is closed here. Only the detailed city has the garage ramp that this test drives down.
  fs.rmSync(at('tests/vehicles/garage-gate.test.mjs'));
  // Four small steps between ground tiles, the highest 0.3 m. The test lets these four pass and stops at any other.
  edit('tests/world/seams.test.mjs', ['assert.equal(open.length, 0,',
    "const KNOWN = ['-13_1 | -12_1', '-18_-5 | -18_-4', '-2_8 | -2_9', '-5_3 | -4_3'];\nassert.deepEqual(open.map(o => o[1].split(':')[0]).filter(s => !KNOWN.includes(s)), [],"]);

  edit('README.md',
    [/\| `maps\/municipal\/` \|.*\n/, ''],
    ['| A less exact city made from open data |', '| The city, made from open data |'],
    ['Installing copies `assets/` and one of the two maps into `public/`. If `maps/municipal/` is missing, the game uses `maps/open/`. The raw survey files, voice models', 'Installing copies `assets/` and `maps/open/` into `public/`. The voice models, source recordings'],
    ['The city, missions, vehicles and all other game files are the same as in the version named in [package.json](package.json).', '- **The city is less exact.** The official game uses survey data that nobody has confirmed a licence for. This copy uses a city made from open data. Houses, trees and street objects differ from the real ones more often. [What is left out](docs/open/DATA.md#what-this-copy-leaves-out).\n\nMissions, vehicles, voices and the other game files are those of the version named in [package.json](package.json).'],
    [/\| \*\*Detailed city, .*\n/, ''],
    [/ Para el mapa detallado de `maps\/municipal\/`[^\n]*/, ' Esta copia usa una ciudad menos exacta que la del juego oficial, hecha con datos abiertos.']);
  edit('LEEME.md',
    [/\| \*\*Ciudad detallada, .*\n/, ''],
    [/(?=\nHay violencia, delitos)/, '- La ciudad es menos exacta que la del juego oficial. Aquel usa datos del catastro para los que nadie ha confirmado una licencia. Esta copia usa datos abiertos.\n']);
  edit('YOUR-VERSION.md',
    [/## The detailed city map needs care\n[\s\S]*?(?=## How to do it)/, ''],
    [/## Cuidado con el mapa detallado\n[\s\S]*?(?=## Cómo hacerlo)/, '']);
  edit('LICENSE-SCOPE.txt', [/   The folder maps\/municipal\/ is left out[\s\S]*?Read maps\/municipal\/NOTICE\.md\.\n/, '   docs/open/DATA.md also says which measurements have no confirmed licence. Check\n   with the source before you reuse those.\n']);
  edit('docs/open/DATA.md',
    [/The default map combines a municipal survey[^\n]*/, 'The city is made from open sources and original work.'],
    [/### Municipal survey\n[\s\S]*?(?=\n## Get the data)/, notes.en],
    ['`assets/` and one directory under `maps/`', '`assets/` and `maps/open/`'],
    [/(?<=### Education\n\n)[^\n]*/, notes.education],
    [' The detailed coastal models in the municipal edition are kept with that survey. Removing the survey restores the earlier coastline and the corresponding phone map.', '']);
  // Later editions describe parts that exist in the detailed city only.
  let data = read('docs/open/DATA.md').replace(/\n## Vía Expresa and San Borja\n[\s\S]*?`maps\/municipal\/`\.\n/, '');
  fs.writeFileSync(at('docs/open/DATA.md'), data);
  edit('docs/open/data/MIRAFLORES.md',
    [/It keeps the survey's ordering[\s\S]*?map server’s version\./, 'The CC BY licence applies to the donated records. For plots, blocks and park shapes, over 99% had a donated counterpart with more than 99% area overlap. The centres of 97% of street axes and over 99% of door marks matched within 10 cm. Where the two versions differ, no licence is confirmed for the map server’s version.'],
    [' The detailed city includes a field-by-field list of retained survey values in `maps/municipal/PROVENANCE.csv`.', '']);
  edit('docs/open/UPDATE.md',
    [' Some map paths occur only in the full survey edition.', ' Some map paths occur only in the official game.'],
    [' No permission is granted here for the municipal survey layer.', ''],
    [' Other survey material has unconfirmed terms. The project grants exclude the full `maps/municipal/` layer.', ''],
    [/\| Opened bridges and tunnel mouth on the Vía Expresa.*\n/, '']);
  edit('tools/open/README.md',
    ['`assets/` and the selected map', '`assets/` and `maps/open/`'],
    [/\| `bash tools\/open\/without-survey\.sh.*\n/, ''],
    [/If the selected map changes[^\n]*\n\n/, '']);
  edit('ASSETS.md', [/(?<=\n)After installing the supplied survey map[^\n]*/, 'The seam test `tests/world/seams.test.mjs` checks that neighbouring ground tiles meet. In this map four places have a small step, the highest 0.3 m. The test names them and stops at any new one.']);
  for (const f of ['tools/open/without-survey.sh', 'tools/open/open-map.mjs']) fs.rmSync(at(f));

  // No page may still point to the folder that is gone.
  const pages = fs.readdirSync(root, { recursive: true, withFileTypes: true })
    .filter(e => e.isFile() && /\.(md|txt)$/.test(e.name)).map(e => path.join(e.parentPath, e.name))
    .filter(f => !/node_modules|[\\/]public[\\/]/.test(path.relative(root, f)));
  const left = pages.filter(f => /maps\/municipal|without-survey/.test(fs.readFileSync(f, 'utf8')));
  assert.deepEqual(left, [], 'These pages still describe the detailed map');
  return pages.length;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`Open map edition ready. ${openMap(process.cwd())} pages checked.`);
