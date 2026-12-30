import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import sharp from 'sharp';

// Keep launch icons outside the versioned game data. They get revalidated
// just like the manifest and do not require a service worker or a second URL.
export async function writeHome(dir, brand, iconSvg) {
  const color='#0a1619';
  const icons=[];
  for (const size of [180,192,512]) {
    const name='home-'+size+'.png';
    const icon=sharp(Buffer.from(iconSvg),{density:288})
      .resize(size,size).flatten({background:color}).png();
    await writeFile(join(dir,name),await icon.toBuffer());
    if(size!==180)icons.push({src:'/'+name,sizes:size+'x'+size,type:'image/png'});
  }
  const manifest={
    id:'/',name:brand.title,short_name:brand.name,
    start_url:'/',scope:'/',display:'standalone',categories:['games'],
    background_color:color,theme_color:color,icons
  };
  await writeFile(join(dir,'manifest.webmanifest'),JSON.stringify(manifest)+'\n');
}
