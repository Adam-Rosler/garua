// City assets use opaque game IDs. No source parcels or internal notes.
import { check, readFile } from './catalog.mjs';
import path from 'node:path';

export function checkRecords(root, name) {
  const landmarks = name === 'data/landmarks.json';
  if (!landmarks && !/^data\/bldg\/(?:empty|-?\d+_-?\d+)\.json$/.test(name)) return;
  const data = JSON.parse(readFile(path.join(root, name)));
  const rows = landmarks ? data.landmarks : data;
  check(Array.isArray(rows) && rows.every(row =>
    row && typeof row.id === 'string' &&
    !['src','plot','plots','parcel','source_id','owner','holder'].some(key => Object.hasOwn(row, key)) &&
    !Object.hasOwn(row.fac ?? {}, 'note') &&
    !(row.fac?.zones ?? []).some(zone => Object.hasOwn(zone, 'note'))),
    'Unexpected source identifiers or record layout in ' + name);
}
