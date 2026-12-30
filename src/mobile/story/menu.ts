import {assetURL} from '../../core/gbin';
import {button,el,type Phone} from '../entry';
import {storeProfile} from '../profile';
import {cover,entry,result,sections} from './guide';
import {chapter,discoveries,episodes,outcomes,readStories,role,section,unlocked,type EpisodeId,type Lead,type Section} from './records';
import './stories.css';

export type Request={id:EpisodeId;lead:Lead;resume?:boolean};

export function portraits(node:HTMLElement){
  node.style.setProperty('--story-cast','url("'+assetURL('mobile/models/stories.webp')+'")');
}
export function portrait(index:number){
  const img=el('i','ps-face');
  img.style.backgroundPositionX=(100*index/6)+'%';
  img.setAttribute('aria-hidden','true');
  return img;
}
export function characters(ui:Phone,back:()=>void,play:(r:Request)=>void,open?:Section,preferred?:Lead) {
  const t=ui.say,p=ui.profile,book=p.stories??=readStories();
  let lead=preferred??p.lead??'maca';
  const by=(part:Section)=>episodes.filter(id=>section(id)===part);
  const finishedStory=(id:EpisodeId)=>!!(chapter(book,id,'maca')||chapter(book,id,'teo'));
  function home(){
    const list=ui.panel(t('Personajes','Characters'),back);
    list.classList.add('ps-list');
    portraits(list);
    const run=book.run;
    if(run){
      const resume=button(t('Continuar · ','Continue · ')+entry(run.id,t).title,
        ()=>play({id:run.id,lead:run.lead,resume:true}),'play','ph-big ps-go');
      resume.dataset.episodeResume=run.id;list.append(resume);
    }
    const n=episodes.filter(finishedStory).length;
    const bar=el('div','ps-bar-menu');
    const style=button(t('Vestuario','Wardrobe'),()=>ui.wardrobe(home,lead),'shirt','ps-edit');
    style.dataset.wardrobe='true';
    bar.append(el('p','ps-count',t('Historias','Stories')+'   '+n+' / '+episodes.length),style);
    const music=ui.concerts(home);
    const live=button(music.title,music.action,music.icon,'ph-row',music.detail);
    live.dataset.liveMusic='true';
    list.append(bar,live);
    for(const [i,part] of sections.entries()){
      const {name,summary,color}=cover(part,t);
      const stories=by(part),finished=stories.filter(finishedStory).length;
      const card=button(name,()=>stories.length===1?detail(stories[0],home):shelf(part),undefined,'ps-card',summary);
      card.dataset.section=part;
      card.style.setProperty('--ps-tone',color);
      card.prepend(portrait(i));
      card.append(el('b','ps-no',finished+' / '+stories.length));
      list.append(card);
    }
  }
  function shelf(part:Section){
    const c=cover(part,t),list=ui.panel(c.name,home);
    portraits(list);
    list.append(el('p','ps-deck',c.summary));
    if(part==='maca'||part==='teo'){
      list.append(button(t('Vestuario y pelo','Wardrobe and hair'),()=>ui.wardrobe(()=>shelf(part),part),'shirt','ph-row'));
    }
    if(part==='deuda'||part==='jose'){
      const choose=el('div','ps-leads');
      for(const [i,who] of (['maca','teo'] as const).entries()){
        const choice=button(who==='maca'?'Maca':'Teo',()=>{lead=who;shelf(part);},undefined,'ps-lead');
        choice.prepend(portrait(i));
        choice.dataset.playAs=who;
        choice.setAttribute('aria-pressed',String(lead===who));
        choose.append(choice);
      }
      list.append(choose);
      if(part==='deuda')list.append(el('p','ps-note',t('Maca y Teo recuerdan sus tratos por separado.','Maca and Teo each keep their own deals.')));
    }
    for(const [i,id] of by(part).entries()){
      const {title,brief}=entry(id,t),record=chapter(book,id,lead);
      const ready=unlocked(book,id,lead);
      const badge=record?result(id,record.current,t)+' · '+discoveries(book,id).length+'/'+outcomes[id].length:brief;
      const row=button(title,()=>detail(id,()=>shelf(part)),undefined,'ph-row ps-row',ready?badge:
        t('Primero completa ','First finish ')+entry(by(part)[i-1],t).title);
      row.prepend(el('b','ps-number',String(i+1).padStart(2,'0')));
      row.dataset.episode=id;row.disabled=!ready;
      if(record)row.classList.add('completed');
      list.append(row);
    }
  }
  function detail(id:EpisodeId,prev:()=>void){
    const part=section(id),c=cover(part,t),actor=role(id,lead),item=entry(id,t);
    const list=ui.panel(item.title,prev);
    portraits(list);
    const preview=el('div','ps-preview');
    preview.style.setProperty('--ps-tone',c.color);
    preview.append(portrait(sections.indexOf(part)),el('p','',item.brief));
    list.append(preview);
    if(item.intro)list.append(el('p','ps-deck',item.intro));
    const request={id,lead:actor};
    const active=book.run;
    if(active?.id===id&&active.lead===actor){
      const resume=button(t('Continuar','Continue'),()=>play({...request,resume:true}),'play','ph-big ps-go');
      resume.dataset.episodeResume=id;list.append(resume);
    }
    const confirm=()=>{
      if(!active){play(request);return;}
      ui.options(t('Cambiar de historia','Change story'),[
        {title:t('Empezar','Start')+' · '+item.title,icon:'play',action:()=>play(request)},
        {title:t('Volver','Back'),icon:'back',action:()=>detail(id,prev)}
      ],()=>detail(id,prev),t('Se perderá el punto de control de ','This replaces the checkpoint in ')+entry(active.id,t).title+'.');
    };
    const go=button(active?.id===id?t('Volver a empezar','Start again'):t('Viajar y jugar','Travel and play'),confirm,
      'play',active?.id===id?'ph-row':'ph-big ps-go');
    go.dataset.beginEpisode=id;list.append(go);
    list.append(el('p','ps-note',t('Juegas como ','Play as ')+(actor==='teo'?'Teo':'Maca')+
      t(' · Se conserva tu campaña.',' · Your campaign stays saved.')));
    if(part==='maca'||part==='teo'){
      const chosen=book.origins[part]===id;
      const select=button(chosen?t('Tu origen','Your origin'):t('Elegir como origen','Set as origin'),()=>{
        book.origins[part]=id;storeProfile(p);detail(id,prev);
      },chosen?'check':'job','ph-row',t('Escucha un recuerdo extra en esta historia.','Hear an extra memory in this story.'));
      select.dataset.storyOrigin=id;select.setAttribute('aria-pressed',String(chosen));
      list.append(select);
    }
    const record=chapter(book,id,actor),seen=discoveries(book,id);
    if(seen.length){
      const f=el('p','ps-count',t('Finales','Endings')+'   '+seen.length+' / '+outcomes[id].length);
      if(record?.best)f.append('   ·   '+record.best.toFixed(1)+' s');
      list.append(f);
      for(const ending of outcomes[id]){
        list.append(el('p','ps-ending',seen.includes(ending)?'✓   '+result(id,ending,t):t('Por descubrir','Undiscovered')));
      }
    }
  }
  if(open&&open!=='blindado')shelf(open);else home();
}
