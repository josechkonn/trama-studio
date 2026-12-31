// What the models of the library share. modelos.mjs copies it to the project next to them.
import * as THREE from "three";

/** Position in metres: x to the right, y up, z towards the camera. */
export type V3 = [x: number, y: number, z: number];

/** Number from 0 to 1 that depends only on its two seeds, so every render draws the same. */
export const azar = (pieza: number, uso = 0) => {
  let n = Math.imul(Math.floor(pieza) + 1, 0x9e3779b1) ^ Math.imul(Math.floor(uso) + 1, 0x85ebca6b);
  n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d);
  n = Math.imul(n ^ (n >>> 12), 0x297a2d39);
  return ((n ^ (n >>> 15)) >>> 0) / 2 ** 32;
};

/**
 * Lets a material lose its colour (`gris`) and fade into the background (`apaga`), both from 0 to 1, for what stops being
 * the focus. Change `.value` in each frame.
 */
export const conGris = <M extends THREE.Material>(m: M) => {
  const controles = { gris: { value: 0 }, apaga: { value: 0 }, fondo: { value: new THREE.Color("#101010") } };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, controles);
    const declarar = "uniform float gris, apaga;\nuniform vec3 fondo;\nvoid main() {";
    // At the end of the shader, on the colour that is already lit.
    const mezclar = `#include <dithering_fragment>
      float luz = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
      gl_FragColor.rgb = mix(mix(gl_FragColor.rgb, vec3(luz * 0.85), gris), fondo, apaga);`;
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", declarar).replace("#include <dithering_fragment>", mezclar);
  };
  return { m, ...controles };
};
