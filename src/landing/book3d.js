// The black notebook at the top of the front page, in 3D. LandingPage.jsx loads this
// file after the words are on the screen, and only where movement is wanted.
import {
  AmbientLight, BackSide, BufferAttribute, BufferGeometry, CanvasTexture, Color, DirectionalLight, DoubleSide, FrontSide, Group,
  Mesh, MeshLambertMaterial, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, ShadowMaterial, SRGBColorSpace, WebGLRenderer,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const WIDE = 2; // one page
const HIGH = 2.72;
const THICK = 0.36; // all pages together
const COVER = 0.055;
const OVER = 0.07; // how far the cover stands out
const GUTTER = 0.26; // how quickly a page comes up out of the middle
const STEPS = 28;
const LEAVES = 7;
const OPENS = [0.05, 0.34]; // when the cover opens
const TURNS = [0.31, 0.68]; // when the leaves turn: the first may leave only when the cover is almost down, or it goes through it
const FLIPS = [[0.34, 0.48], [0.54, 0.68]]; // a phone shows one page at a time: when each of its two leaves turns

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const part = (x, a, b) => clamp((x - a) / (b - a));
const smooth = (x) => x * x * (3 - 2 * x);
const mix = (a, b, t) => a + (b - a) * t;

const SLIPS = [
  { title: 'Weekly planning', text: '1 hour, 6 people', row: ['Weekly planning', '6 h'], from: [2.5, 1.35, 0.9], turn: [-0.1, -0.5, -0.16] },
  { title: 'Ada applied', text: 'Product designer', row: ['Ada Berger, product designer', 'New'], from: [-0.1, 2.0, 0.5], turn: [-0.3, 0.45, 0.2] },
  { title: 'Design review', text: '45 minutes, 4 people', row: ['Design review', '3 h'], from: [2.6, -1.0, 0.7], turn: [-0.15, -0.35, 0.2] },
  { title: 'Hello Noor,', text: 'would Tuesday suit you?', row: ['Email to Noor', 'Sent'], from: [-0.5, -1.75, 1.0], turn: [-0.2, 0.4, -0.14] },
];

// One page for each working day, so no two pages that go by are the same. The last one fills with the slips.
const DAYS = [
  ['Friday', '27 November', [['Sprint review', '8 h'], ['Interview with Mara', '3 h'], ['Form: working student', 'Open']]],
  ['Monday', '30 November', [['Monthly planning', '4 h'], ['Paul Stein, developer', 'New'], ['Support handover', '2 h'], ['Email to 12 people', 'Sent']]],
  ['Tuesday', '1 December', [['Roadmap', '6 h'], ['Login bug', '2 h'], ['Offer to Mara Lind', 'Sent']]],
  ['Wednesday', '2 December', [['Customer call', '3 h'], ['Checkout design', '5 h'], ['Paul Stein', 'Interview'], ['Release notes', '1 h']]],
  ['Thursday', '3 December', [['Weekly planning', '6 h'], ['Mara Lind', 'Hired'], ['Retrospective', '4 h']]],
  ['Friday', '4 December', [['Interview with Paul', '3 h'], ['App demo', '7 h']]],
  ['Monday', '7 December', [['Onboarding Mara', '2 h'], ['Email to 8 people', 'Sent'], ['Security check', '4 h'], ['Shop search', '3 h']]],
  ['Tuesday', '8 December', [['Pricing', '5 h'], ['Leo Brandt, designer', 'New'], ['Support handover', '2 h']]],
  ['Wednesday', '9 December', [['Form: product designer', 'Open'], ['Customer call', '4 h'], ['Test day', '9 h']]],
  ['Thursday', '10 December', [['Weekly planning', '6 h'], ['Leo Brandt', 'Interview'], ['Data protection', '2 h'], ['Login page', '3 h']]],
  ['Friday', '11 December', [['Sprint review', '8 h'], ['Email to Leo', 'Sent'], ['Hiring plan', '3 h']]],
  ['Monday', '14 December', [['Interview with Leo', '3 h'], ['App release', '5 h'], ['Shop search', '4 h']]],
  ['Tuesday', '15 December', [['Plan for 2027', '6 h'], ['Noor Aziz, developer', 'New'], ['Support handover', '2 h'], ['Team talk', '5 h']]],
  ['Wednesday', '16 December', [['Checkout workshop', '6 h'], ['Support handover', '2 h'], ['Roadmap', '4 h']]],
  ['Thursday', '17 December', SLIPS.map((slip) => slip.row)],
];
const LAST = DAYS.length - 1;

/** Where a page runs, from the middle of the book outwards: STEPS + 1 points [x, z]. */
function curve(root, angle) {
  const step = WIDE / STEPS;
  const points = [root];
  for (let i = 1; i <= STEPS; i += 1) {
    const a = angle((i - 0.5) * step);
    const [x, z] = points[i - 1];
    points.push([x + Math.cos(a) * step, z + Math.sin(a) * step]);
  }
  return points;
}

/** A sheet of paper whose points can be moved. */
function sheet() {
  const geometry = new PlaneGeometry(WIDE, HIGH, STEPS, 1);
  const place = geometry.attributes.position;
  return {
    geometry,
    bend(points, up = 0) {
      points.forEach(([x, z], i) => { for (const row of [0, 1]) { const k = row * (STEPS + 1) + i; place.setX(k, x); place.setZ(k, z + up); } });
      place.needsUpdate = true;
      geometry.computeVertexNormals();
    },
  };
}

/** The three cut sides of a pile of pages. */
function edges() {
  const count = 2 * (STEPS + 1);
  const geometry = new BufferGeometry();
  const place = new BufferAttribute(new Float32Array(count * 2 * 3), 3);
  geometry.setAttribute('position', place);
  geometry.setIndex(Array.from({ length: count - 1 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat());
  return {
    geometry,
    bend(points) {
      [...points.map((p) => [p, -1]), ...points.toReversed().map((p) => [p, 1])].forEach(([[x, z], side], i) => {
        place.setXYZ(i * 2, x, (side * HIGH) / 2, Math.max(0, z - 0.002));
        place.setXYZ(i * 2 + 1, x, (side * HIGH) / 2, 0);
      });
      place.needsUpdate = true;
    },
  };
}

/** Lets the page answer before the next part is made. */
const pause = (ms = 0) => new Promise((next) => { setTimeout(next, ms); });

export async function createBook(canvas) {
  await document.fonts.ready;
  const style = getComputedStyle(document.documentElement);
  const color = (name) => style.getPropertyValue(`--${name}`).trim();
  const [ink, paper, accent, bright, line, quiet, white] = ['ink', 'surface', 'accent', 'accent-bright', 'line-2', 'ink-2', 'white'].map(color);
  const display = (size, weight = 600) => `${weight} ${size}px 'Outfit Variable', sans-serif`;
  const body = (size, weight = 400) => `${weight} ${size}px 'Inter Variable', sans-serif`;

  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  await pause();
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const camera = new PerspectiveCamera(28, 1, 0.1, 60);
  let narrow = false;
  const drop = []; // everything that has to be thrown away at the end
  const keep = (thing) => { drop.push(thing); return thing; };

  const picture = (w, h, draw) => {
    const pad = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const texture = keep(new CanvasTexture(pad));
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    texture.draw = (...args) => { const pen = pad.getContext('2d'); pen.clearRect(0, 0, w, h); draw(pen, w, h, ...args); texture.needsUpdate = true; return texture; };
    return texture.draw();
  };
  const material = (options) => keep(new MeshStandardMaterial({ roughness: 0.9, ...options }));
  const mesh = (geometry, look, parent, shadow = true) => {
    const it = new Mesh(keep(geometry), look);
    it.castShadow = shadow; it.receiveShadow = true;
    parent.add(it);
    return it;
  };

  // Pages: smooth white paper with lines, not the cream wall behind the book.
  const ruled = (pen, w, h, [title, date, all], shown = all.length) => {
    const rows = all.slice(0, shown);
    const total = shown === all.length && `${all.reduce((sum, [, value]) => sum + (parseInt(value, 10) || 0), 0)} h`;
    pen.fillStyle = paper; pen.fillRect(0, 0, w, h);
    pen.fillStyle = ink; pen.font = display(44); pen.fillText(title, 70, 118);
    pen.fillStyle = quiet; pen.font = body(31); pen.textAlign = 'right'; pen.fillText(date, w - 74, 116); pen.textAlign = 'left';
    pen.fillStyle = bright; pen.fillRect(70, 146, 70, 6);
    pen.lineWidth = 2; pen.strokeStyle = line;
    for (let y = 250; y < h - 60; y += 84) { pen.beginPath(); pen.moveTo(70, y); pen.lineTo(w - 70, y); pen.stroke(); }
    rows.forEach(([name, value], i) => {
      const y = 232 + i * 84;
      pen.fillStyle = ink; pen.font = body(31); pen.textAlign = 'left'; pen.fillText(name, 74, y);
      pen.font = display(33); pen.textAlign = 'right'; pen.fillStyle = accent; pen.fillText(value, w - 74, y);
      pen.textAlign = 'left';
    });
    if (total) {
      pen.fillStyle = ink; pen.fillRect(70, h - 200, w - 140, 3); pen.fillRect(70, h - 66, w - 140, 3); pen.fillRect(70, h - 56, w - 140, 3);
      pen.font = body(31); pen.fillText(`${title} together`, 74, h - 110);
      pen.textAlign = 'right'; pen.fillStyle = accent; pen.font = display(96); pen.fillText(total, w - 74, h - 92); pen.textAlign = 'left';
    }
  };
  const PAGE = [768, 1044];
  const last = picture(...PAGE, (pen, w, h, n = 0) => ruled(pen, w, h, DAYS[LAST], n));
  // Drawn when it is first needed. The odd ones are the backs of leaves: they are seen through the mirror of
  // BackSide, so they are drawn the other way round. Pages that only go by are smaller.
  const pages = [];
  const page = (i) => {
    if (i === LAST) return last;
    const size = narrow || i === LAST - 1 ? 1 : 0.7;
    pages[i] ??= picture(PAGE[0] * size, PAGE[1] * size, (pen) => { pen.setTransform(i % 2 ? -size : size, 0, 0, size, i % 2 ? PAGE[0] * size : 0, 0); ruled(pen, ...PAGE, DAYS[i]); });
    return pages[i];
  };

  // The threads of the cloth: a small piece, repeated.
  const threads = Object.assign(document.createElement('canvas'), { width: 192, height: 200 });
  const needle = threads.getContext('2d');
  needle.fillStyle = white;
  for (let y = 0; y < 200; y += 4) for (let x = (y / 4) % 2 ? 0 : 3; x < 192; x += 6) if (Math.random() > 0.35) needle.fillRect(x, y, 3, 2);
  await pause();
  const cloth = picture(1024, 1400, (pen, w, h) => {
    pen.fillStyle = ink; pen.fillRect(0, 0, w, h);
    pen.globalAlpha = 0.07; pen.fillStyle = pen.createPattern(threads, 'repeat'); pen.fillRect(0, 0, w, h);
    pen.globalAlpha = 1;
    pen.strokeStyle = bright; pen.lineWidth = 4; pen.strokeRect(74, 74, w - 148, h - 148);
    pen.fillStyle = paper; pen.font = display(150); pen.fillText('Ledger', 128, 300);
    pen.fillStyle = bright; pen.fillText('AI', 128, 446);
    pen.fillStyle = paper; pen.font = body(40, 500); pen.fillText('Time and hiring', 130, h - 180); pen.fillText('2026', 130, h - 126);
  });
  await pause();
  const black = keep(new MeshLambertMaterial({ color: new Color(ink) }));
  const book = new Group();
  const middle = new Group(); // moves the book so that it turns around its own middle
  book.add(middle); scene.add(book);

  const board = () => new RoundedBoxGeometry(WIDE + OVER, HIGH + OVER * 2, COVER, 3, 0.025);
  const back = mesh(board(), black, middle); back.position.set((WIDE + OVER) / 2, 0, -COVER / 2);
  const hinge = new Group(); middle.add(hinge);
  const front = mesh(board(), black, hinge); front.position.set((WIDE + OVER) / 2, 0, COVER / 2);
  const title = mesh(new PlaneGeometry(WIDE + OVER - 0.05, HIGH + OVER * 2 - 0.05), keep(new MeshLambertMaterial({ map: cloth })), hinge, false);
  title.position.set((WIDE + OVER) / 2, 0, COVER + 0.002);
  const spine = new Group(); middle.add(spine);
  const strip = mesh(new RoundedBoxGeometry(COVER, HIGH + OVER * 2, THICK + COVER * 2, 3, 0.025), black, spine); strip.position.set(-COVER / 2, 0, THICK / 2);

  await pause();

  // The cut sides of the pages are orange, so the closed book glows a little.
  const cut = material({ color: new Color(bright), roughness: 0.7, flatShading: true, side: DoubleSide });
  const pile = (map) => {
    const top = sheet(); const sides = edges();
    const look = material({ map });
    const it = { look, parts: [mesh(top.geometry, look, middle), mesh(sides.geometry, cut, middle)], bend(points) { top.bend(points); sides.bend(points); } };
    it.parts.forEach((p) => { p.frustumCulled = false; });
    return it;
  };
  const piles = { right: pile(last), left: pile(last) };
  piles.left.look.side = BackSide;
  const leaves = Array.from({ length: LEAVES }, () => {
    const paperSheet = sheet();
    const front = material({ map: last, side: FrontSide });
    const behind = material({ map: last, side: BackSide });
    keep(paperSheet.geometry);
    return { front, behind, bend: paperSheet.bend, parts: [front, behind].map((look) => { const m = new Mesh(paperSheet.geometry, look); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; middle.add(m); return m; }) };
  });

  await pause();

  // Loose slips of paper: a meeting, an application, an email.
  const slips = SLIPS.map((slip) => {
    const map = picture(560, 250, (pen, w, h) => {
      pen.fillStyle = paper; pen.fillRect(0, 0, w, h);
      pen.fillStyle = bright; pen.fillRect(0, 0, 14, h);
      pen.fillStyle = ink; pen.font = display(56); pen.fillText(slip.title, 52, 108);
      pen.fillStyle = quiet; pen.font = body(36); pen.fillText(slip.text, 52, 172);
    });
    const it = mesh(new PlaneGeometry(1.12, 0.5), material({ map, side: DoubleSide }), scene);
    return Object.assign(it, { slip });
  });

  const wall = new Mesh(keep(new PlaneGeometry(40, 40)), keep(new ShadowMaterial({ color: new Color(ink), opacity: 0.2 })));
  wall.position.z = -1.5; wall.receiveShadow = true; scene.add(wall);
  scene.add(new AmbientLight(new Color(white), 1.55));
  const sun = new DirectionalLight(new Color(white), 1.9);
  sun.position.set(-3.4, 5, 7.5); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 7; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 20 });
  scene.add(sun);

  let low = false; // a phone on its side
  let sharp = 2; // pixels of the picture for each of the page, at most
  const size = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    narrow = w < h; // upright, as in landing.css
    low = w > h * 1.9;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, narrow ? 1.75 : 2, sharp));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.set(0, 0, narrow ? 13.5 : 11);
    camera.updateProjectionMatrix();
  };

  let written = -1;
  /** progress: 0 the closed book, 1 the open one with everything written in it. time: seconds, for the floating. */
  function draw(progress, time, pointer = [0, 0], arrive = 1, show = true) {
    const open = smooth(part(progress, ...OPENS));
    const turned = part(progress, ...TURNS);
    const half = canvas.clientWidth / canvas.clientHeight; // the wider the window, the further right the book starts
    const calm = 1 - smooth(part(progress, 0.3, 0.7));

    const a = open * Math.PI;
    hinge.position.set(-THICK * Math.sin(a / 2), 0, THICK * Math.cos(a / 2));
    hinge.rotation.y = -a;
    spine.rotation.y = -a / 2;
    middle.position.x = mix(-WIDE / 2, THICK / 2, open);
    middle.position.z = -THICK / 2;

    const each = narrow ? FLIPS.map(([a, b]) => part(progress, a, b)) : leaves.map((_, i) => clamp((turned * (LEAVES * 0.55 + 1) - i * 0.55)));
    const first = LAST - each.length * 2; // each leaf is two days
    const moved = each.reduce((sum, t) => sum + t, 0) / each.length / 2;
    const root = [mix(0, -THICK / 2, open), mix(THICK, 0.03, open)];
    const heights = [mix(THICK, THICK * (1 - moved), open), 0.012 + THICK * moved];
    const rise = heights.map((h) => Math.max(0, h - root[1]) / GUTTER);
    const toRight = (s) => rise[0] * Math.exp(-s / GUTTER);
    const toLeft = (s) => Math.PI - rise[1] * Math.exp(-s / GUTTER);
    piles.right.bend(curve(root, toRight));
    piles.left.bend(curve(root, toLeft));
    piles.left.parts.forEach((p) => { p.visible = each.some((t) => t >= 1); });
    piles.right.look.map = page(first + each.filter((t) => t > 0).length * 2);
    piles.left.look.map = page(first + Math.max(1, each.filter((t) => t >= 1).length) * 2 - 1);
    leaves.forEach((leaf, i) => {
      const t = each[i] ?? 0;
      const shown = t > 0 && t < 1;
      if (shown) { leaf.front.map = page(first + i * 2); leaf.behind.map = page(first + i * 2 + 1); }
      leaf.parts.forEach((p) => { p.visible = shown; });
      if (shown) leaf.bend(curve(root, (s) => mix(toRight(s), toLeft(s), smooth(clamp(t * 1.5 - 0.5 * (s / WIDE) ** 1.4)))), 0.004);
    });

    const start = narrow ? [0.2, -1.98] : [clamp(half * 1.12, 1.2, 2.6), -0.15];
    // On a phone the open book comes so close that its right page fills the screen.
    const end = narrow ? [-1.72, 0.05] : low ? [0.18, -0.05] : [0.18, -0.35];
    const go = smooth(part(progress, 0.02, 0.42));
    book.position.set(mix(start[0], end[0], go), mix(start[1], end[1], go) + Math.sin(time * 0.9) * 0.05 * calm + (1 - arrive) * -1.2, mix(0, 0.1, go));
    book.rotation.set(
      mix(-0.42, narrow ? -0.24 : -0.5, go) + pointer[1] * 0.1 + (1 - arrive) * -0.5,
      mix(-0.55, 0, go) + pointer[0] * 0.18 + Math.sin(time * 0.55) * 0.07 * calm + (1 - arrive) * 2.2,
      mix(0.2, 0, go) + Math.sin(time * 0.7) * 0.02 * calm,
    );
    book.scale.setScalar(narrow ? mix(0.68, 1.36, go) : mix(0.96, low ? 1.4 : 1.12, go));
    book.updateMatrixWorld(true);

    // Each slip flies to its line on the right page.
    let done = 0;
    slips.forEach((it, i) => {
      const fly = smooth(part(progress, (narrow ? 0.68 : 0.6) + i * 0.055, (narrow ? 0.8 : 0.76) + i * 0.055));
      const { from, turn } = it.slip;
      const drift = Math.sin(time * 0.8 + i * 1.7) * 0.07;
      const spot = book.localToWorld(it.position.clone().set(middle.position.x + 0.95, HIGH * (0.5 - (224 + i * 84) / PAGE[1]), 0.24));
      const x = narrow ? from[0] * 0.62 - 0.6 + go * 0.1 : from[0] * mix(1, 1.15, go) + mix(clamp(half * 1.12, 1.2, 2.6) - 1.3, -0.4, go);
      const y = narrow ? from[1] * mix(0.4, 1.5, go) + mix(-1.9, -0.1, go) : from[1] * (low ? 0.8 : 1);
      const gather = smooth(clamp(arrive * 1.4 - i * 0.1));
      it.position.set(mix(x * mix(1.8, 1, gather), spot.x, fly), mix((y + drift) * mix(1.8, 1, gather), spot.y, fly) + Math.sin(fly * Math.PI) * 0.35, mix(from[2] + 0.7 * go, spot.z, fly) + Math.sin(fly * Math.PI) * 0.9);
      it.rotation.set(mix(turn[0], book.rotation.x, fly) + drift, mix(turn[1], book.rotation.y, fly), mix(turn[2], book.rotation.z, fly) + drift * 0.4);
      it.scale.setScalar((narrow ? 0.66 : 1) * mix(1, 0.8, fly) * gather);
      it.visible = fly < 1 && gather > 0;
      if (fly >= 1) done += 1;
    });
    if (done !== written) { written = done; last.draw(done); }
    if (show) renderer.render(scene, camera);
  }

  /** For a device that cannot keep up: fewer pixels. False when there is nothing left to take away. */
  const lighter = () => {
    const now = renderer.getPixelRatio();
    if (now <= 0.75) return false;
    sharp = Math.max(0.75, now * 0.7);
    size();
    return true;
  };

  size();
  // The first picture needs everything at once and would hold up the page. In small
  // steps, each when the graphics are done with the one before, it does not.
  const gl = renderer.getContext();
  const done = async () => {
    const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    for (let i = 0; i < 100; i++) {
      await pause(10);
      if (!mark || gl.getSyncParameter(mark, gl.SYNC_STATUS) === gl.SIGNALED) break;
    }
    gl.deleteSync(mark);
  };
  await pause();
  await renderer.compileAsync(scene, camera);
  for (const thing of drop.filter((it) => it.isTexture)) { renderer.initTexture(thing); await done(); }
  draw(0, 0, [0, 0], 0, false);
  const things = [];
  scene.traverseVisible((it) => { if (it.isMesh) things.push(it); });
  things.forEach((it) => { it.layers.set(1); });
  renderer.setSize(8, 8, false);
  for (const it of things) { it.layers.set(0); renderer.render(scene, camera); await done(); }
  size();
  return { draw, size, lighter, dispose() { drop.forEach((thing) => thing.dispose()); renderer.dispose(); } };
}
