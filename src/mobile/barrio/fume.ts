import * as T from 'three';

// One draw of soft wisps over the coals of an anticucho cart.
export function fume() {
  const geo=new T.BufferGeometry(),at:number[]=[],index:number[]=[];
  for(let i=0;i<9;i++) {
    const j=i*4,d=i/9;
    at.push(-1,-1,d,1,-1,d,1,1,d,-1,1,d);
    index.push(j,j+1,j+2,j,j+2,j+3);
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(at,3));
  geo.setIndex(index);
  geo.boundingSphere=new T.Sphere(new T.Vector3(0,1,0),1.9);
  const material=new T.ShaderMaterial({
    depthWrite:false,transparent:true,uniforms:{elapsed:{value:0},light:{value:1}},
    vertexShader:`
      uniform float elapsed; varying vec2 q; varying float age;
      void main() {
        q=position.xy; float o=position.z*31.4; age=fract(elapsed*.23+position.z);
        vec3 c=vec3(.22*(fract(o)-.5)+.12*sin(age*5.+o)*age-.5*age*age,age*1.75,.06*sin(o)+.14*cos(age*4.+o)*age);
        vec4 view=modelViewMatrix*vec4(c,1.); view.xy+=q*(.05+.36*age);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      uniform float light; varying vec2 q; varying float age;
      void main() {
        float a=(1.-smoothstep(.0,1.,dot(q,q)))*smoothstep(0.,.1,age)*(1.-smoothstep(.25,1.,age));
        vec3 c=mix(vec3(.55,.24,.07),vec3(.62,.63,.66)*light,smoothstep(0.,.16,age));
        gl_FragColor=vec4(c,.27*a);
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new T.Mesh(geo,material);
  return {mesh,update(time:number,day:number){material.uniforms.elapsed.value=time;material.uniforms.light.value=.22+.78*day;},
    dispose(){mesh.removeFromParent();geo.dispose();material.dispose();}};
}
