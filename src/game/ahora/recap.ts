/** One or two sentences on what has happened, for whoever comes back to the story after a while. Shared with the menus. */
import type { L } from '../types';
export { CHAPTERS, chapterLine, chapterOf } from './chapters';
const R: Record<string, readonly [string, string]> = {
  m01: ['Una vela roja y blanca apareció flotando en la Costa Verde. Es la de Beto, tu hermano.', 'A red and white wing was found floating off the Costa Verde. It belongs to Beto, your brother.'],
  m02: ['Beto está vivo: alguien soltó las hebillas a mano y hay huellas hasta la pista. En la arena había un aparato de un tal Teo Zárate.', 'Beto is alive: somebody undid the buckles by hand, and footprints lead to the road. On the sand lay a device that belongs to one Teo Zárate.'],
  m03: ['Encontraste a Teo, piloto y amigo de Beto. Le prestó una vela para volar antes del amanecer.', 'You found Teo, a pilot and a friend of Beto’s. He lent him a wing to fly before dawn.'],
  m04: ['Desde el aire vieron lo que Beto buscaba: una puerta en el acantilado y cisternas del Grupo Farallón que meten agua.', 'From the air you saw what Beto was after: a door in the cliff, and Grupo Farallón’s tankers taking water in.'],
  m05: ['Doña Elvira te dio el nombre: Renzo Balarezo, dueño de Farallón, paga las cisternas. La plata la pone un tal José. Beto tenía un cuarto en La Esquina.', 'Doña Elvira gave you the name: Renzo Balarezo, who owns Farallón, pays for the tankers. The money comes from a man called José. Beto had a room at La Esquina.'],
  m06: ['En el cuarto 304 había fotos del acantilado, un carné de la ingeniera Noemí Arrieta y la boleta de un collar de gato. Los hombres de Farallón llegaron detrás de ti.', 'In room 304 you found photos of the cliff, the badge of an engineer called Noemí Arrieta and the receipt for a cat collar. Farallón’s men came right after you.'],
  m07: ['Teo sacó la camioneta del mayor Zubiate. En la maletera había muestras de roca del acantilado.', 'Teo took Major Zubiate’s pickup. There were rock samples from the cliff in the back.'],
  m08: ['La gata Milka llevaba en el collar una memoria con las fotos de Beto. La última señala el faro.', 'Milka the cat was carrying a memory card with Beto’s photos in her collar. The last one points to the lighthouse.'],
  m09: ['Desde el faro fotografiaron a Zubiate y seis bombas de agua. Don Hilario les dio una nota de Beto: la Huaca Pucllana.', 'From the lighthouse you photographed Zubiate and six water pumps. Don Hilario handed you a note from Beto: Huaca Pucllana.'],
  m10: ['Encontraste a la ingeniera Noemí, que denunció el peligro del acantilado. Ahora se esconde donde Doña Elvira.', 'You found Noemí, the engineer who reported the danger in the cliff. She is hiding at Doña Elvira’s now.'],
  m11: ['¡Beto apareció! Estuvo seis días escondido en la bodega de Doña Elvira. Falta el disco negro con las pruebas.', 'Beto is back! He spent six days hidden in Doña Elvira’s shop. What is missing is the black drive with the proof.'],
  m12: ['Recuperaste el disco negro delante de las narices de Zubiate. Solo se abre con la llave de Noemí.', 'You got the black drive back under Zubiate’s nose. It only opens with Noemí’s key.'],
  m13: ['Sacaste la llave del piso quince de la torre y saltaste con Teo desde la terraza.', 'You took the key from the fifteenth floor of the tower and jumped off the terrace with Teo.'],
  m14: ['La capitana Tello vio las pruebas. En el puente los atacaron, y tres de los atacantes tenían placa de policía.', 'Captain Tello has seen the proof. You were attacked on the bridge, and three of the attackers carried police badges.'],
  m15: ['En el túnel hay seis bombas y cuarenta cargas. Mañana a las once de la noche quieren tumbar el acantilado. Tienen a Beto.', 'There are six pumps and forty charges in the tunnel. Tomorrow at eleven at night they mean to bring the cliff down. They have Beto.'],
  m16: ['Hablaste por la radio y toda Lima te escuchó. Ahora hay que sacar a la gente del parque.', 'You spoke on the radio and all of Lima heard you. Now everybody has to get out of the park.'],
  m17: ['El parque quedó vacío a tiempo. Queda una persona adentro: Beto.', 'The park was cleared in time. One person is still inside: Beto.'],
  m18: ['Sacaste a Beto del túnel. Falta una cosa: volar una vez más, todos juntos.', 'You got Beto out of the tunnel. One thing is left: to fly once more, all together.'],
};
/** what happened up to and including this chapter */
export const recap = (id: string): L | null => { const r = R[id]; return r ? { es: r[0], en: r[1] } : null; };
