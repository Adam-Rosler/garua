import { checkRecords } from './records.mjs';
// Static public build. Only recognised game assets are copied from public/.
// Compute the two cache versions in the same order on Unix and Windows.
import path from 'node:path';
import fs from 'node:fs';
import { unpack } from '../pack/sort.mjs';
import { createHash } from 'node:crypto';
import { plan, sha256 } from './catalog.mjs';
import { pagesShell } from '../pack/pages-shell.mjs';
import { writeHome } from '../pack/home.mjs';
import { brandPlugin, readConfig, writePictures } from './brand.mjs';
import { writeNotices } from '../pack/notices.mjs';

const headers={
  'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp',
  'Cross-Origin-Resource-Policy':'same-origin', 'Cache-Control':'no-store',
  'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer'
};
const types={'.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.webmanifest':'application/manifest+json',
  '.txt':'text/plain','.md':'text/plain','.csv':'text/csv','.json':'application/json','.html':'text/html'};
const pageHeaders=`/*
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Content-Security-Policy: base-uri 'self'; object-src 'none'; frame-ancestors 'self'
/
  Cache-Control: no-cache
/index.html
  Cache-Control: no-cache
/assets/*
  Cross-Origin-Resource-Policy: same-origin
  Cache-Control: public, max-age=31536000, immutable
${['tex','chars','models','anim','audio','data','mobile'].map(d=>'/' + d + '/*\n  Cache-Control: public, max-age=31536000, immutable').join('\n')}
`;

export async function gameConfig({command,isPreview},root=process.cwd()){
  const build=command==='build', brand=readConfig(root);
  if(build&&!isPreview&&!brand.own)console.log('This build uses the name GARÚA. The name and logo are reserved: set your own in game.config.json before you publish it.');
  const assets=path.join(root,'public'),out=path.join(root,'dist');
  const tag='v'+JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).version;
  if(!fs.existsSync(path.join(assets,'data/city/city-0.gbin')))throw Error('No city installed. Run npm run assets first.');
  const all=[...plan(assets,true).values()].flat().map(item=>item.name).sort();
  for (const name of all) checkRecords(assets, name);
  const city=all.filter(n=>/^data\/city\/city-\d+\.gbin$/.test(n));
  const parts=city.map((_,i)=>{
    const raw=unpack(fs.readFileSync(path.join(assets,'data/city/city-'+i+'.gbin')));
    return {size:raw.byteLength,hash:sha256(raw)};
  });
  if(!parts.length)throw Error('Incomplete city. Check with npm run assets -- --verify');
  const cache=mobile=>{
    if(!build)return '';
    const hash=createHash('sha256');
    for(const name of all){
      if(name.startsWith('mobile/')!==mobile)continue;
      hash.update(mobile?name.slice(7):name).update(fs.readFileSync(path.join(assets,name)));
    }
    return hash.digest('hex').slice(0,10);
  };
  const version=cache(false), touch=cache(true);
  async function shell(dir){
    fs.mkdirSync(dir,{recursive:true});
    await writeHome(dir,brand,await writePictures(root,dir,brand));
    writeNotices(root,dir,tag,brand);
  }
  const distribution={
    name:'garua-static',
    async configureServer(server){
      const dir=fs.mkdtempSync(path.join(root,'node_modules/.garua-home-'));
      server.httpServer?.once('close',()=>fs.rmSync(dir,{recursive:true,force:true}));
      await shell(dir);
      const files=new Map();
      for(const file of fs.readdirSync(dir,{recursive:true})){
        if(!fs.statSync(path.join(dir,file)).isFile())continue;
        files.set('/'+file.split(path.sep).join('/'),path.join(dir,file));
      }
      server.middlewares.use((req,res,next)=>{
        const url=req.url.split('?')[0];
        const file=files.get(url==='/licenses/'?'/licenses/index.html':url);
        if(!file)return next();
        res.writeHead(200,{...headers,'Content-Type':types[path.extname(file)]||'application/octet-stream'});
        res.end(fs.readFileSync(file));
      });
    },
    async writeBundle(){
      if(!build)return;
      for(const name of all){
        const target=path.join(out,name);
        fs.mkdirSync(path.dirname(target),{recursive:true});
        fs.copyFileSync(path.join(assets,name),target,fs.constants.COPYFILE_FICLONE);
      }
      await shell(out);
      fs.writeFileSync(path.join(out,'_headers'),pageHeaders);
      fs.writeFileSync(path.join(out,'404.html'),'<!doctype html><html lang="en"><meta charset="utf-8"><title>'+brand.name+'</title><body style="background:#0a1214;color:#faf6eb;font:1.2rem system-ui;padding:10%"><h1>404</h1><a style="color:inherit" href="/">'+brand.name+' · Return to Miraflores</a></body></html>\n');
      console.log(brand.name+' · '+all.length+' assets · '+version+' · mobile '+touch);
    }
  };
  // A local checkout can switch maps without overwriting edited source files.
  // The extracted open-only repository has its matching tables directly in src/.
  const tables = path.join(root,'tools/open/alternate');
  const localMap = !fs.existsSync(path.join(root,'maps/municipal')) && fs.existsSync(tables);
  const mobileTables = {
    name:'garua-mobile-tables',enforce:'pre',
    load(id) {
      if (!localMap || !id.endsWith('.json')) return;
      const rel = path.relative(root,id).split(path.sep).join('/');
      if (['src/mobile/barrio/spots.json','src/mobile/story/coast.json',
           'src/mobile/transit/stops.json','src/mobile/story/campaign.json'].includes(rel))
        return fs.readFileSync(path.join(tables,rel),'utf8');
    }
  };
  return {
    root, plugins:[mobileTables,brandPlugin(root,brand),pagesShell(root,brand),distribution],
    define:{'import.meta.env.VITE_GARUA_RELAY':JSON.stringify(process.env.VITE_GARUA_RELAY||brand.roomServer),__GARUA_PAGES__:'true',__GARUA_DOORS__:JSON.stringify(all.includes('data/addressforall/doors.json')),__GARUA_V__:JSON.stringify(version),
      __GARUA_MOBILE_V__:JSON.stringify(touch),__GARUA_CITY_PARTS__:JSON.stringify(parts)},
    server:{headers,host:'127.0.0.1',hmr:false,watch:{ignored:['**/public/**','**/.garua-assets/**','**/dist/**']}},
    preview:{headers,host:'127.0.0.1'},
    worker:{format:'es'},assetsInclude:['**/*.wgsl'],
    optimizeDeps:{entries:['index.html'],exclude:['jolt-physics']},
    build:{target:'safari16',outDir:out,copyPublicDir:false,chunkSizeWarningLimit:8000,assetsInlineLimit:0,sourcemap:false},
  };
}
