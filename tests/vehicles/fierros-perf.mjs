// Use --geometry during shared work. Frame timings only in a quiet window. Run in the shared graphics lane, from the game root.
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {resolve} from 'node:path';
import {tmpdir} from 'node:os';
async function compare(geometry) {
  const models=['taxi_chasca','taxi_lucero'];
  await V.preload(models);
  const frame=()=>new Promise(done=>requestAnimationFrame(done));
  const stats=(samples,field)=>{
    const nums=samples.map(s=>s[field]).sort((a,b)=>a-b);
    return {median:nums[Math.floor(nums.length*.5)],p95:nums[Math.floor(nums.length*.95)]};
  };
  const summary=[];
  for(const far of [false,true]){
    const runs=[[],[]];
    for(const ix of [0,1,1,0]){
      await go('line',{ids:[models[ix]],seed:1});
      V.R.lodBias=far?.008:1;
      look(0,42,8,far?1.35:1.14,far?14:34);
      for(let n=0;n<(geometry?10:60);n++)await frame();
      if(geometry){
        const {tris,draws,drawn}=V.R.stats;
        if(!tris||!drawn||!draws)throw Error('Missing geometry');
        runs[ix].push({tris,draws});continue;
      }
      for(let n=0;n<120;n++){
        await frame();
        const d=E.stats();
        const {tris,draws,drawn,ms}=V.R.stats;
        if(!drawn||!tris)throw Error('No vehicle on camera');
        runs[ix].push({tris,draws,prepare:ms,gpu:E.ctx.gfx.stats.gpuMs,frame:d.frameMs});
      }
    }
    const fields=geometry?['tris','draws']:['tris','draws','prepare','gpu','frame'];
    const pair=runs.map((r,i)=>({model:models[i],far,...Object.fromEntries(fields.map(f=>[f,stats(r,f)]))}));
    for(const field of ['tris','draws'])
      if(pair[1][field].p95>pair[0][field].p95)throw Error('Vehicle cost '+JSON.stringify(pair));
    summary.push(pair);
  }
  return summary;
}
const dir=mkdtempSync(resolve(tmpdir(),'fierros-'));
try{
  const shots=resolve(dir,'compare.json');
  writeFileSync(shots,JSON.stringify([{out:'none',tod:13,eval:'('+compare.toString()+')('+process.argv.includes('--geometry')+')',wait:0}]));
  const r=spawnSync(process.execPath,['tools/dev/shot.mjs','--scene','vehicles','--q',process.argv.includes('--low')?'low':'high','--weather','clear',
    '--params','ids=taxi_chasca&v=line&seed=1','--size','1280x720','--shots',shots],{stdio:'inherit'});
  if(r.status!==0)process.exitCode=1;
}finally{rmSync(dir,{recursive:true,force:true})}
