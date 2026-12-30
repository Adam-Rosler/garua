// What everybody says. The lines join the screenplay when the module is loaded.
import { blocks, lines } from '../../dialog';

/** The driver of the armoured truck, and the voice of the other side. */
export const GUARD = 'Don Wilmer', BOSS = 'El Jefe';

type Row = [who: string, mood: string, es: string, en: string];
const SCRIPT: Record<string, Row[]> = {
  radio: [['hernando', 'radio', 'Radio Neblina, diez y media de la noche. En la Costa Verde, garúa, mar picado y un camión del Banco Tumi que avanza más lento que mi pensión.', 'Radio Neblina, half past ten at night. On the Costa Verde: drizzle, a rough sea, and a Banco Tumi truck moving slower than my pension.']],
  behind: [['maca', 'dry', 'Con ese camión delante, hasta las gaviotas me pasan.', 'Behind that truck, even the seagulls overtake me.']],
  plates: [['maca', 'focused', 'Dos camionetas con la placa en blanco. En Lima, eso es una escolta o es un problema.', 'Two trucks with blank plates. In Lima, that is either an escort or a problem.']],
  box: [[BOSS, 'shouting', '¡Ciérrale! ¡Ciérrale! ¡Don José quiere esas cajas hoy!', 'Close him in! Close him in! Don José wants those boxes tonight!']],
  paint: [[GUARD, 'alarmed', '¡Central, aquí Tumi Cuatro! ¡Nos están rayando la pintura! ¡A balazos!', 'Base, this is Tumi Four! They are scratching the paint! With bullets!']],
  tello: [
    ['tello', 'phone', 'Maca, dime que no estás en la Costa Verde.', 'Maca, tell me you are not on the Costa Verde.'],
    ['maca', 'dry', 'No estoy en la Costa Verde.', 'I am not on the Costa Verde.'],
    ['tello', 'phone', 'Te escucho el motor. Estoy a tres minutos. No hagas nada.', 'I can hear the engine. I am three minutes away. Do nothing.'],
    ['maca', 'focused', 'Tarde, capitana. Viejito ya metió tercera.', 'Too late, captain. Viejito is already in third.'],
  ],
  // At the wheel
  hit: [
    ['maca', 'dry', 'Con cariño.', 'With love.'],
    ['maca', 'focused', 'Permiso, permiso, que voy apurada.', 'Excuse me, excuse me, I am in a hurry.'],
    ['maca', 'dry', 'Eso lo paga el seguro. Si tuviera.', 'The insurance covers that. If I had any.'],
    ['maca', 'tense', 'Aguanta, Viejito. Después te llevo al planchador.', 'Hold on, Viejito. I will take you to the body shop later.'],
  ],
  weak: [
    [GUARD, 'alarmed', '¡La puerta ya está bailando huaino!', 'The door is already dancing a huayno!'],
    [GUARD, 'alarmed', '¡Señorita del taxi! ¡Sáquemelos de encima!', 'Taxi lady! Get them off me!'],
  ],
  far: [['maca', 'tense', 'Se me va, se me va.', 'I am losing it, I am losing it.']],
  one: [['maca', 'dry', 'Una menos. ¿Quién sigue?', 'One down. Who is next?']],
  two: [
    [GUARD, 'relieved', '¡Dios la bendiga! ¿Cuánto le debo por la carrera?', 'God bless you! How much is the fare?'],
    ['maca', 'dry', 'No cante victoria. Vienen más.', 'Do not celebrate. More are coming.'],
  ],
  units: [
    ['tello', 'phone', 'Ya los veo. ¿Quién va manejando ese taxi?', 'I see them. Who is driving that taxi?'],
    ['maca', 'dry', 'Nadie que usted conozca, capitana.', 'Nobody you know, captain.'],
  ],
  // The stop
  tyre: [[GUARD, 'alarmed', '¡Nos quedamos en llanta!', 'We are down to the rims!']],
  boxes: [[BOSS, 'shouting', '¡Solo las cajas! ¡Al hombre déjenlo!', 'Just the boxes! Leave the man!']],
  smoke: [[GUARD, 'alarmed', '¡Oigan! ¡La puerta no abre! ¡Y aquí huele a anticucho, y no hay anticucho!', 'Hey! The door will not open! It smells of barbecue in here, and there is no barbecue!']],
  torn: [['maca', 'tense', 'Las cajas se van. El señor no.', 'The boxes are leaving. The man is not.']],
  // Rescue
  pull: [[GUARD, 'breathless', '¡Jale, señorita! ¡Con ganas, como puerta de combi!', 'Pull, miss! Hard, like a minibus door!']],
  out: [
    [GUARD, 'breathless', 'Gracias. Gracias. ¡Mi táper!', 'Thank you. Thank you. My lunch box!'],
    ['maca', 'dry', '¿Su qué?', 'Your what?'],
    [GUARD, 'alarmed', 'Mi táper. Es de mi señora. Si llego sin el táper, mejor me quedo en el camión.', 'My lunch box. It is my wife\'s. If I go home without it, I had better stay in the truck.'],
  ],
  go: [['maca', 'tense', 'Por un táper. Viejito, si no vuelvo, cobra la carrera.', 'For a lunch box. Viejito, if I do not come back, collect the fare.']],
  leave: [['maca', 'firm', 'Yo hablo con su señora. Camine.', 'I will talk to your wife. Walk.']],
  hurry: [['maca', 'focused', 'Camine, don Wilmer. Sin mirar atrás, que eso solo sale bien en las películas.', 'Walk, Don Wilmer. No looking back. That only works in films.']],
  dinner: [
    [GUARD, 'relieved', 'Arroz con pollo. Todavía está calientito.', 'Chicken and rice. Still nice and warm.'],
    ['maca', 'dry', 'Con ese incendio, qué milagro.', 'With that fire, what a miracle.'],
    ['tello', 'firm', '¿Y las cajas?', 'And the boxes?'],
    ['maca', 'calm', 'Se fueron.', 'Gone.'],
    ['tello', 'firm', '¿Y el chofer?', 'And the driver?'],
    ['maca', 'warm', 'Cenando.', 'Having dinner.'],
    ['tello', 'warm', 'Entonces salió bien.', 'Then it went well.'],
  ],
  sorry: [
    [GUARD, 'tired', 'Treinta años de casado, señorita. Hoy duermo en el sofá.', 'Thirty years married, miss. Tonight I sleep on the sofa.'],
    ['maca', 'warm', 'Pero duerme, don Wilmer.', 'But you do sleep, Don Wilmer.'],
    ['tello', 'firm', '¿Y las cajas?', 'And the boxes?'],
    ['maca', 'dry', 'Pesaban menos que él. Había que escoger.', 'They weighed less than he does. I had to choose.'],
    ['tello', 'warm', 'Escogiste bien.', 'You chose well.'],
  ],
  // Who sent the boxes, and who sent the men to steal them. José is never seen
  // here: a signature, a rule nobody breaks, and a message at the end.
  note: [[GUARD, 'conspiratorial', 'Y debajo del arroz guardé la guía. Remite: Grupo Farallón. Autoriza: José.', 'And under the rice I hid the delivery note. From: Grupo Farallón. Authorised by: José.']],
  memory: [[GUARD, 'conspiratorial', 'La guía se quemó, pero me la sé. Remite: Grupo Farallón. Autoriza: José.', 'The delivery note burned, but I know it by heart. From: Grupo Farallón. Authorised by: José.']],
  jose: [
    ['maca', 'doubtful', '¿José qué?', 'José what?'],
    [GUARD, 'serious', 'José nomás. Mi gerente se pone de pie cuando lo nombra. Y eso que es por teléfono.', 'Just José. My manager stands up when he says the name. And that is over the phone.'],
    ['tello', 'firm', 'Los de las camionetas también son suyos. Mañana el fiscal abría esas cajas, así que se mandó robar a sí mismo.', 'The men in those trucks are his too. The prosecutor was opening those boxes tomorrow, so he had himself robbed.'],
    ['maca', 'tense', '¿Y Farallón?', 'And Farallón?'],
    ['tello', 'cold', 'Farallón tiene un dueño en los papeles. Y después tiene a José.', 'Farallón has an owner on paper. And then it has José.'],
  ],
  book: [
    ['maca', 'focused', 'Y debajo, un cuaderno. «Farallón: licencias, obras, silencio». La misma firma en cada hoja. José.', 'And underneath, a notebook. “Farallón: permits, works, silence.” The same signature on every page. José.'],
    [BOSS, 'alarmed', 'Ciérrelo, señora. Por favor. Don José nos mandó a traerlo, no a leerlo.', 'Close it, lady. Please. Don José sent us to fetch it, not to read it.'],
    ['maca', 'doubtful', '¿El camión era de él?', 'The truck was his?'],
    [BOSS, 'resigned', 'El camión, las monedas y nosotros.', 'The truck, the coins and us.'],
  ],
  power: [
    ['tello', 'serious', 'Este cuaderno pesa más que las cajas. José no trabaja para Farallón, Maca. Farallón trabaja para José.', 'This notebook weighs more than the boxes. José does not work for Farallón, Maca. Farallón works for José.'],
    ['maca', 'tense', 'Entonces va a querer que se lo devuelvan.', 'Then he will want it back.'],
    ['tello', 'cold', 'Sí. Y ya sabe en qué taxi se fue.', 'Yes. And he already knows which taxi it left in.'],
  ],
  // Getaway
  cusi: [
    ['maca', 'focused', '¡Cusi! ¡Hay un señor en el camión!', 'Cusi! There is a man in the truck!'],
    ['cusi', 'excited', '¡Lo saco yo! ¡Tengo extintor! ¡Vencido, pero tengo!', 'I will get him out! I have an extinguisher! Expired, but I have it!'],
  ],
  taxi: [
    [BOSS, 'shouting', '¡Otra vez el taxi!', 'The taxi again!'],
    [BOSS, 'shouting', '¿Nadie le puede decir que no a esa señora?', 'Can nobody say no to that woman?'],
  ],
  drop: [['maca', 'dry', 'Se les cayó el vuelto.', 'They dropped their change.']],
  end: [
    [BOSS, 'breathless', 'Ya, ya. Nos rendimos. ¿Nos lleva al hospital?', 'All right, all right. We give up. Can you take us to a hospital?'],
    ['maca', 'dry', 'Es tarifa nocturna.', 'It is the night rate.'],
  ],
  coins: [['maca', 'dry', 'Cuarenta kilos de monedas de diez céntimos. El golpe del siglo.', 'Forty kilos of ten-cent coins. The heist of the century.']],
  returned: [
    ['tello', 'firm', 'El banco dice que eran tres cajas.', 'The bank says there were three boxes.'],
    ['maca', 'calm', 'Tres. Cuéntelas usted, que a mí me da flojera.', 'Three. You count them, I cannot be bothered.'],
    ['tello', 'warm', 'Honesta y en taxi. No me lo van a creer en la comisaría.', 'Honest, and in a taxi. They will never believe me at the station.'],
  ],
  kept: [
    ['tello', 'firm', 'El banco dice que eran tres cajas. Yo veo dos.', 'The bank says there were three boxes. I see two.'],
    ['maca', 'calm', 'La Costa Verde es larga, capitana. Y tiene baches.', 'The Costa Verde is long, captain. And full of potholes.'],
    ['tello', 'cold', 'Qué curioso. Tu maletero está bien bajito.', 'How curious. Your boot is sitting very low.'],
    ['maca', 'dry', 'Es la suspensión. Pobre Viejito.', 'It is the suspension. Poor Viejito.'],
  ],
};

export const line = (id: string) => 'blindado_' + id;
export function learn() {
  for (const [id, rows] of Object.entries(SCRIPT)) {
    blocks[line(id)] = rows.map(([who, mood, es, en], i) => {
      const key = `${line(id)}_${i}`;
      lines.set(key, { id: key, who, es, en, mood });
      return key;
    });
  }
}
