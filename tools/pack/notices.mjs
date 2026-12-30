import { readFileSync, readdirSync, writeFileSync, mkdirSync, lstatSync, existsSync } from 'node:fs';
import path from 'node:path';

const home='https://github.com/Adam-Rosler/garua';
const h=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const link=(label,href)=>'<a href="'+h(href)+'">'+h(label)+'<span aria-hidden="true"> ↗</span></a>';
const css=`
@font-face{font-family:Archivo;src:url(/fonts/garua-text.woff2) format('woff2');font-display:swap;font-weight:100 900}
*{box-sizing:border-box}body{margin:0;background:#082526;color:#fcf0cd;font:17px/1.55 Archivo,system-ui,sans-serif}
header,main,footer{width:min(970px,90%);margin:auto}header,footer,.line{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
header,footer{padding:25px 0;border-block-end:1px solid #7a9792}footer{margin-top:2rem;border:0;border-top:1px solid #7a9792}
a{color:inherit;text-underline-offset:.2em}a:focus-visible,a:hover,span{color:#ffb078}
header a{letter-spacing:.03em;text-decoration:none;font-weight:800}small,.kicker{font-size:.82rem;color:#b4dfcf;letter-spacing:.09em;font-weight:650}
h1,h2,p{margin:0}h1{font-size:clamp(3rem,7vw,5.1rem);line-height:.98;letter-spacing:-.04em;margin:10px 0 20px}
h2{font-size:1.3rem;line-height:1.1;margin:1.5em 0 .55em}section{padding:clamp(1.5rem,5vw,3.8rem) 0 1.8rem}
p{max-width:73ch;margin:.7rem 0}nav{display:flex;flex-wrap:wrap;gap:.5rem 1.4rem}.line{border-top:1px solid #527573;padding:1em 0;gap:.6em}
summary{cursor:pointer;display:list-item;font-weight:650;padding:1em 0;border-top:1px solid #527573}ul{list-style:none;margin:0 0 1.75em;padding:0;columns:2}
li{padding:.3em 0;overflow-wrap:anywhere;font-size:.92rem}li a{text-decoration-color:#527573}
@media(max-width:680px){ul{columns:1}body{font-size:16px}}`;

export function writeNotices(root,out,tag,brand={name:'GARÚA',own:false,source:home}){
  const src=path.join(root,'docs/open'),dir=path.join(out,'licenses');
  const repo=brand.own?brand.source:home+'/tree/'+tag;
  const names=[];
  for(const name of readdirSync(src,{recursive:true}).sort()){
    const p=path.join(src,name), stat=lstatSync(p);
    if(stat.isSymbolicLink())throw Error('Unexpected link in credits');
    if(!stat.isFile()||!/\.(md|txt|csv|json)$/.test(name))continue;
    const rel=name.split(path.sep).join('/');
    if(!/^[\w./-]+$/.test(rel) || rel.includes('..'))throw Error('Invalid license filename '+rel);
    names.push(rel);
    mkdirSync(path.dirname(path.join(dir,rel)),{recursive:true});
    writeFileSync(path.join(dir,rel),readFileSync(p));
  }
  for(const n of ['DATA.md','PERFORMANCES.md','GRAPHICS.md','performances/Rocketbox-LICENSE.md','performances/SADIE-NOTICE.txt','performances/SADIE-LICENSE.txt']){
    if(!names.includes(n))throw Error('Missing credit '+n);
  }
  const license=existsSync(path.join(root,'LICENSE'))?path.join(root,'LICENSE'):path.join(root,'tools/open/template/LICENSE');
  const scope=readFileSync(path.join(path.dirname(license),'LICENSE-SCOPE.txt'),'utf8');
  writeFileSync(path.join(dir,'LICENSE.txt'),scope+'\n\n'+'='.repeat(78)+'\n\n'+readFileSync(license,'utf8'));
  writeFileSync(path.join(dir,'CC-BY-NC-SA-4.0.txt'),readFileSync(path.join(root,'LICENSES/CC-BY-NC-SA-4.0.txt')));
  writeFileSync(path.join(dir,'CC0-1.0.txt'),readFileSync(path.join(root,'LICENSES/CC0-1.0.txt')));
  const survey=path.join(root,'maps/municipal/NOTICE.md');
  if(existsSync(survey)){
    names.push('SURVEY.md','PROVENANCE.csv');
    writeFileSync(path.join(dir,'PROVENANCE.csv'),readFileSync(path.join(root,'maps/municipal/PROVENANCE.csv')));
    writeFileSync(path.join(dir,'SURVEY.md'),readFileSync(survey));
  }
  const rows=[
    ['Mapas y datos','Maps and data','DATA.md'],
    ['Arte, letras y software','Art, fonts and software','GRAPHICS.md'],
    ['Personajes, movimiento y sonido','Characters, motion and sound','PERFORMANCES.md']
  ].map(([es,en,n])=>'<div class="line"><b>'+es+' · '+en+'</b><nav>'+link(n,n)+'</nav></div>').join('');
  const files=names.map(n=>'<li>'+link(n,n)+'</li>').join('');
  writeFileSync(path.join(dir,'index.html'),`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#082526"><title>GARÚA · Créditos / Credits</title><style>${css}</style></head>
<body><header><a href="/">← ${h(brand.name)}</a><small>LIMA · PERÚ &nbsp; / &nbsp; ${h(tag)}</small></header>
<main><section><div class="kicker">DETRÁS DEL JUEGO · BEHIND THE GAME</div>
<h1>Créditos <span>/</span> Credits</h1>
<p>Gracias a quienes cartografiaron estas calles, grabaron sonidos y compartieron sus herramientas y su arte. El reparto y la historia son ficticios. Usamos voces generadas con IA.</p>
<p lang="en">Thanks to everyone who mapped these streets, recorded sounds and shared tools and artwork. The characters and story are fictional. Voices are AI-generated.</p>
<h2>Juego · Game</h2>${brand.own?'<p><b>'+h(brand.name)+'</b> es una versión de GARÚA hecha por otras personas. No es la versión oficial. <span lang="en">is a version of GARÚA made by other people. It is not the official one.</span></p>':''}
<p>© 2026 Adam Rosler &amp; GARÚA contributors. Código propio: AGPL-3.0. Arte, voces, música y textos propios: CC BY-NC-SA 4.0, sin uso comercial. El nombre y el logo GARÚA están reservados. <span lang="en">Our code: AGPL-3.0. Our art, voices, music and writing: CC BY-NC-SA 4.0, non-commercial. The name and logo GARÚA are reserved.</span> Las obras de terceros conservan sus licencias. Third-party works retain their licenses.</p>
<nav>${link('Licencias · Licences','LICENSE.txt')}${link('CC BY-NC-SA 4.0','CC-BY-NC-SA-4.0.txt')}${link('CC0 1.0','CC0-1.0.txt')}${brand.source?link(brand.own?'Código de esta versión · Source of this version':'Código · Source',brand.source):''}${brand.own?link('GARÚA original',home):''}</nav>
<h2>Mapa · Map</h2>
<p>© ${link('OpenStreetMap contributors','https://www.openstreetmap.org/copyright')} · ${link('Overture Maps Foundation','https://docs.overturemaps.org/attribution/')} · Microsoft · Google Open Buildings. Datos de OSM / OSM data, ${link('ODbL 1.0','https://opendatacommons.org/licenses/odbl/1-0/')}.</p>
<p>Datos abiertos · Open data · ODbL 1.0. GeoCatastro adicional sin licencia confirmada · Additional survey layers have no confirmed licence.</p>
<nav>${repo?link('Mapas y tablas · Maps and tables',repo):''}${link('Detalles · Details','DATA.md')}</nav>
<p>${link('Miraflores · 22/07/2026','data/MIRAFLORES.md')} · Municipalidad Distrital de Miraflores - Lima. Capas donadas y adaptadas / adapted donated layers, CC BY 4.0.</p>
<p>Las fachadas, los interiores y los sucesos del juego son ficticios.</p>
<p lang="en">Building façades, interiors and story events are interpretations. No sponsorship by real people, schools, businesses or venues is implied.</p>
<h2>Causa FM</h2>
<p><i>Two-Ply Thunder</i> · Doble Hoja. Tema original de GARÚA. <span lang="en">An original GARÚA song.</span></p></section>
${rows}<details><summary>Ver todos los archivos · All notices (${names.length})</summary><ul>${files}</ul></details>
</main><footer>${link('Jugar · Play','/')}${brand.own?'':link('Sugerencias · Requests',home+'/issues')}</footer></body></html>\n`);
}
