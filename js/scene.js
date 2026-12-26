// 3D 馬尼拉灣。只負責畫面：sync(state) 擺成指定狀態，play(event) 播放單一事件的動畫。
// 座標：x 往東、z 往南。西邊是灣口的科雷希多島，東邊是帕西格河與馬尼拉。

import {
  Scene, PerspectiveCamera, WebGLRenderer, Group, Mesh, MeshStandardMaterial, MeshBasicMaterial, Color, Vector3, Vector2, Fog,
  BoxGeometry, CylinderGeometry, ConeGeometry, SphereGeometry, PlaneGeometry, ExtrudeGeometry, Shape, TorusGeometry, Matrix4, Quaternion, Euler,
  CatmullRomCurve3, CanvasTexture, SRGBColorSpace, HemisphereLight, DirectionalLight, PCFShadowMap, Raycaster, MathUtils, RepeatWrapping,
  Sprite, SpriteMaterial, InstancedMesh, BufferGeometry, Float32BufferAttribute, DoubleSide, OrbitControls,
} from '../vendor/three.bundle.min.js';
import { GOAL, BAR, SHIPS, SHIP_KEYS, GOODS, POSTS, VENTURES } from './data.js';
import { KID_SHIPS } from './kid.js';
import { TOKEN_ART } from './art.js';
import { eventMs } from './timing.js';

const FONT = '"Cactus Classical Serif","Noto Serif TC","Noto Sans TC","PingFang TC","Microsoft JhengHei",serif';
const UP = new Vector3(0, 1, 0);
const LAND = 0.16;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

/* ---------- 航道 ---------- */

const riverZ = (x) => 0.55 * Math.sin((x - 1.5) * 0.62);
const HALF = 0.95; // 河道半寬
const bayPath = new CatmullRomCurve3([[-8.9, 2.9], [-6.6, 3.1], [-4.2, 2.1], [-1.6, 0.4], [1.5, 0]].map(([x, z]) => new Vector3(x, 0, z)));
const riverPath = new CatmullRomCurve3([1.5, 2.8, 4.1, 5.4, 6.7, 8].map((x) => new Vector3(x, 0, riverZ(x))));
function along(pos) {
  const [path, u] = pos <= BAR ? [bayPath, pos / BAR] : [riverPath, (pos - BAR) / (GOAL - BAR)];
  return { p: path.getPointAt(MathUtils.clamp(u, 0, 1)), d: path.getTangentAt(MathUtils.clamp(u, 0, 1)) };
}
// 小船長只有三艘船，拉開一點才看得清楚、點得到
const KID_LANE = { paraw: -1.75, casco: 0, steamer: 1.75 };
let kidLanes = false;
const laneWidth = (pos) => MathUtils.lerp(0.98, 0.43, MathUtils.smoothstep(pos, 2, BAR));
function shipSpot(key, pos) {
  const { p, d } = along(pos);
  const lane = kidLanes ? KID_LANE[key] ?? 0 : SHIP_KEYS.indexOf(key) - 1.5;
  const wide = laneWidth(pos);
  return { at: new Vector3(p.x - d.z * lane * wide, 0, p.z + d.x * lane * wide), yaw: Math.atan2(-d.z, d.x) };
}

/** 每個岸上工作的位置：at 是建築中心，stand 是人站的地方 */
const PLACES = {
  tug: { at: [6.0, -1.9], stand: [6.1, -1.45], h: 0.8 },
  cover: { at: [11.4, 2.0], stand: [11.0, 1.5], h: 1.0 },
  cove: { at: [-6.4, -5.2], stand: [-6.5, -4.6], h: 1.35 },
  corregidor: { at: [-8.7, 0.1], stand: [-8.0, 0.75], h: 1.9 },
  farola: { at: [1.75, -1.75], stand: [2.3, -1.35], h: 1.75 },
  cavite: { at: [-2.6, 4.75], stand: [-1.6, 4.25], h: 1.1 },
  aduana: { at: [4.6, 3.3], stand: [4.4, 1.75], h: 1.45 },
  divisoria: { at: [4.3, -3.3], stand: [4.3, -2.35], h: 0.95 },
  binondo: { at: [7.5, -2.7], stand: [7.6, -1.6], h: 1.75 },
  quiapo: { at: [10.6, -1.9], stand: [9.9, -1.05], h: 1.5 },
};

/** 產業的地皮，在南岸 */
const LOTS = Object.fromEntries(Object.keys(VENTURES).map((k, i) => [k, [7.6 + (i % 3) * 1.45, i < 3 ? 2.25 : 3.65]]));

/* ---------- 小零件 ---------- */

const mats = new Map();
function mat(color, extra = {}) {
  const k = color + JSON.stringify(extra);
  if (!mats.has(k)) mats.set(k, new MeshStandardMaterial({ color, roughness: 0.82, ...extra }));
  return mats.get(k);
}
function part(g, geo, color, x = 0, y = 0, z = 0, opt = {}) {
  const m = new Mesh(geo, typeof color === 'string' ? mat(color, opt.mat) : color);
  m.position.set(x, y, z);
  if (opt.r) m.rotation.set(...opt.r);
  m.castShadow = opt.cast !== false;
  m.receiveShadow = true;
  g.add(m);
  return m;
}
const box = (w, h, d) => new BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 14) => new CylinderGeometry(a, b, h, n);

function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** 永遠面向鏡頭的木牌 */
function label(text, { bg = '#fbfaf3', fg = '#33241c', size = 0.4, swatch } = {}) {
  const pad = 26;
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = `64px ${FONT}`;
  const extra = swatch ? 58 : 0;
  const w = Math.ceil(probe.measureText(text).width) + pad * 2 + extra;
  const tex = canvas(w, 96, (g) => {
    g.fillStyle = bg;
    g.beginPath(); g.roundRect(2, 2, w - 4, 92, 22); g.fill();
    if (swatch) { g.fillStyle = swatch; g.beginPath(); g.arc(pad + 18, 48, 21, 0, 7); g.fill(); }
    g.fillStyle = fg;
    g.font = `64px ${FONT}`;
    g.textBaseline = 'middle';
    g.fillText(text, pad + extra, 51);
  });
  const s = new Sprite(new SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
  s.scale.set((size * w) / 96, size, 1);
  s.renderOrder = 10;
  return s;
}
/** 坐在船上的人，用頭像圓牌表示 */
function faces(players) {
  const tex = canvas(112 * players.length, 112, () => {});
  const g = tex.image.getContext('2d');
  players.forEach((p, i) => {
    const x = 56 + i * 112;
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x, 56, 50, 0, 7); g.fill();
    g.strokeStyle = p.color; g.lineWidth = 9; g.stroke();
    const img = new Image();
    img.onload = () => { g.drawImage(img, x - 33, 23, 66, 66); tex.needsUpdate = true; };
    img.src = TOKEN_ART[p.token];
  });
  const s = new Sprite(new SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
  s.scale.set(0.9 * players.length, 0.9, 1);
  s.renderOrder = 10;
  return s;
}
function dropSprite(s) { s?.material.map?.dispose(); s?.material.dispose(); s?.removeFromParent(); }

function sail(w, h, color, lean = 0.25) {
  const g = new BufferGeometry();
  const b = 0.12;
  g.setAttribute('position', new Float32BufferAttribute([0, 0, 0, w, 0.06, 0, lean * w, h, 0, w * 0.45, h * 0.35, b], 3));
  g.setIndex([0, 1, 3, 1, 2, 3, 2, 0, 3]);
  g.computeVertexNormals();
  const m = new Mesh(g, mat(color, { side: DoubleSide, roughness: 0.9 }));
  m.castShadow = true;
  return m;
}
function hull(len, wide, h, color, flat = false) {
  const s = new Shape();
  const L = len / 2;
  const W = wide / 2;
  if (flat) { s.moveTo(-L, -W * 0.8); s.lineTo(L, -W * 0.8); s.lineTo(L, W * 0.8); s.lineTo(-L, W * 0.8); } else {
    s.moveTo(-L, 0); s.quadraticCurveTo(-L * 0.7, -W, 0, -W); s.quadraticCurveTo(L * 0.7, -W, L, 0);
    s.quadraticCurveTo(L * 0.7, W, 0, W); s.quadraticCurveTo(-L * 0.7, W, -L, 0);
  }
  const g = new ExtrudeGeometry(s, { depth: h, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  return new Mesh(g, mat(color));
}

/** 船頭朝 +x。cargo 會染成貨物的顏色；seats 是四到五個船員站的位置 */
const SHIP_MODELS = {
  paraw(g, cargo) {
    const h = hull(1.15, 0.2, 0.14, '#f4efe0'); h.castShadow = true; g.add(h);
    part(g, box(1.0, 0.02, 0.16), '#c4572f', 0, 0.15, 0);
    for (const z of [-0.33, 0.33]) {
      part(g, cyl(0.022, 0.022, 0.95, 7), '#d8b56a', 0, 0.05, z, { r: [0, 0, Math.PI / 2] });
      for (const x of [-0.22, 0.24]) part(g, cyl(0.014, 0.014, 0.34, 6), '#d8b56a', x, 0.13, z / 2, { r: [Math.PI / 2, 0, 0] });
    }
    part(g, cyl(0.016, 0.02, 1.0, 7), '#7a5230', 0.1, 0.62, 0);
    const a = sail(0.62, 0.92, '#f6e7bf', 0.75); a.position.set(-0.45, 0.2, 0.02); g.add(a);
    const j = sail(0.32, 0.6, '#e4573d', 0.1); j.position.set(0.16, 0.22, 0.02); g.add(j);
    part(g, box(0.2, 0.09, 0.13), cargo, -0.28, 0.2, 0);
    return [-0.08, 0.07, 0.2, 0.33, 0.45];
  },
  guilalo(g, cargo) {
    const h = hull(1.3, 0.32, 0.18, '#7b4a2b'); h.castShadow = true; g.add(h);
    part(g, box(1.05, 0.02, 0.24), '#c99a5e', 0, 0.19, 0);
    for (const z of [-0.36, 0.36]) part(g, cyl(0.024, 0.024, 1.0, 7), '#d8b56a', 0, 0.06, z, { r: [0, 0, Math.PI / 2] });
    for (const x of [-0.3, 0.02, 0.32]) part(g, cyl(0.014, 0.014, 0.74, 6), '#d8b56a', x, 0.16, 0, { r: [Math.PI / 2, 0, 0] });
    for (const [x, c] of [[-0.18, '#e8cf94'], [0.34, '#e8cf94']]) {
      part(g, cyl(0.018, 0.024, 0.95, 7), '#5d3a20', x, 0.65, 0);
      const s = sail(0.55, 0.85, c, 0.35); s.position.set(x - 0.32, 0.27, 0.03); g.add(s);
    }
    part(g, box(0.26, 0.13, 0.2), cargo, -0.42, 0.26, 0);
    return [-0.2, -0.04, 0.12, 0.28, 0.42];
  },
  casco(g, cargo) {
    const h = hull(1.35, 0.46, 0.17, '#5f6f52', true); h.castShadow = true; g.add(h);
    part(g, box(1.2, 0.02, 0.5), '#b98f5a', 0, 0.18, 0);
    for (let x = -0.42; x < 0.1; x += 0.17) part(g, cyl(0.17, 0.17, 0.155, 10), cargo, x, 0.19, 0, { r: [0, 0, Math.PI / 2] });
    part(g, cyl(0.016, 0.02, 0.8, 7), '#5d3a20', 0.16, 0.55, 0);
    const s = part(g, box(0.02, 0.5, 0.42), '#d9c08a', 0.18, 0.66, 0); s.rotation.y = 0.5;
    for (let y = 0.48; y < 0.9; y += 0.12) part(g, box(0.03, 0.012, 0.44), '#7a5230', 0.18, y, 0, { r: [0, 0.5, 0] });
    return [0.26, 0.38, 0.5, 0.6, -0.6];
  },
  steamer(g, cargo) {
    const h = hull(1.3, 0.34, 0.2, '#23343d'); h.castShadow = true; g.add(h);
    part(g, box(1.0, 0.03, 0.26), '#d9c7a0', 0, 0.21, 0);
    part(g, box(0.42, 0.16, 0.2), '#f3f0e4', -0.12, 0.3, 0);
    part(g, box(0.48, 0.02, 0.26), '#a33a28', -0.12, 0.39, 0);
    part(g, cyl(0.055, 0.06, 0.42), '#1c1c1c', -0.06, 0.6, 0);
    part(g, cyl(0.058, 0.058, 0.07), '#e4573d', -0.06, 0.74, 0);
    for (const z of [-0.2, 0.2]) part(g, cyl(0.17, 0.17, 0.06, 16), '#a33a28', -0.12, 0.17, z, { r: [Math.PI / 2, 0, 0] });
    part(g, box(0.18, 0.12, 0.2), cargo, -0.46, 0.28, 0);
    return [0.16, 0.28, 0.4, 0.5, -0.32];
  },
};

function worker(color) {
  const g = new Group();
  part(g, cyl(0.045, 0.075, 0.17, 10), color, 0, 0.085, 0, { mat: { roughness: 0.5 } });
  part(g, new SphereGeometry(0.05, 10, 8), '#b97a4f', 0, 0.205, 0);
  part(g, new ConeGeometry(0.115, 0.075, 12), '#f0d79a', 0, 0.262, 0); // 斗笠
  part(g, cyl(0.05, 0.05, 0.02, 10), color, 0, 0.236, 0);
  return g;
}

/* ---------- 陸地與城市 ---------- */

function landMass(points, color, h = LAND) {
  const s = new Shape();
  points.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z)));
  const g = new ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.05, bevelSegments: 2 });
  g.rotateX(-Math.PI / 2);
  const m = new Mesh(g, mat(color));
  m.receiveShadow = true;
  m.position.y = -0.03;
  return m;
}

function instanced(root, geo, color, list) {
  const m = new InstancedMesh(geo, typeof color === 'string' ? mat(color) : color, list.length);
  const o = new Matrix4();
  list.forEach(({ x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, rz = 0, c }, i) => {
    o.compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz, 'YXZ')), new Vector3(sx, sy, sz));
    m.setMatrixAt(i, o);
    if (c) m.setColorAt(i, new Color(c));
  });
  m.castShadow = true;
  m.receiveShadow = true;
  root.add(m);
  return m;
}

function palms(root, spots) {
  instanced(root, cyl(0.022, 0.035, 0.62, 6), '#8a6a45', spots.map(([x, z]) => ({ x, y: LAND + 0.31, z, rz: Math.sin(x * 9) * 0.09 })));
  const leaf = new ConeGeometry(0.055, 0.42, 4);
  leaf.scale(1, 1, 0.35);
  leaf.translate(0, 0.2, 0);
  instanced(root, leaf, '#3f8f4c', spots.flatMap(([x, z]) => Array.from({ length: 7 }, (_, k) => ({ x: x - Math.sin(x * 9) * 0.03, y: LAND + 0.6, z, ry: (k / 7) * 6.283 + x, rx: 1.75 }))));
}

/** 石屋：一樓石牆、二樓木造配貝殼窗、紅瓦屋頂 */
function houses(root, spots) {
  const win = canvas(128, 64, (g) => {
    g.fillStyle = '#7a4a2c'; g.fillRect(0, 0, 128, 64);
    for (let k = 0; k < 3; k++) {
      const x = 6 + k * 41;
      g.fillStyle = '#f5edd2'; g.fillRect(x, 10, 34, 42);
      g.strokeStyle = '#a98258'; g.lineWidth = 2;
      for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(x + i * 8.5, 10); g.lineTo(x + i * 8.5, 52); g.stroke(); g.beginPath(); g.moveTo(x, 10 + i * 10.5); g.lineTo(x + 34, 10 + i * 10.5); g.stroke(); }
    }
  });
  const wall = ['#ece3cc', '#e8cfa6', '#dfe3d3', '#f0d9c4'];
  instanced(root, box(1, 1, 1), '#ffffff', spots.map(([x, z, w = 0.5, d = 0.4, ry = 0], i) => ({ x, y: LAND + 0.11, z, sx: w, sy: 0.22, sz: d, ry, c: wall[i % 4] })));
  instanced(root, box(1, 1, 1), new MeshStandardMaterial({ map: win, roughness: 0.8 }), spots.map(([x, z, w = 0.5, d = 0.4, ry = 0]) => ({ x, y: LAND + 0.32, z, sx: w * 1.06, sy: 0.2, sz: d * 1.06, ry })));
  const roof = new CylinderGeometry(0.25, 0.8, 1, 4, 1);
  roof.rotateY(Math.PI / 4);
  instanced(root, roof, '#ffffff', spots.map(([x, z, w = 0.5, d = 0.4, ry = 0], i) => ({ x, y: LAND + 0.5, z, sx: w, sy: 0.17, sz: d, ry, c: ['#b5482f', '#a5402b', '#c25a39'][i % 3] })));
}

function lighthouse(g, x, z, h, y = LAND) {
  part(g, cyl(h * 0.09, h * 0.15, h, 12), '#f7f4ea', x, y + h / 2, z);
  part(g, cyl(h * 0.13, h * 0.13, h * 0.05, 12), '#a33a28', x, y + h * 1.02, z);
  const lamp = part(g, cyl(h * 0.075, h * 0.075, h * 0.14, 10), new MeshStandardMaterial({ color: '#ffe9a8', emissive: '#ffc24a', emissiveIntensity: 1.6 }), x, y + h * 1.11, z, { cast: false });
  part(g, new ConeGeometry(h * 0.12, h * 0.12, 12), '#a33a28', x, y + h * 1.24, z);
  return lamp;
}

function church(g, x, z, k = 1, tower = 8) {
  part(g, box(0.62 * k, 0.42 * k, 0.4 * k), '#efe3c6', x, LAND + 0.21 * k, z);
  const r = part(g, cyl(0.29 * k, 0.29 * k, 0.64 * k, 3), '#a5402b', x, LAND + 0.5 * k, z, { r: [0, 0, Math.PI / 2] });
  r.scale.set(0.5, 1, 1);
  for (let i = 0; i < 4; i++) part(g, cyl((0.17 - i * 0.025) * k, (0.18 - i * 0.025) * k, 0.24 * k, tower), i % 2 ? '#e3d2ab' : '#f1e7cd', x + 0.44 * k, LAND + (0.12 + i * 0.24) * k, z);
  part(g, new ConeGeometry(0.11 * k, 0.2 * k, tower), '#a5402b', x + 0.44 * k, LAND + 1.06 * k, z);
}

/** 把不會動的零件按材質併成少數幾個網格，手機畫起來快很多 */
function mergeStatic(root, keep = []) {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const groups = new Map();
  root.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh || keep.includes(m) || Array.isArray(m.material)) return;
    for (let p = m; p && p !== root; p = p.parent) if (keep.includes(p)) return;
    const k = `${m.material.uuid}${m.castShadow}${m.receiveShadow}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(m);
  });
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const data = { position: [], normal: [], uv: [] };
    for (const m of list) {
      const geo = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(new Matrix4().multiplyMatrices(inverse, m.matrixWorld));
      const n = geo.attributes.position.count;
      for (const key of ['position', 'normal']) for (const v of geo.attributes[key].array) data[key].push(v);
      const { uv } = geo.attributes;
      for (let i = 0; i < n * 2; i++) data.uv.push(uv ? uv.array[i] : 0);
      m.removeFromParent();
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(data.position, 3));
    geo.setAttribute('normal', new Float32BufferAttribute(data.normal, 3));
    geo.setAttribute('uv', new Float32BufferAttribute(data.uv, 2));
    const one = new Mesh(geo, list[0].material);
    one.castShadow = list[0].castShadow;
    one.receiveShadow = list[0].receiveShadow;
    root.add(one);
  }
}

function buildWorld(root) {
  const north = [];
  const south = [];
  for (let x = 1.7; x <= 12.4; x += 0.4) { north.push([x, riverZ(x) - HALF]); south.push([x, riverZ(x) + HALF]); }
  root.add(landMass([...north, [12.4, -6.6], [-1.8, -6.6], [-1.1, -5.4], [0.2, -3.9], [0.9, -2.5], [1.2, -1.3]], '#8fb36a'));
  root.add(landMass([...south, [12.4, 6.4], [-0.9, 6.4], [-2.2, 5.9], [-4.1, 5.4], [-4.0, 4.7], [-2.2, 4.35], [-0.9, 4.8], [0.4, 4.5], [1.3, 3.2], [1.5, 1.6]], '#9aba70'));
  root.add(landMass([[-10.6, -6.6], [-4.8, -6.6], [-5.8, -5.2], [-7.4, -4.2], [-8.2, -2.7], [-10.6, -2.3]], '#6f9e5c')); // 巴丹半島
  root.add(landMass([[-9.7, 0.2], [-9.2, -0.5], [-8.3, -0.55], [-7.7, 0.1], [-7.0, 0.55], [-7.3, 0.95], [-8.3, 0.85], [-9.3, 0.8]], '#7aa862', 0.24)); // 科雷希多
  const hill = (x, z, r, h, c) => part(root, new ConeGeometry(r, h, 7), c, x, h / 2, z);
  hill(-9.2, -5.3, 1.3, 1.5, '#4f8450'); hill(-7.6, -5.8, 1.1, 1.0, '#5b9157'); hill(-9.6, -3.7, 0.8, 0.8, '#5b9157'); hill(-8.9, 0.05, 0.62, 0.62, '#5b9157');
  // 沙洲
  for (const [x, z, a, b] of [[0.75, 0.1, 0.42, 1.0], [0.55, -0.75, 0.3, 0.5], [0.95, 0.95, 0.3, 0.45]]) {
    part(root, new SphereGeometry(1, 20, 10), '#d9c98f', x, -0.045, z, { cast: false }).scale.set(a, 0.07, b);
  }
  // 河岸石堤
  const quay = [];
  for (let x = 2; x < 9.4; x += 0.42) for (const s of [-1, 1]) quay.push({ x, y: 0.09, z: riverZ(x) + s * (HALF - 0.03), sx: 0.44, sy: 0.2, sz: 0.1, ry: -Math.atan(0.341 * Math.cos((x - 1.5) * 0.62)) });
  instanced(root, box(1, 1, 1), '#c9bfa8', quay);
  // 木棧橋：比農多碼頭
  for (let k = 0; k < 4; k++) part(root, box(0.16, 0.05, 0.55), '#8a5f38', 6.9 + k * 0.5, 0.15, riverZ(6.9 + k * 0.5) - HALF + 0.22);

  const lamps = [];
  // 科雷希多與法羅拉燈塔
  lamps.push(lighthouse(root, -8.9, 0.05, 0.95, 0.5));
  part(root, box(1.1, 0.14, 0.26), '#c9bfa8', 1.5, 0.08, -1.5);
  lamps.push(lighthouse(root, 1.75, -1.75, 1.15));
  // 甲米地船塢：造到一半的船
  const dock = new Group();
  dock.position.set(-2.75, LAND, 5.0);
  part(dock, box(1.5, 0.05, 0.75), '#a87b4a', 0, 0.02, 0);
  const rib = new TorusGeometry(0.26, 0.022, 6, 12, Math.PI);
  for (let k = -4; k <= 4; k++) { const m = part(dock, rib, '#7a4a2c', k * 0.14, 0.42, 0, { r: [Math.PI, Math.PI / 2, 0] }); m.scale.setScalar(1 - Math.abs(k) * 0.07); }
  part(dock, box(1.3, 0.05, 0.05), '#7a4a2c', 0, 0.16, 0);
  part(dock, cyl(0.02, 0.025, 1, 6), '#7a5230', 0.72, 0.5, -0.3);
  part(dock, box(0.5, 0.03, 0.03), '#7a5230', 0.55, 0.95, -0.3);
  root.add(dock);
  // 王城區：城牆、稜堡、教堂
  const wall = [[2.5, 2.35], [5.9, 2.2], [6.6, 3.2], [5.9, 4.7], [3.0, 4.8], [2.2, 3.7]];
  wall.forEach(([x, z], i) => {
    const [a, b] = wall[(i + 1) % wall.length];
    const L = Math.hypot(a - x, b - z);
    part(root, box(L, 0.3, 0.16), '#a99a80', (x + a) / 2, LAND + 0.15, (z + b) / 2, { r: [0, -Math.atan2(b - z, a - x), 0] });
    part(root, cyl(0.24, 0.3, 0.34, 5), '#998a71', x, LAND + 0.17, z);
  });
  part(root, cyl(0.03, 0.04, 1.2, 6), '#2b2220', -6.4, 0.7, -5.2);
  part(root, box(0.5, 0.3, 0.02), '#1d1512', -6.12, 1.12, -5.2);
  church(root, 4.6, 3.45, 1.15, 4);
  houses(root, [[6.0, -1.95, 0.4], [11.4, 2.05, 0.7], [-5.9, -5.7, 0.5], [3.2, 3.0], [3.1, 3.7], [3.6, 4.35, 0.6], [4.4, 4.35, 0.6], [5.3, 4.2, 0.6], [5.7, 3.5, 0.4, 0.5], [3.8, 2.75, 0.5], [5.6, 2.8, 0.55],
    [6.2, -2.4], [6.2, -3.1], [6.9, -3.8, 0.6], [7.8, -3.9, 0.6], [8.7, -3.6, 0.5], [8.8, -2.8, 0.5], [6.1, -4.0], [5.3, -4.5, 0.6], [3.2, -4.6, 0.6], [2.4, -3.6, 0.45], [2.4, -2.8, 0.45],
    [9.7, -2.9, 0.5], [11.4, -3.0, 0.5], [10.6, -3.4, 0.6], [11.7, -1.9, 0.4], [11.8, 3.2, 0.4], [7.5, 4.6, 0.5], [10.8, 4.9, 0.5]]);
  // 比農多教堂的八角塔、奎阿坡教堂
  church(root, 7.35, -2.75, 1.2, 8);
  church(root, 10.55, -2.15, 0.95, 4);
  // 迪維索里亞市集的彩色布棚
  const tents = [];
  for (let i = 0; i < 9; i++) tents.push({ x: 3.5 + (i % 3) * 0.68, y: LAND + 0.34, z: -3.75 + Math.floor(i / 3) * 0.52, sx: 0.52, sy: 0.16, sz: 0.42, c: ['#e4573d', '#ffb52e', '#2f9e8f', '#f4efe0', '#d8648f'][i % 5] });
  const tent = new ConeGeometry(0.72, 1, 4); tent.rotateY(Math.PI / 4);
  instanced(root, tent, '#ffffff', tents);
  instanced(root, box(1, 1, 1), '#a87b4a', tents.map((t) => ({ ...t, y: LAND + 0.09, sy: 0.18, sx: 0.4, sz: 0.28, c: undefined })));
  // 西班牙橋
  const bz = riverZ(9.0);
  part(root, box(0.42, 0.09, HALF * 2 + 0.7), '#b9aa8e', 9.0, 0.44, bz);
  for (const z of [-0.62, 0, 0.62]) part(root, box(0.5, 0.5, 0.13), '#9f9077', 9.0, 0.17, bz + z);
  for (const x of [-0.19, 0.19]) part(root, box(0.04, 0.1, HALF * 2 + 0.7), '#cfc2a8', 9.0 + x, 0.52, bz);
  palms(root, [[-9.5, 0.45], [-7.4, 0.6], [-8.2, -0.3], [0.4, -4.4], [1.2, -3.2], [-0.4, -5.6], [1.0, -5.0], [1.9, -5.7], [0.7, 4.7], [1.6, 3.6], [1.9, 2.4], [-0.3, 5.5], [1.0, 5.6], [2.2, 5.6], [-3.8, 5.1],
    [7.2, 3.9], [8.0, 4.6], [6.9, 5.4], [9.6, 4.4], [11.3, 3.9], [11.6, 2.4], [4.4, 5.7], [9.2, -5.0], [10.6, -5.4], [7.2, -5.6], [4.6, -5.8], [11.8, -4.4], [-6.1, -5.7], [-8.0, -3.9]]);
  return lamps;
}

function numberTexture(n) {
  return canvas(96, 96, (g) => {
    g.fillStyle = '#fbfaf3'; g.fillRect(0, 0, 96, 96);
    g.strokeStyle = '#d9cfb8'; g.lineWidth = 6; g.strokeRect(3, 3, 90, 90);
    g.fillStyle = '#a33a28'; g.font = `72px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 48, 53);
  });
}
const FACE_UP = [[0, 0, Math.PI / 2], [0, 0, -Math.PI / 2], [0, 0, 0], [Math.PI, 0, 0], [-Math.PI / 2, 0, 0], [Math.PI / 2, 0, 0]];

/* ---------- 天空與天氣 ---------- */

const MOOD = {
  dusk: { sky: '#f3b27a', sun: '#ffd9a0', power: 3.2, ground: '#2d7f82', water: '#1f8f93' },
  amihan: { sky: '#bfe0e6', sun: '#fff1d2', power: 3.2, ground: '#4b8f92', water: '#2398a3' },
  habagat: { sky: '#8fa5a8', sun: '#dfe6e0', power: 1.9, ground: '#4a6d70', water: '#2d7f7f', rain: 260 },
  bagyo: { sky: '#5d6f7a', sun: '#c9d6dd', power: 1.4, ground: '#3c545c', water: '#27626c', rain: 520 },
  hightide: { sky: '#a9d9d2', sun: '#fff0cf', power: 3.1, ground: '#3f8f8a', water: '#1fa39b' },
  calm: { sky: '#f7d9a8', sun: '#fff3d8', power: 3.4, ground: '#5b9a92', water: '#3fa7a2' },
  fiesta: { sky: '#f39a86', sun: '#ffd3a6', power: 3.1, ground: '#3a7f88', water: '#218a96' },
  harvest: { sky: '#f5cf83', sun: '#ffe9b0', power: 3.4, ground: '#4f8f7e', water: '#2a9790' },
  lantern: { sky: '#3a4a78', sun: '#c8d6ff', power: 1.8, ground: '#33446a', water: '#1d4f78' },
};

const DEMO = { ships: SHIP_KEYS.map((key, i) => ({ key, good: Object.keys(GOODS)[i], pos: [4, 7, 11, 14][i], rank: null, boost: 0, seats: [] })), posts: {}, players: [], weather: null };

/* ---------- 場景 ---------- */

export class HarborScene {
  constructor(el) {
    this.canvas = el;
    this.anims = new Set();
    this.insets = { left: 0, right: 0, top: 0, bottom: 0 };
    this.lite = matchMedia('(pointer: coarse)').matches; // 手機、平板：省一點
    this.follow = false; // 小螢幕上鏡頭跟著船跑
    const r = new WebGLRenderer({ canvas: el, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(this.lite ? 1.75 : 2, devicePixelRatio || 1));
    r.shadowMap.enabled = true;
    r.shadowMap.type = PCFShadowMap;
    this.renderer = r;
    this.scene = new Scene();
    this.scene.background = new Color(MOOD.dusk.sky);
    this.scene.fog = new Fog(MOOD.dusk.sky, 34, 75);
    this.camera = new PerspectiveCamera(32, 1, 0.5, 140);
    this.hemi = new HemisphereLight('#fff6e4', MOOD.dusk.ground, 1.7);
    this.sun = new DirectionalLight(MOOD.dusk.sun, MOOD.dusk.power);
    this.sun.position.set(-9, 13, 5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(this.lite ? 1024 : 2048, this.lite ? 1024 : 2048);
    Object.assign(this.sun.shadow.camera, { left: -13, right: 14, top: 10, bottom: -10, near: 1, far: 40 });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.hemi, this.sun);

    this.waves = canvas(512, 512, (g) => {
      g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512);
      for (let k = 0; k < 90; k++) {
        const x = (k * 137.5) % 512; const y = (k * 211.7) % 512; const w = 30 + (k * 53) % 70;
        for (const [ox, oy] of [[0, 0], [-512, 0], [0, -512], [-512, -512]]) {
          g.strokeStyle = k % 3 ? 'rgba(20,90,100,.16)' : 'rgba(20,90,100,.28)';
          g.lineWidth = 3;
          g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + w / 2, y + oy - 9, x + ox + w, y + oy); g.stroke();
        }
      }
    });
    this.waves.wrapS = this.waves.wrapT = RepeatWrapping;
    this.waves.repeat.set(26, 26);
    this.water = new Mesh(new PlaneGeometry(110, 110), new MeshStandardMaterial({ color: MOOD.dusk.water, map: this.waves, roughness: 0.38, metalness: 0.05 }));
    this.water.rotation.x = -Math.PI / 2;
    this.water.receiveShadow = true;
    this.scene.add(this.water);

    this.world = new Group();
    this.scene.add(this.world);
    this.lamps = buildWorld(this.world);
    mergeStatic(this.world, this.lamps);
    this.buildRoute();

    // 地點牌與可點的範圍
    this.pickables = [];
    this.tags = [];
    this.big = 1;
    this.crowd = new Group();
    this.scene.add(this.crowd);
    this.hits = {};
    for (const [key, p] of Object.entries(PLACES)) {
      const hit = new Mesh(cyl(1.0, 1.0, 1.4, 12), new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
      hit.position.set(p.at[0], 0.6, p.at[1]);
      hit.userData.pick = { post: key };
      const tag = label(POSTS[key].name.replace(/(瞭望台|燈塔|船塢|海關|猜船|商行|市集|碼頭)$/, '') || POSTS[key].name, { size: 0.42 });
      tag.position.set(p.at[0], p.h + 0.35, p.at[1]);
      tag.userData.pick = { post: key };
      this.tags.push(tag);
      this.scene.add(hit, tag);
      this.pickables.push(hit, tag);
      this.hits[key] = hit;
    }

    // 海盜船
    const pirate = new Group();
    const ph = hull(1.25, 0.3, 0.2, '#2b2220'); ph.castShadow = true; pirate.add(ph);
    part(pirate, box(0.9, 0.02, 0.2), '#6b2a20', 0, 0.21, 0);
    part(pirate, cyl(0.02, 0.026, 1.15, 7), '#1d1512', 0.05, 0.75, 0);
    const ps = sail(0.7, 1.0, '#26201f', 0.5); ps.position.set(-0.42, 0.28, 0.03); pirate.add(ps);
    const pr = sail(0.34, 0.6, '#b3271e', 0.1); pr.position.set(0.12, 0.3, 0.03); pirate.add(pr);
    part(pirate, cyl(0.045, 0.055, 0.3, 8), '#15100f', 0.42, 0.28, 0, { r: [0, 0, -1.4] });
    pirate.scale.setScalar(1.35);
    const zone = new Mesh(new TorusGeometry(1, 0.035, 6, 48), new MeshBasicMaterial({ color: '#e0412f' }));
    zone.rotation.x = Math.PI / 2;
    this.pirate = { g: new Group(), body: pirate, zone, tag: label('海盜', { size: 0.42, bg: '#a32218', fg: '#fff' }) };
    this.pirate.tag.position.y = 2.0;
    this.pirate.g.add(pirate, zone, this.pirate.tag);
    this.pirate.g.visible = false;
    this.scene.add(this.pirate.g);
    this.tags.push(this.pirate.tag);
    const ph2 = new Mesh(box(1.8, 1.6, 1.2), new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    ph2.position.y = 0.6; ph2.userData.pick = { pirate: true };
    this.pirate.g.add(ph2);
    this.pickables.push(ph2);
    this.estate = new Group();
    this.scene.add(this.estate);

    this.ships = {};
    for (const key of SHIP_KEYS) this.makeShip(key);
    this.dieGeo = box(0.42, 0.42, 0.42);
    this.numbers = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [n, new MeshStandardMaterial({ map: numberTexture(n), roughness: 0.5 })]));

    this.rain = new InstancedMesh(box(0.012, 0.5, 0.012), new MeshBasicMaterial({ color: '#dff0f2', transparent: true, opacity: 0.5 }), 520);
    this.drops = Array.from({ length: 520 }, () => new Vector3(Math.random() * 26 - 12, Math.random() * 9, Math.random() * 16 - 8));
    this.rain.visible = false;
    this.rain.frustumCulled = false;
    this.scene.add(this.rain);

    this.controls = new OrbitControls(this.camera, el);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.1, minDistance: 6, maxDistance: 60, maxPolarAngle: 1.25, minPolarAngle: 0.1, zoomToCursor: true });
    this.home = new Vector3(0.9, 0, -0.1);
    this.controls.target.copy(this.home);
    this.picker();
    this.setMood('dusk', true);
    this.resize();
    new ResizeObserver(() => this.resize()).observe(el.parentElement);
    r.shadowMap.autoUpdate = false;
    r.setAnimationLoop((t) => this.tick(t));
  }

  buildRoute() {
    const dots = [];
    for (let p = 0; p <= GOAL; p++) {
      const { p: c, d } = along(p);
      const wide = laneWidth(p);
      for (let k = -2; k <= 2; k++) dots.push({ x: c.x - d.z * k * wide, y: 0.012, z: c.z + d.x * k * wide, sx: p === GOAL || p === BAR ? 1.7 : 1, sz: p === GOAL || p === BAR ? 1.7 : 1, c: p === GOAL ? '#ffb52e' : p === BAR ? '#ead9a2' : '#ffffff' });
    }
    const m = instanced(this.world, cyl(0.045, 0.045, 0.02, 10), new MeshBasicMaterial({ color: '#ffffff' }), dots);
    m.castShadow = false;
  }

  makeShip(key) {
    const g = new Group();
    const body = new Group();
    const cargo = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 });
    const seats = SHIP_MODELS[key](body, cargo);
    body.scale.setScalar(1.12);
    g.add(body);
    const crew = new Group();
    body.add(crew);
    const hit = new Mesh(box(1.5, 1.3, 0.62), new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    hit.position.y = 0.5;
    hit.userData.pick = { ship: key };
    g.add(hit);
    this.scene.add(g);
    this.pickables.push(hit);
    this.ships[key] = { g, body, cargo, crew, seats, pos: -1, tag: null, die: null };
  }

  /* ---------- 天氣 ---------- */

  setMood(name, instant = false) {
    if (this.mood === name) return;
    this.mood = name;
    const m = MOOD[name] ?? MOOD.dusk;
    const items = [[this.scene.background, m.sky], [this.scene.fog.color, m.sky], [this.sun.color, m.sun], [this.hemi.groundColor, m.ground], [this.water.material.color, m.water]]
      .map(([c, to]) => [c, c.clone(), new Color(to)]);
    const p0 = this.sun.intensity;
    this.rain.visible = !!m.rain;
    this.rain.count = m.rain ?? 0;
    this.lamps.forEach((l) => { l.material.emissiveIntensity = name === 'lantern' || name === 'bagyo' ? 4 : 1.6; });
    const step = (t) => { items.forEach(([c, a, b]) => c.lerpColors(a, b, t)); this.sun.intensity = MathUtils.lerp(p0, m.power, t); };
    if (instant) step(1); else this.tween(1200, step);
  }

  /* ---------- 鏡頭 ---------- */

  setInsets(insets) { this.insets = { ...this.insets, ...insets }; this.resize(); }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement;
    if (!w || !h) return;
    const same = this.size?.[0] === w && this.size[1] === h;
    this.size = [w, h];
    if (!same) { this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.cam = null; }
    this.reframe();
  }

  /** 小螢幕上牌子要放大才看得清楚 */
  fitLabel(s) {
    s.userData.base ??= s.scale.clone();
    s.scale.copy(s.userData.base).multiplyScalar(this.big);
  }

  /** 小螢幕只框住船和碼頭之間正在發生的那一段 */
  focus() {
    const afloat = (this.last?.ships ?? []).filter((x) => x.rank === null).map((x) => x.pos);
    if (!afloat.length) afloat.push(GOAL - 2);
    let hi = Math.min(GOAL, Math.max(...afloat) + 4);
    let lo = Math.max(0, Math.min(...afloat) - 1);
    if (hi - lo < 8) { lo = Math.max(0, hi - 8); hi = Math.min(GOAL, lo + 8); }
    const pts = [];
    for (let k = lo; k <= hi; k += 1) {
      const { p, d } = along(k);
      for (const side of [-2.1, 2.1]) pts.push([p.x - d.z * side, side < 0 ? 1.5 : 0, p.z + d.x * side]);
    }
    return pts;
  }

  /** 讓整個海灣剛好塞進沒有被面板蓋住的區域 */
  reframe() {
    const [w, h] = this.size;
    const { left, right, top, bottom } = this.insets;
    const freeW = Math.max(160, w - left - right);
    const freeH = Math.max(160, h - top - bottom);
    const tall = freeH > freeW * 1.05; // 手機直拿：從灣口往城裡看，航道變成由下往上
    this.view = (tall ? new Vector3(-0.62, 1, 0) : new Vector3(-0.1, 0.98, 0.8)).normalize();
    const box3 = tall ? [[-9.8, 0, -2.6], [-9.8, 0, 4.4], [11.3, 0.9, -3.4], [11.3, 0.9, 3.4], [-2.8, 0, 5.2], [4, 0.6, -3.9], [4, 0.6, 4.6]] : [[-9.9, 0.9, -1.4], [-9.6, 0, 4.3], [11.6, 0.9, -3.2], [11.4, 0.3, 2.6], [4, 1, -4.6], [-2.6, 0, 5.4], [5, 0, 4.9]];
    const near = this.follow && !this.idle;
    const pts = (near ? this.focus() : box3).map((p) => new Vector3(...p));
    const mid = (k) => (Math.min(...pts.map((p) => p[k])) + Math.max(...pts.map((p) => p[k]))) / 2;
    this.home = near ? new Vector3(mid('x'), 0, mid('z')) : new Vector3(0.9, 0, -0.1);
    const cam = new PerspectiveCamera(this.camera.fov, w / h, 0.1, 500);
    const fits = (d) => {
      cam.position.copy(this.view).multiplyScalar(d).add(this.home);
      cam.lookAt(this.home);
      cam.updateMatrixWorld();
      return pts.every((p) => { const q = p.clone().project(cam); return Math.abs(q.x) * w <= freeW && Math.abs(q.y) * h <= freeH; });
    };
    let lo = 8; let hi = 90;
    for (let k = 0; k < 20; k++) { const mid = (lo + hi) / 2; if (fits(mid)) hi = mid; else lo = mid; }
    this.controls.maxDistance = hi * 1.25;
    this.scene.fog.near = hi * 1.25;
    this.scene.fog.far = hi * 3;
    this.dist = hi;
    // 牌子在畫面上至少約 15 像素高
    const px = (0.42 / (2 * hi * Math.tan(MathUtils.degToRad(this.camera.fov / 2)))) * h;
    this.big = MathUtils.clamp((near ? 17 : 15) / px, 0.6, 2.1);
    this.pirate.g.scale.setScalar(1);
    this.tags.forEach((s) => this.fitLabel(s));
    for (const s of Object.values(this.ships)) { if (s.tag) this.fitLabel(s.tag); s.body.scale.setScalar(1.12 * Math.min(1.45, this.big) * (this.kid ? 1.3 : 1)); }
    this.moved = false;
    this.aim(near ? 0 : 1);
  }

  /** 把鏡頭往目標移一步，k 是比例，1 代表直接到位 */
  aim(k) {
    const { left, right, top, bottom } = this.insets;
    const to = { home: this.home, view: this.view, dist: this.dist, ox: (right - left) / 2, oy: (bottom - top) / 2 };
    const c = this.cam;
    if (!c || k >= 1) this.cam = { ...to, home: to.home.clone(), view: to.view.clone() };
    else {
      c.home.lerp(to.home, k); c.view.lerp(to.view, k).normalize();
      for (const n of ['dist', 'ox', 'oy']) c[n] += (to[n] - c[n]) * k;
    }
    const now = this.cam;
    this.controls.target.copy(now.home);
    this.camera.position.copy(now.view).multiplyScalar(now.dist).add(now.home);
    this.camera.setViewOffset(...this.size, now.ox, now.oy, ...this.size);
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }

  /* ---------- 每一幀 ---------- */

  tween(ms, fn) {
    // 分頁在背景時 requestAnimationFrame 會停，所以用計時器保證一定會結束
    return new Promise((resolve) => {
      const a = { start: performance.now(), ms: Math.max(1, ms), fn };
      a.done = () => {
        if (!this.anims.delete(a)) return;
        clearTimeout(a.timer);
        fn(1);
        resolve();
      };
      a.timer = setTimeout(a.done, ms + 60);
      this.anims.add(a);
    });
  }

  /** 手機上：沒有動畫時降到約 30 張，畫不動時自動降解析度 */
  tick(time) {
    const busy = this.anims.size > 0 || this.touching;
    if (this.lite && !busy && time - (this.drawn ?? 0) < 30) return;
    const gap = time - (this.drawn ?? time);
    this.drawn = time;
    if (busy && gap > 0 && gap < 400) {
      this.pace = (this.pace ?? 16) * 0.95 + gap * 0.05;
      this.count = (this.count ?? 0) + 1;
      if (this.count > 45 && this.pace > 30) {
        this.count = 0;
        const ratio = this.renderer.getPixelRatio();
        if (ratio > 1) this.renderer.setPixelRatio(Math.max(1, ratio - 0.35));
        else this.sun.castShadow = false;
      }
    }
    if (busy || time - (this.shaded ?? -1e4) > 400) { this.renderer.shadowMap.needsUpdate = true; this.shaded = time; }
    this.frame(time);
  }

  frame(time) {
    const now = performance.now();
    const dt = Math.min(0.1, (now - (this.prev ?? now)) / 1000);
    this.prev = now;
    for (const a of [...this.anims]) {
      const t = (now - a.start) / a.ms;
      if (t >= 1) a.done(); else a.fn(Math.max(0, t));
    }
    const rough = this.mood === 'bagyo' ? 3 : this.mood === 'habagat' ? 1.8 : this.mood === 'calm' ? 0.4 : 1;
    this.waves.offset.x -= dt * 0.012 * rough;
    this.waves.offset.y += dt * 0.006 * rough;
    SHIP_KEYS.forEach((k, i) => {
      const { body } = this.ships[k];
      body.position.y = 0.01 + Math.sin(time / 620 + i * 1.7) * 0.016 * rough;
      body.rotation.x = Math.sin(time / 800 + i * 2.1) * 0.035 * rough;
      body.rotation.z = Math.sin(time / 950 + i) * 0.02 * rough;
    });
    if (this.rain.visible) {
      const m = new Matrix4();
      const q = new Quaternion().setFromEuler(new Euler(0, 0, 0.35));
      const one = new Vector3(1, 1, 1);
      for (let i = 0; i < this.rain.count; i++) {
        const d = this.drops[i];
        d.y -= dt * 14; d.x += dt * 5;
        if (d.y < 0) { d.y = 9; d.x = Math.random() * 26 - 14; }
        this.rain.setMatrixAt(i, m.compose(d, q, one));
      }
      this.rain.instanceMatrix.needsUpdate = true;
    }
    if (!this.idle && !this.moved && this.cam) this.aim(this.follow ? 1 - Math.exp(-dt * 3.5) : 1);
    if (this.idle && !this.moved) {
      const off = this.view.clone().applyAxisAngle(UP, Math.sin(time / 11000) * 0.16);
      this.camera.position.copy(off.multiplyScalar(this.dist)).add(this.home);
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  /* ---------- 點選 ---------- */

  picker() {
    const ray = new Raycaster();
    const find = (e) => {
      const b = this.canvas.getBoundingClientRect();
      ray.setFromCamera(new Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), this.camera);
      const hits = ray.intersectObjects(this.pickables, false).filter((x) => x.object.visible);
      return hits.find((x) => x.object.userData.pick.ship)?.object.userData.pick ?? hits[0]?.object.userData.pick ?? null;
    };
    let down = null;
    this.canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
    this.canvas.addEventListener('pointerup', (e) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) return;
      const p = find(e);
      if (p && !this.idle) this.onPick?.(p);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || e.buttons) return;
      this.canvas.style.cursor = !this.idle && find(e) ? 'pointer' : 'grab';
    });
    this.controls.addEventListener('start', () => { this.moved = true; this.touching = true; });
    this.controls.addEventListener('end', () => { this.touching = false; });
  }

  /* ---------- 擺場面 ---------- */

  /** 傳 null 代表不在遊戲中，擺首頁的展示 */
  sync(state) {
    const was = this.idle;
    this.idle = !state;
    this.last = state;
    const s = state ?? DEMO;
    this.kid = !!state?.kid;
    kidLanes = this.kid;
    for (const [k, { color }] of Object.entries(KID_SHIPS)) {
      const ship = this.ships[k];
      if (this.kid && !ship.spot) {
        // 船下面的色圈和按鈕同色，不識字也對得起來
        ship.spot = new Mesh(new CylinderGeometry(0.82, 0.82, 0.02, 40), new MeshBasicMaterial({ color, transparent: true, opacity: 0.85 }));
        ship.spot.position.y = 0.03;
        ship.g.add(ship.spot);
      }
      if (ship.spot) ship.spot.visible = this.kid;
    }
    for (const k of SHIP_KEYS) this.ships[k].g.visible = s.ships.some((x) => x.key === k);
    this.setMood(state?.weather ?? 'dusk');
    const colors = Object.fromEntries(s.players.map((p) => [p.id, p.color]));
    for (const x of s.ships) {
      const ship = this.ships[x.key];
      this.place(x.key, x.pos);
      ship.cargo.color.set(GOODS[x.good].color);
      const text = x.rank !== null ? `${GOODS[x.good].short} 進港` : `${GOODS[x.good].short} ${x.pos}${this.follow ? '' : `/${GOAL}`}`;
      const riders = this.kid ? x.seats.map((q) => s.players.find((p) => p.id === q.by)) : [];
      const look = this.kid ? `kid${riders.map((p) => p.id + p.token).join()}` : state ? text + x.good : '';
      if (ship.look !== look) {
        ship.look = look;
        dropSprite(ship.tag);
        ship.tag = null;
        if (this.kid && riders.length) {
          ship.tag = faces(riders);
          ship.tag.position.y = 2.0;
          this.fitLabel(ship.tag);
          ship.g.add(ship.tag);
        } else if (state && !this.kid) {
          ship.tag = label(text, { size: 0.4, bg: '#33241c', fg: '#fbfaf3', swatch: GOODS[x.good].color });
          ship.tag.position.y = 1.45 + (this.follow ? 0 : (SHIP_KEYS.indexOf(x.key) % 2) * 0.4);
          if (this.follow) ship.tag.center.set(SHIP_KEYS.indexOf(x.key) % 2 ? -0.05 : 1.05, 0.5); // 一左一右，標籤才不會疊在一起
          this.fitLabel(ship.tag);
          ship.g.add(ship.tag);
        }
      }
      ship.crew.clear();
      x.seats.forEach((q, i) => {
        if (!q.by) return;
        const w = worker(colors[q.by]);
        w.position.set(ship.seats[i], 0.19, 0);
        ship.crew.add(w);
      });
      this.dropDie(ship);
    }
    this.setPirate(s.pirate);
    this.buildEstate(s);
    const look = state && this.follow ? state.ships.map((x) => x.pos).join() + state.round : '';
    if (was !== this.idle || look !== this.seen) { this.seen = look; this.reframe(); }
    for (const t of this.tags) if (t.userData.pick?.post) { const on = !state || Object.hasOwn(state.posts, t.userData.pick.post); this.hits[t.userData.pick.post].visible = on; t.visible = on && !!state && !this.follow; }
    this.pirate.zone.visible = !this.kid;
    this.pirate.tag.visible = !this.kid;
    this.pirate.body.scale.setScalar(this.kid ? 2 : 1.35);
    this.crowd.clear();
    for (const [key, list] of Object.entries(s.posts)) {
      list.forEach((spot, i) => {
        const w = worker(colors[spot.by]);
        const [x, z] = PLACES[key].stand;
        w.scale.setScalar(1.7);
        w.position.set(x + (i - (list.length - 1) / 2) * 0.34, key === 'corregidor' ? 0.22 : LAND, z);
        this.crowd.add(w);
      });
    }
  }

  /** 海盜船停在航道旁，紅圈框住牠守的兩格 */
  setPirate(at) {
    const p = this.pirate;
    p.g.visible = at !== null && at !== undefined;
    if (!p.g.visible) return;
    const { p: c, d } = along(at + 0.5);
    p.g.position.set(c.x, 0, c.z);
    p.zone.scale.set(1.15, 2.35, 1);
    p.zone.rotation.z = Math.atan2(d.z, d.x);
    p.zone.position.y = 0.05;
    p.body.position.set(d.z * 2.1, 0, -d.x * 2.1);
    p.body.rotation.y = Math.atan2(-d.z, d.x) + 2.6;
    p.tag.position.set(d.z * 2.1, 2.0, -d.x * 2.1);
  }

  /** 蓋好的產業：屋頂和旗子是主人的顏色，擴建後變大 */
  buildEstate(s) {
    const key = JSON.stringify(s.players.map((p) => [p.color, p.ventures]));
    if (key === this.estateKey) return;
    this.estateKey = key;
    this.estate.clear();
    for (const p of s.players) {
      for (const [v, level] of Object.entries(p.ventures ?? {})) {
        const [x, z] = LOTS[v];
        const g = new Group();
        const k = level > 1 ? 1.3 : 1;
        part(g, box(0.72 * k, 0.26 * k, 0.52 * k), '#efe3c6', 0, 0.13 * k, 0);
        part(g, box(0.78 * k, 0.22 * k, 0.58 * k), '#8a5836', 0, 0.37 * k, 0);
        for (const wx of [-0.22, 0, 0.22]) part(g, box(0.15 * k, 0.13 * k, 0.6 * k), '#fbf0cf', wx * k, 0.37 * k, 0);
        const roof = new CylinderGeometry(0.2, 0.72, 0.24 * k, 4, 1); roof.rotateY(Math.PI / 4);
        part(g, roof, p.color, 0, 0.6 * k, 0).scale.set(k * 0.95, 1, k * 0.72);
        part(g, cyl(0.014, 0.014, 0.6, 6), '#5d3a20', 0.3 * k, 0.85 * k, 0);
        part(g, box(0.28, 0.17, 0.015), p.color, 0.3 * k + 0.14, 1.05 * k, 0);
        const tag = label(VENTURES[v].name, { size: 0.36 });
        tag.position.y = 1.5 * k;
        this.fitLabel(tag);
        g.add(tag);
        g.position.set(x, LAND, z);
        g.userData.venture = v;
        this.estate.add(g);
      }
    }
  }

  place(key, pos) {
    const { at, yaw } = shipSpot(key, pos);
    const s = this.ships[key];
    s.g.position.copy(at);
    s.body.rotation.y = yaw;
    s.pos = pos;
  }

  dropDie(ship) {
    if (!ship.die) return;
    ship.die.removeFromParent();
    ship.die = null;
  }

  /* ---------- 播放事件 ---------- */

  async play(e, state) {
    const ms = eventMs(e);
    if (e.t === 'tide') { this.setPirate(e.pirate); return undefined; }
    if (e.t === 'venture') {
      this.buildEstate(state);
      const g = this.estate.children.find((x) => x.userData.venture === e.venture);
      return g && this.tween(ms, (t) => g.scale.setScalar(Math.max(0.01, t < 0.7 ? ease(t / 0.7) * 1.15 : 1.15 - (t - 0.7) * 0.5)));
    }
    if (e.t === 'fight') {
      const { body } = this.pirate;
      const at = body.position.clone();
      return this.tween(ms, (t) => { body.position.set(at.x + Math.sin(t * 40) * 0.12, e.ok && t > 0.6 ? -(t - 0.6) * 3 : 0, at.z); }).then(() => { body.position.copy(at); if (e.ok) this.setPirate(null); });
    }
    if (e.t === 'pick') { this.sync({ ...state, phase: 'pick', pirate: null }); return this.cheer(e.ship, ms, 0.6); }
    if (e.t === 'boo') { this.setPirate(e.pirate); return this.cheer(e.ship, ms, 0.4); }
    if (e.t === 'scared') {
      const { body } = this.pirate;
      const at = body.position.clone();
      return this.tween(ms, (t) => { body.position.set(at.x, t < 0.3 ? Math.sin(t * 10) * 0.6 : 0.1 - (t - 0.3) * 2.5, at.z); body.rotation.z = t * 1.2; }).then(() => { body.position.copy(at); body.rotation.z = 0; this.setPirate(null); });
    }
    if (e.t === 'raid' || e.t === 'robbed') return Promise.all((e.ships ?? [e.ship]).map((k) => this.cheer(k, ms, 0.4)));
    if (e.t === 'dare') return this.rollDie(e.ship, e.n, ms - 300);
    if (e.t === 'stake') return this.cheer(e.ship, ms, 0.12);
    if (e.t === 'weather') { this.setMood(e.weather); return undefined; }
    if (e.t === 'round') { this.sync(state); return undefined; }
    if (e.t === 'roll') return Promise.all(Object.entries(e.rolls).map(([k, n], i) => this.rollDie(k, n, ms - 350 + i * 50)));
    if (e.t === 'reroll') return this.rollDie(e.ship, e.n, ms - 250);
    if (e.t === 'move' || e.t === 'storm') return this.sail(e.moves, ms - 100, e.t === 'storm' || e.back);
    if (e.t === 'arrive') return this.cheer(e.ship, ms);
    if (e.t === 'post') {
      const hit = this.hits[e.post];
      return this.tween(ms, (t) => { hit.material.color.set('#ffb52e'); hit.material.opacity = Math.sin(t * Math.PI) * 0.35; });
    }
    if (e.t === 'seat' || (e.t === 'food' && e.ship)) return this.cheer(e.ship, ms, 0.12);
    return undefined;
  }

  rollDie(key, n, ms) {
    const ship = this.ships[key];
    this.dropDie(ship);
    const faces = SHIPS[key].die;
    const die = new Mesh(this.dieGeo, faces.map((v) => this.numbers[v]));
    die.castShadow = true;
    ship.g.add(die);
    ship.die = die;
    const end = new Quaternion().setFromAxisAngle(UP, this.view.x < -0.3 ? -Math.PI / 2 : 0).multiply(new Quaternion().setFromEuler(new Euler(...FACE_UP[faces.indexOf(n)])));
    const axis = new Vector3(Math.random() - 0.5, 0.3, Math.random() - 0.5).normalize();
    const spin = new Quaternion();
    return this.tween(ms, (t) => {
      const m = 1 - (1 - t) ** 3;
      die.position.set(0, 2.15 + Math.abs(Math.sin(t * Math.PI * 2.5)) * (1 - t) * 1.4, 0);
      die.quaternion.copy(spin.setFromAxisAngle(axis, (1 - m) * 18)).multiply(end);
    }).then(() => {
      if (ship.die !== die) return;
      const s = label(String(n), { size: 0.62, bg: '#ffb52e' });
      s.position.y = 0.1;
      this.fitLabel(s);
      die.add(s);
      s.quaternion.identity();
    });
  }

  sail(moves, ms, back) {
    return Promise.all(moves.map(({ ship: key, from, to }) => {
      const ship = this.ships[key];
      this.dropDie(ship);
      return this.tween(ms, (t) => {
        this.place(key, MathUtils.lerp(from, to, ease(t)));
        if (back) ship.body.rotation.y += Math.sin(t * Math.PI * 4) * 0.5;
      });
    }));
  }

  cheer(key, ms, height = 0.3) {
    const { g } = this.ships[key];
    return this.tween(ms, (t) => { g.position.y = Math.abs(Math.sin(t * Math.PI * 2)) * height * (1 - t); });
  }
}
