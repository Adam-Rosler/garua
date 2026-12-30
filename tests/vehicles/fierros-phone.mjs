import {spawn} from "node:child_process"
import {createServer} from 'vite'
import {chromium} from 'playwright'
// Development index.html boots the desktop scene directly. Use the same
// mobile entry point as src/pages.ts for this loopback phone-only test.
const mobileIndex={name:'fierros-mobile',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/main.ts'))return "import {bootMobile} from './mobile/entry';bootMobile(true)"
}}
const server=await createServer({plugins:[mobileIndex],root:process.cwd(),logLevel:'error',server:{port:0,host:'127.0.0.1',strictPort:false},cacheDir:'node_modules/.vite-fierros'})
await server.listen()
const geometry=process.argv.includes('--geometry')
const timed=process.argv.includes('--compare')
const output=process.env.GARUA_PHONE_PROOF
let browser
try{
 browser=await chromium.launch({headless:true,args:['--enable-unsafe-webgpu','--use-angle=vulkan','--enable-features=Vulkan','--ignore-gpu-blocklist','--disable-vulkan-surface']})
 const page=await browser.newPage({viewport:{width:740,height:472},isMobile:true,hasTouch:true,deviceScaleFactor:1})
 const errors=[]
 page.on('pageerror',e=>{console.error(e);errors.push(e)})
 page.on('console',m=>{if(m.type()==='error'){console.error(m.location().url,m.text().slice(0,2200));errors.push(m.text())}})
 await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/tests/vehicles/fierros-phone.html'+(process.argv.includes('--low')?'?low':''))
 await page.waitForFunction(()=>!!window.photo,{},{timeout:40000})
 if(geometry){
  const comparisons=await page.evaluate(()=>{
   const rows=[]
   for(const far of [false,true])for(const night of [false,true]){
    const a=window.photo(0,night,far),b=window.photo(56,night,far)
    if(b[0]!=='taxi_lucero'||b[2]<100||b[2]>a[2]||b[3]>a[3])throw Error(JSON.stringify({a,b}))
    rows.push({night,far,existing:a.slice(2),lucero:b.slice(2)})
   }
   return rows
  })
  console.log(JSON.stringify(comparisons))
 }else if(timed){
  console.table(await page.evaluate(()=>window.compare()))
 }else{
 if(!output)throw Error('Set GARUA_PHONE_PROOF to an empty local directory')
 for(const portrait of [false,true]){
 if(portrait)await page.setViewportSize({width:390,height:844})
 for(const i of [56,6,7,39,57,0])for(const night of [false,true])for(const far of [false,true]){
  const key=(portrait?'p-':'')+[i,+night,+far].join('-')
  const r=await page.evaluate(args=>window.photo(...args),[i,night,far]);console.log(key,JSON.stringify(r));
  await page.screenshot({path:output+'/mobile-'+key+'.jpg',quality:92})
 }
 }
 // Check the actual phone HUD and pointer capture as well as the model stage.
 try{
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/?mobile=1&lang=es',{waitUntil:'domcontentloaded'})
  await page.locator('#phone-play').tap({timeout:10000})
  await page.waitForFunction(()=>window.__mobileGame?.lastCar && __garua.stats().frames>.3,null,{timeout:35000})
  const cdp=await page.context().newCDPSession(page)
  await page.evaluate(async()=>{
    const g=window.__mobileGame
    await g.models.loadBarrio()
    const {x,y,z,yaw}=g.lastCar
    g.streets.clear()
    const bike=g.streets.addCar({x,y,z,yaw},57)
    g.lastCar=bike
    g.player.enter(bike)
    g.graphics.reset(yaw);g.graphics.tilt=.23;g.refresh()
  })
  const button=page.locator('.mh-handbrake.mh-lift')
  await button.waitFor({timeout:5000})
  for(const [width,height] of [[390,844],[844,390]]){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(500)
    const check=await button.evaluate(b=>{
      const a=b.getBoundingClientRect(),d=document.querySelector('[data-action=vehicle]').getBoundingClientRect()
      return [b.textContent,a.width,a.left-d.right,document.elementFromPoint(a.left+a.width/2,a.top+a.height/2)?.closest('button')===b]
    })
    console.log('wheelie control',width,check)
    if(!check[3] || check[1]<42)throw Error('wheelie button unavailable')
    await page.screenshot({path:output+'/hud-'+width+'.jpg',quality:91})
  }
  const b=await button.boundingBox()
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]})
  await page.waitForFunction(()=>window.__mobileGame.player.car?.stunt?.angle>.18,null,{timeout:5000})
  console.log('actual lift',await page.evaluate(()=>__mobileGame.player.car.stunt.angle))
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await page.waitForTimeout(950)
  await page.waitForFunction(()=>window.__mobileGame.player.car?.stunt?.angle<.05,null,{timeout:4000})
  console.log('actual release',await page.evaluate(()=>__mobileGame.player.car?.stunt?.angle))
 }catch(e){console.error(e);errors.push(e)}
 }
 if(errors.length)process.exitCode=1
 await browser.close()
 if(!timed&&!geometry){process.env.GARUA_PHONE_URL="http://127.0.0.1:"+server.httpServer.address().port;await new Promise(done=>spawn(process.execPath,["tests/mobile/taxi-start.test.mjs"],{stdio:"inherit"}).once("exit",code=>{if(code)process.exitCode=code;done()}))}
}finally{await browser?.close();await server.close()}
