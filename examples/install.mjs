// Install an example only in an empty collection. No network or shell commands.
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const dest=fileURLToPath(new URL('../src/game/live/postcards.json',import.meta.url));
const before=JSON.parse(readFileSync(dest,'utf8'));
if (!Array.isArray(before)||before.length) {
  console.error('Your postcards.json already has stories. Keeping them. Add entries by hand from examples/kennedy.json.');
  process.exitCode=1;
} else {
  writeFileSync(dest,readFileSync(new URL('./kennedy.json',import.meta.url)));
  console.log('Radio Bigotes · restart the dev server and visit Historias de Lima → Postales.');
}

