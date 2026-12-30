import * as THREE from 'three'

/** The bulbs under the awning of the cart in front of the player: where, and how bright. w = 0 is off. */
export const LAMP = { value: new THREE.Vector4() }
/** Added to people and street props just before the final colour. No real light source, so no city shader is compiled again at dusk. */
export const lampHeader = 'uniform vec4 lamp;\n'
export const lampLight = `
        if (lamp.w>0.) {
          vec3 toLamp = (viewMatrix*vec4(lamp.xyz,1.)).xyz + vViewPosition;
          float far2 = dot(toLamp,toLamp);
          outgoingLight += diffuseColor.rgb*vec3(1.,.74,.43)*lamp.w*(.32+.68*max(0.,dot(normal,toLamp*inversesqrt(far2+1e-4))))/(1.+.42*far2);
        }`
