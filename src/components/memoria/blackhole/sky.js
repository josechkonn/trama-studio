// One deterministic celestial sphere, shared by unobstructed sky and bent rays.
// Optimized for low GPU/VRAM usage: procedural nebula baked once at startup,
// analytical subpixel starfield in GLSL, and zero redraws when the camera is stationary.
let spaceSkyTextureCanvas;
function createSpaceSkyTexture(doc) {
  if (spaceSkyTextureCanvas) return spaceSkyTextureCanvas;
  const low = doc.createElement('canvas');
  low.width = 512; low.height = 256;
  const context = low.getContext('2d');
  const pixels = context.createImageData(low.width, low.height);
  const hash = (x, y, z) => {
    let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const smooth = x => x * x * (3 - 2 * x);
  const mix = (a, b, t) => a + (b - a) * t;
  function noise(x, y, z) {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    const fx = smooth(x - ix), fy = smooth(y - iy), fz = smooth(z - iz);
    return mix(mix(mix(hash(ix, iy, iz), hash(ix + 1, iy, iz), fx),
      mix(hash(ix, iy + 1, iz), hash(ix + 1, iy + 1, iz), fx), fy),
      mix(mix(hash(ix, iy, iz + 1), hash(ix + 1, iy, iz + 1), fx),
      mix(hash(ix, iy + 1, iz + 1), hash(ix + 1, iy + 1, iz + 1), fx), fy), fz);
  }
  function field(x, y, z) {
    return noise(x * 2.2 + 11, y * 2.2, z * 2.2) * .48
      + noise(x * 5.3, y * 5.3 + 23, z * 5.3) * .30
      + noise(x * 13.1, y * 13.1, z * 13.1 + 7) * .16
      + noise(x * 29.7 + 41, y * 29.7, z * 29.7) * .06;
  }
  for (let row = 0; row < low.height; row++) {
    const lat = ((row + .5) / low.height - .5) * Math.PI;
    const cy = Math.cos(lat), y = Math.sin(lat);
    for (let col = 0; col < low.width; col++) {
      const lon = ((col + .5) / low.width - .5) * 2 * Math.PI;
      const x = Math.sin(lon) * cy, z = -Math.cos(lon) * cy;
      const n = field(x, y, z);
      const warp = (noise(x * 3 + 8, y * 3 - 2, z * 3) - .5) * .20;
      const latitude = x * .706 + y * .706 + z * .055 + warp;
      const band = Math.exp(-latitude * latitude / .035);
      const core = Math.pow(Math.max(0, -.32 * x + .14 * y - .937 * z), 7);
      const dust = .08 + .92 * smooth(Math.min(1, Math.max(0, (n - .35) * 4.4)));
      const cloud = band * (11 + 34 * core) * dust * (.32 + n);
      const blue = Math.pow(Math.max(0, .78 * x - .25 * y + .573 * z), 3);
      const rust = core * noise(x * 4 + 71, y * 4, z * 4);
      const at = (row * low.width + col) * 4;
      pixels.data[at] = 1.0 + cloud * (.86 + rust * .70) + blue * band * 2;
      pixels.data[at + 1] = 1.8 + cloud * (.73 - rust * .15) + blue * band * 5;
      pixels.data[at + 2] = 4.0 + cloud * (1.48 - rust * .38) + blue * band * 12;
      pixels.data[at + 3] = 255;
    }
  }
  context.putImageData(pixels, 0, 0);
  const canvas = doc.createElement('canvas');
  canvas.width = 1536; canvas.height = 768;
  const paint = canvas.getContext('2d');
  paint.imageSmoothingEnabled = true;
  paint.imageSmoothingQuality = 'high';
  paint.drawImage(low, 0, 0, canvas.width, canvas.height);
  spaceSkyTextureCanvas = canvas;
  return canvas;
}

export const SPACE_SKY_GLSL = `
  uniform sampler2D uSpaceSky;
  uniform vec3 uSpaceObserver;
  float skyHash(vec3 p) {p=fract(p*vec3(.1031,.11369,.13787));p+=dot(p,p.yzx+19.19);return fract((p.x+p.y)*p.z);}
  vec3 spaceSky(vec3 worldRay, float time) {
    vec3 ray = normalize(worldRay);
    float b = dot(uSpaceObserver, ray);
    float t = -b + sqrt(max(0., b*b + 6400. - dot(uSpaceObserver,uSpaceObserver)));
    vec3 skyRay = normalize(uSpaceObserver + ray*t);
    vec2 uv = vec2(.5 + atan(skyRay.x, -skyRay.z) / 6.28318530718,
                   .5 + asin(clamp(skyRay.y, -1., 1.)) / 3.14159265359);
    vec3 result = textureLod(uSpaceSky, uv, 0.).rgb;
    float latitude = dot(skyRay, vec3(.706, .706, .055));
    float band = exp(-latitude * latitude / .035);
    vec2 starGrid = uv * vec2(1500., 750.), cell = floor(starGrid);
    float seed = skyHash(vec3(cell, 17.));
    float population = step(.980 - band * .024, seed);
    if (population > 0.5) {
      vec2 offset = vec2(skyHash(vec3(cell, 31.)), skyHash(vec3(cell, 71.))) * .65 + .175;
      vec2 delta = (fract(starGrid) - offset) / max(fwidth(starGrid), vec2(.00001));
      float stellar = 1. - smoothstep(.45, 1.1, length(delta));
      result += stellar * mix(vec3(.45,.62,.95), vec3(.96,.93,.86), skyHash(vec3(cell, 101.))) * (.44 + .52 * seed);
    }
    return result;
  }
`;

export function releaseSpaceSkyCanvas() {
  if (spaceSkyTextureCanvas) spaceSkyTextureCanvas.width = spaceSkyTextureCanvas.height = 0;
  spaceSkyTextureCanvas = null;
}

const spaceSkyTextures = new WeakMap();
export function configureSpaceSky(program, gl, unit, scene) {
  let texture = spaceSkyTextures.get(gl);
  if (!texture) {
    texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, createSpaceSkyTexture(gl.canvas.ownerDocument));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    spaceSkyTextures.set(gl, texture);
  }
  const sampler = gl.getUniformLocation(program, 'uSpaceSky');
  const observer = gl.getUniformLocation(program, 'uSpaceObserver');
  return () => {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(sampler, unit);
    const distance = 3.4 / Math.max(.5, scene.view.zoom), z = distance * Math.cos(scene.view.pitch);
    gl.uniform3f(observer, scene.view.center[0] + z * Math.sin(scene.view.yaw), scene.view.center[1] + distance * Math.sin(scene.view.pitch), scene.view.center[2] + z * Math.cos(scene.view.yaw));
  };
}

// scene: {view, time} — cached: only re-renders when camera or viewport actually changes (0% GPU idle!)
export function createSkyRenderer(canvas, scene) {
  const gl = canvas.getContext('webgl2', {alpha: false, antialias: false, powerPreference: 'low-power'});
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, `#version 300 es
      out vec2 vScreen;
      void main() {
        vec2 corner = vec2((gl_VertexID & 1) == 0 ? -1. : 1., gl_VertexID < 2 ? -1. : 1.);
        vScreen = corner * vec2(1., -1.); gl_Position = vec4(corner, 0., 1.);
      }`],
    [gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float;
      in vec2 vScreen; uniform vec2 uRayScale; uniform vec4 uRotation; uniform float uSkyTime;
      out vec4 color;
      ${SPACE_SKY_GLSL}
      void main() {
        vec3 ray = normalize(vec3(vScreen * uRayScale, -1.));
        float y = ray.y * uRotation.z + ray.z * uRotation.w;
        float z = ray.z * uRotation.z - ray.y * uRotation.w;
        vec3 world = vec3(ray.x * uRotation.x + z * uRotation.y, y, z * uRotation.x - ray.x * uRotation.y);
        float vignette = 1. - .24 * smoothstep(.15, 1.42, length(vScreen));
        vec3 s = spaceSky(world, uSkyTime) * vignette;
        float gray = dot(s, vec3(.2126, .7152, .0722)) * .82;
        color = vec4(mix(vec3(gray), s * .82, .18), 1.);
      }`],
  ]) {
    const shader = gl.createShader(kind); gl.shaderSource(shader, source); gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader); gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  const scale = gl.getUniformLocation(program, 'uRayScale'), rotation = gl.getUniformLocation(program, 'uRotation');
  const timeLocation = gl.getUniformLocation(program, 'uSkyTime');
  const updateSky = configureSpaceSky(program, gl, 0, scene);
  let previous = '';
  const render = camera => {
    if (gl.isContextLost()) return false;
    const {width, height, cy, sy, cp, sp} = camera;
    const key = [
      width, height,
      cy.toFixed(4), sy.toFixed(4), cp.toFixed(4), sp.toFixed(4),
      scene.view.zoom.toFixed(3),
      scene.view.center[0].toFixed(3), scene.view.center[1].toFixed(3)
    ].join(',');
    if (key === previous) return true;
    previous = key;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25, Math.sqrt(1350000 / Math.max(1, width * height)));
    const w = Math.max(1, Math.round(width * dpr)), h = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const focal = Math.min(width, height) * .46 * 3.4 * (1 + .10 * (scene.view.zoom - 1));
    gl.useProgram(program); gl.viewport(0, 0, w, h); updateSky();
    gl.uniform2f(scale, width / (2 * focal), height / (2 * focal));
    gl.uniform4f(rotation, cy, sy, cp, sp); gl.uniform1f(timeLocation, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  };
  render.gl = gl;
  render.dispose = () => { gl.deleteProgram(program); gl.deleteTexture(spaceSkyTextures.get(gl)); spaceSkyTextures.delete(gl); };
  return render;
}
