import * as T from 'three';

// Only the immobilised truck needs this material. A single transparent batch
// of view-facing wisps rises from one side of the radiator.
export function smoke(){
  const geo=new T.BufferGeometry(),vertices:number[]=[],indices:number[]=[];
  for(let i=0;i<10;i++){
    const j=i*4,delay=i*.1;
    vertices.push(-1,-1,delay,1,-1,delay,1,1,delay,-1,1,delay);
    indices.push(j,j+1,j+2,j,j+2,j+3);
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setIndex(indices);
  geo.boundingSphere=new T.Sphere(new T.Vector3(0,1.9,0),3.4);
  const material=new T.ShaderMaterial({
    depthWrite:false,transparent:true,uniforms:{elapsed:{value:0}},
    vertexShader:`
      uniform float elapsed;
      varying vec2 q;
      varying float age;
      void main(){
        q=position.xy;
        float offset=position.z*31.42;
        age=fract(elapsed*.32+position.z);
        vec3 center=vec3(.33*sin(age*5.+offset)*age-.43*age*age,
            age*3.75,.3*cos(age*4.+offset)*age);
        vec4 view=modelViewMatrix*vec4(center,1.);
        view.xy+=q*(.26+.7*age);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      varying vec2 q;
      varying float age;
      void main(){
        float body=1.-smoothstep(.012,1.,dot(q,q));
        float opacity=smoothstep(0.,.12,age)*(1.-smoothstep(.34,1.,age));
        vec3 plume=mix(vec3(.43,.15,.028),vec3(.19,.203,.22),smoothstep(.0,.23,age));
        gl_FragColor=vec4(plume,.49*body*opacity);
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new T.Mesh(geo,material);
  mesh.position.set(.79,1.37,3.25);
  return {mesh,advance(time:number){material.uniforms.elapsed.value=time;},
    dispose(){mesh.removeFromParent();geo.dispose();material.dispose();}};
}
