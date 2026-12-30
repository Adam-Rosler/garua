// Pure scoring, patience, payout, medal, order sequence and bilingual dialogue for «Corazón a la brasa».
// Shared between desktop (src/game/live/sabor/brasa.ts + lines.ts) and phone (src/mobile/barrio/grill.ts).

export type BrasaLine = readonly [es: string, en: string];
export type BrasaSay = readonly (readonly [who: 'p' | 'n', line: BrasaLine])[];

export const BRASA_PRICE = 7;
export const BRASA_MEDAL_LIMITS: readonly [number, number, number] = [.8, .6, .4];
export const BRASA_MEDAL_PAY: readonly [number, number, number] = [10, 25, 45];
export const BRASA_WANT: readonly (readonly number[])[] = [
  [2, 1, 2, 1, 2],
  [2, 2, 1, 2, 3],
  [2, 2, 3, 2, 3],
];

export const BRASA_ASK: readonly BrasaLine[] = [
  ['Bien doradito, tía. O sobrina. Quien sea.', 'Nice and golden, auntie. Or niece. Whoever you are.'],
  ['Con harto ají, que vengo de una reunión.', 'Plenty of chilli. I’ve just come out of a meeting.'],
  ['Sin quemar, ¿ah? Que carbón ya respiré en el micro.', 'Not burnt, mind. I’ve breathed enough soot on the bus.'],
  ['Huele desde la iglesia. El padre pidió que le lleve.', 'You can smell it from the church. The priest wants some too.'],
  ['Dame lo que más te guste a ti.', 'Give me whichever you like best.'],
];

export const BRASA_YES: readonly BrasaLine[] = [
  ['¡Buenazo! Se deshace.', 'Superb! It melts.'],
  ['Esto sí es domingo.', 'Now this is a Sunday.'],
  ['¡Qué punto! ¿Quién te enseñó?', 'Cooked just right! Who taught you?'],
];

export const BRASA_MEH: readonly BrasaLine[] = [
  ['Se deja comer.', 'It’s edible.'],
  ['Le faltó cariño. O tiempo.', 'It needed more love. Or time.'],
];

export const BRASA_NO: readonly BrasaLine[] = [
  ['Esto es una suela con palito.', 'This is a shoe sole on a stick.'],
  ['Me voy, se me hizo de noche esperando.', 'I’m off, it got dark while I waited.'],
];

export const BRASA_OPEN: readonly BrasaSay[] = [
  [
    ['p', ['Me quemé la mano. Treinta años con la parrilla y recién hoy me muerde.', 'I’ve burnt my hand. Thirty years at this grill and today it bites me.']],
    ['n', ['Eso no es cocina, vecina. Son señales de humo.', 'That isn’t cooking, neighbour. It’s smoke signals.']],
    ['p', ['Y lo suyo es pescado con miedo al fuego. Ven, ponte aquí. No me quemes el apellido.', 'And yours is fish that’s scared of fire. Come, stand here. Don’t burn my good name.']],
  ],
  [
    ['n', ['Apuesto mi sombrilla a que hoy se le quema la mitad.', 'I’ll bet my parasol that half of it burns today.']],
    ['p', ['¿La celeste? Trato. Me combina con el humo.', 'The sky-blue one? Deal. It goes with the smoke.']],
    ['p', ['Ya oíste. Hoy no jugamos por la propina, jugamos por la sombra.', 'You heard. Tonight we’re not playing for tips, we’re playing for shade.']],
  ],
  [
    ['n', ['Se me derritió el hielo. Me queda la leche de tigre y la vergüenza.', 'My ice has melted. All I have left is tiger’s milk and shame.']],
    ['p', ['Traiga. La vergüenza no, la leche de tigre.', 'Bring it here. Not the shame, the tiger’s milk.']],
    ['p', ['Anticucho con chorrito de limón y mar. Si sale mal, fue idea de él.', 'Anticucho with a splash of lime and sea. If it goes wrong, it was his idea.']],
  ],
];

export const BRASA_SHUT: readonly (readonly [good: BrasaSay, bad: BrasaSay])[] = [
  [
    [
      ['n', ['Probé uno. Por control de calidad. Está… correcto.', 'I tried one. For quality control. It’s… acceptable.']],
      ['p', ['Se comió cuatro. Los conté.', 'He ate four. I counted.']],
    ],
    [
      ['p', ['Se nos fue la mano. Mañana hay más corazón, siempre hay más corazón.', 'We overdid it. There’s more heart tomorrow, there’s always more heart.']],
    ],
  ],
  [
    [
      ['n', ['Aquí está la sombrilla. Cuídela, que tiene más mar que yo.', 'Here’s the parasol. Look after it, it has seen more sea than I have.']],
      ['p', ['Póngala entre los dos carritos. Da para los dos.', 'Put it between the two carts. There’s shade for both.']],
    ],
    [
      ['n', ['Me quedo con mi sombrilla. Pero me quedo a cenar.', 'I’m keeping my parasol. But I’m staying for dinner.']],
      ['p', ['Paga completo, vecino.', 'Full price, neighbour.']],
    ],
  ],
  [
    [
      ['n', ['¿Cómo le ponemos? ¿Fuego y Mar?', 'What shall we call it? Fire and Sea?']],
      ['p', ['Mar y Fuego. La esquina la vi yo primero.', 'Sea and Fire. I saw this corner first.']],
      ['n', ['Treinta años peleando por una esquina, y las esquinas tienen dos lados.', 'Thirty years fighting over a corner, and corners have two sides.']],
    ],
    [
      ['p', ['Le falta. Pero la idea respira. Vuelve otra noche.', 'Not there yet. But the idea is breathing. Come back another night.']],
    ],
  ],
];

/** Seconds a waiting customer stays patient for an order of `skewers` on evening `chapter` (0..2). */
export function brasaOrderTime(skewers: number, chapter: number): number {
  return 26 + skewers * 9 - chapter * 3;
}

/** Per-skewer quality feedback matching desktop brasa.ts. */
export function brasaSkewerCall(q: number, maxSide: number): 'good' | 'ok' | 'burnt' | 'raw' {
  if (q > .8) return 'good';
  if (q > .5) return 'ok';
  return maxSide > 1.2 ? 'burnt' : 'raw';
}

export interface BrasaOrderResult {
  served: boolean;
  happy: boolean;
  sale: number;
  tip: number;
  total: number;
  reaction: 'yes' | 'meh' | 'no';
}

/** Order payout & customer satisfaction using desktop brasa.ts exact arithmetic. */
export function brasaOrderResult(skewers: number, scores: readonly number[], patience: number): BrasaOrderResult {
  const served = scores.length >= skewers && skewers > 0;
  if (!served) return { served: false, happy: false, sale: 0, tip: 0, total: 0, reaction: 'no' };
  const avg = scores.reduce((a, v) => a + v, 0) / skewers;
  const happy = avg > .8;
  const tip = happy ? Math.round((1 + patience * 3) * 2) / 2 : 0;
  const sale = BRASA_PRICE * skewers * (avg > .45 ? 1 : .5);
  return { served: true, happy, sale, tip, total: sale + tip, reaction: happy ? 'yes' : 'meh' };
}

/** 3 gold, 2 silver, 1 bronze, 0 none. Exact match with desktop medal(happy / total, [.8, .6, .4]). */
export function brasaMedal(happy: number, total: number): 0 | 1 | 2 | 3 {
  if (total <= 0) return 0;
  const ratio = happy / total;
  for (let i = 0; i < 3; i++) if (ratio >= BRASA_MEDAL_LIMITS[i]) return (3 - i) as 1 | 2 | 3;
  return 0;
}

/** Medal bonus difference paid when improving on a previous best medal. */
export function brasaMedalBonus(prevMedal: number, nextMedal: number): number {
  let bonus = 0;
  for (let i = Math.max(0, prevMedal); i < nextMedal; i++) bonus += BRASA_MEDAL_PAY[i] ?? 0;
  return bonus;
}

export const BRASA_ASK_VOICES = ['cliente_a', 'clienta_a', 'cliente_b', 'clienta_b', 'cliente_a'] as const;
export const BRASA_YES_VOICES = ['cliente_a', 'clienta_a', 'cliente_b'] as const;
export const BRASA_MEH_VOICES = ['cliente_a', 'clienta_a'] as const;
export const BRASA_NO_VOICES = ['cliente_a', 'cliente_b', 'clienta_a', 'clienta_b'] as const;
