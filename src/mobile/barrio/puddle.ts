import * as T from 'three';

/** Warm light on the pavement round a cart after dark: one draw, laid over the ground as it really rises and falls. */
export function puddle(rise:(x:number,z:number)=>number) {
  const R=3.6,rings=6,seg=20,at:number[]=[0,rise(0,0)+.03,.1],far:number[]=[0],index:number[]=[];
  for(let r=1;r<=rings;r++)for(let i=0;i<seg;i++) {
    const d=r/rings,a=i/seg*Math.PI*2,x=Math.sin(a)*R*d,z=.1+Math.cos(a)*R*d;
    at.push(x,rise(x,z)+.03,z);far.push(d);
    const me=1+(r-1)*seg+i,next=1+(r-1)*seg+(i+1)%seg;
    if(r===1)index.push(0,me,next);else index.push(me-seg,me,next,me-seg,next,next-seg);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(at,3));
  geo.setAttribute('far',new T.Float32BufferAttribute(far,1));
  geo.setIndex(index);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
    vertexShader:'attribute float far; varying float d; void main(){d=far;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying float d; void main(){float a=1.-smoothstep(0.,1.,d);gl_FragColor=vec4(vec3(1.,.66,.32)*.42*a*a,1.);\n#include <colorspace_fragment>\n}',
  });
  const mesh=new T.Mesh(geo,material);
  mesh.visible=false;
  return {mesh,dispose(){mesh.removeFromParent();geo.dispose();material.dispose();}};
}
