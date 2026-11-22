// Ported & adapted for TRAMA Studio from https://github.com/williamwasen/second-brain-black-hole (MIT License, Copyright (c) 2026 williamwasen).
// The black-hole map as a reusable module: createBlackHole(container, graph, options).
// graph = {nodes, edges, regions}.
import { createSkyRenderer, releaseSpaceSkyCanvas } from './sky.js';
import { createLensRenderer, lensRadius, randomSource } from './lensing.js';

// True when this browser can draw the black hole. Hosts can show a message instead.
let labelCount = 0;

export function supportsWebGL2(doc) {
  const gl = doc.createElement('canvas').getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return !!gl;
}

/**
 * options:
 *  onSelect(node | null, {index, idea, event})  a star (or empty space) was clicked
 *  readingPanel = true   true: a click also selects the star and flies to its group, leaving room for
 *                        a reading panel. false: clicks only call onSelect; the host shows notes itself.
 *  onRegionChange(name | null, source)  source: 'hub' | 'select' | 'api' | 'update'
 *  onCoreClick()         adds a clickable "Home" target on the black hole
 *  onFps(fps), onMotionChange(enabled)
 *  label                 accessible label for the map
 * returns {update(graph), resize(), destroy(), resetCamera(), select(i), focusRegion(name), zoomBy(f),
 *          flyHome(), setOverlayOpen(open), setMotion(on), hubButton(name), region, selected, motion, moving}
 */
export function createBlackHole(container, graph, options = {}) {
  const {onSelect, onRegionChange, onCoreClick, onFps, onMotionChange, readingPanel = true,
    coreLabel = 'Índice TRAMA',
    label = 'Mapa 3D interactivo de tu bóveda de memoria. Arrastra para rotar, usa la rueda para hacer zoom.'} = options;
  const doc = container.ownerDocument, win = doc.defaultView;
  const events = new AbortController();
  const on = (target, type, fn, opts = {}) => target.addEventListener(type, fn, {...opts, signal: events.signal});
  const make = (tag, className, attrs = {}) => Object.assign(doc.createElement(tag), {className}, attrs);

  // ---- DOM: sky (WebGL), lens (WebGL), single 2D stars+signals canvas, group labels, black-hole button ----
  container.classList.add('sbbh');
  const skyCanvas = make('canvas', 'sbbh-sky', {hidden: true});
  const canvas = make('canvas', 'sbbh-graph');
  const hubLayer = make('div', 'sbbh-hubs');
  skyCanvas.setAttribute('aria-hidden', 'true');
  // The label is hidden text, not aria-label: apps like Obsidian turn aria-label into a hover tooltip.
  const labelEl = make('span', 'sbbh-sr', {id: `sbbh-label-${++labelCount}`, textContent: label});
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-labelledby', labelEl.id);
  const core = onCoreClick ? make('button', 'sbbh-core', {type: 'button', title: coreLabel}) : null;
  if (core) {
    core.setAttribute('aria-label', `Abrir ${coreLabel}`);
    core.append(make('span', '', {textContent: coreLabel}));
    on(core, 'click', () => onCoreClick());
  }
  const created = [labelEl, skyCanvas, canvas, hubLayer, ...(core ? [core] : [])];
  container.append(...created);
  const ctx = canvas.getContext('2d');

  const defaultView = {yaw: 0.12, pitch: -0.08, zoom: .86, center: [0, 0, 0]};
  const view = {...defaultView};
  let region = null;
  let cameraMove = null;
  const cameraDuration = 1200;
  let selected = null;
  let hovered = null;
  let hoveredIdea = null;
  let projected = [];
  let projectedIdeas = [];
  let spin = 0;
  let drag = null;
  let dirty = true;
  let glowTime = 0;
  let lastTick = null;
  let lastIdleDraw = 0;
  let overlayOpen = false;
  let destroyed = false;
  let frameId = 0;
  let cachedWidth = 0, cachedHeight = 0, cachedLeft = 0, cachedTop = 0;
  let lastCoreKey = '';
  const reducedMotion = win.matchMedia('(prefers-reduced-motion: reduce)');
  let glowEnabled = !reducedMotion.matches;
  const scene = {
    get view() { return view; },
    get time() { return glowTime; },
    get region() { return region; },
    get interacting() { return !!(drag && drag.moved) || !!cameraMove; }
  };

  function measureCanvas() {
    const r = canvas.getBoundingClientRect();
    cachedWidth = r.width;
    cachedHeight = r.height;
    cachedLeft = r.left;
    cachedTop = r.top;
  }

  const whiteGlow = glowSprite('#ffffff');
  const whiteOrb = orbSprite('#ffffff');
  let linkVisibility = options.linkVisibility || 'vivid'; // 'vivid' | 'max' | 'focus'
  const SECTOR_COLORS = {
    'Videos TRAMA': '#f59e0b',
    'TikTok Propio': '#fb7185',
    Entidades: '#38bdf8',
    Temas: '#34d399',
    Formulas: '#c084fc',
    Referencias: '#fb923c',
    Notas: '#e2e8f0',
    'Raíz': '#fde047'
  };
  const sectorStars = Object.fromEntries(
    Object.entries(SECTOR_COLORS).map(([k, col]) => [k, starSprite(col, false)])
  );
  const sectorSuperStars = Object.fromEntries(
    Object.entries(SECTOR_COLORS).map(([k, col]) => [k, starSprite(col, true)])
  );
  const whiteStar = starSprite('#ffffff', false);
  const whiteSuperStar = starSprite('#ffffff', true);

  // ---- graph-derived state (rebuilt by update) ----
  let nodes, edges, regions, neighbors, pageOrbits, clusters, ideas, ideaOffsets, beadLinks, beadCount, hubs = [];
  let maxDegree = 12;
  let clusterKey = '';
  function nodeStarSprite(node, isSuper) {
    const key = node?.path === '_INDICE.md' ? 'Raíz' : node?.region;
    if (isSuper) return sectorSuperStars[key] || whiteSuperStar;
    return sectorStars[key] || whiteStar;
  }
  function nodeBaseRadius(node) {
    const deg = Math.max(0, node?.degree || 0);
    // Estrellas escaladas por conexiones: estrellas pequeñas (~3.4px) -> medianas (~5.5px) -> supergigantes (~13.5px)
    const ratio = Math.min(1, Math.pow(deg / Math.max(12, maxDegree), 0.72));
    return 2.6 + ratio * 11.0;
  }
  function setGraph(next) {
    nodes = next.nodes;
    edges = next.edges;
    regions = structuredClone(next.regions);
    maxDegree = Math.max(12, ...nodes.map(n => n.degree || 0));
    // One continuous disc around the Home black hole. Each group is a wedge sized by its page count,
    // and neighbouring wedges overlap a little so the map reads as one vault, not six islands.
    const groupOrder = ['Videos TRAMA', 'TikTok Propio', 'Entidades', 'Temas', 'Formulas', 'Referencias', 'Notas', 'Knowledge', 'Projects', 'Decisions', 'Reference notes', 'Reviews', 'Plans'];
    const rankOf = name => { const i = groupOrder.indexOf(name); return i < 0 ? 99 : i; };
    const groupNames = Object.keys(regions).sort((a, b) => rankOf(a) - rankOf(b));
    const groupWeights = groupNames.map(name => Math.max(1, nodes.filter(n => n.region === name).length) ** .6);
    const weightSum = groupWeights.reduce((a, b) => a + b, 0) || 1;
    const sectors = {};
    let sweep = groupNames.length ? -Math.PI * groupWeights[0] / weightSum : 0;
    groupNames.forEach((name, g) => { const width = 2 * Math.PI * groupWeights[g] / weightSum; sectors[name] = {start: sweep, width}; sweep += width; });
    const frac = x => x - Math.floor(x);
    pageOrbits = nodes.map((node, i) => {
      const sector = sectors[node.region] || {start: 0, width: Math.PI * 2};
      const siblings = nodes.reduce((list, n, j) => { if (n.region === node.region) list.push(j); return list; }, []);
      const slot = siblings.indexOf(i);
      const u = frac(.5 + slot * .7548776662), v = frac(.5 + slot * .5698402910);
      const angle = sector.start - sector.width * .16 + sector.width * 1.32 * u;
      const radius = .34 + .72 * Math.sqrt(v);
      const z = (frac(Math.sin(i * 12.9898 + 4.1) * 43758.5453) - .5) * .26;
      return [radius * Math.cos(angle), radius * Math.sin(angle) * .9, z];
    });
    Object.entries(regions).forEach(([name, r]) => {
      const own = pageOrbits.filter((_, i) => nodes[i].region === name);
      const mid = sectors[name].start + sectors[name].width / 2;
      r.center = own.length ? [0, 1, 2].map(axis => own.reduce((sum, p) => sum + p[axis], 0) / own.length) : [.7 * Math.cos(mid), .63 * Math.sin(mid), 0];
      r.spread = r.spread.map(v => v * .76);
    });
    neighbors = nodes.map(() => []);
    for (const [a, b] of edges) {
      neighbors[a].push(b);
      neighbors[b].push(a);
    }
    clusters = Object.entries(regions).map(([name, r], index) =>
      ({name, ...r, particles: [], phase: index * 0.83, sprite: whiteGlow, orb: whiteOrb}));
    // Ideas: every h2/h3 section of a page is one tiny orb fanning out from its page.
    ideas = [];
    nodes.forEach((node, page) => (node.ideas || []).forEach((title, k) => ideas.push({page, k, title})));
    ideaOffsets = ideas.map(idea => {
      const rng = seeded(idea.page * 7919 + idea.k * 104729 + 11);
      const count = nodes[idea.page].ideas.length;
      const y = 1 - 2 * (idea.k + .5) / count;
      const ring = Math.sqrt(Math.max(0, 1 - y*y));
      const angle = idea.k * 2.399963229728653 + rng() * 6.2832;
      const reach = .03 + .11 * rng() ** 1.6;
      return [ring*Math.cos(angle)*reach, y*reach*.85, ring*Math.sin(angle)*reach];
    });
    for (const cluster of clusters) {
      let extent = .2;
      const grow = p => { extent = Math.max(extent, Math.hypot(...p.map((v,a) => v - cluster.center[a]))); };
      nodes.forEach((node, i) => { if (node.region === cluster.name) grow(pageOrbits[i]); });
      ideas.forEach((idea, n) => { if (nodes[idea.page].region === cluster.name) grow(pageOrbits[idea.page].map((v,a) => v + ideaOffsets[n][a])); });
      cluster.extent = regions[cluster.name].extent = extent;
    }
    // Light beads: small lights travelling along page links (prioritised) and idea spokes.
    const edgeBeads = edges.map(([a, b]) => ({spoke: false, a, b}));
    const spokeBeads = ideas.slice(0, 60).map((idea, n) => ({spoke: true, page: idea.page, idea: n}));
    beadLinks = edgeBeads.length ? [...edgeBeads, ...edgeBeads, ...spokeBeads] : spokeBeads;
    beadCount = Math.min(42, beadLinks.length);
    buildHubs();
    // The lens only depends on the groups, so it is rebuilt (in the same WebGL context) only when they change.
    const key = JSON.stringify(clusters.map(c => [c.name, c.center, c.spread]));
    if (key !== clusterKey) { clusterKey = key; buildLens(); }
  }

  // ---- WebGL renderers ----
  let skyRenderer = null;
  try {
    skyRenderer = createSkyRenderer(skyCanvas, scene);
  } catch (error) {
    console.error('Sky renderer unavailable', error);
  }
  let lensRenderer = null;
  let liveCamera = null;
  let liveVisibility = null;
  function buildLens() {
    const surface = lensRenderer?.surface;
    lensRenderer?.dispose();
    lensRenderer = null;
    try {
      lensRenderer = createLensRenderer(clusters, scene, surface ?? doc.createElement('canvas'));
    } catch (error) {
      console.error('Lensing unavailable', error);
    }
    if (lensRenderer && !surface) {
      lensRenderer.surface.className = 'sbbh-lens';
      lensRenderer.surface.setAttribute('aria-hidden', 'true');
      canvas.before(lensRenderer.surface);
    }
  }

  // The whole map turns slowly in its own plane around the black hole.
  function spinPos(p) {
    const c = Math.cos(spin), s = Math.sin(spin);
    return [p[0]*c - p[1]*s, p[0]*s + p[1]*c, p[2]];
  }
  function pageBase(index, time = glowTime) {
    return pageOrbits[index].map((v,axis) => v + .006*Math.sin(time*(.13+axis*.027)+index*1.71+axis*2.1));
  }
  function pageWorldPosition(index, time = glowTime) {
    return spinPos(pageBase(index, time));
  }
  function projectPagePosition(index, camera, time = glowTime) {
    return project(pageWorldPosition(index,time),camera);
  }
  function hash(n) {
    n = Math.imul(n ^ 61, 0x27d4eb2d); n ^= n >>> 15; n = Math.imul(n, 0x2c1b3c6d); n ^= n >>> 12;
    return (n >>> 0) / 4294967296;
  }
  function seeded(seed) { return randomSource(Math.floor(hash(seed) * 4294967296)); }
  function ideaWorldPosition(n, time = glowTime) {
    const base = pageBase(ideas[n].page, time), o = ideaOffsets[n];
    return spinPos(base.map((v,axis) => v + o[axis] + .003*Math.sin(time*(.21+axis*.05)+n*1.3+axis)));
  }
  // Comets: bright heads with long fading tails on wide orbits outside the groups.
  const comets = Array.from({length: 4}, (_, j) => {
    const r = seeded(900 + j * 37);
    return {radius: 1.24 + .46*r(), tilt: (r()-.5)*1.1, node: r()*6.2832, speed: (.07 + .08*r()) * (r() < .5 ? -1 : 1),
            phase: r()*6.2832, tail: .58 + .55*r(), brightness: .55 + .45*r()};
  });
  function cometWorld(c, angle) {
    const x = Math.cos(angle)*c.radius, y = Math.sin(angle)*c.radius*.94;
    const y1 = y*Math.cos(c.tilt), z1 = y*Math.sin(c.tilt);
    const cn = Math.cos(c.node), sn = Math.sin(c.node);
    return [x*cn - y1*sn, x*sn + y1*cn, z1];
  }

  // ---- group labels ----
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  function buildHubs() {
    hubs = clusters.map(cluster => {
      const button = make('button', 'sbbh-hub', {type: 'button'});
      const dot = make('span', 'sbbh-hub-dot');
      dot.setAttribute('aria-hidden', 'true');
      const name = make('span', 'sbbh-hub-name', {textContent: cluster.name});
      const amount = ideas.filter(idea => nodes[idea.page].region === cluster.name).length;
      const count = make('span', 'sbbh-hub-count',
        {textContent: amount ? plural(amount, 'idea') : plural(nodes.filter(n => n.region === cluster.name).length, 'page')});
      button.append(dot, name, count);
      // plain listener: it goes away with the button when the labels are rebuilt
      button.addEventListener('click', () => {
        select(null);
        onSelect?.(null, {index: null, idea: null, event: null});
        focusRegion(cluster.name, 'hub');
      });
      return {button, cluster};
    });
    hubLayer.replaceChildren(...hubs.map(hub => hub.button));
  }

  function focusRegion(name, source = 'api') {
    if (region === name) return;
    const startVisibility = new Map(clusters.map(cluster => [cluster.name, regionOpacity(cluster.name)]));
    const startHubs = hubOpacity();
    region = name;
    hovered = null;
    hoveredIdea = null;
    const destination = name === null ? defaultView : {
      center: spinPos(regions[name].center),
      zoom: Math.min(3.25, 0.9 / regions[name].extent),
    };
    cameraMove = null;
    if (reducedMotion.matches) {
      Object.assign(view, destination);
    } else {
      const targetView = {...view, ...destination};
      for (const angle of ['yaw', 'pitch']) {
        const delta = targetView[angle] - view[angle];
        targetView[angle] = view[angle] + Math.atan2(Math.sin(delta), Math.cos(delta));
      }
      cameraMove = {
        start: performance.now(),
        fraction: 0,
        origin: {...view},
        destination: targetView,
        startVisibility,
        startHubs,
      };
    }
    onRegionChange?.(name, source);
    requestDraw();
  }

  function flyHome() {
    const destination = {...defaultView, zoom: 1.23};
    if (reducedMotion.matches) Object.assign(view, destination);
    else cameraMove = {start: performance.now(), fraction: 0, origin: {...view, center: [...view.center]}, destination,
      startVisibility: new Map(clusters.map(c => [c.name, regionOpacity(c.name)])), startHubs: hubOpacity()};
    requestDraw();
  }

  function hexRgb(hex) {
    const clean = String(hex || '#ffffff').replace('#', '');
    const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16) || 0xffffff;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function starSprite(color, withSpikes = false) {
    const size = withSpikes ? 96 : 64;
    const mid = size / 2;
    const sprite = doc.createElement('canvas');
    sprite.width = sprite.height = size;
    const brush = sprite.getContext('2d');
    const [r, g, b] = hexRgb(color);
    // Mezcla cálida blanco-color para la fotosfera brillante de cada estrella
    const wr = Math.round(r + (255 - r) * 0.56);
    const wg = Math.round(g + (255 - g) * 0.56);
    const wb = Math.round(b + (255 - b) * 0.56);

    const corona = brush.createRadialGradient(mid, mid, 0, mid, mid, mid);
    corona.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
    corona.addColorStop(0.14, 'rgba(255, 255, 255, 0.96)');
    corona.addColorStop(0.26, `rgba(${wr}, ${wg}, ${wb}, 0.88)`);
    corona.addColorStop(0.44, `rgba(${r}, ${g}, ${b}, 0.54)`);
    corona.addColorStop(0.70, `rgba(${r}, ${g}, ${b}, 0.16)`);
    corona.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0)`);
    brush.fillStyle = corona;
    brush.fillRect(0, 0, size, size);

    // Destello estelar de 4 puntas (difracción astronómica suave) para estrellas gigantes y activas
    if (withSpikes) {
      brush.save();
      brush.translate(mid, mid);
      for (const ang of [0, Math.PI / 2]) {
        brush.save();
        brush.rotate(ang);
        const ray = brush.createLinearGradient(-mid * 0.96, 0, mid * 0.96, 0);
        ray.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
        ray.addColorStop(0.28, `rgba(${wr}, ${wg}, ${wb}, 0.30)`);
        ray.addColorStop(0.5, 'rgba(255, 255, 255, 0.86)');
        ray.addColorStop(0.72, `rgba(${wr}, ${wg}, ${wb}, 0.30)`);
        ray.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
        brush.fillStyle = ray;
        brush.beginPath();
        brush.moveTo(-mid * 0.96, 0);
        brush.quadraticCurveTo(0, -2.6, mid * 0.96, 0);
        brush.quadraticCurveTo(0, 2.6, -mid * 0.96, 0);
        brush.fill();
        brush.restore();
      }
      brush.restore();
    }
    return sprite;
  }

  function glowSprite(color) {
    const sprite = doc.createElement('canvas');
    sprite.width = sprite.height = 24;
    const brush = sprite.getContext('2d');
    const gradient = brush.createRadialGradient(12, 12, 0, 12, 12, 12);
    gradient.addColorStop(0, color + 'aa');
    gradient.addColorStop(0.28, color + '70');
    gradient.addColorStop(0.58, color + '25');
    gradient.addColorStop(1, color + '00');
    brush.fillStyle = gradient;
    brush.fillRect(0, 0, 24, 24);
    return sprite;
  }

  function orbSprite(color) {
    const sprite = doc.createElement('canvas');
    sprite.width = sprite.height = 64;
    const brush = sprite.getContext('2d');
    const body = brush.createRadialGradient(23, 21, 2, 32, 32, 29);
    body.addColorStop(0, '#ffffff');
    body.addColorStop(0.14, '#ffffff');
    body.addColorStop(0.38, color);
    body.addColorStop(0.80, color + 'a8');
    body.addColorStop(1, '#242424');
    brush.beginPath();
    brush.arc(32, 32, 29, 0, Math.PI * 2);
    brush.fillStyle = body;
    brush.fill();
    brush.strokeStyle = color;
    brush.lineWidth = 1.4;
    brush.stroke();
    return sprite;
  }

  function glowWave(distance, phase) {
    return Math.max(0, Math.cos(distance * 3.1 - glowTime * 0.86 + phase)) ** 12;
  }

  function project(position, camera) {
    const x = position[0] - view.center[0];
    const y = position[1] - view.center[1];
    const z = position[2] - view.center[2];
    const {cy, sy, cp, sp, width, height} = camera;
    const rx = x * cy - z * sy;
    const rz = x * sy + z * cy;
    const ry = y * cp - rz * sp;
    const depth = y * sp + rz * cp;
    const perspective = 3.4 / (3.4 - depth);
    const scale = Math.min(width, height) * 0.46 * view.zoom * perspective;
    return {x: width / 2 + rx * scale, y: height / 2 + ry * scale, depth,
            perspective};
  }

  function smoothRange(value, start, end) {
    const t = Math.min(1, Math.max(0, (value - start) / (end - start)));
    return t * t * (3 - 2 * t);
  }

  function regionOpacity(name) {
    const target = !region || name === region ? 1 : 0;
    if (!cameraMove) return target;
    const fade = smoothRange(cameraMove.fraction, 0.12, 0.82);
    const origin = cameraMove.startVisibility.get(name) ?? target;
    return origin + (target - origin) * fade;
  }

  function hubOpacity() {
    const target = region ? 0 : 1;
    if (!cameraMove) return target;
    const fade = region
      ? smoothRange(cameraMove.fraction, 0.05, 0.36)
      : smoothRange(cameraMove.fraction, 0.60, 0.96);
    return cameraMove.startHubs + (target - cameraMove.startHubs) * fade;
  }

  function draw() {
    if (destroyed) return;
    if (cachedWidth < 2 || cachedHeight < 2) measureCanvas();
    const width = cachedWidth, height = cachedHeight;
    if (width < 2 || height < 2) return;
    const dpr = Math.min(win.devicePixelRatio || 1, width * height > 900000 ? 1.0 : 1.25);
    const pxWidth = Math.round(width * dpr), pxHeight = Math.round(height * dpr);
    if (canvas.width !== pxWidth || canvas.height !== pxHeight) {
      canvas.width = pxWidth;
      canvas.height = pxHeight;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const camera = {width, height, cy: Math.cos(view.yaw), sy: Math.sin(view.yaw),
                    cp: Math.cos(view.pitch), sp: Math.sin(view.pitch)};
    skyCanvas.hidden = !skyRenderer?.(camera);
    const sizeBoost = Math.sqrt(Math.sqrt(view.zoom));
    const points = nodes.map((node, i) => {
      const point = projectPagePosition(i, camera);
      const radius = nodeBaseRadius(node) * Math.sqrt(point.perspective) * sizeBoost;
      return {...point, i, radius};
    });
    const ideaPoints = ideas.map((idea, n) => ({...project(ideaWorldPosition(n), camera), n, i: idea.page}));
    const visibility = new Map(clusters.map(cluster => [cluster.name, regionOpacity(cluster.name)]));
    liveCamera = camera;
    liveVisibility = visibility;
    const lensLayer = lensRenderer?.(camera, visibility, nodes[selected]?.region);
    if (core) {
      const hidden = !!region || !!cameraMove || overlayOpen;
      if (core.hidden !== hidden) core.hidden = hidden;
      if (!hidden) {
        const home = project([0,0,0],camera);
        const size = Math.round(Math.max(44,2*lensRadius*Math.min(width,height)*.46*view.zoom*home.perspective));
        const cx = Math.round(home.x), cy = Math.round(home.y);
        const key = `${cx},${cy},${size}`;
        if (key !== lastCoreKey) {
          lastCoreKey = key;
          core.style.left = cx + 'px';
          core.style.top = cy + 'px';
          core.style.width = size + 'px';
          core.style.height = size + 'px';
        }
      }
    }
    drawParticles(camera, visibility, !!lensLayer);

    const focusIdx = hovered ?? selected;
    const adjacent = new Set(focusIdx !== null ? (neighbors[focusIdx] || []) : []);
    const focusOf = i => focusIdx === null ? 1 : i === focusIdx ? 1 : adjacent.has(i) ? .92 : .26;

    // Spokes from each page to its ideas (batched into 2 Path2D draws).
    const quietSpokes = new Path2D(), litSpokes = new Path2D();
    for (const p of ideaPoints) {
      const op = visibility.get(nodes[p.i].region);
      if (!op || op < 0.05) continue;
      const from = points[p.i];
      const path = p.i === focusIdx ? litSpokes : quietSpokes;
      path.moveTo(from.x, from.y);
      path.lineTo(p.x, p.y);
    }
    ctx.lineWidth = .6;
    ctx.strokeStyle = '#94a3b8';
    ctx.globalAlpha = focusIdx === null ? .16 : .06;
    ctx.stroke(quietSpokes);
    if (focusIdx !== null) {
      ctx.lineWidth = 1.05;
      ctx.strokeStyle = '#fde68a';
      ctx.globalAlpha = .72;
      ctx.stroke(litSpokes);
    }

    // Links between pages — batched into 3 Path2D strokes (760+ edges -> 3 draw calls!)
    // Always highlights both hovered AND selected constellations, including cross-sector links.
    const intraEdges = new Path2D();
    const crossEdges = new Path2D();
    const litEdges = new Path2D();
    let hasLit = false;
    for (const [a, b] of edges) {
      const visA = visibility.get(nodes[a].region) || 0;
      const visB = visibility.get(nodes[b].region) || 0;
      const touchesFocus = focusIdx !== null && (a === focusIdx || b === focusIdx);
      if (touchesFocus) {
        if (Math.max(visA, visB) > 0.05) {
          litEdges.moveTo(points[a].x, points[a].y);
          litEdges.lineTo(points[b].x, points[b].y);
          hasLit = true;
        }
        continue;
      }
      const vis = region ? Math.max(visA, visB) * (visA > 0.05 && visB > 0.05 ? 1 : 0.35) : Math.min(visA, visB);
      if (vis < 0.05) continue;
      const targetPath = nodes[a].region === nodes[b].region ? intraEdges : crossEdges;
      targetPath.moveTo(points[a].x, points[a].y);
      targetPath.lineTo(points[b].x, points[b].y);
    }

    const idleBoost = linkVisibility === 'max' ? 1.65 : linkVisibility === 'focus' ? 0.35 : 1.0;
    const dimFactor = focusIdx === null ? 1.0 : 0.32;

    // 1. Same-sector constellation links (crisp celestial blue)
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = linkVisibility === 'max' ? 1.15 : .9;
    ctx.globalAlpha = Math.min(.55, .26 * idleBoost * dimFactor);
    ctx.stroke(intraEdges);

    // 2. Cross-sector bridges (warm starlight amber)
    ctx.strokeStyle = '#fcd34d';
    ctx.lineWidth = linkVisibility === 'max' ? 1.05 : .8;
    ctx.globalAlpha = Math.min(.48, .20 * idleBoost * dimFactor);
    ctx.stroke(crossEdges);

    // 3. Active constellation links (hovered or selected star — luminous gold + glow)
    if (hasLit) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 4.2;
      ctx.globalAlpha = .24;
      ctx.stroke(litEdges);
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.75;
      ctx.globalAlpha = .95;
      ctx.stroke(litEdges);
      ctx.restore();
    }

    drawMotion(camera, points, ideaPoints, visibility);
    // The GPU surface is visible directly. Keep page markers and labels crisp
    // on this separate overlay, without copying GPU pixels into Canvas each frame.
    if (lensLayer) maskShadows(ctx, camera);

    projected = points.filter(p => !region || nodes[p.i].region === region || (focusIdx !== null && (p.i === focusIdx || adjacent.has(p.i)))).sort((a,b) => a.depth-b.depth);
    projectedIdeas = ideaPoints.filter(p => !region || nodes[p.i].region === region);
    const reveal = cameraMove ? smoothRange(cameraMove.fraction, 0.57, 0.97) : 1;
    if (reveal > 0) {
      // Ideas (órbitas ## / ###): lunas satelitales nítidas agrupadas en dos bandas de brillo
      const bandDim = new Path2D(), bandBright = new Path2D();
      for (const p of projectedIdeas) {
        if (p.n === hoveredIdea) continue;
        const r = Math.max(1.15, 1.85 * Math.sqrt(p.perspective) * sizeBoost);
        const path = focusOf(p.i) > .5 ? bandBright : bandDim;
        path.moveTo(p.x + r, p.y);
        path.arc(p.x, p.y, r, 0, Math.PI * 2);
      }
      ctx.fillStyle = '#e2e8f0';
      ctx.globalAlpha = reveal * .32;
      ctx.fill(bandDim);
      ctx.globalAlpha = reveal * .78;
      ctx.fill(bandBright);

      // Páginas / nodos: estrellas brillantes (núcleo blanco incandescente + corona luminosa de color por sector)
      // escaladas por conexiones (grado) — renderizado aditivo puro + núcleos agrupados en Path2D para 60 FPS
      ctx.globalCompositeOperation = 'lighter';
      const coreLitPath = new Path2D();
      const coreDimPath = new Path2D();
      const mainRingPath = new Path2D();
      const adjRingPath = new Path2D();
      const superThreshold = Math.max(10, maxDegree * 0.28);

      for (const p of projected) {
        const node = nodes[p.i];
        const isMain = p.i === focusIdx;
        const isAdj = adjacent.has(p.i);
        const isDim = focusIdx !== null && !isMain && !isAdj;
        const twinkle = glowEnabled ? (0.93 + 0.07 * Math.sin(glowTime * 2.1 + p.i * 1.93)) : 1;
        const o = reveal * focusOf(p.i) * twinkle;
        const nodeR = p.radius * (isMain ? 1.32 : isAdj ? 1.16 : 1.0);
        const isSuper = isMain || isAdj || (node.degree || 0) >= superThreshold;
        const reach = nodeR * (isMain ? 4.4 : isAdj ? 3.8 : isSuper ? 3.6 : 3.1);
        const sprite = nodeStarSprite(node, isSuper);

        ctx.globalAlpha = Math.min(1, o * (isMain ? 1.0 : isAdj ? .92 : .84));
        ctx.drawImage(sprite, p.x - reach, p.y - reach, reach * 2, reach * 2);

        const coreR = Math.max(1.5, nodeR * 0.44);
        const targetCore = isDim ? coreDimPath : coreLitPath;
        targetCore.moveTo(p.x + coreR, p.y);
        targetCore.arc(p.x, p.y, coreR, 0, Math.PI * 2);

        if (isMain) {
          const rr = nodeR + 5.5;
          mainRingPath.moveTo(p.x + rr, p.y);
          mainRingPath.arc(p.x, p.y, rr, 0, Math.PI * 2);
        } else if (isAdj) {
          const rr = nodeR + 3.0;
          adjRingPath.moveTo(p.x + rr, p.y);
          adjRingPath.arc(p.x, p.y, rr, 0, Math.PI * 2);
        }
      }

      // Núcleos estelares blanco incandescente (2 llamadas Path2D en total)
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = reveal * .22;
      ctx.fill(coreDimPath);
      ctx.globalAlpha = reveal * .96;
      ctx.fill(coreLitPath);

      // Anillos dorados sutiles solo al enfocar una estrella y sus vecinas
      if (focusIdx !== null) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.25;
        ctx.globalAlpha = reveal * .62;
        ctx.stroke(adjRingPath);
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.9;
        ctx.globalAlpha = reveal * .92;
        ctx.stroke(mainRingPath);
      }

      const lit = hoveredIdea === null ? null : projectedIdeas.find(q => q.n === hoveredIdea);
      if (lit) {
        ctx.globalAlpha = reveal;
        ctx.drawImage(whiteSuperStar, lit.x - 18, lit.y - 18, 36, 36);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(lit.x, lit.y, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    ctx.globalAlpha = 1;
    const hubLight = hubOpacity();
    hubLayer.hidden = hubLight === 0 || overlayOpen;
    hubLayer.inert = !!cameraMove || !!region;
    hubLayer.style.opacity = hubLight;
    if (hubLight > 0) positionHubs(camera);

    // Etiquetas sutiles estilo Obsidian: vecinos conectados al enfocar, o grandes hubs al acercar / entrar a un sector
    const font = '-apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
    if (focusIdx !== null && !cameraMove && adjacent.size > 0) {
      ctx.font = '500 11px ' + font;
      ctx.textAlign = 'center';
      let shown = 0;
      for (const p of projected) {
        if (!adjacent.has(p.i) || p.i === focusIdx) continue;
        if (p.x < 44 || p.x > width - 44 || p.y < 36 || p.y > height - 44) continue;
        const t = nodes[p.i].title;
        const short = t.length > 26 ? `${t.slice(0, 25)}…` : t;
        const ty = p.y + p.radius + 14;
        ctx.fillStyle = 'rgba(6, 8, 14, 0.88)';
        ctx.fillText(short, p.x + 1, ty + 1);
        ctx.fillStyle = '#fde68a';
        ctx.fillText(short, p.x, ty);
        if (++shown >= 9) break;
      }
      ctx.textAlign = 'start';
    } else if (focusIdx === null && !cameraMove && (region !== null || view.zoom >= 1.05)) {
      const topHubs = projected
        .filter(p => p.x >= 50 && p.x <= width - 50 && p.y >= 40 && p.y <= height - 46)
        .sort((a, b) => (nodes[b.i].degree || 0) - (nodes[a.i].degree || 0))
        .slice(0, region ? 16 : 10);
      ctx.font = '500 10.5px ' + font;
      ctx.textAlign = 'center';
      const placed = [];
      for (const p of topHubs) {
        const ty = p.y + p.radius + 13;
        if (placed.some(([px, py]) => Math.abs(px - p.x) < 92 && Math.abs(py - ty) < 18)) continue;
        placed.push([p.x, ty]);
        const t = nodes[p.i].title;
        const short = t.length > 24 ? `${t.slice(0, 23)}…` : t;
        ctx.fillStyle = 'rgba(5, 7, 13, 0.86)';
        ctx.fillText(short, p.x + 1, ty + 1);
        ctx.fillStyle = 'rgba(226, 232, 240, 0.86)';
        ctx.fillText(short, p.x, ty);
      }
      ctx.textAlign = 'start';
    }

    const ideaLabel = hoveredIdea === null ? null : projectedIdeas.find(p => p.n === hoveredIdea);
    const label = ideaLabel || projected.find(point => point.i === (hovered ?? selected));
    if (label && !cameraMove) {
      const font = '-apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
      const name = ideaLabel ? ideas[hoveredIdea].title : nodes[label.i].title;
      const sub = ideaLabel
        ? nodes[label.i].title
        : `${nodes[label.i].region} · ${nodes[label.i].degree || 0} conexiones`;
      ctx.font = '600 12px ' + font;
      let box = ctx.measureText(name).width;
      ctx.font = '400 11px ' + font;
      if (sub) box = Math.max(box, ctx.measureText(sub).width);
      box = Math.min(width - 12, box + 24);
      const tall = sub ? 42 : 28;
      const lift = ideaLabel ? 12 : label.radius;
      const x = Math.min(Math.max(6, label.x - box / 2), width - box - 6);
      const y = Math.max(4, Math.min(height - tall - 4, label.y - lift - tall - 8));
      ctx.beginPath();
      ctx.roundRect(x, y, box, tall, 12);
      ctx.fillStyle = 'rgba(14, 16, 24, .92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 191, 36, .42)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 12px ' + font;
      ctx.fillText(name, x + 12, y + 18, box - 24);
      if (sub) {
        ctx.fillStyle = '#fbbf24';
        ctx.font = '400 10.5px ' + font;
        ctx.fillText(sub, x + 12, y + 33, box - 24);
      }
    }
  }

  function maskShadows(context, camera) {
    context.save();
    context.globalCompositeOperation = 'destination-out';
    const p = project([0,0,0], camera);
    context.globalAlpha=1;
    context.beginPath();
    context.arc(p.x,p.y,lensRadius*Math.min(camera.width,camera.height)*.46*view.zoom*p.perspective,0,Math.PI*2);
    context.fill();
    context.restore();
  }

  // Light beads on links, and comets on wide orbits — drawn on the single 2D canvas before maskShadows (zero extra GPU layer!).
  function drawMotion(camera, points, ideaPoints, visibility) {
    if (!beadCount && !comets.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const tailPath = new Path2D();
    const headPath = new Path2D();
    const focusIdx = hovered ?? selected;

    for (let j = 0; j < beadCount; j++) {
      const duration = 2.6 + 2.6 * hash(j * 3 + 1);
      const t = glowTime / duration + hash(j * 3 + 2);
      const cycle = Math.floor(t), f = t - cycle;
      const link = beadLinks[Math.floor(hash(j * 7919 + cycle * 104729) * beadLinks.length)];
      let start, end, opacity;
      if (link.spoke) {
        opacity = visibility.get(nodes[link.page].region);
        [start, end] = hash(j + cycle * 31) < .5 ? [points[link.page], ideaPoints[link.idea]] : [ideaPoints[link.idea], points[link.page]];
      } else {
        opacity = Math.min(visibility.get(nodes[link.a].region), visibility.get(nodes[link.b].region));
        [start, end] = hash(j + cycle * 31) < .5 ? [points[link.a], points[link.b]] : [points[link.b], points[link.a]];
      }
      if (!opacity || opacity < 0.05) continue;
      const x = start.x + (end.x - start.x) * f, y = start.y + (end.y - start.y) * f;
      const back = Math.max(0, f - .09);
      tailPath.moveTo(start.x + (end.x - start.x) * back, start.y + (end.y - start.y) * back);
      tailPath.lineTo(x, y);
      headPath.moveTo(x + 1.35, y);
      headPath.arc(x, y, 1.35, 0, Math.PI * 2);
    }

    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 1.05;
    ctx.globalAlpha = focusIdx === null ? .45 : .20;
    ctx.stroke(tailPath);
    ctx.fillStyle = '#fef3c7';
    ctx.globalAlpha = focusIdx === null ? .85 : .38;
    ctx.fill(headPath);

    const cometLight = hubOpacity();
    if (cometLight > 0.05) {
      const cometNear = new Path2D();
      const cometFar = new Path2D();
      const cometHeads = new Path2D();
      for (const comet of comets) {
        const head = comet.phase + comet.speed * glowTime;
        const direction = Math.sign(comet.speed), steps = 8;
        let previous = null;
        for (let k = 0; k <= steps; k++) {
          const p = project(cometWorld(comet, head - direction * comet.tail * k / steps), camera);
          if (previous) {
            const target = k < 3 ? cometNear : cometFar;
            target.moveTo(previous.x, previous.y);
            target.lineTo(p.x, p.y);
          }
          previous = p;
        }
        const h = project(cometWorld(comet, head), camera);
        cometHeads.moveTo(h.x + 1.6, h.y);
        cometHeads.arc(h.x, h.y, 1.6, 0, Math.PI * 2);
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = .7;
      ctx.globalAlpha = cometLight * .22;
      ctx.stroke(cometFar);
      ctx.lineWidth = 1.25;
      ctx.globalAlpha = cometLight * .56;
      ctx.stroke(cometNear);
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = cometLight * .88;
      ctx.fill(cometHeads);
    }
    ctx.restore();
  }

  function drawParticles(camera, visibility, lensed) {
    if (lensed) return;
    const {width, height} = camera;
    const zoomScale = Math.sqrt(view.zoom);
    ctx.globalCompositeOperation = 'lighter';

    for (const cluster of clusters) {
      const visible = visibility.get(cluster.name);
      if (visible === 0) continue;
      const center = project(spinPos(cluster.center), camera);
      const dimmed = selected !== null && nodes[selected].region !== cluster.name;
      const radius = Math.min(width, height) * 0.29 * view.zoom * center.perspective;
      const ambient = ctx.createRadialGradient(center.x, center.y, 0, center.x, center.y, radius);
      ambient.addColorStop(0, '#ffffff12');
      ambient.addColorStop(0.38, '#ffffff06');
      ambient.addColorStop(1, '#ffffff00');
      ctx.globalAlpha = visible * (dimmed ? 0.45 : 1) * (0.70 + 0.30 * Math.sin(glowTime * 0.58 + cluster.phase) ** 2);
      ctx.fillStyle = ambient;
      ctx.fillRect(center.x - radius, center.y - radius, radius * 2, radius * 2);
    }

    for (const cluster of clusters) {
      const visible = visibility.get(cluster.name);
      if (visible === 0) continue;
      const dimmed = selected !== null && nodes[selected].region !== cluster.name;
      const opacity = visible * (dimmed ? 0.44 : 1);
      const cores = Array.from({length: 5}, () => new Path2D());
      const highlights = new Path2D();
      for (const particle of cluster.particles) {
        const {x, y, perspective} = project(particle.position, camera);
        const radius = Math.max(0.65, particle.size * perspective * zoomScale);
        const wave = glowWave(particle.distance, cluster.phase);
        const halo = radius * (2.8 + wave * 3.5);
        if (x < -halo || x > width + halo || y < -halo || y > height + halo) continue;
        ctx.globalAlpha = opacity * (0.20 + wave * 0.75);
        ctx.drawImage(cluster.sprite, x - halo, y - halo, halo * 2, halo * 2);

        const coreRing = cores[Math.min(4, Math.floor((particle.intensity * 0.55 + wave * 0.45) * 5))];
        coreRing.moveTo(x + radius, y);
        coreRing.arc(x, y, radius, 0, 2 * Math.PI);
        if (radius > 1.25) {
          const hx = x - radius * 0.25, hy = y - radius * 0.3;
          highlights.moveTo(hx + radius * 0.30, hy);
          highlights.arc(hx, hy, radius * 0.30, 0, 2 * Math.PI);
        }
      }
      ctx.fillStyle = '#ffffff';
      cores.forEach((path, i) => {
        ctx.globalAlpha = opacity * Math.min(1, 0.53 + i * 0.15);
        ctx.fill(path);
      });
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = opacity * 0.75;
      ctx.fill(highlights);
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function ensureLoop() {
    if (destroyed || frameId) return;
    frameId = win.requestAnimationFrame(animate);
  }
  function requestDraw() {
    dirty = true;
    ensureLoop();
  }

  function positionHubs(camera) {
    for (const hub of hubs) {
      const {button, cluster} = hub;
      const point = project(spinPos(cluster.center), camera);
      const lx = Math.round(Math.min(camera.width - 60, Math.max(60, point.x)));
      const ly = Math.round(Math.min(camera.height - 70, Math.max(70, point.y)));
      const zi = Math.round(point.depth * 100 + 100);
      const radius = Math.round(lensRadius * Math.min(camera.width, camera.height) * 0.46 * view.zoom * point.perspective);
      if (hub.lx === lx && hub.ly === ly && hub.zi === zi && hub.r === radius) continue;
      hub.lx = lx; hub.ly = ly; hub.zi = zi; hub.r = radius;
      button.style.left = lx + 'px';
      button.style.top = ly + 'px';
      button.style.zIndex = zi;
      const hitSize = Math.max(44, radius * 2);
      button.style.setProperty('--shadow-size', 2 * radius + 'px');
      button.style.setProperty('--hub-hit', hitSize + 'px');
      button.style.setProperty('--hub-label-y', Math.max(41, hitSize / 2 + radius + 7) + 'px');
    }
  }

  function select(index) {
    selected = index;
    hovered = null;
    hoveredIdea = null;
    if (index !== null) focusRegion(nodes[index].region, 'select');
    requestDraw();
  }
  function clearSelection() {
    if (selected === null) return;
    select(null);
    onSelect?.(null, {index: null, idea: null, event: null});
  }

  function pick(event) {
    if (cameraMove) return null;
    if (cachedWidth < 2) measureCanvas();
    const x = event.clientX - cachedLeft, y = event.clientY - cachedTop;
    let best = null;
    for (const p of projected) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d <= p.radius + 5 && (!best || d < best.d)) best = {d, page: p.i, idea: null};
    }
    for (const p of projectedIdeas) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d <= 7 && (!best || d < best.d - 2)) best = {d, page: p.i, idea: p.n};
    }
    return best;
  }
  function zoom(factor) {
    if (cameraMove) return;
    view.zoom = Math.max(0.55, Math.min(3.25, view.zoom * factor));
    requestDraw();
  }

  on(canvas, 'pointerdown', event => {
    if (cameraMove || drag || event.button !== 0) return;
    measureCanvas();
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY, moved: false, hit: pick(event)};
    canvas.setPointerCapture(event.pointerId);
  });
  on(canvas, 'pointermove', event => {
    if (drag) {
      if (event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      view.yaw += dx * 0.008;
      view.pitch += dy * 0.008;
      Object.assign(drag, {x: event.clientX, y: event.clientY, moved: true});
      hovered = null;
      hoveredIdea = null;
      canvas.classList.add('dragging');
      requestDraw();
    } else {
      const hit = pick(event);
      const nextH = hit?.page ?? null;
      const nextI = hit?.idea ?? null;
      if (nextH !== hovered || nextI !== hoveredIdea) {
        hovered = nextH;
        hoveredIdea = nextI;
        requestDraw();
      }
    }
  });
  function endDrag(event) {
    if (drag?.id !== event.pointerId) return;
    const clicked = event.type === 'pointerup' && !drag.moved;
    const hit = drag.hit;
    drag = null;
    canvas.classList.remove('dragging');
    if (!clicked) { requestDraw(); return; }
    const index = hit?.page ?? null;
    if (readingPanel) select(index);
    onSelect?.(index === null ? null : nodes[index], {index, idea: hit?.idea != null ? ideas[hit.idea] : null, event});
  }
  on(canvas, 'pointerup', endDrag);
  on(canvas, 'pointercancel', endDrag);
  on(canvas, 'lostpointercapture', endDrag);
  on(canvas, 'pointerleave', () => {
    if (hovered !== null || hoveredIdea !== null) {
      hovered = null;
      hoveredIdea = null;
      requestDraw();
    }
  });
  on(canvas, 'wheel', event => {
    event.preventDefault();
    zoom(Math.exp(-Math.max(-180, Math.min(180, event.deltaY)) * 0.0025));
  }, {passive: false});
  on(reducedMotion, 'change', event => {
    glowEnabled = !event.matches;
    lastTick = null;
    onMotionChange?.(glowEnabled);
    if (glowEnabled) ensureLoop();
  });
  on(doc, 'visibilitychange', () => {
    lastTick = null;
    if (!doc.hidden && mapVisible && (glowEnabled || cameraMove || dirty)) ensureLoop();
  });
  let mapVisible = true;
  const visibilityWatch = new win.IntersectionObserver(entries => {
    mapVisible = entries[0].isIntersecting;
    lastTick = null;
    if (mapVisible && (glowEnabled || cameraMove || dirty)) ensureLoop();
  });
  visibilityWatch.observe(canvas);
  const sizeWatch = new win.ResizeObserver(() => {
    measureCanvas();
    requestDraw();
  });
  sizeWatch.observe(canvas);

  const fpsMeter = {frames: 0, since: null};
  function countFrame(now) {
    fpsMeter.frames++;
    fpsMeter.since ??= now;
    if (now - fpsMeter.since < 700) return;
    onFps?.(Math.round(fpsMeter.frames * 1000 / (now - fpsMeter.since)));
    fpsMeter.frames = 0; fpsMeter.since = now;
  }
  function animate(now) {
    frameId = 0;
    if (destroyed) return;
    if (doc.hidden || !mapVisible) {
      lastTick = null;
      return;
    }

    let shouldDraw = dirty;
    if (cameraMove) {
      const {start, origin, destination} = cameraMove;
      const fraction = Math.max(0, Math.min(1, (now - start) / cameraDuration));
      cameraMove.fraction = fraction;
      const eased = fraction ** 3 * (10 - 15 * fraction + 6 * fraction ** 2);
      const mix = (from, to) => from + (to - from) * eased;
      view.center = origin.center.map((value, axis) => mix(value, destination.center[axis]));
      view.zoom = mix(origin.zoom, destination.zoom);
      view.yaw = mix(origin.yaw, destination.yaw);
      view.pitch = mix(origin.pitch, destination.pitch);
      if (fraction === 1) cameraMove = null;
      shouldDraw = true;
    }

    const activeInteraction = shouldDraw || !!drag || !!cameraMove;
    if (glowEnabled) {
      // Interacción (arrastre/zoom/hover/vuelo): 60 FPS instantáneos; reposo: ~30 FPS suaves (mitad de CPU/GPU)
      if (activeInteraction || now - lastIdleDraw >= 32) {
        if (lastTick === null) lastTick = now;
        const step = Math.max(0, Math.min(0.1, (now - lastTick) / 1000));
        glowTime += step;
        if (!region && selected === null && !drag && !cameraMove && !overlayOpen) spin += step * .035;
        lastTick = now;
        shouldDraw = true;
      }
    } else {
      lastTick = null;
    }

    if (shouldDraw) {
      dirty = false;
      lastIdleDraw = now;
      draw();
      countFrame(now);
    }

    // Si está pausado y sin cámara moviéndose ni cambios pendientes, detener rAF por completo (0% CPU/GPU)
    if (glowEnabled || cameraMove || dirty) {
      frameId = win.requestAnimationFrame(animate);
    }
  }

  setGraph(graph);
  releaseSpaceSkyCanvas();
  measureCanvas();
  requestDraw();

  return {
    // New notes, links or groups: keeps the WebGL contexts and camera, swaps the data.
    update(next) {
      const path = selected === null ? null : nodes[selected]?.path;
      setGraph(next);
      selected = path == null ? null : nodes.findIndex(n => n.path === path);
      if (selected < 0) selected = null;
      hovered = null;
      hoveredIdea = null;
      if (region !== null && !regions[region]) { region = null; cameraMove = null; Object.assign(view, defaultView); onRegionChange?.(null, 'update'); }
      requestDraw();
    },
    resize: () => { measureCanvas(); requestDraw(); },
    resetCamera() {
      if (region) { clearSelection(); focusRegion(null, 'api'); return; }
      clearSelection();
      cameraMove = null;
      Object.assign(view, defaultView);
      requestDraw();
    },
    select,
    focusRegion: name => focusRegion(name, 'api'),
    zoomBy: zoom,
    flyHome,
    setOverlayOpen(open) { overlayOpen = open; requestDraw(); },
    setMotion(enabled) { glowEnabled = enabled; lastTick = null; if (enabled) ensureLoop(); else requestDraw(); },
    setLinkVisibility(mode) { linkVisibility = mode || 'vivid'; requestDraw(); },
    hubButton: name => hubs.find(hub => hub.cluster.name === name)?.button,
    get region() { return region; },
    get selected() { return selected; },
    get motion() { return glowEnabled; },
    get moving() { return !!cameraMove; },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      events.abort();
      win.cancelAnimationFrame(frameId);
      visibilityWatch.disconnect();
      sizeWatch.disconnect();
      for (const renderer of [skyRenderer, lensRenderer]) {
        if (!renderer) continue;
        renderer.dispose();
        renderer.gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
      const surfaces = [...created, ...(lensRenderer ? [lensRenderer.surface] : [])];
      for (const el of surfaces) {
        if (el instanceof win.HTMLCanvasElement) el.width = el.height = 0;
        el.remove();
      }
      skyRenderer = lensRenderer = null;
      hubs = [];
      container.classList.remove('sbbh');
    },
  };
}
