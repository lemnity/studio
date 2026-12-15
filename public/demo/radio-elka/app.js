// Радио ёлка — интерфейс: загрузка поздравлений, форма с фото, карточка шарика.
// 3D-сцена — scene.js, стили — art.css, сервер — server/elka (API /api/elka/*).
// Без сервера (локально, GitHub Pages) страница работает в демо-режиме: шарики-примеры + ваши шарики из localStorage.
// ?next=1 — черновик сцены (scene-next.js), без параметра — стабильная scene.js
// ?style=snow — светлый «снежный» вариант ёлки (scene-snow.js + body.theme-snow)
const QS = new URLSearchParams(location.search);
const STYLE = QS.get('style') === 'classic' || QS.has('next') ? 'classic' : 'snow';   // основной вариант — ёлка из игрушек; старая — ?style=classic
// ёлка из игрушек — на тёмном ночном фоне (CSS-слой .elka-bg; светлая тема — ?style=snow&theme=light)
if (STYLE === 'snow') document.body.classList.add(QS.get('theme') === 'light' ? 'theme-snow' : 'has-css-bg');
if (STYLE === 'snow') document.addEventListener('DOMContentLoaded', () => { const h = document.querySelector('.elka-hint'); if (h) h.textContent = 'Листайте вниз и нажмите на игрушку'; });
const SCENE_URL = STYLE === 'snow' ? './scene-snow.js' : QS.has('next') ? './scene-next.js' : './scene.js';

const CONFIG = {
  station: 'Радио Западной Сибири',
  api: '/api/elka',
  refreshMs: 60_000,
  maxBalls: 1000,
};
const COLORS = ['ruby', 'gold', 'sapphire', 'emerald', 'silver'];
const LS_KEY = 'radio-elka:mine';
const NOW = Math.floor(Date.now() / 1000);

const SEED = [
  ['Семья Ковалёвых, Заречный', 'С Новым годом, Тюмень! Пусть в каждом доме будет тепло, а в эфире — любимые песни. Спасибо радио, что вы с нами каждое утро!', 'ruby'],
  ['Галина Петровна и внук Тёма', 'Слушаем вас всей семьёй уже двадцать лет. Здоровья всем землякам, мира и пусть сбудется самое заветное!', 'gold'],
  ['Лена и Саша, Мыс', 'Каток на Цветном, горячий чай и ваша волна в наушниках — вот наш идеальный декабрь. Счастья, город!', 'sapphire'],
  ['Бублик и его хозяйка Оля', 'Бублик гавкает «С Новым годом!» всем собакам и людям Тюмени. Гуляйте больше и не мёрзните!', 'emerald'],
  ['Миша, 7 лет', 'Я слепил снеговика выше папы! Желаю всем подарков и чтобы на каникулах был снег.', 'silver'],
  ['Утренний эфир', 'Дорогие слушатели! Спасибо за каждое ваше сообщение и звонок. Встретимся в новом году — с новыми песнями и добрыми новостями.', 'ruby'],
  ['Андрей, водитель маршрута 25', 'Каждый день вожу вас по городу под радио. Пусть дороги будут чистыми, а пробки — короткими. С праздником!', 'gold'],
  ['Студенты ТюмГУ', 'Сессию сдадим, Новый год встретим! Желаем всем молодости в душе и громкой музыки.', 'sapphire'],
  ['Деды Морозы с Лесобазы', 'Подарки упакованы, олени заправлены. Ждите, тюменцы, — к каждому заглянем!', 'emerald'],
  ['Нина и Виктор, 45 лет вместе', 'Желаем всем молодым парам пронести любовь через годы, как мы. Берегите друг друга!', 'silver'],
  ['Катя, Тюменская слобода', 'Какао, гирлянды и любимое радио — уютного вам Нового года, земляки!', 'ruby'],
  ['Ваня и его санки', 'С горки на Затюменском парке — лучшее, что есть зимой! Всем весёлых праздников!', 'gold'],
  ['Ольга, Тобольск', 'Привет из Тобольского кремля! Пусть новый год будет таким же светлым, как наш снег.', 'sapphire'],
  ['Семья Ахметовых, Ишим', 'Ёлка наряжена, пельмени налеплены — ждём курантов! Счастья всем слушателям.', 'emerald'],
  ['Дмитрий, Сургут', 'Вахта вахтой, а радио всегда рядом. Обнимаю родных и всех северян!', 'silver'],
  ['Бабушка Валя, Ялуторовск', 'Внуки, приезжайте скорее! А всем землякам — тепла и крепкого здоровья.', 'ruby'],
  ['Коллектив детсада «Солнышко»', 'Наши малыши выучили песенку про ёлочку и поют её вместе с вами в эфире!', 'gold'],
  ['Артём, Нижневартовск', 'Минус сорок за окном, а на душе тепло. С Новым годом, Югра!', 'sapphire'],
  ['Света и Кузя', 'Кот Кузя уже уронил три шарика с ёлки — значит, праздник начался. Мур!', 'emerald'],
  ['Пожарная часть №3', 'Берегите себя и гирлянды! Спокойных праздников без вызовов.', 'silver'],
  ['Настя, Заводоуковск', 'Пусть все мечты, загаданные под бой курантов, обязательно сбудутся!', 'ruby'],
  ['Игорь, Ханты-Мансийск', 'Лыжня на Самаровском чугасе ждёт! Спорта, бодрости и снежной зимы.', 'gold'],
  ['Хор «Сибирские голоса»', 'Поём для вас колядки и желаем, чтобы в каждом доме звучала музыка.', 'sapphire'],
  ['Петя и Маша, Новый Уренгой', 'Первый Новый год вместе на Севере — пусть он будет самым тёплым!', 'emerald'],
  ['Таксист Рустам', 'Довезу до ёлки, до мамы, до счастья. С праздником, дорогие пассажиры!', 'silver'],
  ['Школа №25, 5 «Б»', 'Каникулы! Желаем всем учителям отдохнуть, а нам — побольше снега.', 'ruby'],
  ['Людмила, Тобольск', 'Спасибо за любимые песни по утрам. Пусть новый год принесёт добрые вести.', 'gold'],
  ['Сергей, Ноябрьск', 'Привет Тюмени от северян! Пусть дорога домой будет быстрой.', 'sapphire'],
  ['Волонтёры «Тёплый дом»', 'Спасибо всем, кто помогал в этом году. Добро возвращается!', 'emerald'],
  ['Тимур, 10 лет', 'Хочу, чтобы у всех были собаки и снегокаты. С Новым годом!', 'silver'],
  ['Аня, Ишим', 'Мандарины, плед и любимое радио — желаю всем такого же уюта.', 'ruby'],
  ['Дед Мороз из Тюмени', 'Список послушных детей проверен — подарков хватит всем!', 'gold'],
].map(([name, text, color], i) => ({
  id: `seed${String(i + 1).padStart(2, '0')}`,
  name, text, color,
  photo: `./seed/${String(i + 1).padStart(2, "0")}.webp`,
  created: NOW - (i + 1) * 3600 * 5,
}));

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

let tree = null;
let demo = false;
let total = 0;
const known = new Map(); // id → wish

/* ---------- утилиты ---------- */
function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
function setCount(n) {
  $('#count').textContent = n.toLocaleString('ru-RU');
  $('#count-word').textContent = plural(n, 'поздравление', 'поздравления', 'поздравлений');
}
function fmtDate(sec) {
  return new Date(sec * 1000).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
}
let toastTimer;
function toast(msg, ms = 4200) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('is-show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('is-show'), ms);
}
function loadMine() {
  try { return JSON.parse(localStorage.getItem(LS_KEY)) || []; } catch { return []; }
}
function saveMine(list) {
  // фото в data:URL ~50–150 КБ; храним не больше 5 своих шариков
  for (let k = Math.min(list.length, 5); k > 0; k--) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(list.slice(-k))); return; } catch { /* переполнено — храним меньше */ }
  }
}

/* ---------- данные ---------- */
async function fetchWishes() {
  const r = await fetch(`${CONFIG.api}/wishes?limit=500`, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const data = await r.json();
  if (!Array.isArray(data.wishes)) throw new Error('bad payload');
  return data;
}
function mergeMine(wishes) {
  const mine = loadMine();
  const ids = new Set(wishes.map((w) => w.id));
  for (const w of wishes) if (mine.some((m) => m.id === w.id)) w.mine = true;
  // свои шарики на проверке видны только автору (с фото из localStorage)
  const pending = mine.filter((m) => !ids.has(m.id)).map((m) => ({ ...m, mine: true }));
  return [...pending.reverse(), ...wishes];
}

/* ---------- модалки ---------- */
let lastFocus = null;
function openLayer(el) {
  lastFocus = document.activeElement;
  el.hidden = false;
  requestAnimationFrame(() => el.classList.add('is-open'));
  document.body.classList.add('has-layer', 'is-locked');
  // фокус на панель, а не на первую кнопку: без лишней рамки на телефоне, но Tab идёт по форме
  const panel = el.querySelector('.elka-modal__panel');
  panel.tabIndex = -1;
  setTimeout(() => panel.focus({ preventScroll: true }), 60);
}
function closeLayer(el) {
  if (el.hidden) return;
  el.classList.remove('is-open');
  setTimeout(() => { el.hidden = true; }, 260);
  if (!$$('.elka-modal.is-open, .elka-card.is-open').some((x) => x !== el)) document.body.classList.remove('has-layer', 'is-locked');
  if (el.id === 'card' && location.hash.startsWith('#w=')) history.replaceState(null, '', location.pathname + location.search);
  lastFocus?.focus?.({ preventScroll: true });
}
for (const layer of $$('.elka-modal, .elka-card')) {
  layer.addEventListener('click', (e) => {
    if (e.target === layer || e.target.closest('[data-close]')) closeLayer(layer);
  });
}
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') $$('.elka-modal.is-open, .elka-card.is-open').forEach(closeLayer);
});

/* ---------- почтовый штемпель: двойное кольцо, город по дуге, дата, волны гашения ---------- */
let pmSeq = 0;
function postmarkSVG(city, date) {
  const u = `pm${++pmSeq}`;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fs = city.length > 11 ? 8.6 : city.length > 8 ? 10 : 11.5;
  const wave = (y) => `M-78 ${y}q6-5 12 0t12 0 12 0 12 0 12 0 12 0 12 0`;
  return `<svg viewBox="-80 0 200 120" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <path id="${u}t" d="M24 60a36 36 0 0 1 72 0"/>
    <path id="${u}b" d="M15 60a45 45 0 0 0 90 0"/>
    <filter id="${u}f" x="-5%" y="-5%" width="110%" height="110%">
      <feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="${(pmSeq * 37) % 97}" result="n"/>
      <feColorMatrix in="n" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 1.55" result="m"/>
      <feComposite in="SourceGraphic" in2="m" operator="in"/>
    </filter>
  </defs>
  <g filter="url(#${u}f)">
    <g fill="none" stroke="currentColor" stroke-linecap="round">
      <circle cx="60" cy="60" r="56" stroke-width="2.6"/>
      <circle cx="60" cy="60" r="51.5" stroke-width="1"/>
      <circle cx="60" cy="60" r="27" stroke-width="1.3"/>
      <path d="${wave(40)}M-78 52q6-5 12 0t12 0 12 0 12 0 12 0 12 0 12 0M-78 64q6-5 12 0t12 0 12 0 12 0 12 0 12 0 12 0M-78 76q6-5 12 0t12 0 12 0 12 0 12 0 12 0 12 0" stroke-width="2"/>
    </g>
    <g fill="currentColor" font-family="Onest, system-ui, sans-serif" font-weight="800" text-anchor="middle">
      <text font-size="${fs}" letter-spacing="1.6"><textPath href="#${u}t" startOffset="50%">${esc(city.toUpperCase())}</textPath></text>
      <text font-size="8.4" letter-spacing="2.2"><textPath href="#${u}b" startOffset="50%">РАДИО ЁЛКА · 2027</textPath></text>
      <text x="60" y="64.5" font-size="12.5" letter-spacing=".4">${esc(date)}</text>
      <text x="22.5" y="63.5" font-size="9">✦</text><text x="97.5" y="63.5" font-size="9">✦</text>
    </g>
  </g>
</svg>`;
}
const fmtStampDate = (t) => new Date(t * 1000).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' });

/* ---------- карточка шарика ---------- */
// города вещания РЗС: на открытке «Кому: Тобольску, всем-всем» и штемпель с городом
const CITY_DAT = {
  'Тюмень': 'Тюмени', 'Тобольск': 'Тобольску', 'Ишим': 'Ишиму', 'Ялуторовск': 'Ялуторовску', 'Заводоуковск': 'Заводоуковску',
  'Ханты-Мансийск': 'Ханты-Мансийску', 'Сургут': 'Сургуту', 'Нефтеюганск': 'Нефтеюганску', 'Новый Уренгой': 'Новому Уренгою', 'Ноябрьск': 'Ноябрьску',
};
function wishCity(w) {
  const n = (w.name || '').toLowerCase();
  // самый длинный совпавший город (чтобы «Новый Уренгой» не спутать ни с чем)
  return Object.keys(CITY_DAT).filter((c) => n.includes(c.toLowerCase())).sort((a, b) => b.length - a.length)[0] || 'Тюмень';
}
let cardWish = null;
function openCard(w) {
  cardWish = w;
  $('#card').dataset.color = w.color;
  const img = $('#card-img');
  img.src = w.photo;
  img.alt = `Фото: ${w.name}`;
  $('#card-name').textContent = w.name;
  $('#card-text').textContent = w.text.replace(/^\s*(\S)/, (m, c) => m.slice(0, -1) + c.toLocaleUpperCase('ru'));
  // короткое поздравление пишется крупнее, длинное — мельче (art.css: data-len)
  $('#card-text').dataset.len = w.text.length < 60 ? 'short' : w.text.length > 180 ? 'long' : '';
  if (w.created) $('#card-date').setAttribute('datetime', new Date(w.created * 1000).toISOString());
  $('#card-date').textContent = w.mine && w.status === 'pending'
    ? 'Ваш шарик — на проверке у модератора, скоро его увидят все'
    : fmtDate(w.created || NOW);
  const city = wishCity(w);
  // «Кому» — из открытки; у старых поздравлений — город отправителя
  $('#card .elka-card__paper').dataset.to = (w.to && w.to.trim()) || CITY_DAT[city];
  $('#card-postmark').innerHTML = postmarkSVG(city, fmtStampDate(w.created || NOW));
  // подпись на открытке — от руки, с тире
  $('#card-name').textContent = `— ${w.name}`;
  if (!w.id.startsWith('seed') && w.status !== 'pending') history.replaceState(null, '', `#w=${w.id}`);
  openLayer($('#card'));
}
$('#card-share').addEventListener('click', async () => {
  if (!cardWish) return;
  const url = `${location.origin}${location.pathname}#w=${cardWish.id}`;
  const data = { title: 'Радио ёлка', text: `${cardWish.name}: «${cardWish.text}»`, url };
  try {
    if (navigator.share) { await navigator.share(data); return; }
    await navigator.clipboard.writeText(url);
    toast('Ссылка на шарик скопирована');
  } catch { /* пользователь закрыл окно «Поделиться» */ }
});

/* ---------- фильтр по цвету ---------- */
for (const chip of $$('.elka-chip')) {
  chip.addEventListener('click', () => {
    $$('.elka-chip').forEach((c) => {
      c.classList.toggle('is-active', c === chip);
      c.setAttribute('aria-pressed', String(c === chip));
    });
    const c = chip.dataset.color;
    tree?.setFilter?.(c && c !== 'all' ? c : null);
  });
}

/* ---------- форма: фото ---------- */
const canvas = $('#photo-canvas');
const ctx = canvas.getContext('2d');
const photo = { img: null, zoom: 1, x: 0, y: 0 }; // x,y — смещение центра в пикселях canvas
let color = 'ruby';

function drawPhoto() {
  const { width: W } = canvas;
  ctx.clearRect(0, 0, W, W);
  if (!photo.img) return;
  const { img } = photo;
  const iw = img.width, ih = img.height;
  const s = (W / Math.min(iw, ih)) * photo.zoom;
  const dw = iw * s, dh = ih * s;
  // не даём вытащить фото за край круга
  const mx = (dw - W) / 2, my = (dh - W) / 2;
  photo.x = Math.max(-mx, Math.min(mx, photo.x));
  photo.y = Math.max(-my, Math.min(my, photo.y));
  ctx.drawImage(img, (W - dw) / 2 + photo.x, (W - dh) / 2 + photo.y, dw, dh);
}
async function readImage(file) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* старый Safari */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally { URL.revokeObjectURL(url); }
}
async function setPhotoFile(file) {
  if (!file) return;
  if (!file.type.startsWith('image/')) { showError('Это не похоже на фотографию — выберите JPG, PNG или HEIC'); return; }
  if (file.size > 25 * 1024 * 1024) { showError('Файл больше 25 МБ — выберите фото поменьше'); return; }
  try {
    photo.img = await readImage(file);
  } catch {
    showError('Не получилось открыть фото. Попробуйте другое (JPG или PNG)');
    return;
  }
  photo.zoom = 1; photo.x = 0; photo.y = 0;
  $('#photo-zoom').value = 1;
  $('#photo-zoom').disabled = false;
  $('#photo-preview').classList.add('has-photo');
  $('#photo-drop-text').textContent = 'Другое фото';
  showError('');
  drawPhoto();
}
$('#photo-input').addEventListener('change', (e) => setPhotoFile(e.target.files[0]));
$('#photo-zoom').addEventListener('input', (e) => { photo.zoom = +e.target.value; drawPhoto(); });
const preview = $('#photo-preview');
const COLOR_NAMES = { ruby: 'Рубиновый', gold: 'Золотой', sapphire: 'Сапфировый', emerald: 'Изумрудный', silver: 'Серебряный' };
preview.addEventListener('dragover', (e) => { e.preventDefault(); preview.classList.add('is-drag'); });
preview.addEventListener('dragleave', () => preview.classList.remove('is-drag'));
preview.addEventListener('drop', (e) => {
  e.preventDefault();
  preview.classList.remove('is-drag');
  setPhotoFile(e.dataTransfer.files[0]);
});
// перетаскивание фото внутри круга
let drag = null;
canvas.addEventListener('pointerdown', (e) => {
  if (!photo.img) return;
  drag = { x: e.clientX, y: e.clientY, px: photo.x, py: photo.y, k: canvas.width / canvas.getBoundingClientRect().width };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  photo.x = drag.px + (e.clientX - drag.x) * drag.k;
  photo.y = drag.py + (e.clientY - drag.y) * drag.k;
  drawPhoto();
});
canvas.addEventListener('pointerup', () => { drag = null; });
canvas.addEventListener('pointercancel', () => { drag = null; });
canvas.addEventListener('wheel', (e) => {
  if (!photo.img) return;
  e.preventDefault();
  photo.zoom = Math.max(1, Math.min(3, photo.zoom - e.deltaY * 0.002));
  $('#photo-zoom').value = photo.zoom;
  drawPhoto();
}, { passive: false });

function exportPhoto() {
  // JPEG 512×512 не больше ~400 КБ (контракт с сервером)
  for (const q of [0.86, 0.78, 0.68, 0.56]) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.length * 0.75 < 400 * 1024) return url;
  }
  return canvas.toDataURL('image/jpeg', 0.45);
}

/* ---------- форма: цвет, счётчик, отправка ---------- */
for (const b of $$('.elka-color')) {
  b.addEventListener('click', () => {
    color = b.dataset.color;
    $$('.elka-color').forEach((x) => {
      x.classList.toggle('is-active', x === b);
      x.setAttribute('aria-pressed', String(x === b));
    });
    preview.dataset.color = color;
    $('#pc-stamp').dataset.color = color;
    $('#color-name').textContent = COLOR_NAMES[color];
  });
}
$('#f-text').addEventListener('input', (e) => {
  const n = e.target.value.length;
  $('#f-count').textContent = n;
  $('.elka-count').classList.toggle('is-warn', n >= 250);
});

function showError(msg) {
  const el = $('#f-error');
  el.textContent = msg;
}

function updateFormPostmark() { $('#pc-postmark').innerHTML = postmarkSVG($('#f-city').value, fmtStampDate(Math.floor(Date.now() / 1000))); }
$('#f-city').addEventListener('change', updateFormPostmark);
let formOpenedAt = 0;
$('#cta').addEventListener('click', () => {
  formOpenedAt = Date.now();
  updateFormPostmark();
  showError('');
  openLayer($('#form-modal'));
});

$('#wish-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const rawName = $('#f-name').value.trim().replace(/\s+/g, ' ');
  const city = $('#f-city').value;
  // город вещания РЗС дописывается к подписи: «Анна, Тобольск» (если человек сам его не указал)
  const name = city && rawName && !rawName.toLowerCase().includes(city.toLowerCase()) ? `${rawName}, ${city}`.slice(0, 60) : rawName;
  const text = $('#f-text').value.trim();
  const to = $('#f-to').value.trim().replace(/\s+/g, ' ');
  if (!photo.img) return showError('Добавьте фото — оно будет внутри шарика');
  if (rawName.length < 2) return showError('Напишите, как вас подписать');
  if (text.length < 3) return showError('Напишите пару слов поздравления');
  if (!$('#f-consent').checked) return showError('Нужно согласие на показ на ёлке и в эфире');
  showError('');

  const btn = $('#f-submit');
  btn.disabled = true;
  btn.classList.add('is-loading');
  btn.textContent = 'Вешаем шарик…';
  const dataUrl = exportPhoto();
  const payload = {
    name, to, text, color, photo: dataUrl,
    elapsed: Date.now() - formOpenedAt,
    website: $('#f-website').value,
  };

  let wish, status;
  try {
    if (demo) throw Object.assign(new Error('demo'), { demo: true });
    const r = await fetch(`${CONFIG.api}/wish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await r.json().catch(() => ({}));
    if (r.status === 404 || r.status === 405) throw Object.assign(new Error('no api'), { demo: true });
    if (!r.ok || !data.ok) {
      showError(data.message || 'Не получилось отправить. Попробуйте ещё раз через минуту');
      return;
    }
    status = data.status;
    wish = { ...(data.wish || {}), id: data.id, name, to, text, color, photo: dataUrl, created: Math.floor(Date.now() / 1000), status, mine: true };
  } catch (err) {
    if (!err.demo && !(err instanceof TypeError)) { showError('Не получилось отправить. Проверьте интернет и попробуйте ещё раз'); return; }
    // сервера нет — демо-режим: шарик виден только на этом устройстве
    demo = true;
    status = 'pending';
    wish = { id: `local${Date.now().toString(36)}`, name, to, text, color, photo: dataUrl, created: Math.floor(Date.now() / 1000), status, mine: true };
  } finally {
    btn.disabled = false;
    btn.classList.remove('is-loading');
    btn.textContent = 'Повесить на ёлку';
  }

  saveMine([...loadMine().filter((m) => m.id !== wish.id), { ...wish }]);
  known.set(wish.id, wish);
  closeLayer($('#form-modal'));
  resetForm();
  tree.addWish(wish, { animate: !reducedMotion });
  if (status === 'approved') setCount(++total);
  toast(status === 'approved'
    ? 'Ваш шарик уже на ёлке! Найдите его — он мерцает золотом'
    : demo
      ? 'Шарик на ёлке! Это демо: его видите только вы'
      : 'Шарик на ёлке! Все увидят его после проверки модератором', 6000);
});

function resetForm() {
  $('#wish-form').reset();
  photo.img = null;
  drawPhoto();
  $('#photo-zoom').disabled = true;
  preview.classList.remove('has-photo');
  $('#photo-drop-text').textContent = 'Загрузить фото';
  $('#f-count').textContent = '0';
}

/* ---------- обновление ленты ---------- */
async function refresh() {
  if (demo || document.hidden) return;
  try {
    const data = await fetchWishes();
    total = (data.total ?? data.wishes.length) + Math.max(0, 12 - data.wishes.length);
    setCount(total);
    const fresh = data.wishes.filter((w) => !known.has(w.id)).slice(0, 5).reverse();
    for (const w of fresh) {
      known.set(w.id, w);
      tree.addWish(w, { animate: false });
    }
    // свой шарик одобрили — снимаем пометку «на проверке»
    const mine = loadMine();
    let changed = false;
    for (const m of mine) {
      if (m.status === 'pending' && data.wishes.some((w) => w.id === m.id)) { m.status = 'approved'; changed = true; }
    }
    if (changed) saveMine(mine);
  } catch { /* сеть моргнула — попробуем в следующий раз */ }
}

/* ---------- старт ---------- */
async function boot() {
  const st = $('#station'); if (st) st.textContent = CONFIG.station;
  let palette;
  try { palette = await (await fetch('./assets/palette.json')).json(); } catch { /* scene.js возьмёт свои цвета */ }

  const { createTreeScene } = await import(SCENE_URL);
  tree = await createTreeScene($('#tree'), { palette, maxBalls: CONFIG.maxBalls, reducedMotion });
  tree.onSelect((w) => {
    tree.focusWish(w.id);
    openCard(known.get(w.id) || w);
  });
  tree.onHover((w) => { document.body.classList.toggle('is-hovering', !!w); });
  // ёлка бесконечная по высоте: кнопка «Наверх», когда ушли от верхушки
  const up = $('#to-top');
  tree.onScroll?.(({ progress }) => up.classList.toggle('is-show', progress > 0.04));
  up.addEventListener('click', () => tree.scrollToTop?.());

  let wishes;
  try {
    const data = await fetchWishes();
    total = data.total ?? data.wishes.length;
    // на пустой ёлке в первые дни акции показываем примеры
    const pad = Math.max(0, SEED.length - data.wishes.length);
    wishes = [...data.wishes, ...SEED.slice(0, pad)];
    total += pad;
  } catch {
    demo = true;
    wishes = SEED;
    total = SEED.length;
  }
  wishes = mergeMine(wishes);
  for (const w of wishes) known.set(w.id, w);
  setCount(total);
  tree.setWishes(wishes);

  $('#loader').classList.add('is-hidden');
  setTimeout(() => $('#loader').remove(), 900);

  // подсказка прячется после первого касания ёлки
  $('#tree').addEventListener('pointerdown', () => $('.elka-hint')?.classList.add('is-hidden'), { once: true });

  // ссылка на конкретный шарик: #w=<id>
  const m = location.hash.match(/^#w=([\w-]+)/);
  if (m && known.has(m[1])) {
    tree.focusWish(m[1]);
    setTimeout(() => openCard(known.get(m[1])), 1300);
  }

  setInterval(refresh, CONFIG.refreshMs);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
}

boot().catch((err) => {
  console.error(err);
  $('#loader').classList.add('is-error');
  $('#loader .elka-loader__text').textContent = 'Ёлка не загрузилась. Обновите страницу';
});
