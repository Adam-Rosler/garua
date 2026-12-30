/** Rooms are off until game.config.json names a room server. On this computer
 * the game looks for `npm run rooms`. */
const configured: string = import.meta.env?.VITE_GARUA_RELAY || '';
export const base = configured
  || (/^(?:127\.0\.0\.1|localhost)$/.test(globalThis.location?.hostname) ? 'ws://127.0.0.1:8791' : '');
