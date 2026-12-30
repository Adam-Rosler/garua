// Use public landmark permalinks. No remote scripts or lookups, no map
// coordinates, room codes, drafts or query strings travel to another site.
import {readCards,type Choice} from './card';

const places = [
  ['kennedy','parque-john-f-kennedy'],
  ['church','iglesia-matriz-virgen-milagrosa'],
  ['huaca_kerb','huaca-pucllana'],
  ['faro_door','faro-de-la-marina'],
] as const;

export function tinyLima(place:string){
  const found=places.find(([key])=>key===place);
  return found?'https://tinylima.com/#'+found[1]:null;
}

const endings:Choice[]=[
  {
    place:'kennedy',
    text:{es:'El gato en la banca',en:'The cat on the bench'},
    goal:{es:'Deja la foto en el parque Kennedy',en:'Leave the print in Parque Kennedy'},
    ending:{
      es:'El fotógrafo se ríe. «Panetón, pe. El único que salía en todas las fotos del parque sin pagar».',
      en:'The photographer laughs. “That’s Panetón. Only one who got into every photo in the park for free.”'
    }
  },
  {
    place:'church',
    text:{es:'El vestido en la puerta',en:'The dress in the doorway'},
    goal:{es:'Busca al fotógrafo junto a la iglesia',en:'Meet the photographer by the church'},
    ending:{
      es:'«¿Mi boda? Mira bien». La novia está en zapatillas. «Esa era mi mamá, fugándose del ensayo para verme correr».',
      en:'“My wedding? Look closer.” The bride is wearing sneakers. “That’s my mum, sneaking out of rehearsal to watch me race.”'
    }
  },
  {
    place:'huaca_kerb',
    text:{es:'La bicicleta contra el adobe',en:'The bicycle by the adobe wall'},
    goal:{es:'Lleva la foto a la entrada de la Huaca Pucllana',en:'Take the print to the entrance of Huaca Pucllana'},
    ending:{
      es:'El fotógrafo señala la bici. «La vendí para comprar mi primera cámara». Le das la foto. «Pucha. Ya tengo las dos».',
      en:'He points at the bike. “I sold her to buy my first camera.” You hand him the print. “Damn. Now I’ve got both.”'
    }
  },
  {
    place:'faro_door',
    text:{es:'Las dos sombras en el faro',en:'Two shadows by the lighthouse'},
    goal:{es:'Devuelve la foto en el Faro de la Marina',en:'Return the print at La Marina lighthouse'},
    ending:{
      es:'«Mi hermano y yo». Saca una foto del bolsillo. Mismo minuto, misma luz. La otra mitad del rollo la tenía él.',
      en:'“My brother and me.” He pulls a photo out of his pocket. Same minute, same light. He had the other half of the roll.'
    }
  }
];

// A visitor can arrive at any of the four places and play one of the
// three remaining routes. A saved private draft always takes precedence.
export function fromLandmark(slug:string|null) {
  const start=places.find(([,link])=>link===slug)?.[0];
  if(!start)return null;
  return readCards([{
    id:'rollo_'+start,start,
    title:{es:'La última copia',en:'The last print'},
    description:{
      es:'Una lata de galletas llena de negativos. Al fondo, un sobre con tu nombre y una foto que el viejo del laboratorio nunca entregó.',
      en:'A biscuit tin full of negatives. At the bottom, an envelope with your name and a print the old man at the darkroom never delivered.'
    },
    question:{es:'La pista está en la foto. ¿Qué reconoces?',en:'There’s a clue in the photo. What do you recognize?'},
    options:endings.filter(o=>o.place!==start)
  }],true)[0];
}

