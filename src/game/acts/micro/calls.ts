// Pure cobrador calls, stop announcements and dispatch lines shared between desktop and phone.
export type CallLine = [es: string, en: string];

export const ROOM: CallLine = ['¡Avancen, avancen, que al fondo hay sitio!', "Move along, move along, there's room at the back!"];
export const DANCE: CallLine = ['¡Avancen al fondo, que hay sitio para bailar!', "Move to the back, there's room to dance!"];
export const CHANGE: CallLine = ['Pasaje, pasaje, con sencillo por favor.', 'Fares, fares, small change please.'];
export const DOWN: CallLine = ['¡Pie derecho, pie derecho, bajan!', 'Right foot first, right foot, passengers getting off!'];
export const GO: CallLine = ['¡Dale, dale, dale, que alcanza!', "Go, go, go, we'll make it!"];
export const CLEAR: CallLine = ['¡Ya, maestro! ¡Vamos nomás!', 'All clear, driver! Let’s go!'];
export const END: CallLine = ['¡Último paradero, bajan todos! ¡Gracias, gente!', 'Last stop, everyone off! Thanks, folks!'];
export const WAIT: CallLine = ['¡Un ratito, maestro, están subiendo!', 'Hold on, driver, they’re still boarding!'];
export const FULL: CallLine = ['¡Lleno, lleno! ¡Arranca, causa, arranca!', "Full, full! Go, mate, go!"];
export const SEA: CallLine = ['¡Sube, sube, directo al mar, sube!', 'Get in, get in, straight to the sea, get in!'];
export const LARCO: CallLine = ['¡Larco, Larco, todo Larco! ¡Sube, sube, sube!', 'Larco, Larco, all the way down Larco! Get on, get on!'];
export const ESPINAR: CallLine = ['¡Pardo, Espinar, Angamos! ¡Lleva, lleva!', 'Pardo, Espinar, Angamos! Room, room!'];

export function callFor(line: string, remaining: string[], k: number): CallLine {
  if (!remaining.length) return END;
  if (line === 'P1' && remaining[0] === 'Circuito de Playas' && k % 3 === 0) return SEA;
  if (line === 'R12' && remaining.slice(0, 3).includes('José Larco')) return LARCO;
  // R12 runs along Comandante Espinar between these two signed stops.
  if (line === 'R12' && remaining.slice(0, 3).some((s, i) => s === 'José Pardo' && remaining[i + 1] === 'Angamos Oeste')) return ESPINAR;
  if (k === 0) return ROOM;
  const a = remaining[0], b = remaining.slice(1, 4).find(n => n !== a);
  if (k % 3 === 2) return DANCE;
  return b && a.length + b.length < 35
    ? [`¡${a}, ${b}! ¡Sube, sube!`, `${a}, ${b}! Hop on!`]
    : [`¡${a}, ${a}! ¡Vamos!`, `${a}, ${a}! All aboard!`];
}

export function announceLine(stop: string, end: boolean, alighting: boolean): CallLine {
  return end ? [`¡${stop}! ¡Último paradero!`, `${stop}! Last stop!`]
    : alighting ? [`¡Bajan en ${stop}, maestro!`, `Getting off at ${stop}, driver!`]
    : [`¡Se viene ${stop}!`, `${stop} coming up!`];
}

export function dispatchLine(stop: number, full: boolean): CallLine {
  return full ? FULL : stop % 2 ? CLEAR : GO;
}

/** Recorded audio clip paths for lines that already exist in public/mobile/audio/combi or public/audio/voice. */
const CLIPS: ReadonlyMap<string, string> = new Map([
  [LARCO[0], 'mobile/audio/combi/combi_01.mp3'],
  [ESPINAR[0], 'mobile/audio/combi/combi_02.mp3'],
  [DANCE[0], 'audio/voice/combi_03.ogg'],
  [DOWN[0], 'audio/voice/combi_04.ogg'],
  [CHANGE[0], 'audio/voice/combi_05.ogg'],
  [GO[0], 'audio/voice/combi_12.ogg'],
]);

export function cobradorClip(line: CallLine): string | undefined {
  return CLIPS.get(line[0]);
}
