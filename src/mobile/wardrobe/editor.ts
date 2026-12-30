import {button,el,type Phone} from '../entry';
import type {Lead} from '../story/records';
import {parts,plain,readLooks,type Look,type Part,type Wardrobe} from './choices';
import {swatches,hairLabels,clothLabels} from './palette';
import {mirror} from './mirror';
import './editor.css';

const labels=clothLabels;

export function editor(ui:Phone,initial:Lead,back:()=>void,save:(looks?:Wardrobe)=>Promise<void>){
  const t=ui.say;
  const looks:Record<Lead,Look>={
    maca:{...plain(),...ui.profile.looks?.maca},teo:{...plain(),...ui.profile.looks?.teo}
  };
  let lead=initial,part:Part='top',draw:Awaited<ReturnType<typeof mirror>>|undefined;
  const titles:Record<Part,string>={
    top:t('Casaca','Jacket'),bottom:t('Pantalón','Pants'),shoes:t('Calzado','Shoes'),
    hair:t('Pelo','Hair'),skin:t('Piel','Skin')
  };
  const list=ui.panel(t('Vestuario','Wardrobe'),back);
  list.classList.add('pw');
  const leads=el('div','pw-leads'),tabs=el('div','pw-tabs'),rack=el('div','pw-rack');
  const preview=el('div','pw-view'),canvas=el('canvas','pw-mirror');
  const busy=el('span','pw-busy',t('Cargando…','Loading…'));
  preview.append(canvas,busy);
  const selected=el('p','pw-color');
  selected.setAttribute('role','status');
  const colors=el('div','pw-colors'),tools=el('div','pw-tools');
  rack.append(selected,colors);
  const update=()=>{
    for(const el of leads.children)el.setAttribute('aria-pressed',String(el.getAttribute('data-dress')===lead));
    for(const el of tabs.children)el.setAttribute('aria-pressed',String(el.getAttribute('data-part')===part));
    const n=looks[lead][part];
    for(const el of colors.children)el.setAttribute('aria-pressed',String(el.getAttribute('data-swatch')===String(n)));
    selected.textContent=colors.children[n].getAttribute('aria-label');
    preview.setAttribute('aria-label',lead==='maca'?'Maca':'Teo');
    draw?.(lead,looks[lead],part);
  };
  const swatchName=(index:number,hex:string)=>{
    if(!index)return t('Original','Original');
    if(part==='hair')return t(hairLabels[index].es,hairLabels[index].en);
    if(part==='skin')return t('Tono ','Tone ')+index;
    return labels[hex]?t(...labels[hex]):hex;
  };
  const show=()=>{
    colors.replaceChildren();
    for(const [index,hex] of swatches[part].entries()){
      const title=swatchName(index,hex);
      const swatch=button(title,()=>{looks[lead][part]=index;update();},undefined,'pw-swatch');
      swatch.dataset.swatch=String(index);
      swatch.style.setProperty('--pw-swatch',hex||'#28393e');
      swatch.title=title;
      colors.append(swatch);
    }
    update();
  };
  for(const id of ['maca','teo'] as const){
    const b=button(id==='maca'?'Maca':'Teo',()=>{lead=id;update();},undefined,'pw-lead');
    b.dataset.dress=id;leads.append(b);
  }
  for(const id of parts){
    const b=button(titles[id],()=>{part=id;show();},undefined,'pw-tab');
    b.dataset.part=id;tabs.append(b);
  }
  const shuffle=button(t('Sorpréndeme','Surprise me'),()=>{
    for(const key of ['top','bottom','shoes','hair'] as const)looks[lead][key]=Math.floor(Math.random()*swatches[key].length);
    update();
  },undefined,'pw-tool');
  const reset=button(t('Original','Original'),()=>{looks[lead]=plain();update();},undefined,'pw-tool');
  reset.dataset.resetOutfit='true';
  tools.append(shuffle,reset);
  const confirm=button(ui.invite?t('Aplicar aquí','Apply here'):t('Guardar','Save'),async()=>{
    confirm.disabled=true;
    try{await save(readLooks(looks));}
    catch{confirm.disabled=false;selected.textContent=t('Sin conexión. Reintenta.','Offline. Try again.');}
  },'check','ph-big pw-save');
  confirm.dataset.saveOutfit='true';
  list.append(leads,tabs,preview,rack,tools,confirm);
  show();
  void mirror(canvas).then(paint=>{
    if(!canvas.isConnected)return;
    draw=paint;busy.remove();update();
  }).catch(()=>{busy.textContent=t('Vista previa sin conexión','Preview offline');});
}
