import {joseGold,joseHair,solid} from './jose.mjs';

// José's hair and jewellery and the couple's enamel pins, bound in the same
// skinned mesh. The actor still uses one material per LOD and no accessory
// needs per-frame JS. Darío's own cut is modelled in his head.
export function costume(name,vertices,triangles,lod,strands){
  if(name!=='m_business_05'&&name!=='m_business_02')return;
  const jose=name==='m_business_05',base=triangles.length;
  function oval(x,y,z,w,h,d,tilt,skin,part,rows=4,cols=7){
    const start=vertices.length;
    for(let j=0;j<=rows;j++)for(let i=0;i<cols;i++){
      const a=Math.PI*i*2/cols,b=Math.PI*j/rows;
      const u=Math.cos(a)*Math.sin(b),v=Math.cos(b),t=Math.sin(a)*Math.sin(b);
      const c=Math.cos(tilt),s=Math.sin(tilt);
      const xyz=[x+u*w*c-v*h*s,y+v*h*c+u*w*s,z+t*d];
      const n=[u/w*c-v/h*s,v/h*c+u/w*s,t/d],scale=126/Math.hypot(...n);
      vertices.push({xyz,normal:n.map(n=>Math.round(n*scale)),skin,part,uv:[0,0]});
      if(j===rows)continue;
      const i0=start+j*cols+i,i1=start+j*cols+(i+1)%cols;
      if(j)triangles.push(i0,i1,i0+cols);
      if(j<rows-1)triangles.push(i1,i1+cols,i0+cols);
    }
  }
  if(jose){
    const hit=solid(vertices,triangles);
    joseGold(vertices,triangles,lod,oval,hit);
    joseHair(vertices,triangles,lod,strands,hit);
  }
  if(lod!==1)return;
  // Project the lapel pin and three buttons directly onto the suit shell.
  for(const [x,y,r] of [[.102,1.398,.014],[0,1.263,.006],[0,1.193,.006],[0,1.122,.006]]){
    let height=-1,skin;
    for(let i=0;i<base;i+=3){
      const [A,B,C]=triangles.slice(i,i+3).map(n=>vertices[n]);
      const [a,b,c]=[A.xyz,B.xyz,C.xyz];
      const det=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
      if(Math.abs(det)<1e-8)continue;
      const u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/det;
      const v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/det;
      if(u<0||v<0||u+v>1)continue;
      const z=u*a[2]+v*b[2]+(1-u-v)*c[2];
      if(z>height){height=z;skin=u>v&&u>1-u-v?A.skin:v>1-u-v?B.skin:C.skin;}
    }
    if(skin)oval(x,y,height+.002,r,r,.006,0,skin,6,3,7);
  }
}
