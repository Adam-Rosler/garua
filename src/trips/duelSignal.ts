// Friends exchange a single-use invitation and a reply. Only the fields needed
// for one data channel cross the clipboard. Never accept SDP or server URLs
// from the input. The only network helper lives in the local, opt-in config.
export const maxCode = 6144;
type Kind='offer'|'answer';
type Address=[string,number,string,number,'host'|'srflx'];
type Signal=[string,boolean,boolean,string,string,string,string,string,string,number,Address[]];
export type Course={id:string;future:boolean;online:boolean};
const prefix=(kind:Kind)=>kind==='offer'?'GARUA1-I-':'GARUA1-R-';
const port=(v:unknown)=>typeof v==='number'&&Number.isInteger(v)&&v>=1024&&v<=65535;
const token=(v:unknown,re:RegExp)=>typeof v==='string'&&re.test(v);
const fail=():never=>{throw Error('code');};

function address(host:string,online:boolean){
  if(typeof host!=='string'||host.length>72)return false;
  // A browser can mask the host address behind a local mDNS name.
  if(/^[a-z0-9][a-z0-9-]{0,62}\.local$/i.test(host))return true;
  if(host.includes(':')){
    if(!/^[a-f0-9:]+$/i.test(host))return false;
    let ip:string;
    try{ip=new URL('http://['+host+']/').hostname.slice(1,-1);}catch{return false;}
    return /^f(?:[cd][a-f\d]{2}|e[89ab][a-f\d]):/i.test(ip)||(online&&/^[23][a-f\d]{3}:/i.test(ip));
  }
  const octets=host.split('.');
  if(octets.length!==4||octets.some(s=>!/^(0|[1-9]\d?\d?)$/.test(s)||Number(s)>255))return false;
  const [a,b]=octets.map(Number);
  if(a===0||a===127||a>=224)return false;
  return online||a===10||(a===172&&b>=16&&b<=31)||(a===192&&b===168)||(a===169&&b===254);
}

function candidate(p:unknown,online:boolean):p is Address{
  return Array.isArray(p)&&p.length===5&&token(p[0],/^[a-zA-Z0-9+/]{1,32}$/)&&
    Number.isInteger(p[1])&&p[1]>0&&p[1]<=0xffffffff&&address(p[2],online)&&port(p[3])&&
    (p[4]==='host'||(online&&p[4]==='srflx'));
}

function valid(data:unknown,kind:Kind): data is Signal {
  if(!Array.isArray(data)||data.length!==11)return false;
  const [id,future,online,room,mid,user,pwd,fp,setup,sctp,paths]=data;
  return token(id,/^[a-z]{1,24}$/)&&typeof future==='boolean'&&typeof online==='boolean'&&
    token(room,/^[0-9a-f]{24}$/)&&token(mid,/^[\w.-]{1,24}$/)&&
    token(user,/^[a-zA-Z0-9+/]{4,256}$/)&&token(pwd,/^[a-zA-Z0-9+/]{22,256}$/)&&
    token(fp,/^[0-9a-f]{64}$/i)&&(kind==='offer'?setup==='actpass':setup==='active'||setup==='passive')&&
    port(sctp)&&Array.isArray(paths)&&paths.length>0&&paths.length<=16&&paths.every(p=>candidate(p,online));
}

export function issue(desc:RTCSessionDescription,course:Course,room:string){
  const lines=desc.sdp.split(/\r?\n/);
  const field=(key:string)=>lines.find(v=>v.startsWith(key))?.slice(key.length)??'';
  const paths:Address[]=[];
  for(const line of lines){
    if(!line.startsWith('a=candidate:'))continue;
    const [f,c,protocol,p,host,n,,type]=line.slice(12).split(' ');
    if(c!=='1'||protocol?.toLowerCase()!=='udp')continue;
    const item=[f,Number(p),host,Number(n),type];
    if(candidate(item,course.online))paths.push(item);
  }
  if(paths.length===0)throw Error('network');
  const kind=desc.type as Kind;
  const data=[course.id,course.future,course.online,room,field('a=mid:'),field('a=ice-ufrag:'),field('a=ice-pwd:'),
    field('a=fingerprint:sha-256 ').replaceAll(':',''),field('a=setup:'),Number(field('a=sctp-port:')),paths.slice(0,16)];
  if(!valid(data,kind))throw Error('network');
  const code=prefix(kind)+btoa(JSON.stringify(data)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  if(code.length>maxCode)throw Error('network');
  return code;
}

export function readCode(text:string,kind:Kind,course:Course,expected?:string){
  if(typeof text!=='string'||text.length>maxCode)fail();
  const code=text.replace(/\s/g,'');
  const tag=prefix(kind);
  if(!code.startsWith(tag)||!/^[\w-]+$/.test(code))fail();
  let data:unknown;
  try{data=JSON.parse(atob(code.slice(tag.length).replace(/-/g,'+').replace(/_/g,'/')));}
  catch{return fail();}
  if(!valid(data,kind))return fail();
  const [id,future,online,room,mid,user,pwd,fp,setup,sctp,paths]=data;
  if(id!==course.id||future!==course.future)throw Error('course');
  if(online!==course.online)throw Error(online?'remote':'local');
  if(expected&&room!==expected)throw Error('room');
  // Normalize the remote description. No audio/video tracks, relays or
  // arbitrary SDP attributes are permitted. ICE candidates are all gathered.
  const sdp=['v=0','o=- 1 2 IN IP4 127.0.0.1','s=-','t=0 0','a=group:BUNDLE '+mid,
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel','c=IN IP4 0.0.0.0',
    'a=mid:'+mid,'a=ice-ufrag:'+user,'a=ice-pwd:'+pwd,
    'a=fingerprint:sha-256 '+fp.match(/../g)!.join(':'),'a=setup:'+setup,'a=sctp-port:'+sctp,
    'a=max-message-size:65536',...paths.map(([f,p,ip,n,type])=>
      'a=candidate:'+f+' 1 udp '+p+' '+ip+' '+n+' typ '+type+(type==='srflx'?' raddr 0.0.0.0 rport 0':'')),
    'a=end-of-candidates',''].join('\r\n');
  return {room,description:{type:kind,sdp}};
}

export type DuelFrame={x:number;z:number;yaw:number;speed:number;stage:number;time:number;driving:boolean;finished:boolean};

export function decodeFrame(packet:unknown[]):DuelFrame|null {
  if(packet.length!==9||packet[0]!=='p')return null;
  const [,x,z,yaw,speed,stage,time,driving,finished]=packet;
  if(typeof x!=='number'||typeof z!=='number'||typeof yaw!=='number'||typeof speed!=='number'||
    typeof stage!=='number'||typeof time!=='number'||typeof driving!=='boolean'||typeof finished!=='boolean')return null;
  if(!(Math.abs(x)<=4096&&Math.abs(z)<=4096&&Math.abs(yaw)<=Math.PI&&Math.abs(speed)<=120&&
    Number.isInteger(stage)&&stage>=1&&stage<=4&&time>=0&&time<86400&&finished===(stage===4)))return null;
  return {x,z,yaw,speed,stage,time,driving,finished};
}
