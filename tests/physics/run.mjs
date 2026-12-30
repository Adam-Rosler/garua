// node tests/physics/run.mjs [filter]      all tests (about a minute); the 10 minute soak runs with: node tests/physics/run.mjs soak
import fs from 'node:fs'; import { pathToFileURL } from 'node:url'; import path from 'node:path'; import { runAll } from './lib.mjs';
const dir = import.meta.dirname; for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.test.mjs')).sort()) await import(pathToFileURL(path.join(dir, f)).href);
process.exit(await runAll(process.argv[2], 'soak') ? 1 : 0);
