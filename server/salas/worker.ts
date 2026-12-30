/** Single hibernating relay for all rooms. No HTTP asset traffic, user accounts,
 * chat text or media. The one free text is the name of an own character: cleaned,
 * at most 18 characters, never stored outside the connection. The only persistent row is an aggregate daily budget.
 * Room membership lives in WebSocket attachments and vanishes on disconnect. */
import { parseLook } from '../../src/online/look';
import { circuits, inCity, isInt, limit, relayIndex, validCode, validPose, words } from '../../src/online/protocol';

const names='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const maxConnections=112, maxDaily=1_450_000;
const day=86400000;
const local=/^http:\/\/(?:localhost|127\.0\.0\.1):[0-9]{2,5}$/;
const alphabet=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>names[v%32]).join('');
type Lap={gate:number;time:number;last:number};
type Game={track:number;owner:number;members:Record<number,Lap>;start:number;at:number;last:number;ended:number};
type Room={code:string;public:boolean;people:Map<number,WebSocket>;marker?:number[];game?:Game};
type Guest={code:string;public:boolean;id:number;joined:number;ping:number;pos?:number[];look?:unknown[];gear?:boolean;saved?:{marker?:number[];game?:Game}};
type Clock={credit:number;now:number;action:number;last:number;race:number;raceAt:number;hiddenAt?:number};
type Conn=WebSocket & {serializeAttachment(a:Guest):void;deserializeAttachment():Guest};
type Config={LOCAL?:string;GAME_ORIGIN?:string;LOBBY:any};
const answer=(s:string,code=200)=>new Response(s,{status:code,headers:{'cache-control':'no-store','content-type':'text/plain;charset=utf-8'}});
function tell(ws:WebSocket,p:unknown) {
  if(ws.readyState===1)try {ws.send(JSON.stringify(p));} catch {}
}
function bye(ws:WebSocket,code:number,reason:string) {
  try {ws.close(code,reason);} catch {}
}
/** Players of an older version know eight numbers and drop a message with more. */
const fit=(p:number[],to:Guest)=>to.gear?p:p.slice(0,8);
function refuse(reason:string) {
  const [client,server]=Object.values(new WebSocketPair());
  server.accept(); server.close(4003,reason);
  return new Response(null,{status:101,webSocket:client});
}
// One aggregate, never room codes, positions or names. Cache only the text,
// not a Response or a promise tied to another request's execution context.
let sample:{count:string;until:number}|undefined;
export default {
  async fetch(request:Request,env:Config) {
    const url=new URL(request.url);
    if (request.method==='GET' && url.pathname==='/health')return answer('garua-salas v1');
    const counting=url.pathname==='/v1/online';
    if(request.method!=='GET'||(!counting&&url.pathname!=='/v1/sala'))return answer('Not found',404);
    const origin=request.headers.get('Origin')||'';
    if((!env.GAME_ORIGIN || origin!==env.GAME_ORIGIN) && !(env.LOCAL==='1' && local.test(origin)))return answer('Origin not allowed',403);
    if(url.search.length>1800)return answer('Invalid query',400);
    if(counting){
      if(url.search||request.headers.has('Upgrade'))return answer('Invalid query',400);
      if(!sample||sample.until<=Date.now()){
        const reply=await env.LOBBY.get(env.LOBBY.idFromName('lima-v1')).fetch(request);
        if(!reply.ok)return answer('Unavailable',503);
        sample={count:await reply.text(),until:Date.now()+15000};
      }
      return new Response(sample.count,{headers:{
        'Access-Control-Allow-Origin':origin,'Vary':'Origin',
        'Content-Type':'text/plain','Cache-Control':'private, max-age=30'
      }});
    }
    if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return answer('WebSocket required',426);
    const room=url.searchParams.get('room')||'';
    if(url.searchParams.getAll('room').length!==1||(!validCode(room)&&room!=='plaza'&&room!=='new'))return answer('Invalid room',400);
    // The name does not vary with user input. Even at saturation there is
    // at most one active 128 MiB object for this application.
    const lobby=env.LOBBY.get(env.LOBBY.idFromName('lima-v1'));
    return lobby.fetch(request);
  }
};

export class Salas {
  private rooms=new Map<string,Room>();
  private clients=new Map<WebSocket,Guest>();
  private clocks=new Map<WebSocket,Clock>();
  private today=-1;
  private left=0;
  constructor(private ctx:any) {
    // Rebuild on a cold start after hibernation. Each room's oldest remaining
    // socket carries its shared activity state and meeting marker.
    for(const ws of ctx.getWebSockets() as Conn[]){
      const a=ws.deserializeAttachment();
      if(!a||!validCode(a.code)) {bye(ws,4001,'expired');continue;}
      let r=this.rooms.get(a.code);
      if(!r){r={code:a.code,public:a.public,people:new Map()};this.rooms.set(a.code,r);}
      r.people.set(a.id,ws);
      if(a.saved)Object.assign(r,a.saved);
      this.clients.set(ws,a);
    }
  }
  private budget(cost=1){
    const date=Math.floor(Date.now()/day);
    if(date!==this.today||this.left<cost){
      const sql=this.ctx.storage.sql;
      if(this.today===-1)sql.exec('CREATE TABLE IF NOT EXISTS cap (slot INTEGER PRIMARY KEY, today INTEGER, credits INTEGER)');
      const used=sql.exec('SELECT credits FROM cap WHERE slot=1 AND today=?',date).toArray()[0]?.credits??0;
      if(used>=maxDaily){this.left=0;this.today=date;return false;}
      // Reserve in blocks to keep durable storage independent of animation
      // rate. Unused credits when hibernating are intentionally forfeited.
      // A lone title read can wake a cold object. Reserve exactly one
      // request for that read so hibernation cannot burn an entire block.
      const block=Math.min(cost===20?20:2048,maxDaily-used);
      sql.exec('INSERT OR REPLACE INTO cap(slot,today,credits) VALUES (1,?,?)',date,used+block);
      this.today=date;this.left=block;
    }
    this.left-=cost;
    return this.left>=0;
  }
  private persist(r:Room){
    const id=this.owner(r), socket=r.people.get(id) as Conn;
    if(!socket)return;
    const a=this.clients.get(socket)!;
    a.saved={marker:r.marker,game:r.game};socket.serializeAttachment(a);
  }
  private owner(r:Room){return [...r.people.keys()].sort((a,b)=>this.clients.get(r.people.get(a)!)!.joined-this.clients.get(r.people.get(b)!)!.joined || a-b)[0];}
  private all(r:Room,p:unknown,skip?:WebSocket){
    for (const ws of r.people.values()) if (ws!==skip) tell(ws,p);
  }
  private roll(r:Room){return ['roll',this.owner(r),[...r.people.keys()]];}
  private results(r:Room,now=Date.now()) {
    const g=r.game;
    return !g?['lap',null]:['lap',g.track,g.owner,g.start?g.start-now:null,
      Object.entries(g.members).map(([id,q])=>[+id,q.gate,q.time]),!!g.ended,g.last];
  }
  private post(r:Room){
    this.all(r,this.results(r));this.persist(r);
  }
  private expire(now:number) {
    for(const [ws,c] of this.clients){
      if(now-c.ping>85_000||now-c.joined>6*3_600_000||ws.readyState!==1){
        this.drop(ws);bye(ws,4001,'expired');
      }
    }
  }
  fetch(req:Request) {
    const now=Date.now();
    this.expire(now);
    if(new URL(req.url).pathname==='/v1/online'){
      return this.budget(20)?answer(String(this.clients.size)):answer('Unavailable',503);
    }
    if(!this.budget(28)||this.clients.size>=maxConnections)return refuse('capacity');
    const query=new URL(req.url).searchParams,code=query.get('room')!;
    // Body, colours and name of the player. Missing or odd: the others see what they always saw.
    const look=parseLook(query.get('look'));
    // Fill the busiest public room first, including after a wave of departures.
    let room=code==='plaza'?[...this.rooms.values()].filter(r=>r.public&&r.people.size<limit)
      .sort((a,b)=>b.people.size-a.people.size)[0]:this.rooms.get(code);
    if(!room && code!=='plaza' && code!=='new')return refuse('missing');
    if(!room){
      let key=alphabet();
      while(this.rooms.has(key))key=alphabet();
      room={code:key,public:code==='plaza',people:new Map()};
      this.rooms.set(key,room);
    }
    if(room.people.size>=limit)return refuse('full');
    const [client,server]=Object.values(new WebSocketPair()) as Conn[];
    this.ctx.acceptWebSocket(server,[room.code]);
    let id=1;while(room.people.has(id))id++;
    const guest:Guest={id,code:room.code,joined:now,public:room.public,ping:now,...(look?{look}:{}),...(query.get('gear')==='1'?{gear:true}:{})};
    room.people.set(id,server);this.clients.set(server,guest);server.serializeAttachment(guest);
    // The last number tells newer players that this relay passes on the weapon in the hand.
    tell(server,['hello',id,room.code,room.public,1]);
    // Looks travel here and nowhere else: once to the people inside, once to the newcomer.
    if(look)this.all(room,['look',id,look],server);
    for(const ws of room.people.values()){
      const a=this.clients.get(ws)!;
      if(ws!==server&&a.look)tell(server,['look',a.id,a.look]);
    }
    this.all(room,this.roll(room));
    for(const ws of room.people.values()){
      const a=this.clients.get(ws)!;
      if(ws!==server && a.pos)tell(server,['p',a.id,fit(a.pos,guest)]);
    }
    if(room.marker)tell(server,['pin',...room.marker]);
    if(room.game)tell(server,this.results(room));
    return new Response(null,{status:101,webSocket:client});
  }
  private drop(ws:WebSocket){
    const a=this.clients.get(ws);if(!a)return;
    const r=this.rooms.get(a.code)!;
    this.clocks.delete(ws);this.clients.delete(ws);r.people.delete(a.id);
    if(!r.people.size){this.rooms.delete(a.code);return;}
    this.all(r,this.roll(r));
    if(r.marker?.[0]===a.id){delete r.marker;this.all(r,['pin']);}
    const g=r.game;
    if(g&&g.members[a.id]){
      delete g.members[a.id];
      if(!Object.keys(g.members).length || (g.start && !g.ended && Object.keys(g.members).length<2))delete r.game;
      else if(g.owner===a.id)g.owner=+Object.keys(g.members)[0];
      if(r.game?.start&&!g.ended&&Object.values(g.members).every(t=>t.time>0))g.ended=Date.now();
      this.all(r,this.results(r));
    }
    this.persist(r);
  }
  webSocketClose(ws:WebSocket,code:number){this.drop(ws);bye(ws,code===1000?1000:4001,'left');}
  webSocketError(ws:WebSocket){this.drop(ws);bye(ws,4001,'closed');}
  private gate(r:Room,c:Guest,now:number){
    const g=r.game;if(!g)return;
    if(now-(g.ended || g.at)>(g.ended?32_000:g.start?630_000:125_000)){
      delete r.game;this.post(r);return;
    }
    const lap=g.members[c.id];if(!c.pos||!lap||!g.start||now<g.start||g.ended||lap.time)return;
    const points=circuits[g.track].points;
    const [x,z]=points[lap.gate];
    if(Math.hypot(x-c.pos[0]/10,z-c.pos[2]/10)>22)return;
    const [bx,bz]=points[lap.gate-1];
    if(now-lap.last<Math.max(350,(Math.hypot(bx-x,bz-z)-44)*1000/78))return;
    if(g.track===relayIndex&&g.last===c.id)return;
    g.last=c.id;
    const advance=(l:Lap)=>{
      l.gate++;l.last=now;if(l.gate===points.length)l.time=now-g.start;
    };
    if(g.track===relayIndex)Object.values(g.members).forEach(advance);else advance(lap);
    if(Object.values(g.members).every(l=>l.time>0))g.ended=now;
    this.post(r);
  }
  private race(ws:WebSocket,r:Room,c:Guest,op:string,n:unknown,now:number){
    const err=(reason:string)=>tell(ws,['err',reason]);
    let g=r.game;
    if(op==='offer'){
      if(g&&!g.ended)return err('busy');
      if(!isInt(n,0,circuits.length-1)||!c.pos)return err('roam');
      g=r.game={track:n,owner:c.id,start:0,at:now,ended:0,last:0,members:{}};
      g.members[c.id]={gate:1,last:0,time:0};
    }else if(!g)return;
    else if(op==='accept'){
      if(g.start||!c.pos)return err('busy');
      if(g.members[c.id])return;
      g.members[c.id]={gate:1,last:0,time:0};
    }else if(op==='drop'){
      if(g.ended||!g.members[c.id])return;
      delete g.members[c.id];
      if(!Object.keys(g.members).length||g.owner===c.id||(g.start&&Object.keys(g.members).length<2))delete r.game;
      else if(g.start&&Object.values(g.members).every(t=>t.time>0))g.ended=now;
    }else if(op==='go'){
      if(g.owner!==c.id||g.start||Object.keys(g.members).length<2)return err('people');
      const [x,z]=circuits[g.track].points[0];
      if(!c.pos||Math.hypot(x-c.pos[0]/10,z-c.pos[2]/10)>35)return err('gate');
      const ready:string[]=[];
      for(const k of Object.keys(g.members)){
        const a=this.clients.get(r.people.get(+k)!)?.pos;
        if(a&&Math.hypot(x-a[0]/10,z-a[2]/10)<=35)ready.push(k);
      }
      // Friends in a private room expect the host to wait for the whole group.
      if(ready.length<2||(!r.public&&ready.length!==Object.keys(g.members).length))return err('gate');
      for(const k of Object.keys(g.members))if(!ready.includes(k))delete g.members[+k];
      for(const k of ready)g.members[+k].last=now+3300;
      g.start=now+3300;g.at=now;
    }else return;
    this.post(r);
  }
  webSocketMessage(ws:Conn,raw:string|ArrayBuffer) {
    const a=this.clients.get(ws);if(!a)return;
    const close=(reason:string)=>{this.drop(ws);bye(ws,4002,reason);};
    if(typeof raw!=='string'||raw.length>172)return close('invalid');
    const now=Date.now(),r=this.rooms.get(a.code)!;
    const clock=this.clocks.get(ws)??{credit:18,now,last:0,action:0,race:6,raceAt:now};
    clock.credit=Math.min(18,clock.credit+(now-clock.now)*.012)-1;clock.now=now;
    this.clocks.set(ws,clock);
    if(clock.credit<0)return close('slow');
    if(!this.budget())return close('capacity');
    let msg:unknown;
    try{msg=JSON.parse(raw);}catch{return close('invalid');}
    if(!Array.isArray(msg)||msg.length>2||!msg.length)return close('invalid');
    const [op,v]=msg;
    a.ping=now;
    if(op==='p'){
      if(!validPose(v,!!a.gear))return close('invalid');
      if(now-clock.last<85)return;
      clock.last=now;a.pos=v;ws.serializeAttachment(a);
      for(const other of r.people.values())if(other!==ws)tell(other,['p',a.id,fit(v,this.clients.get(other)!)]);
      this.gate(r,a,now);return;
    }
    if(op==='gone'){
      if(!a.pos)return;
      delete a.pos;
      // A private party may immediately regroup after fast travel. Throttle
      // repeated transitions there and every transition in a public plaza.
      if(r.public || now-(clock.hiddenAt??0)<1500)clock.last=now+420-85;
      clock.hiddenAt=now;
      this.all(r,['gone',a.id],ws);
      ws.serializeAttachment(a);return;
    }
    if(op==='beat'){this.expire(now);this.gate(r,a,now);ws.serializeAttachment(a);tell(ws,['ok']);return;}
    if(op==='leave'){this.drop(ws);bye(ws,1000,'left');return;}
    if(['say','pin','clear'].includes(op)){
      if(now-clock.action<340){tell(ws,['err','slow']);return;}
      clock.action=now;
    }
    if(op==='say' && isInt(v,0,words.length-1)){this.all(r,['say',a.id,v]);return;}
    if(op==='pin' && !a.pos){tell(ws,['err','roam']);return;}
    if(op==='pin'&&a.pos){
      if(!inCity(a.pos[0],a.pos[2]))return;
      r.marker=[a.id,a.pos[0],a.pos[2]];this.all(r,['pin',...r.marker]);this.persist(r);return;
    }
    if(op==='clear'){if(r.marker?.[0]===a.id){delete r.marker;this.all(r,['pin']);this.persist(r);}return;}
    if(['offer','accept','drop','go'].includes(op)){
      clock.race=Math.min(6,clock.race+(now-clock.raceAt)*.001);clock.raceAt=now;
      if(clock.race<1){tell(ws,['err','slow']);return;}
      clock.race-=1;
      return this.race(ws,r,a,op,v,now);
    }
    close('invalid');
  }
}
