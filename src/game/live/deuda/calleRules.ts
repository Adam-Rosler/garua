// Pure rules, constants and bilingual dialogue for the street cupo confrontation at the fruit stand.
// Shared between desktop (src/game/live/deuda/calle.ts) and phone (src/mobile/barrio/cupo.ts).
// Adults only, fictional names only.

export const CUPO = 60;
export const SCHOOL_CLEARANCE = 150;
export const CUPO_HOURS: readonly [number, number] = [9, 21.5];

export type CalleRole = 'cobra' | 'cobra2' | 'casera2';
export type CalleRow = readonly [who: CalleRole, mood: string, es: string, en: string];
export type CalleChoice = 'step' | 'film' | 'pay' | 'walk';

export const CALLE_NAMES: Record<CalleRole, readonly [es: string, en: string]> = {
  cobra: ['Cobrador', 'Collector'],
  cobra2: ['El otro', 'The other one'],
  casera2: ['Casera', 'Fruit seller'],
};

export const CALLE_PROMPT: readonly [es: string, en: string] = [
  'Dos cobradores. Una casera. Tú.',
  'Two collectors. A fruit seller. You.',
];

export const CALLE_CHOICES: Record<CalleChoice, readonly [es: string, en: string]> = {
  step: ['«Déjenla en paz.»', '“Leave her alone.”'],
  film: ['Sacar el celular y grabar', 'Take out your phone and film'],
  pay: [`Pagar por ella: S/ ${CUPO}`, `Pay for her: S/ ${CUPO}`],
  walk: ['Seguir caminando', 'Keep walking'],
};

export const CALLE_TEXT = {
  calle_cobro_a: [
    ['cobra', 'cold', 'Casera, hoy toca. La seguridad no es gratis.', 'It’s that day again, love. Security isn’t free.'],
    ['casera2', 'nervous', 'Señor, recién abro. No he vendido ni una palta.', 'Sir, I’ve only just opened. I haven’t sold a single avocado.'],
    ['cobra2', 'gruff', 'Qué pena esas paltas, tan ordenaditas. Se caen al toque.', 'Shame about those avocados, all lined up. They fall over so easily.'],
  ],
  calle_cobro_b: [
    ['cobra', 'silky', 'Buenas, casera. Venimos por la colaboración voluntaria obligatoria.', 'Evening, love. We’re here for the compulsory voluntary contribution.'],
    ['casera2', 'outraged', '¿Otra vez? ¡Si ayer vino uno flaco y le di!', 'Again? A skinny one came yesterday and I paid him!'],
    ['cobra2', 'annoyed', '¿Un flaco? Ese no es de nosotros. Puta, ya hasta el cupo lo piratean.', 'A skinny one? He’s not with us. Shit, now they’re even pirating the protection racket.'],
  ],
  calle_mira: [['cobra', 'suspicious', '¿Se te perdió algo? Sigue caminando, pe.', 'Lost something? Keep walking.']],
  calle_paga: [['cobra', 'silky', 'Así da gusto. José le manda saludos, casera.', 'A pleasure. José sends his regards, love.']],
  calle_seva: [['cobra', 'uneasy', 'Tranqui, causa, tranqui. Ya nos íbamos. Vámonos, huevón.', 'Easy, pal, easy. We were just leaving. Come on, dumbass.']],
  calle_noseva: [['cobra', 'amused', '¿Y tú quién chucha eres? ¿El defensor del pueblo?', 'And who the fuck are you? The ombudsman?']],
  calle_graba: [
    ['cobra2', 'worried', 'Oe, está grabando. Mi señora ve esos videos.', 'Hey, that’s a camera. My wife watches those videos.'],
    ['cobra', 'panicked', '¡Tápate la cara, cojudo! ¡Vamos, vamos!', 'Cover your face, dumbass! Go, go!'],
  ],
  calle_gracias: [['casera2', 'touched', 'Gracias, de verdad. Llévese una bolsita, no me diga que no.', 'Thank you, really. Take a little bag, and don’t you say no.']],
  calle_nadie: [['casera2', 'bitter', 'Mirar también es gratis, ¿no?', 'Watching’s free too, is it?']],
} as const satisfies Record<string, readonly CalleRow[]>;

export type CalleRef = keyof typeof CALLE_TEXT;

export function calleLineId(ref: CalleRef, index: number): string {
  return `deuda_${ref}_${index}`;
}

export function calleEligibleHour(hour: number): boolean {
  return hour >= CUPO_HOURS[0] && hour < CUPO_HOURS[1];
}

export interface CalleResolution {
  mode: 'backdown' | 'brawl' | 'film' | 'pay' | 'walk';
  cost: number;
  rep: number;
  helped: boolean;
}

export function calleOutcome(choice: CalleChoice, known: boolean): CalleResolution {
  switch (choice) {
    case 'step':
      return known
        ? { mode: 'backdown', cost: 0, rep: 4, helped: true }
        : { mode: 'brawl', cost: 0, rep: 5, helped: true };
    case 'film':
      return { mode: 'film', cost: 0, rep: 3, helped: true };
    case 'pay':
      return { mode: 'pay', cost: CUPO, rep: 2, helped: true };
    default:
      return { mode: 'walk', cost: 0, rep: -2, helped: false };
  }
}
