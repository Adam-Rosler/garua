/** Word list of the name filter → src/online/names.hash.ts (numbers only, so that the page carries no readable list).
 * node tools/names/build.mjs          writes the file;  --check  only says whether it is up to date
 * exact: the whole word · part: also inside a longer word · honest: contains a bad word but is a name or allowed swearing
 * solid: bad in one word, a person in two (Chu Pamela) · cut: at the end of a full-length name it is the start of a family name (Vergara, Chinchay)
 * group + insult: only bad together ("... de mierda"); alone they are nicknames and family names. */
import { writeFileSync, readFileSync } from 'node:fs'; import path from 'node:path'; import { build } from 'esbuild';
const W = s => s.trim().split(/\s+/);
export const words = {
  exact: W(`
    spic spics chink chinks gook gooks beaner beaners niga nigas niggas nazi nazis neonazi kkk veneco veneca venecos venecas sudaca sudacas sudaka sudakas darkie jigaboo raghead towelhead
    marica maricas maricon maricones mariconazo mariconada mariconcito mariquitas mricon maricn cabro cabros cabrazo rosquete rosquetes roscon trolo trolos trolazo fleto fletos mariposon bujarron bollera bolleras tortillera tortilleras machorra chimbombo mostacero mostacera travelo travelos fag fags faggy tranny trannies sidoso sidosa sidosos dyke dykes
    puta putas putita putitas putito putitos puto putos puton putona putonas perra perras perrita zorra zorras zorrita ramera rameras ruca rucas bitch bitches slut sluts slutty whore whores cunt cunts
    pene penes pinga pingas pingaza verga vergas vergon pija pijas cachar cacharte cachame culear culearte culeame culeada culiar culona culonas tetas tetona tetonas tetitas semen sexo sex xxx follar follarte follame follando mamada mamadas mamala mamamela orgia orgias clitoris
    porn hentai milf milfs dildo dildos anal penis vagina vaginas pussy pussies tits titties boobs boobies nudes blowjobs
    violo violar violada violadas violado violados violame violala violalas violarla violarlas violarte violarme violarlos rape raped rapes raping raper rapeme estupro estuprador`),
  part: W(`
    nigger nigga negrata wetback whitepower whitepride heilhitler hitler siegheil kukluxklan matanegros matacholos matagays matajudios matamaricas mataserranos matachinos killblacks killjews killgays gasthejews
    marimacho marimacha maricueca muerdealmohada soplanuca faggot
    pichula chupapinga chupaverga chupapija chupapene chupalapinga chupamelapinga mamaguevo mamahuevo mamapinga hijadeputa prostitut putazo putisima cocksuck blowjob handjob deepthroat gangbang bukkake creampie cumshot masturb pornograf porno pornhub onlyfans orgasmo felacion fellatio follador
    violador violacion violasion tevioloe pederast pedofil pedophil paedophil zoofil necrofil incesto rapist jailbait molester childporn`),
  honest: W(`
    putamadre putasumadre deputamadre hijodeputa hijosdeputa hijoputa hijueputa hijoeputa laputamadre vandyke`),
  solid: W(`chupamela`),
  cut: W(`verga chink maricon`),
  group: W(`cholo chola serrano serrana negro negra indio india zambo zamba chuncho chuncha chino china judio judia gay gays lesbiana venezolan chilen bolivian peruan ecuatorian colombian haitian selvatic provincian blacks black indian mexican jew jews muslim`),
  insult: W(`mierda apestos asqueros sucio sucia cochino cochina inmund basura mugros piojos dirty shit scum filthy muerte`),
};
const root = path.resolve(import.meta.dirname, '../..'), out = path.join(root, 'src/online/names.hash.ts');
export async function make() {
  const r = await build({ entryPoints: [path.join(root, 'src/online/names.ts')], write: false, bundle: true, format: 'esm', plugins: [{ name: 'empty', setup(b) { b.onLoad({ filter: /names\.hash\.ts$/ }, () => ({ contents: Object.keys(words).map(k => `export const ${k} = '';`).join('') })); } }] });
  const { fold, hash } = await import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].contents).toString('base64'));
  const pack = l => [...new Set(l.map(w => hash(fold(w))))].sort((a, b) => a - b).map(n => n.toString(36)).join(' ');
  return '// Made by tools/names/build.mjs. Do not edit by hand.\n' + Object.entries(words).map(([k, l]) => `export const ${k} = '${pack(l)}';\n`).join('');
}
if (process.argv[1] === import.meta.filename) {
  const text = await make();
  if (process.argv.includes('--check')) { const same = readFileSync(out, 'utf8') === text; console.log(same ? 'up to date' : 'OUT OF DATE: node tools/names/build.mjs'); process.exit(same ? 0 : 1); }
  writeFileSync(out, text); console.log(Object.entries(words).map(([k, l]) => k + ' ' + l.length).join(', ') + ', ' + text.length + ' bytes');
}
