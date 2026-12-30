// Every folder of data has a version number of its own in the public build, so that a release makes players load only what changed.
// This one rule says which: the first two folders of a file, or the first one for a file that lies directly in it.
// data/city/city-0.gbin and data/city/x/y.gbin -> data/city, data/map.json -> data, mobile/nav/roads.gbin -> mobile/nav
/** @param {string} file without a leading slash @returns {string} */
export const groupOf = file => file.split('/').slice(0, -1).slice(0, 2).join('/');
/** Table of the build ({number: 'folder folder …'}) as a map from folder to number. @param {Record<string, string>} table @returns {Map<string, string>} */
export const numberOf = table => new Map(Object.entries(table).flatMap(([n, groups]) => groups.split(' ').map(g => [g, n])));
