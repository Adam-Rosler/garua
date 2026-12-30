import {button,el,type Phone} from '../entry';
import {dedication,hours,liveMusic,locations,title,venues,type VenueId} from './guide';
import {band as artist} from '../../game/live/rock/real';
import {medal,rank,reputation,type Instrument} from './records';

export function lineup(ui:Phone,back:()=>void,start:(v:VenueId)=>void){
  const {say:t,profile}=ui, list=ui.panel(liveMusic(t),back);
  const scores=profile.shows??{};
  const best=(instrument:Instrument)=>{
    const s=scores[instrument];
    return s?s.best+'% · '+rank(medal(instrument,s.best),t):'—';
  };
  const band=el('p','ph-description',dedication(t));
  list.append(band);
  function venue(id:VenueId){
    const festival=id==='el_suche';
    const btn=button(festival?artist+' · '+title(id,t):venues[id].name,()=>start(id),'play','ph-row',
      (festival?venues[id].name+'  ·  ':'')+hours(id,t));
    btn.dataset.show=id;
    list.append(btn);
  }
  venue('el_suche');
  const info=el('p','ph-description',t('Mezcla el sonido y dirige las luces o mira el concierto.','Mix the sound and cue the lights or watch the concert.')+
    (scores.lights?'  '+t('Luces ','Lights ')+best('lights'):''));
  info.style.marginTop='10px';
  const duo=el('h3','',title('salazar',t)+' · Violeta & Mauro');
  duo.style.marginBottom='8px';
  list.append(info,duo,el('p','ph-description',t('Acompaña el vals con palmas o con el segundo cajón.','Join the waltz with handclaps or a second cajón.')+
    (scores.palmas||scores.cajon?'  '+t('Palmas ','Claps ')+best('palmas')+'  ·  Cajón '+best('cajon'):'')));
  for(const id of locations.slice(1))venue(id);
  const total=el('p','ph-description',t('Reputación musical','Music reputation')+'   '+reputation(scores)+'/2  ·  '+
    t('Entrada libre. Al salir vuelves a tu partida.','Free entry. Return to your game when you leave.'));
  total.style.marginTop='12px';list.append(total);
}
