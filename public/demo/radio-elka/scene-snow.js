// «Ёлка радио» — минималистичный «снежный» вариант сцены.
// Ёлка-треугольник из белых кругов и снежинок на голубом фоне (фон рисует CSS), сверху белая звезда.
// Часть кругов — шарики с фото (wish). ES-модуль, three@0.170.0. API совпадает со scene.js:
// export async function createTreeScene(container, opts) → {setWishes, addWish, focusWish, onSelect, onHover,
//   setPaused, setFilter, getStats, dispose, onScroll, scrollTo, scrollToTop}
import * as THREE from 'three';

/* ------------------------------------------------------------------ */
/* Константы                                                           */
/* ------------------------------------------------------------------ */

const COLOR_IDS = ['ruby', 'gold', 'sapphire', 'emerald', 'silver'];
const DEFAULT_PALETTE = {
  ruby: { base: '#C8102E' },
  gold: { base: '#E2A93B' },
  sapphire: { base: '#1F4FB8' },
  emerald: { base: '#157A4F' },
  silver: { base: '#C9D1DC' },
};

// Мир — в «дизайн-пикселях»: 1 единица = s CSS-px (s = 1 на 1440×900, ≈0.72 на телефоне).
const FOV = 20;
const STAR_R = 73;          // радиус звезды (центр звезды — y = 0)
const TIP = 30;             // вершина силуэта (глубина от центра звезды)
const SLOPE = 0.62;         // полуширина / глубина: на первом экране ёлка ≈ 60% ширины десктопа
const BAND = 140;           // высота полосы генерации
const PHOTO_START = 130;    // с какой глубины начинаются круги с фото
const MIN_DEPTH = 1000;      // минимальная высота ёлки (даже без поздравлений)
const MAX_LOADS = 6;
const MAX_TEX = 170;
const DIM_ALPHA = 0.26;
const STAR_IN = 0.56;        // внутренний радиус звезды (доля) — вписанная окружность пятиугольника ≈ 0.45·R
// маятник: ≈0.9 Гц, затухание ≈1.8 с, амплитуда 6–10°
const SW_K = 32, SW_C = 4.2, SW_MAX = 0.19, PIVOT = 1.17;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (cur, target, lambda, dt) => lerp(cur, target, 1 - Math.exp(-lambda * dt));
const softMin = (a, b, k) => 0.5 * (a + b - Math.sqrt((a - b) * (a - b) + k * k));
const fract = (x) => x - Math.floor(x);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hexRGB(h) {
  h = String(h || '#ffffff').trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16) || 0;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
const rgbCss = (c, a = 1) => `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${a})`;
const mixRGB = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

function normalizePalette(p, dark = true) {
  const out = {};
  for (const id of COLOR_IDS) {
    const src = (p && p[id]) || DEFAULT_PALETTE[id];
    const base = hexRGB(typeof src === 'string' ? src : src.base || DEFAULT_PALETTE[id].base);
    const dark = src && src.dark ? hexRGB(src.dark) : mixRGB(base, [0.05, 0.08, 0.16], 0.4);
    // кольцо: серебро на голубом фоне почти не видно — берём его тёмный оттенок
    const ring = id === 'silver' ? mixRGB(base, dark, 0.55) : base;
    const tint = mixRGB(base, [1, 1, 1], 0.78);
    const body = dark ? mixRGB(base, [1, 1, 1], id === 'silver' ? 0.0 : 0.08) : mixRGB(base, [1, 1, 1], id === 'silver' ? 0.25 : 0.6);
    const cap = dark ? [0.86, 0.84, 0.78] : mixRGB(mixRGB(base, [1, 1, 1], 0.35), [0.85, 0.88, 0.94], 0.35);
    out[id] = { base, dark, ring, tint, body, cap, css: rgbCss(base), tintCss: rgbCss(tint) };
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Canvas-текстуры                                                     */
/* ------------------------------------------------------------------ */

function makeCanvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

/** 4 варианта плоских 6-лучевых снежинок в атласе 2×2 (белые линии, альфа — форма). */
function flakeAtlas() {
  const S = 1024, C = 512;
  const c = makeCanvas(S); const g = c.getContext('2d');
  g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
  const R = 222;
  for (let v = 0; v < 4; v++) {
    g.save();
    g.translate((v % 2) * C + C / 2, Math.floor(v / 2) * C + C / 2);
    drawFlake(g, R, v);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
function drawFlake(g, R, v) {
  const lw = R * (v === 3 ? 0.072 : 0.085);
  g.lineWidth = lw;
  const br = (pos, len, ang) => {
    const a = (ang * Math.PI) / 180;
    g.moveTo(0, -R * pos); g.lineTo(Math.sin(a) * R * len, -R * pos - Math.cos(a) * R * len);
    g.moveTo(0, -R * pos); g.lineTo(-Math.sin(a) * R * len, -R * pos - Math.cos(a) * R * len);
  };
  for (let i = 0; i < 6; i++) {
    g.save(); g.rotate((i * Math.PI) / 3);
    g.beginPath();
    g.moveTo(0, -R * 0.12); g.lineTo(0, -R * 0.93);
    if (v === 0) { br(0.42, 0.3, 52); br(0.66, 0.22, 52); }
    else if (v === 1) { br(0.3, 0.2, 48); br(0.52, 0.28, 48); br(0.74, 0.18, 48); }
    else if (v === 2) {
      br(0.5, 0.26, 60);
      // ромб на конце луча
      g.moveTo(0, -R * 0.68); g.lineTo(R * 0.09, -R * 0.8); g.lineTo(0, -R * 0.93); g.lineTo(-R * 0.09, -R * 0.8); g.closePath();
    } else {
      for (let k = 0; k < 5; k++) br(0.3 + k * 0.13, 0.22 - k * 0.035, 45);
    }
    g.stroke();
    g.restore();
  }
  g.beginPath();
  if (v === 0 || v === 3) {
    for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; const x = Math.sin(a) * R * 0.2, y = -Math.cos(a) * R * 0.2; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
    g.closePath(); g.stroke();
  } else if (v === 1) {
    g.arc(0, 0, R * 0.12, 0, Math.PI * 2); g.fill();
    g.beginPath();
    for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3 + Math.PI / 6; const x = Math.sin(a) * R * 0.3, y = -Math.cos(a) * R * 0.3; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
    g.closePath(); g.stroke();
  } else {
    g.arc(0, 0, R * 0.14, 0, Math.PI * 2); g.fill();
  }
}

/** Заглушка, пока фото грузится: светлый оттенок цвета шарика + тонкая снежинка. */
function placeholderCanvas(col, size) {
  const c = makeCanvas(size); const g = c.getContext('2d');
  const gr = g.createRadialGradient(size * 0.4, size * 0.35, size * 0.05, size / 2, size / 2, size * 0.62);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, col.tintCss);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  g.save(); g.translate(size / 2, size / 2);
  g.strokeStyle = rgbCss(col.base, 0.28); g.fillStyle = rgbCss(col.base, 0.28); g.lineCap = 'round'; g.lineJoin = 'round';
  drawFlake(g, size * 0.24, 0);
  g.restore();
  return c;
}

/** Фото (URL, ./seed/*.webp, data:URL) → квадратный canvas, обрезка по центру. */
function loadPhotoCanvas(url, col, size) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!/^data:/i.test(url)) img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      try {
        const c = makeCanvas(size); const g = c.getContext('2d');
        const iw = img.naturalWidth || img.width || 512, ih = img.naturalHeight || img.height || 512;
        const k = Math.max(size / iw, size / ih);
        g.fillStyle = col.tintCss; g.fillRect(0, 0, size, size);
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, (size - iw * k) / 2, (size - ih * k) / 2, iw * k, ih * k);
        resolve(c);
      } catch (e) { reject(e); }
    };
    img.onerror = () => reject(new Error('photo load failed: ' + String(url).slice(0, 80)));
    img.src = url;
  });
}

function loadImg(src) {
  return new Promise((res, rej) => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = rej; im.src = src; });
}
/** Знак партнёра в центре звезды. A — гравировка «тон в тон» по золоту, B — маленькая вставка рубиновой эмали. */
function starInsetCanvas(mark, variant) {
  const S = 512, c = makeCanvas(S), g = c.getContext('2d');
  const C = S / 2;
  const tint = (img, w, col) => {
    const h = w * (img.naturalHeight || img.height) / (img.naturalWidth || img.width);
    const k = makeCanvas(Math.ceil(w), Math.ceil(h)), kg = k.getContext('2d');
    kg.imageSmoothingQuality = 'high';
    kg.drawImage(img, 0, 0, w, h);
    kg.globalCompositeOperation = 'source-in'; kg.fillStyle = col; kg.fillRect(0, 0, k.width, k.height);
    return k;
  };
  if (variant === 'b') {
    // вставка эмали: диск чуть больше знака, тонкий золотой ободок, знак светлым золотом
    const R = S / 2 - 4;
    const rim = g.createLinearGradient(0, 0, S, S);
    rim.addColorStop(0, '#fff1c8'); rim.addColorStop(0.5, '#e2b766'); rim.addColorStop(1, '#a8772a');
    g.fillStyle = rim; g.beginPath(); g.arc(C, C, R, 0, Math.PI * 2); g.fill();
    const Ri = R * 0.9;
    const en = g.createRadialGradient(C - Ri * 0.3, C - Ri * 0.35, Ri * 0.05, C, C, Ri);
    en.addColorStop(0, '#9a1a30'); en.addColorStop(0.7, '#7A0F22'); en.addColorStop(1, '#4e0814');
    g.fillStyle = en; g.beginPath(); g.arc(C, C, Ri, 0, Math.PI * 2); g.fill();
    if (mark) { const w = Ri * 1.32, m = tint(mark, w, '#FFE7B0'); g.drawImage(m, C - m.width / 2, C - m.height / 2); }
    const hl = g.createRadialGradient(C - Ri * 0.4, C - Ri * 0.5, 0, C - Ri * 0.4, C - Ri * 0.5, Ri * 0.6);
    hl.addColorStop(0, 'rgba(255,255,255,0.22)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = hl; g.beginPath(); g.arc(C, C, Ri, 0, Math.PI * 2); g.fill();
    return c;
  }
  // A: логотип РЗС как есть (цветной шар), с мягкой тенью — посажен в центр звезды
  if (mark) {
    const w = S * 0.9, h = w * mark.height / mark.width;
    g.save(); g.shadowColor = 'rgba(90,55,10,0.45)'; g.shadowBlur = S * 0.04; g.shadowOffsetY = S * 0.012;
    g.imageSmoothingQuality = 'high';
    g.drawImage(mark, C - w / 2, C - h / 2, w, h);
    g.restore();
  }
  return c;
  // старая гравировка (не используется)
  if (mark) {
    const w = S * 0.96, o = S * 0.012;
    const light = tint(mark, w, 'rgba(255,246,214,0.85)');
    const dark = tint(mark, w, 'rgba(70,42,8,0.6)');
    const main = tint(mark, w, '#9A6A1E');
    const x = C - main.width / 2, y = C - main.height / 2;
    g.drawImage(light, x + o, y + o);
    g.drawImage(dark, x - o, y - o);
    g.globalAlpha = 0.85; g.drawImage(main, x, y); g.globalAlpha = 1;
  }
  return c;
}

/* ------------------------------------------------------------------ */
/* Шейдеры (всё в sRGB «как нарисовано»: без тонмаппинга)             */
/* ------------------------------------------------------------------ */

// Общее поле смещений: «дыхание» + расступание вокруг наведённого шарика + волна от приземления.
const FIELD_GLSL = /* glsl */`
uniform float uTime;
uniform float uIntro;
uniform vec4 uHov;   // x, y, r, k
uniform vec4 uWave;  // x, y, r, age
vec2 fieldOff(vec2 c, float ph, float amp) {
  float fr = 0.8 + fract(ph * 3.1) * 0.5;
  vec2 o = amp * vec2(sin(uTime * 0.7 * fr + ph), cos(uTime * 0.55 * fr + ph * 1.7));
  vec2 d = c - uHov.xy; float L = length(d);
  if (uHov.w > 0.001 && L > uHov.z * 0.6) o += d / L * uHov.w * 4.0 * (1.0 - smoothstep(uHov.z * 1.2, uHov.z * 3.2, L));
  vec2 dw = c - uWave.xy; float Lw = length(dw);
  if (uWave.w < 2.0 && Lw > uWave.z * 0.6) {
    float env = exp(-uWave.w * 2.6) * sin(min(uWave.w * 7.0, 3.14159));
    o += dw / Lw * 9.0 * env * (1.0 - smoothstep(uWave.z * 1.3, uWave.z * 4.0, Lw));
  }
  return o;
}
float introK(float delay) {
  float k = clamp((uIntro - delay) / 0.7, 0.0, 1.0);
  return 1.0 - pow(1.0 - k, 3.0);
}
`;

const INST_VS = /* glsl */`
attribute vec4 aAnim;   // phase, amp, spin, variant
attribute float aDelay;
attribute vec2 aShade;  // яркость по глубине (0.83…1), прозрачность дальнего слоя
attribute vec2 aPar;    // параллакс при скролле: коэффициент глубины (−1 дальний…1 ближний), допустимый сдвиг
uniform vec2 uShift;    // смещение тени в долях радиуса
uniform float uPad;
uniform float uPar;     // запаздывание скролла (мировые ед.), 0 в покое
uniform float uSpin;    // накопленный поворот снежинок от скорости скролла
varying vec2 vP;
varying float vVar;
varying vec2 vShade;
${FIELD_GLSL}
void main() {
  vec3 c = instanceMatrix[3].xyz;
  float s = length(instanceMatrix[0].xyz) * introK(aDelay);
  vec2 p = position.xy;
  float sd = fract(aAnim.x * 13.7) > 0.5 ? 1.0 : -1.0;
  float a = aAnim.z * uTime + aAnim.x * 6.2831 + uSpin * sd * (0.6 + fract(aAnim.x * 7.3) * 0.8);
  float ca = cos(a), sa = sin(a);
  vec2 pr = vec2(ca * p.x - sa * p.y, sa * p.x + ca * p.y);
  vec2 o = fieldOff(c.xy, aAnim.x * 6.2831, aAnim.y);
  o.y += clamp(-aPar.x * 0.04 * uPar, -aPar.y, aPar.y);
  vec3 wp = vec3(c.xy + o + pr * s + uShift * s, c.z);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(wp, 1.0);
  vP = p;
  vVar = aAnim.w;
  vShade = aShade;
}
`;

// Белый матовый «фарфоровый» круг: мягкий купол, свет сверху-слева.
const DISC_FS = /* glsl */`
varying vec2 vP;
varying vec2 vShade;
void main() {
  float r = length(vP);
  float far = 1.0 - vShade.y;
  float aa = fwidth(r) * 1.1 + far * 0.18;      // дальние — мягче
  float a = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
  if (a < 0.002) discard;
  vec3 n = normalize(vec3(vP, sqrt(max(0.0, 1.0 - r * r)) * 1.5));
  float dif = dot(n, normalize(vec3(-0.45, 0.62, 0.64)));
  vec3 col = mix(vec3(0.80, 0.86, 0.945), vec3(1.0), smoothstep(-0.15, 0.82, dif));
  col *= vShade.x;
  col = mix(vec3(dot(col, vec3(0.299, 0.587, 0.114))), col, 0.75 + 0.25 * vShade.x);
  a *= vShade.y;
  gl_FragColor = vec4(col * a, a);
}
`;
const DISC_SHADOW_FS = /* glsl */`
varying vec2 vP;
uniform float uAlpha;
uniform vec3 uShCol;
uniform float uShR;
void main() {
  float r = length(vP);
  float a = uAlpha * (1.0 - smoothstep(0.55, uShR, r));
  gl_FragColor = vec4(uShCol * a, a);
}
`;
const FLAKE_FS = /* glsl */`
varying vec2 vP;
varying float vVar;
varying vec2 vShade;
uniform sampler2D uMap;
uniform float uBias;
uniform vec3 uColor;
uniform float uAlpha;
void main() {
  vec2 uv = vP * 0.5 + 0.5;
  vec2 cell = vec2(mod(vVar, 2.0), 1.0 - floor(vVar / 2.0));
  float far = 1.0 - vShade.y;
  float a = texture2D(uMap, (uv + cell) * 0.5, uBias + far * 2.2).a * uAlpha * vShade.y;
  if (a < 0.003) discard;
  gl_FragColor = vec4(uColor * vShade.x * a, a);
}
`;

const PHOTO_VS = /* glsl */`
varying vec2 vP;
void main() {
  vP = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const PHOTO_FS = /* glsl */`
varying vec2 vP;
uniform sampler2D uMap;
uniform vec3 uRing;
uniform vec3 uBody;
uniform vec3 uCap;
uniform float uOpacity;
uniform float uMine;
uniform float uPulse;
uniform float uPulseT;
uniform float uTime;
uniform float uHover;
uniform vec3 uShCol;
uniform vec2 uShOff;
uniform float uShA;
uniform float uSpecK;
uniform float uShade;
uniform float uRot;
uniform float uContactA;
vec4 over(vec4 top, vec4 bot) { return top + bot * (1.0 - top.a); }
void main() {
  vec2 p = vP;
  float r = length(p);
  float aa = fwidth(r) * 1.1;
  // мягкая контактная тень
  float sd = length(p - uShOff);
  float sh = (uShA + 0.06 * uHover) * (1.0 - smoothstep(0.62, 1.38, sd));
  vec4 acc = vec4(uShCol * sh, sh);
  // лёгкая контактная тень под игрушкой (в тёмной теме — едва заметная тёмная)
  if (uContactA > 0.0) {
    float csd = length((p - vec2(0.05, -0.15)) * vec2(1.0, 1.15));
    float cs = uContactA * (1.0 - smoothstep(0.72, 1.28, csd));
    acc = over(vec4(vec3(0.0, 0.01, 0.04) * cs, cs), acc);
  }
  // «мой» шарик: светящееся белое кольцо с мерцанием
  if (uMine > 0.001) {
    float tw = 0.72 + 0.28 * sin(uTime * 2.6) * sin(uTime * 1.3 + 1.0);
    // тонкое полупрозрачное кольцо чуть поодаль от игрушки + лёгкое свечение
    float lw = max(0.012, fwidth(r) * 0.9);
    float line = exp(-pow((r - 1.24) / lw, 2.0)) * 0.45;
    float glow = (exp(-pow((r - 1.24) / 0.09, 2.0)) * 0.16 + line) * tw * uMine;
    glow = clamp(glow, 0.0, 1.0);
    acc = over(vec4(vec3(glow), glow), acc);
  }
  // пульсация фокуса — мягкие расходящиеся волны
  if (uPulse > 0.001) {
    for (int i = 0; i < 2; i++) {
      float f = fract(uPulseT * 0.75 + float(i) * 0.5);
      float pr = 1.1 + f * 0.42;
      float a = exp(-pow((r - pr) / 0.045, 2.0)) * (1.0 - f) * uPulse * 0.95;
      acc = over(vec4(vec3(a), a), acc);
    }
  }
  // освещение в мировой системе: при качании блики остаются «на месте» относительно света
  float cr = cos(uRot), sr = sin(uRot);
  vec2 pw = vec2(cr * p.x - sr * p.y, sr * p.x + cr * p.y);
  vec3 Ld = normalize(vec3(-0.45, 0.62, 0.64));
  vec2 L2 = normalize(vec2(-0.6, 0.8));
  // колпачок и петелька — металл: светлая полоса, тёмные края
  vec2 cp = p - vec2(0.0, 0.985);
  float capW = 0.2, capH = 0.1;
  vec2 q = abs(cp) - vec2(capW - 0.04, capH - 0.04);
  float capD = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.04;
  float cap = 1.0 - smoothstep(-aa, aa, capD);
  float cx = cp.x / capW;
  float capShade = 0.55 + 0.55 * exp(-pow((cx + 0.28) / 0.22, 2.0)) + 0.18 * exp(-pow((cx - 0.55) / 0.12, 2.0));
  capShade *= 1.0 - 0.35 * smoothstep(0.55, 1.0, abs(cx));
  capShade *= 0.92 + 0.08 * sin(cp.x * 90.0);   // рифление
  vec3 capCol = min(uCap * capShade, vec3(1.0));
  vec2 lp = p - vec2(0.0, 1.17);
  float loopD = abs(length(lp) - 0.085) - 0.022;
  float loopA = 1.0 - smoothstep(-aa, aa, loopD);
  float loopShade = 0.6 + 0.5 * max(0.0, dot(normalize(lp + 1e-5), L2));
  acc = over(vec4(min(uCap * loopShade, vec3(1.0)) * loopA, loopA), acc);
  acc = over(vec4(capCol * cap, cap), acc);
  // стеклянный шар: цветное кольцо-тор, фото прямо в кольце (без белой оправы), линза, блик
  float aw = fwidth(r) * 1.3;                     // сглаживание краёв ≈ 1–1.5 px
  float body = 1.0 - smoothstep(1.0 - aw, 1.0 + aw * 0.5, r);
  const float RI = 0.77;                          // радиус фото (кольцо 0.77…1.0 — след не меняется)
  vec2 u = pw / max(r, 1e-4);
  // кольцо: плавный свет сверху-слева → вниз-вправо по всей ширине, без тёмных линий по краям;
  // поперечный объём — очень мягкий и широкий, блик — размытая полоса по верху
  float rm = (RI + 1.0) * 0.5, rw = (1.0 - RI) * 0.5;
  float t = clamp((r - rm) / rw, -1.0, 1.0);
  float side = dot(u, L2);                          // −1 низ-право … 1 верх-лево
  vec3 ring = uBody * (0.8 + 0.26 * smoothstep(-1.0, 1.0, side));
  ring *= 1.0 - 0.07 * t * t;
  float band = exp(-pow((t + 0.1) / 0.55, 2.0)) * pow(max(0.0, side), 2.2);
  ring += (vec3(1.0) - ring) * band * (0.22 + uSpecK * 0.18);
  ring = min(ring, vec3(1.0));
  // фото — сферическая линза: бочка ~7%, к краю изображение «обтекает» шар
  vec2 uvp = p / RI;
  float rr = length(uvp);
  const float LK = 0.82;
  float wrap = asin(min(rr, 1.0) * LK) / (max(rr, 1e-4) * asin(LK));
  uvp *= mix(1.0, wrap, 0.5);
  vec3 ph = texture2D(uMap, uvp * 0.5 + 0.5).rgb;
  // мягкая широкая тень от кольца на фото (инсет), без линии
  float lip = smoothstep(0.6, 1.0, rr);
  ph *= 1.0 - lip * lip * (0.18 + 0.14 * clamp(side * 0.5 + 0.5, 0.0, 1.0));
  // отражение цвета кольца по нижней кромке фото (преломление в стекле), мягко
  float rim = smoothstep(0.8, 0.95, rr) * pow(max(0.0, -side), 1.6);
  ph = mix(ph, min(uBody * 1.1 + 0.06, vec3(1.0)), rim * 0.3);
  float inner = 1.0 - smoothstep(RI - aw, RI + aw, r);
  vec3 col = mix(ring, ph, inner);
  // затенение всей сферы к низу-справа (до ~20% у края), без резких границ
  col *= 1.0 - 0.2 * smoothstep(0.0, 1.0, clamp(dot(pw, -L2), 0.0, 1.0));
  // один большой мягкий блик-эллипс сверху-слева (~15%, без края)
  vec2 g = pw - vec2(-0.3, 0.36);
  float ga = 0.62;
  vec2 gr = vec2(cos(ga) * g.x - sin(ga) * g.y, sin(ga) * g.x + cos(ga) * g.y) / vec2(0.42, 0.25);
  float glare = exp(-dot(gr, gr) * 1.6) * 0.1;
  // маленький мягкий овальный блик на фото «как в окне»: ~13% диаметра, (33%, 27%) от угла фото, наклон −20°
  vec2 hq = pw / RI - vec2(-0.34, 0.46);
  const float HA = 0.349;                          // длинная ось поднимается вправо (CSS rotate(−20deg))
  hq = vec2(cos(HA) * hq.x + sin(HA) * hq.y, -sin(HA) * hq.x + cos(HA) * hq.y) / vec2(0.2, 0.12);
  float hl = exp(-dot(hq, hq) * 1.4) * 0.6 * inner;
  col = col + (vec3(1.0) - col) * clamp(glare + hl, 0.0, 1.0);
  acc = over(vec4(col * body, body), acc);
  // глубина на конусе: у края силуэта — темнее и чуть менее насыщенно
  acc.rgb *= uShade;
  acc.rgb = mix(vec3(dot(acc.rgb, vec3(0.299, 0.587, 0.114))), acc.rgb, 0.78 + 0.22 * uShade);
  gl_FragColor = acc * uOpacity;
}
`;

const BLOB_FS = /* glsl */`
varying vec2 vP;
uniform float uAlpha;
uniform vec3 uShCol;
void main() {
  float r = length(vP);
  float a = uAlpha * exp(-r * r * 3.2) * (1.0 - smoothstep(0.85, 1.0, r));
  gl_FragColor = vec4(uShCol * a, a);
}
`;

// Объём кроны: очень мягкая тёплая дымка внутри силуэта, к краям гаснет без контура.
const HAZE_VS = /* glsl */`
varying vec2 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xy;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
const HAZE_FS = /* glsl */`
varying vec2 vW;
uniform float uTip, uSlope, uCap, uBottom, uA;
uniform vec3 uCol;
float sMin(float a, float b, float k) { return 0.5 * (a + b - sqrt((a - b) * (a - b) + k * k)); }
void main() {
  float d = -vW.y;
  float t = d - uTip;
  if (t <= 0.0) discard;
  float d1 = uCap / uSlope, tier = uCap * 0.95;
  float u = mod(t - d1, tier) / tier;
  float hw = t <= d1 ? sMin(uSlope * t, uCap, 60.0) : uCap * (0.72 + 0.28 * sin(u * 1.5708) * (1.0 - smoothstep(0.8, 1.0, u)));
  float u = abs(vW.x) / (hw * 1.1);
  float a = uA * pow(max(0.0, 1.0 - u * u), 1.8)
    * smoothstep(uTip, uTip + 320.0, d) * (1.0 - smoothstep(uBottom - 420.0, uBottom + 20.0, d));
  if (a < 0.002) discard;
  gl_FragColor = vec4(uCol * a, a);
}
`;

const SNOW_VS = /* glsl */`
attribute float aSpeed;
uniform float uTime, uCamY, uH, uScale, uZ, uSize;
varying float vA;
void main() {
  float y = position.y - uTime * aSpeed;
  float base = uCamY - uH * 0.5;
  y = base + mod(y - base, uH);
  float x = position.x + sin(uTime * 0.5 + position.y * 0.013) * 16.0;
  vec4 mv = modelViewMatrix * vec4(x, y, uZ, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = max(1.5, position.z * uSize * uScale / -mv.z);
  vA = 0.55 + 0.45 * fract(position.x * 0.137);
}
`;
const SNOW_FS = /* glsl */`
varying float vA;
uniform float uOpacity;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = (1.0 - smoothstep(0.35, 1.0, r)) * vA * uOpacity;
  gl_FragColor = vec4(vec3(a), a);
}
`;

/* ------------------------------------------------------------------ */
/* Раскладка: Poisson-disk внутри треугольника → трапеции             */
/* ------------------------------------------------------------------ */

function createLayout(capHalf, seed = 20251231) {
  const rnd = mulberry32(seed);
  const items = [];     // {kind: 0 круг, 1 снежинка, 2 место под фото; x, y, z, r, d, ph, amp, spin, variant, delay}
  const photos = [];
  const CELL = 48;
  const grid = new Map();
  let maxR = 0;
  let depth = 60;
  const c0 = capHalf / 1.15;
  // Силуэт: верхушка — конус до полной ширины, ниже — ярусы, как у ели: каждый
  // начинается уже (62%) и расширяется к низу. Длинная ёлка не превращается в «бутылку».
  const D1T = capHalf / SLOPE, TIER = capHalf * 0.95;
  function halfW(d) {
    const t = d - TIP;
    if (t <= 0) return 0;
    if (t <= D1T) return softMin(SLOPE * t, capHalf, 60);
    const u = ((t - D1T) % TIER) / TIER;
    // мягкий ярус: плавно расширяется, у нижнего края плавно «подворачивается» к следующему
    const g = Math.sin(u * Math.PI / 2) * (1 - smooth(0.8, 1, u));
    return capHalf * (0.72 + 0.28 * g);
  }
  const keyOf = (i, j) => j * 64 + (i + 32);
  // «след» элемента: у игрушки — круг, охватывающий шар, кольцо, колпачок и петельку
  const TOY_FY = 0.12, TOY_FR = 1.17;
  const MOVE_PAD = 4;   // запас на покачивание
  // Объём: ёлка — конус. z = RC·hw·sqrt(1−(x/hw)²): центр ближе к зрителю, края дальше.
  // Относительный сдвиг соседей с разной глубиной: наклон ±15° (sin≈0.26) + pitch (0.1)
  // + перспектива (|p|/dist ≤ 0.28) → запас |dz|·0.64; ближние ещё и крупнее на z/dist.
  const RC = 0.3, DZK = 0.42, PDIST = 2400;
  const coneK = (x, hw) => Math.sqrt(1 - Math.min(0.97, Math.abs(x) / Math.max(1, hw)) ** 2);
  function fits(x, y, r, gap, kind = 0, z = 0) {
    const fy = kind === 2 ? y + r * TOY_FY : y, fr = (kind === 2 ? r * TOY_FR : r) * (1 + Math.max(0, z) / PDIST);
    y = fy; r = fr;
    const R = r + maxR + gap + 30 + RC * capHalf * DZK;
    const i0 = Math.floor((x - R) / CELL), i1 = Math.floor((x + R) / CELL);
    const j0 = Math.floor((y - R) / CELL), j1 = Math.floor((y + R) / CELL);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const L = grid.get(keyOf(i, j));
        if (!L) continue;
        for (const it of L) {
          // зазор: у игрушек ≈ 8% диаметра + запас на движение
          const g = gap + MOVE_PAD + (kind === 2 ? fr * 0.17 : 0) + (it.kind === 2 ? it.fr * 0.17 : 0);
          const dx = it.fx - x, dy = it.fy - y, m = r + it.fr * (1 + Math.max(0, it.z || 0) / PDIST) + g + Math.abs((it.z || 0) - z) * DZK;
          if (dx * dx + dy * dy < m * m) return false;
        }
      }
    }
    return true;
  }
  function add(it) {
    it.fx = it.x;
    it.fy = it.kind === 2 ? it.y + it.r * TOY_FY : it.y;
    it.fr = it.kind === 2 ? it.r * TOY_FR : it.kind === 3 ? it.r * 1.08 : it.r;
    if (it.kind !== 3) items.push(it);
    const k = keyOf(Math.floor(it.fx / CELL), Math.floor(it.fy / CELL));
    let L = grid.get(k); if (!L) grid.set(k, (L = []));
    L.push(it);
    if (it.fr > maxR) maxR = it.fr;
    return it;
  }
  const delayOf = (d) => (d < 2600 ? 0.15 + d * 0.00075 + rnd() * 0.3 : 0);
  const rPhoto = (d) => lerp(46, 64, smooth(PHOTO_START, 1500, d)) * (0.94 + rnd() * 0.12);
  const rDisc = (d) => lerp(13, 32, smooth(40, 1400, d)) * (0.5 + rnd() * 0.85);
  const rFlake = (d) => lerp(18, 40, smooth(40, 1400, d)) * (0.75 + rnd() * 0.5);
  const rDust = () => 4.5 + rnd() * 4;

  function pass(d0, d1, kind, cover, rFn, gap, edgeK, minD = 0) {
    d0 = Math.max(d0, minD);
    if (d1 <= d0) return [];
    const area = (halfW(d0) + halfW(d1)) * (d1 - d0);
    const target = cover * area;
    const rMid = rFn((d0 + d1) / 2);
    const maxTries = Math.ceil((target / (Math.PI * rMid * rMid)) * 90) + 60;
    let got = 0, tries = 0;
    const out = [];
    while (got < target && tries < maxTries) {
      tries++;
      const d = d0 + rnd() * (d1 - d0);
      const r = rFn(d);
      const hw = halfW(d);
      const lim = hw - r * edgeK;
      if (lim < 0 || (kind === 2 && hw < r * 0.98)) continue;
      const x = (rnd() * 2 - 1) * lim, y = -d;
      const dp = depthFor(kind, x, hw, r);
      if (!fits(x, y, dp.r, gap, kind, dp.z)) continue;
      const it = mkItem(kind, x, y, dp.r, d, dp);
      out.push(it);
      got += Math.PI * dp.r * dp.r;
    }
    return out;
  }
  // наполнитель по контуру: треугольник читается чётко даже при малом числе игрушек
  /** Глубина на конусе: к краю силуэта — мельче (до 0.9), темнее; наполнитель — в разных слоях. */
  function depthFor(kind, x, hw, r) {
    const k = coneK(x, hw);
    let z = RC * hw * k, alpha = 1;
    if (kind !== 2 && kind !== 3) {
      const off = (rnd() - 0.6) * 56;            // часть ближе, часть дальше (больше — дальше)
      z = Math.max(-30, z + off);
      if (off < -10) alpha = 0.6 + 0.3 * rnd();   // дальние — тусклее и мягче
    }
    const kk = clamp(z / Math.max(1, RC * hw), 0, 1);
    const shade = 0.83 + 0.17 * Math.max(k, kk);
    const far = off2far(alpha);
    return { z, r: r * (0.9 + 0.1 * k) * (kind !== 2 ? 1 - 0.12 * far : 1), shade, alpha };
  }
  const off2far = (alpha) => (alpha < 1 ? 1 - alpha : 0);
  function mkItem(kind, x, y, r, d, dp) {
    dp = dp || { z: 0, shade: 1, alpha: 1 };
    return add({
      kind, x, y, r, d,
      z: dp.z, shade: dp.shade, alpha: dp.alpha,
      ph: rnd(), amp: 0,   // игрушки и наполнитель стоят на месте
      spin: kind === 1 ? (rnd() < 0.5 ? -1 : 1) * (0.04 + rnd() * 0.1) : 0,
      variant: Math.floor(rnd() * 4), delay: delayOf(d),
      ball: null, inst: -1,
    });
  }
  function contour(d0, d1) {
    for (const side of [-1, 1]) {
      let d = Math.max(d0, 50);
      while (d < d1) {
        const flake = rnd() < 0.5;
        const r = flake ? rFlake(d) * 0.85 : rDisc(d) * 0.9 + 2;
        const hw = halfW(d);
        if (hw > r * 0.8) {
          const x = side * (hw - r * (0.55 + rnd() * 0.5));
          const dp = depthFor(flake ? 1 : 0, x, hw, r);
          if (fits(x, -d, dp.r, 5, 0, dp.z)) mkItem(flake ? 1 : 0, x, -d, dp.r, d, dp);
        }
        d += r * 1.25 + 3 + rnd() * 10;
      }
    }
  }
  function band(d0, d1) {
    const ph = pass(d0, d1, 2, 0.46, rPhoto, 8, 0.5, PHOTO_START);
    const fill = lerp(1, 0.75, smooth(700, 3500, d0));   // наполнителя чуть меньше по мере роста
    ph.sort((a, b) => b.y - a.y || a.x - b.x);
    photos.push(...ph);
    contour(d0, d1);
    pass(d0, d1, 1, 0.26 * fill, rFlake, 4, 0.3);
    pass(d0, d1, 0, 0.2 * fill, rDisc, 5, 0.3);
    // мелкие снежинки и кружки добивают просветы между игрушками
    pass(d0, d1, 1, 0.09 * fill, (d) => rFlake(d) * 0.55, 2, 0.2);
    pass(d0, d1, 0, 0.07 * fill, (d) => rDisc(d) * 0.55 + 3, 2, 0.2);
    pass(d0, d1, 0, 0.025, rDust, 4, 0.1);
  }
  // genDepth — сгенерировано заранее; bottom — видимый низ ёлки (растёт с числом игрушек)
  let bottom = 0;
  add({ kind: 3, x: 0, y: 0, r: STAR_R, d: 0 });   // звезда — тоже занятое место
  function extendUntil(nPhotos) {
    let want = MIN_DEPTH;
    for (;;) {
      while (photos.length < nPhotos + 2 || depth < MIN_DEPTH + BAND) { band(depth, depth + BAND); depth += BAND; }
      want = MIN_DEPTH;
      for (let i = 0; i < nPhotos; i++) want = Math.max(want, photos[i].d + photos[i].r * 0.5 + 10);
      // низ ёлки — по широкому краю яруса, а не посреди него
      const tw = want - TIP - D1T;
      if (tw > 0) want = TIP + D1T + Math.ceil(tw / TIER - 0.02) * TIER - 30;
      if (want + BAND <= depth) break;
      band(depth, depth + BAND); depth += BAND;
    }
    const changed = Math.abs(want - bottom) > 0.5;
    bottom = want;
    return changed;
  }
  return {
    items, photos, halfW, extendUntil, capHalf,
    get depth() { return bottom; },
  };
}

/* ------------------------------------------------------------------ */
/* Сцена                                                               */
/* ------------------------------------------------------------------ */

export async function createTreeScene(container, opts = {}) {
  const maxBalls = Math.max(1, Math.min(3000, opts.maxBalls | 0 || 1000));
  const reducedMotion = !!opts.reducedMotion;
  const theme = opts.theme || (typeof location !== 'undefined' && new URLSearchParams(location.search).get('theme') === 'light' ? 'light' : 'dark');
  const DARK = theme !== 'light';
  const PAL = normalizePalette(opts.palette, DARK);
  // тёмная ночь: вместо тёмных теней — мягкие светлые ореолы
  const SH = DARK
    ? { col: new THREE.Vector3(0.82, 0.9, 1.0), discA: 0.05, discR: 1.5, discOff: [0, 0], flakeA: 0.18, flakeOff: [0, 0], photoA: 0.07, photoOff: new THREE.Vector2(0, 0), spec: 0.75 }
    : { col: new THREE.Vector3(0.09, 0.15, 0.32), discA: 0.2, discR: 1.32, discOff: [0.08, -0.15], flakeA: 0.32, flakeOff: [0.06, -0.12], photoA: 0.2, photoOff: new THREE.Vector2(0.07, -0.13), spec: 0.35 };
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const isMobile = coarse || Math.min(innerWidth, innerHeight) < 600;
  const lowQ = opts.quality === 'low';
  const PHOTO_SIZE = 256;
  const dprFor = () => Math.min(window.devicePixelRatio || 1, lowQ ? 1.25 : isMobile ? 1.5 : 2);

  /* ---------- renderer ---------- */
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance', stencil: false });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(dprFor());
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%', touchAction: 'none', outline: 'none' });
  canvas.setAttribute('aria-label', 'Новогодняя ёлка из снежных кругов: листайте вниз, нажимайте на круги с фото');
  container.appendChild(canvas);

  // слой подписей (DOM: мягкая подложка с размытием)
  const labelLayer = document.createElement('div');
  Object.assign(labelLayer.style, { position: 'absolute', inset: '0', pointerEvents: 'none', overflow: 'hidden', zIndex: '1' });
  if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
  container.appendChild(labelLayer);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 10, 20000);
  const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));

  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8a888, 1.25));
  const sun = new THREE.DirectionalLight(0xfff6e8, 1.15);   // свет нужен только звезде
  sun.position.set(-1, 1.6, 2.2);
  scene.add(sun);

  const disposables = [];
  const track = (x) => { disposables.push(x); return x; };

  const T_FLAKES = track(flakeAtlas());
  const placeholders = {};
  for (const id of COLOR_IDS) { const t = new THREE.CanvasTexture(placeholderCanvas(PAL[id], 128)); placeholders[id] = track(t); }

  /* ---------- общие uniforms ---------- */
  const U = {
    uTime: { value: 0 },
    uIntro: { value: reducedMotion ? 99 : 0 },
    uHov: { value: new THREE.Vector4(0, 0, 1, 0) },
    uWave: { value: new THREE.Vector4(0, 0, 1, 9) },
    uPar: { value: 0 },
    uSpin: { value: 0 },
  };
  const instMat = (fs, extra = {}, order = 0) => {
    const m = new THREE.ShaderMaterial({
      uniforms: { ...U, uShift: { value: new THREE.Vector2(0, 0) }, ...extra },
      vertexShader: INST_VS, fragmentShader: fs,
      transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true,
    });
    m.userData.order = order;
    return track(m);
  };
  const discMat = instMat(DISC_FS);
  const discShadowMat = instMat(DISC_SHADOW_FS, { uAlpha: { value: SH.discA }, uShCol: { value: SH.col }, uShR: { value: SH.discR } });
  discShadowMat.uniforms.uShift.value.set(...SH.discOff);
  const flakeMat = instMat(FLAKE_FS, { uMap: { value: T_FLAKES }, uBias: { value: 0 }, uColor: { value: new THREE.Vector3(1, 1, 1) }, uAlpha: { value: 1 } });
  const flakeShadowMat = instMat(FLAKE_FS, { uMap: { value: T_FLAKES }, uBias: { value: 2.6 }, uColor: { value: SH.col }, uAlpha: { value: SH.flakeA } });
  flakeShadowMat.uniforms.uShift.value.set(...SH.flakeOff);
  const discGeo = track(new THREE.PlaneGeometry(2.1, 2.1));
  const discShadowGeo = track(new THREE.PlaneGeometry(3.4, 3.4));
  const flakeGeo = track(new THREE.PlaneGeometry(2, 2));
  const photoGeo = track(new THREE.PlaneGeometry(2.8, 2.8));

  const world = new THREE.Group(); scene.add(world);

  /* ---------- звезда ---------- */
  // гранёная звезда, как классическая ёлочная: каждый луч — две грани к выпуклому центру
  const STAR_H = STAR_R * 0.3, STAR_HB = STAR_R * 0.1;
  const starGeo = track((() => {
    const ring = [];
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5, rr = i % 2 ? STAR_R * STAR_IN : STAR_R;
      ring.push([Math.sin(a) * rr, Math.cos(a) * rr, 0]);
    }
    const v = [];
    for (let i = 0; i < 10; i++) {
      const p = ring[i], q = ring[(i + 1) % 10];
      v.push(0, 0, STAR_H, ...q, ...p);          // лицо (против часовой — к зрителю)
      v.push(0, 0, -STAR_HB, ...p, ...q);        // тыл
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    return g;
  })());
  // шампань-золото: светлее в центре, теплее к лучам
  {
    const pos = starGeo.attributes.position, col = new Float32Array(pos.count * 3);
    const cIn = new THREE.Color('#ffffff'), cOut = new THREE.Color('#b8dbff')   /* ледяная звезда в тон логотипу РЗС */, tc = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const t = smooth(0.15, 1.0, Math.hypot(pos.getX(i), pos.getY(i)) / STAR_R);
      tc.copy(cIn).lerp(cOut, t);
      col[i * 3] = tc.r; col[i * 3 + 1] = tc.g; col[i * 3 + 2] = tc.b;
    }
    starGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  const starMat = track(new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, specular: 0xffffff, shininess: 70, emissive: DARK ? 0x5d8fd0 : 0x2a2a30, emissiveIntensity: DARK ? 0.42 : 0.3 }));
  const starGroup = new THREE.Group();   // звезда всегда смотрит на зрителя
  world.add(starGroup);
  const star = new THREE.Mesh(starGeo, starMat);
  star.renderOrder = 6;
  starGroup.add(star);
  // знак партнёра (Радио Западной Сибири) в центре звезды: ?star=b — эмалевая вставка, иначе гравировка
  const STAR_VARIANT = (opts.star || (typeof location !== 'undefined' && new URLSearchParams(location.search).get('star')) || 'a') === 'b' ? 'b' : 'a';
  const INSET_R = STAR_R * (STAR_VARIANT === 'b' ? 0.42 : 0.40);   // целиком внутри пятиугольника (вписанный радиус ≈ 0.453·R)
  const medTex = track(new THREE.CanvasTexture(starInsetCanvas(null, STAR_VARIANT)));
  medTex.colorSpace = THREE.SRGBColorSpace;
  medTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const medMat = track(new THREE.MeshBasicMaterial({ map: medTex, transparent: true, depthWrite: false }));
  const medallion = new THREE.Mesh(track(new THREE.PlaneGeometry(INSET_R * 2, INSET_R * 2)), medMat);
  medallion.position.z = STAR_H + 0.8;
  medallion.renderOrder = 7;
  starGroup.add(medallion);
  // радиоволны из звезды: дуги расходятся влево и вправо, как в эфире
  const waveMat = track(new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uCol: { value: DARK ? new THREE.Vector3(0.72, 0.87, 1.0) : new THREE.Vector3(0.16, 0.36, 0.72) }, uA: { value: DARK ? 0.3 : 0.25 } },
    vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec2 vP; uniform float uTime; uniform vec3 uCol; uniform float uA;
      void main(){
        vec2 p = vP / ${(STAR_R * 4.2).toFixed(1)};
        float d = length(p);
        float side = smoothstep(0.42, 0.8, abs(p.x) / max(d, 1e-4));   // только боковые дуги
        float a = 0.0;
        for (int i = 0; i < 4; i++) {
          float ph = fract(uTime * 0.28 + float(i) * 0.25);
          float r = mix(0.3, 1.0, ph);
          float w = 0.007 + 0.016 * ph;
          float ring = exp(-pow((d - r) / w, 2.0));
          a += ring * pow(1.0 - ph, 1.6) * smoothstep(0.0, 0.12, ph);
        }
        a *= side * uA;
        gl_FragColor = vec4(uCol * a, a);
      }`,
    transparent: true, depthTest: false, depthWrite: false,
    blending: DARK ? THREE.AdditiveBlending : THREE.NormalBlending, premultipliedAlpha: true,
  }));
  const waves = new THREE.Mesh(track(new THREE.PlaneGeometry(STAR_R * 8.4, STAR_R * 8.4)), waveMat);
  waves.position.z = -12;
  waves.renderOrder = 3;
  waves.frustumCulled = false;
  starGroup.add(waves);
  // блики-искры на гранях звезды: четырёхлучевые, мерцают по очереди
  const glintMat = track(new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime },
    vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec2 vP; uniform float uTime;
      float glint(vec2 p, vec2 c, float s, float ph){
        vec2 d = (p - c) / s;
        float k = pow(max(0.0, sin(uTime * 1.3 + ph)), 6.0);
        float rays = exp(-abs(d.x) * 9.0) * exp(-d.y * d.y * 1.6) + exp(-abs(d.y) * 9.0) * exp(-d.x * d.x * 1.6);
        float core = exp(-dot(d, d) * 18.0);
        return (rays * 0.7 + core) * k;
      }
      void main(){
        float a = glint(vP, vec2(${(-STAR_R * 0.55).toFixed(1)}, ${(STAR_R * 0.2).toFixed(1)}), ${(STAR_R * 0.24).toFixed(1)}, 0.0)
                + glint(vP, vec2(${(STAR_R * 0.34).toFixed(1)}, ${(-STAR_R * 0.47).toFixed(1)}), ${(STAR_R * 0.26).toFixed(1)}, 2.3)
                + glint(vP, vec2(${(STAR_R * 0.05).toFixed(1)}, ${(STAR_R * 0.64).toFixed(1)}), ${(STAR_R * 0.28).toFixed(1)}, 4.1);
        a = clamp(a, 0.0, 1.0) * 0.55;
        gl_FragColor = vec4(vec3(1.0) * a, a);
      }`,
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true,
  }));
  const glints = new THREE.Mesh(track(new THREE.PlaneGeometry(STAR_R * 2.6, STAR_R * 2.6)), glintMat);
  glints.position.z = STAR_H + 2;
  glints.renderOrder = 8;
  starGroup.add(glints);
  const logoReady = loadImg(STAR_VARIANT === 'b' ? './assets/rzs-mark-white.png' : './assets/rzs-mark-color.png')
    .then((mark) => {
      if (disposed) return;
      medTex.image = starInsetCanvas(mark, STAR_VARIANT);
      medTex.needsUpdate = true;
    })
    .catch(() => { /* знак не загрузился — звезда без вставки */ });
  const blobMat = (alpha, col = SH.col) => track(new THREE.ShaderMaterial({
    uniforms: { uAlpha: { value: alpha }, uShCol: { value: col } }, vertexShader: PHOTO_VS, fragmentShader: BLOB_FS,
    transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true,
  }));
  const starShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(2, 2)), DARK ? blobMat(0.62, new THREE.Vector3(0.62, 0.82, 1.0)) : blobMat(0.22));
  starShadow.renderOrder = 2;
  world.add(starShadow);
  const ground = new THREE.Mesh(track(new THREE.PlaneGeometry(2, 2)), DARK ? blobMat(0.38, new THREE.Vector3(0.0, 0.01, 0.04)) : blobMat(0.34));   // под ёлкой — тёмная тень, не белое пятно
  ground.renderOrder = 1;
  world.add(ground);
  const hazeMat = track(new THREE.ShaderMaterial({
    uniforms: {
      uTip: { value: TIP }, uSlope: { value: SLOPE }, uCap: { value: 545 }, uBottom: { value: 1000 },
      uA: { value: DARK ? 0.085 : 0.1 }, uCol: { value: DARK ? new THREE.Vector3(1.0, 0.8, 0.52) : new THREE.Vector3(1, 1, 1) },
    },
    vertexShader: HAZE_VS, fragmentShader: HAZE_FS,
    transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true,
  }));
  const haze = new THREE.Mesh(track(new THREE.PlaneGeometry(1, 1)), hazeMat);
  haze.renderOrder = 1; haze.frustumCulled = false;
  world.add(haze);

  /* ---------- падающий снег (позади и спереди) ---------- */
  const snowLayers = [];
  function makeSnow(n, z, size, speed, opacity, order) {
    const pos = new Float32Array(n * 3), spd = new Float32Array(n);
    const r = mulberry32(n * 7 + order);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (r() * 2 - 1) * 1100;
      pos[i * 3 + 1] = r() * 4000;
      pos[i * 3 + 2] = 0.55 + r() * r() * 1.4;
      spd[i] = speed * (0.6 + r() * 0.8);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSpeed', new THREE.BufferAttribute(spd, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uCamY: { value: 0 }, uH: { value: 1000 }, uScale: { value: 1 }, uZ: { value: z }, uSize: { value: size }, uOpacity: { value: opacity } },
      vertexShader: SNOW_VS, fragmentShader: SNOW_FS, transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true,
    });
    const p = new THREE.Points(g, m);
    p.frustumCulled = false; p.renderOrder = order;
    scene.add(p);
    track(g); track(m);
    snowLayers.push({ p, m, n });
    return p;
  }
  const snowScale = isMobile ? 0.6 : 1;
  makeSnow(Math.round((lowQ ? 120 : 220) * snowScale), -420, 5.5, 26, 0.75, 0);
  makeSnow(Math.round((lowQ ? 30 : 55) * snowScale), 520, 7, 44, 0.85, 20);

  /* ---------- раскладка и инстансы ---------- */
  let view = { w: 1, h: 1, s: 1, dist: 1000, visH: 900 };
  let layout = null;
  let discMesh = null, discShadow = null, flakeMesh = null, flakeShadow = null;
  let instDirty = false;
  const TM = new THREE.Matrix4(), TQ = new THREE.Quaternion(), TP = new THREE.Vector3(), TS = new THREE.Vector3();

  function viewSize() {
    const w = container.clientWidth || innerWidth, h = container.clientHeight || innerHeight;
    return { w: Math.max(1, w), h: Math.max(1, h) };
  }
  // Раскладка не зависит от размера окна (строится один раз): меняется только масштаб.
  const CAP = isMobile ? 300 : 545;
  function scaleFor(w, h) {
    if (isMobile) return clamp(w / 500, 0.62, 1.2);
    return clamp(Math.min(h / 900, (w - 350) / (2 * CAP)), 0.5, 1.2);   // 350 — панель фильтра и поля
  }

  function disposeInst() {
    for (const m of [discMesh, discShadow, flakeMesh, flakeShadow]) if (m) { world.remove(m); m.dispose(); }
    discMesh = discShadow = flakeMesh = flakeShadow = null;
  }
  let firstBuild = true;
  function buildInst() {
    disposeInst();
    const discs = [], flakes = [];
    const bot = layout.depth;
    for (const it of layout.items) {
      it.inst = -1;
      if (it.d > bot) continue;
      // показанные впервые после старта (ёлка подросла) — мягко проявляются, без скачка
      if (!it.shown) { it.shown = true; if (!firstBuild) it.delay = reducedMotion ? 0 : introClock + 0.15 + (it.d % 97) / 400; }
      (it.kind === 1 ? flakes : discs).push(it);
    }
    firstBuild = false;
    computeParallax();
    const mk = (list, geo, mat, sGeo, sMat, order) => {
      const n = Math.max(1, list.length);
      const anim = new Float32Array(n * 4), delay = new Float32Array(n), shade = new Float32Array(n * 2), par = new Float32Array(n * 2);
      const mesh = new THREE.InstancedMesh(geo.clone(), mat, n);
      const sh = new THREE.InstancedMesh(sGeo.clone(), sMat, n);
      list.forEach((it, i) => {
        it.inst = i;
        anim[i * 4] = it.ph; anim[i * 4 + 1] = it.amp; anim[i * 4 + 2] = it.spin; anim[i * 4 + 3] = it.variant;
        delay[i] = it.delay;
        shade[i * 2] = it.shade ?? 1; shade[i * 2 + 1] = it.alpha ?? 1;
        par[i * 2] = it.pk || 0; par[i * 2 + 1] = it.pc || 0;
        writeInst(mesh, it);
      });
      if (!list.length) { TM.makeScale(0, 0, 0); mesh.setMatrixAt(0, TM); }
      const aA = new THREE.InstancedBufferAttribute(anim, 4), aD = new THREE.InstancedBufferAttribute(delay, 1), aS = new THREE.InstancedBufferAttribute(shade, 2), aP = new THREE.InstancedBufferAttribute(par, 2);
      for (const m of [mesh, sh]) { m.geometry.setAttribute('aPar', aP); m.geometry.setAttribute('aAnim', aA); m.geometry.setAttribute('aDelay', aD); m.geometry.setAttribute('aShade', aS); m.frustumCulled = false; }
      sh.instanceMatrix = mesh.instanceMatrix;
      mesh.renderOrder = order; sh.renderOrder = 2;
      world.add(sh); world.add(mesh);
      return [mesh, sh];
    };
    [discMesh, discShadow] = mk(discs, discGeo, discMat, discShadowGeo, discShadowMat, 3);
    [flakeMesh, flakeShadow] = mk(flakes, flakeGeo, flakeMat, flakeGeo, flakeShadowMat, 4);
    instDirty = false;
    buildGarland();
  }

  /* ---------- гирлянда: нить огоньков спиралью по конусу ёлки ---------- */
  // Видна передняя половина витка: от левого края вниз-вправо к правому, дальше нить уходит
  // за ёлку и снова появляется слева ниже. Лежит под игрушками и снежинками (renderOrder 2.5).
  const GU = { uTime: U.uTime, uIntro: U.uIntro, uScale: { value: 1 }, uSize: { value: 64 } };
  const bulbMat = track(new THREE.ShaderMaterial({
    uniforms: GU,
    vertexShader: `
      attribute vec3 aCol; attribute vec2 aPh;
      uniform float uScale, uSize, uTime, uIntro;
      varying vec3 vC; varying float vA; varying float vIn;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max(2.0, uSize * uScale / -mv.z);
        vC = aCol;
        float tw = 0.5 + 0.5 * sin(uTime * 1.6 + aPh.x * 6.2832);              // своё мерцание
        float run = 0.5 + 0.5 * sin(uTime * 2.4 - aPh.y * 0.55);               // бегущая волна
        vA = 0.45 + 0.35 * tw + 0.3 * run;
        // загорается после игрушек своего яруса (их задержка ≈ 0.15 + d·0.00075 + 0.3, рост 0.7 с), сверху вниз
        vIn = smoothstep(0.0, 0.45, uIntro - (1.05 + -position.y * 0.00075 + aPh.y * 0.003));
      }`,
    fragmentShader: `
      varying vec3 vC; varying float vA; varying float vIn;
      void main(){
        vec2 p = gl_PointCoord * 2.0 - 1.0;          // y вниз: лампочка висит под шнуром
        vec2 b = p - vec2(0.0, 0.5);
        float ry = 0.36, rx = 0.21 * (1.0 - 0.3 * clamp(b.y / ry, 0.0, 1.0));   // капля, сужается книзу
        float e = length(vec2(b.x / rx, b.y / ry));
        float body = smoothstep(1.0, 0.82, e);
        float capM = smoothstep(0.115, 0.085, abs(p.x)) * smoothstep(0.02, 0.05, p.y) * smoothstep(0.22, 0.19, p.y);
        float hl = exp(-(pow(b.x + 0.07, 2.0) + pow(b.y + 0.13, 2.0)) * 160.0);
        float halo = exp(-dot(b, b) * 7.0);
        vec3 glass = mix(vC * (0.55 + 0.6 * vA), vec3(1.0), hl * 0.9 + smoothstep(0.7, 0.0, e) * 0.35 * vA);
        float aBody = body * (0.55 + 0.45 * vA);
        float aHalo = halo * 0.75 * vA * (1.0 - body);
        vec3 cap = vec3(0.86, 0.72, 0.42);
        float aCap = capM * 0.85 * (1.0 - body);
        float a = clamp(aBody + aHalo + aCap, 0.0, 1.0);
        vec3 c = (glass * aBody + vC * aHalo + cap * aCap) / max(a, 1e-4);
        a *= vIn;
        if (a < 0.003) discard;
        gl_FragColor = vec4(c * a, a);
      }`,
    transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true,
    blending: DARK ? THREE.AdditiveBlending : THREE.NormalBlending,
  }));
  // шнур «прорисовывается» сверху вниз чуть раньше лампочек
  const wireMat = track(new THREE.ShaderMaterial({
    uniforms: { uIntro: U.uIntro, uCol: { value: new THREE.Color(DARK ? 0xc9ae74 : 0x6b5a2e) }, uA: { value: DARK ? 0.55 : 0.6 } },
    vertexShader: `uniform float uIntro; varying float vIn;
      void main(){ vIn = smoothstep(0.0, 0.35, uIntro - (0.95 + -position.y * 0.00075)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uCol; uniform float uA; varying float vIn;
      void main(){ float a = uA * vIn; if (a < 0.003) discard; gl_FragColor = vec4(uCol * a, a); }`,
    transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true,
  }));
  const BULB_COLS = ['#ffd27a', '#ff5d5d', '#7dffb0', '#ffd27a', '#78bcff', '#ffb04a'].map((h) => new THREE.Color(h));
  let garland = null, garlandDepth = -1;
  function buildGarland() {
    const bot = layout.depth;
    if (garland && Math.abs(bot - garlandDepth) < 1) return;
    if (garland) { for (const o of garland) { world.remove(o); o.geometry.dispose(); } }
    garland = []; garlandDepth = bot;
    const RCg = 0.3, STEP = isMobile ? 230 : 270, DROP = isMobile ? 80 : 100, GAP = 36;
    const bp = [], bc = [], bph = [];
    const rr = mulberry32(777);
    let k = 0;
    // змейка: базовый виток + волна, затем нить «обтекает» игрушки (отталкивание + сглаживание)
    const slots = layout.photos.filter((sl) => sl.d <= bot + 80);
    let tier = 0;
    for (let d0 = 175; d0 + DROP + 40 < bot; d0 += STEP, tier++) {
      const N = 170;
      const near = slots.filter((sl) => sl.d > d0 - 160 && sl.d < d0 + DROP * 2.2 + 160);
      const P = [];
      const phase = rr() * 6.2832, waves = 2.5 + rr();
      for (let i = 0; i <= N; i++) {
        const t = i / N, th = Math.PI * t;
        const d = d0 + DROP * t + 0.4 * DROP * Math.sin(th) + 34 * Math.sin(waves * 2 * Math.PI * t + phase) * Math.sin(th);
        const hw = layout.halfW(d) * 0.96;
        P.push([-hw * Math.cos(th), -d]);
      }
      const push = () => {
        for (let i = 0; i <= N; i++) {
          const q = P[i];
          for (const sl of near) {
            const R = sl.fr + 36;   // отступ нити от игрушки
            const dx = q[0] - sl.fx, dy = q[1] - sl.fy, dd = Math.hypot(dx, dy);
            if (dd < R) {
              // выходим из круга вверх или вниз — туда, где ближе к исходной линии
              const ux = dd > 1e-3 ? dx / dd : 0, uy = dd > 1e-3 ? dy / dd : -1;
              q[0] = sl.fx + ux * R; q[1] = sl.fy + uy * R;
            }
          }
        }
      };
      for (let it = 0; it < 40; it++) {
        push();
        for (let i = 1; i < N; i++) {
          P[i][0] = P[i][0] * 0.5 + (P[i - 1][0] + P[i + 1][0]) * 0.25;
          P[i][1] = P[i][1] * 0.5 + (P[i - 1][1] + P[i + 1][1]) * 0.25;
        }
      }
      push();
      const pts = P.map(([x, y]) => {
        const hw = Math.max(1, layout.halfW(-y));
        const cx = clamp(x, -hw * 0.98, hw * 0.98);
        return new THREE.Vector3(cx, y, RCg * hw * Math.sqrt(Math.max(0, 1 - (cx / hw) ** 2)) + 3);
      });
      // шнур — тонкая золотистая трубка (видна толщина, а не волосяная линия)
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 1.5, 5, false);
      const line = new THREE.Mesh(g, wireMat);
      line.renderOrder = 2.5; line.frustumCulled = false;
      world.add(line); garland.push(line);
      // огоньки — через равный шаг по длине нити
      let next = GAP * 0.5, run = 0;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], seg = a.distanceTo(b);
        while (next <= run + seg) {
          const q = a.clone().lerp(b, (next - run) / seg);
          bp.push(q.x, q.y, q.z);
          const c = BULB_COLS[k % BULB_COLS.length];
          bc.push(c.r, c.g, c.b);
          bph.push(rr(), k);
          k++;
          next += GAP;
        }
        run += seg;
      }
    }
    if (!bp.length) return;
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
    bg.setAttribute('aCol', new THREE.Float32BufferAttribute(bc, 3));
    bg.setAttribute('aPh', new THREE.Float32BufferAttribute(bph, 2));
    const bulbs = new THREE.Points(bg, bulbMat);
    bulbs.renderOrder = 2.6; bulbs.frustumCulled = false;
    world.add(bulbs); garland.push(bulbs);
  }
  // Параллакс наполнителя: ближние чуть опережают скролл, дальние отстают. Сдвиг каждого
  // ограничен его свободным зазором (с учётом наклона камеры, перспективы и качания игрушек),
  // поэтому наложений не возникает; места под игрушки (kind 2) не двигаются.
  function computeParallax() {
    const its = layout.items.filter((it) => it.d <= layout.depth + 200);
    const star = { kind: 3, fx: 0, fy: 0, fr: STAR_R * 1.08, z: 0 };
    const L = its.concat([star]).sort((a, b) => a.fy - b.fy);
    let maxR = 0; for (const it of L) maxR = Math.max(maxR, it.fr);
    const big = (it) => it.fr * (1 + Math.max(0, it.z || 0) / 2400);
    for (let i = 0; i < L.length; i++) {
      const a = L[i];
      if (a.kind === 2 || a.kind === 3) { a.pk = 0; a.pc = 0; continue; }
      a.pk = clamp((a.z || 0) / 150, -1, 1);
      let c = 14;
      const ra = big(a), win = ra + maxR * 1.2 + 40;
      for (let dir = -1; dir <= 1; dir += 2) {
        for (let j = i + dir; j >= 0 && j < L.length; j += dir) {
          const b = L[j];
          if (Math.abs(b.fy - a.fy) > win) break;
          let sl = Math.hypot(b.fx - a.fx, b.fy - a.fy) - ra - big(b) - Math.abs((b.z || 0) - (a.z || 0)) * 0.42 - 2;
          if (b.kind === 2) sl -= b.r * 0.14;            // место на качание игрушки
          else if (b.kind !== 3) sl *= 0.5;               // сосед-наполнитель тоже двигается
          if (sl < c) c = sl;
        }
      }
      a.pc = Math.max(0, c);
    }
  }
  function writeInst(mesh, it) {
    const hide = it.kind === 2 && !!it.ball;
    const r = hide ? 0 : it.kind === 2 ? it.r * 0.6 : it.r;
    TP.set(it.x, it.y, it.z); TS.set(r, r, 1);
    TM.compose(TP, TQ, TS);
    mesh.setMatrixAt(it.inst, TM);
  }
  function refreshSlot(it) { if (it && it.kind === 2 && discMesh && it.inst >= 0) { writeInst(discMesh, it); instDirty = true; } }

  /* ---------- шарики ---------- */
  const balls = new Map();   // id → ball
  let order = [];            // новые первыми
  const dying = new Set();
  const meshPool = [];
  let texCount = 0;

  function makeMesh() {
    const m = meshPool.pop();
    if (m) { m.visible = true; return m; }
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: null }, uRing: { value: new THREE.Vector3() }, uBody: { value: new THREE.Vector3() }, uCap: { value: new THREE.Vector3() }, uOpacity: { value: 1 }, uMine: { value: 0 },
        uPulse: { value: 0 }, uPulseT: { value: 0 }, uTime: U.uTime, uHover: { value: 0 },
        uShade: { value: 1 }, uRot: { value: 0 }, uContactA: { value: DARK ? 0.2 : 0 }, uShCol: { value: SH.col }, uShOff: { value: SH.photoOff }, uShA: { value: SH.photoA }, uSpecK: { value: SH.spec },
      },
      vertexShader: PHOTO_VS, fragmentShader: PHOTO_FS,
      transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true,
    });
    const mesh = new THREE.Mesh(photoGeo, mat);
    mesh.renderOrder = 7; mesh.frustumCulled = false;
    world.add(mesh);
    return mesh;
  }
  function releaseMesh(b) {
    if (!b.mesh) return;
    b.mesh.visible = false;
    b.mesh.material.uniforms.uMap.value = null;
    meshPool.push(b.mesh);
    b.mesh = null;
  }
  function makeBall(wish) {
    const color = COLOR_IDS.includes(wish.color) ? wish.color : 'gold';
    const b = {
      id: String(wish.id), wish, color, slot: null,
      x: 0, y: 0, z: 0, r: 50, hasBase: false,
      ox: 0, oy: 0, vx: 0, vy: 0, rot: 0, rotV: 0,
      mesh: null, tex: null, texState: 'none', lastSeen: 0,
      dim: 1, dimTarget: 1, pulse: 0, pulseT: 0, hover: 0,
      flying: null, landed: true, appear: 1, removing: -1, delay: 0,
      sx: 0, sy: 0, spx: 0,   // экранные координаты
    };
    balls.set(b.id, b);
    return b;
  }
  function dropTex(b) {
    if (b.tex) { b.tex.dispose(); b.tex = null; texCount--; }
    if (b.texState === 'loading') b.texState = 'cancel';
    else if (b.texState !== 'disposed') b.texState = 'none';
    const pi = pending.indexOf(b); if (pi >= 0) pending.splice(pi, 1);
    if (b.mesh) b.mesh.material.uniforms.uMap.value = placeholders[b.color];
  }
  function destroyBall(b) {
    balls.delete(b.id); dying.delete(b);
    const oi = order.indexOf(b); if (oi >= 0) order.splice(oi, 1);
    if (b.slot && b.slot.ball === b) { b.slot.ball = null; refreshSlot(b.slot); }
    releaseMesh(b);
    dropTex(b);
    b.texState = 'disposed';
    if (hovered === b) setHover(null);
    freeLabel(b);
    tempLabels.delete(b);
    const ii = idlePick.indexOf(b); if (ii >= 0) idlePick.splice(ii, 1);
  }
  function removeBall(b, animate) {
    const oi = order.indexOf(b); if (oi >= 0) order.splice(oi, 1);
    if (b.slot && b.slot.ball === b) { b.slot.ball = null; refreshSlot(b.slot); }
    b.slot = null;
    balls.delete(b.id);
    if (!animate || reducedMotion) { destroyBall(b); return; }
    b.removing = 0; dying.add(b);
  }

  /* ---------- загрузка фото (очередь, ближайшие к центру экрана — первыми) ---------- */
  const pending = [];
  let activeLoads = 0;
  function wantTexture(b) {
    if (b.texState === 'cancel') { b.texState = 'loading'; return; }
    if (!b.wish.photo || b.texState !== 'none') return;
    b.texState = 'queued'; pending.push(b);
  }
  function pumpLoads() {
    while (activeLoads < MAX_LOADS && pending.length) {
      let bi = 0, bs = -Infinity;
      for (let i = 0; i < pending.length; i++) {
        const p = pending[i];
        const sc = (p.flying ? 1e5 : 0) - Math.abs(p.y - camY);
        if (sc > bs) { bs = sc; bi = i; }
      }
      const b = pending.splice(bi, 1)[0];
      activeLoads++;
      b.texState = 'loading';
      loadPhotoCanvas(String(b.wish.photo), PAL[b.color], PHOTO_SIZE)
        .then((c) => {
          if (b.texState === 'disposed' || disposed) return;
          if (b.texState === 'cancel') { b.texState = 'none'; return; }
          const t = new THREE.CanvasTexture(c);
          t.anisotropy = 4;
          b.tex = t; texCount++;
          b.texState = 'ready';
          if (b.mesh) b.mesh.material.uniforms.uMap.value = t;
        })
        .catch(() => { if (b.texState !== 'disposed') b.texState = 'error'; })
        .finally(() => { activeLoads--; });
    }
  }
  function trimTextures() {
    if (texCount <= MAX_TEX) return;
    const list = [];
    for (const b of balls.values()) if (b.tex && !b.mesh) list.push(b);
    list.sort((a, c) => Math.abs(c.y - camY) - Math.abs(a.y - camY));
    for (const b of list) { if (texCount <= MAX_TEX * 0.85) break; dropTex(b); }
  }

  /* ---------- раздача мест ---------- */
  // Геометрия мест неизменна. Порядок — новые сверху: место 0 (под звездой) — самое новое
  // поздравление, по (created ↓, id). Единственное допустимое смещение — «конвейер» при
  // появлении/удалении поздравлений: каждый шарик плавно переезжает на своё новое место.
  const wishKey = (b) => [Number(b.wish.created) || 0, b.id];
  const byNewest = (a, c) => { const ka = wishKey(a), kc = wishKey(c); return kc[0] - ka[0] || (ka[1] < kc[1] ? -1 : ka[1] > kc[1] ? 1 : 0); };
  const MOVE_DUR = 1.0, MOVE_STAGGER = 0.03, MOVE_STAGGER_MAX = 0.45, DROP_DUR = 0.9;
  let firstAssign = true;
  function ensureCapacity(n) {
    if (layout.extendUntil(n)) { buildInst(); updateBounds(); }
  }
  function assign(animated) {
    const list = [];
    for (const b of balls.values()) if (b.removing < 0) list.push(b);
    list.sort(byNewest);
    ensureCapacity(list.length);
    for (const sl of layout.photos) sl.ball = null;
    const anim = animated && !firstAssign && !reducedMotion;
    let newRank = 0;
    list.forEach((b, i) => {
      const sl = layout.photos[i];
      if (!sl) return;
      const old = b.slot;
      sl.ball = b; b.slot = sl;
      if (!b.hasBase) {
        b.hasBase = true;
        b.delay = firstAssign ? sl.delay : 0;
        if (anim) {
          // новая игрушка «спускается» сверху на своё место (несколько новых — каскадом, новейшая первой)
          // появляется прямо у своего места «из радиоволн»: короткий спуск ≤30 ед. (не выше нижних лучей звезды),
          // масштаб 0.6→1, прозрачность 0→1, ease-out, в конце — толчок маятника
          const starLow = -STAR_R * 0.84 - 6;
          const y0 = Math.min(sl.y + 30, starLow - sl.r * 1.3);
          b.flying = { t: -newRank * 0.16, dur: DROP_DUR, y0: Math.max(sl.y, y0), ph: Math.random() * 6, pulsed: false };
          b.x = sl.x; b.y = b.flying.y0; b.z = sl.z; b.r = sl.r;
          newRank++;
          wantTexture(b);
        } else { b.x = sl.x; b.y = sl.y; b.z = sl.z; b.r = sl.r; }
      } else if (old !== sl) {
        if (anim && !b.flying) {
          const st = Math.min(i * MOVE_STAGGER, MOVE_STAGGER_MAX);
          b.mv = { x0: b.x, y0: b.y, z0: b.z, r0: b.r, t: -st };
        } else if (!b.flying) { b.mv = null; b.x = sl.x; b.y = sl.y; b.z = sl.z; b.r = sl.r; }
      }
    });
    firstAssign = false;
    if (discMesh) { for (const sl of layout.photos) writeInst(discMesh, sl); instDirty = true; }
    updateBounds();
  }

  /* ---------- камера: вертикальная прокрутка + лёгкий наклон ---------- */
  let camY = 0, targetY = 0, camLambda = 6, introDone = false;
  let yTop = 0, yBottom = 0;
  let yaw = 0, pitch = 0, dragYaw = 0;
  const mouse = { x: 0, y: 0, in: false };
  function starPx() { return view.w < 700 ? clamp(view.h * 0.147, 112, 126) : clamp(view.h * 0.147, 118, 134); }
  function bottomPx() { return view.w < 700 ? 150 : 160; }
  function updateBounds() {
    if (!layout) return;
    const prog = progressOf(camY);
    const want = 1;   // масштаб не зависит от числа поздравлений
    let rescaled = false;
    if (Math.abs(view.s - view.s0 * want) > 1e-4) {
      rescaled = true;
      view.s = view.s0 * want; view.visH = view.h / view.s; view.dist = (view.h / view.s / 2) / TAN;
      camera.far = view.dist + 4000; camera.updateProjectionMatrix();
    }
    const s = view.s;
    yTop = -(view.h / 2 - starPx()) / s;
    const treeBottom = -(layout.depth + 30);
    yBottom = Math.min(yTop, treeBottom + (view.h / 2 - bottomPx()) / s);
    if (introDone) { if (rescaled) camY = targetY = lerp(yTop, yBottom, prog); else { camY = clampY(camY); targetY = clampY(targetY); } }
    ground.position.set(0, treeBottom + 4, -40);
    hazeMat.uniforms.uCap.value = layout.capHalf; hazeMat.uniforms.uBottom.value = layout.depth;
    haze.scale.set(layout.capHalf * 2.6, layout.depth + 240, 1);
    haze.position.set(0, -(layout.depth + 240) / 2 + 60, -90);
    const gw = layout.halfW(layout.depth) * 1.12;
    ground.scale.set(gw, DARK ? 34 : 26, 1);
  }
  const clampY = (y) => clamp(y, yBottom, yTop);
  function progressOf(y) { return yTop - yBottom < 1 ? 0 : clamp((yTop - y) / (yTop - yBottom), 0, 1); }
  function computeView() {
    const { w, h } = viewSize();
    const s = scaleFor(w, h);
    view = { w, h, s, s0: s, visH: h / s, dist: (h / s / 2) / TAN };
    camera.aspect = w / h;
    camera.near = 10; camera.far = view.dist + 4000;
    camera.updateProjectionMatrix();
  }
  function placeCamera() {
    const d = view.dist;
    camera.position.set(Math.sin(yaw) * Math.cos(pitch) * d, camY + Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d);
    camera.lookAt(0, camY, 0);
    camera.updateMatrixWorld();
  }
  const toWorld = (px, py) => [(px - view.w / 2) / view.s, camY - (py - view.h / 2) / view.s];
  const PV = new THREE.Vector3();
  function toScreen(x, y, z) {
    PV.set(x, y, z).project(camera);
    const dz = view.dist - z;
    return [(PV.x * 0.5 + 0.5) * view.w, (0.5 - PV.y * 0.5) * view.h, view.s * view.dist / Math.max(1, dz)];
  }

  /* ---------- ввод ---------- */
  let hovered = null, hoverDirty = false;
  const selectCbs = new Set(), hoverCbs = new Set(), scrollCbs = new Set();
  const pointers = new Map();
  const drag = { active: false, id: -1, x0: 0, y0: 0, mode: null, y0cam: 0, lastY: 0, lastT: 0, vy: 0, yaw0: 0 };
  const lastPointer = { x: -1e4, y: -1e4 };
  let lastInteract = 0;
  const touchInteract = () => { lastInteract = time; };
  const unitsPerPx = () => 1 / view.s;

  function pick(cx, cy) {
    const rect = canvas.getBoundingClientRect();
    const x = cx - rect.left, y = cy - rect.top;
    let best = null, bd = Infinity;
    for (const b of balls.values()) {
      if (!b.mesh || b.removing >= 0 || b.appear < 0.3) continue;
      const R = b.r * b.spx * 1.04;
      const d = Math.hypot(x - b.sx, y - b.sy);
      if (d < R && d / R < bd) { bd = d / R; best = b; }
    }
    return best;
  }
  const ptrV = { x: 0, lastX: 0, lastT: 0 };
  /** Толчок маятника: dir > 0 — низ игрушки уходит вправо. |dir| ≤ 1 → до ≈8–10°. */
  function swingKick(b, dir) {
    if (!b || reducedMotion) return;
    b.rotV = clamp(b.rotV + dir * 1.6, -2.2, 2.2);
  }
  function kickFromPointer(b, clientX) {
    const rect = canvas.getBoundingClientRect();
    const v = ptrV.x;                       // px/с по горизонтали
    let dir = clamp(v / 700, -1, 1);
    if (Math.abs(dir) < 0.7) {              // медленный курсор/тап — толкаем от стороны входа/касания
      const side = Math.abs(dir) > 0.15 ? Math.sign(dir) : clientX - rect.left < b.sx ? 1 : -1;
      dir = side * 0.7;
    }
    swingKick(b, dir);
  }
  function setHover(b) {
    if (hovered === b) return;
    if (b) kickFromPointer(b, lastPointer.x);
    hovered = b;
    canvas.style.cursor = b ? 'pointer' : '';
    const w = b ? b.wish : null;
    hoverCbs.forEach((cb) => { try { cb(w); } catch (e) { console.error(e); } });
  }
  const onPointerDown = (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size > 1) return;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    Object.assign(drag, { active: true, id: e.pointerId, x0: e.clientX, y0: e.clientY, mode: null, y0cam: camY, lastY: e.clientY, lastT: performance.now(), vy: 0, yaw0: dragYaw });
    targetY = camY;
    touchInteract();
  };
  const onPointerMove = (e) => {
    lastPointer.x = e.clientX; lastPointer.y = e.clientY;
    {
      const t = performance.now(), dtp = Math.max(1, t - ptrV.lastT) / 1000;
      ptrV.x = t - ptrV.lastT > 120 ? 0 : lerp(ptrV.x, (e.clientX - ptrV.lastX) / dtp, 0.5);
      ptrV.lastX = e.clientX; ptrV.lastT = t;
    }
    if (e.pointerType === 'mouse') {
      mouse.in = true; hoverDirty = true;
      const rect = canvas.getBoundingClientRect();
      mouse.x = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      mouse.y = clamp(((e.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
    }
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!drag.active || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.mode && Math.hypot(dx, dy) > 6) drag.mode = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'tilt' : 'scroll';
    const now = performance.now();
    const dtp = Math.max(1, now - drag.lastT) / 1000;
    drag.vy = lerp(drag.vy, (e.clientY - drag.lastY) / dtp, 0.35);
    drag.lastY = e.clientY; drag.lastT = now;
    if (drag.mode === 'scroll') camY = targetY = clampY(drag.y0cam + dy * unitsPerPx());
    else if (drag.mode === 'tilt') dragYaw = clamp(drag.yaw0 - (dx / view.w) * 0.6, -0.26, 0.26);
    touchInteract();
  };
  const onPointerUp = (e) => {
    const had = pointers.delete(e.pointerId);
    if (!had || !drag.active || e.pointerId !== drag.id) return;
    drag.active = false;
    const stale = performance.now() - drag.lastT > 90;
    if (drag.mode === 'scroll' && !stale) { targetY = clampY(camY + drag.vy * unitsPerPx() * 0.35); camLambda = 3.5; }
    else if (!drag.mode) {
      const b = pick(e.clientX, e.clientY);
      if (b) {
        ptrV.x = 0; kickFromPointer(b, e.clientX);   // тап/клик: толчок от точки касания
        showLabel(b, 3);
        selectCbs.forEach((cb) => { try { cb(b.wish); } catch (err) { console.error(err); } });
      }
    }
    drag.mode = null;
    touchInteract();
  };
  const onPointerLeave = (e) => { if (e.pointerType === 'mouse') { mouse.in = false; setHover(null); } };
  const onWheel = (e) => {
    e.preventDefault();
    const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? view.h : 1;
    const dy = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : 0;
    targetY = clampY(targetY - dy * k * unitsPerPx());
    camLambda = 7;
    hoverDirty = true;
    touchInteract();
  };
  const onKey = (e) => {
    if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(t.tagName))) return;
    if (document.querySelector('.elka-modal.is-open, .elka-card.is-open, [aria-modal="true"]:not([hidden])')) return;
    const vh = view.visH;
    let dy = 0;
    if (e.key === 'ArrowUp') dy = vh * 0.3;
    else if (e.key === 'ArrowDown') dy = -vh * 0.3;
    else if (e.key === 'PageUp') dy = vh * 0.85;
    else if (e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey)) dy = -vh * 0.85;
    else if (e.key === 'Home') { targetY = yTop; camLambda = 2.5; touchInteract(); e.preventDefault(); return; }
    else if (e.key === 'End') { targetY = yBottom; camLambda = 2.5; touchInteract(); e.preventDefault(); return; }
    else return;
    e.preventDefault();
    targetY = clampY(targetY + dy);
    camLambda = 6;
    touchInteract();
  };
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKey);

  /* ---------- подписи ---------- */
  const labelOwner = new Map(); // ball → {el, until}
  const labelEls = [];
  function labelEl() {
    let el = labelEls.find((x) => !x._used);
    if (!el) {
      el = document.createElement('div');
      Object.assign(el.style, {
        position: 'absolute', left: '0', top: '0', padding: '4px 11px 5px', borderRadius: '999px',
        background: DARK ? 'rgba(8,16,36,0.32)' : 'rgba(255,255,255,0.74)', backdropFilter: 'blur(8px)', webkitBackdropFilter: 'blur(8px)',
        color: DARK ? '#ffffff' : '#1B2A4A', textShadow: DARK ? '0 1px 6px rgba(0,0,0,0.55)' : 'none', font: `600 ${isMobile ? 13 : 14}px/1.2 Onest, Manrope, "Segoe UI", system-ui, sans-serif`,
        whiteSpace: 'nowrap', opacity: '0', transition: 'opacity .35s ease', boxShadow: DARK ? 'none' : '0 2px 12px rgba(27,42,74,0.12)',
        willChange: 'transform, opacity', maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis',
      });
      labelLayer.appendChild(el);
      labelEls.push(el);
    }
    el._used = true;
    return el;
  }
  // подпись освобождается вместе с шариком: скрыть и вернуть элемент в пул (иначе «залипает» в DOM)
  function freeLabel(b) {
    const L = labelOwner.get(b);
    if (!L) return;
    L.el.style.opacity = '0'; L.el._used = false;
    labelOwner.delete(b);
  }
  const live = (b) => balls.get(b.id) === b;   // тот же объект, а не замена с тем же id
  const tempLabels = new Map(); // ball → время до
  function showLabel(b, sec) { tempLabels.set(b, time + sec); }
  let idlePick = [], idleT = 0;
  function updateLabels(dt) {
    const want = [];
    if (hovered && hovered.mesh) want.push(hovered);
    for (const [b, until] of tempLabels) { if (until < time || !live(b)) tempLabels.delete(b); else if (b.mesh && !want.includes(b)) want.push(b); }
    const moving = Math.abs(targetY - camY) > 3 || drag.mode === 'scroll';
    idleT -= dt;
    if (moving) { idlePick = []; idleT = 0.6; }
    else if (idleT <= 0) {
      idleT = 0.7;
      const cx = view.w / 2, cy = view.h * 0.5;
      const cand = [];
      for (const b of balls.values()) {
        if (!b.mesh || b.flying || b.mv || b.texState !== 'ready' || b.dim < 0.6 || b.appear < 1) continue;
        if (b.sy < 90 || b.sy > view.h - 190) continue;
        cand.push([Math.hypot(b.sx - cx, (b.sy - cy) * 1.2) - (idlePick.includes(b) ? 60 : 0), b]);
      }
      cand.sort((a, c) => a[0] - c[0]);
      idlePick = cand.slice(0, isMobile ? 1 : 2).map((x) => x[1]);
    }
    for (const b of idlePick) if (b.mesh && !want.includes(b) && live(b)) want.push(b);
    // раскладка без наложений
    const rects = [];
    const shown = new Set();
    for (const b of want) {
      const text = String(b.wish.name || '').trim();
      if (!text) continue;
      let L = labelOwner.get(b);
      const shortText = text.length > 26 ? text.slice(0, 25) + '…' : text;
      if (!L) { L = { el: labelEl(), b }; labelOwner.set(b, L); L.el.style.opacity = '0'; L.fresh = 2; }
      if (L.el.textContent !== shortText) L.el.textContent = shortText;   // имя могло обновиться в ленте
      const x = b.sx, y = b.sy + b.r * b.spx * 1.1 + 6;
      const wpx = L.el.offsetWidth || 100, hpx = L.el.offsetHeight || 24;
      const r = [x - wpx / 2, y, x + wpx / 2, y + hpx];
      let hit = r[0] < 4 || r[2] > view.w - 4;
      if (!hit && b !== hovered && !tempLabels.has(b)) {
        for (const o of balls.values()) {
          if (o === b || !o.mesh) continue;
          const R = o.r * o.spx * 0.72;
          const nx = clamp(o.sx, r[0], r[2]), ny = clamp(o.sy, r[1], r[3]);
          if ((nx - o.sx) ** 2 + (ny - o.sy) ** 2 < R * R) { hit = true; break; }
        }
      }
      for (const q of rects) if (r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]) { hit = true; break; }
      if (hit) continue;
      rects.push(r);
      shown.add(b);
      L.el.style.transform = `translate3d(${(x - wpx / 2).toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      if (L.fresh > 0) L.fresh--; else L.el.style.opacity = String(b.dim);
    }
    for (const [b, L] of labelOwner) {
      if (shown.has(b)) continue;
      L.el.style.opacity = '0';
      L.gone = (L.gone || 0) + dt;
      if (L.gone > 0.4 || !live(b)) { L.el._used = false; labelOwner.delete(b); }
    }
    for (const L of labelOwner.values()) if (shown.has(L.b)) L.gone = 0;
  }

  /* ---------- цикл ---------- */
  let raf = 0, lastT = 0, time = 0, paused = false, disposed = false;
  let introClock = reducedMotion ? 99 : 0;
  // скролл «оживляет» ёлку: скорость камеры → качание игрушек, параллакс слоёв, вращение снежинок
  const SC = { prevY: NaN, v: 0, lagY: NaN, spin: 0, spinV: 0 };
  const entered = new Set();   // игрушки, уже появлявшиеся на экране в этой сессии
  let lastReport = { y: NaN, h: NaN };
  const hov = { x: 0, y: 0, r: 1, k: 0 };
  const wave = { x: 0, y: 0, r: 1, age: 9 };
  let focusBallRef = null;

  function fieldOff(x, y, ph, amp, out) {
    const t = U.uTime.value;
    const fr = 0.8 + fract(ph * 3.1) * 0.5;
    out[0] = amp * Math.sin(t * 0.7 * fr + ph); out[1] = amp * Math.cos(t * 0.55 * fr + ph * 1.7);
    if (hov.k > 0.001) {
      const dx = x - hov.x, dy = y - hov.y, L = Math.hypot(dx, dy);
      if (L > hov.r * 0.6) { const f = hov.k * 4 * (1 - smooth(hov.r * 1.2, hov.r * 3.2, L)); out[0] += (dx / L) * f; out[1] += (dy / L) * f; }
    }
    if (wave.age < 2) {
      const dx = x - wave.x, dy = y - wave.y, L = Math.hypot(dx, dy);
      if (L > wave.r * 0.6) {
        const env = Math.exp(-wave.age * 2.6) * Math.sin(Math.min(wave.age * 7, Math.PI));
        const f = 9 * env * (1 - smooth(wave.r * 1.3, wave.r * 4, L));
        out[0] += (dx / L) * f; out[1] += (dy / L) * f;
      }
    }
    return out;
  }
  const FO = [0, 0];
  const SCROLL_SWING = 0.12;   // ≈7° предел качания от скролла
  function hash01(id) { let h = 2166136261; const str = String(id); for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10007) / 10007; }

  function updateBall(b, dt, yMin, yMax) {
    const s = b.slot;
    if (b.removing >= 0) {
      b.removing += dt;
      b.appear = Math.max(0, 1 - b.removing / 0.5);
      if (b.removing > 0.5) { destroyBall(b); return; }
    } else if (s && b.mv) {
      // конвейер: переезд на новое место, ease-in-out, на прибытии — лёгкое качание
      const M = b.mv;
      M.t += dt;
      const e = easeInOut(clamp(M.t / MOVE_DUR, 0, 1));
      b.x = lerp(M.x0, s.x, e); b.y = lerp(M.y0, s.y, e); b.z = lerp(M.z0, s.z, e); b.r = lerp(M.r0, s.r, e);
      if (M.t >= MOVE_DUR) { b.mv = null; b.x = s.x; b.y = s.y; b.z = s.z; b.r = s.r; swingKick(b, (Math.random() < 0.5 ? -1 : 1) * 0.35); }
    } else if (s && !b.flying) {
      b.x = s.x; b.y = s.y; b.z = s.z; b.r = s.r;   // игрушка стоит на своём месте
    }
    // полёт «снежинкой» сверху
    let fx = 0, fy = 0, frot = 0;
    if (b.flying) {
      const F = b.flying;
      F.t += dt;
      const k = clamp(F.t / F.dur, 0, 1);
      const e = 1 - Math.pow(1 - k, 3);                 // ease-out
      b.x = s.x; b.y = lerp(F.y0, s.y, e); b.z = s.z;
      b.flyScale = 0.6 + 0.4 * e;
      b.flyAlpha = F.t <= 0 ? 0 : smooth(0, 0.45, k);
      if (F.t > 0 && !F.pulsed) { F.pulsed = true; b.pulse = 1; b.pulseT = 0; }   // вспышка-«волна»
      if (k >= 1) {
        b.flying = null; b.flyScale = 1; b.flyAlpha = 1;
        showLabel(b, 4);
        swingKick(b, Math.random() < 0.5 ? -0.55 : 0.55);
      }
    }
    // видимость (виртуализация)
    const inView = b.flying || (b.y > yMin && b.y < yMax);
    if (!inView) { if (b.mesh) releaseMesh(b); return; }
    if (!b.mesh) {
      b.mesh = makeMesh();
      const u = b.mesh.material.uniforms;
      u.uMap.value = b.tex || placeholders[b.color];
      const P = PAL[b.color]; u.uRing.value.set(...P.ring); u.uBody.value.set(...P.body); u.uCap.value.set(...P.cap);
      wantTexture(b);
    }
    b.lastSeen = time;
    if (b.tex && b.mesh.material.uniforms.uMap.value !== b.tex) b.mesh.material.uniforms.uMap.value = b.tex;
    // маятник вокруг точки подвеса (петелька): единственное допустимое движение игрушки
    if (!reducedMotion) {
      // инерция при скролле: цель качания следует за скоростью с индивидуальной задержкой и силой
      const hs = hash01(b.id);
      const side = Math.abs(b.x) > 12 ? Math.sign(b.x) : (hs > 0.5 ? 1 : -1);
      const want = -side * SCROLL_SWING * Math.tanh(SC.v / 1400) * (0.75 + 0.5 * hs);
      b.sTgt = damp(b.sTgt || 0, want, 3 + 5 * fract(hs * 7.1), dt);
      b.rotV += (-(b.rot - b.sTgt) * SW_K - b.rotV * SW_C) * dt;
      b.rot = clamp(b.rot + b.rotV * dt, -SW_MAX, SW_MAX);
    } else { b.rot = 0; b.rotV = 0; }
    b.hover = damp(b.hover, hovered === b ? 1 : 0, 10, dt);
    // появление (каскад на старте) и масштаб
    let k = 1;
    if (s && !b.flying && b.delay) { const q = clamp((introClock - b.delay) / 0.7, 0, 1); k = 1 - Math.pow(1 - q, 3); }
    // первое появление на экране при скролле: 0.85→1 и прозрачность, 0.4 с, один раз за сессию
    if (!entered.has(b.id) && Math.abs(b.y - camY) < view.visH / 2 + b.r * 0.3) {
      entered.add(b.id);
      if (!reducedMotion && introClock > 1.6 && !b.flying && !b.mv && b.removing < 0) b.enterT = 0;
    }
    let ek = 1;
    if (b.enterT != null) {
      b.enterT += dt;
      const q = clamp(b.enterT / 0.4, 0, 1); ek = 1 - Math.pow(1 - q, 3);
      if (q >= 1) b.enterT = null;
    }
    const sc = b.r * k * b.appear * (b.flying ? b.flyScale ?? 0.6 : 1) * (0.85 + 0.15 * ek);
    const th = b.rot + frot, hp = b.r * PIVOT;
    const px = b.x + fx + Math.sin(th) * hp, py = b.y + fy + hp - Math.cos(th) * hp, pz = b.z;
    b.mesh.position.set(px, py, pz);
    b.mesh.rotation.z = th;
    b.mesh.material.uniforms.uRot.value = th;
    b.mesh.scale.set(sc, sc, 1);
    // uniforms
    b.dim = damp(b.dim, b.dimTarget, 6, dt);
    b.pulseT += dt;
    if (b.pulse > 0) b.pulse = Math.max(0, b.pulse - dt / 2.8);
    const u = b.mesh.material.uniforms;
    u.uOpacity.value = b.dim * (b.flying ? b.flyAlpha ?? 0 : k) * ek;
    u.uMine.value = b.wish.mine ? 1 : 0;
    u.uPulse.value = reducedMotion ? Math.min(b.pulse * 2, 1) * 0.8 : Math.sin(Math.PI * Math.min(1, b.pulse * 1.0)) ** 0.5;
    u.uPulseT.value = b.pulseT;
    u.uHover.value = b.hover;
    u.uShade.value = s ? (s.shade ?? 1) : 1;
    const sp = toScreen(px, py, pz);
    b.sx = sp[0]; b.sy = sp[1]; b.spx = sp[2] * k * b.appear * (b.flying ? b.flyScale ?? 0.6 : 1);
  }

  function frame(now) {
    raf = 0;
    if (paused || disposed) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000));
    lastT = now;
    time += dt;
    if (!reducedMotion) { U.uTime.value += dt; introClock += dt; }
    U.uIntro.value = introClock;

    // камера
    if (!drag.active || drag.mode !== 'scroll') camY = damp(camY, targetY, camLambda, dt);
    if (Math.abs(camY - targetY) < 0.05) camLambda = 6;
    if (!drag.active || drag.mode !== 'tilt') dragYaw = damp(dragYaw, 0, 1.6, dt);
    let ty = 0, tp = 0;
    if (!reducedMotion) {
      if (mouse.in) { ty = -mouse.x * 0.2; tp = mouse.y * 0.1; }
    }
    yaw = damp(yaw, clamp(ty + dragYaw, -0.26, 0.26), 2.4, dt);
    pitch = damp(pitch, tp, 2.4, dt);
    placeCamera();

    // скорость скролла (мировые ед./с ≈ px/с при масштабе 1), сглаженная
    if (reducedMotion) { SC.v = 0; U.uPar.value = 0; }
    else {
      // первый кадр или мгновенный прыжок (resize, scrollTo без анимации) — не считаем скоростью
      if (!Number.isFinite(SC.prevY) || Math.abs(camY - SC.prevY) > view.visH * 0.5) { SC.prevY = camY; SC.lagY = camY; }
      const vRaw = dt > 0 ? (camY - SC.prevY) / dt : 0;
      SC.prevY = camY;
      SC.v = damp(SC.v, clamp(vRaw, -6000, 6000), 12, dt);
      if (Math.abs(SC.v) < 1) SC.v = 0;
      SC.lagY = damp(SC.lagY, camY, 7, dt);
      U.uPar.value = clamp(camY - SC.lagY, -260, 260);
      // снежинки: разгон от скорости, затем плавное замедление
      SC.spinV = damp(SC.spinV, clamp(SC.v / 900, -2.4, 2.4), 2.2, dt);
      SC.spin += SC.spinV * dt;
      U.uSpin.value = SC.spin;
    }

    // звезда — лёгкое покачивание
    starGroup.quaternion.copy(camera.quaternion);
    const sk = reducedMotion ? 1 : 1 - Math.pow(1 - clamp(introClock / 0.8, 0, 1), 3);
    starGroup.scale.setScalar(sk);
    if (DARK) { const gl = STAR_R * 2.15 * sk; starShadow.position.set(0, 0, 0); starShadow.scale.set(gl, gl, 1); }
    else { starShadow.position.set(STAR_R * 0.12, -STAR_R * 0.2, 0); starShadow.scale.set(STAR_R * 1.25 * sk, STAR_R * 1.2 * sk, 1); }

    // наведение: соседи расступаются
    if (hovered && hovered.slot) { hov.x = hovered.x; hov.y = hovered.y; hov.r = hovered.r; }
    hov.k = 0;   // соседи не двигаются
    U.uHov.value.set(hov.x, hov.y, hov.r, hov.k);
    wave.age += dt;
    U.uWave.value.set(0, 0, 1, 9);

    // шарики
    const half = view.visH / 2 + 260;
    const yMin = camY - half, yMax = camY + half;
    for (const b of balls.values()) updateBall(b, dt, yMin, yMax);
    for (const b of [...dying]) updateBall(b, dt, yMin, yMax);
    if (instDirty && discMesh) { discMesh.instanceMatrix.needsUpdate = true; instDirty = false; }
    pumpLoads();
    if ((time * 2 | 0) % 4 === 0) trimTextures();

    if (hoverDirty && mouse.in && !drag.mode) { hoverDirty = false; setHover(pick(lastPointer.x, lastPointer.y)); }
    if (Math.abs(camY - targetY) > 0.5) hoverDirty = true;
    updateLabels(dt);

    for (const L of snowLayers) {
      L.m.uniforms.uTime.value = reducedMotion ? 0 : U.uTime.value;
      L.m.uniforms.uCamY.value = camY;
    }

    if (Math.abs(camY - lastReport.y) > 0.5 || layout.depth !== lastReport.h) {
      lastReport = { y: camY, h: layout.depth };
      const info = { progress: progressOf(camY), height: layout.depth, screens: layout.depth / Math.max(1, view.visH) };
      scrollCbs.forEach((cb) => { try { cb(info); } catch (e) { console.error(e); } });
    }
    renderer.render(scene, camera);
  }

  function start() {
    if (raf || paused || disposed || document.hidden) return;
    lastT = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function resize() {
    const prog = progressOf(camY);
    computeView();
    renderer.setPixelRatio(dprFor());
    renderer.setSize(view.w, view.h, false);
    const sz = renderer.getDrawingBufferSize(new THREE.Vector2());
    GU.uScale.value = sz.y / (2 * TAN);
    for (const L of snowLayers) {
      L.m.uniforms.uScale.value = sz.y / (2 * TAN);
      L.m.uniforms.uH.value = view.visH * 1.6 + 400;
    }
    updateBounds();
    camY = targetY = lerp(yTop, yBottom, prog);
    if (!raf && !paused && !disposed && layout) { placeCamera(); renderer.render(scene, camera); }
  }

  /* ---------- старт ---------- */
  computeView();
  layout = createLayout(CAP);
  layout.extendUntil(0);
  buildInst();
  updateBounds();
  camY = targetY = yTop;
  introDone = true;
  resize();
  const ro = new ResizeObserver(() => resize());
  ro.observe(container);
  placeCamera();
  try { renderer.compile(scene, camera); } catch (e) { /* noop */ }
  await Promise.race([logoReady, new Promise((r) => setTimeout(r, 1200))]);
  const onVis = () => { if (document.hidden) { if (raf) cancelAnimationFrame(raf); raf = 0; } else start(); };
  document.addEventListener('visibilitychange', onVis);
  start();

  /* ------------------------------------------------------------------ */
  /* Публичный API                                                      */
  /* ------------------------------------------------------------------ */

  function setWishes(wishes) {
    const list = (Array.isArray(wishes) ? wishes : []).filter((w) => w && w.id != null).slice(0, maxBalls);
    const keep = new Set(list.map((w) => String(w.id)));
    for (const b of [...balls.values()]) if (!keep.has(b.id)) destroyBall(b);
    const next = [], seen = new Set();
    for (const w of list) {
      const id = String(w.id);
      if (seen.has(id)) continue;
      seen.add(id);
      let b = balls.get(id);
      if (b) b.wish = w; else b = makeBall(w);
      next.push(b);
    }
    order = next;
    assign(true);   // первый вызов — без анимации; потом новые сверху, остальные едут вниз
  }

  function addWish(wish, { animate = true } = {}) {
    if (!wish || wish.id == null) return;
    const id = String(wish.id);
    if (balls.has(id)) {
      const b = balls.get(id); b.wish = { ...b.wish, ...wish };
      if (animate || wish.mine) focusBall(b);
      return;
    }
    if (balls.size >= maxBalls) {
      let oldest = null;
      for (const b of balls.values()) if (!b.flying && (!oldest || (b.wish.created || 0) < (oldest.wish.created || 0))) oldest = b;
      if (oldest) removeBall(oldest, true);
    }
    // время создания не раньше самого нового на ёлке — новое всегда встаёт наверх
    let newest = 0;
    for (const o of balls.values()) newest = Math.max(newest, Number(o.wish.created) || 0);
    const created = Number(wish.created) || Math.max(Math.floor(Date.now() / 1000), newest + 1);
    const w = { ...wish, created };
    const b = makeBall(w);
    order.unshift(b);
    assign(true);
    if (!b.slot) return;
    // камера: свой шарик из формы — наверх; иначе не трогаем (вверху и так видно, внизу — «проезжают мимо»)
    if (animate && w.mine) { targetY = yTop; camLambda = 2.6; touchInteract(); if (reducedMotion) camY = targetY; }
    if (!b.flying) { b.pulse = 1; b.pulseT = 0; showLabel(b, 4); }
  }

  function focusBall(b) {
    if (!b || !b.slot) return;
    targetY = clampY(b.slot.y);
    camLambda = 2.6;
    if (reducedMotion) camY = targetY;
    b.pulse = 1; b.pulseT = 0;
    focusBallRef = b;
    showLabel(b, 4);
    touchInteract();
  }
  function focusWish(id) {
    const b = balls.get(String(id));
    if (!b) return false;
    if (!b.flying) focusBall(b);
    return true;
  }
  function setFilter(colorId) {
    const c = colorId && COLOR_IDS.includes(colorId) ? colorId : null;
    for (const b of balls.values()) b.dimTarget = !c || b.color === c ? 1 : DIM_ALPHA;
    currentFilter = c;
  }
  let currentFilter = null;
  function getStats() {
    const byColor = {};
    for (const id of COLOR_IDS) byColor[id] = 0;
    for (const b of balls.values()) byColor[b.color]++;
    return { byColor, total: balls.size };
  }
  function scrollTo(progress, { animate = true } = {}) {
    const p = clamp(Number(progress) || 0, 0, 1);
    targetY = lerp(yTop, yBottom, p);
    if (!animate || reducedMotion) camY = targetY;
    camLambda = 2.6;
    touchInteract();
  }
  function setPaused(p) {
    paused = !!p;
    if (paused) { if (raf) cancelAnimationFrame(raf); raf = 0; }
    else start();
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
    for (const m of meshPool) { m.material.dispose(); world.remove(m); }
    disposeInst();
    for (const d of disposables) { try { d.dispose(); } catch (e) { /* noop */ } }
    renderer.dispose();
    selectCbs.clear(); hoverCbs.clear(); scrollCbs.clear();
    if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    if (labelLayer.parentNode) labelLayer.parentNode.removeChild(labelLayer);
  }

  if (opts.debug) window.__snowRot = () => (hovered ? hovered.rot : 0);
  if (opts.debug) window.__snowScroll = () => { const m = [...balls.values()].filter((b) => b.mesh); return { v: Math.round(SC.v), par: +U.uPar.value.toFixed(1), spin: +SC.spinV.toFixed(2), maxDeg: +(Math.max(0, ...m.map((b) => Math.abs(b.rot))) * 57.3).toFixed(1), entering: m.filter((b) => b.enterT != null).length }; };
  if (opts.debug) window.__snowBalls = () => [...balls.values()].filter((b) => b.mesh).map((b) => [b.wish.name, Math.round(b.sx), Math.round(b.sy), Math.round(b.r * b.spx)]);
  if (opts.debug) window.__snowDbg = () => JSON.stringify({
    dpr: renderer.getPixelRatio(), s: view.s, cap: layout.capHalf, depth: layout.depth, photos: layout.photos.length,
    items: layout.items.length, meshes: [...balls.values()].filter((b) => b.mesh).length, tex: texCount, camY, yTop, yBottom,
    calls: renderer.info.render.calls, tris: renderer.info.render.triangles, filter: currentFilter,
  });

  return {
    setWishes,
    addWish,
    focusWish,
    onSelect(cb) { if (typeof cb === 'function') selectCbs.add(cb); return () => selectCbs.delete(cb); },
    onHover(cb) { if (typeof cb === 'function') hoverCbs.add(cb); return () => hoverCbs.delete(cb); },
    onScroll(cb) {
      if (typeof cb !== 'function') return () => {};
      scrollCbs.add(cb);
      try { cb({ progress: progressOf(camY), height: layout.depth, screens: layout.depth / Math.max(1, view.visH) }); } catch (e) { console.error(e); }
      return () => scrollCbs.delete(cb);
    },
    scrollTo,
    scrollToTop(o) { scrollTo(0, o); },
    setPaused,
    setFilter,
    getStats,
    dispose,
  };
}
