// The first thing a phone shows, inside the page itself: logo, blurred picture and the Play button, before any script has arrived.
// Nothing is drawn twice by hand. The look is taken from src/mobile/phone.css, the logo from src/ui/logo.ts, the picture from public/mobile/art,
// so the real menu lands exactly where this one stood. A tap that comes early is kept (data-go) and starts the game by itself.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { transform } from 'esbuild';
import { brandSource } from '../open/brand.mjs';

const CLASSES = new Set(('ph-root ph-layer ph-cover ph-title ph-top ph-brand logo ph-type ph-tag ph-start ph-big ph-go ph-story ph-row3 ph-quiet ' +
  'ph-routes ph-meet ph-loading ph-progress ph-track').split(' '));
const wanted = sel => { const all = sel.match(/\.[\w-]+/g); return !!all && all.every(c => CLASSES.has(c.slice(1))) && !/:(active|focus|hover)|::-webkit|\[/.test(sel); };

/** the rules of a style sheet that speak only of the first screen */
export function titleRules(css) {
  css = css.replace(/\/\*[^]*?\*\//g, '');
  let out = '', i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i); if (open < 0) break;
    let depth = 1, end = open + 1;
    while (depth && end < css.length) { const c = css[end++]; if (c === '{') depth++; else if (c === '}') depth--; }
    if (depth) throw Error('Unbalanced style sheet');
    const head = css.slice(i, open).trim(), body = css.slice(open + 1, end - 1); i = end;
    if (head.startsWith('@media')) { const inner = titleRules(body); if (inner) out += head.replace(/\s+/g, ' ') + '{' + inner + '}'; }
    else if (head === '@keyframes ph-run') out += head + '{' + body.trim() + '}';
    else if (!head.startsWith('@')) {
      const keep = head.split(/,(?![^(]*\))/).map(s => s.trim()).filter(wanted);
      if (keep.length) out += keep.join(',') + '{' + body.trim().replace(/\s+/g, ' ') + '}';
    }
  }
  return out;
}

async function blur(file) {
  const small = await sharp(file).resize(24).blur(.8).webp({ quality: 50, effort: 6 }).toBuffer();
  return 'url(data:image/webp;base64,' + small.toString('base64') + ')';
}

export async function firstScreen(root, brand) {
  const drawn = brandSource(fs.readFileSync(path.join(root, 'src/ui/logo.ts'), 'utf8'), 'src/ui/logo.ts', brand);
  const { LOGO, LOGO_D, mistCuts } = await import('data:text/javascript;base64,' + Buffer.from((await transform(drawn, { loader: 'ts' })).code).toString('base64'));
  // The paraglider belongs to the original logo.
  const wing = !brand.logoPath;
  const art = pose => blur(path.join(process.env.GARUA_ART ?? path.join(root, 'public/mobile/art'), pose + '.webp'));
  const round = d => d.replace(/\d+\.\d+/g, n => String(Math.round(+n)));
  const mark = `<svg viewBox="-2 -${LOGO.top} ${LOGO.w + 4} ${LOGO.h + LOGO.top + 1}" class="logo" role="img" aria-label="${brand.name}"><mask id="m0" maskUnits="userSpaceOnUse" x="-20" y="-20" width="420" height="160">` +
    `<rect x="-20" y="-20" width="420" height="160" fill="#fff"/><path d="${round(mistCuts(0))}"/></mask><path mask="url(#m0)" d="${LOGO_D}" fill="currentColor" fill-rule="evenodd"/>` +
    (wing ? `<g transform="translate(3 -1) rotate(-7 ${LOGO.pivot.join(' ')})" fill="#ffb316"><path d="${LOGO.canopy}"/><path d="${LOGO.lines}" fill="none" stroke="#ffb316" stroke-width="1.25"/><circle cx="${LOGO.pilot[0]}" cy="${LOGO.pilot[1]}" r="${LOGO.pilot[2]}"/></g>` : '') + '</svg>';
  const css = `:root{--ph-blur-p:${await art('portrait')};--ph-blur-l:${await art('landscape')}}` + titleRules(fs.readFileSync(path.join(root, 'src/mobile/phone.css'), 'utf8')) +
    '#entry.first{display:block;overflow:hidden}.ph-later{visibility:hidden}#entry .ph-track i{transition:transform 9s cubic-bezier(.1,.6,.4,1)}';
  // The same rules as in src/pages.ts and src/mobile/entry.ts: which browser gets the light version, and in which language.
  const script = `(function(){
var e=document.getElementById('entry'),q=new URLSearchParams(location.search),n=navigator,m=q.get('mobile'),l=q.get('lang'),s={};
if(!(m==='1'||/Android|iPhone|iPad|iPod|Mobile/i.test(n.userAgent)||n.maxTouchPoints>1&&/Macintosh/.test(n.userAgent)||!n.gpu&&m!=='0')||q.has('trip')||q.has('taller')||q.get('postal')==='test')return;
try{s=JSON.parse(localStorage.getItem('garua.mobile.save.v1'))||s}catch(x){}
var es=l==='es'||l==='en'?l==='es':s.language?s.language==='es':l===null&&/^(es|qu|ay|gn)/i.test(n.language),t=function(a,b){return es?a:b},mb=e.dataset.mb,
room=/^#sala=/i.test(location.hash),later=room||s.resumed?' ph-later':'',icon='<svg width="22" height="22"></svg>',
quiet=function(a){return '<button class="ph-quiet ph-later" disabled>'+icon+'<span>'+a+'</span></button>'};
e.className='starting first';
e.innerHTML='<div class="ph-root"><div class="ph-cover"></div><div class="ph-layer ph-title"><div class="ph-top" style="height:44px"></div><div class="ph-brand"><h1>${mark}</h1><div class="ph-type ph-tag">'+(room?'&nbsp;':t('Un juego de mundo abierto en Lima','An open-world game in Lima'))+'</div></div><div class="ph-start"><button id="first-play" class="ph-big ph-go'+later+'"'+(later?' disabled':'')+'><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3.8a1 1 0 0 1 1.5-.9L21 11.1a1 1 0 0 1 0 1.8L6.5 21A1 1 0 0 1 5 20.2Z" fill="currentColor"/></svg><span>'+t('Jugar','Play')+'<small>'+t('Gratis · sin instalar nada','Free · nothing to install')+(mb?' · '+mb+' MB':'')+'</small></span></button>'+
(room?'':'<button class="ph-big ph-story ph-later" disabled>'+icon+'<span>'+t('Empezar la historia','Start the story')+'<small>.</small></span></button>')+'<div class="ph-row3">'+quiet(t('Jugar con otros','Play with others'))+quiet(t('Rutas del Perú','Peru road trips'))+quiet(t('Personaje y más','Character & more'))+'</div></div></div></div>';
var b=document.getElementById('first-play'),up=function(){setTimeout(function(){delete e.dataset.down},0)};
if(later){e.dataset.later='1';return}
b.onpointerdown=function(){e.dataset.down='1'};addEventListener('pointerup',up);addEventListener('pointercancel',up);
b.onclick=function(){
if(e.dataset.go)return;e.dataset.go='1';
var y=b.closest('.ph-layer');y.className='ph-layer ph-loading';
y.innerHTML='<div class="ph-progress" role="status"><strong>'+t('Cargando Miraflores','Loading Miraflores')+'</strong><div class="ph-track"><i></i></div></div>';
var i=y.querySelector('i');i.getBoundingClientRect();i.style.transform='scaleX(.055)'};
if((history.state||{}).garuaGo)b.click();
})();`;
  return { style: '<style>' + css + '</style>', script: '<script>' + script.replace(/\n/g, '') + '</script>' };
}
