// «Ёлка радио» — 3D-сцена: процедурная ёлка, гирлянда, снег и шарики с фото.
// ES-модуль, three@0.170.0. Экспорт: createTreeScene(container, opts).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

/* ------------------------------------------------------------------ */
/* Константы и палитра                                                 */
/* ------------------------------------------------------------------ */

const COLOR_IDS = ['ruby', 'gold', 'sapphire', 'emerald', 'silver'];

const DEFAULT_PALETTE = {
  ruby: { base: '#C8102E' },
  gold: { base: '#E2A93B' },
  sapphire: { base: '#1F4FB8' },
  emerald: { base: '#157A4F' },
  silver: { base: '#C9D1DC' },
};

// Физика материала шарика по цвету: металлик / лак / перламутр
const BALL_LOOK = {
  ruby: { metalness: 0.12, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08, iridescence: 0, env: 1.6 },
  gold: { metalness: 1.0, roughness: 0.22, clearcoat: 0.7, clearcoatRoughness: 0.08, iridescence: 0, env: 2.4 },
  sapphire: { metalness: 0.15, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, iridescence: 0.2, env: 1.7 },
  emerald: { metalness: 0.18, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08, iridescence: 0, env: 1.6 },
  silver: { metalness: 1.0, roughness: 0.12, clearcoat: 0.8, clearcoatRoughness: 0.08, iridescence: 0.6, env: 2.0 },
};

// Геометрия ёлки. Макушка кроны — y = 0, ёлка растёт вниз (y < 0), s = -y — «глубина».
// Крона — мутовки крупных объёмных перьев-веток; огибающая кончиков — конус r = K·s (ширина ≈ 0.85…1 высоты),
// ниже 1–2 экранов он плавно переходит в почти цилиндр радиуса R_MAX (бесконечная ёлка).
const K_CONE = 0.6;
const R_MAX = 2.15;
const R0 = R_MAX;           // опорный радиус для дистанции камеры
const HC = R_MAX / K_CONE;  // глубина, где конус выходит на «плато»
const STAR_Y = 0.3;         // центр звезды (сидит на верхушке)
const SEG = 4;              // высота сегмента виртуализации
const MIN_DEPTH = 11.4;     // минимальная высота кроны (≈ пара экранов)
const START_AZ = 0.25;      // стартовый азимут камеры
const TOP_ZONE = 30;        // верхние слоты с «запасом» под новые шарики
const TILT = 0.09;          // взгляд чуть сверху — видна лицевая сторона перьев
const ZOOM_MIN = 0.87, ZOOM_MAX = 1.15;
const CAP_A = 0.64;         // радиус окна-медальона в долях радиуса шарика
const CAP_THETA = Math.asin(CAP_A);
const THREAD = 0.16;        // длина нити
const ROW_E0 = 1.25;        // глубина первого ряда шариков с фото
const ROW_PITCH = 0.64;     // шаг рядов шариков
const GOLD = 0xd4af63;

// Маятник шарика: ω ≈ 5 рад/с, затухание до 10% за ~1.8 с
const SW_K = 25, SW_C = 2.5, SW_MAX = 0.6;

const UI_TOP = 70;          // px — верхняя панель
const UI_BOTTOM = 92;       // px — нижняя кнопка

const TMP_V = new THREE.Vector3();
const TMP_V2 = new THREE.Vector3();
const TMP_Q = new THREE.Quaternion();
const TMP_M = new THREE.Matrix4();
const TMP_S = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const ZERO = new THREE.Vector3();

/** Аддитивное смешивание, не трогающее альфу холста (прозрачный фон canvas). */
function additive(m) {
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.SrcAlphaFactor;
  m.blendDst = THREE.OneFactor;
  m.blendSrcAlpha = THREE.ZeroFactor;
  m.blendDstAlpha = THREE.OneFactor;
  m.transparent = true;
  m.depthWrite = false;
  return m;
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const damp = (cur, target, lambda, dt) => lerp(cur, target, 1 - Math.exp(-lambda * dt));

// детерминированный ГПСЧ
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash3(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

const softMin = (a, b, k) => 0.5 * (a + b - Math.sqrt((a - b) * (a - b) + k * k));
/** Радиус кромок ярусов на глубине s (bottomS — низ кроны, там лёгкое расширение-«юбка»). */
function crownR(s, bottomS = 0) {
  if (s <= 0) return 0;
  let r = softMin(K_CONE * s, R_MAX + 0.006 * (s - HC), 0.6) + 0.1 * smooth(0.04, 0.45, s) * (1 - smooth(0.9, 2.6, s));
  if (bottomS) r += 0.12 * smooth(bottomS - 2.4, bottomS, s);
  return r;
}
/** Радиус шарика с фото на глубине s. */
function ballR(s) { return 0.2 + 0.01 * smooth(1.5, 4, s); }

function normalizePalette(p) {
  const out = {};
  for (const id of COLOR_IDS) {
    const src = (p && p[id]) || DEFAULT_PALETTE[id];
    const baseHex = typeof src === 'string' ? src : src.base || DEFAULT_PALETTE[id].base;
    const base = new THREE.Color(baseHex);
    const hsl = {}; base.getHSL(hsl, THREE.SRGBColorSpace);
    const light = src.light ? new THREE.Color(src.light) : new THREE.Color().setHSL(hsl.h, hsl.s, Math.min(0.92, hsl.l + 0.22), THREE.SRGBColorSpace);
    const dark = src.dark ? new THREE.Color(src.dark) : new THREE.Color().setHSL(hsl.h, hsl.s, Math.max(0.06, hsl.l - 0.25), THREE.SRGBColorSpace);
    out[id] = {
      base, light, dark,
      css: '#' + base.getHexString(),
      cssLight: '#' + light.getHexString(),
      cssDark: '#' + dark.getHexString(),
    };
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Canvas-текстуры                                                     */
/* ------------------------------------------------------------------ */

function makeCanvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function canvasTex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function softDotTexture() {
  const c = makeCanvas(64); const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.35, 'rgba(255,255,255,0.75)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return canvasTex(c);
}

function glowTexture() {
  const c = makeCanvas(128); const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.15, 'rgba(255,255,255,0.55)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.12)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return canvasTex(c);
}

function raysTexture() {
  const S = 256; const c = makeCanvas(S); const g = c.getContext('2d');
  g.translate(S / 2, S / 2);
  g.globalCompositeOperation = 'lighter';
  const ray = (len, w, a) => {
    const gr = g.createLinearGradient(0, 0, len, 0);
    gr.addColorStop(0, `rgba(255,255,255,${a})`);
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, -w); g.lineTo(len, 0); g.lineTo(0, w); g.closePath(); g.fill();
  };
  for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * Math.PI / 2); ray(S * 0.5, 1.8, 0.9); g.restore(); }
  for (let i = 0; i < 4; i++) { g.save(); g.rotate(Math.PI / 4 + i * Math.PI / 2); ray(S * 0.3, 2, 0.5); g.restore(); }
  for (let i = 0; i < 16; i++) { g.save(); g.rotate(i * Math.PI / 8 + 0.2); ray(S * 0.18, 1.2, 0.25); g.restore(); }
  return canvasTex(c);
}

function ringTexture() {
  const S = 128; const c = makeCanvas(S); const g = c.getContext('2d');
  const R = S * 0.39;
  const gr = g.createRadialGradient(S / 2, S / 2, R - 14, S / 2, S / 2, R + 14);
  gr.addColorStop(0, 'rgba(255,255,255,0)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  gr.addColorStop(0.5, 'rgba(255,255,255,1)');
  gr.addColorStop(0.56, 'rgba(255,255,255,0.5)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  // искорки на кольце
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const x = S / 2 + Math.cos(a) * R, y = S / 2 + Math.sin(a) * R;
    const sg = g.createRadialGradient(x, y, 0, x, y, 6);
    sg.addColorStop(0, 'rgba(255,255,255,1)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sg; g.fillRect(x - 6, y - 6, 12, 12);
  }
  return canvasTex(c);
}

/** Блик «стекла» поверх фото (аддитивно). */
function glareTexture() {
  const S = 256; const c = makeCanvas(S); const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  g.save();
  g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 1, 0, Math.PI * 2); g.clip();
  // мягкая дуга-полумесяц сверху слева
  g.save();
  g.translate(S * 0.4, S * 0.34); g.rotate(-0.7); g.scale(1, 0.42);
  let gr = g.createRadialGradient(0, 0, 0, 0, 0, S * 0.32);
  gr.addColorStop(0, 'rgba(255,255,255,0.55)');
  gr.addColorStop(0.55, 'rgba(255,255,255,0.18)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, S * 0.32, 0, Math.PI * 2); g.fill();
  g.restore();
  // точечный блик
  gr = g.createRadialGradient(S * 0.3, S * 0.27, 0, S * 0.3, S * 0.27, S * 0.06);
  gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  // кромка стекла
  gr = g.createRadialGradient(S / 2, S / 2, S * 0.4, S / 2, S / 2, S * 0.5);
  gr.addColorStop(0, 'rgba(255,255,255,0)');
  gr.addColorStop(0.85, 'rgba(255,255,255,0.12)');
  gr.addColorStop(1, 'rgba(255,255,255,0.32)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  // отражение снизу справа
  g.save();
  g.translate(S * 0.7, S * 0.76); g.rotate(-0.7); g.scale(1, 0.25);
  gr = g.createRadialGradient(0, 0, 0, 0, 0, S * 0.18);
  gr.addColorStop(0, 'rgba(255,240,220,0.22)'); gr.addColorStop(1, 'rgba(255,240,220,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, S * 0.18, 0, Math.PI * 2); g.fill();
  g.restore();
  g.restore();
  return canvasTex(c);
}

function placeholderCanvas(col, size) {
  const c = makeCanvas(size); const g = c.getContext('2d');
  const gr = g.createRadialGradient(size * 0.38, size * 0.32, size * 0.02, size / 2, size / 2, size * 0.6);
  gr.addColorStop(0, col.cssLight); gr.addColorStop(0.55, col.css); gr.addColorStop(1, col.cssDark);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  // снежинка-узор
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = size * 0.02; g.lineCap = 'round';
  g.translate(size / 2, size / 2);
  for (let i = 0; i < 6; i++) {
    g.rotate(Math.PI / 3);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -size * 0.22);
    g.moveTo(0, -size * 0.13); g.lineTo(size * 0.05, -size * 0.18);
    g.moveTo(0, -size * 0.13); g.lineTo(-size * 0.05, -size * 0.18);
    g.stroke();
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  vignette(g, size, col);
  return c;
}

function vignette(g, size, col) {
  const gr = g.createRadialGradient(size / 2, size / 2, size * 0.3, size / 2, size / 2, size * 0.5);
  const d = col.dark;
  const rgb = `${Math.round(d.r * 255)},${Math.round(d.g * 255)},${Math.round(d.b * 255)}`;
  gr.addColorStop(0, `rgba(${rgb},0)`);
  gr.addColorStop(0.8, `rgba(${rgb},0.28)`);
  gr.addColorStop(1, `rgba(${rgb},0.7)`);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
}

/** Загрузка картинки (URL, ./seed/*.svg, data:URL) → квадратный canvas с виньеткой. */
function loadPhotoCanvas(url, col, size) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!/^data:/i.test(url)) img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      try {
        const c = makeCanvas(size); const g = c.getContext('2d');
        const iw = img.naturalWidth || img.width || 512;
        const ih = img.naturalHeight || img.height || 512;
        const s = Math.max(size / iw, size / ih);
        const dw = iw * s, dh = ih * s;
        g.fillStyle = col.cssDark; g.fillRect(0, 0, size, size);
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
        vignette(g, size, col);
        resolve(c);
      } catch (e) { reject(e); }
    };
    img.onerror = () => reject(new Error('photo load failed: ' + String(url).slice(0, 80)));
    img.src = url;
  });
}

/* ------------------------------------------------------------------ */
/* Геометрии                                                           */
/* ------------------------------------------------------------------ */

/** Сферический сегмент-«окно» вокруг +Z с плоской проекцией UV. */
function capGeometry(radius, theta, wSeg = 36, hSeg = 10) {
  const geo = new THREE.SphereGeometry(radius, wSeg, hSeg, 0, Math.PI * 2, 0, theta);
  geo.rotateX(Math.PI / 2);
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  const a = Math.sin(theta) * radius;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, 0.5 + pos.getX(i) / (2 * a), 0.5 + pos.getY(i) / (2 * a));
  }
  uv.needsUpdate = true;
  return geo;
}

function mergeGeometries(list) {
  const geos = list.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0; for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  let o = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  for (const g of geos) g.dispose();
  for (const g of list) g.dispose();
  return out;
}

/** Колпачок с петелькой (в единицах радиуса шарика, сверху сферы). */
function hatGeometry() {
  const cap = new THREE.CylinderGeometry(0.2, 0.24, 0.2, 72, 3);
  // насечки по боковине колпачка
  const cp = cap.attributes.position, cn = cap.attributes.normal;
  for (let i = 0; i < cp.count; i++) {
    if (Math.abs(cn.getY(i)) > 0.5) continue;
    const x = cp.getX(i), z = cp.getZ(i), a = Math.atan2(z, x);
    const k = 1 + 0.045 * Math.max(0, Math.cos(a * 36));
    cp.setX(i, x * k); cp.setZ(i, z * k);
  }
  cap.computeVertexNormals();
  cap.translate(0, 1.02, 0);
  const rim = new THREE.TorusGeometry(0.235, 0.03, 8, 24);
  rim.rotateX(Math.PI / 2); rim.translate(0, 0.93, 0);
  const loop = new THREE.TorusGeometry(0.085, 0.022, 8, 18);
  loop.translate(0, 1.2, 0);
  return mergeGeometries([cap, rim, loop]);
}

/* ------------------------------------------------------------------ */
/* Шейдеры точек                                                       */
/* ------------------------------------------------------------------ */

const GLOW_VS = /* glsl */`
attribute vec3 aColor; attribute float aSize; attribute float aPhase; attribute float aSpeed;
uniform float uTime; uniform float uScale; uniform float uMin;
varying vec3 vColor; varying float vI;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float tw = 0.5 + 0.5 * sin(uTime * aSpeed + aPhase);
  tw = mix(uMin, 1.0, tw * tw);
  vI = tw; vColor = aColor;
  gl_PointSize = clamp(aSize * uScale / -mv.z * (0.75 + 0.25 * tw), 0.0, 160.0);
  gl_Position = projectionMatrix * mv;
}`;
const GLOW_FS = /* glsl */`
uniform float uOpacity; uniform float uCore;
varying vec3 vColor; varying float vI;
void main(){
  vec2 p = gl_PointCoord - 0.5; float d = length(p) * 2.0;
  if (d > 1.0) discard;
  float core = exp(-d * d * 22.0) * uCore;
  float glow = exp(-d * d * 5.0) * 0.38;
  float a = (core + glow) * (1.0 - d);
  gl_FragColor = vec4(vColor * a * vI * uOpacity, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const FX_VS = /* glsl */`
attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
uniform float uScale;
varying vec3 vColor; varying float vA;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vColor = aColor; vA = aAlpha;
  gl_PointSize = clamp(aSize * uScale / -mv.z, 0.0, 200.0);
  gl_Position = projectionMatrix * mv;
}`;
const FX_FS = /* glsl */`
varying vec3 vColor; varying float vA;
void main(){
  vec2 p = gl_PointCoord - 0.5; float d = length(p) * 2.0;
  if (d > 1.0 || vA <= 0.001) discard;
  float star = max(0.0, 1.0 - abs(p.x) * 14.0) * max(0.0, 1.0 - abs(p.y) * 2.2)
             + max(0.0, 1.0 - abs(p.y) * 14.0) * max(0.0, 1.0 - abs(p.x) * 2.2);
  float a = exp(-d * d * 14.0) + exp(-d * d * 3.5) * 0.35 + star * 0.6;
  gl_FragColor = vec4(vColor * a * vA, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const SNOW_VS = /* glsl */`
attribute float aSize; attribute float aPhase; attribute float aSpeed;
uniform float uTime; uniform float uScale; uniform float uHeight; uniform float uFloor;
varying float vA; varying float vBlur;
void main(){
  vec3 p = position;
  p.y = uFloor + mod(position.y - uFloor - uTime * aSpeed, uHeight);
  p.x += sin(uTime * 0.31 * (0.6 + aSpeed) + aPhase) * 0.55;
  p.z += cos(uTime * 0.23 * (0.6 + aSpeed) + aPhase * 1.7) * 0.45;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float h = (p.y - uFloor) / uHeight;
  vA = smoothstep(0.0, 0.08, h) * (1.0 - smoothstep(0.82, 1.0, h));
  vBlur = 1.0 - smoothstep(1.2, 4.0, -mv.z);
  vA *= smoothstep(0.25, 0.9, -mv.z) * (1.0 - vBlur * 0.6);
  gl_PointSize = clamp(aSize * uScale / -mv.z * (1.0 + vBlur * 1.4), 0.0, 48.0);
  gl_Position = projectionMatrix * mv;
}`;
const SNOW_FS = /* glsl */`
uniform sampler2D uMap; uniform float uOpacity;
varying float vA; varying float vBlur;
void main(){
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float soft = mix(0.55, 0.95, vBlur);
  float a = (1.0 - smoothstep(1.0 - soft, 1.0, d)) * vA * uOpacity;
  a *= mix(1.0, 0.75 + 0.25 * smoothstep(0.55, 0.9, d), vBlur);
  if (a < 0.01) discard;
  gl_FragColor = vec4(vec3(0.85, 0.9, 1.0) * 1.15, a);
}`;

/* ------------------------------------------------------------------ */
/* Реализм: хвоя, микрорельеф, окружение, фон                         */
/* ------------------------------------------------------------------ */

/** Ветка-«перо»: выпуклый стержень вдоль +X (длина 1), от него симметрично частые толстые лопасти-иголки, отогнутые вниз
 *  (лицевая сторона пера выпуклая), с ребром сверху и глубокими бороздками между соседними лопастями.
 *  Кончик сужается и загибается вниз. Цвета — в вершинах: тень у основания и в бороздках, светлые гребни. */
function branchGeometry(NL = 13, SEGS = 3) {
  const pos = [], col = [], idx = [];
  const cDeep = new THREE.Color(0x123f1e), cMid = new THREE.Color(0x2e8b3a), cTip = new THREE.Color(0x4fae4c), cUnder = new THREE.Color(0x0b2e14);
  const tmp = new THREE.Color();
  const Y = new THREE.Vector3(0, 1, 0), DN = new THREE.Vector3(0, -1, 0);
  const c = new THREE.Vector3(), dv = new THREE.Vector3(), l = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Vector3();
  const rachis = (t, o) => o.set(t, -0.16 * t * t - 0.14 * Math.pow(t, 5), 0);
  const tang = (t, o) => o.set(1, -0.32 * t - 0.7 * Math.pow(t, 4), 0).normalize();
  const push = (p, cc) => { pos.push(p.x, p.y, p.z); col.push(cc.r, cc.g, cc.b); };
  // лопасть: «крыша» (ребро сверху) + плоская изнанка; изгиб вниз по длине
  const leaf = (A, a, len, w0, shade) => {
    const rings = [];
    for (let k = 0; k <= SEGS; k++) {
      const v = k / SEGS;
      c.copy(A).addScaledVector(a, len * v).addScaledVector(DN, len * 0.2 * v * v);
      dv.copy(a).addScaledVector(DN, 0.4 * v).normalize();
      l.crossVectors(dv, Y); if (l.lengthSq() < 1e-6) l.set(0, 0, 1); l.normalize();
      n.crossVectors(l, dv).normalize(); if (n.y < 0) { n.negate(); l.negate(); }
      const w = w0 * Math.pow(Math.max(0, 1 - v), 0.6) * (0.85 + 0.15 * Math.sin(Math.PI * Math.min(1, v * 2)));
      const h = w * 0.85;
      rings.push({ L: c.clone().addScaledVector(l, -w), R: c.clone().addScaledVector(l, w), T: c.clone().addScaledVector(n, h), B: c.clone().addScaledVector(n, -h * 0.25), v });
    }
    for (const [e0, e1, under] of [['L', 'T', 0], ['T', 'R', 0], ['R', 'B', 1], ['B', 'L', 1]]) {
      const base = pos.length / 3;
      for (const r of rings) {
        for (const e of [e0, e1]) {
          if (under) tmp.copy(cUnder).multiplyScalar(0.6 + 0.5 * r.v);
          else {
            const t = r.v;
            if (t < 0.45) tmp.copy(cDeep).lerp(cMid, smooth(0, 0.45, t)); else tmp.copy(cMid).lerp(cTip, smooth(0.45, 1, t));
            tmp.multiplyScalar((e === 'T' ? 0.95 : 0.3) * shade);   // гребень светлый, бороздка тёмная
          }
          push(r[e], tmp);
        }
      }
      for (let k = 0; k < SEGS; k++) { const i0 = base + k * 2, i1 = i0 + 2; idx.push(i0, i0 + 1, i1, i0 + 1, i1 + 1, i1); }
    }
  };
  const A = new THREE.Vector3(), T0 = new THREE.Vector3(), a = new THREE.Vector3();
  for (let i = 0; i < NL; i++) {
    const t0 = 0.04 + (i / (NL - 1)) * 0.84;
    rachis(t0, A); tang(t0, T0);
    const env = Math.pow(Math.sin(Math.PI * (0.22 + 0.7 * t0)), 0.7);
    const len = 0.3 * env + 0.06;
    const shade = 0.32 + 0.68 * smooth(0, 0.6, t0);   // у основания пера — глубокая тень (AO)
    for (const side of [-1, 1]) {
      const al = 1.12 - 0.3 * t0, be = 0.3;
      q.set(0, 0, side);
      a.copy(T0).multiplyScalar(Math.cos(al)).addScaledVector(q, Math.sin(al) * Math.cos(be)).addScaledVector(DN, Math.sin(al) * Math.sin(be)).normalize();
      A.y += 0.012;
      leaf(A, a, len, len * 0.5, shade);
      A.y -= 0.012;
    }
  }
  rachis(0.86, A); tang(0.93, T0);
  leaf(A, T0, 0.2, 0.045, 1.05);
  // выпуклый стержень-«хребет» пера (полутруба)
  {
    const NS = 8, NC = 5;
    const base = pos.length / 3;
    for (let k = 0; k <= NS; k++) {
      const t = (k / NS) * 0.92; rachis(t, A);
      const w = 0.04 * (1 - t * 0.6), h = 0.035 * (1 - t * 0.5);
      for (let j = 0; j <= NC; j++) {
        const ang = Math.PI * (j / NC);
        q.set(A.x, A.y + Math.sin(ang) * h, A.z + Math.cos(ang) * w);
        tmp.copy(cMid).lerp(cTip, t * 0.6).multiplyScalar(0.5 + 0.6 * Math.sin(ang));
        push(q, tmp);
      }
    }
    for (let k = 0; k < NS; k++) for (let j = 0; j < NC; j++) {
      const a0 = base + k * (NC + 1) + j, b0 = a0 + NC + 1;
      idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** Объёмная пятиконечная звезда с гранями: каждый луч — два ската к ребру (спереди и сзади). */
function starGeometry(Ro = 1, Ri = 0.43, DZ = 0.36) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 === 0 ? Ro : Ri;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  const pos = [];
  for (let i = 0; i < 10; i++) {
    const p0 = pts[i], p1 = pts[(i + 1) % 10];
    pos.push(0, 0, DZ, p0[0], p0[1], 0, p1[0], p1[1], 0);
    pos.push(0, 0, -DZ, p1[0], p1[1], 0, p0[0], p0[1], 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Микроцарапины/неровность для шариков (канал G = шероховатость). */
function scratchTexture() {
  const S = 512; const c = makeCanvas(S); const g = c.getContext('2d');
  g.fillStyle = 'rgb(150,150,150)'; g.fillRect(0, 0, S, S);
  const rnd = mulberry32(4242);
  for (let i = 0; i < 9000; i++) {
    const v = 130 + Math.floor(rnd() * 50);
    g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  g.lineCap = 'round';
  for (let i = 0; i < 140; i++) {
    const x = rnd() * S, y = rnd() * S, l = 10 + rnd() * 60, a = rnd() * Math.PI * 2;
    g.strokeStyle = `rgba(255,255,255,${0.25 + rnd() * 0.45})`; g.lineWidth = 0.5 + rnd() * 0.9;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.3) * l * 0.5, y + Math.sin(a + 0.3) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  const t = canvasTex(c, false);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Маска «френеля» для стекла над фото: в центре слабее, к краю сильнее. */
function fresnelTexture() {
  const S = 256; const c = makeCanvas(S); const g = c.getContext('2d');
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgb(14,14,14)'); gr.addColorStop(0.6, 'rgb(40,40,40)'); gr.addColorStop(0.88, 'rgb(170,170,170)'); gr.addColorStop(1, 'rgb(255,255,255)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  return canvasTex(c);
}

/** Окружение для отражений: тёмная ночь, тёплые огни гирлянды, окна, лунный свет. */
function nightEnvScene() {
  const s = new THREE.Scene();
  const geo = new THREE.SphereGeometry(30, 32, 16);
  const col = new Float32Array(geo.attributes.position.count * 3);
  for (let i = 0; i < geo.attributes.position.count; i++) {
    const y = geo.attributes.position.getY(i) / 30;
    const top = [0.13, 0.16, 0.3], hor = [0.24, 0.21, 0.22], bot = [0.04, 0.04, 0.05];
    const t = y > 0 ? y : -y, a = y > 0 ? top : bot;
    for (let k = 0; k < 3; k++) col[i * 3 + k] = lerp(hor[k], a[k], Math.pow(t, 0.6));
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  s.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true })));
  const rnd = mulberry32(7);
  const dot = new THREE.SphereGeometry(0.22, 8, 6);
  for (let i = 0; i < 70; i++) {
    const a = rnd() * Math.PI * 2, r = 10 + rnd() * 8, y = -4 + rnd() * 10;
    const k = 0.5 + rnd() * 0.7;
    const m = new THREE.Mesh(dot, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0 * k, 0.62 * k, 0.3 * k) }));
    m.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    s.add(m);
  }
  const plane = new THREE.PlaneGeometry(1, 1);
  const panel = (x, y, z, w, h, c) => {
    const m = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.scale.set(w, h, 1); m.lookAt(0, 0, 0); s.add(m);
  };
  const soft = new THREE.SphereGeometry(1, 16, 12);
  const blob = (x, y, z, r, c) => { const m = new THREE.Mesh(soft, new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, y, z); m.scale.setScalar(r); s.add(m); };
  blob(-10, 13, -9, 5, new THREE.Color(0.55, 0.7, 1.05));   // лунный свет
  blob(12, 8, 12, 4.5, new THREE.Color(1.15, 0.9, 0.65));     // тёплый ключ
  blob(-14, 2, 10, 3, new THREE.Color(1.2, 0.8, 0.5));
  for (let i = 0; i < 6; i++) {   // мягкие тёплые отсветы по кругу — блик есть с любой стороны
    const a2 = (i / 6) * Math.PI * 2 + 0.4;
    blob(Math.cos(a2) * 16, 3 + (i % 2) * 4, Math.sin(a2) * 16, 2.2, new THREE.Color(0.95, 0.72, 0.5));
  }
  void panel;
  return s;
}

const BG_VS = /* glsl */`
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`;
const BG_FS = /* glsl */`
uniform sampler2D uTex; uniform vec2 uSize; uniform vec2 uCenter; uniform float uOpacity; uniform float uGain; uniform float uTile;
varying vec2 vUv;
void main(){
  vec2 uv = (vUv - 0.5) * uSize + uCenter;
  if (uTile > 0.5) uv.y = fract(uv.y);
  else if (uv.y < 0.0 || uv.y > 1.0) discard;
  vec4 c = texture2D(uTex, uv);
  gl_FragColor = vec4(c.rgb * uGain, c.a * uOpacity);
}`;

const FINISH_SHADER = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uGrain: { value: 0.03 }, uVig: { value: 0.42 } },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
uniform sampler2D tDiffuse; uniform float uTime; uniform float uGrain; uniform float uVig;
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec4 c = texture2D(tDiffuse, vUv);
  vec2 p = vUv - 0.5;
  float v = smoothstep(0.95, 0.25, length(p * vec2(1.0, 1.2)));
  c.rgb *= mix(1.0 - uVig, 1.0, v);
  c.rgb *= 1.0 - 0.28 * smoothstep(0.8, 1.0, vUv.y) - 0.22 * smoothstep(0.22, 0.0, vUv.y);
  float n = hash(vUv * 1024.0 + fract(uTime * 7.13) * 91.7);
  c.rgb += (n - 0.5) * uGrain;
  gl_FragColor = c;
}`,
};

/* ------------------------------------------------------------------ */
/* Главная функция                                                     */
/* ------------------------------------------------------------------ */

export async function createTreeScene(container, opts = {}) {
  const maxBalls = Math.max(1, Math.min(3000, opts.maxBalls | 0 || 1000));
  const reducedMotion = !!opts.reducedMotion;
  const PAL = normalizePalette(opts.palette);

  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const isMobile = coarse || Math.min(innerWidth, innerHeight) < 600;
  const PHOTO_SIZE = isMobile ? 192 : 256;
  const MAX_LOADS = 6;
  // пресеты качества: high — ноутбук/десктоп, low — телефон или слабая видеокарта
  const QUALITY = {
    high: { dpr: 1.5, msaa: 0, fxaa: true, bloomScale: 0.5, lobeSeg: 8, rings: 12, lamps: true, grain: 0.022 },
    low: { dpr: 1.25, msaa: 0, fxaa: true, bloomScale: 0.4, lobeSeg: 5, rings: 8, lamps: false, grain: 0.016 },
  };
  let qName = opts.quality === 'low' || opts.quality === 'high' ? opts.quality : (isMobile ? 'low' : 'high');
  let Q = QUALITY[qName];

  /* ---------- renderer ---------- */
  const renderer = new THREE.WebGLRenderer({ alpha: false, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.setClearColor(0x060b20, 1);
  const dprFor = () => Math.min(window.devicePixelRatio || 1, Q.dpr);
  renderer.setPixelRatio(dprFor());
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%', touchAction: 'none', outline: 'none' });
  canvas.setAttribute('aria-label', 'Новогодняя ёлка с шариками: листайте вверх-вниз, крутите в стороны, нажимайте на шарики');
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 80);

  /* ---------- постобработка: bloom, ACES, виньетка, зерно, сглаживание ---------- */
  const composer = new EffectComposer(renderer);
  const setMsaa = (n) => { for (const rt of [composer.renderTarget1, composer.renderTarget2]) { if (rt.samples !== n) { rt.samples = n; rt.dispose(); } } };
  setMsaa(Q.msaa);
  const bgScene = new THREE.Scene();
  const bgCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  composer.addPass(new RenderPass(bgScene, bgCam));
  const mainPass = new RenderPass(scene, camera);
  mainPass.clear = false; mainPass.clearDepth = true;
  composer.addPass(mainPass);
  const fgScene = new THREE.Scene();      // передний план (боке-снег) поверх ёлки
  const fgPass = new RenderPass(fgScene, bgCam);
  fgPass.clear = false;
  composer.addPass(fgPass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.45, 1.25);
  const bloomSetSize = bloom.setSize.bind(bloom);
  bloom.setSize = (w, h) => bloomSetSize(Math.max(2, Math.round(w * Q.bloomScale)), Math.max(2, Math.round(h * Q.bloomScale)));
  // анти-«светлячки»: одиночные яркие пиксели бликов не должны давать квадратики в bloom
  bloom.materialHighPassFilter.fragmentShader = bloom.materialHighPassFilter.fragmentShader.replace(
    'vec4 texel = texture2D( tDiffuse, vUv );',
    `vec2 px = vec2(abs(dFdx(vUv.x)), abs(dFdy(vUv.y)));
      vec4 texel = (min(texture2D( tDiffuse, vUv ), 3.0) * 2.0
        + min(texture2D( tDiffuse, vUv + vec2(px.x, 0.0) ), 3.0) + min(texture2D( tDiffuse, vUv - vec2(px.x, 0.0) ), 3.0)
        + min(texture2D( tDiffuse, vUv + vec2(0.0, px.y) ), 3.0) + min(texture2D( tDiffuse, vUv - vec2(0.0, px.y) ), 3.0)) / 6.0;`);
  bloom.materialHighPassFilter.needsUpdate = true;
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const fxaa = new ShaderPass(FXAAShader);
  fxaa.enabled = Q.fxaa;
  composer.addPass(fxaa);
  const finish = new ShaderPass(FINISH_SHADER);
  finish.uniforms.uGrain.value = Q.grain;
  composer.addPass(finish);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = nightEnvScene();
  const envTex = pmrem.fromScene(envScene, 0.02).texture;
  envScene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  scene.fog = new THREE.FogExp2(0x0b1433, 0.022);

  const disposables = [];
  const track = (x) => { disposables.push(x); return x; };

  const T_SOFT = track(softDotTexture());
  const T_GLOW = track(glowTexture());
  const T_RAYS = track(raysTexture());
  const T_RING = track(ringTexture());
  const T_GLARE = track(glareTexture());

  /* ---------- свет (едет вместе с камерой) ---------- */
  scene.add(new THREE.HemisphereLight(0xe8f0e0, 0x0a1408, 0.4));
  const lightRig = new THREE.Group(); scene.add(lightRig);
  const key = new THREE.DirectionalLight(0xfff0dc, 3.8); key.position.set(3, 9, 8); lightRig.add(key); lightRig.add(key.target);
  const rim = new THREE.DirectionalLight(0xfff1de, 2.0); rim.position.set(-6, 5, -7); lightRig.add(rim); lightRig.add(rim.target);
  const rim2 = new THREE.DirectionalLight(0xe6eeff, 0.9); rim2.position.set(7, 3, -6); lightRig.add(rim2); lightRig.add(rim2.target);
  const innerGlow = new THREE.PointLight(0xffb060, 1.2, 5.5, 1.6); innerGlow.position.set(0, -1.2, 0); lightRig.add(innerGlow);
  const innerGlow2 = new THREE.PointLight(0xffb060, 0.8, 4.5, 1.6); innerGlow2.position.set(0, 1.4, 0); lightRig.add(innerGlow2);
  const starLight = new THREE.PointLight(0xffc266, 8, 4.5, 1.8); starLight.position.set(0, STAR_Y, 0.2); scene.add(starLight);
  // тёплые «гирляндные» огни у лицевой стороны кроны — подсвечивают ближайшие ветки и шарики
  const lamps = [];
  if (Q.lamps) {
    for (const [x, y] of [[-1.1, 0.7], [1.0, -0.4], [-0.2, -1.5]]) {
      const l = new THREE.PointLight(0xffc27a, 1.2, 3.2, 2);
      l.userData.x = x; l.userData.y = y; l.userData.ph = Math.random() * 6;
      lightRig.add(l); lamps.push(l);
    }
  }

  const world = new THREE.Group(); scene.add(world);

  /* ---------- фон в WebGL: слои неба и города с параллаксом ---------- */
  const bgLayers = [];
  const bgGeo = track(new THREE.PlaneGeometry(2, 2));
  function addBgLayer(img, cfg, order) {
    const iw = img.naturalWidth || img.width || 1920, ih = img.naturalHeight || img.height || 1080;
    const W = Math.min(2048, Math.max(1024, iw)), H = Math.round(W * ih / iw);
    const c = makeCanvas(W, H);
    c.getContext('2d').drawImage(img, 0, 0, W, H);
    const tex = track(canvasTex(c));
    tex.wrapS = THREE.MirroredRepeatWrapping;
    if (cfg.kind === 'front') tex.wrapT = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    const mat = track(new THREE.ShaderMaterial({
      vertexShader: BG_VS, fragmentShader: BG_FS,
      uniforms: { uTex: { value: tex }, uSize: { value: new THREE.Vector2(1, 1) }, uCenter: { value: new THREE.Vector2(0.5, 0.5) }, uOpacity: { value: (cfg.opacity ?? 1) * (cfg.kind === 'front' ? 0.15 : 1) }, uGain: { value: cfg.gain ?? (cfg.kind === 'front' ? 1 : 1.15) }, uTile: { value: cfg.kind === 'front' ? 1 : 0 } },
      depthTest: false, depthWrite: false, transparent: true, fog: false,
    }));
    const m = new THREE.Mesh(bgGeo, mat);
    m.frustumCulled = false; m.renderOrder = order;
    (cfg.kind === 'front' ? fgScene : bgScene).add(m);
    const par = cfg.parallax ?? (cfg.depth != null ? cfg.depth * 0.3 : cfg.kind === 'city' ? 0.08 : cfg.kind === 'front' ? 0.18 : 0.025);
    bgLayers.push({ mesh: m, mat, aspect: W / H, kind: cfg.kind || 'sky', parallax: par, zoom: cfg.zoom ?? (cfg.kind === 'city' ? 1.05 : cfg.kind === 'front' ? 1 : 1.3) });
  }
  function loadImage(src) {
    return new Promise((res, rej) => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = rej; im.src = src; });
  }
  async function loadBackground() {
    const base = opts.assetsBase || './assets/';
    let layers = null;
    try {
      const r = await fetch(base + 'bg-layers.json', { cache: 'no-cache' });
      if (r.ok) { const j = await r.json(); layers = Array.isArray(j) ? j : j.layers; }
    } catch (e) { /* нет описания слоёв — берём небо по умолчанию */ }
    if (!Array.isArray(layers) || !layers.length) layers = [{ src: 'bg-sky.svg', kind: 'sky' }];
    let order = 0;
    for (const L of layers) {
      const src = L.src || L.url || L.file;
      if (!src) continue;
      try {
        // относительные пути художника («assets/bg-sky.webp») — файл ищем в папке ассетов
        const img = await loadImage(/^(https?:|data:|\/)/.test(src) ? src : base + src.split('/').pop());
        if (disposed) return;
        const kind = L.kind || L.type || (L.anchor === 'bottom' || /city|town|gorod/i.test(src) ? 'city' : (L.anchor === 'center' && L.alpha) || /front|snow/i.test(src) ? 'front' : 'sky');
        addBgLayer(img, { ...L, kind }, order++);
      } catch (e) { /* слой не загрузился — пропускаем */ }
    }
  }
  function updateBackground() {
    if (!bgLayers.length) return;
    const sa = view.aspect;
    // 0 — верх ёлки, 1 — у основания (город поднимается снизу)
    const nearBottom = smooth(visHAt(camY) * 1.6, 0, camY - yBottomLimit);
    const prog = progressOf(camY);
    const single = bgLayers.filter((l) => l.kind !== 'front').length === 1;
    for (const L of bgLayers) {
      const Hd = Math.max(1, sa / L.aspect) * L.zoom;
      const Wd = Hd * L.aspect / sa;
      const sx = 1 / Wd, sy = 1 / Hd;
      const cx = 0.5 + (az * L.parallax) / Math.PI;
      let cy;
      if (L.kind === 'front') cy = 0.5 + time * 0.012 + camY * 0.05;   // боке-снег медленно плывёт вниз
      else if (L.kind === 'city') cy = sy / 2 + (1 - nearBottom) * 1.05;
      else if (single) cy = lerp(1 - sy / 2 - prog * 0.04, sy / 2, nearBottom);   // одна картинка: небо сверху, город внизу кадра у основания
      else cy = 1 - sy / 2 - prog * 0.03 * (1 - sy);
      L.mat.uniforms.uSize.value.set(sx, sy);
      L.mat.uniforms.uCenter.value.set(cx, cy);
    }
  }

  /* ---------- общие материалы и геометрии кроны ---------- */
  const branchGeo = track(isMobile ? branchGeometry(9, 3) : branchGeometry(11, 3));
  // хвоя: «пластилиновый» матовый материал с лёгким sheen на гребнях
  const branchMat = track(new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.62, metalness: 0, sheen: 0.12, sheenRoughness: 0.5, sheenColor: new THREE.Color(0x5cbf55),
  }));
  const coreMat = track(new THREE.MeshStandardMaterial({ color: 0x0a2a12, roughness: 1 }));
  // золотой декор: матовые и сатиновые шары с колпачками, гранёные звёздочки
  const goldMatte = track(new THREE.MeshPhysicalMaterial({ color: GOLD, metalness: 1, roughness: 0.44, envMap: envTex, envMapIntensity: 1.5 }));
  const goldSatin = track(new THREE.MeshPhysicalMaterial({ color: GOLD, metalness: 1, roughness: 0.32, envMap: envTex, envMapIntensity: 1.7, clearcoat: 0.3, clearcoatRoughness: 0.4 }));
  const goldStarMat = track(new THREE.MeshPhysicalMaterial({ color: GOLD, metalness: 1, roughness: 0.36, envMap: envTex, envMapIntensity: 1.7, flatShading: true }));
  const goldBallGeo = track(mergeGeometries([new THREE.SphereGeometry(1, isMobile ? 18 : 24, isMobile ? 12 : 16), hatGeometry()]));
  const goldStarGeo = track(starGeometry(1, 0.43, 0.34));

  /* ---------- шейдерные точки (ореолы) ---------- */
  const glowMats = [];
  function makeGlowMaterial(uMin, uCore) {
    const m = track(additive(new THREE.ShaderMaterial({
      vertexShader: GLOW_VS, fragmentShader: GLOW_FS,
      uniforms: { uTime: { value: 0 }, uScale: { value: 500 }, uMin: { value: uMin }, uOpacity: { value: 1 }, uCore: { value: uCore } },
    })));
    glowMats.push(m);
    return m;
  }
  const fairyMat = makeGlowMaterial(0.0, 1.4);
  fairyMat.uniforms.uOpacity.value = 1.0;
  const glintMat = makeGlowMaterial(0.0, 1.6);

  function glowPoints(capacity, mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(capacity * 3), 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(capacity * 3), 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(capacity), 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(capacity), 1));
    g.setAttribute('aSpeed', new THREE.BufferAttribute(new Float32Array(capacity), 1));
    g.setDrawRange(0, 0);
    track(g);
    const p = new THREE.Points(g, mat);
    p.frustumCulled = false;
    p.renderOrder = 10;
    p.userData.capacity = capacity;
    return p;
  }
  function fillGlow(p, list) {
    const g = p.geometry, n = Math.min(list.length, p.userData.capacity);
    const P = g.attributes.position.array, C = g.attributes.aColor.array, S = g.attributes.aSize.array;
    const PH = g.attributes.aPhase.array, SP = g.attributes.aSpeed.array;
    for (let i = 0; i < n; i++) {
      const q = list[i];
      P[i * 3] = q.x; P[i * 3 + 1] = q.y; P[i * 3 + 2] = q.z;
      C[i * 3] = q.c[0]; C[i * 3 + 1] = q.c[1]; C[i * 3 + 2] = q.c[2];
      S[i] = q.size; PH[i] = q.phase; SP[i] = q.speed;
    }
    for (const k of ['position', 'aColor', 'aSize', 'aPhase', 'aSpeed']) g.attributes[k].needsUpdate = true;
    g.setDrawRange(0, n);
  }

  /* ---------- шарики: группы по цветам ---------- */
  const ballGeo = track(new THREE.SphereGeometry(1, isMobile ? 28 : 40, isMobile ? 20 : 28));
  const photoGeo = track(capGeometry(1.004, CAP_THETA, isMobile ? 28 : 40, 10));
  const glassGeo = track(capGeometry(1.016, CAP_THETA + 0.02, isMobile ? 28 : 40, 8));
  const ringGeo = track(new THREE.TorusGeometry(Math.sin(CAP_THETA) * 1.005, 0.05, 10, isMobile ? 40 : 56));
  ringGeo.translate(0, 0, Math.cos(CAP_THETA) * 1.005);
  const hatGeo = track(hatGeometry());
  const T_SCRATCH = track(scratchTexture());
  const T_FRESNEL = track(fresnelTexture());
  const hatMatBase = new THREE.MeshPhysicalMaterial({ color: 0xd9b36a, metalness: 1, roughness: 0.3, roughnessMap: T_SCRATCH, envMap: envTex, envMapIntensity: 1.4 });
  // стекло над фото: отражение окружения (сильнее к краю) + блик
  const glassMatBase = additive(new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 1, roughness: 0.06, map: T_FRESNEL, envMap: envTex, envMapIntensity: 0.45,
    emissive: 0xffffff, emissiveMap: T_GLARE, emissiveIntensity: 0.5, fog: false,
  }));

  const groups = {};
  for (const id of COLOR_IDS) {
    const look = BALL_LOOK[id];
    const col = PAL[id];
    const sphereMat = track(new THREE.MeshPhysicalMaterial({
      color: col.base, metalness: look.metalness, roughness: look.roughness,
      clearcoat: look.clearcoat, clearcoatRoughness: look.clearcoatRoughness,
      iridescence: look.iridescence, iridescenceIOR: 1.35, iridescenceThicknessRange: [180, 520],
      envMap: envTex, envMapIntensity: look.env,
      roughnessMap: T_SCRATCH, clearcoatRoughnessMap: T_SCRATCH,
    }));
    // «сатиновый» вариант — матовая фактура с мягким блеском
    const satinMat = track(new THREE.MeshPhysicalMaterial({
      color: col.base.clone().multiplyScalar(0.92), metalness: look.metalness * 0.6, roughness: 0.48, roughnessMap: T_SCRATCH,
      sheen: 1, sheenRoughness: 0.45, sheenColor: col.light, clearcoat: 0.15, clearcoatRoughness: 0.5,
      envMap: envTex, envMapIntensity: look.env * 0.8,
    }));
    const ringMat = track(new THREE.MeshPhysicalMaterial({
      color: id === 'gold' ? 0xf4efe6 : 0xe7c06c, metalness: 1, roughness: 0.18, roughnessMap: T_SCRATCH, envMap: envTex, envMapIntensity: 1.6,
    }));
    const hm = track(hatMatBase.clone());
    const gm = track(glassMatBase.clone());
    const mk = (geo, mat, order = 0) => {
      const im = new THREE.InstancedMesh(geo, mat, maxBalls + 8);
      im.count = 0; im.frustumCulled = false; im.renderOrder = order;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      world.add(im);
      return im;
    };
    groups[id] = {
      id, col, sphereMat, satinMat, ringMat, hatMat: hm, glassMat: gm,
      sphere: mk(ballGeo, sphereMat), satin: mk(ballGeo, satinMat), ring: mk(ringGeo, ringMat), hat: mk(hatGeo, hm), glass: mk(glassGeo, gm, 5),
      list: [],
      placeholder: track(canvasTex(placeholderCanvas(col, 128))),
      dim: 1, dimTarget: 1, _dirtyDim: false,
    };
  }
  hatMatBase.dispose();
  glassMatBase.dispose();

  const threadGeo = track(new THREE.BufferGeometry());
  threadGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((maxBalls + 8) * 6), 3).setUsage(THREE.DynamicDrawUsage));
  threadGeo.setDrawRange(0, 0);
  const threadMat = track(new THREE.LineBasicMaterial({ color: 0xcaa765, transparent: true, opacity: 0.75 }));
  const threads = new THREE.LineSegments(threadGeo, threadMat);
  threads.frustumCulled = false;
  world.add(threads);

  const focusGlowMat = track(additive(new THREE.SpriteMaterial({ map: T_GLOW, color: 0xffd38a, opacity: 0 })));
  const focusGlow = new THREE.Sprite(focusGlowMat); focusGlow.renderOrder = 12; focusGlow.visible = false;
  world.add(focusGlow);
  // «мой» шарик: тонкий мерцающий золотой ободок вплотную к шару (светится через bloom), без плоских дисков
  const mineGeo = track(new THREE.TorusGeometry(1.05, 0.035, 10, 72));
  const mineMatBase = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.2, 0.55), fog: false });

  /* ---------- звезда ---------- */
  const star = new THREE.Group();
  star.position.set(0, STAR_Y, 0);
  world.add(star);
  let starMesh, starHalo, starRays, starRays2;
  {
    // Матовое/сатиновое золото, гранёная объёмная звезда на короткой пике прямо на макушке.
    const starMat = track(new THREE.MeshPhysicalMaterial({
      color: GOLD, metalness: 1, roughness: 0.36, envMap: envTex, envMapIntensity: 1.8, flatShading: true,
      emissive: 0x3a2508, emissiveIntensity: 0.15,
    }));
    starMesh = new THREE.Group();
    starMesh.add(new THREE.Mesh(track(starGeometry(0.35, 0.15, 0.115)), starMat));
    star.add(starMesh);
    const stub = track(new THREE.CylinderGeometry(0.03, 0.05, 0.16, 16));
    stub.translate(0, -0.28, 0);
    star.add(new THREE.Mesh(stub, goldSatin));
    starHalo = new THREE.Sprite(track(additive(new THREE.SpriteMaterial({ map: T_GLOW, color: 0xffd08a, opacity: 0 }))));
    starHalo.visible = false; star.add(starHalo);
    const rm = track(additive(new THREE.SpriteMaterial({ map: T_RAYS, color: 0xffe2a8, opacity: 0 })));
    starRays = new THREE.Sprite(rm); starRays.visible = false; star.add(starRays);
    starRays2 = new THREE.Sprite(rm); starRays2.visible = false; star.add(starRays2);
  }

  /* ---------- снег (окно вокруг камеры) ---------- */
  let snowMat;
  {
    const N = isMobile ? 700 : 1300;
    const rnd = mulberry32(5);
    const p = [], s = [], ph = [], sp = [];
    for (let i = 0; i < N; i++) {
      const r = 1.5 + Math.sqrt(rnd()) * 11, th = rnd() * Math.PI * 2;
      p.push(Math.cos(th) * r, rnd() * 18, Math.sin(th) * r);
      s.push(0.035 + rnd() * rnd() * 0.09);
      ph.push(rnd() * Math.PI * 2);
      sp.push(0.25 + rnd() * 0.45);
    }
    const g = track(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(s, 1));
    g.setAttribute('aPhase', new THREE.Float32BufferAttribute(ph, 1));
    g.setAttribute('aSpeed', new THREE.Float32BufferAttribute(sp, 1));
    snowMat = track(new THREE.ShaderMaterial({
      vertexShader: SNOW_VS, fragmentShader: SNOW_FS,
      uniforms: { uTime: { value: 0 }, uScale: { value: 500 }, uHeight: { value: 18 }, uFloor: { value: -9 }, uMap: { value: T_SOFT }, uOpacity: { value: 0.85 } },
      transparent: true, depthWrite: false,
    }));
    const pts = new THREE.Points(g, snowMat);
    pts.frustumCulled = false;
    pts.renderOrder = 30;
    scene.add(pts);
  }

  /* ---------- эффекты: хвост и искры ---------- */
  const FX_CAP = 360;
  const fx = { list: [] };
  {
    const g = track(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FX_CAP * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(FX_CAP * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(FX_CAP), 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(FX_CAP), 1).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    fx.geo = g;
    fx.mat = track(additive(new THREE.ShaderMaterial({ vertexShader: FX_VS, fragmentShader: FX_FS, uniforms: { uScale: { value: 500 } } })));
    fx.pts = new THREE.Points(g, fx.mat); fx.pts.frustumCulled = false; fx.pts.renderOrder = 40;
    scene.add(fx.pts);
  }
  function emit(p, v, life, size, color, grav = 0) {
    if (fx.list.length >= FX_CAP) fx.list.shift();
    fx.list.push({ p: p.clone(), v: v.clone(), life, max: life, size, color, grav });
  }
  function updateFx(dt) {
    const L = fx.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const q = L[i];
      q.life -= dt;
      if (q.life <= 0) { L.splice(i, 1); continue; }
      q.v.y -= q.grav * dt;
      q.v.multiplyScalar(Math.exp(-1.8 * dt));
      q.p.addScaledVector(q.v, dt);
    }
    const P = fx.geo.attributes.position.array, C = fx.geo.attributes.aColor.array;
    const S = fx.geo.attributes.aSize.array, A = fx.geo.attributes.aAlpha.array;
    for (let i = 0; i < L.length; i++) {
      const q = L[i], k = q.life / q.max;
      P[i * 3] = q.p.x; P[i * 3 + 1] = q.p.y; P[i * 3 + 2] = q.p.z;
      C[i * 3] = q.color.r; C[i * 3 + 1] = q.color.g; C[i * 3 + 2] = q.color.b;
      S[i] = q.size * (0.35 + 0.65 * k);
      A[i] = k * k;
    }
    fx.geo.setDrawRange(0, L.length);
    if (L.length) for (const n of ['position', 'aColor', 'aSize', 'aAlpha']) fx.geo.attributes[n].needsUpdate = true;
  }

  /* ------------------------------------------------------------------ */
  /* Слоты (бесконечная спираль сверху вниз)                            */
  /* ------------------------------------------------------------------ */

  const slots = [];
  // Органичная раскладка: blue-noise (dart throwing) по поверхности кроны полосами сверху вниз, сид фиксированный —
  // одинаковые места при каждой загрузке. Каждый шарик висит на кончике (или ближе к кончику) конкретного пера мутовки.
  const SLOT_S0 = 1.0, SLOT_BAND = 1.0;
  const slotFront = (ang) => Math.sin(ang + START_AZ);   // 1 — лицом к стартовой камере
  let refTiers = [], refSw = 0.07;
  function refTierUpTo(sMax) {     // эталонные внешние мутовки (без «юбки» низа): точки подвеса считаются по ним
    while (refSw < sMax + 1) {
      const L = Math.min(0.52, 0.15 + 0.3 * crownR(refSw + 0.2));
      const tau = lerp(0.34, 0.2, smooth(0, 2, refSw));
      const ca = Math.cos(tau), sa = Math.sin(tau);
      const tipR = 1.02 * ca + 0.36 * sa, tipD = 1.02 * sa + 0.36 * ca;
      const R = crownR(refSw + tipD * L);
      refTiers.push({ s: refSw, L, tau, tipD, rBase: Math.max(0, R - tipR * L) });
      refSw += Math.max(0.1, 0.85 * L);
    }
  }
  const hookE = new THREE.Euler(), hookQ = new THREE.Quaternion(), hookV = new THREE.Vector3();
  function featherPoint(t, ang, along, out) {
    hookE.set(0, -ang, -t.tau, 'YZX'); hookQ.setFromEuler(hookE);
    hookV.set(along * 1.02, -0.16 * along * along - 0.14 * Math.pow(along, 5), 0).multiplyScalar(t.L).applyQuaternion(hookQ);
    return out.set(Math.cos(ang) * t.rBase + hookV.x, -t.s + hookV.y, Math.sin(ang) * t.rBase + hookV.z);
  }
  const fpA = new THREE.Vector3(), fpB = new THREE.Vector3();
  let bandNext = 0, bandPrev = [];
  function genBand(bi) {
    const rnd = mulberry32(90173 + bi * 104729);
    const sA = SLOT_S0 + bi * SLOT_BAND, sB = sA + SLOT_BAND;
    refTierUpTo(sB + 1);
    const Rm = crownR(sA + SLOT_BAND * 0.5);
    const tries = Math.ceil(2 * Math.PI * Rm * SLOT_BAND * 70);
    const acc = [];
    for (let it = 0; it < tries; it++) {
      const sc = sA + rnd() * SLOT_BAND, ang = rnd() * Math.PI * 2, kDepth = 0.15 + rnd() * 0.55, u = rnd();
      const r0 = ballR(sc);
      const hTarget = sc - r0 * 1.2;
      // мутовка, чей кончик ближе всего НАД шариком
      let t = null;
      for (const q of refTiers) { const td = q.s + q.tipD * q.L; if (td <= hTarget) t = q; else break; }
      if (!t || t.s < 0.75) continue;
      featherPoint(t, ang, 1, fpA); featherPoint(t, ang, 0.72, fpB);
      const rA = Math.hypot(fpA.x, fpA.z), rB = Math.hypot(fpB.x, fpB.z);
      const want = crownR(sc) - kDepth * r0;
      const along = clamp(0.72 + 0.28 * (want - rB) / Math.max(1e-3, rA - rB), 0.72, 1);
      const hang = featherPoint(t, ang, along, new THREE.Vector3());
      const sHang = -hang.y;
      if (sHang < sA || sHang >= sB) continue;
      const dmin = 3.7 * ballR(sHang);
      let ok = true;
      for (const o of acc) if (o.hang.distanceToSquared(hang) < dmin * dmin) { ok = false; break; }
      if (ok) for (const o of bandPrev) if (o.hang.distanceToSquared(hang) < dmin * dmin) { ok = false; break; }
      if (!ok) continue;
      acc.push({
        s: sHang, ang, rb: ballR(sHang), rDisp: ballR(sHang), thread: THREAD,
        hang, center: hang.clone().setY(hang.y - THREAD - ballR(sHang)),
        out: new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang)), front: slotFront(ang),
        tier: { s: t.s, L: t.L, tau: t.tau, rBase: t.rBase }, u, ball: null,
      });
    }
    acc.sort((x, y) => x.s - y.s);
    for (const sl of acc) { sl.k = slots.length; slots.push(sl); }
    bandPrev = acc;
  }
  function ensureSlots(n) {
    while (slots.length < n) genBand(bandNext++);
  }
  /** Первый слот с глубиной ≥ s (двоичный поиск). */
  function slotIndexAt(s) {
    let lo = 0, hi = slots.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (slots[m].s < s) lo = m + 1; else hi = m; }
    return lo;
  }
  ensureSlots(1);
  while (slots[slots.length - 1].s < MIN_DEPTH) ensureSlots(slots.length + 16);
  const MIN_SLOTS = slotIndexAt(MIN_DEPTH);

  /* ------------------------------------------------------------------ */
  /* Высота ёлки, ярусы                                                 */
  /* ------------------------------------------------------------------ */

  let bottomS = MIN_DEPTH;     // низ кроны (глубина)
  let tiers = [];
  let segVersion = 0;           // растёт при изменении высоты — сегменты у основания перестраиваются
  let rebuildAll = 0;           // смена качества — перестроить все сегменты

  /** Мутовки сверху вниз: в каждой — внешнее кольцо крупных перьев и внутреннее (короче, со сдвигом по азимуту).
   *  Перья растут из тёмной внутренней кроны наружу и вниз под 25–40°. */
  const branchLen = (R) => Math.min(0.52, 0.15 + 0.3 * R);
  const tauAt = (sw) => lerp(0.34, 0.2, smooth(0, 2, sw)) + 0.1 * smooth(bottomS - 1.2, bottomS, sw);
  const TIP_X = 1.02, TIP_Y = -0.36;     // кончик пера в локальных координатах (длина 1)
  function buildTiers() {
    const out = [];
    let sw = 0.07, j = 0;
    while (sw < bottomS + 0.2) {
      const L = branchLen(crownR(sw + 0.2, bottomS));
      const tau = tauAt(sw);
      const ca = Math.cos(tau), sa = Math.sin(tau);
      const tipR = TIP_X * ca - TIP_Y * sa;          // вынос кончика по радиусу (в долях L)
      const tipD = TIP_X * sa - TIP_Y * ca;          // и вниз
      const R = crownR(sw + tipD * L, bottomS);
      const rBase = Math.max(0, R - tipR * L);
      const n = Math.max(6, Math.round((2 * Math.PI * Math.max(0.15, rBase + tipR * L * 0.6)) / (0.5 * L)));
      out.push({ j, s: sw, L, tau, rBase, R, n, phase: j * 2.39996, inner: false });
      // внутреннее кольцо: короче, чуть выше и круче, между перьями внешнего — второй слой
      out.push({ j, s: sw - 0.2 * L, L: L * 0.78, tau: tau + 0.2, rBase: Math.max(0, rBase - 0.04 * L), R, n, phase: j * 2.39996 + Math.PI / n, inner: true });
      sw += Math.max(0.1, 0.85 * L);
      j++;
    }
    tiers = out;
  }
  /** Радиус тёмной внутренней кроны (видна в щелях между мутовками). */
  function coreR(s) { const R = crownR(s, bottomS); return Math.max(0.005, (R - branchLen(R) * 0.95) * smooth(0.2, 1.2, s) + 0.02 * smooth(0.3, 1, s)); }

  /* ---------- основание: чёрная подставка (ножка + диск) ---------- */
  const base = new THREE.Group();
  world.add(base);
  {
    const standMat = track(new THREE.MeshPhysicalMaterial({ color: 0x0d0e10, roughness: 0.38, metalness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.3, envMap: envTex, envMapIntensity: 0.6 }));
    const leg = track(new THREE.CylinderGeometry(0.2, 0.24, 1.1, 32)); leg.translate(0, 0.62, 0);
    base.add(new THREE.Mesh(leg, standMat));
    const prof = [[0, 0], [0.78, 0], [0.84, 0.03], [0.85, 0.1], [0.8, 0.14], [0.3, 0.16], [0.24, 0.2], [0, 0.2]].map(([x, y]) => new THREE.Vector2(x, y));
    base.add(new THREE.Mesh(track(new THREE.LatheGeometry(prof, 64)), standMat));
  }
  function baseY() { return -(bottomS + 1.0); }
  const trunkGeo = track(new THREE.CylinderGeometry(0.03, 0.2, 1, 10, 1, true)); trunkGeo.translate(0, -0.5, 0);
  const trunk = new THREE.Mesh(trunkGeo, track(new THREE.MeshStandardMaterial({ color: 0x1c140d, roughness: 0.95 })));
  trunk.position.y = -0.1;
  world.add(trunk);
  const core = new THREE.Mesh(new THREE.BufferGeometry(), coreMat);
  world.add(core);
  function buildCore() {
    const pts = [];
    for (let sc = 0.05; sc < bottomS + 0.2; sc += 0.2) pts.push(new THREE.Vector2(coreR(sc), -sc));
    pts.push(new THREE.Vector2(0.15, -(bottomS + 0.35)));
    core.geometry.dispose();
    core.geometry = new THREE.LatheGeometry(pts, isMobile ? 24 : 36);
  }

  /* ------------------------------------------------------------------ */
  /* Сегменты кроны (виртуализация по высоте)                           */
  /* ------------------------------------------------------------------ */

  const BRANCH_CAP = 1400, DECOR_CAP = 160;
  const segPool = [];

  function createSeg() {
    const seg = { k: -1, version: -1, builtBottom: 0, group: new THREE.Group(), branches: [], decorItems: [], decorDirty: true };
    seg.branch = new THREE.InstancedMesh(branchGeo, branchMat, BRANCH_CAP);
    seg.branch.count = 0;
    seg.branch.setColorAt(0, new THREE.Color(1, 1, 1));
    seg.decor = {
      matte: new THREE.InstancedMesh(goldBallGeo, goldMatte, DECOR_CAP),
      satin: new THREE.InstancedMesh(goldBallGeo, goldSatin, DECOR_CAP),
      star: new THREE.InstancedMesh(goldStarGeo, goldStarMat, DECOR_CAP),
    };
    for (const m of Object.values(seg.decor)) { m.count = 0; m.frustumCulled = false; seg.group.add(m); }
    seg.group.add(seg.branch);
    world.add(seg.group);
    segPool.push(seg);
    return seg;
  }

  const eul = new THREE.Euler(0, 0, 0, 'YZX');
  function buildSeg(seg, k) {
    seg.k = k; seg.version = segVersion; seg.rebuild = rebuildAll; seg.builtBottom = bottomS; seg.decorDirty = true;
    const sA = k * SEG, sB = (k + 1) * SEG;
    const rnd = mulberry32(1000 + k * 7919);
    const segTiers = tiers.filter((t) => t.s >= sA && t.s < sB);
    seg.group.visible = segTiers.length > 0 || sA < bottomS;

    // ветки: параметры (матрицы пишутся в writeSegDecor — с учётом шариков с фото)
    seg.branches.length = 0;
    for (const t of segTiers) {
      for (let i = 0; i < t.n; i++) {
        const th = t.phase + ((i + (rnd() - 0.5) * 0.25) / t.n) * Math.PI * 2;
        const L = t.L * (0.92 + rnd() * 0.16);
        const tau = t.tau + (rnd() - 0.5) * 0.12;
        const rb = t.rBase + (rnd() - 0.5) * 0.03 * t.L;
        seg.branches.push({
          x: Math.cos(th) * rb, y: -t.s - (rnd() - 0.5) * 0.03 * t.L, z: Math.sin(th) * rb,
          th: th + (rnd() - 0.5) * 0.1, tau, roll: (rnd() - 0.5) * 0.25, L,
          shade: (t.inner ? 0.42 : 0.8) + rnd() * 0.16, hue: rnd(), inner: t.inner,
        });
      }
    }

    // золотой декор висит НА перьях: шары под пером ближе к кончику, звёздочки лежат на пере
    seg.decorItems.length = 0;
    for (let bi = 0; bi < seg.branches.length; bi++) {
      const br = seg.branches[bi];
      if (br.inner || br.tau < 0 || -br.y < 0.22 || -br.y > bottomS - 0.1) continue;
      if (rnd() > 0.45) continue;
      const kind = rnd() < (-br.y < 1.6 ? 0.5 : 0.3) ? 'star' : rnd() < 0.5 ? 'matte' : 'satin';
      const sz = Math.min(kind === 'star' ? 0.12 : 0.1, br.L * (kind === 'star' ? 0.24 : 0.17) * (0.65 + Math.pow(rnd(), 1.5) * 0.9));
      const along = kind === 'star' ? 0.5 + rnd() * 0.25 : 0.62 + rnd() * 0.22;
      seg.decorItems.push({ bi, along, r: sz, kind, lat: 0, p: new THREE.Vector3(), q: new THREE.Quaternion(), spin: (rnd() - 0.5) * 0.6 });
      // иногда — гроздь из 2–3 мелких шаров рядом, как в настоящем наряде
      if (kind !== 'star' && rnd() < 0.22) {
        const nC = rnd() < 0.4 ? 2 : 1;
        for (let c = 0; c < nC; c++) {
          const r2 = sz * (0.5 + rnd() * 0.2);
          seg.decorItems.push({ bi, along: along - 0.04 - rnd() * 0.08, r: r2, kind: rnd() < 0.5 ? 'matte' : 'satin', lat: (c ? -1 : 1) * (sz + r2) * 0.95, drop: r2 * (0.3 + rnd()), p: new THREE.Vector3(), q: new THREE.Quaternion(), spin: 0 });
        }
      }
    }
  }

  /** Матрицы веток и декора: перья, упирающиеся в шарик с фото, укорачиваются (над шариком — остаются и прикрывают колпачок). */
  const bBase = new THREE.Vector3(), bTip = new THREE.Vector3(), bDir = new THREE.Vector3(), bCol = new THREE.Color();
  function writeSegDecor(seg) {
    const near = [];
    if (seg.k >= 0) {
      const i0 = slotIndexAt(seg.k * SEG - 1.5), i1 = slotIndexAt((seg.k + 1) * SEG + 1.5);
      for (let i = i0; i < i1 && i < slots.length; i++) if (slots[i].ball) near.push(slots[i]);
    }
    // перо-«крючок»: ближайшее перо той же мутовки доворачивается точно к точке подвеса шарика
    for (const br of seg.branches) {
      if (!br.o) br.o = { x: br.x, y: br.y, z: br.z, th: br.th, tau: br.tau, L: br.L, roll: br.roll };
      else Object.assign(br, br.o);
      br.hook = null;
    }
    for (const sl of near) {
      const t = sl.tier;
      let best = null, bd = 0.35;
      for (const br of seg.branches) {
        if (br.inner || br.hook || Math.abs(-br.y - t.s) > 0.1) continue;
        let d = Math.abs(Math.atan2(Math.sin(br.th - sl.ang), Math.cos(br.th - sl.ang)));
        if (d < bd) { bd = d; best = br; }
      }
      if (!best) continue;
      best.hook = sl;
      best.x = Math.cos(sl.ang) * t.rBase; best.y = -t.s; best.z = Math.sin(sl.ang) * t.rBase;
      best.th = sl.ang; best.tau = t.tau; best.L = t.L; best.roll = 0;
    }
    let nb = 0;
    for (const br of seg.branches) {
      br.Lc = 0;
      if (nb >= BRANCH_CAP) continue;
      let L = br.L;
      const ct = Math.cos(br.tau);
      bBase.set(br.x, br.y, br.z);
      bDir.set(Math.cos(br.th) * ct, -Math.sin(br.tau) - 0.3, Math.sin(br.th) * ct);
      for (const sl of near) {
        if (br.hook === sl) continue;
        const C = sl.center;
        if (Math.abs(C.y - br.y) > 1.6) continue;
        const R = sl.rDisp * 1.06 + 0.06 * L;
        bTip.copy(bBase).addScaledVector(bDir, L);
        const sx = bTip.x - bBase.x, sy = bTip.y - bBase.y, sz = bTip.z - bBase.z, sl2 = sx * sx + sy * sy + sz * sz;
        const tt = clamp(((C.x - bBase.x) * sx + (C.y - bBase.y) * sy + (C.z - bBase.z) * sz) / sl2, 0, 1);
        const px = bBase.x + sx * tt - C.x, py = bBase.y + sy * tt - C.y, pz = bBase.z + sz * tt - C.z;
        const d2 = px * px + py * py + pz * pz;
        if (d2 > R * R) continue;
        if (py > sl.rDisp * 0.6) continue;       // перо над шариком — прикрывает колпачок
        const te = tt - Math.sqrt(R * R - d2) / Math.sqrt(sl2);
        L *= clamp(te, 0, 1);
      }
      eul.set(br.roll, -br.th, -br.tau, 'YZX');
      TMP_Q.setFromEuler(eul);
      TMP_M.compose(bBase, TMP_Q, TMP_S.setScalar(L));
      seg.branch.setMatrixAt(nb, TMP_M);
      br.Lc = L; br.qx = TMP_Q.x; br.qy = TMP_Q.y; br.qz = TMP_Q.z; br.qw = TMP_Q.w;
      bCol.setRGB(br.shade * (0.97 + br.hue * 0.06), br.shade, br.shade * (0.95 - br.hue * 0.05));
      seg.branch.setColorAt(nb, bCol);
      nb++;
    }
    seg.branch.count = nb;
    seg.branch.instanceMatrix.needsUpdate = true;
    if (seg.branch.instanceColor) seg.branch.instanceColor.needsUpdate = true;
    seg.branch.boundingSphere = null;
    if (nb) seg.branch.computeBoundingSphere();

    const counts = { matte: 0, satin: 0, star: 0 };
    for (const d of seg.decorItems) {
      const br = seg.branches[d.bi];
      if (!br || br.Lc < br.L * 0.8) continue;              // перо укорочено у шарика с фото — без декора
      const t = d.along;
      TMP_Q.set(br.qx, br.qy, br.qz, br.qw);
      TMP_V.set(t * TIP_X, -0.16 * t * t - 0.14 * Math.pow(t, 5), 0).multiplyScalar(br.Lc).applyQuaternion(TMP_Q);
      d.p.set(br.x, br.y, br.z).add(TMP_V);
      if (d.kind === 'star') {
        TMP_V2.set(0, 1, 0).applyQuaternion(TMP_Q);
        d.p.addScaledVector(TMP_V2, d.r * 0.35 + 0.035 * br.Lc);
        d.q.setFromEuler(eul.set(-0.35, Math.PI / 2 - br.th, d.spin, 'YXZ'));
        eul.order = 'YZX';
      } else {
        d.p.y -= d.r * 1.15 + 0.02 * br.Lc;
        d.p.x += Math.cos(br.th) * d.r * 1.05; d.p.z += Math.sin(br.th) * d.r * 1.05;
        if (d.lat) { d.p.x -= Math.sin(br.th) * d.lat; d.p.z += Math.cos(br.th) * d.lat; d.p.y -= d.drop; }
        d.q.identity();
      }
      let hide = false;
      for (const sl of near) if (sl.center.distanceTo(d.p) < sl.rDisp + d.r + 0.1) { hide = true; break; }
      if (hide) continue;
      const m = seg.decor[d.kind];
      const n = counts[d.kind];
      if (n >= DECOR_CAP) continue;
      TMP_M.compose(d.p, d.q, TMP_S.setScalar(d.r));
      m.setMatrixAt(n, TMP_M);
      counts[d.kind] = n + 1;
    }
    for (const kk of Object.keys(counts)) { seg.decor[kk].count = counts[kk]; seg.decor[kk].instanceMatrix.needsUpdate = true; }
    seg.decorDirty = false;
  }

  function markDecorDirty() { for (const s of segPool) s.decorDirty = true; }

  function updateSegments(visH, maxBuilds = 2) {
    const sCam = -camY;
    const margin = visH * 1.1 + 1.2;
    const kMin = Math.max(0, Math.floor((sCam - margin) / SEG));
    const kMax = Math.max(kMin, Math.floor(Math.min(sCam + margin, bottomS + 0.5) / SEG));
    const need = [];
    for (let k = kMin; k <= kMax; k++) need.push(k);
    const have = new Map();
    for (const s of segPool) {
      if (s.k >= kMin && s.k <= kMax) have.set(s.k, s);
      else { s.k = -1; s.group.visible = false; }
    }
    let builds = 0;
    need.sort((a, b) => Math.abs((a + 0.5) * SEG - sCam) - Math.abs((b + 0.5) * SEG - sCam));
    for (const k of need) {
      let s = have.get(k);
      const stale = s && ((s.version !== segVersion && (k + 1) * SEG > Math.min(s.builtBottom, bottomS) - 4) || s.rebuild !== rebuildAll);
      if (s && !stale) continue;
      if (builds >= maxBuilds) continue;
      if (!s) s = segPool.find((x) => x.k === -1) || createSeg();
      buildSeg(s, k);
      builds++;
    }
    for (const s of segPool) {
      if (s.k === -1) continue;
      if (s.decorDirty) writeSegDecor(s);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Шарики                                                             */
  /* ------------------------------------------------------------------ */

  const balls = new Map();      // id → ball
  let order = [];               // шарики по рангу: новые первыми
  const dying = new Set();
  let time = 0;

  function recomputeLayout() {
    for (const s of slots) {
      if (!s.ball) continue;
      // размер и длина нити — свои у каждого шарика (по сиду от id)
      s.rDisp = s.rb * s.ball.sz;
      s.thread = s.rDisp * s.ball.thr;
      s.center.copy(s.hang); s.center.y -= s.thread + s.rDisp;
    }
    markDecorDirty();
  }

  function setBottom(newBottom) {
    if (Math.abs(newBottom - bottomS) < 1e-4 && tiers.length) return;
    bottomS = newBottom;
    buildTiers();
    buildCore();
    segVersion++;
    base.position.y = baseY();
    trunk.scale.set(1, bottomS + 1.2, 1);
    updateBounds();
  }

  /** Раскладка по слотам: новые сверху; в верхней зоне оставляем свободные места под новые шарики. */
  const FRONT_DESK = 0.5, FRONT_MOB = 0.72;
  function assignAll() {
    const n = order.length;
    const idx = [];
    if (n <= MIN_SLOTS * 0.55) {
      // мало шариков: заполняем ряды сверху вниз только по лицевой стороне (4 лучших места в ряду, шахматный порядок)
      let j = 0;
      while (idx.length < n) {
        if (j >= slots.length) ensureSlots(slots.length + 40);
        const sl = slots[j];
        // только лицевая сторона: на телефоне окно уже
        if (sl.front > (view.w < 520 ? FRONT_MOB : FRONT_DESK)) idx.push(j);
        j++;
      }
    } else {
      const m = Math.min(n, Math.round(TOP_ZONE * 0.6));
      ensureSlots(TOP_ZONE);
      const top = [];
      for (let i = 0; i < TOP_ZONE; i++) top.push(i);
      top.sort((p, q) => slots[q].front - slots[p].front);
      const pickT = top.slice(0, m).sort((p, q) => p - q);
      for (const i of pickT) idx.push(i);
      for (let i = m; i < n; i++) idx.push(TOP_ZONE + (i - m));
    }
    const last = idx.length ? idx[idx.length - 1] : 0;
    ensureSlots(Math.max(MIN_SLOTS, last + 1) + TOP_ZONE);
    for (const s of slots) s.ball = null;
    order.forEach((b, i) => { b.slot = slots[idx[i]]; b.slot.ball = b; });
    setBottom(Math.max(MIN_DEPTH, (n ? slots[last].s : 0) + 1.1));
    recomputeLayout();
  }

  /* ---------- подписи-«пилюли» под шариками (постоянный размер в пикселях) ---------- */
  const narrowUI = () => view.w < 520;
  const labelFont = () => `600 ${narrowUI() ? 12 : 13.5}px Onest, Manrope, "Segoe UI", system-ui, sans-serif`;
  const labelGroup = new THREE.Group(); scene.add(labelGroup);
  function labelText(name) {
    const t = String(name || '').trim().replace(/\s+/g, ' ');
    const max = narrowUI() ? 18 : 24;
    return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t;
  }
  function drawLabel(b) {
    // мягкий текст с тенью, без плашки
    const L = b.label; const dpr = 2;
    const g0 = L.canvas.getContext('2d');
    g0.font = labelFont();
    const tw = Math.ceil(g0.measureText(L.text).width);
    const pad = 10;
    const wpx = tw + pad * 2, hpx = (narrowUI() ? 16 : 18) + pad * 2;
    L.canvas.width = wpx * dpr; L.canvas.height = hpx * dpr;
    const g = L.canvas.getContext('2d');
    g.scale(dpr, dpr);
    g.font = labelFont(); g.textAlign = 'left'; g.textBaseline = 'middle';
    g.shadowColor = 'rgba(0, 0, 0, 0.85)'; g.shadowBlur = 7; g.shadowOffsetY = 1;
    g.fillStyle = '#fffaf0';
    g.fillText(L.text, pad, hpx / 2 + 0.5);
    g.shadowBlur = 2; g.shadowColor = 'rgba(0, 0, 0, 0.6)';
    g.fillText(L.text, pad, hpx / 2 + 0.5);
    L.wpx = wpx; L.hpx = hpx; L.pad = pad;
    if (L.tex) L.tex.dispose();
    L.tex = new THREE.CanvasTexture(L.canvas);
    L.tex.colorSpace = THREE.SRGBColorSpace; L.tex.generateMipmaps = false; L.tex.minFilter = THREE.LinearFilter;
    L.sprite.material.map = L.tex; L.sprite.material.needsUpdate = true;
  }
  function ensureLabel(b) {
    if (b.label) return b.label;
    const text = labelText(b.wish.name);
    if (!text) return null;
    const mat = new THREE.SpriteMaterial({ color: new THREE.Color(1.18, 1.18, 1.18), transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, fog: false, opacity: 0 });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 20; sprite.raycast = () => {};
    labelGroup.add(sprite);
    b.label = { sprite, canvas: document.createElement('canvas'), text, tex: null, wpx: 1, hpx: 1, a: 0 };
    drawLabel(b);
    return b.label;
  }
  function dropLabel(b) {
    if (!b.label) return;
    labelGroup.remove(b.label.sprite);
    b.label.sprite.material.dispose();
    if (b.label.tex) b.label.tex.dispose();
    b.label = null;
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { try { if (!disposed) for (const b of balls.values()) if (b.label) drawLabel(b); } catch (e) { /* сцена ещё не готова */ } });
  const labelRects = [];
  const lblV = new THREE.Vector3();
  // Подписи: только у шарика под курсором и у 1–2 шариков ближе всего к центру экрана, когда ёлка в покое
  let lblPickT = 0;
  const lblFocus = new Set();
  const ballCircles = [];
  function pickFocusLabels() {
    lblFocus.clear();
    const idle = time - lastInteract > 0.9;
    if (!idle) return;
    const cx = view.w / 2, cy = (UI_TOP + view.h - UI_BOTTOM) / 2;
    const cand = [];
    for (const b of balls.values()) {
      if (!b.active || b.flying || b.removing >= 0 || b.scale < 0.05 || b.facing < 0.55) continue;
      lblV.copy(b.center).project(camera);
      if (lblV.z > 1) continue;
      const x = (lblV.x * 0.5 + 0.5) * view.w, y = (0.5 - lblV.y * 0.5) * view.h;
      if (y < UI_TOP + 30 || y > view.h - UI_BOTTOM - 40) continue;
      cand.push([Math.hypot((x - cx) * 0.8, y - cy), b]);
    }
    cand.sort((p, q) => p[0] - q[0]);
    for (let i = 0; i < cand.length && i < 5; i++) lblFocus.add(cand[i][1]);
  }
  function updateLabels(dt) {
    const k = (2 * view.tanH) / view.h;    // px → масштаб спрайта без перспективы
    labelRects.length = 0;
    lblPickT -= dt;
    if (lblPickT <= 0) { lblPickT = 0.35; pickFocusLabels(); }
    const list = [];
    for (const b of balls.values()) if (b.label || b === hovered || lblFocus.has(b)) list.push(b);
    ballCircles.length = 0;
    if (list.length) for (const b of balls.values()) {
      if (!b.active || b.scale < 0.02 || b.facing < -0.3) continue;
      lblV.copy(b.center).project(camera);
      if (lblV.z > 1 || Math.abs(lblV.x) > 1.3 || Math.abs(lblV.y) > 1.3) continue;
      const dist = camera.position.distanceTo(b.center);
      ballCircles.push([(lblV.x * 0.5 + 0.5) * view.w, (0.5 - lblV.y * 0.5) * view.h, b.scale / ((2 * view.tanH * dist) / view.h) + 2, b]);
    }
    const fOrder = [...lblFocus];
    const rank = (x) => (x === hovered ? -1 : lblFocus.has(x) ? fOrder.indexOf(x) : 99);
    list.sort((a, c) => rank(a) - rank(c));
    const nMax = narrowUI() ? 1 : 2;
    let shown = 0;
    for (const b of list) {
      const want = (b === hovered || (lblFocus.has(b) && shown < nMax)) && b.active && !b.flying && b.removing < 0 && b.scale > 0.05 && b.facing > 0.05;
      if (!want) {
        if (b.label) { b.label.a = damp(b.label.a, 0, 9, dt); if (b.label.a < 0.02 || !b.active) dropLabel(b); else b.label.sprite.material.opacity = b.label.a; }
        continue;
      }
      const L = ensureLabel(b);
      if (!L) continue;
      const dim = groups[b.color].dim;
      let target = smooth(0.1, 0.45, b.facing) * Math.min(1, b.appear) * dim;
      // рядом с шариком, сбоку на уровне центра — не перекрывает его
      lblV.copy(b.center).project(camera);
      const x = (lblV.x * 0.5 + 0.5) * view.w, y = (0.5 - lblV.y * 0.5) * view.h;
      const dist = camera.position.distanceTo(b.center);
      const rpx = b.scale / ((2 * view.tanH * dist) / view.h);
      const gap = rpx + 4;
      const rectOf = (sd) => (sd > 0 ? [x + gap, y - L.hpx / 2 + 6, x + gap + L.wpx - L.pad, y + L.hpx / 2 - 6]
        : sd < 0 ? [x - gap - L.wpx + L.pad, y - L.hpx / 2 + 6, x - gap, y + L.hpx / 2 - 6]
        : [x - L.wpx / 2 + L.pad, y + rpx + 2, x + L.wpx / 2 - L.pad, y + rpx + L.hpx - 12]);
      const fits = (sd) => { const r = rectOf(sd); if (r[0] < 4 || r[2] > view.w - 4) return false; for (const c of ballCircles) { if (c[3] === b) continue; const qx = clamp(c[0], r[0], r[2]), qy = clamp(c[1], r[1], r[3]); if ((qx - c[0]) ** 2 + (qy - c[1]) ** 2 < c[2] * c[2]) return false; } return true; };
      let side = L.side ?? (x < view.w * 0.55 ? 1 : -1);
      if (!fits(side)) { const alt = [1, -1, 0].filter((q) => q !== side).find(fits); if (alt !== undefined) side = alt; else if (b !== hovered) target = 0; }
      L.side = side;
      if (target > 0.01 && b !== hovered) shown++;
      L.sprite.position.copy(b.center);
      if (side === 0) L.sprite.center.set(0.5, 1 + (rpx - L.pad + 2) / L.hpx);
      else L.sprite.center.set(side > 0 ? -(gap - L.pad) / L.wpx : 1 + (gap - L.pad) / L.wpx, 0.5);
      L.sprite.scale.set(L.wpx * k, L.hpx * k, 1);
      if (target > 0.01) {
        const r = rectOf(side);
        let hit = false;
        for (const q of labelRects) if (r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]) { hit = true; break; }
        if (hit && b !== hovered) target = 0; else labelRects.push(r);
      }
      L.a = damp(L.a, target, 7, dt);
      L.sprite.material.opacity = L.a;
      L.sprite.visible = L.a > 0.01;
    }
  }
  function makeBall(wish) {
    const color = COLOR_IDS.includes(wish.color) ? wish.color : 'gold';
    const g = groups[color];
    const photoMat = new THREE.MeshBasicMaterial({ map: g.placeholder, color: new THREE.Color(1.12, 1.12, 1.12), fog: false });
    const photo = new THREE.Mesh(photoGeo, photoMat);
    photo.matrixAutoUpdate = false;
    photo.frustumCulled = false;
    photo.visible = false;
    world.add(photo);
    const b = {
      id: String(wish.id), wish, color, slot: null,
      satin: hash3(String(wish.id).length, [...String(wish.id)].reduce((a, ch) => a + ch.charCodeAt(0), 0), 3) < 0.28,
      photo, photoMat, tex: null, texState: 'none',
      rCur: 0.3, appear: 1, appearDelay: 0,
      sX: 0, sZ: 0, vX: 0, vZ: 0,   // маятник: углы отклонения вокруг осей X/Z и угловые скорости
      ph1: Math.random() * 6.28, ph2: Math.random() * 6.28, w: 0.9 + Math.random() * 0.5,
      flying: null, removing: -1,
      base: null, center: new THREE.Vector3(), quat: new THREE.Quaternion(), bill: new THREE.Quaternion(),
      hang: new THREE.Vector3(), mine: null, label: null, facing: 1, scale: 0, active: false,
    };
    // индивидуальность по сиду от id: размер 0.88–1.15, нить 0.1–0.3 радиуса, лёгкий наклон в покое
    {
      let h = 2166136261;
      for (const ch of b.id) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
      const rr = mulberry32(h >>> 0);
      b.sz = 0.88 + rr() * 0.27;
      b.thr = 0.1 + rr() * 0.2;
      b.restX = (rr() - 0.5) * 0.12; b.restZ = (rr() - 0.5) * 0.12;
      b.sX = b.restX; b.sZ = b.restZ;
    }
    if (wish.mine) attachMine(b);
    balls.set(b.id, b);
    g.list.push(b);
    g._dirtyDim = true;
    return b;
  }
  function attachMine(b) {
    if (b.mine) return;
    const s = new THREE.Mesh(mineGeo, mineMatBase.clone());
    s.visible = false; s.frustumCulled = false;
    world.add(s);
    b.mine = s;
  }
  function dropTexture(b) {
    if (b.tex) { b.tex.dispose(); b.tex = null; }
    b.photoMat.map = groups[b.color].placeholder;
    b.photoMat.needsUpdate = true;
    const pi = pending.indexOf(b); if (pi >= 0) pending.splice(pi, 1);
    if (b.texState !== 'loading') b.texState = 'none';
    else b.texState = 'cancel';
  }
  function destroyBall(b) {
    balls.delete(b.id);
    dying.delete(b);
    const g = groups[b.color];
    const i = g.list.indexOf(b); if (i >= 0) g.list.splice(i, 1);
    const oi = order.indexOf(b); if (oi >= 0) order.splice(oi, 1);
    if (b.slot && b.slot.ball === b) b.slot.ball = null;
    world.remove(b.photo);
    b.photoMat.dispose();
    if (b.tex) b.tex.dispose();
    b.tex = null; b.texState = 'disposed';
    if (b.mine) { world.remove(b.mine); b.mine.material.dispose(); b.mine = null; }
    dropLabel(b);
    const pi = pending.indexOf(b); if (pi >= 0) pending.splice(pi, 1);
    if (hovered === b) setHover(null);
    if (focus.ball === b) focus.ball = null;
  }
  function removeBall(b, animate) {
    const oi = order.indexOf(b); if (oi >= 0) order.splice(oi, 1);
    if (b.slot && b.slot.ball === b) b.slot.ball = null;
    balls.delete(b.id);
    if (!animate || reducedMotion) { destroyBall(b); return; }
    b.removing = 0;
    dying.add(b);
  }

  /* ---------- загрузка фото (только рядом с камерой) ---------- */
  const pending = [];
  let activeLoads = 0;
  function wantTexture(b) {
    if (b.texState === 'cancel') { b.texState = 'loading'; return; }
    if (!b.wish.photo || b.texState === 'ready' || b.texState === 'loading' || b.texState === 'queued' || b.texState === 'error') return;
    b.texState = 'queued';
    pending.push(b);
  }
  function pumpLoads() {
    while (activeLoads < MAX_LOADS && pending.length) {
      let bi = 0, bs = -Infinity;
      for (let i = 0; i < pending.length; i++) {
        const p = pending[i];
        const d = Math.abs(p.center.y - camY);
        const sc = (p.flying ? 100 : 0) + (p === focus.ball ? 50 : 0) + p.facing * 2 - d;
        if (sc > bs) { bs = sc; bi = i; }
      }
      const b = pending.splice(bi, 1)[0];
      activeLoads++;
      b.texState = 'loading';
      loadPhotoCanvas(String(b.wish.photo), PAL[b.color], PHOTO_SIZE)
        .then((c) => {
          if (b.texState === 'disposed' || disposed) return;
          if (b.texState === 'cancel') { b.texState = 'none'; return; }
          const tex = canvasTex(c);
          tex.anisotropy = 4;
          b.tex = tex;
          b.photoMat.map = tex;
          b.photoMat.needsUpdate = true;
          b.texState = 'ready';
        })
        .catch(() => { if (b.texState !== 'disposed') b.texState = 'error'; })
        .finally(() => { activeLoads--; });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Камера: высота + азимут, постоянный крупный план                   */
  /* ------------------------------------------------------------------ */

  let camY = 0, targetY = 0, az = START_AZ, targetAz = START_AZ, zoom = 1, targetZoom = 1;
  let camLambda = 7;
  let yTopLimit = 0, yBottomLimit = -10;
  let view = { w: 1, h: 1, aspect: 1, tanH: 0.32, dist: 5.5, crownFrac: 0.7 };
  let lastInteract = 0;
  let introT = reducedMotion ? 1 : 0;

  function viewSize() {
    const w = container.clientWidth || innerWidth, h = container.clientHeight || innerHeight;
    return { w: Math.max(1, w), h: Math.max(1, h) };
  }
  /** Дистанция до оси на высоте y: масштаб min(0.278·H, 0.3·W) px на единицу —
   *  на десктопе крона ≈75% ширины, на телефоне ≈1.35 ширины экрана (края уходят за границы). */
  function distAt(y) {
    const s = -y;
    const grow = Math.max(0, crownR(s) - R0);
    const ppu = Math.min(0.278 * view.h, 0.46 * view.w);
    return (view.h / (2 * ppu * view.tanH) + grow) * zoom;
  }
  function visHAt(y) { return 2 * distAt(y) * view.tanH; }
  function computeView() {
    const { w, h } = viewSize();
    const aspect = w / h;
    camera.fov = 30;   // слабая перспектива: ёлка читается плотной стеной хвои
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    view.w = w; view.h = h; view.aspect = aspect;
    view.tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    // доля ширины экрана, которую занимает крона
    view.crownFrac = aspect >= 1.2 ? 0.7 : aspect >= 0.8 ? lerp(1.12, 0.7, (aspect - 0.8) / 0.4) : 1.12;
    updateBounds();
  }
  function updateBounds() {
    const z = zoom; zoom = 1;
    const vTop = visHAt(STAR_Y - 1);
    // звезда: центр на ~23% высоты сверху (ниже верхних панелей/чипов), на портрете ~30%
    const starFrac = view.aspect < 0.8 ? 0.2 : 0.167;   // сверху только панель с логотипом (~70 px)
    yTopLimit = STAR_Y - vTop * (0.5 - starFrac);
    const vBot = visHAt(baseY());
    yBottomLimit = Math.min(yTopLimit - 1, baseY() + vBot * 0.3);
    zoom = z;
    targetY = clamp(targetY, yBottomLimit, yTopLimit);
  }
  const clampY = (y) => clamp(y, yBottomLimit, yTopLimit);
  function progressOf(y) { return clamp((yTopLimit - y) / Math.max(1e-3, yTopLimit - yBottomLimit), 0, 1); }

  function placeCamera() {
    const d = distAt(camY);
    camera.position.set(Math.sin(az) * d, camY + d * TILT, Math.cos(az) * d);
    camera.lookAt(0, camY, 0);
    lightRig.position.y = camY;
    lightRig.rotation.y = az;
  }

  function touchInteract() { lastInteract = time; camLambda = 9; }

  /* ---------- фокус ---------- */
  const focus = { ball: null, t: 0, dur: 3 };
  function shortestAz(from, to) { let d = to - from; d = Math.atan2(Math.sin(d), Math.cos(d)); return from + d; }
  function slotAz(slot) { return Math.atan2(slot.center.x, slot.center.z); }

  function focusBall(b, { instant = false } = {}) {
    if (!b || !b.slot) return;
    const y = clampY(b.slot.center.y - ((UI_BOTTOM - UI_TOP) / 2 / view.h) * visHAt(b.slot.center.y));
    targetY = y;
    targetAz = shortestAz(az, slotAz(b.slot));
    camLambda = 3.2;
    lastInteract = time + 2;
    if (instant || reducedMotion) { camY = targetY; az = targetAz; }
    focus.ball = b; focus.t = 0;
    focusGlow.visible = true;
  }

  /* ---------- ввод ---------- */
  const ndc = new THREE.Vector2();
  const raycaster = new THREE.Raycaster();
  let hovered = null, pointerIn = false, hoverDirty = false;
  const lastPointer = { x: 0, y: 0 };
  const selectCbs = new Set(), hoverCbs = new Set(), scrollCbs = new Set();
  const pointers = new Map();
  const drag = { active: false, id: -1, x0: 0, y0: 0, mode: null, y0cam: 0, az0: 0, lastX: 0, lastY: 0, lastT: 0, vx: 0, vy: 0, pinch0: 0, zoom0: 1 };

  function pick(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const o = raycaster.ray.origin, d = raycaster.ray.direction;
    let best = null, bestT = Infinity;
    for (const b of balls.values()) {
      if (!b.active || b.removing >= 0 || b.scale < 0.02) continue;
      if (!b.flying && b.facing < -0.25) continue;
      const R = b.scale * 1.05;
      const ox = o.x - b.center.x, oy = o.y - b.center.y, oz = o.z - b.center.z;
      const bb = ox * d.x + oy * d.y + oz * d.z;
      const cc = ox * ox + oy * oy + oz * oz - R * R;
      const disc = bb * bb - cc;
      if (disc < 0) continue;
      const t = -bb - Math.sqrt(disc);
      if (t > 0 && t < bestT) { bestT = t; best = b; }
    }
    return best;
  }
  /** Толчок маятника: lat — вбок по экрану, dep — «в ёлку» (рад/с). */
  function knock(b, lat, dep) {
    if (reducedMotion || !b) return;
    const ca = Math.cos(az), sa = Math.sin(az);
    const vx = ca * lat - sa * dep, vz = -sa * lat - ca * dep;
    b.vZ = clamp(b.vZ + vx, -4, 4);
    b.vX = clamp(b.vX - vz, -4, 4);
  }
  // курсор/палец задевает шарики: тянем их по направлению и скорости движения
  const ptr = { x: 0, y: 0, px: 0, py: 0, has: false, moved: false };
  const pushV = new THREE.Vector3();
  function pointerPush(dt) {
    if (!ptr.moved || !ptr.has || reducedMotion || dt <= 0) { ptr.px = ptr.x; ptr.py = ptr.y; ptr.moved = false; return; }
    const rect = canvas.getBoundingClientRect();
    const x0 = ptr.px - rect.left, y0 = ptr.py - rect.top, x1 = ptr.x - rect.left, y1 = ptr.y - rect.top;
    ptr.px = ptr.x; ptr.py = ptr.y; ptr.moved = false;
    const sx = x1 - x0, sy = y1 - y0, sl2 = sx * sx + sy * sy;
    if (sl2 < 0.25) return;
    const vx = sx / dt, vy = sy / dt;
    const ca = Math.cos(az), sa = Math.sin(az);
    for (const b of balls.values()) {
      if (!b.active || b.flying || b.removing >= 0 || b.scale < 0.02 || b.facing < 0) continue;
      pushV.copy(b.center).project(camera);
      if (pushV.z > 1) continue;
      const bx = (pushV.x * 0.5 + 0.5) * view.w, by = (0.5 - pushV.y * 0.5) * view.h;
      const dist = camera.position.distanceTo(b.center);
      const upp = (2 * view.tanH * dist) / view.h;          // мировых единиц на пиксель у шарика
      const Rpx = b.scale / upp;
      // расстояние от центра шарика до отрезка движения курсора за кадр
      const tt = clamp(((bx - x0) * sx + (by - y0) * sy) / sl2, 0, 1);
      const d = Math.hypot(x0 + sx * tt - bx, y0 + sy * tt - by);
      if (d > Rpx * 1.3) continue;
      const fall = 1 - smooth(0.45, 1.3, d / Rpx);
      const L = b.rCur + (b.slot ? b.slot.thread : THREAD);
      // скорость курсора в мире: вбок по экрану; движение вниз/вверх слегка толкает «в ёлку»/«из ёлки»
      const mLat = vx * upp * 0.42, mDep = vy * upp * 0.16;
      const tx = ca * mLat - sa * mDep, tz = -sa * mLat - ca * mDep;
      const bxv = L * b.vZ, bzv = -L * b.vX;                 // текущая скорость шарика
      const k = Math.min(1, 16 * dt) * fall;
      b.vZ = clamp(b.vZ + ((tx - bxv) * k) / L, -4, 4);
      b.vX = clamp(b.vX - ((tz - bzv) * k) / L, -4, 4);
    }
  }

  function setHover(b) {
    if (hovered === b) return;
    hovered = b;
    canvas.style.cursor = b ? 'pointer' : '';
    const w = b ? b.wish : null;
    hoverCbs.forEach((cb) => { try { cb(w); } catch (e) { console.error(e); } });
  }
  const unitsPerPx = () => visHAt(camY) / view.h;

  const onPointerDown = (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    ptr.x = ptr.px = e.clientX; ptr.y = ptr.py = e.clientY; ptr.has = true; ptr.moved = false;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    touchInteract();
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      drag.mode = 'pinch';
      drag.pinch0 = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      drag.zoom0 = targetZoom;
      return;
    }
    if (pointers.size > 2) return;
    Object.assign(drag, {
      active: true, id: e.pointerId, x0: e.clientX, y0: e.clientY, mode: null,
      y0cam: camY, az0: az, lastX: e.clientX, lastY: e.clientY, lastT: performance.now(), vx: 0, vy: 0,
    });
    targetY = camY; targetAz = az;
  };
  const onPointerMove = (e) => {
    lastPointer.x = e.clientX; lastPointer.y = e.clientY;
    if (!ptr.has) { ptr.px = e.clientX; ptr.py = e.clientY; ptr.has = true; }
    ptr.x = e.clientX; ptr.y = e.clientY; ptr.moved = true;
    if (e.pointerType === 'mouse') { pointerIn = true; hoverDirty = true; }
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (drag.mode === 'pinch' && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      targetZoom = clamp(drag.zoom0 * (drag.pinch0 / d), ZOOM_MIN, ZOOM_MAX);
      touchInteract();
      return;
    }
    if (!drag.active || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.mode && Math.hypot(dx, dy) > 6) drag.mode = Math.abs(dx) > Math.abs(dy) ? 'rot' : 'scroll';
    const now = performance.now();
    const dtp = Math.max(1, now - drag.lastT) / 1000;
    const ivx = (e.clientX - drag.lastX) / dtp, ivy = (e.clientY - drag.lastY) / dtp;
    drag.vx = lerp(drag.vx, ivx, 0.35); drag.vy = lerp(drag.vy, ivy, 0.35);
    drag.lastX = e.clientX; drag.lastY = e.clientY; drag.lastT = now;
    if (drag.mode === 'rot') {
      az = targetAz = drag.az0 - (dx / view.w) * Math.PI * 1.1;
    } else if (drag.mode === 'scroll') {
      camY = targetY = clampY(drag.y0cam + dy * unitsPerPx());
    }
    touchInteract();
  };
  const onPointerUp = (e) => {
    const had = pointers.delete(e.pointerId);
    if (!had) return;
    if (drag.mode === 'pinch') { if (pointers.size === 0) drag.mode = null; drag.active = false; return; }
    if (!drag.active || e.pointerId !== drag.id) return;
    drag.active = false;
    const stale = performance.now() - drag.lastT > 90;
    if (drag.mode === 'scroll' && !stale) {
      targetY = clampY(camY + drag.vy * unitsPerPx() * 0.35);
      camLambda = 3.5;
    } else if (drag.mode === 'rot' && !stale) {
      targetAz = az - (drag.vx / view.w) * Math.PI * 1.1 * 0.35;
      camLambda = 3.5;
    } else if (!drag.mode) {
      const b = pick(e.clientX, e.clientY);
      if (b) {
        knock(b, (Math.random() < 0.5 ? -1 : 1) * (0.9 + Math.random() * 0.5), 0.5);
        selectCbs.forEach((cb) => { try { cb(b.wish); } catch (err) { console.error(err); } });
      }
    }
    drag.mode = null;
    lastInteract = time;
  };
  const onPointerLeave = () => { pointerIn = false; ptr.has = false; setHover(null); };
  const onWheel = (e) => {
    e.preventDefault();
    const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? view.h : 1;
    const dx = e.deltaX * k, dy = e.deltaY * k;
    if (e.ctrlKey) {
      targetZoom = clamp(targetZoom * Math.exp(dy * 0.006), ZOOM_MIN, ZOOM_MAX);
    } else if (Math.abs(dx) > Math.abs(dy)) {
      targetAz -= (dx / view.w) * Math.PI * 0.9;
    } else {
      targetY = clampY(targetY - dy * unitsPerPx());
    }
    touchInteract();
  };
  const onKey = (e) => {
    if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(t.tagName))) return;
    if (document.querySelector('.elka-modal.is-open, .elka-card.is-open, [aria-modal="true"]:not([hidden])')) return;
    const vh = visHAt(camY);
    let dy = 0;
    if (e.key === 'ArrowUp') dy = vh * 0.3;
    else if (e.key === 'ArrowDown') dy = -vh * 0.3;
    else if (e.key === 'PageUp') dy = vh * 0.85;
    else if (e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey)) dy = -vh * 0.85;
    else if (e.key === 'Home') { targetY = yTopLimit; camLambda = 2.5; touchInteract(); camLambda = 2.5; e.preventDefault(); return; }
    else if (e.key === 'End') { targetY = yBottomLimit; touchInteract(); camLambda = 2.5; e.preventDefault(); return; }
    else if (e.key === 'ArrowLeft') { targetAz += 0.35; touchInteract(); e.preventDefault(); return; }
    else if (e.key === 'ArrowRight') { targetAz -= 0.35; touchInteract(); e.preventDefault(); return; }
    else return;
    e.preventDefault();
    targetY = clampY(targetY + dy);
    touchInteract();
    camLambda = 6;
  };
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKey);

  /* ------------------------------------------------------------------ */
  /* Цикл                                                               */
  /* ------------------------------------------------------------------ */

  const eye = new THREE.Vector3();
  const billM = new THREE.Matrix4();
  const swayE = new THREE.Euler();
  const winDir = new THREE.Vector3(), winAxis = new THREE.Vector3();
  const WIN_TURN = 0.38;   // ~22°
  const hangP = new THREE.Vector3();
  const tmpC = new THREE.Color();

  function updateBall(b, dt) {
    if (b.appear < 1) {
      if (b.appearDelay > 0) b.appearDelay -= dt;
      else b.appear = Math.min(1, b.appear + dt / 0.7);
    }
    const slot = b.slot;
    if (slot) b.rCur = damp(b.rCur, slot.rDisp, 4, dt);
    let s = b.rCur;
    if (b.appear < 1) s *= b.appearDelay > 0 ? 0 : easeOutBack(b.appear);
    if (b.removing >= 0) { b.removing += dt; s *= Math.max(0, 1 - b.removing / 0.5); }

    const L = b.rCur + (slot ? slot.thread : THREAD);
    if (b.flying) {
      const f = b.flying;
      f.t += dt / f.dur;
      const k = Math.min(1, f.t);
      const e = 1 - Math.pow(1 - k, 2.2);
      const a = (1 - e) * (1 - e), bb = 2 * (1 - e) * e, c = e * e;
      const p2 = slot ? slot.center : f.p2;
      b.center.set(a * f.p0.x + bb * f.p1.x + c * p2.x, a * f.p0.y + bb * f.p1.y + c * p2.y, a * f.p0.z + bb * f.p1.z + c * p2.z);
      s *= lerp(1.5, 1, e);
      swayE.set(Math.sin(time * 9) * 0.3 * (1 - e), 0, Math.cos(time * 7) * 0.3 * (1 - e));
      b.quat.setFromEuler(swayE);
      hangP.copy(b.center); hangP.y += L;
      f.emitAcc += dt;
      while (f.emitAcc > 0.012) {
        f.emitAcc -= 0.012;
        TMP_V.set((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3);
        emit(b.center, TMP_V, 0.8 + Math.random() * 0.5, 0.1 + Math.random() * 0.12, Math.random() < 0.6 ? f.c1 : f.c2, -0.4);
      }
      if (f.t >= 1) {
        b.flying = null;
        b.base = (slot ? slot.center : b.center).clone();
        knock(b, (Math.random() < 0.5 ? -1 : 1) * 2.2, 0.8);
        for (let i = 0; i < 46; i++) {
          TMP_V.set(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).normalize().multiplyScalar(1.2 + Math.random() * 2.2);
          emit(b.center, TMP_V, 0.7 + Math.random() * 0.6, 0.08 + Math.random() * 0.1, Math.random() < 0.5 ? f.c1 : f.c2, 2.2);
        }
        if (f.onLand) f.onLand();
      }
    } else {
      // плавный переезд при перераскладке
      if (slot) {
        if (!b.base) b.base = slot.center.clone();
        else if (b.base.distanceToSquared(slot.center) > 1e-6) b.base.lerp(slot.center, 1 - Math.exp(-3.5 * dt));
      }
      // маятник с точкой подвеса у ветки: пружина + демпфер, «ветер» — едва заметное покачивание
      if (!reducedMotion) {
        const wx = b.restX + 0.018 * Math.sin(time * 0.83 * b.w + b.ph1) + 0.008 * Math.sin(time * 1.9 + b.ph2);
        const wz = b.restZ + 0.022 * Math.sin(time * 0.67 * b.w + b.ph2) + 0.008 * Math.sin(time * 1.6 + b.ph1);
        b.vX += (-SW_K * (b.sX - wx) - SW_C * b.vX) * dt;
        b.vZ += (-SW_K * (b.sZ - wz) - SW_C * b.vZ) * dt;
        b.sX = clamp(b.sX + b.vX * dt, -SW_MAX, SW_MAX);
        b.sZ = clamp(b.sZ + b.vZ * dt, -SW_MAX, SW_MAX);
      } else { b.sX = b.restX; b.sZ = b.restZ; b.vX = b.vZ = 0; }
      const sc = b.base || b.center;
      hangP.set(sc.x, sc.y + L, sc.z);
      // шарики у краёв силуэта «уходят» в крону: не толпятся по контуру, при вращении выходят вперёд
      // шарики — твёрдые игрушки на ветках: при повороте просто уходят вбок/назад вместе с кроной
      b.vis = 1;
      swayE.set(b.sX, 0, b.sZ);
      b.quat.setFromEuler(swayE);
      TMP_V.set(0, -L, 0).applyQuaternion(b.quat);
      b.center.copy(hangP).add(TMP_V);
    }
    b.scale = s;

    eye.copy(camera.position).sub(b.center).normalize();
    const maxY = 0.62;
    if (eye.y > maxY) { const hl = Math.hypot(eye.x, eye.z) || 1; const kk = Math.sqrt(1 - maxY * maxY) / hl; eye.x *= kk; eye.z *= kk; eye.y = maxY; }
    if (slot && !b.flying) {
      // окно-медальон закреплено на шарике и смотрит наружу от ствола; лёгкий доворот к камере ≤ 22°
      winDir.copy(slot.out);
      const ang = Math.acos(clamp(winDir.dot(eye), -1, 1));
      if (ang > 1e-4) {
        const t = Math.min(1, WIN_TURN / ang);
        winAxis.crossVectors(winDir, eye);
        if (winAxis.lengthSq() < 1e-8) winAxis.set(0, 1, 0); else winAxis.normalize();
        winDir.applyAxisAngle(winAxis, ang * t);
      }
      billM.lookAt(winDir, ZERO, UP);
      b.bill.setFromRotationMatrix(billM).premultiply(b.quat);
    } else {
      billM.lookAt(eye, ZERO, UP);
      b.bill.setFromRotationMatrix(billM);
    }
    if (!b.flying) {
      TMP_V.set(b.center.x, 0, b.center.z).normalize();
      TMP_V2.copy(camera.position).sub(b.center).setY(0).normalize();
      b.facing = TMP_V.dot(TMP_V2);
    } else b.facing = 1;
    b.hang.copy(hangP);
  }

  function writeGroups() {
    let ti = 0;
    const tp = threadGeo.attributes.position.array;
    for (const id of COLOR_IDS) {
      const g = groups[id];
      let n = 0, nG = 0, nS = 0;
      const draw = (b) => {
        if (!b.active || b.scale <= 0.0005) { b.photo.visible = false; if (b.mine) b.mine.visible = false; return; }
        TMP_S.setScalar(b.scale);
        TMP_M.compose(b.center, b.quat, TMP_S);
        if (b.satin) g.satin.setMatrixAt(nS++, TMP_M); else g.sphere.setMatrixAt(nG++, TMP_M);
        g.hat.setMatrixAt(n, TMP_M);
        TMP_M.compose(b.center, b.bill, TMP_S);
        g.ring.setMatrixAt(n, TMP_M);
        g.glass.setMatrixAt(n, TMP_M);
        b.photo.matrix.copy(TMP_M);
        b.photo.matrixWorldNeedsUpdate = true;
        b.photo.visible = b.facing > -0.3;
        TMP_V.set(0, 1.27, 0).applyQuaternion(b.quat).multiplyScalar(b.scale).add(b.center);
        if (ti < maxBalls + 8) {
          tp[ti * 6] = TMP_V.x; tp[ti * 6 + 1] = TMP_V.y; tp[ti * 6 + 2] = TMP_V.z;
          const hp = b.flying ? TMP_V : b.hang;
          tp[ti * 6 + 3] = hp.x; tp[ti * 6 + 4] = Math.max(hp.y, TMP_V.y); tp[ti * 6 + 5] = hp.z;
          ti++;
        }
        if (b.mine) {
          b.mine.visible = true;
          b.mine.position.copy(b.center);
          b.mine.quaternion.copy(b.bill);
          b.mine.scale.setScalar(b.scale);
          const fl = b.mineOff ? 0 : (0.75 + 0.25 * Math.sin(time * 4.2 + b.ph2) + 0.12 * Math.sin(time * 11.3 + b.ph1)) * g.dim;
          b.mine.material.color.setRGB(1.6 * fl, 1.2 * fl, 0.55 * fl);
        }
        n++;
      };
      for (const b of g.list) if (n < maxBalls + 8) draw(b);
      for (const b of dying) if (b.color === id && n < maxBalls + 8) draw(b);
      for (const im of [g.ring, g.hat, g.glass]) { im.count = n; im.instanceMatrix.needsUpdate = true; }
      g.sphere.count = nG; g.sphere.instanceMatrix.needsUpdate = true;
      g.satin.count = nS; g.satin.instanceMatrix.needsUpdate = true;
    }
    threadGeo.setDrawRange(0, ti * 2);
    threadGeo.attributes.position.needsUpdate = true;
  }

  function applyDim(dt) {
    for (const id of COLOR_IDS) {
      const g = groups[id];
      const prev = g.dim;
      g.dim = damp(g.dim, g.dimTarget, 8, dt);
      if (Math.abs(g.dim - g.dimTarget) < 0.002) g.dim = g.dimTarget;
      if (prev === g.dim && !g._dirtyDim) continue;
      g._dirtyDim = false;
      const transparent = g.dim < 0.999;
      for (const m of [g.sphereMat, g.satinMat, g.ringMat, g.hatMat]) {
        if (m.transparent !== transparent) { m.transparent = transparent; m.depthWrite = !transparent || g.dim > 0.6; m.needsUpdate = true; }
        m.opacity = g.dim;
      }
      g.glassMat.opacity = 0.85 * g.dim;
      for (const b of g.list) {
        if (b.photoMat.transparent !== transparent) { b.photoMat.transparent = transparent; b.photoMat.needsUpdate = true; }
        b.photoMat.opacity = g.dim;
      }
    }
  }

  let raf = 0, paused = false, disposed = false, lastT = performance.now();
  let texTimer = 0;
  let lastReport = { y: NaN, h: NaN };

  function frame(now) {
    raf = 0;
    if (paused || disposed) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000));
    lastT = now;
    time += dt;

    // камера
    if (introT < 1) {
      introT = Math.min(1, introT + dt / 2.4);
      const e = 1 - Math.pow(1 - introT, 3);
      camY = targetY = yTopLimit + (1 - e) * 2.2;
      az = targetAz = START_AZ - (1 - e) * 0.9;
      if (introT >= 1) { camY = targetY = yTopLimit; lastInteract = time - 3; }
    } else {
      const idle = time - lastInteract;
      if (!drag.active && !reducedMotion && idle > 6) targetAz += dt * 0.07;
      if (!drag.active) {
        camY = damp(camY, targetY, camLambda, dt);
        az = damp(az, targetAz, camLambda, dt);
      }
    }
    zoom = damp(zoom, targetZoom, 8, dt);
    placeCamera();
    const visH = visHAt(camY);

    // шейдерные часы
    for (const m of glowMats) m.uniforms.uTime.value = time;
    snowMat.uniforms.uTime.value += dt * (reducedMotion ? 0.35 : 1);
    snowMat.uniforms.uFloor.value = camY - 9;

    // сегменты кроны
    updateSegments(visH);
    // звезда
    star.visible = camY > -visH * 2.5;
    starMesh.rotation.y = reducedMotion ? 0 : Math.sin(time * 0.45) * 0.18;   // ±8°: блики переливаются по граням
    starRays.material.rotation = time * 0.08;
    starRays2.material.rotation = -time * 0.13;
    starLight.intensity = 0.8;

    pointerPush(dt);
    // шарики: обновляем только окно видимости ± экран
    const winTop = camY + visH * 1.3 + 1, winBot = camY - visH * 1.3 - 1;
    for (const b of balls.values()) {
      const y = b.flying ? camY : b.base ? b.base.y : b.slot ? b.slot.center.y : b.center.y;
      b.active = !!b.flying || (y < winTop && y > winBot) || focus.ball === b;
      if (b.active) updateBall(b, dt);
    }
    for (const b of dying) {
      b.active = true;
      updateBall(b, dt);
      if (b.removing > 0.55) destroyBall(b);
    }
    updateLabels(dt);
    // текстуры: грузим рядом, освобождаем далеко
    texTimer -= dt;
    if (texTimer <= 0) {
      texTimer = 0.25;
      const near = visH * 1.0 + 1.5, far = visH * 1.7 + 2;
      for (const b of balls.values()) {
        const y = b.flying ? camY : (b.slot ? b.slot.center.y : b.center.y);
        const d = Math.abs(y - camY);
        if (b.flying || d < near) wantTexture(b);
        else if (d > far && (b.tex || b.texState === 'queued' || b.texState === 'loading')) dropTexture(b);
      }
    }
    pumpLoads();
    applyDim(dt);
    writeGroups();

    if (focus.ball && focus.t < focus.dur) {
      focus.t += dt;
      const b = focus.ball;
      const k = focus.t / focus.dur;
      focusGlow.position.copy(b.center);
      focusGlow.scale.setScalar(b.scale * (4.2 + Math.sin(focus.t * 6) * 0.5));
      focusGlow.material.color.copy(PAL[b.color].light).lerp(TMP_COL_GOLD, 0.5);
      focusGlowMat.opacity = (0.55 + 0.35 * Math.sin(focus.t * 6)) * Math.sin(Math.PI * Math.min(1, k)) * 1.2;
    } else focusGlow.visible = false;

    if (hoverDirty && pointerIn && !drag.mode) { hoverDirty = false; setHover(pick(lastPointer.x, lastPointer.y)); }

    updateFx(dt);

    // событие прокрутки
    if (Math.abs(camY - lastReport.y) > 0.003 || bottomS !== lastReport.h) {
      lastReport = { y: camY, h: bottomS };
      const info = { progress: progressOf(camY), height: bottomS, screens: bottomS / Math.max(0.1, visH) };
      scrollCbs.forEach((cb) => { try { cb(info); } catch (e) { console.error(e); } });
    }

    updateBackground();
    for (const l of lamps) {
      l.position.set(l.userData.x, l.userData.y, crownR(Math.max(1.5, -camY)) + 0.35);
      l.intensity = 1.2 * (0.85 + 0.15 * Math.sin(time * 2.3 + l.userData.ph));
    }
    finish.uniforms.uTime.value = time;
    composer.render(dt);
    autoQuality(dt);
  }
  const TMP_COL_GOLD = new THREE.Color(0xffe2a0);

  // автоснижение качества: fps < 45 дольше 2 с
  let fpsAcc = 0, fpsFrames = 0, lowFor = 0, warmup = 0;
  function autoQuality(dt) {
    if (qName === 'low' || opts.quality) return;
    warmup += dt; if (warmup < 3) return;
    fpsAcc += dt; fpsFrames++;
    if (fpsAcc >= 0.5) {
      const fps = fpsFrames / fpsAcc;
      lowFor = fps < 45 ? lowFor + fpsAcc : 0;
      fpsAcc = 0; fpsFrames = 0;
      if (lowFor >= 2) setQuality('low');
    }
  }
  function setQuality(name) {
    if (!QUALITY[name] || name === qName) return;
    qName = name; Q = QUALITY[name];
    setMsaa(Q.msaa);
    fxaa.enabled = Q.fxaa;
    finish.uniforms.uGrain.value = Q.grain;
    for (const l of lamps) l.visible = Q.lamps;
    rebuildAll++;
    resize();
  }

  function start() {
    if (raf || paused || disposed) return;
    lastT = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function resize() {
    const { w, h } = viewSize();
    renderer.setPixelRatio(dprFor());
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dprFor());
    composer.setSize(w, h);
    const pr = dprFor();
    fxaa.material.uniforms.resolution.value.set(1 / (w * pr), 1 / (h * pr));
    const prog = progressOf(camY);
    computeView();
    if (introT >= 1) { camY = targetY = lerp(yTopLimit, yBottomLimit, prog); }
    const sz = renderer.getDrawingBufferSize(new THREE.Vector2());
    const pxScale = sz.y / (2 * view.tanH);
    for (const m of glowMats) m.uniforms.uScale.value = pxScale;
    snowMat.uniforms.uScale.value = pxScale;
    fx.mat.uniforms.uScale.value = pxScale;
    if (!raf && !paused && !disposed) { placeCamera(); updateBackground(); composer.render(0); }
  }
  const ro = new ResizeObserver(() => resize());
  ro.observe(container);

  buildTiers();
  buildCore();
  base.position.y = baseY();
  computeView();
  camY = targetY = yTopLimit + (reducedMotion ? 0 : 2.2);
  resize();
  placeCamera();
  updateSegments(visHAt(camY), 99);

  const onVis = () => {
    if (document.hidden) { if (raf) cancelAnimationFrame(raf); raf = 0; }
    else start();
  };
  document.addEventListener('visibilitychange', onVis);
  await Promise.race([loadBackground(), new Promise((r) => setTimeout(r, 2500))]);
  try { renderer.compile(scene, camera); } catch (e) { /* noop */ }
  start();

  /* ------------------------------------------------------------------ */
  /* Публичный API                                                      */
  /* ------------------------------------------------------------------ */

  function setWishes(wishes) {
    const list = (Array.isArray(wishes) ? wishes : []).filter((w) => w && w.id != null).slice(0, maxBalls);
    const keep = new Set(list.map((w) => String(w.id)));
    for (const b of [...balls.values()]) if (!keep.has(b.id)) destroyBall(b);
    const first = order.length === 0;
    const next = [];
    const seen = new Set();
    for (const w of list) {
      const id = String(w.id);
      if (seen.has(id)) continue;
      seen.add(id);
      let b = balls.get(id);
      if (b) { b.wish = w; if (w.mine) attachMine(b); }
      else {
        b = makeBall(w);
        b._fresh = true;
      }
      next.push(b);
    }
    order = next;
    assignAll();
    const vh = visHAt(camY);
    for (const b of order) {
      if (!b.base || first) { b.base = b.slot.center.clone(); b.rCur = b.slot.rDisp; }
      if (b._fresh) {
        b._fresh = false;
        // появляются «каскадом» только шарики рядом с камерой
        const d = Math.abs(b.slot.center.y - camY);
        if (!reducedMotion && d < vh * 1.5) { b.appear = 0; b.appearDelay = (first ? 0.4 : 0) + d * 0.18 + Math.random() * 0.25; }
      }
    }
  }

  function addWish(wish, { animate = true } = {}) {
    if (!wish || wish.id == null) return;
    const id = String(wish.id);
    if (balls.has(id)) {
      const b = balls.get(id); b.wish = { ...b.wish, ...wish }; if (wish.mine) attachMine(b);
      if (animate || wish.mine) focusBall(b);
      return;
    }
    if (balls.size >= maxBalls) {
      let oldest = null;
      for (const b of balls.values()) {
        if (b.flying) continue;
        if (!oldest || (b.wish.created || 0) < (oldest.wish.created || 0)) oldest = b;
      }
      if (oldest) removeBall(oldest, true);
    }
    const w = { ...wish, created: wish.created || Math.floor(Date.now() / 1000) };
    const b = makeBall(w);
    order.unshift(b);
    // свободный слот в верхней зоне, ближе к видимой стороне
    // свободное место у верха видимой зоны, на лицевой стороне; иначе — в верхней зоне ёлки
    const camDir = TMP_V2.set(Math.sin(az), 0, Math.cos(az));
    const vh = visHAt(camY);
    let best = null, bs = -Infinity;
    const lastS = bottomS - 0.9;
    for (let i = slotIndexAt(-camY - vh * 0.45); i < slots.length && slots[i].s < Math.min(lastS, -camY + vh * 0.3); i++) {
      const sl = slots[i];
      if (sl.ball) continue;
      const f = sl.out.dot(camDir);
      if (f < 0.55) continue;
      const sc = f * 0.8 + sl.hang.y * 0.35;
      if (sc > bs) { bs = sc; best = sl; }
    }
    if (!best) {
      const zoneEnd = Math.min(slots.length, Math.max(TOP_ZONE, slotIndexAt(HC + 4)));
      for (let i = 0; i < zoneEnd; i++) {
        const sl = slots[i]; if (sl.ball) continue;
        const sc = sl.out.dot(camDir) * 1.5 - sl.s * 0.3;
        if (sc > bs) { bs = sc; best = sl; }
      }
    }
    const free = best ? [best] : [];
    if (free.length) {
      b.slot = best; best.ball = b;
      ensureSlots(slots.length);
      setBottom(Math.max(bottomS, MIN_DEPTH));
      recomputeLayout();
    } else {
      assignAll();
    }
    b.base = b.slot.center.clone();
    b.rCur = b.slot.rDisp;
    const fly = animate && !reducedMotion;
    if (!fly) {
      b.appear = reducedMotion ? 1 : 0;
      if (animate || w.mine) focusBall(b, { instant: reducedMotion });
      return;
    }
    // камера едет к слоту, шарик прилетает сверху экрана (относительно конечного ракурса)
    focusBall(b);
    focus.ball = null; focusGlow.visible = false;
    const ty = targetY, ta = targetAz;
    const d = distAt(ty);
    const right = new THREE.Vector3(Math.cos(ta), 0, -Math.sin(ta));
    const toCam = new THREE.Vector3(Math.sin(ta), 0, Math.cos(ta));
    const halfH = d * view.tanH;
    const side = Math.random() < 0.5 ? -1 : 1;
    const p0 = new THREE.Vector3(0, ty, 0).addScaledVector(toCam, d * 0.35).addScaledVector(UP, halfH * 1.25).addScaledVector(right, side * halfH * Math.min(1.3, view.aspect) * 0.8);
    const p2 = b.slot.center;
    const p1 = p0.clone().lerp(p2, 0.5).addScaledVector(toCam, 1.6).addScaledVector(right, -side * 1.0); p1.y += 0.8;
    b.flying = {
      t: 0, dur: 1.9, p0, p1, p2: p2.clone(), emitAcc: 0,
      c1: new THREE.Color(1.0, 0.85, 0.55), c2: PAL[b.color].light.clone().lerp(new THREE.Color(1, 1, 1), 0.3),
      onLand: () => { focus.ball = b; focus.t = 0; focusGlow.visible = true; },
    };
    b.center.copy(p0);
    b.active = true;
    lastInteract = time + 2.5;
    wantTexture(b);
  }

  function focusWish(id) {
    const b = balls.get(String(id));
    if (!b) return false;
    if (!b.flying) focusBall(b);
    return true;
  }

  function setFilter(colorId) {
    const c = colorId && COLOR_IDS.includes(colorId) ? colorId : null;
    for (const id of COLOR_IDS) groups[id].dimTarget = !c || c === id ? 1 : 0.16;
  }

  function getStats() {
    const byColor = {};
    for (const id of COLOR_IDS) byColor[id] = 0;
    for (const b of balls.values()) byColor[b.color]++;
    return { byColor, total: balls.size };
  }

  function scrollTo(progress, { animate = true } = {}) {
    const p = clamp(Number(progress) || 0, 0, 1);
    targetY = lerp(yTopLimit, yBottomLimit, p);
    introT = 1;
    if (!animate || reducedMotion) camY = targetY;
    camLambda = 2.6;
    lastInteract = time;
  }

  function setPaused(p) {
    paused = !!p;
    if (paused) { if (raf) cancelAnimationFrame(raf); raf = 0; }
    else if (!document.hidden) start();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (raf) cancelAnimationFrame(raf); raf = 0;
    ro.disconnect();
    document.removeEventListener('visibilitychange', onVis);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
    canvas.removeEventListener('pointerleave', onPointerLeave);
    canvas.removeEventListener('wheel', onWheel);
    window.removeEventListener('keydown', onKey);
    for (const b of [...balls.values(), ...dying]) destroyBall(b);
    pending.length = 0;
    scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
    for (const d of disposables) { try { d.dispose(); } catch (e) { /* noop */ } }
    mineMatBase.dispose();
    envTex.dispose();
    pmrem.dispose();
    composer.dispose();
    for (const L of bgLayers) { bgScene.remove(L.mesh); fgScene.remove(L.mesh); }
    renderer.dispose();
    selectCbs.clear(); hoverCbs.clear(); scrollCbs.clear();
    if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
  }

  if (opts.debug) window.__segs = () => segPool.map((x) => [x.k, x.group.visible, x.branch.count, x.branches.length]);
  if (opts.debug) window.__hide = (what) => {
    if (what === 'low' || what === 'high') { setQuality(what); return; }
    if (what === 'msaa0') setMsaa(0);
    if (what === 'lamps') lamps.forEach((l) => { l.visible = false; });
    if (what === 'snow') snowMat.uniforms.uOpacity.value = 0;
    if (what === 'glow') glowMats.forEach((m) => { m.uniforms.uOpacity.value = 0; });
    if (what === 'bloom') bloom.enabled = false;
    if (what === 'glass') COLOR_IDS.forEach((id) => { groups[id].glass.visible = false; });
    if (what === 'mine') balls.forEach((b) => { b.mineOff = true; });
  };
  if (opts.debug) window.__dbg = () => {
    let act = 0, near = 0; const ys = [];
    for (const b of balls.values()) { if (b.active) act++; const y = b.base ? b.base.y : NaN; if (Math.abs(y - camY) < 2) { near++; if (ys.length < 8) ys.push([+y.toFixed(2), b.slot && b.slot.k, +b.scale.toFixed(2), b.facing.toFixed(2)]); } }
    let tex = 0; for (const b of balls.values()) if (b.tex) tex++;
    return JSON.stringify({ q: qName, dpr: renderer.getPixelRatio(), tex, segs: segPool.length, camY, act, near, ys, slots: slots.length, bottomS, order: order.length });
  };
  return {
    setWishes,
    addWish,
    focusWish,
    onSelect(cb) { if (typeof cb === 'function') selectCbs.add(cb); return () => selectCbs.delete(cb); },
    onHover(cb) { if (typeof cb === 'function') hoverCbs.add(cb); return () => hoverCbs.delete(cb); },
    onScroll(cb) {
      if (typeof cb !== 'function') return () => {};
      scrollCbs.add(cb);
      try { cb({ progress: progressOf(camY), height: bottomS, screens: bottomS / Math.max(0.1, visHAt(camY)) }); } catch (e) { console.error(e); }
      return () => scrollCbs.delete(cb);
    },
    scrollTo,
    scrollToTop(opts2) { scrollTo(0, opts2); },
    setPaused,
    setFilter,
    getStats,
    dispose,
  };
}
