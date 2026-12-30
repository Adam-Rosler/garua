// José's long wavy hair and his gold chain for the phone, laid on the scalp
// and the jacket he really wears and bound into the same skinned mesh: no
// extra draw, no per-frame work. The look follows src/actors/jose.ts.
const mix=(a,b,t)=>a+(b-a)*t,PI=Math.PI;
const smooth=(a,b,v)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t);};
const HEAD=5,NECK=4,CHEST=3;
const skull=[0,1.7,.022],radius=[.089,.103,.1];
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(n=>n/l);};

/** Bind-pose surface queries on the triangles of the suit and the head. */
export function solid(vertices,triangles){
  const list=[];
  for(let i=0;i<triangles.length;i+=3)list.push(triangles.slice(i,i+3).map(n=>vertices[n]));
  // Highest point along +axis or -axis at a place given by the two others.
  return function hit(axis,sign,p){
    const [u,v]=[0,1,2].filter(k=>k!==axis);
    let best;
    for(const tri of list){
      const [a,b,c]=tri.map(t=>t.xyz);
      const det=(b[v]-c[v])*(a[u]-c[u])+(c[u]-b[u])*(a[v]-c[v]);
      if(Math.abs(det)<1e-9)continue;
      const s=((b[v]-c[v])*(p[u]-c[u])+(c[u]-b[u])*(p[v]-c[v]))/det;
      const t=((c[v]-a[v])*(p[u]-c[u])+(a[u]-c[u])*(p[v]-c[v]))/det;
      if(s<-1e-6||t<-1e-6||s+t>1+1e-6)continue;
      const at=s*a[axis]+t*b[axis]+(1-s-t)*c[axis];
      if(!best||at*sign>best.at*sign)best={at,skin:tri[s>t&&s>1-s-t?0:t>1-s-t?1:2].skin};
    }
    return best;
  };
}

/** Near the scalp the hair is the head's. The lengths lie on the chest and
 * the back, so they stay there while he turns his head. */
function bind(y){
  const chest=.94*(1-smooth(1.455,1.575,y)),head=(1-chest)*smooth(1.49,1.64,y);
  const w=[Math.round(head*255),Math.round(chest*255)];
  return [HEAD,CHEST,NECK,0,w[0],w[1],255-w[0]-w[1],0];
}

export function joseHair(vertices,triangles,lod,rect,hit){
  const near=lod===1;
  const over=near?5:3,rows=near?11:6;
  // One hanging sheet: azimuths a..b (0 is his face, 180 the back) on side s.
  function sheet(s,a,b,cols,{lift=.012,tip,part=true,wave=1,phase=0,strands=2,loose=false}){
    const start=vertices.length,grid=[],width=cols+1;
    for(let i=0;i<=cols;i++){
      const t=i/cols,phi=mix(a,b,t)*PI/180,line=[];
      // Along the parting, from the hairline above his left eye to the whorl.
      const p=Math.min(1,smooth(a,b,mix(a,b,t))*1.5);
      const root=unit([mix(.13,.02,p),mix(.74,.985,p),mix(.70,-.24,p)]);
      const side=[s*Math.sin(phi),0,Math.cos(phi)];
      // A loose lock leaves the body of hair in its middle and joins it at both edges.
      const up=loose?mix(.010,lift,Math.sin(t*PI)):lift+(near&&i%2?.0035:0);
      const place=(d,h)=>skull.map((c,k)=>c+d[k]*(radius[k]+h));
      for(let j=part?0:over;j<=over;j++){
        const k=j/over,dot=root[0]*side[0]+root[2]*side[2],w=Math.acos(dot);
        const d=root.map((n,m)=>(n*Math.sin((1-k)*w)+side[m]*Math.sin(k*w))/Math.sin(w));
        // Flat at the parting, full above the ears.
        line.push(place(d,mix(loose?-.006:-.001,up,Math.sin(Math.min(1,k*1.9)*PI/2))+(j&&j<over?.0016*Math.sin(j*1.9+i*.6)*wave:0)));
      }
      let end=tip(mix(a,b,t));
      const top=hit(1,1,[skull[0]+side[0]*.112,0,skull[2]+side[2]*.1]);
      const across=Math.abs(Math.cos(phi));
      if(top&&across<.42)end=Math.max(end,mix(top.at+.008,end,smooth(.2,.42,across)));
      let push=0;
      for(let j=1;j<=rows;j++){
        const y=mix(skull[1],end,j/rows),drop=skull[1]-y;
        const tight=1-.10*smooth(0,.1,drop)+.10*smooth(.12,.24,drop);
        const A=wave*mix(.003,.0165,smooth(-.02,.13,drop)),g=drop*2*PI/.135+phase+(b-a)/cols*i*.028;
        const q=place(side,up),out=A*Math.sin(g),along=A*.7*Math.cos(g)*smooth(0,.35,Math.sin(phi));
        q[0]=q[0]*tight+side[0]*out+side[2]*along*s;q[1]=y;
        q[2]=skull[2]+(q[2]-skull[2])*tight+side[2]*out-side[0]*along*s;
        // Rest on the jacket, in front of the shoulder or behind it.
        const front=Math.cos(phi)>-.12,cloth=y<1.6?hit(2,front?1:-1,[q[0],y,0]):undefined;
        let need=0;
        if(cloth&&across>.2){
          const rest=cloth.at+(front?1:-1)*(.012+up*.5+A*.5*(1+Math.sin(g)));
          need=front?Math.max(0,rest-q[2]):Math.min(0,rest-q[2]);
        }
        // Fall towards the cloth over two rows instead of in one corner.
        push=Math.abs(need)>Math.abs(push)?need:mix(push,need,.45);
        q[2]+=push;
        line.push(q);
      }
      grid.push(line);
    }
    const tall=grid[0].length;
    const length=grid.map(l=>{let n=0;return l.map((q,j)=>j?(n+=Math.hypot(...q.map((v,k)=>v-l[j-1][k]))):0);});
    for(let i=0;i<=cols;i++)for(let j=0;j<tall;j++){
      // Broad normals: one body of hair with waves in it, no facets.
      const g=(x,y)=>grid[Math.min(cols,Math.max(0,x))][Math.min(tall-1,Math.max(0,y))];
      const U=g(i+1,j).map((v,k)=>v-g(i-1,j)[k]),V=g(i,j+1).map((v,k)=>v-g(i,j-1)[k]);
      let n=[U[1]*V[2]-U[2]*V[1],U[2]*V[0]-U[0]*V[2],U[0]*V[1]-U[1]*V[0]];
      const q=grid[i][j],o=unit([q[0],(q[1]-skull[1])*(q[1]>skull[1]?1:0),q[2]-(q[1]<1.6?-.01:skull[2])]);
      n=Math.hypot(...n)<1e-9?o:unit(n);
      if(n[0]*o[0]+n[1]*o[1]+n[2]*o[2]<0)n=n.map(v=>-v);
      n=unit(n.map((v,k)=>v+o[k]*.35));
      const [x,y,w]=rect,u=i/cols*strands%2,ping=u>1?2-u:u;
      const e=(v,dim)=>Math.round(v*32767/dim);
      vertices.push({xyz:q,normal:n.map(v=>Math.round(v*126)),part:7,skin:bind(q[1]),
        uv:[e(x+(.02+.96*ping)*w,1536),e(y+mix(loose?.2:.01,.99,length[i][j]/length[i][tall-1])*w,1024)]});
    }
    for(let i=0;i<cols;i++)for(let j=0;j<tall-1;j++){
      const k=start+i*tall+j,quad=[[k,k+1,k+tall],[k+1,k+tall+1,k+tall]];
      for(const tri of quad){
        const [A,B,C]=tri.map(n=>vertices[n]),e=B.xyz.map((v,m)=>v-A.xyz[m]),f=C.xyz.map((v,m)=>v-A.xyz[m]);
        const n=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]];
        if(Math.hypot(...n)<1e-9)continue;
        // Double sided: the winding has to agree with the light.
        const face=n[0]*(A.normal[0]+B.normal[0]+C.normal[0])+n[1]*(A.normal[1]+B.normal[1]+C.normal[1])+n[2]*(A.normal[2]+B.normal[2]+C.normal[2]);
        triangles.push(...(face>0?tri:[tri[0],tri[2],tri[1]]));
      }
    }
  }
  for(const s of [-1,1]){
    const tip=d=>d<100?mix(1.395,1.50,smooth(76,102,d)):mix(1.50,1.375,smooth(102,145,d));
    sheet(s,s>0?60:56,180,near?9:5,{tip,strands:3});
    if(!near)continue;
    // Loose locks over the body of hair, beside the face and down the back.
    sheet(s,s>0?66:61,s>0?92:90,2,{lift:.024,tip:d=>mix(1.375,1.42,(d-61)/31),phase:.5,strands:.9,loose:true});
    sheet(s,124,157,2,{lift:.024,tip:()=>1.355,phase:.7,strands:.9,loose:true});
  }
}

/** Neck chain with its sun medallion, over the shirt and the tie. */
export function joseGold(vertices,triangles,lod,oval,hit){
  const links=lod===1?18:8,sides=3,line=[];
  for(let i=0;i<=links;i++){
    const t=i/links*2-1,x=.078*Math.sin(t*PI/2),y=mix(1.352,1.535,Math.abs(t)**1.5);
    const c=hit(2,1,[x,y,0]);
    if(c)line.push({p:[x,y,c.at+.006],skin:c.skin});
  }
  const start=vertices.length,r=lod===1?.0036:.005;
  line.forEach(({p,skin},i)=>{
    const a=line[Math.max(0,i-1)].p,b=line[Math.min(line.length-1,i+1)].p,d=unit(b.map((v,k)=>v-a[k]));
    const n=[-d[1],d[0],0];
    for(let j=0;j<sides;j++){
      const w=j/sides*2*PI+PI/2,m=unit([n[0]*Math.cos(w),n[1]*Math.cos(w),Math.sin(w)]);
      vertices.push({xyz:p.map((v,k)=>v+m[k]*r),normal:m.map(v=>Math.round(v*126)),skin,part:6,uv:[0,0]});
    }
  });
  for(let i=0;i<line.length-1;i++)for(let j=0;j<sides;j++){
    const a=start+i*sides+j,b=start+i*sides+(j+1)%sides;
    triangles.push(a,b,a+sides,b,b+sides,a+sides);
  }
  const at=hit(2,1,[0,1.338,0]);
  if(at)oval(0,1.338,at.at+.007,.017,.017,.005,0,at.skin,6,3,lod===1?10:6);
  if(lod!==1)return;
  // Folded silk in the breast pocket, on his left like the pin.
  const peaks=[[-.024,0],[-.017,.021],[-.007,.009],[.004,.027],[.012,.012],[.021,.018],[.025,0]];
  const at0=vertices.length;
  for(const low of [0,1])for(const [dx,h] of peaks){
    const x=.108+dx,y=1.338+(low?-.004:h),c=hit(2,1,[x,y,0]);
    vertices.push({xyz:[x,y,(c?.at??.1)+(low?.001:.004)],normal:[dx*1200|0,35,112],skin:hit(2,1,[.108,1.34,0]).skin,part:4,uv:[0,0]});
  }
  for(let i=0;i<peaks.length-1;i++){const k=at0+i,l=k+peaks.length;triangles.push(k,l,l+1,k,l+1,k+1);}
}
