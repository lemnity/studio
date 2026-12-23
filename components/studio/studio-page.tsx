"use client";

/**
 * Сайт «Студия Леммус»: лендинг студии разработки (вынесен из платформы lmntai, где жил на /studio).
 *
 * Вёрстка, типографика и анимации перенесены из исходников simakoov.ru (репозиторий smkv): почти
 * чёрный фон, Gilroy без жирных начертаний, микроподписи в разрядку, заголовок, выезжающий из-под
 * маски, список проектов с превью за курсором, бегущая строка клиентов, цитата, проявляющаяся по
 * словам при прокрутке. Отличия от оригинала: бренд Lemnity (знак),
 * тексты от лица студии, справа на первом экране — 3D-объект (studio-hex-sphere.tsx) вместо портрета.
 *
 * Эффекты — в studio-effects.tsx, тексты — в studio-content.ts. Шрифт Gilroy лежит в
 * public/studio/fonts.
 */

import {
  AnimatePresence,
  animate,
  motion,
  useInView,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { ArrowLeft, ArrowRight, Check, ChevronDown, Globe, Heart, Mail, Menu, MoreHorizontal, Plus, Quote, Send, X, ZoomIn } from "lucide-react";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";

import { LemmusLogo } from "@/components/lemmus-logo";
import { BASE_PATH, cn } from "@/lib/utils";

import {
  STUDIO_CONTACT_EMAIL,
  STUDIO_CONTACT_TG,
  STUDIO_LEAD_URL,
  STUDIO_METRIKA_ID,
  AD_SOURCE_KEY,
  STUDIO_PLATFORM_URL,
  PROMO_TOPIC,
  STUDIO_PRIVACY_URL,
  STUDIO_CONSENT_URL,
  STUDIO_MARKETING_URL,
  STUDIO_COOKIES_URL,
  STUDIO_LEGAL_URL,
  clientLogoFilter,
  type StudioProject,
  type StudioService,
  type StudioStat,
} from "./studio-content";
import {
  CustomCursor,
  EASE,
  GrainOverlay,
  MagneticButton,
  PixelEdge,
  Reveal,
  ScrollProgress,
  VariableProximity,
  useMediaQuery,
} from "./studio-effects";
import { BriefForm, openBrief } from "./studio-brief";
import { STUDIO_CASES, caseByProject, caseBySlug, type StudioCase } from "./studio-cases";
import { GEO_CITY_IN, STUDIO_GEO_URL, geoCityKey } from "./studio-geo";
import { StudioGame } from "./studio-game";
import { PROMO, PROMO_PATH } from "./studio-promo";
import { COMPARE_MARKS, PRICING, pricingPath, type CompareMark, type PricingPackage } from "./studio-pricing";
import { SERVICES, servicesPath } from "./studio-services";
import { STUDIO_CITIES, cityBySlug, type StudioCity } from "./studio-city";
import { StudioHexSphere } from "./studio-hex-sphere";
import { LOCALES, LOCALE_HTML, LOCALE_LABEL, LOCALE_NAME, LOCALE_PATH, type Locale, type StudioContent, type Ui } from "./studio-i18n";
import { StudioLocaleProvider, useStudioLocale } from "./studio-locale";
import { BREAKING_SPACE_SPLIT, ONLY_BREAKING_SPACE, typo } from "./studio-typo";
import { OPEN_COOKIE_SETTINGS, StudioConsent } from "./studio-consent";
import { LEGAL_DOCS, LEGAL_DRAFT, legalPath, type LegalBlock, type LegalDoc } from "./studio-legal";
import { BLOG_PATH, blogDate, blogPath, type BlogPost, type BlogSummary } from "./studio-blog-types";
import {
  ClientSlotCta,
  DrawnCircle,
  DrawnUnderline,
  FooterMark,
  LineReveal,
  LogoSlots,
  ParallaxMedia,
  SmoothWheel,
  StudioPreloader,
  VelocityTicker,
  useIntroReady,
} from "./studio-wow";

/** Адрес страницы «Работы» на языке страницы (с учётом basePath GitHub Pages). */
const worksPath = (locale: Locale) => `${BASE_PATH}${LOCALE_PATH[locale]}works/`;

/** Якоря разделов; подписи — в словаре (t.nav), в том же порядке. */
const NAV_HREFS = ["#work", "#gallery", "#services", "#about", "#contact"] as const;

/**
 * Выбор языка — выпадающее меню: кнопка с текущим языком, по клику список из трёх языков. Пункты —
 * обычные ссылки на статические страницы /, /en/, /tj/ (с учётом basePath GitHub Pages). `page` — подстраница,
 * которая есть на всех языках («works/», «pricing/»): тогда ссылки ведут на неё же, а не на главную.
 * Закрывается по клику мимо, по Escape и при выборе.
 */
function LangSwitch({ className, page = "" }: { className?: string; page?: string }) {
  const { locale, t } = useStudioLocale();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`${t.languageAria}: ${LOCALE_NAME[locale]}`}
        onClick={() => setOpen((v) => !v)}
        className="st-micro flex h-11 items-center gap-2 rounded-full border border-[var(--st-line)] px-3.5 transition-colors hover:border-[var(--st-accent-45)] focus-visible:border-[var(--st-accent)] focus-visible:outline-none"
      >
        <Globe aria-hidden className="h-4 w-4 text-[var(--st-muted)]" />
        {LOCALE_LABEL[locale]}
        <ChevronDown aria-hidden className={cn("h-4 w-4 text-[var(--st-muted)] transition-transform duration-300", open && "rotate-180")} />
      </button>
      <AnimatePresence>
        {open ? (
          <motion.ul
            key="langs"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE }}
            className="absolute right-0 top-[calc(100%+8px)] z-[70] m-0 min-w-[200px] list-none rounded border border-[var(--st-line)] bg-[var(--st-surface)] p-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.6)]"
          >
            {LOCALES.map((l) => (
              <li key={l}>
                <a
                  href={`${BASE_PATH}${LOCALE_PATH[l]}${page}`}
                  hrefLang={LOCALE_HTML[l]}
                  lang={LOCALE_HTML[l]}
                  aria-current={l === locale ? "page" : undefined}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded px-3 py-2.5 text-[16px] transition-colors hover:bg-[rgba(255,255,255,0.06)] focus-visible:bg-[rgba(255,255,255,0.06)] focus-visible:outline-none",
                    l === locale ? "text-[var(--st-text)]" : "text-[var(--st-muted)] hover:text-[var(--st-text)]",
                  )}
                >
                  <span className={cn("st-micro w-7", l === locale && "text-[var(--st-accent)]")}>{LOCALE_LABEL[l]}</span>
                  <span className="flex-1">{LOCALE_NAME[l]}</span>
                  {l === locale ? <Check aria-hidden className="h-4 w-4 text-[var(--st-accent)]" /> : null}
                </a>
              </li>
            ))}
          </motion.ul>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");

const NOISE = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" stitchTiles="stitch"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>`,
);

/* Палитра и приёмы smkv/src/theme.ts; акцент заменён на лаймовый, как в оригинале (#c4ee18). */
const STYLES = `
@font-face { font-family: "StudioGilroy"; font-weight: 400; font-display: swap; src: url(${BASE_PATH}/studio/fonts/gilroy-regular.woff2) format("woff2"); }
@font-face { font-family: "StudioGilroy"; font-weight: 500; font-display: swap; src: url(${BASE_PATH}/studio/fonts/gilroy-medium.woff2) format("woff2"); }
@font-face { font-family: "StudioGilroy"; font-weight: 600; font-display: swap; src: url(${BASE_PATH}/studio/fonts/gilroy-semibold.woff2) format("woff2"); }
.lmnt-studio {
  --st-bg: #030303;
  --st-surface: #0d0d0d;
  --st-text: #f4f1ec;
  --st-text-72: rgba(244, 241, 236, 0.72);
  --st-muted: #8b8b87;
  --st-line: rgba(255, 255, 255, 0.09);
  --st-accent: #c4ee18;
  --st-accent-light: #dcff6b;
  --st-accent-dark: #8fb300;
  --st-accent-70: rgba(196, 238, 24, 0.7);
  --st-accent-45: rgba(196, 238, 24, 0.45);
  --st-accent-35: rgba(196, 238, 24, 0.35);
  --st-accent-03: rgba(196, 238, 24, 0.04);
  background: var(--st-bg);
  color: var(--st-text);
  font-family: "StudioGilroy", system-ui, sans-serif;
  overflow-x: clip;
}
.lmnt-studio ::selection { background: var(--st-accent); color: var(--st-bg); }
.lmnt-studio [id] { scroll-margin-top: 73px; }
@media (min-width: 900px) { .lmnt-studio [id] { scroll-margin-top: 89px; } }
/* Заголовки — ровными строками, абзацы — без одинокого слова в последней строке. */
.lmnt-studio :is(h1, h2, h3, h4) { text-wrap: balance; }
.lmnt-studio :is(p, li, dd, figcaption) { text-wrap: pretty; }
.st-micro { font-size: 16px; letter-spacing: 0.12em; text-transform: uppercase; font-weight: 500; }
/* Текст статьи блога: HTML собирается при сборке из Markdown (studio-blog.ts). */
.st-prose { font-size: 18px; line-height: 1.7; color: var(--st-text-72); }
.st-prose > * + * { margin-top: 1.1em; }
.st-prose h2 { margin-top: 2.4em; padding-top: 1.2em; border-top: 1px solid var(--st-line); color: var(--st-text); font-size: clamp(24px, 2.6vw, 32px); font-weight: 500; line-height: 1.2; letter-spacing: -0.02em; }
.st-prose h3 { margin-top: 1.8em; color: var(--st-text); font-size: 21px; font-weight: 500; line-height: 1.3; }
.st-prose h2 + *, .st-prose h3 + * { margin-top: 0.7em; }
.st-prose strong { color: var(--st-text); font-weight: 500; }
.st-prose a { color: var(--st-text); text-decoration: underline; text-decoration-color: var(--st-accent); text-underline-offset: 4px; text-decoration-thickness: 1px; transition: color .2s; }
.st-prose a:hover { color: var(--st-accent-light); }
.st-prose ul, .st-prose ol { display: grid; gap: 0.6em; padding-left: 1.4em; }
.st-prose ul { list-style: none; padding-left: 1.6em; }
.st-prose ul > li { position: relative; }
.st-prose ul > li::before { content: ""; position: absolute; left: -1.3em; top: 0.72em; width: 8px; height: 8px; border-radius: 9999px; background: var(--st-accent); }
.st-prose ol { list-style: decimal; }
.st-prose ol > li::marker { color: var(--st-accent); font-weight: 500; }
.st-prose blockquote { border-left: 2px solid var(--st-accent); padding: 4px 0 4px 22px; color: var(--st-text); font-size: 20px; }
.st-prose .st-table { overflow-x: auto; border: 1px solid var(--st-line); border-radius: 12px; }
.st-prose table { width: 100%; border-collapse: collapse; font-size: 16px; line-height: 1.5; }
.st-prose th, .st-prose td { padding: 14px 16px; text-align: left; vertical-align: top; border-bottom: 1px solid var(--st-line); }
.st-prose th { color: var(--st-text); font-weight: 500; background: rgba(255,255,255,0.03); }
.st-prose tr:last-child td { border-bottom: 0; }
@media (max-width: 767px) { .st-prose { font-size: 17px; } }
.st-show-bar { transform: scaleX(0); animation-name: st-show-bar; animation-timing-function: linear; animation-fill-mode: forwards; }
@keyframes st-show-bar { from { transform: scaleX(0); } to { transform: scaleX(1); } }
.st-title { font-size: 38px; font-weight: 400; letter-spacing: -0.025em; line-height: 1.05; }
@media (min-width: 640px) { .st-title { font-size: 46px; } }
@media (min-width: 1200px) { .st-title { font-size: 56px; } }
.st-ul { position: relative; }
.st-ul::after { content: ""; position: absolute; left: 0; bottom: -4px; width: 100%; height: 1px; background: var(--st-accent);
  transform: scaleX(0); transform-origin: left center; transition: transform .4s cubic-bezier(0.22,1,0.36,1); }
.st-ul:hover::after, .st-ul:focus-visible::after { transform: scaleX(1); }
.st-round { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 9999px; border: 1px solid var(--st-line);
  color: var(--st-text); transition: all .3s ease; }
.st-round:hover, .st-round:focus-visible { border-color: var(--st-accent); box-shadow: 0 0 24px var(--st-accent-35); }
.st-grain { background-image: url("data:image/svg+xml,${NOISE}"); animation: st-grain 1.2s steps(6) infinite; will-change: transform; }
/* На телефонах зерно стоит: полноэкранный анимированный слой — лишняя нагрузка на слабый GPU. */
@media (hover: none), (max-width: 767px) { .st-grain { animation: none; will-change: auto; } }
@keyframes st-grain { 0%{transform:translate(0,0)} 20%{transform:translate(-3%,2%)} 40%{transform:translate(2%,-3%)} 60%{transform:translate(-2%,-1%)} 80%{transform:translate(3%,3%)} 100%{transform:translate(0,0)} }
.st-sheen {
  background-image: linear-gradient(100deg, transparent 42%, rgba(248,255,220,0.5) 50%, transparent 58%), linear-gradient(100deg, var(--st-accent-light) 0%, var(--st-accent) 70%, var(--st-accent-dark) 130%);
  background-size: 250% 100%, 100% 100%; background-repeat: no-repeat; background-position: 100% 0, 0 0;
  -webkit-background-clip: text; background-clip: text; color: transparent;
  animation: st-sheen 7s ease-in-out 2s infinite;
}
@keyframes st-sheen { 0% { background-position: 100% 0, 0 0; } 45%, 100% { background-position: 0% 0, 0 0; } }
.st-spin { animation: st-spin 18s linear infinite; }
.st-spin-slow { animation: st-spin 24s linear infinite; }
@keyframes st-spin { to { transform: rotate(360deg); } }
/* Матовая стеклянная шапка при прокрутке: плотная тонировка, сильное размытие подложки, лёгкое зерно
   (::before, шум feTurbulence), блик по верхней кромке, светлая линия снизу и мягкая тень. Над светлыми блоками — плотнее. */
.st-glass {
  background-color: rgba(16, 16, 16, 0.5);
  background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.06), rgba(255, 255, 255, 0.01));
  -webkit-backdrop-filter: blur(28px) saturate(140%);
  backdrop-filter: blur(28px) saturate(140%);
  border-bottom-color: rgba(255, 255, 255, 0.1);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.07), 0 12px 32px -16px rgba(0, 0, 0, 0.6);
}
.st-glass::before {
  content: ""; position: absolute; inset: 0; pointer-events: none; opacity: 0.06; mix-blend-mode: overlay;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
}
.st-glass.st-glass-dense { background-color: rgba(6, 6, 6, 0.84); }
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) { .st-glass { background-color: rgba(3, 3, 3, 0.92); } }
.st-preloader { display: none; }
html[data-st-intro="play"] .st-preloader { display: flex; }
.st-bp-guide { stroke-dasharray: 1; animation: st-bp-draw .8s cubic-bezier(.3,0,.2,1) both; }
.st-bp-line { stroke-dasharray: 1; animation: st-bp-draw 1.6s cubic-bezier(.55,0,.25,1) .45s both; }
.st-bp-halo { opacity: .35; animation: st-bp-pulse 1.2s ease-out 1.8s both; }
@keyframes st-bp-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes st-bp-pulse { 0% { opacity: 0; } 35% { opacity: 1; } 100% { opacity: .35; } }
.st-lr-mask { display: inline-block; overflow: hidden; vertical-align: top; padding-bottom: 0.12em; margin-bottom: -0.12em; }
.st-lr-word { display: inline-block; transform: translateY(105%) rotate(4deg); transform-origin: 0 100%; opacity: 0;
  transition: transform 1.1s cubic-bezier(0.22,1,0.36,1), opacity .6s ease; }
.st-lr-on .st-lr-word { transform: none; opacity: 1; }
.st-fm path { transition: fill .35s ease; }
.st-fm path:hover { fill: var(--c); }
.st-inf-run { stroke-dasharray: 0.3 0.7; opacity: 0; filter: drop-shadow(0 0 4px var(--st-accent-70));
  animation: st-inf-run 2.6s linear 1.2s infinite, st-inf-in .6s ease 1.2s forwards; }
@keyframes st-inf-run { from { stroke-dashoffset: 0; } to { stroke-dashoffset: -1; } }
@keyframes st-inf-in { to { opacity: 1; } }
.st-beat-host:hover .st-beat { animation: st-beat .8s ease-in-out infinite; }
@keyframes st-beat { 0%,100% { transform: scale(1); } 30% { transform: scale(1.22); } 60% { transform: scale(.95); } }
.lmnt-studio details > summary::-webkit-details-marker { display: none; }
.lmnt-studio details[open] .st-faq-icon { transform: rotate(135deg); }
/* Светлый блок: те же компоненты, но токены перевёрнуты — тёмное на белом. */
.lmnt-studio .st-light {
  background: #f4f1ec;
  color: #0a0a0a;
  --st-text: #0a0a0a;
  --st-text-72: rgba(10, 10, 10, 0.82);
  --st-muted: rgba(10, 10, 10, 0.72);
  --st-line: rgba(10, 10, 10, 0.12);
  --st-surface: #fbfaf7;
  --st-accent: #0a0a0a;
  --st-accent-light: #0a0a0a;
  --st-accent-45: rgba(10, 10, 10, 0.45);
  --st-accent-35: rgba(10, 10, 10, 0.18);
}
/* Ячейка с «бегущим» контуром: при наведении по рамке по кругу бегут два лаймовых блика,
   свечение вокруг пульсирует. Рамка рисуется псевдоэлементом с маской, поэтому внутрь не попадает. */
@property --st-cell-angle { syntax: "<angle>"; inherits: false; initial-value: 0deg; }
.st-cell { position: relative; isolation: isolate; }
.st-cell::before {
  content: ""; position: absolute; inset: -1px; z-index: 1; pointer-events: none;
  border-radius: inherit; padding: 2px;
  background: conic-gradient(from var(--st-cell-angle), transparent 0deg, var(--st-accent) 70deg, #eaff9a 95deg, transparent 160deg,
    transparent 180deg, var(--st-accent) 250deg, #eaff9a 275deg, transparent 340deg);
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor; mask-composite: exclude;
  opacity: 0; transition: opacity .45s ease;
  animation: st-cell-spin 14s linear infinite; animation-play-state: paused;
}
.st-cell:hover::before, .st-cell:focus-visible::before { opacity: 1; animation-play-state: running; }
.st-cell:hover, .st-cell:focus-visible { animation: st-cell-glow 7s ease-in-out infinite; }
@keyframes st-cell-spin { to { --st-cell-angle: 360deg; } }
@keyframes st-cell-glow {
  0%, 100% { box-shadow: 0 0 18px rgba(196,238,24,0.16); }
  50% { box-shadow: 0 0 46px rgba(196,238,24,0.34); }
}
@media (prefers-reduced-motion: reduce) {
  .st-cell::before { animation: none; background: var(--st-accent); }
  .st-cell:hover, .st-cell:focus-visible { animation: none; box-shadow: 0 0 28px rgba(196,238,24,0.25); }
}
.st-input { width: 100%; background: transparent; border: 0; border-bottom: 1px solid var(--st-line); padding: 12px 0;
  font-size: 16px; color: var(--st-text); outline: none; transition: border-color .3s; }
.st-input::placeholder { color: var(--st-muted); }
.st-input:focus { border-color: var(--st-accent); }
.st-check { display: flex; align-items: flex-start; gap: 16px; cursor: pointer; font-size: 16px; line-height: 1.55; color: var(--st-text-72); }
.st-check input { -webkit-appearance: none; appearance: none; flex: none; width: 24px; height: 24px; margin: 0; border: 2px solid var(--st-muted); border-radius: 4px;
  display: grid; place-items: center; cursor: pointer; transition: border-color .2s, background-color .2s; }
.st-check input::after { content: ""; width: 6px; height: 11px; border: solid var(--st-bg); border-width: 0 2px 2px 0; transform: translateY(-1px) rotate(45deg); opacity: 0; }
.st-check input:checked { background: var(--st-accent); border-color: var(--st-accent); }
.st-check input:checked::after { opacity: 1; }
.st-check input:focus-visible { outline: 2px solid var(--st-accent); outline-offset: 2px; }
.st-check:hover input:not(:checked) { border-color: var(--st-text); }
@media (prefers-reduced-motion: reduce) {
  .st-grain, .st-sheen, .st-spin, .st-spin-slow, .st-inf-run, .st-beat-host:hover .st-beat { animation: none !important; }
  .st-inf-run { opacity: 1; }
  .st-lr-word { transform: none; opacity: 1; transition: none; }
  .st-preloader { display: none !important; }
}
`;

function Dot() {
  return <span aria-hidden className="inline-block h-[5px] w-[5px] shrink-0 rounded-full bg-[var(--st-accent)]" />;
}

/** Заголовок секции + пояснение справа, как в оригинале. */
function SectionHead({ id, title, text }: { id: string; title: string; text: string }) {
  return (
    <Reveal>
      <div className="mb-8 flex flex-col gap-6 md:mb-10 md:flex-row md:items-end md:justify-between">
        <h2 id={id} className="st-title">
          <LineReveal text={title} />
        </h2>
        <p className="max-w-[300px] text-[16px] leading-relaxed text-[var(--st-muted)] md:pb-1">
          <VariableProximity text={text} />
        </p>
      </div>
    </Reveal>
  );
}

const container = "mx-auto w-full max-w-[1440px] px-5 md:px-12";

/* ───────────────────────────── Шапка и меню ───────────────────────────── */

/**
 * `home` — префикс якорей меню: на странице кейса разделы лежат на главной («/#work»), на главной — пусто.
 * `page` — подстраница для переключателя языка (см. LangSwitch).
 */
function StudioHeader({ onContact, home = "", page }: { onContact: () => void; home?: string; page?: string }) {
  const { t, locale } = useStudioLocale();
  // «Работы» и «Услуги» ведут на отдельные страницы, остальные пункты — на разделы главной.
  const nav = NAV_HREFS.map((href, i) => ({
    href: href === "#gallery" ? worksPath(locale) : href === "#services" ? `${BASE_PATH}${servicesPath(locale)}` : `${home}${href}`,
    label: t.nav[i],
  }));
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const { scrollY } = useScroll();
  // Над светлым блоком прозрачное тёмное стекло смешивается с бежевым в грязно-серый — там стекло плотнее.
  const [onLight, setOnLight] = useState(false);
  useMotionValueEvent(scrollY, "change", (v) => {
    setScrolled(v > 40);
    setOnLight(
      Array.from(document.querySelectorAll(".st-light")).some((el) => {
        const r = el.getBoundingClientRect();
        return r.top < 88 && r.bottom > 0;
      }),
    );
  });

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  return (
    <>
      <header
        className={cn(
          "fixed inset-x-0 top-0 z-50 border-b transition-[background-color,border-color,backdrop-filter,box-shadow] duration-[400ms]",
          scrolled ? cn("st-glass", onLight && "st-glass-dense") : "border-transparent bg-transparent",
        )}
      >
        <motion.div initial={{ opacity: 0, y: -24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE }}>
          <div className={cn(container, "grid h-[72px] grid-cols-[1fr_auto] items-center gap-x-4 md:h-[88px] xl:grid-cols-[1fr_auto_1fr]")}>
            <a href={`${home}#top`} aria-label={t.homeAria} className="flex items-center gap-3 justify-self-start">
              <LemmusLogo sniff neon className="h-5 w-auto text-[var(--st-text)] min-[400px]:h-6 md:h-7" />
            </a>
            {/* На 16px меню и фраза справа помещаются в строку только на широком экране; уже — кнопка меню. */}
            <nav aria-label={t.sectionsAria} className="hidden items-center gap-8 xl:flex 2xl:gap-12">
              {nav.map((n) => (
                <a key={n.href} href={n.href} className="st-micro st-ul transition-colors hover:text-[var(--st-accent-light)]">
                  <VariableProximity text={n.label} />
                </a>
              ))}
            </nav>
            <div className="flex items-center gap-3 justify-self-end sm:gap-4">
              <LangSwitch page={page} />
              <button type="button" aria-label={t.openMenu} onClick={() => setOpen(true)} className="st-round">
                <Menu className="h-4 w-4 xl:hidden" />
                <MoreHorizontal className="hidden h-4 w-4 xl:block" />
              </button>
            </div>
          </div>
        </motion.div>
      </header>

      <AnimatePresence>
        {open ? (
          <motion.div
            key="drawer"
            className="fixed inset-0 z-[65]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <button type="button" aria-label={t.closeMenu} className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label={t.menu}
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.5, ease: EASE }}
              className="absolute right-0 top-0 flex h-full w-full flex-col border-l border-[var(--st-line)] bg-[var(--st-bg)] p-5 sm:w-[420px] sm:p-10"
            >
              <div className="flex items-center justify-between">
                <LemmusLogo sniff neon className="h-7 w-auto text-[var(--st-text)]" />
                <button type="button" aria-label={t.closeMenu} onClick={() => setOpen(false)} className="st-round">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav aria-label={t.sectionsAria} className="mt-16 flex flex-col gap-4 sm:mt-20">
                {nav.map((n, i) => (
                  <motion.a
                    key={n.href}
                    href={n.href}
                    onClick={() => setOpen(false)}
                    initial={{ opacity: 0, x: 40 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.6, delay: 0.1 + i * 0.08, ease: EASE }}
                    className="st-ul w-fit text-[36px] font-medium leading-[1.15] tracking-[-0.03em] transition-colors hover:text-[var(--st-accent-light)] sm:text-[44px]"
                  >
                    {n.label}
                  </motion.a>
                ))}
                {locale === "ru" ? (
                  <motion.a
                    href={`${BASE_PATH}${BLOG_PATH}`}
                    onClick={() => setOpen(false)}
                    initial={{ opacity: 0, x: 40 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.6, delay: 0.1 + nav.length * 0.08, ease: EASE }}
                    className="st-ul w-fit text-[36px] font-medium leading-[1.15] tracking-[-0.03em] transition-colors hover:text-[var(--st-accent-light)] sm:text-[44px]"
                  >
                    Блог
                  </motion.a>
                ) : null}
              </nav>
              <div className="mt-auto border-t border-[var(--st-line)] pt-6">
                <p className="st-micro mb-4 text-[var(--st-muted)]">{t.contacts}</p>
                <div className="flex flex-col gap-3">
                  <a href={STUDIO_CONTACT_TG} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-3 text-[16px] hover:text-[var(--st-accent-light)]">
                    <Send className="h-5 w-5 text-[var(--st-accent)]" /> Telegram
                  </a>
                  <a
                    href={`mailto:${STUDIO_CONTACT_EMAIL}`}
                    className="inline-flex items-center gap-3 text-left text-[16px] hover:text-[var(--st-accent-light)]"
                  >
                    <Mail className="h-5 w-5 text-[var(--st-accent)]" /> {STUDIO_CONTACT_EMAIL}
                  </a>
                </div>
              </div>
            </motion.aside>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}

/* ───────────────────────────── Первый экран ───────────────────────────── */

/**
 * 3D-объект справа (у оригинала здесь портрет): сфера из шестиугольников с бегущей волной, на чёрном фоне.
 * При прокрутке объект уезжает вниз медленнее текста (параллакс), на телефоне стоит под кнопками.
 */
function HeroObject({ scroll }: { scroll: MotionValue<number> }) {
  const reduce = useReducedMotion();
  const ready = useIntroReady();
  const y = useTransform(scroll, [0, 1], [0, reduce ? 0 : 140]);
  const scale = useTransform(scroll, [0, 1], [1, reduce ? 1 : 0.86]);
  // Размер резиновый: --st-sphere плавно тянется за шириной экрана (44vw, от 340 до 860px), без ступенек
  // на брейкпоинтах; по вертикали сфера всегда по центру первого экрана.
  return (
    <motion.div
      aria-hidden
      style={{ y, scale }}
      className="pointer-events-none relative z-[1] mx-auto mt-2 aspect-square w-full max-w-[min(100%,520px)] md:absolute md:mt-0 md:max-w-none md:[--st-sphere:clamp(340px,44vw,860px)] md:right-[clamp(120px,11vw,220px)] md:top-[calc(50%-var(--st-sphere)/2)] md:w-[var(--st-sphere)]"
    >
      <motion.div
        initial={reduce ? false : { opacity: 0, scale: 0.8 }}
        animate={ready ? { opacity: 1, scale: 1 } : undefined}
        transition={{ duration: 1.6, delay: 0.3, ease: EASE }}
        className="relative h-full w-full"
      >
        <StudioHexSphere className="relative h-full w-full" />
      </motion.div>
    </motion.div>
  );
}

function Hero({ onContact }: { onContact: () => void }) {
  const { t } = useStudioLocale();
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const copyY = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -60]);
  const copyOpacity = useTransform(scrollYProgress, [0, 0.7], [1, reduce ? 1 : 0]);
  // Пока идёт заставка, первый экран стоит в начальном состоянии и стартует с подъёмом занавеса.
  const ready = useIntroReady();
  const shown = ready ? { opacity: 1, y: 0 } : undefined;

  const fadeUp = (delay: number, duration = 0.9) => ({
    initial: reduce ? false : { opacity: 0, y: 24 },
    animate: shown,
    transition: { duration, delay, ease: EASE },
  });
  const fadeIn = (delay: number) => ({
    initial: reduce ? false : { opacity: 0, y: 12 },
    animate: shown,
    transition: { duration: 0.7, delay, ease: EASE },
  });

  return (
    <section id="top" ref={ref} className="relative overflow-hidden">
      <div className={cn(container, "relative flex flex-col pb-12 pt-[120px] md:min-h-[max(100vh,720px)] md:pb-20 md:pt-[150px] lg:pt-[170px]")}>
        <motion.div style={{ y: copyY, opacity: copyOpacity }} className="relative z-[3]">
          <div className="md:max-w-[52%] lg:max-w-[50%]">
            <motion.p {...fadeUp(0.2)} className="st-micro text-[16px] tracking-[0.12em] text-[var(--st-muted)]">
              <VariableProximity text={t.heroEyebrow} />
            </motion.p>
            <h1
              style={{ "--hero-scale": t.heroScale } as CSSProperties}
              className="mt-5 text-[calc(clamp(52px,15vw,72px)*var(--hero-scale))] font-normal leading-[0.95] tracking-[-0.04em] md:mt-6 md:text-[calc(clamp(72px,8.6vw,150px)*var(--hero-scale))]"
            >
              {t.heroLines.map((line, i) => (
                <Fragment key={line}>
                  {i > 0 && " "}
                  <span className="-mb-[0.08em] block overflow-hidden pb-[0.08em]">
                    <motion.span
                      className={cn("block", i === t.heroAccent && "st-sheen")}
                      initial={reduce ? false : { y: "110%" }}
                      animate={ready ? { y: "0%" } : undefined}
                      transition={{ duration: 1, delay: 0.35 + i * 0.12, ease: EASE }}
                    >
                      <VariableProximity
                        text={line}
                        strokeColor={i === t.heroAccent ? "var(--st-accent-light)" : "var(--st-text)"}
                      />
                    </motion.span>
                  </span>
                </Fragment>
              ))}
            </h1>
            <motion.p {...fadeUp(0.7, 0.8)} className="mt-6 max-w-[440px] text-base leading-[1.55] text-[var(--st-text-72)] md:mt-8 md:max-w-[380px] md:text-lg lg:max-w-[440px]">
              <VariableProximity text={t.heroText} />
            </motion.p>
            <motion.div {...fadeUp(0.8, 0.8)} className="mt-8 flex flex-wrap items-center gap-6 md:mt-10 sm:gap-8">
              <MagneticButton>
                <a
                  href="#work"
                  className="group inline-flex items-center gap-4 rounded-full border border-[var(--st-accent)] px-7 py-3.5 text-[16px] font-medium transition-colors hover:border-[var(--st-accent-light)] hover:bg-[rgba(196,238,24,0.1)] md:px-9 md:py-[18px]"
                >
                  <VariableProximity text={t.seeWork} />
                  <ArrowRight className="h-4 w-4 transition-transform duration-[350ms] group-hover:translate-x-[5px]" />
                </a>
              </MagneticButton>
              <span className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onContact}
                  className="st-ul text-[16px] underline decoration-[rgba(244,241,236,0.5)] underline-offset-4 transition-colors hover:text-[var(--st-accent-light)] hover:decoration-transparent"
                >
                  {t.writeUs}
                </button>
                <Dot />
              </span>
            </motion.div>

            {/* На телефоне боковая колонка — одна строка с географией: столбик подписей превращался в набор слов. */}
            <motion.div {...fadeIn(0.9)} className="mt-8 flex items-center gap-3 md:hidden">
              <Globe aria-hidden className="st-spin h-4 w-4 shrink-0 text-[var(--st-muted)]" />
              <span className="st-micro text-[14px] tracking-[0.12em] text-[var(--st-muted)]">{t.heroSide.places.join(" · ")}</span>
            </motion.div>
          </div>
        </motion.div>

        <HeroObject scroll={scrollYProgress} />

        {/* Боковая колонка, как у оригинала, без подписи автора. */}
        <div className="absolute bottom-14 right-12 top-[140px] z-[3] hidden w-[120px] flex-col justify-between md:flex lg:bottom-[72px] lg:top-[170px]">
          <div>
            {t.heroSide.top.map((label, i) => (
              <motion.p key={label} {...fadeIn(0.6 + i * 0.08)} className="st-micro text-[16px] leading-[1.9] tracking-[0.12em]">
                {label}
              </motion.p>
            ))}
            <motion.div {...fadeIn(0.84)}>
              <div className="my-5 h-px w-5 bg-[var(--st-muted)]" />
              <p className="st-micro text-[16px] leading-[1.9] tracking-[0.12em]">{t.heroSide.since}</p>
            </motion.div>
          </div>
          <div>
            {t.heroSide.places.map((label, i) => (
              <motion.p key={label} {...fadeIn(0.9 + i * 0.08)} className="st-micro text-[16px] leading-[1.9] tracking-[0.12em]">
                {label}
              </motion.p>
            ))}
            <motion.div {...fadeIn(1.1)}>
              <Globe aria-hidden className="st-spin mt-3 h-[18px] w-[18px]" />
            </motion.div>
          </div>
        </div>
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] h-[120px] bg-gradient-to-b from-transparent to-[var(--st-bg)]" />
    </section>
  );
}

/* ───────────────────────────── Манифест ───────────────────────────── */

type ManifestoWord = { parts: { text: string; accent: boolean }[]; space: boolean };

/**
 * Разбирает текст манифеста на слова: фрагменты в [скобках] — акцент. Знак препинания сразу после
 * выделения («[UX],») склеивается с ним в одно слово, чтобы перенос строки их не разорвал.
 */
function parseManifesto(text: string): ManifestoWord[] {
  const words: ManifestoWord[] = [];
  let glue = false;
  for (const [i, segment] of text.split(/\[([^\]]+)\]/).entries()) {
    const accent = i % 2 === 1;
    for (const piece of segment.split(BREAKING_SPACE_SPLIT)) {
      if (!piece) continue;
      if (ONLY_BREAKING_SPACE.test(piece)) {
        if (words.length) words[words.length - 1].space = true;
        glue = false;
        continue;
      }
      const last = words[words.length - 1];
      if (glue && last && !last.space) last.parts.push({ text: piece, accent });
      else words.push({ parts: [{ text: piece, accent }], space: false });
      glue = true;
    }
  }
  return words;
}

/** Крупный текст о студии сразу после первого экрана: слова проявляются по мере прокрутки, ключевые — лаймом. */
function Manifesto() {
  const { t } = useStudioLocale();
  const ref = useRef<HTMLParagraphElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.9", "end 0.8"] });
  const words = parseManifesto(t.manifesto);

  return (
    <section className="relative">
      <div className={cn(container, "py-20 md:py-32")}>
        <p ref={ref} className="m-0 max-w-[1280px] text-[clamp(30px,4.4vw,68px)] font-normal leading-[1.1] tracking-[-0.03em]">
          <span className="sr-only">{t.manifesto.replace(/[[\]]/g, "")}</span>
          <span aria-hidden>
            {words.map((w, i) => {
              const content = (
                <>
                  {w.parts.map((part, pi) => (
                    <span key={pi} className={part.accent ? "text-[var(--st-accent)]" : undefined}>
                      {part.text}
                    </span>
                  ))}
                  {w.space ? " " : null}
                </>
              );
              return reduce ? (
                <span key={i}>{content}</span>
              ) : (
                <Word key={i} progress={scrollYProgress} index={i} total={words.length}>
                  {content}
                </Word>
              );
            })}
          </span>
        </p>
      </div>
    </section>
  );
}

/* ───────────────────────────── Проекты ───────────────────────────── */

/**
 * Показывает только `project.crop` исходника и растягивает его на слот, как `object-fit: cover`
 * по вырезанному кадру (CroppedImage из smkv): у концепт-картинок по краям вшиты чужие надписи.
 */
function ProjectImage({ project }: { project: StudioProject }) {
  const c = project.crop;
  if (!c) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={project.image}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
        style={{ objectPosition: project.focus }}
        className="absolute inset-0 h-full w-full object-cover"
      />
    );
  }
  const ratio = c.w / c.h;
  const [fx, fy] = project.focus.split(" ").map((v) => parseFloat(v) / 100);
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ containerType: "size" }}>
      <div
        className="absolute overflow-hidden"
        style={
          {
            "--fw": `max(100cqw, calc(100cqh * ${ratio}))`,
            width: "var(--fw)",
            aspectRatio: `${c.w} / ${c.h}`,
            left: `calc((100cqw - var(--fw)) * ${fx})`,
            top: `calc((100cqh - var(--fw) / ${ratio}) * ${fy})`,
          } as React.CSSProperties
        }
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={project.image}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          className="absolute h-auto max-w-none select-none"
          style={{
            width: `${(c.imgW / c.w) * 100}%`,
            left: `${(-c.x / c.w) * 100}%`,
            top: `${(-c.y / c.h) * 100}%`,
          }}
        />
      </div>
    </div>
  );
}

function ArrowCircle({ size = 44 }: { size?: number }) {
  return (
    <span
      aria-hidden
      style={{ width: size, height: size }}
      className="st-row-arrow grid place-items-center rounded-full border border-[rgba(244,241,236,0.35)] transition-all duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
    >
      <ArrowRight className="h-[18px] w-[18px]" />
    </span>
  );
}

const rowHover =
  "[&:hover_.st-row-arrow]:-rotate-45 [&:hover_.st-row-arrow]:border-[var(--st-accent)] [&:hover_.st-row-arrow]:bg-[var(--st-accent)] [&:hover_.st-row-arrow]:text-[var(--st-bg)]";

/**
 * Строка проекта при наведении заливается акцентом снизу вверх, текст и стрелка становятся тёмными.
 * Заливка — псевдоэлемент под контентом, поэтому дочерние элементы подняты над ним.
 */
const rowFill =
  "before:absolute before:inset-0 before:origin-bottom before:scale-y-0 before:bg-[var(--st-accent)] before:transition-transform before:duration-[450ms] before:ease-[cubic-bezier(0.22,1,0.36,1)] before:content-[''] hover:before:scale-y-100 focus-visible:before:scale-y-100 [&>*]:relative [&>*]:z-[1] " +
  "[&:hover_.st-row-arrow]:-rotate-45 [&:hover_.st-row-arrow]:border-[var(--st-bg)] [&:hover_.st-row-arrow]:bg-[var(--st-bg)] [&:hover_.st-row-arrow]:text-[var(--st-accent)] " +
  "[&:focus-visible_.st-row-arrow]:-rotate-45 [&:focus-visible_.st-row-arrow]:border-[var(--st-bg)] [&:focus-visible_.st-row-arrow]:bg-[var(--st-bg)] [&:focus-visible_.st-row-arrow]:text-[var(--st-accent)]";
const onFill = "transition-colors duration-300 group-hover:text-[var(--st-bg)] group-focus-visible:text-[var(--st-bg)]";

function ProjectRow({ project, onHover }: { project: StudioProject; onHover: (p: StudioProject | null) => void }) {
  const { t, locale } = useStudioLocale();
  // Строка ведёт на кейс проекта (пока кейсы только на русском), иначе — на сайт проекта.
  // Незапущенный проект без кейса — не ссылка: строка та же, но клик никуда не ведёт.
  const study = locale === "ru" ? caseByProject(project.id) : undefined;
  const linked = !!study || (!project.soon && !!project.url);
  const Row = linked ? "a" : "div";
  const link = study
    ? { href: `${BASE_PATH}/cases/${study.slug}/`, "aria-label": `Кейс: ${project.title}` }
    : !linked
      ? {}
      : { href: project.url, target: "_blank", rel: "noopener noreferrer", "aria-label": t.openProject(project.title) };
  return (
    <motion.li
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ duration: 0.5, ease: EASE }}
      onPointerEnter={(e) => e.pointerType === "mouse" && onHover(project)}
      onPointerLeave={() => onHover(null)}
      className="border-b border-[var(--st-line)]"
    >
      <Row
        {...link}
        data-cursor={study ? "Кейс" : project.soon ? t.soon : project.game ? t.gameBadge : t.cursorView}
        data-cursor-tone="dark"
        className={cn(
          "group relative grid grid-cols-[40px_1fr_auto] items-start gap-x-3 gap-y-2.5 py-6 transition-[padding] duration-[400ms] ease-[cubic-bezier(0.22,1,0.36,1)] [grid-template-areas:'num_title_end'_'num_desc_desc'_'num_thumb_thumb'] md:grid-cols-[64px_minmax(0,1.1fr)_minmax(0,1fr)_132px] md:items-center md:gap-x-8 md:px-2 md:py-7 md:[grid-template-areas:'num_title_desc_end'] md:hover:px-6 md:focus-visible:px-6",
          rowFill,
        )}
      >
        <span className={cn("pt-2 text-[16px] tracking-[0.12em] text-[var(--st-muted)] [grid-area:num] md:pt-0", onFill)}>{project.number}</span>
        <h3 className={cn("text-[26px] font-normal leading-[1.1] tracking-[-0.02em] [grid-area:title] md:text-[34px] lg:text-[40px]", onFill)}>
          <VariableProximity text={project.title} />
        </h3>
        <div className="min-w-0 [grid-area:desc]">
          <p className={cn("max-w-[420px] text-[16px] leading-[1.55] text-[var(--st-text-72)]", onFill)}>
            <VariableProximity text={project.description} />
          </p>
          <p className={cn("mt-1.5 text-[16px] text-[var(--st-muted)]", onFill)}>{project.tags.map((t) => `#${t}`).join("  ")}</p>
        </div>
        <div className="relative mt-1 aspect-[16/10] overflow-hidden rounded border border-[var(--st-line)] [grid-area:thumb] md:hidden">
          <ProjectImage project={project} />
        </div>
        <div className="justify-self-end [grid-area:end]">
          {project.soon || project.game ? (
            <span className={cn("st-micro inline-block rounded-full border border-current px-4 py-2 text-[var(--st-muted)]", onFill)}>
              {project.soon ? t.soon : t.gameBadge}
            </span>
          ) : (
            <ArrowCircle />
          )}
        </div>
      </Row>
    </motion.li>
  );
}

const PREVIEW_W = 380;
const PREVIEW_H = 240;

function Projects() {
  const { t, c, locale } = useStudioLocale();
  // Свои продукты (Lemnity, игры) — отдельной полосой ниже; клиентские проекты идут первыми:
  // сначала с готовым кейсом, затем запущенные, в конце — ещё не запущенные. Номера — по порядку показа.
  const products = c.projects.filter((p) => p.flagship || p.game);
  const rank = (p: StudioProject) => (p.soon ? 2 : locale === "ru" && caseByProject(p.id) ? 0 : 1);
  const rest = c.projects
    .filter((p) => !p.flagship && !p.game)
    .map((p, i) => ({ p, i }))
    .sort((a, b) => rank(a.p) - rank(b.p) || a.i - b.i)
    .map(({ p }, i) => ({ ...p, number: String(i + 1).padStart(2, "0") }));
  const reduce = useReducedMotion();
  const canHover = useMediaQuery("(hover: hover) and (pointer: fine) and (min-width: 900px)");
  const [hovered, setHovered] = useState<StudioProject | null>(null);
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const x = useSpring(px, { stiffness: 220, damping: 26, mass: 0.5 });
  const y = useSpring(py, { stiffness: 220, damping: 26, mass: 0.5 });
  const follow = (e: React.PointerEvent) => {
    // Отступ больше радиуса круга курсора «Смотреть» (64px), чтобы превью не наезжало на него.
    px.set(e.clientX + 80);
    py.set(e.clientY - PREVIEW_H / 2);
  };

  return (
    <section id="work" aria-labelledby="work-title">
      <div className={cn(container, "py-16 md:py-12")}>
        <SectionHead id="work-title" title={t.workTitle} text={t.workText} />
        <div onPointerMove={canHover ? follow : undefined} className="border-t border-[var(--st-line)]">
          <ul className="m-0 list-none p-0">
            {rest.map((p) => (
              <ProjectRow key={p.id} project={p} onHover={canHover ? setHovered : () => {}} />
            ))}
          </ul>
        </div>
        <ProductsShowcase items={products} />
      </div>

      {canHover ? (
        <motion.div
          aria-hidden
          style={{ x, y, width: PREVIEW_W, height: PREVIEW_H }}
          animate={{ opacity: hovered ? 1 : 0, scale: hovered ? 1 : 0.85 }}
          transition={{ duration: reduce ? 0 : 0.3, ease: EASE }}
          className="pointer-events-none fixed left-0 top-0 z-40 overflow-hidden rounded-lg border border-[var(--st-accent-35)] bg-[var(--st-surface)] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.8)]"
        >
          <AnimatePresence initial={false}>
            {hovered ? (
              <motion.div
                key={hovered.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="absolute inset-0"
              >
                <ProjectImage project={hovered} />
              </motion.div>
            ) : null}
          </AnimatePresence>
        </motion.div>
      ) : null}
    </section>
  );
}

/**
 * «Наши продукты» (Lemnity и игры) под клиентскими проектами — витрина: ряд постеров 3:4, активный чуть крупнее,
 * по её низу идёт салатовая полоса автопрокрутки. Под рядом — номер, теги, название, описание и кнопки
 * активного проекта. Автопрокрутка стоит на паузе, пока курсор или фокус в витрине, пока она вне экрана
 * и при «уменьшить движение». На телефоне ряд тот же, только постеры меньше.
 */
const SHOWCASE_MS = 6500;

const SHOWCASE_UI: Record<Locale, { all: string; more: string; live: string; soon: string; similar: string; prev: string; next: string; show: (t: string) => string }> = {
  ru: { all: "Все проекты", more: "Подробнее", live: "Уже работает", soon: "Скоро релиз", similar: "Хочу похожую игру", prev: "Предыдущий проект", next: "Следующий проект", show: (t) => `Показать проект ${t}` },
  en: { all: "All projects", more: "Learn more", live: "Live", soon: "Coming soon", similar: "I want a game like this", prev: "Previous project", next: "Next project", show: (t) => `Show project ${t}` },
  tj: { all: "Ҳамаи лоиҳаҳо", more: "Муфассал", live: "Фаъол аст", soon: "Ба зудӣ", similar: "Бозии монанд мехоҳам", prev: "Лоиҳаи қаблӣ", next: "Лоиҳаи навбатӣ", show: (t) => `Нишон додани лоиҳа ${t}` },
};

/** Обложка карточки: у Lemnity — знак на акцентном фоне, у логотипа игры — вписан целиком, у остальных — кадр. */
function ShowcaseCover({ project }: { project: StudioProject }) {
  if (project.flagship && project.logo) {
    return (
      <div className="absolute inset-0 bg-[var(--st-accent)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={project.logo.src}
          alt=""
          width={project.logo.width}
          height={project.logo.height}
          draggable={false}
          className="absolute left-1/2 top-1/2 w-[min(62%,340px)] -translate-x-1/2 -translate-y-1/2 [filter:brightness(0)]"
        />
      </div>
    );
  }
  if (project.contain) {
    return (
      <div className="absolute inset-0 bg-[#0d0d0d]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={project.image} alt="" loading="lazy" decoding="async" draggable={false} className="absolute inset-0 h-full w-full object-contain p-[8%]" />
      </div>
    );
  }
  return <ProjectImage project={project} />;
}

function ProductsShowcase({ items: source }: { items: readonly StudioProject[] }) {
  const { t, locale } = useStudioLocale();
  const ui = SHOWCASE_UI[locale];
  const items = useMemo(() => source.map((p, i) => ({ ...p, number: String(i + 1).padStart(2, "0") })), [source]);
  const total = items.length;
  // Бесконечная лента: `pos` — номер карточки на бесконечной ленте (может уходить в минус и за total),
  // активный продукт — pos по модулю total.
  const [pos, setPos] = useState(0);
  const active = ((pos % total) + total) % total;
  const [hold, setHold] = useState(false);
  const [hidden, setHidden] = useState(false);
  const reduce = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const inView = useInView(rootRef, { amount: 0.35 });
  const lg = useMediaQuery("(min-width: 1024px)");
  const sm = useMediaQuery("(min-width: 640px)");
  // Размеры постеров 3:4: активный и остальные, зазор — по брейкпоинтам.
  const [wOn, wOff, gap] = lg ? [236, 196, 16] : sm ? [200, 164, 16] : [132, 104, 12];
  const swipe = useRef<number | null>(null);
  const paused = hold || hidden || !inView || !!reduce;

  useEffect(() => {
    const onVis = () => setHidden(document.visibilityState === "hidden");
    onVis();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  /** Шаг по ленте относительно активного продукта: go(active + 1) — следующий, go(active - 1) — предыдущий. */
  const go = (i: number) => setPos((v) => v + (i - active));
  const next = () => setPos((v) => v + 1);
  const p = items[active];
  const primary = !p.soon && p.url ? { href: p.url, target: "_blank", rel: "noopener noreferrer" } : null;
  const metaOf = (it: StudioProject) => {
    const kind = it.flagship ? t.platformBadge : it.game ? t.gameBadge : null;
    return [kind, ...it.tags.filter((tag) => tag !== kind)].filter(Boolean).slice(0, 4) as string[];
  };

  /** Полоса автопрокрутки: CSS-анимация, по её окончании — следующий проект; `key` перезапускает её при смене. */
  const progress = (
    <span aria-hidden className={cn("absolute inset-x-3 bottom-3 z-[2] h-[3px] overflow-hidden rounded-full sm:inset-x-4 sm:bottom-4", p.flagship ? "bg-[rgba(10,10,10,0.15)]" : "bg-[rgba(244,241,236,0.18)]")}>
      <span
        key={`${pos}-${reduce ? "r" : "a"}`}
        onAnimationEnd={next}
        className={cn("st-show-bar absolute inset-0 origin-left rounded-full", p.flagship ? "bg-[var(--st-bg)]" : "bg-[var(--st-accent)] shadow-[0_0_12px_rgba(196,238,24,0.7)]")}
        style={{ animationDuration: `${SHOWCASE_MS}ms`, animationPlayState: paused ? "paused" : "running", ...(reduce ? { animation: "none", transform: "scaleX(1)" } : null) }}
      />
    </span>
  );

  // Окно ленты: одна карточка слева за краем (уезжает при шаге вперёд) и столько справа, чтобы хватило на любую ширину.
  // Каждая карточка стоит абсолютно и едет к своему месту по x; размер анимируется вместе с позицией.
  const slot = (k: number) => (k <= 0 ? k * (wOff + gap) : wOn + gap + (k - 1) * (wOff + gap));
  const ease = { duration: reduce ? 0 : 0.75, ease: EASE };
  const posterRow = (
    <Reveal>
      <div
        role="tablist"
        aria-label={t.ourProducts}
        onPointerDown={(e) => (swipe.current = e.clientX)}
        onPointerUp={(e) => {
          const dx = e.clientX - (swipe.current ?? e.clientX);
          swipe.current = null;
          if (Math.abs(dx) > 40) setPos((v) => v + (dx < 0 ? 1 : -1));
        }}
        style={{ maskImage: "linear-gradient(90deg, #000 calc(100% - 72px), transparent)", WebkitMaskImage: "linear-gradient(90deg, #000 calc(100% - 72px), transparent)" }}
        className="relative h-[184px] touch-pan-y overflow-hidden sm:h-[275px] lg:h-[323px]"
      >
        {Array.from({ length: 9 }, (_, j) => pos - 1 + j).map((v) => {
          const it = items[((v % total) + total) % total];
          const k = v - pos;
          const on = k === 0;
          const w = on ? wOn : wOff;
          return (
            <motion.button
              key={v}
              type="button"
              role="tab"
              aria-selected={on}
              aria-label={ui.show(it.title)}
              aria-hidden={k < 0 || undefined}
              tabIndex={on ? 0 : -1}
              onClick={() => setPos(v)}
              initial={false}
              animate={{ x: slot(k) + 2, width: w, height: (w * 4) / 3 }}
              transition={ease}
              className={cn(
                "group absolute bottom-0.5 left-0 overflow-hidden rounded-[16px] outline-none transition-shadow duration-500 focus-visible:ring-2 focus-visible:ring-[var(--st-accent)]",
                on ? "shadow-[0_0_0_2px_var(--st-accent)]" : "shadow-[0_0_0_1px_var(--st-line)]",
              )}
            >
              <div className={cn("absolute inset-0 transition-transform duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)]", on ? "scale-100" : "scale-[1.06] group-hover:scale-100")}>
                <ShowcaseCover project={it} />
              </div>
              {on && !it.flagship ? (
                <span aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(10,10,10,0)_60%,rgba(10,10,10,0.6)_100%)]" />
              ) : null}
              {on ? progress : null}
            </motion.button>
          );
        })}
      </div>
    </Reveal>
  );

  const info = (
    <div className="flex min-w-0 flex-col justify-between gap-8 lg:py-1">
      {/* Подписи всех продуктов лежат в одной ячейке сетки: высота — по самой длинной, страница не прыгает. */}
      <div aria-live="polite" className="grid min-w-0 [&>*]:[grid-area:1/1]">
        {items.map((it, i) => {
          const on = i === active;
          const live = !it.soon && !!it.url;
          return (
            <motion.div
              key={it.id}
              aria-hidden={!on}
              initial={false}
              animate={{ opacity: on ? 1 : 0, y: on || reduce ? 0 : 12 }}
              transition={{ duration: reduce ? 0 : 0.45, ease: EASE, delay: on && !reduce ? 0.12 : 0 }}
              className={cn("min-w-0", !on && "pointer-events-none")}
            >
              <div className="mb-5 flex flex-wrap items-center gap-2 text-[13px] text-[var(--st-muted)]">
                <span
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full px-3 py-1",
                    live ? "bg-[rgba(196,238,24,0.12)] text-[var(--st-accent)]" : "border border-[rgba(196,238,24,0.35)] text-[var(--st-text)]",
                  )}
                >
                  <span aria-hidden className="relative flex h-1.5 w-1.5">
                    {!live && !reduce ? <span className="absolute inset-0 animate-ping rounded-full bg-[var(--st-accent)] opacity-60" /> : null}
                    <span className="relative h-1.5 w-1.5 rounded-full bg-[var(--st-accent)]" />
                  </span>
                  {live ? ui.live : ui.soon}
                </span>
                {metaOf(it).map((tag) => (
                  <span key={tag} className="rounded-full border border-[var(--st-line)] px-3 py-1">
                    {tag}
                  </span>
                ))}
              </div>
              <h3 className="text-[34px] font-normal leading-[1.04] tracking-[-0.025em] sm:text-[44px] lg:text-[48px] xl:text-[56px]">{it.title}</h3>
              <p className="mt-4 max-w-[560px] text-[17px] leading-[1.55] text-[var(--st-text-72)] md:text-[18px]">{it.description}</p>
            </motion.div>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-4 border-t border-[var(--st-line)] pt-6">
        {primary ? (
          <a
            {...primary}
            data-cursor={t.cursorView}
            className="group inline-flex items-center gap-3 rounded-full bg-[var(--st-accent)] px-6 py-4 text-[15px] font-medium text-[var(--st-bg)] transition-[filter,transform] duration-300 hover:brightness-110 active:scale-[0.98] sm:px-7"
          >
            {ui.more}
            <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
          </a>
        ) : (
          // Игра ещё не вышла: вместо пустой ссылки — заявка на похожий проект.
          <button
            type="button"
            onClick={openBrief}
            className="group inline-flex items-center gap-3 rounded-full border border-[var(--st-accent)] px-6 py-4 text-[15px] font-medium text-[var(--st-text)] transition-colors hover:bg-[rgba(196,238,24,0.1)] sm:px-7"
          >
            {ui.similar}
            <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
          </button>
        )}
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => go(active - 1)} aria-label={ui.prev} className="st-round hover:border-[var(--st-accent)] hover:text-[var(--st-accent)]">
            <ArrowLeft className="h-[18px] w-[18px]" />
          </button>
          <span className="hidden min-w-[64px] text-center text-[14px] tabular-nums tracking-[0.12em] sm:inline">
            {p.number}
            <span className="text-[var(--st-muted)]"> / {String(total).padStart(2, "0")}</span>
          </span>
          <button type="button" onClick={() => go(active + 1)} aria-label={ui.next} className="st-round hover:border-[var(--st-accent)] hover:text-[var(--st-accent)]">
            <ArrowRight className="h-[18px] w-[18px]" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="mt-14 md:mt-20">
        <Reveal>
          <div className="mb-6 flex items-end justify-between gap-6 md:mb-8">
            <h3 id="products-title" className="text-[30px] font-normal leading-[1.05] tracking-[-0.025em] sm:text-[38px] lg:text-[44px]">
              <LineReveal text={t.ourProducts} />
            </h3>
            <a
              href={worksPath(locale)}
              className="group hidden w-fit shrink-0 items-center gap-3 rounded-full border border-[var(--st-line)] px-6 py-3.5 text-[15px] font-medium transition-colors hover:border-[var(--st-accent)] hover:text-[var(--st-accent)] sm:inline-flex"
            >
              {ui.all}
              <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
            </a>
          </div>
        </Reveal>

        <div
          ref={rootRef}
          role="region"
          aria-roledescription="carousel"
          aria-label={t.ourProducts}
          onPointerEnter={(e) => e.pointerType === "mouse" && setHold(true)}
          onPointerLeave={() => setHold(false)}
          onFocus={() => setHold(true)}
          onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setHold(false)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") (e.preventDefault(), go(active + 1));
            if (e.key === "ArrowLeft") (e.preventDefault(), go(active - 1));
          }}
        >
          {/*
            Композиция: слева ряд постеров, справа — карточка активного продукта (статус, теги, название, описание),
            под ней одна строка действий: главное действие слева, счётчик со стрелками справа. На узких экранах — столбиком.
          */}
          <div className="grid gap-8 lg:grid-cols-[minmax(0,min(700px,54%))_minmax(0,1fr)] lg:gap-14 xl:gap-20">
            {posterRow}
            {info}
          </div>
        </div>
    </div>
  );
}

/* ───────────────────────────── Галерея ───────────────────────────── */

function Lightbox({ index, onClose, onChange }: { index: number | null; onClose: () => void; onChange: (i: number) => void }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const { t, c } = useStudioLocale();
  const works = c.works;
  const total = works.length;
  const work = index === null ? null : works[index];

  const go = useCallback(
    (dir: 1 | -1) => {
      if (index === null) return;
      onChange((index + dir + total) % total);
    },
    [index, onChange, total],
  );

  useEffect(() => {
    if (index === null) return;
    scrollRef.current?.scrollTo({ top: 0 });
    for (const n of [index - 1, index + 1]) {
      const img = new Image();
      img.src = works[(n + total) % total].full;
    }
  }, [index, total, works]);

  const isOpen = index !== null;
  useEffect(() => {
    if (!isOpen) return;
    closeRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, go, onClose]);

  return (
    <AnimatePresence>
      {work && index !== null ? (
        <motion.div
          key="lightbox"
          role="dialog"
          aria-modal="true"
          aria-labelledby="st-lightbox-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          className="fixed inset-0 z-[66] flex flex-col bg-[rgba(3,3,3,0.97)] backdrop-blur-[10px]"
        >
          <div className="flex items-center gap-4 border-b border-[var(--st-line)] px-5 py-3 md:px-12 md:py-4">
            <span aria-live="polite" className="st-micro shrink-0 tabular-nums text-[var(--st-accent)]">
              {pad(index + 1)} / {pad(total)}
            </span>
            <h2 id="st-lightbox-title" className="min-w-0 flex-1 truncate text-[16px] text-[var(--st-muted)]">
              {work.alt}
            </h2>
            <button ref={closeRef} type="button" aria-label={t.closeView} onClick={onClose} className="st-round shrink-0">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="relative min-h-0 flex-1">
            <button type="button" aria-label={t.prevWork} onClick={() => go(-1)} className="st-round absolute left-2 top-1/2 z-[2] -translate-y-1/2 bg-[rgba(3,3,3,0.6)] backdrop-blur-sm md:left-6">
              <ArrowLeft className="h-[18px] w-[18px]" />
            </button>
            <button type="button" aria-label={t.nextWork} onClick={() => go(1)} className="st-round absolute right-2 top-1/2 z-[2] -translate-y-1/2 bg-[rgba(3,3,3,0.6)] backdrop-blur-sm md:right-6">
              <ArrowRight className="h-[18px] w-[18px]" />
            </button>
            <div ref={scrollRef} className="h-full overflow-y-auto overscroll-contain">
              <div className="flex min-h-full items-center justify-center px-5 py-4 md:px-24 md:py-8">
                <motion.img
                  key={work.full}
                  src={work.full}
                  alt={work.alt}
                  width={work.fullWidth}
                  height={work.fullHeight}
                  decoding="async"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.35 }}
                  style={{ maxWidth: Math.min(work.fullWidth, 1200) }}
                  className="block h-auto w-full rounded"
                />
              </div>
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

/**
 * Раскладка «кирпичиком»: индексы работ по колонкам, каждая следующая — в самую короткую колонку.
 */
function balanceColumns(works: readonly { width: number; height: number }[], n: number): number[][] {
  const cols: number[][] = Array.from({ length: n }, () => []);
  const heights = new Array<number>(n).fill(0);
  works.forEach((w, i) => {
    const ci = heights.indexOf(Math.min(...heights));
    cols[ci].push(i);
    heights[ci] += w.height / w.width + 0.04;
  });
  return cols;
}

/**
 * Колонки галереи одной высоты: после отрисовки меряем колонки и обрезаем все по самой короткой,
 * срез прячем под градиентом в цвет фона — низ галереи одна ровная линия. Скрытый вариант раскладки
 * (другое число колонок) имеет нулевую высоту и не обрезается.
 */
function GalleryColumns({ count, className, onOpen }: { count: number; className: string; onOpen: (i: number) => void }) {
  const { c } = useStudioLocale();
  const cols = useMemo(() => balanceColumns(c.works, count), [c.works, count]);
  const refs = useRef<(HTMLUListElement | null)[]>([]);
  const [cut, setCut] = useState<number | null>(null);
  useEffect(() => {
    const measure = () => {
      const hs = refs.current.map((el) => el?.offsetHeight ?? 0);
      const min = Math.min(...hs);
      setCut(min > 0 ? min : null);
    };
    measure();
    const ro = new ResizeObserver(measure);
    refs.current.forEach((el) => el && ro.observe(el));
    return () => ro.disconnect();
  }, [cols]);
  return (
    <div className={cn("relative items-start gap-3 md:gap-[18px]", className)}>
      {cols.map((col, ci) => (
        <div key={ci} className="overflow-hidden" style={cut ? { height: cut } : undefined}>
          <ul
            ref={(el) => {
              refs.current[ci] = el;
            }}
            className="m-0 grid list-none gap-3 p-0 md:gap-[18px]"
          >
            {col.map((i) => (
              <li key={c.works[i].src}>
                <GalleryTile index={i} onOpen={onOpen} />
              </li>
            ))}
          </ul>
        </div>
      ))}
      {cut ? <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[var(--st-bg)] to-transparent" /> : null}
    </div>
  );
}

function GalleryTile({ index, onOpen }: { index: number; onOpen: (i: number) => void }) {
  const { t, c } = useStudioLocale();
  const w = c.works[index];
  return (
    <motion.div
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0 }}
      transition={{ duration: 0.7, delay: (index % 3) * 0.08, ease: EASE }}
    >
      <button
        type="button"
        onClick={() => onOpen(index)}
        aria-label={t.openWork(w.alt)}
        aria-haspopup="dialog"
        data-cursor={t.cursorOpen}
        className="group relative block w-full overflow-hidden rounded border border-[var(--st-line)] bg-[var(--st-surface)] transition-[border-color,box-shadow] duration-[400ms] hover:border-[var(--st-accent-45)] hover:shadow-[0_0_28px_rgba(196,238,24,0.12)] focus-visible:border-[var(--st-accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-[var(--st-accent)]"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={w.src}
          alt={w.alt}
          width={w.width}
          height={w.height}
          loading="lazy"
          decoding="async"
          className="block h-auto w-full transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
        />
        <span aria-hidden className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-transparent from-40% to-[rgba(3,3,3,0.55)] opacity-0 transition-opacity duration-[400ms] group-hover:opacity-100 group-focus-visible:opacity-100">
          {/* С мышью вместо значка лупы появляется круг курсора «Открыть». */}
          <span className="grid h-[52px] w-[52px] scale-[0.8] place-items-center rounded-full bg-[var(--st-accent)] text-[var(--st-bg)] transition-transform duration-[400ms] group-hover:scale-100 [@media(hover:hover)_and_(pointer:fine)]:hidden">
            <ZoomIn className="h-5 w-5" />
          </span>
        </span>
      </button>
    </motion.div>
  );
}

function Gallery() {
  const { t, c, locale } = useStudioLocale();
  const [active, setActive] = useState<number | null>(null);
  const close = useCallback(() => setActive(null), []);
  return (
    <section id="gallery" aria-labelledby="gallery-title">
      <div className={cn(container, "py-16 md:py-20")}>
        <SectionHead id="gallery-title" title={t.galleryTitle} text={t.galleryText} />
        {/*
          Колонки собираем заранее: каждая работа уходит в самую короткую колонку (по пропорциям картинок),
          а затем все обрезаются по самой короткой. CSS columns раскладывали по порядку и оставляли дыру до 400 px.
          Раскладка своя для 2, 3 и 4 колонок; скрытые варианты картинок не грузят (loading="lazy").
        */}
        {([
          [2, "grid-cols-2 md:hidden"],
          [3, "hidden grid-cols-3 md:grid min-[1440px]:hidden"],
          [4, "hidden grid-cols-4 min-[1440px]:grid"],
        ] as const).map(([n, cls]) => (
          <GalleryColumns key={n} count={n} className={cls} onOpen={setActive} />
        ))}
        <Reveal>
          <a
            href={worksPath(locale)}
            className="group mx-auto mt-10 flex w-fit items-center gap-4 rounded-full border border-[var(--st-accent)] px-8 py-4 text-[16px] font-medium transition-colors hover:bg-[rgba(196,238,24,0.1)]"
          >
            {t.works.allWorks}
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </a>
        </Reveal>
      </div>
      <Lightbox index={active} onClose={close} onChange={setActive} />
    </section>
  );
}

/* ───────────────────────────── Клиенты ───────────────────────────── */

function ClientLogo({ client }: { client: StudioContent["clients"][number] }) {
  return (
    <div aria-hidden className="grid h-[92px] w-[168px] shrink-0 place-items-center rounded border border-[var(--st-line)] transition-colors hover:border-[var(--st-accent-45)] hover:bg-[var(--st-accent-03)] md:h-[120px] md:w-[232px] [&:hover_img]:opacity-100">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={client.src}
        alt=""
        width={client.width}
        height={client.height}
        loading="lazy"
        decoding="async"
        draggable={false}
        // Оптическое выравнивание: у всех знаков примерно одна площадь, высота ~ 1/√(ширина/высота).
        // Иначе вытянутые логотипы выглядят крупными, а квадратные — крошечными.
        style={{ filter: clientLogoFilter(client), height: `calc(var(--logo-k) / ${Math.sqrt(client.width / client.height).toFixed(3)})` }}
        className="w-auto max-w-[68%] object-contain opacity-50 transition-opacity [--logo-k:54px] md:[--logo-k:70px]"
      />
    </div>
  );
}

function Clients() {
  const { t, c } = useStudioLocale();
  const reduce = useReducedMotion();
  return (
    <section id="clients" aria-labelledby="clients-title">
      <div className={cn(container, "py-16 md:py-20")}>
        <SectionHead id="clients-title" title={t.clientsTitle} text={t.clientsText} />
        <ul className="sr-only">
          {c.clients.map((client) => (
            <li key={client.src}>{client.name}</li>
          ))}
        </ul>
        <Reveal delay={0.1}>
          {reduce ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-4 lg:grid-cols-4 [&>div]:w-auto">
              {c.clients.map((client) => (
                <ClientLogo key={client.src} client={client} />
              ))}
              <ClientSlotCta />
            </div>
          ) : (
            <LogoSlots />
          )}
        </Reveal>
      </div>
    </section>
  );
}

/* ───────────────────────────── Услуги и процесс ───────────────────────────── */

const cardClass =
  "flex h-full flex-col gap-4 rounded border border-[var(--st-line)] bg-[var(--st-surface)] p-5 transition-[border-color,box-shadow] duration-300 hover:border-[var(--st-accent-45)] hover:shadow-[0_0_32px_rgba(196,238,24,0.06)] md:p-6";

/**
 * Раскладка услуг без дыр: на ПК — три карточки, потом две пошире, потом игры во всю строку
 * (слева текст, справа игровая сцена); на планшете — 2×2, затем MVP и игры во всю ширину.
 */
function serviceSpan(i: number, s: StudioService) {
  if (s.game) return "md:col-span-2 lg:col-span-6";
  if (i < 3) return "lg:col-span-2";
  return i === 4 ? "md:col-span-2 lg:col-span-3" : "lg:col-span-3";
}

function ServiceBody({ service: s }: { service: StudioService }) {
  const { t } = useStudioLocale();
  return (
    <>
      <h3 className="text-xl font-medium leading-[1.25] tracking-[-0.01em] md:text-[22px]">
        <VariableProximity text={s.title} />
      </h3>
      <p className="text-[16px] leading-[1.65] text-[var(--st-text-72)]">
        <VariableProximity text={s.text} />
      </p>
      <ul aria-label={t.included} className="m-0 mt-auto grid list-none gap-1.5 p-0 pt-2">
        {s.deliverables.map((d) => (
          <li key={d} className="relative pl-[18px] text-[16px] leading-normal before:absolute before:left-0 before:top-[0.6em] before:h-px before:w-2 before:bg-[var(--st-accent)]">
            <VariableProximity text={d} />
          </li>
        ))}
      </ul>
    </>
  );
}

function Services() {
  const { t, c } = useStudioLocale();
  return (
    <section id="services" aria-labelledby="services-title" data-cursor-tone="dark" className="st-light">
      <div className={cn(container, "pb-16 pt-8 md:pb-20 md:pt-10")}>
        <SectionHead id="services-title" title={t.servicesTitle} text={t.servicesText} />
        <div className="grid gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-6">
          {c.services.map((s, i) => (
            <Reveal key={s.title} delay={(i % 3) * 0.08} className={serviceSpan(i, s)}>
              {s.game ? (
                <article className={cn(cardClass, "md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] md:gap-8")}>
                  <div className="flex flex-col gap-4">
                    <ServiceBody service={s} />
                  </div>
                  <StudioGame className="order-first h-[180px] md:order-none md:h-auto md:min-h-[280px]" />
                </article>
              ) : (
                <article className={cardClass}>
                  <ServiceBody service={s} />
                </article>
              )}
            </Reveal>
          ))}
        </div>

        <div className="mt-14 md:mt-[72px]">
          <Reveal>
            <h3 className="mb-6 text-[28px] font-normal leading-[1.1] tracking-[-0.02em] md:mb-8 md:text-[34px]">
              <VariableProximity text={t.processTitle} />
            </h3>
          </Reveal>
          {/* На двух колонках пятый шаг растянут на всю ширину — иначе он стоял бы в строке один. */}
          <ol className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 md:gap-4 lg:grid-cols-5 sm:[&>li:last-child]:col-span-2 lg:[&>li:last-child]:col-span-1">
            {c.process.map((p, i) => (
              <li key={p.title} className="flex [&>div]:flex [&>div]:min-w-0 [&>div]:flex-1">
                <Reveal delay={i * 0.06}>
                  <div className={cn(cardClass, "flex-1 gap-2.5")}>
                    <span aria-hidden className="text-[16px] tracking-[0.12em] text-[var(--st-accent)]">
                      {pad(i + 1)}
                    </span>
                    <h4 className="text-[17px] font-medium leading-[1.3]">
                      <VariableProximity text={p.title} />
                    </h4>
                    <p className="text-[16px] leading-[1.6] text-[var(--st-muted)]">
                      <VariableProximity text={p.text} />
                    </p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────────── Пакеты и цены ───────────────────────────── */

type Plan = { name: string; price: string; term: string; text: string; items: readonly string[] };

/** Карточка пакета: цена «от», срок, что входит и кнопка заявки. Общая для главной и страницы промо-игр. */
function PlanCard({ plan, accent, onContact, more }: { plan: Plan; accent?: boolean; onContact: () => void; more?: { href: string; label: string } }) {
  const { t } = useStudioLocale();
  return (
    <article className={cn(cardClass, "flex-1", accent && "border-[var(--st-accent-45)]")}>
      {/* Место под две строки названия: цены соседних карточек в ряду стоят на одной линии. */}
      <h3 className="text-xl font-medium leading-[1.25] tracking-[-0.01em] md:min-h-[2.5em] md:text-[22px]">{plan.name}</h3>
      <p className="grid gap-2">
        <span className={cn("text-[32px] font-normal leading-none tracking-[-0.03em] md:text-[36px]", accent && "text-[var(--st-accent)]")}>{plan.price}</span>
        <span className="text-[16px] text-[var(--st-muted)]">{plan.term}</span>
      </p>
      <p className="text-[16px] leading-[1.6] text-[var(--st-text-72)]">{plan.text}</p>
      <ul aria-label={t.included} className="m-0 grid list-none gap-1.5 p-0">
        {plan.items.map((d) => (
          <li key={d} className="relative pl-[18px] text-[16px] leading-normal before:absolute before:left-0 before:top-[0.6em] before:h-px before:w-2 before:bg-[var(--st-accent)]">
            {d}
          </li>
        ))}
      </ul>
      {more ? (
        <a href={more.href} className="st-ul w-fit text-[16px] text-[var(--st-muted)] transition-colors hover:text-[var(--st-text)]">
          {more.label}
        </a>
      ) : null}
      {/* Внизу только кнопка — у всех карточек ряда она на одной высоте. */}
      <div className="mt-auto pt-4">
        <button
          type="button"
          onClick={onContact}
          className="group inline-flex items-center gap-3 rounded-full border border-[var(--st-accent)] px-5 py-2.5 text-[16px] font-medium transition-colors hover:border-[var(--st-accent-light)] hover:bg-[rgba(196,238,24,0.1)]"
        >
          {t.pricing.discuss}
          <ArrowRight className="h-4 w-4 transition-transform duration-[350ms] group-hover:translate-x-[5px]" />
        </button>
      </div>
    </article>
  );
}

/** Ориентиры «от» по основным пакетам. Карточка промо-игры ведёт на её страницу — она есть только на русском. */
function Pricing({ onContact }: { onContact: () => void }) {
  const { t, locale } = useStudioLocale();
  const p = t.pricing;
  return (
    <section id="pricing" aria-labelledby="pricing-title">
      <div className={cn(container, "pb-16 pt-8 md:pb-20 md:pt-10")}>
        <SectionHead id="pricing-title" title={p.title} text={p.text} />
        <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2 md:gap-4 xl:grid-cols-4">
          {p.plans.map((plan, i) => (
            <li key={plan.name} className="flex">
              <Reveal delay={i * 0.06} className="flex min-w-0 flex-1">
                <PlanCard
                  plan={plan}
                  accent={plan.promo}
                  onContact={onContact}
                  more={plan.promo && locale === "ru" ? { href: `${BASE_PATH}${PROMO_PATH}`, label: p.more } : undefined}
                />
              </Reveal>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-[16px] leading-[1.6] text-[var(--st-muted)]">{p.note}</p>
        <a href={`${BASE_PATH}${pricingPath(locale)}`} className="st-ul mt-4 inline-flex items-center gap-2 text-[16px] transition-colors hover:text-[var(--st-accent-light)]">
          {PRICING[locale].homeLink} <ArrowRight className="h-4 w-4 text-[var(--st-accent)]" />
        </a>
      </div>
    </section>
  );
}

/* ───────────────────────────── О студии ───────────────────────────── */

const numberClass = "flex h-11 items-center text-4xl font-normal leading-none tracking-[-0.02em] md:text-[40px]";

function CountUp({ value, suffix }: { value: number; suffix: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const reduce = useReducedMotion();
  const [n, setN] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!inView || reduce) return;
    const controls = animate(0, value, {
      duration: 1.6,
      ease: "easeOut",
      onUpdate: (v) => setN(Math.round(v)),
      onComplete: () => setDone(true),
    });
    return () => controls.stop();
  }, [inView, reduce, value]);

  const shown = reduce ? value : n;
  const suffixOn = reduce || done;
  return (
    <p ref={ref} className={numberClass}>
      <span className="sr-only">{`${value}${suffix}`}</span>
      <span aria-hidden>{shown}</span>
      {suffix ? (
        <span
          aria-hidden
          className="inline-block transition-[opacity,transform] duration-[400ms]"
          style={{ opacity: suffixOn ? 1 : 0, transform: suffixOn ? "none" : "translateY(6px)" }}
        >
          {suffix}
        </span>
      ) : null}
    </p>
  );
}

/** Восьмёрка одной линией через центр (viewBox 48×24). */
const LEMNISCATE =
  "M24,12 C28,6 33,4 37,4 C42,4 45,8 45,12 C45,16 42,20 37,20 C33,20 28,18 24,12 " +
  "C20,6 15,4 11,4 C6,4 3,8 3,12 C3,16 6,20 11,20 C15,20 20,18 24,12 Z";

function InfinityMark() {
  const { t } = useStudioLocale();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const stroke = { fill: "none", strokeWidth: 3.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <div ref={ref} className={numberClass} role="img" aria-label={t.infinity}>
      <svg aria-hidden viewBox="0 0 48 24" className="h-6 w-12 overflow-visible">
        <motion.path
          d={LEMNISCATE}
          {...stroke}
          stroke="var(--st-accent)"
          initial={reduce ? false : { pathLength: 0, opacity: 1 }}
          animate={inView || reduce ? { pathLength: 1, opacity: reduce ? 1 : 0.32 } : undefined}
          transition={{ pathLength: { duration: 1.4, ease: "easeInOut" }, opacity: { duration: 0.8, delay: 1.4 } }}
        />
        {!reduce && inView ? <path d={LEMNISCATE} {...stroke} stroke="var(--st-accent)" pathLength={1} className="st-inf-run" /> : null}
      </svg>
    </div>
  );
}

function Stat({ stat }: { stat: StudioStat }) {
  return (
    <div>
      {stat.kind === "number" ? <CountUp value={stat.value} suffix={stat.suffix} /> : <InfinityMark />}
      <p className="st-micro mt-3 whitespace-nowrap text-[16px] tracking-[0.12em] opacity-80">
        <VariableProximity text={stat.label} />
      </p>
    </div>
  );
}

/* Scroll Reveal (React Bits): слова проявляются из 10% и теряют размытие, блок выпрямляется. */
const staggerFor = (total: number) => Math.max(0.05, 2.5 / total);

function Word({ children, progress, index, total }: { children: ReactNode; progress: MotionValue<number>; index: number; total: number }) {
  const stagger = staggerFor(total);
  const span = 1 + (total - 1) * stagger;
  const local = useTransform(progress, (p) => Math.min(1, Math.max(0, p * span - index * stagger)));
  // Ещё не проявленные слова остаются читаемыми: 25% непрозрачности и лёгкое размытие, а не «туман».
  const opacity = useTransform(local, [0, 1], [0.25, 1]);
  const filter = useTransform(local, (t) => `blur(${((1 - t) * 1.5).toFixed(2)}px)`);
  return <motion.span style={{ opacity, filter, display: "inline-block", whiteSpace: "pre" }}>{children}</motion.span>;
}

function QuoteBlock() {
  const { c } = useStudioLocale();
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress: words } = useScroll({ target: ref, offset: ["start 0.92", "start 0.5"] });
  const { scrollYProgress: tilt } = useScroll({ target: ref, offset: ["start end", "start 0.25"] });
  const rotate = useTransform(tilt, [0, 1], [3, 0]);
  const lines = c.quote.map((l) => l.split(" "));
  const total = lines.flat().length;
  let i = 0;

  return (
    <div ref={ref} className="relative pl-10 pt-2 md:pl-[52px]">
      <Quote aria-hidden className="absolute -left-1 -top-3 h-12 w-12 rotate-180 text-[var(--st-accent)] opacity-[0.22] md:-top-4 md:h-14 md:w-14" />
      <motion.div style={reduce ? undefined : { rotate, transformOrigin: "0% 50%" }}>
        <blockquote className="m-0 text-[30px] font-semibold leading-[1.2] tracking-[-0.02em] sm:text-4xl md:text-[34px] lg:text-[46px]">
          <span className="sr-only">{c.quote.join(" ")}</span>
          {lines.map((line, li) => (
            <span key={li} aria-hidden className="block">
              {line.map((w, wi) => {
                const idx = i++;
                const word = wi < line.length - 1 ? `${w} ` : w;
                return reduce ? (
                  <span key={wi}>{word}</span>
                ) : (
                  <Word key={wi} progress={words} index={idx} total={total}>
                    {word}
                  </Word>
                );
              })}
            </span>
          ))}
        </blockquote>
      </motion.div>
    </div>
  );
}

function CreateTogether({ onContact }: { onContact: () => void }) {
  const { t } = useStudioLocale();
  return (
    <button
      type="button"
      onClick={onContact}
      aria-label={t.togetherAria}
      className="group flex shrink-0 items-center gap-6 rounded-full text-left outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[10px] focus-visible:outline-[var(--st-accent)]"
    >
      <span aria-hidden className="relative h-[72px] w-[72px] shrink-0">
        <span className="st-spin-slow pointer-events-none absolute -inset-[7px] rounded-full border border-dashed border-[rgba(196,238,24,0.55)]" />
        <span className="st-round !h-[72px] !w-[72px] !border-[rgba(244,241,236,0.3)] group-hover:!border-[var(--st-accent)] group-hover:shadow-[0_0_24px_var(--st-accent-35)]">
          <MoreHorizontal className="h-5 w-5" />
        </span>
      </span>
      <span aria-hidden className="transition-colors duration-300 group-hover:text-[var(--st-accent-light)]">
        {t.togetherLines.map((line, i, all) => (
          <span key={line} className="st-micro flex items-center gap-3 text-[16px] leading-[1.9] tracking-[0.12em]">
            <VariableProximity text={line} />
            {i === all.length - 1 ? <Dot /> : null}
          </span>
        ))}
      </span>
    </button>
  );
}

function About({ onContact }: { onContact: () => void }) {
  const { t, c } = useStudioLocale();
  return (
    <section id="about" aria-labelledby="about-title">
      <div className={cn(container, "grid gap-y-12 py-16 md:grid-cols-[minmax(0,34fr)_auto_minmax(0,66fr)] md:gap-x-8 md:py-12 lg:gap-x-10")}>
        <Reveal>
          <div className="md:pr-4">
            <h2 id="about-title" className="st-title !text-[38px] sm:!text-[44px] md:!text-[42px] lg:!text-[48px]">
              <span className="block">
                <LineReveal text={t.aboutHead[0]} />
              </span>
              <span className="block">
                <DrawnUnderline delay={0.7}>
                  <LineReveal text={t.aboutHead[1]} delay={0.12} />
                </DrawnUnderline>
              </span>
            </h2>
            <p className="mt-6 max-w-[360px] text-[16px] leading-[1.7] text-[var(--st-text-72)]">
              <VariableProximity text={t.aboutText} />
            </p>
            <span className="mt-7 flex items-center gap-3">
              <button
                type="button"
                onClick={onContact}
                className="st-ul text-[16px] underline decoration-[rgba(244,241,236,0.5)] underline-offset-4 transition-colors hover:text-[var(--st-accent-light)] hover:decoration-transparent"
              >
                {t.discuss}
              </button>
              <Dot />
            </span>
          </div>
        </Reveal>

        <div aria-hidden className="hidden w-px bg-[var(--st-line)] md:block" />

        <div className="min-w-0">
          <Reveal delay={0.1}>
            <dl className="grid grid-cols-2 gap-y-8 md:grid-cols-4 md:pt-3">
              {c.stats.map((s, i) => (
                <div
                  key={s.label}
                  className={cn(
                    i % 2 ? "border-l border-[var(--st-line)] px-6" : "",
                    "md:border-l md:px-5 lg:px-10",
                    i === 0 ? "md:border-l-0 md:pl-0" : "md:border-[var(--st-line)]",
                  )}
                >
                  <Stat stat={s} />
                </div>
              ))}
            </dl>
          </Reveal>
          <Reveal delay={0.2}>
            <div className="mt-14 flex flex-col items-start justify-between gap-10 sm:flex-row sm:items-center md:mt-16 md:gap-8 md:pl-3">
              <QuoteBlock />
              <CreateTogether onContact={onContact} />
            </div>
          </Reveal>
        </div>
      </div>
      <Team />
    </section>
  );
}

/** Инициалы для заглушки вместо фото: «Александр Симаков» → «АС». */
const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

/**
 * Портреты команды: файл public/studio/team/<id>.webp (вертикальный, 4:5).
 */
const TEAM_PHOTOS: Record<"sokolov" | "simakov" | "shabunin", string | null> = {
  sokolov: "/studio/team/sokolov.webp",
  simakov: "/studio/team/simakov.webp",
  shabunin: "/studio/team/shabunin.webp",
};

function Team() {
  const { t } = useStudioLocale();
  return (
    // Та же сетка, что у блока «О студии» выше: слева подпись, справа портреты (на всю ширину они выходили слишком высокими).
    <div className={cn(container, "grid gap-y-6 pb-16 md:grid-cols-[minmax(0,34fr)_minmax(0,66fr)] md:gap-x-8 md:border-t md:border-[var(--st-line)] md:pb-20 md:pt-12 lg:gap-x-10")}>
      <Reveal>
        <h3 id="team-title" className="st-title !text-[38px] sm:!text-[44px] md:!text-[42px] lg:!text-[48px]">
          <LineReveal text={t.teamTitle} />
        </h3>
      </Reveal>
      {/* На телефоне — лента с прокруткой вбок от края до края экрана (три портрета в столбик слишком длинные), с md — три колонки. */}
      <ul
        aria-labelledby="team-title"
        className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-2 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:gap-5 md:overflow-visible md:px-0 md:pb-0 lg:gap-6 [&::-webkit-scrollbar]:hidden"
      >
        {t.team.map((m, i) => {
          const photo = TEAM_PHOTOS[m.id];
          return (
            <li key={m.id} className="w-[72%] shrink-0 snap-start sm:w-[46%] md:w-auto">
              <Reveal delay={0.08 * i}>
                <figure className="group">
                  <div className="relative aspect-[4/5] overflow-hidden rounded-[6px] border border-[var(--st-line)] bg-[#111]">
                    {photo && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`${BASE_PATH}${photo}`}
                        alt={m.name}
                        loading="lazy"
                        decoding="async"
                        className="absolute inset-0 h-full w-full object-cover grayscale transition-[filter,transform] duration-700 ease-out group-hover:scale-[1.03] group-hover:grayscale-0"
                      />
                    )}
                    {!photo && (
                      <span
                        aria-hidden
                        className="absolute inset-0 grid place-items-center bg-[radial-gradient(120%_90%_at_50%_0%,rgba(196,238,24,0.07),transparent_60%)]"
                      >
                        <span className="text-[64px] leading-none tracking-[0.04em] text-[rgba(244,241,236,0.18)] transition-colors duration-500 group-hover:text-[var(--st-accent-35)] lg:text-[72px]">
                          {initials(m.name)}
                        </span>
                      </span>
                    )}
                  </div>
                  <figcaption className="mt-4 md:mt-5">
                    <span className="block text-[20px] leading-[1.2] lg:text-[22px]">{m.name}</span>
                    <span className="mt-1.5 block text-[16px] text-[var(--st-muted)]">{m.role}</span>
                  </figcaption>
                </figure>
              </Reveal>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ───────────────────────────── FAQ ───────────────────────────── */

function Faq() {
  const { t, c } = useStudioLocale();
  return (
    <section id="faq" aria-labelledby="faq-title">
      <div className={cn(container, "grid items-start gap-8 py-16 md:grid-cols-[1fr_2fr] md:gap-12 md:py-20")}>
        <Reveal>
          <h2 id="faq-title" className="st-title">
            <LineReveal text={t.faqTitle} />
          </h2>
        </Reveal>
        <Reveal delay={0.1}>
          <div className="border-t border-[var(--st-line)]">
            {c.faq.map((f) => (
              <details key={f.q} className="group border-b border-[var(--st-line)]">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-4 md:py-5">
                  <span className="text-[17px] font-medium leading-[1.3] transition-colors group-hover:text-[var(--st-accent-light)] md:text-xl">
                    <VariableProximity text={f.q} />
                  </span>
                  <Plus className="st-faq-icon h-5 w-5 shrink-0 text-[var(--st-accent)] transition-transform duration-300" />
                </summary>
                <p className="max-w-[720px] pb-6 text-[16px] leading-[1.7] text-[var(--st-muted)]">
                  <VariableProximity text={f.a} />
                </p>
              </details>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ───────────────────────────── Что можем сделать вместе ───────────────────────────── */

/**
 * Крупный список того, что делает студия, через лаймовые косые черты. Каждый пункт не переносится
 * посередине: строка ломается только между пунктами.
 *
 * Анимация: при входе в экран пункты по очереди выплывают снизу из размытия; пока блок на экране,
 * раз в полторы секунды случайный пункт мягко загорается лаймом. При «уменьшить движение» — статично.
 */
function BuildTogether() {
  const { t } = useStudioLocale();
  const reduce = useReducedMotion();
  const listRef = useRef<HTMLUListElement>(null);
  const entered = useInView(listRef, { once: true, amount: 0.25 });
  const visible = useInView(listRef, { amount: 0.1 });
  const [lit, setLit] = useState<number | null>(null);
  const items = t.buildItems;

  useEffect(() => {
    if (reduce || !visible || !entered) return;
    let last = -1;
    const id = window.setInterval(() => {
      let next = Math.floor(Math.random() * items.length);
      if (next === last) next = (next + 1) % items.length;
      last = next;
      setLit(next);
    }, 1500);
    return () => {
      window.clearInterval(id);
      setLit(null);
    };
  }, [reduce, visible, entered, items.length]);

  return (
    <section aria-labelledby="build-title" className="border-t border-[var(--st-line)]">
      <div className={cn(container, "py-16 md:py-24")}>
        <Reveal>
          <h2 id="build-title" className="st-micro text-[var(--st-muted)]">
            {t.buildTitle}
          </h2>
        </Reveal>
        <ul
          ref={listRef}
          className="m-0 mt-8 list-none p-0 text-[clamp(22px,3.7vw,58px)] font-normal leading-[1.14] tracking-[-0.03em] md:mt-12"
        >
          {items.map((item, i) => (
            <motion.li
              key={item}
              initial={reduce ? false : { opacity: 0, y: "0.45em", filter: "blur(8px)" }}
              animate={entered || reduce ? { opacity: 1, y: 0, filter: "blur(0px)" } : undefined}
              transition={{ duration: 0.7, delay: Math.min(1.4, i * 0.045), ease: EASE }}
              className="mr-[0.28em] inline-block whitespace-nowrap"
            >
              <span
                className={cn(
                  "transition-colors duration-700 hover:text-[var(--st-accent-light)] hover:duration-200",
                  lit === i && "text-[var(--st-accent)]",
                )}
              >
                {item}
              </span>
              {i < items.length - 1 ? <span aria-hidden className="text-[var(--st-accent)]">&nbsp;/</span> : null}
            </motion.li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ───────────────────────────── Контакты ───────────────────────────── */

/** Отмеченные необязательные галочки формы: рассылка, NDA, можно позвонить. */
type ContactOptions = { newsletter: boolean; nda: boolean; call: boolean };

function buildMailto(form: Ui["form"], topic: string, name: string, contact: string, message: string, options?: ContactOptions): string {
  const subject = form.subject(topic);
  const picked = options ? (Object.keys(form.options) as (keyof ContactOptions)[]).filter((k) => options[k]).map((k) => `✓ ${form.options[k]}`) : [];
  const body = [`${form.name}: ${name}`, `${form.contact}: ${contact}`, `${form.topic}: ${topic}`, "", message, ...(picked.length ? ["", ...picked] : [])].join("\n");
  return `mailto:${STUDIO_CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

type SendState = "idle" | "sending" | "sent" | "failed";

function Contact({ initialTopic = 0 }: { initialTopic?: number }) {
  const { t, c, locale } = useStudioLocale();
  const f = t.form;
  const [topic, setTopic] = useState(c.topics[initialTopic] ?? c.topics[0]);
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<SendState>("idle");
  const [consent, setConsent] = useState(false);
  const [options, setOptions] = useState<ContactOptions>({ newsletter: false, nda: false, call: false });
  // Скрытое поле-ловушка: человек его не видит, бот заполняет — сервер такие заявки молча отбрасывает.
  const [website, setWebsite] = useState("");
  // Когда посетитель начал заполнять форму: сервер считает заявку, отправленную быстрее 3 секунд, ботом.
  const startedAt = useRef<number | null>(null);
  const markStarted = () => {
    if (startedAt.current === null) startedAt.current = Date.now();
  };

  // Форма доезжает снизу вместе с прокруткой (у illan: `y: 14rem → 0` от «top 95%» до «top 30%»).
  const sectionRef = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const wide = useMediaQuery("(min-width: 768px)");
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start 95%", "start 30%"] });
  const formY = useTransform(scrollYProgress, [0, 1], [reduce || !wide ? 0 : 96, 0]);

  // Заявка уходит в группу Telegram через приёмник на сервере; если он недоступен — предлагаем Telegram и почту.
  /** Источник визита из рекламы (см. studio-metrika.tsx) одной строкой: «yandex / cpc / кампания / запрос». */
  const readAdSource = () => {
    try {
      const src = JSON.parse(sessionStorage.getItem(AD_SOURCE_KEY) || "null") as Record<string, string> | null;
      if (!src) return "";
      return ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "yclid"]
        .filter((k) => src[k])
        .map((k) => `${k.replace("utm_", "")}=${src[k]}`)
        .join(" · ");
    } catch {
      return "";
    }
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (state === "sending") return;
    if (!name.trim()) return setError(f.errName);
    if (!contact.trim()) return setError(f.errContact);
    if (message.trim().length < 10) return setError(f.errMessage);
    if (!consent) return setError(f.errConsent);
    setError(null);
    if (!STUDIO_LEAD_URL) {
      window.location.href = buildMailto(f, topic, name.trim(), contact.trim(), message.trim(), options);
      return;
    }
    setState("sending");
    try {
      const res = await fetch(STUDIO_LEAD_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          contact: contact.trim(),
          topic,
          message: message.trim(),
          lang: locale,
          page: window.location.href,
          source: readAdSource(),
          consent,
          ...options,
          website,
          elapsed: startedAt.current === null ? undefined : Date.now() - startedAt.current,
        }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; goal?: boolean; error?: string } | null;
      const ok = res.ok && data?.ok;
      // Сервер отклонил мусор (9999999999, test@test.ru, «asd»): просим поправить поле, цель не отправляем.
      const fieldError = { name: f.errName, contact: f.errContactBad, message: f.errMessage }[data?.error ?? ""];
      if (!ok && fieldError) {
        setError(fieldError);
        setState("idle");
        return;
      }
      // Цель «lead» в Яндекс Метрике (если счётчик подключён, см. studio-metrika.tsx). Директ платит за эту цель,
      // поэтому её нет, когда сервер не засчитал заявку (goal: false — бот попал в ловушку).
      const ym = (window as { ym?: unknown }).ym;
      if (ok && data?.goal !== false && STUDIO_METRIKA_ID && typeof ym === "function") {
        try {
          ym(STUDIO_METRIKA_ID, "reachGoal", "lead");
        } catch {
          /* счётчик недоступен — заявка всё равно ушла */
        }
      }
      setState(ok ? "sent" : "failed");
    } catch {
      setState("failed");
    }
  };

  const reset = () => {
    setName("");
    setContact("");
    setMessage("");
    setOptions({ newsletter: false, nda: false, call: false });
    startedAt.current = null;
    setState("idle");
  };

  return (
    <section ref={sectionRef} id="contact" aria-labelledby="contact-title" className="border-t border-[var(--st-line)]">
      <div className={cn(container, "grid gap-12 py-16 md:grid-cols-2 md:py-24")}>
        {/* Левая колонка (заголовок и контакты) остаётся на месте, пока форма справа прокручивается. */}
        <div className="md:sticky md:top-[120px] md:self-start">
        <Reveal>
          <p className="st-micro text-[var(--st-accent)]">{f.label}</p>
          <h2 id="contact-title" className="mt-4 text-[48px] font-normal leading-[0.95] tracking-[-0.04em] md:text-[88px]">
            <LineReveal text={f.head[0]} />
            <br />
            <DrawnCircle delay={0.6}>
              <span className="st-sheen">{f.head[1]}</span>
            </DrawnCircle>
          </h2>
          <p className="mt-6 max-w-[380px] text-base leading-[1.6] text-[var(--st-text-72)]">
            <VariableProximity text={f.text} />
          </p>
          <div className="mt-10 flex flex-col gap-3">
            <a href={STUDIO_CONTACT_TG} target="_blank" rel="noopener noreferrer" className="st-ul inline-flex w-fit items-center gap-3 text-[16px] hover:text-[var(--st-accent-light)]">
              <Send className="h-5 w-5 text-[var(--st-accent)]" /> Telegram
            </a>
            <a href={`mailto:${STUDIO_CONTACT_EMAIL}`} className="st-ul inline-flex w-fit items-center gap-3 text-[16px] hover:text-[var(--st-accent-light)]">
              <Mail className="h-5 w-5 text-[var(--st-accent)]" /> {STUDIO_CONTACT_EMAIL}
            </a>
          </div>
        </Reveal>
        </div>

        <motion.div style={{ y: formY }}>
          {state === "sent" ? (
            <div role="status" className="flex min-h-[420px] flex-col items-start justify-center gap-5 rounded border border-[var(--st-accent-45)] bg-[var(--st-surface)] p-6 md:p-10">
              <span className="grid h-14 w-14 place-items-center rounded-full bg-[var(--st-accent)] text-[var(--st-bg)]">
                <Check className="h-6 w-6" />
              </span>
              <h3 className="text-[32px] font-normal leading-[1.1] tracking-[-0.02em] md:text-[40px]">{f.sentTitle}</h3>
              <p className="max-w-[40ch] text-[16px] leading-[1.6] text-[var(--st-text-72)]">{f.sentText}</p>
              <button type="button" onClick={reset} className="st-ul mt-2 text-[16px] underline underline-offset-4 hover:text-[var(--st-accent-light)]">
                {f.sendAnother}
              </button>
            </div>
          ) : (
          <form onSubmit={onSubmit} onFocus={markStarted} noValidate aria-busy={state === "sending"} className="ym-disable-keys rounded border border-[var(--st-line)] bg-[var(--st-surface)] p-6 md:p-10">
            <fieldset>
              <legend className="st-micro mb-4 text-[var(--st-muted)]">{f.need}</legend>
              <div className="flex flex-wrap gap-2">
                {c.topics.map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={topic === item}
                    onClick={() => setTopic(item)}
                    className={cn(
                      "rounded-full border px-4 py-2 text-[16px] transition-colors",
                      topic === item
                        ? "border-[var(--st-accent)] bg-[var(--st-accent)] text-[var(--st-bg)]"
                        : "border-[var(--st-line)] text-[var(--st-muted)] hover:border-[var(--st-accent-45)] hover:text-[var(--st-text)]",
                    )}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="mt-6 grid gap-2">
              <label className="sr-only" htmlFor="st-name">{f.name}</label>
              <input id="st-name" className="st-input" placeholder={f.namePlaceholder} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={120} />
              <label className="sr-only" htmlFor="st-contact">{f.contactPlaceholder}</label>
              <input id="st-contact" className="st-input" placeholder={f.contactPlaceholder} value={contact} onChange={(e) => setContact(e.target.value)} maxLength={160} />
              <label className="sr-only" htmlFor="st-message">{f.message}</label>
              <textarea id="st-message" className="st-input min-h-28 resize-y" placeholder={f.messagePlaceholder} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={4000} />
              <input
                aria-hidden
                tabIndex={-1}
                autoComplete="off"
                name="website"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                className="absolute -left-[9999px] h-px w-px opacity-0"
              />
            </div>
            <div className="mt-6 grid gap-4">
              <label className="st-check">
                <input type="checkbox" checked={consent} onChange={(e) => {
                    setConsent(e.target.checked);
                    if (e.target.checked && error === f.errConsent) setError(null);
                  }} required aria-required="true" />
                <span>
                  {f.consent[0]}{" "}
                  <a href={STUDIO_CONSENT_URL} target="_blank" rel="noopener noreferrer" className="text-[var(--st-text)] underline underline-offset-4 hover:text-[var(--st-accent-light)]">
                    {f.consent[1]}
                  </a>
                  {f.consent[2]} <span aria-hidden className="text-[var(--st-accent)]">*</span>
                </span>
              </label>
              {(Object.keys(f.options) as (keyof ContactOptions)[]).map((key) => (
                <label key={key} className="st-check">
                  <input type="checkbox" checked={options[key]} onChange={(e) => setOptions((o) => ({ ...o, [key]: e.target.checked }))} />
                  <span>
                    {f.options[key]}
                    {key === "newsletter" ? (
                      <>
                        {" ("}
                        <a href={STUDIO_MARKETING_URL} target="_blank" rel="noopener noreferrer" className="text-[var(--st-text)] underline underline-offset-4 hover:text-[var(--st-accent-light)]">
                          {f.newsletterTerms}
                        </a>
                        {")"}
                      </>
                    ) : null}
                  </span>
                </label>
              ))}
            </div>
            <p className="mt-4 text-[14px] leading-[1.5] text-[var(--st-muted)]">
              {f.policyNote[0]}{" "}
              <a href={STUDIO_PRIVACY_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-[var(--st-text)]">
                {f.policyNote[1]}
              </a>
            </p>
            {error ? (
              <p role="alert" className="mt-4 text-[16px] text-[#ff7b6b]">
                {error}
              </p>
            ) : null}
            {state === "failed" ? (
              <div role="alert" className="mt-4 grid gap-3 text-[16px] leading-[1.55]">
                <p className="text-[#ff7b6b]">{f.failText}</p>
                <div className="flex flex-wrap gap-x-6 gap-y-2">
                  <a href={STUDIO_CONTACT_TG} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 underline underline-offset-4 hover:text-[var(--st-accent-light)]">
                    <Send className="h-4 w-4 text-[var(--st-accent)]" /> Telegram
                  </a>
                  <a href={buildMailto(f, topic, name.trim(), contact.trim(), message.trim(), options)} className="inline-flex items-center gap-2 underline underline-offset-4 hover:text-[var(--st-accent-light)]">
                    <Mail className="h-4 w-4 text-[var(--st-accent)]" /> {f.failMail}
                  </a>
                </div>
              </div>
            ) : null}
            <MagneticButton strength={6}>
              <button
                type="submit"
                disabled={state === "sending"}
                className="group mt-8 inline-flex items-center gap-4 rounded-full bg-[var(--st-accent)] py-2 pl-7 pr-2 text-[16px] font-semibold text-[var(--st-bg)] transition-transform hover:-translate-y-0.5 disabled:cursor-wait disabled:opacity-70"
              >
                {state === "sending" ? f.sending : f.send}
                <span className="grid h-10 w-10 place-items-center rounded-full bg-[var(--st-bg)] text-[var(--st-accent)] transition-transform group-hover:translate-x-1">
                  <ArrowRight className="h-4 w-4" />
                </span>
              </button>
            </MagneticButton>
          </form>
          )}
        </motion.div>
      </div>
    </section>
  );
}

/* ───────────────────────────── Плавающая кнопка и подвал ───────────────────────────── */

function FloatingCta({ onContact }: { onContact: () => void }) {
  const { t } = useStudioLocale();
  const reduce = useReducedMotion();
  const [visible, setVisible] = useState(false);
  // Над светлым блоком кнопка становится тёмной — так она заметнее на белом.
  const [onLight, setOnLight] = useState(false);

  useEffect(() => {
    let frame = 0;
    let lastY = window.scrollY;
    // На телефоне кнопка стоит по центру поверх текста: прячем её, пока читают (листают вниз),
    // и возвращаем при прокрутке вверх — жест «ищу, куда нажать».
    let readingDown = false;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      const dy = y - lastY;
      if (Math.abs(dy) > 6) {
        readingDown = dy > 0 && window.innerWidth < 768;
        lastY = y;
      }
      const contact = document.getElementById("contact");
      const contactTop = contact ? contact.getBoundingClientRect().top + y : Infinity;
      setVisible(!readingDown && y > window.innerHeight * 0.6 && y + window.innerHeight < contactTop + 160);
      const ctaY = window.innerHeight - 48;
      setOnLight(
        Array.from(document.querySelectorAll(".st-light")).some((el) => {
          const r = el.getBoundingClientRect();
          return r.top < ctaY && r.bottom > ctaY;
        }),
      );
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <AnimatePresence>
      {visible ? (
        <motion.div
          key="floating-cta"
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 80 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: 80 }}
          transition={{ duration: 0.5, ease: EASE }}
          className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+20px)] z-[45] flex justify-center md:justify-end md:pr-8 lg:pr-12"
        >
          <button
            type="button"
            onClick={onContact}
            className={cn(
              "st-beat-host pointer-events-auto inline-flex h-[52px] items-center gap-2.5 rounded-full pl-6 pr-2 text-[16px] font-semibold tracking-[-0.01em] shadow-[0_12px_40px_rgba(0,0,0,0.55),0_0_0_1px_var(--st-accent-35)] transition-[transform,box-shadow,background-color,color] duration-300 hover:-translate-y-0.5 hover:shadow-[0_16px_48px_rgba(0,0,0,0.6),0_0_24px_var(--st-accent-35)] md:h-14 md:pl-7 md:text-base",
              onLight ? "bg-[var(--st-bg)] text-[var(--st-accent)]" : "bg-[var(--st-accent)] text-[var(--st-bg)]",
            )}
          >
            <VariableProximity text={t.orderProject} />
            <span
              aria-hidden
              className={cn(
                "grid h-9 w-9 place-items-center rounded-full transition-colors duration-300 md:h-10 md:w-10",
                onLight ? "bg-[var(--st-accent)] text-[var(--st-bg)]" : "bg-[var(--st-bg)] text-[var(--st-accent)]",
              )}
            >
              <Heart className="st-beat h-[18px] w-[18px] fill-current" />
            </span>
          </button>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

/**
 * Город посетителя в предложном падеже («в Москве») по ответу нашего сервера (см. studio-geo.ts) или null,
 * пока ответа нет или город не из списка. Ответ запоминается на время сессии, чтобы не спрашивать сервер
 * на каждой странице.
 */
function useGeoInCity(): string | null {
  const [inCity, setInCity] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const apply = (city: string) => {
      const phrase = city ? GEO_CITY_IN[geoCityKey(city)] : undefined;
      if (phrase && !cancelled) setInCity(phrase);
    };
    let cached: string | null = null;
    try {
      cached = sessionStorage.getItem("lmm-geo-city");
    } catch {
      /* хранилище недоступно — просто спросим сервер */
    }
    if (cached !== null) {
      apply(cached);
      return () => {
        cancelled = true;
      };
    }
    fetch(STUDIO_GEO_URL)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { city?: string } | null) => {
        const city = d?.city ?? "";
        try {
          sessionStorage.setItem("lmm-geo-city", city);
        } catch {
          /* не страшно */
        }
        apply(city);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return inCity;
}

/** «Сайты в …» в подвале: город посетителя или город по умолчанию; ведёт на страницу «Разработка сайтов». */
function GeoCityLink({ className }: { className: string }) {
  const page = STUDIO_CITIES[0];
  const inCity = useGeoInCity() ?? page.inCity;
  return (
    <a href={`${BASE_PATH}/${page.slug}/`} className={className}>
      Сайты {inCity}
    </a>
  );
}

function StudioFooter() {
  const { t, locale } = useStudioLocale();
  // Нижняя строка подвала — намеренно мельче остального сайта (исключение из минимума 16px): служебные подписи.
  // «!» нужен, потому что размер и разрядку задаёт и сам .st-micro, а его стили подключаются позже Tailwind.
  const micro = "st-micro !text-[12px] !tracking-[0.2em] text-[var(--st-muted)]";
  // Невидимый вертикальный отступ увеличивает зону нажатия на телефоне до ~42 px, не сдвигая вёрстку.
  const link = cn(micro, "-my-3 inline-block py-3 transition-colors hover:text-[var(--st-text)]");
  return (
    <footer className="border-t border-[var(--st-line)]">
      <div className={cn(container, "pt-14 md:pt-20")}>
        <FooterMark />
      </div>
      {/* Две строки: слева слоган, справа разделы одной строкой; ниже — копирайт и политика. */}
      <div className={cn(container, "grid gap-8 pb-8 pt-10 md:grid-cols-[auto_1fr] md:items-end md:gap-12 md:pt-12")}>
        {/* Знак здесь не повторяем: прямо над этой строкой стоит большой вордмарк. */}
        <p className={micro}>{t.footerTagline}</p>
        <nav aria-label={t.linksAria} className="flex flex-wrap gap-x-8 gap-y-3 md:justify-end">
          <a href={`${BASE_PATH}${servicesPath(locale)}`} className={link}>{SERVICES[locale].nav}</a>
          <a href={`${BASE_PATH}${pricingPath(locale)}`} className={link}>{PRICING[locale].nav}</a>
          {locale === "ru" ? <GeoCityLink className={link} /> : null}
          {locale === "ru" ? <a href={`${BASE_PATH}${BLOG_PATH}`} className={link}>Блог</a> : null}
          <a href={STUDIO_PLATFORM_URL} target="_blank" rel="noopener noreferrer" className={link}>{t.platform}</a>
          <a href={STUDIO_CONTACT_TG} target="_blank" rel="noopener noreferrer" className={link}>Telegram</a>
        </nav>
      </div>
      {/* Аккредитация Минцифры (как в подвале lemnity.ru) и ARDA. */}
      <div className={cn(container, "flex flex-wrap items-center justify-between gap-x-10 gap-y-6 border-t border-[var(--st-line)] py-7")}>
        <div className="flex items-center gap-4">
          <span className="text-[14px] leading-snug text-[var(--st-muted)]">
            {t.accreditation[0]}
            <br />
            {t.accreditation[1]}
          </span>
          <span aria-hidden className="h-10 w-px bg-[var(--st-line)]" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${BASE_PATH}/studio/badges/mincifry.svg`} alt={t.mincifryAlt} width={152} height={32} loading="lazy" className="h-8 w-auto opacity-80" />
        </div>
        <a
          href="https://arda.digital"
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t.ardaAlt}
          className="opacity-60 transition-opacity hover:opacity-100"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${BASE_PATH}/studio/badges/arda.png`} alt="" width={501} height={174} loading="lazy" className="h-7 w-auto" />
        </a>
      </div>
      <div className={cn(container, "flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-t border-[var(--st-line)] py-6")}>
        <span className={micro}>
          © {new Date().getFullYear()} {t.heroSide.since}
        </span>
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          {/* Город в «Сайты в …» определяется по базе DB-IP Lite (CC BY 4.0): ссылка на источник есть в разметке,
              но на экране не показывается. */}
          {locale === "ru" ? (
            <a href="https://db-ip.com" target="_blank" rel="noopener noreferrer" className="sr-only" tabIndex={-1}>
              IP Geolocation by DB-IP
            </a>
          ) : null}
          {/* Политика — прямой ссылкой на каждой странице (ч. 2 ст. 18.1 152-ФЗ), остальные документы — на /legal/. */}
          <a href={STUDIO_PRIVACY_URL} className={link}>{t.privacy}</a>
          <a href={STUDIO_LEGAL_URL} className={link}>{t.documents}</a>
          <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_COOKIE_SETTINGS))} className={link}>
            {t.cookieSettings}
          </button>
        </div>
      </div>
    </footer>
  );
}

/* ───────────────────────────── Страница «Работы» ───────────────────────────── */

type WorkFilter = "all" | "site" | "ui" | "app" | "brand" | "game";
const WORK_FILTERS: readonly WorkFilter[] = ["all", "site", "ui", "app", "brand", "game"];

/** Карточка проекта на странице работ: ведёт на кейс (русская версия) или на сайт проекта. */
function WorksProjectCard({ project, wide }: { project: StudioProject; wide?: boolean }) {
  const { t, locale } = useStudioLocale();
  const study = locale === "ru" ? caseByProject(project.id) : undefined;
  const href = study ? `${BASE_PATH}/cases/${study.slug}/` : !project.soon ? project.url : "";
  const Card = href ? "a" : "div";
  const external = !study && !!href;
  const badge = study ? t.works.caseBadge : project.game ? t.gameBadge : project.flagship ? t.ourProduct : null;
  return (
    <Card
      {...(href ? { href, ...(external ? { target: "_blank", rel: "noopener noreferrer" } : {}) } : {})}
      data-cursor={study ? t.works.caseBadge : href ? t.cursorView : project.game ? t.gameBadge : t.soon}
      className="st-cell group flex h-full flex-col overflow-hidden rounded-xl border border-[var(--st-line)] bg-[var(--st-surface)]"
    >
      {/* Широкая карточка (Lemnity на две колонки) — пропорции ближе к кадру исходника, чтобы он не размывался. */}
      <div className={cn("relative overflow-hidden border-b border-[var(--st-line)]", wide ? "aspect-[4/3] sm:aspect-[2.16/1]" : "aspect-[4/3]", project.contain && "bg-[#0d0d0d]")}>
        {project.contain ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={project.image} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-contain p-[8%] transition-transform duration-700 group-hover:scale-[1.04]" />
        ) : (
          <div className="absolute inset-0 transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]">
            <ProjectImage project={project} />
          </div>
        )}
        {badge ? (
          <span className="st-micro absolute left-3 top-3 rounded-full bg-[rgba(3,3,3,0.72)] px-3 py-1.5 text-[var(--st-accent)] backdrop-blur-md">{badge}</span>
        ) : null}
      </div>
      <div className="flex flex-col gap-1.5 p-5">
        <h3 className="text-[22px] font-normal leading-[1.15] tracking-[-0.02em] transition-colors group-hover:text-[var(--st-accent-light)]">{project.title}</h3>
        <p className="text-[16px] leading-[1.5] text-[var(--st-text-72)]">{project.description}</p>
        <p className="text-[16px] text-[var(--st-muted)]">{project.tags.map((tag) => `#${tag}`).join("  ")}</p>
      </div>
    </Card>
  );
}

/** Всё портфолио: проекты (с кейсами) и работы галереи в одной сетке, с фильтрами по типу. */
function WorksBody() {
  const { t, c, locale } = useStudioLocale();
  const [filter, setFilter] = useState<WorkFilter>("all");
  const [active, setActive] = useState<number | null>(null);
  const close = useCallback(() => setActive(null), []);

  // Проекты — сеткой в 4 колонки, Lemnity на две: семь проектов ложатся в две ровные строки.
  const projectKind = (p: StudioProject): WorkFilter => (p.game ? "game" : p.flagship ? "app" : "site");
  const projects = c.projects.filter((p) => filter === "all" || projectKind(p) === filter);
  const works = c.works.map((w, i) => ({ w, i })).filter(({ w }) => filter === "all" || w.kind === filter);
  const count = (f: WorkFilter) =>
    f === "all" ? c.projects.length + c.works.length : c.projects.filter((p) => projectKind(p) === f).length + c.works.filter((w) => w.kind === f).length;

  return (
    <main>
      <section className={cn(container, "pb-10 pt-[120px] md:pt-[160px]")}>
        <Reveal>
          <a href={`${BASE_PATH}${LOCALE_PATH[locale]}`} className="st-micro st-ul inline-flex items-center gap-2 text-[var(--st-muted)] hover:text-[var(--st-text)]">
            <ArrowLeft className="h-4 w-4" /> {t.works.back}
          </a>
        </Reveal>
        <Reveal>
          <h1 className="mt-10 text-[clamp(56px,9vw,150px)] font-normal leading-[0.92] tracking-[-0.045em]">{t.works.title}</h1>
          <p className="mt-6 max-w-[48ch] text-[18px] leading-[1.55] text-[var(--st-text-72)] md:text-[20px]">{t.works.text}</p>
        </Reveal>
        <Reveal delay={0.1}>
          <div role="group" aria-label={t.works.title} className="mt-10 flex flex-wrap gap-2">
            {WORK_FILTERS.map((f) => {
              const n = count(f);
              if (!n) return null;
              return (
                <button
                  key={f}
                  type="button"
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full border px-5 py-2.5 text-[16px] transition-colors",
                    filter === f
                      ? "border-[var(--st-accent)] bg-[var(--st-accent)] text-[var(--st-bg)]"
                      : "border-[var(--st-line)] text-[var(--st-muted)] hover:border-[var(--st-accent-45)] hover:text-[var(--st-text)]",
                  )}
                >
                  {t.works.filters[f]}
                  <span className={cn("text-[14px] tabular-nums", filter === f ? "opacity-70" : "opacity-60")}>{n}</span>
                </button>
              );
            })}
          </div>
        </Reveal>
      </section>

      <div className={cn(container, "pb-20 md:pb-28")}>
        <motion.div key={filter} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
          {projects.length ? (
            <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-4">
              {projects.map((p) => (
                <li key={p.id} className={cn(p.flagship && filter === "all" && "sm:col-span-2")}>
                  <WorksProjectCard project={p} wide={p.flagship && filter === "all"} />
                </li>
              ))}
            </ul>
          ) : null}
          {works.length ? (
            <ul className={cn("m-0 list-none columns-2 gap-3 p-0 md:columns-3 md:gap-4 [&>li]:mb-3 md:[&>li]:mb-4", projects.length && "mt-4")}>
              {works.map(({ w, i }) => (
                <li key={w.src} className="break-inside-avoid">
                  <button
                    type="button"
                    onClick={() => setActive(i)}
                    aria-label={t.openWork(w.alt)}
                    aria-haspopup="dialog"
                    data-cursor={t.cursorOpen}
                    className="st-cell group relative block w-full overflow-hidden rounded-xl border border-[var(--st-line)] bg-[var(--st-surface)] text-left"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={w.src} alt={w.alt} width={w.width} height={w.height} loading="lazy" decoding="async" className="block h-auto w-full transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]" />
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[rgba(3,3,3,0.85)] to-transparent px-4 pb-3 pt-10 text-[16px] leading-[1.3] opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100">
                      {w.alt}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </motion.div>
      </div>
      <Lightbox index={active} onClose={close} onChange={setActive} />
      <Contact />
    </main>
  );
}

/** Страница «Работы» (/works/, /en/works/, /tj/works/). */
export function StudioWorksPage({ locale = "ru" }: { locale?: Locale }) {
  // «Заказать проект» открывает окно с формой брифа (studio-brief.tsx); короткая форма остаётся в блоке «Контакты».
  const goContact = useCallback(() => openBrief(), []);
  return (
    <StudioLocaleProvider locale={locale}>
      <StudioShell>
        <SmoothWheel />
        <ScrollProgress />
        <StudioHeader onContact={goContact} home={`${BASE_PATH}${LOCALE_PATH[locale]}`} page="works/" />
        <WorksBody />
        <StudioFooter />
        <GrainOverlay />
        <CustomCursor />
      </StudioShell>
    </StudioLocaleProvider>
  );
}

/* ───────────────────────────── Кейс проекта ───────────────────────────── */

/** Скриншот в рамке «окна браузера»: точки и адрес сверху. */
function BrowserShot({ src, url, alt, priority }: { src: string; url?: string; alt: string; priority?: boolean }) {
  return (
    <figure className="m-0 overflow-hidden rounded-xl border border-[var(--st-line)] bg-[var(--st-surface)] shadow-[0_40px_90px_-50px_rgba(0,0,0,0.9)]">
      <div className="flex items-center gap-3 border-b border-[var(--st-line)] px-4 py-3">
        <span aria-hidden className="flex gap-1.5">
          <i className="h-2.5 w-2.5 rounded-full bg-[rgba(255,255,255,0.14)]" />
          <i className="h-2.5 w-2.5 rounded-full bg-[rgba(255,255,255,0.14)]" />
          <i className="h-2.5 w-2.5 rounded-full bg-[rgba(255,255,255,0.14)]" />
        </span>
        {url ? <span className="truncate text-[14px] text-[var(--st-muted)]">{url.replace(/^https?:\/\//, "").replace(/[?#].*$/, "").replace(/\/$/, "")}</span> : null}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} width={1440} height={900} loading={priority ? "eager" : "lazy"} decoding="async" className="block h-auto w-full" />
    </figure>
  );
}

function CaseSection({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Reveal>
      <section className="grid gap-6 border-t border-[var(--st-line)] py-12 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-12 md:py-16">
        <h2 className="st-micro text-[var(--st-muted)]">{label}</h2>
        <div className="min-w-0">{children}</div>
      </section>
    </Reveal>
  );
}

function CaseBody({ study, onContact }: { study: StudioCase; onContact: () => void }) {
  const index = STUDIO_CASES.indexOf(study);
  const next = STUDIO_CASES[(index + 1) % STUDIO_CASES.length];
  return (
    <main>
      <section className={cn(container, "pb-12 pt-[120px] md:pb-16 md:pt-[160px]")}>
        <Reveal>
          <a href={`${BASE_PATH}/#work`} className="st-micro st-ul inline-flex items-center gap-2 text-[var(--st-muted)] hover:text-[var(--st-text)]">
            <ArrowLeft className="h-4 w-4" /> Все проекты
          </a>
        </Reveal>
        <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-end">
          <Reveal>
            <p className="st-micro text-[var(--st-accent)]">Кейс · {String(index + 1).padStart(2, "0")}</p>
            <h1 className="mt-5 text-[clamp(44px,7vw,112px)] font-normal leading-[0.95] tracking-[-0.04em]">{study.title}</h1>
            <p className="mt-6 max-w-[44ch] text-[18px] leading-[1.55] text-[var(--st-text-72)] md:text-[20px]">{study.lead}</p>
          </Reveal>
          <Reveal delay={0.1}>
            <dl className="m-0 grid gap-5 border-l border-[var(--st-line)] pl-6 text-[16px]">
              <div>
                <dt className="st-micro text-[var(--st-muted)]">Клиент</dt>
                <dd className="m-0 mt-1.5">{study.client}</dd>
              </div>
              <div>
                <dt className="st-micro text-[var(--st-muted)]">Сфера</dt>
                <dd className="m-0 mt-1.5">{study.industry}</dd>
              </div>
              <div>
                <dt className="st-micro text-[var(--st-muted)]">Что сделали</dt>
                <dd className="m-0 mt-1.5">{study.services.join(" · ")}</dd>
              </div>
              {study.status ? (
                <div>
                  <dt className="st-micro text-[var(--st-muted)]">Статус</dt>
                  <dd className="m-0 mt-1.5 inline-flex items-center gap-2 text-[var(--st-accent)]">
                    <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--st-accent)]" />
                    {study.status}
                  </dd>
                </div>
              ) : null}
              {study.url ? (
                <a
                  href={study.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group mt-1 inline-flex w-fit items-center gap-3 rounded-full border border-[var(--st-accent)] px-6 py-3 transition-colors hover:bg-[rgba(196,238,24,0.1)]"
                >
                  {study.urlLabel ?? "Открыть сайт"}
                  <ArrowRight className="h-4 w-4 -rotate-45 transition-transform group-hover:rotate-0" />
                </a>
              ) : null}
            </dl>
          </Reveal>
        </div>
      </section>

      <div className={container}>
        <Reveal>
          <BrowserShot src={study.shots.hero} url={study.url} alt={`${study.title}: первый экран сайта`} priority />
        </Reveal>

        <Reveal>
          <dl className="m-0 grid gap-px overflow-hidden rounded-xl border border-[var(--st-line)] bg-[var(--st-line)] py-0 sm:grid-cols-3 my-12 md:my-16">
            {study.facts.map((f) => (
              <div key={f.label} className="bg-[var(--st-bg)] p-6 md:p-8">
                <dt className="sr-only">{f.label}</dt>
                <dd className="m-0">
                  <span className="block text-[36px] font-normal leading-none tracking-[-0.03em] text-[var(--st-accent)] md:text-[44px]">{f.value}</span>
                  <span className="mt-3 block text-[16px] text-[var(--st-text-72)]">{f.label}</span>
                </dd>
              </div>
            ))}
          </dl>
        </Reveal>

        <CaseSection label="О клиенте">
          <p className="max-w-[60ch] text-[18px] leading-[1.6] md:text-[20px]">{study.about}</p>
        </CaseSection>
        <CaseSection label="Задача">
          <p className="max-w-[60ch] text-[18px] leading-[1.6] md:text-[20px]">{study.task}</p>
        </CaseSection>
        <CaseSection label="Что сделали">
          <ol className="m-0 grid list-none gap-0 p-0">
            {study.solution.map((item, i) => (
              <li key={item} className="grid grid-cols-[48px_minmax(0,1fr)] gap-4 border-b border-[var(--st-line)] py-4 last:border-b-0 md:py-5">
                <span className="text-[16px] tracking-[0.12em] text-[var(--st-accent)]">{String(i + 1).padStart(2, "0")}</span>
                <span className="text-[17px] leading-[1.55] md:text-[18px]">{item}</span>
              </li>
            ))}
          </ol>
        </CaseSection>

        <Reveal>
          <div className="grid gap-4 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.42fr)] md:items-start">
            {study.shots.desktop.map((src, i) => (
              <BrowserShot key={src} src={src} url={study.url} alt={`${study.title}: экран ${i + 2}`} />
            ))}
            <figure className="m-0 mx-auto w-[60%] max-w-[260px] overflow-hidden rounded-[28px] border border-[var(--st-line)] bg-[var(--st-surface)] p-2 md:w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={study.shots.mobile} alt={`${study.title}: версия для телефона`} width={390} height={844} loading="lazy" decoding="async" className="block h-auto w-full rounded-[22px]" />
            </figure>
          </div>
        </Reveal>

        <CaseSection label="Ключевые возможности">
          <div className="grid gap-3 sm:grid-cols-2">
            {study.features.map((f) => (
              <article key={f.title} className="st-cell sm:[&:last-child:nth-child(odd)]:col-span-2 rounded-xl border border-[var(--st-line)] bg-[var(--st-surface)] p-5 md:p-6">
                <h3 className="text-[20px] font-normal leading-[1.2] tracking-[-0.01em]">{f.title}</h3>
                <p className="mt-2 text-[16px] leading-[1.55] text-[var(--st-text-72)]">{f.text}</p>
              </article>
            ))}
          </div>
        </CaseSection>
        {study.details ? (
          <CaseSection label={study.details.label}>
            <p className="mb-6 max-w-[60ch] text-[18px] leading-[1.6] text-[var(--st-text-72)] md:text-[20px]">{study.details.text}</p>
            <div className="grid gap-4">
              {study.details.images.map((img, i) => (
                <figure
                  key={img.src}
                  className={`m-0 overflow-hidden rounded-xl border border-[var(--st-line)] bg-[var(--st-surface)] p-2${i > 0 ? " md:max-w-[720px]" : ""}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.src} alt={img.alt} width={img.width} height={img.height} loading="lazy" decoding="async" className="block h-auto w-full rounded-lg" />
                </figure>
              ))}
            </div>
          </CaseSection>
        ) : null}
        <CaseSection label="Технологии">
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {study.stack.map((s) => (
              <li key={s} className="rounded-full border border-[var(--st-line)] px-4 py-2 text-[16px]">
                {s}
              </li>
            ))}
          </ul>
        </CaseSection>

        <Reveal>
          <div className="grid gap-6 border-t border-[var(--st-line)] py-14 md:grid-cols-2 md:py-20">
            <button type="button" onClick={onContact} className="group text-left">
              <span className="st-micro text-[var(--st-muted)]">Похожая задача?</span>
              <span className="mt-3 flex items-center gap-4 text-[clamp(30px,4vw,56px)] leading-[1.05] tracking-[-0.03em] transition-colors group-hover:text-[var(--st-accent-light)]">
                Обсудим проект <ArrowRight className="h-8 w-8 transition-transform group-hover:translate-x-2" />
              </span>
            </button>
            <a href={`${BASE_PATH}/cases/${next.slug}/`} className="group text-left md:text-right">
              <span className="st-micro text-[var(--st-muted)]">Следующий кейс</span>
              <span className="mt-3 flex items-center gap-4 text-[clamp(30px,4vw,56px)] leading-[1.05] tracking-[-0.03em] transition-colors group-hover:text-[var(--st-accent-light)] md:justify-end">
                {next.title} <ArrowRight className="h-8 w-8 transition-transform group-hover:translate-x-2" />
              </span>
            </a>
          </div>
        </Reveal>
      </div>
      <Contact />
    </main>
  );
}

/** Страница кейса проекта (/cases/<slug>/). Шапка, контакты и подвал — те же, что на главной. */
export function StudioCasePage({ slug }: { slug: string }) {
  const study = caseBySlug(slug);
  // «Заказать проект» открывает окно с формой брифа (studio-brief.tsx); короткая форма остаётся в блоке «Контакты».
  const goContact = useCallback(() => openBrief(), []);
  if (!study) return null;
  return (
    <StudioLocaleProvider locale="ru">
      <StudioShell>
        <SmoothWheel />
        <ScrollProgress />
        <StudioHeader onContact={goContact} home={`${BASE_PATH}/`} />
        <CaseBody study={study} onContact={goContact} />
        <StudioFooter />
        <GrainOverlay />
        <CustomCursor />
      </StudioShell>
    </StudioLocaleProvider>
  );
}

/* ───────────────────────────── Промо-игра для бренда ───────────────────────────── */

function PromoBody({ onContact }: { onContact: () => void }) {
  return (
    <main>
      <section className={cn(container, "pb-12 pt-[120px] md:pb-16 md:pt-[160px]")}>
        <Reveal>
          <a href={`${BASE_PATH}/#pricing`} className="st-micro st-ul inline-flex items-center gap-2 text-[var(--st-muted)] hover:text-[var(--st-text)]">
            <ArrowLeft className="h-4 w-4" /> Все пакеты
          </a>
        </Reveal>
        <Reveal>
          <p className="st-micro mt-10 text-[var(--st-accent)]">{PROMO.label}</p>
          <h1 className="mt-5 text-[clamp(48px,8.5vw,140px)] font-normal leading-[0.92] tracking-[-0.045em]">
            {PROMO.title[0]}
            <br />
            <span className="st-sheen">{PROMO.title[1]}</span>
          </h1>
          <p className="mt-6 max-w-[48ch] text-[18px] leading-[1.55] text-[var(--st-text-72)] md:text-[20px]">{PROMO.lead}</p>
        </Reveal>
        <Reveal delay={0.1}>
          <div className="mt-10 flex flex-wrap items-center gap-6 sm:gap-8">
            <MagneticButton>
              <button
                type="button"
                onClick={onContact}
                className="group inline-flex items-center gap-4 rounded-full border border-[var(--st-accent)] px-7 py-3.5 text-[16px] font-medium transition-colors hover:border-[var(--st-accent-light)] hover:bg-[rgba(196,238,24,0.1)] md:px-9 md:py-[18px]"
              >
                {PROMO.cta}
                <ArrowRight className="h-4 w-4 transition-transform duration-[350ms] group-hover:translate-x-[5px]" />
              </button>
            </MagneticButton>
            <a href="#demo" className="st-ul text-[16px] underline decoration-[rgba(244,241,236,0.5)] underline-offset-4 transition-colors hover:text-[var(--st-accent-light)] hover:decoration-transparent">
              {PROMO.tryDemo}
            </a>
          </div>
        </Reveal>
      </section>

      <section id="demo" aria-labelledby="demo-title" className="border-t border-[var(--st-line)]">
        <div className={cn(container, "grid items-center gap-8 py-16 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] md:gap-12 md:py-20")}>
          <Reveal>
            <p className="st-micro text-[var(--st-accent)]">{PROMO.demo.label}</p>
            <h2 id="demo-title" className="st-title mt-4">{PROMO.demo.title}</h2>
            <p className="mt-6 max-w-[40ch] text-[16px] leading-[1.65] text-[var(--st-text-72)]">{PROMO.demo.text}</p>
          </Reveal>
          <Reveal delay={0.1}>
            <div className="overflow-hidden rounded border border-[var(--st-line)] bg-[var(--st-surface)]">
              <StudioGame className="h-[320px] md:h-[440px]" />
            </div>
          </Reveal>
        </div>
      </section>

      <section aria-labelledby="goals-title" className="border-t border-[var(--st-line)]">
        <div className={cn(container, "py-16 md:py-20")}>
          <Reveal>
            <h2 id="goals-title" className="st-title mb-8 md:mb-10">{PROMO.goalsTitle}</h2>
          </Reveal>
          <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 md:gap-4 lg:grid-cols-4">
            {PROMO.goals.map((g, i) => (
              <li key={g.title} className="flex">
                <Reveal delay={i * 0.06} className="flex min-w-0 flex-1">
                  <div className={cn(cardClass, "flex-1 gap-2.5")}>
                    <span aria-hidden className="text-[16px] tracking-[0.12em] text-[var(--st-accent)]">{pad(i + 1)}</span>
                    <h3 className="text-xl font-medium leading-[1.25]">{g.title}</h3>
                    <p className="text-[16px] leading-[1.6] text-[var(--st-muted)]">{g.text}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ul>
          <Reveal>
            <h3 className="mb-5 mt-14 text-[28px] font-normal leading-[1.1] tracking-[-0.02em] md:text-[34px]">{PROMO.mechanicsTitle}</h3>
            <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
              {PROMO.mechanics.map((m) => (
                <li key={m} className="rounded-full border border-[var(--st-line)] px-4 py-2 text-[16px] text-[var(--st-text-72)]">{m}</li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      <section aria-labelledby="formats-title" className="border-t border-[var(--st-line)]">
        <div className={cn(container, "py-16 md:py-20")}>
          <SectionHead id="formats-title" title={PROMO.plansTitle} text={PROMO.plansText} />
          <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2 md:gap-4">
            {PROMO.plans.map((plan, i) => (
              <li key={plan.name} className="flex">
                <Reveal delay={i * 0.08} className="flex min-w-0 flex-1">
                  <PlanCard plan={plan} accent={i === 0} onContact={onContact} />
                </Reveal>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-[16px] leading-[1.6] text-[var(--st-muted)]">{PROMO.plansNote}</p>
        </div>
      </section>

      <section aria-labelledby="occasions-title" className="border-t border-[var(--st-line)]">
        <div className={cn(container, "py-16 md:py-20")}>
          <SectionHead id="occasions-title" title={PROMO.occasionsTitle} text={PROMO.occasionsText} />
          <ul className="m-0 grid list-none border-t border-[var(--st-line)] p-0 sm:grid-cols-2 lg:grid-cols-3">
            {PROMO.occasions.map((o) => (
              <li key={o.title} className="flex items-baseline justify-between gap-6 border-b border-[var(--st-line)] py-5 sm:pr-8">
                <span className="text-[20px] leading-[1.25] md:text-[22px]">{o.title}</span>
                <span className="text-right text-[16px] text-[var(--st-muted)]">{o.text}</span>
              </li>
            ))}
          </ul>
          <Reveal>
            <h3 className="mb-6 mt-14 text-[28px] font-normal leading-[1.1] tracking-[-0.02em] md:mb-8 md:text-[34px]">{PROMO.processTitle}</h3>
          </Reveal>
          <ol className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 md:gap-4 lg:grid-cols-4">
            {PROMO.process.map((step, i) => (
              <li key={step.title} className="flex">
                <Reveal delay={i * 0.06} className="flex min-w-0 flex-1">
                  <div className={cn(cardClass, "flex-1 gap-2.5")}>
                    <span className="st-micro text-[var(--st-accent)]">{step.when}</span>
                    <h4 className="text-[17px] font-medium leading-[1.3]">{step.title}</h4>
                    <p className="text-[16px] leading-[1.6] text-[var(--st-muted)]">{step.text}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="promo-faq-title" className="border-t border-[var(--st-line)]">
        <div className={cn(container, "grid items-start gap-8 py-16 md:grid-cols-[1fr_2fr] md:gap-12 md:py-20")}>
          <Reveal>
            <h2 id="promo-faq-title" className="st-title">{PROMO.faqTitle}</h2>
          </Reveal>
          <Reveal delay={0.1}>
            <div className="border-t border-[var(--st-line)]">
              {PROMO.faq.map((f) => (
                <details key={f.q} className="group border-b border-[var(--st-line)]">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-4 md:py-5">
                    <span className="text-[17px] font-medium leading-[1.3] transition-colors group-hover:text-[var(--st-accent-light)] md:text-xl">{f.q}</span>
                    <Plus className="st-faq-icon h-5 w-5 shrink-0 text-[var(--st-accent)] transition-transform duration-300" />
                  </summary>
                  <p className="max-w-[720px] pb-6 text-[16px] leading-[1.7] text-[var(--st-muted)]">{f.a}</p>
                </details>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      <Contact initialTopic={PROMO_TOPIC} />
    </main>
  );
}

/** Страница «Промо-игра для бренда» (/promo-game/). Только на русском, как и кейсы. */
export function StudioPromoPage() {
  // «Заказать проект» открывает окно с формой брифа (studio-brief.tsx); короткая форма остаётся в блоке «Контакты».
  const goContact = useCallback(() => openBrief(), []);
  return (
    <StudioLocaleProvider locale="ru">
      <StudioShell>
        <SmoothWheel />
        <ScrollProgress />
        <StudioHeader onContact={goContact} home={`${BASE_PATH}/`} />
        <PromoBody onContact={goContact} />
        <StudioFooter />
        <GrainOverlay />
        <CustomCursor />
      </StudioShell>
    </StudioLocaleProvider>
  );
}

/* ───────────────────────────── Кейсы ───────────────────────────── */

/** Карточки кейсов со скриншотом — на страницах городов и цен (кейсы есть только на русском). */
function CasesSection({ id, title, text }: { id: string; title: string; text: string }) {
  const { t } = useStudioLocale();
  return (
    <section aria-labelledby={id} className="border-t border-[var(--st-line)]">
      <div className={cn(container, "py-16 md:py-20")}>
        <SectionHead id={id} title={title} text={text} />
        <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2">
          {STUDIO_CASES.map((study) => (
            <li key={study.slug}>
              <a href={`${BASE_PATH}/cases/${study.slug}/`} data-cursor={t.cursorView} className="st-cell group block overflow-hidden rounded border border-[var(--st-line)] bg-[var(--st-surface)]">
                <div className="aspect-[16/10] overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={study.shots.hero} alt={study.title} loading="lazy" decoding="async" className="h-full w-full object-cover object-top transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]" />
                </div>
                <div className="flex items-start justify-between gap-4 p-5 md:p-6">
                  <div>
                    <h3 className="text-xl font-medium leading-[1.25]">{study.title}</h3>
                    <p className="mt-2 text-[16px] leading-[1.6] text-[var(--st-muted)]">{study.lead}</p>
                  </div>
                  <ArrowRight className="mt-1 h-5 w-5 shrink-0 text-[var(--st-accent)] transition-transform duration-[350ms] group-hover:translate-x-[5px]" />
                </div>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const ctaClass =
  "group inline-flex items-center gap-3 rounded-full border border-[var(--st-accent)] px-5 py-2.5 text-[16px] font-medium transition-colors hover:border-[var(--st-accent-light)] hover:bg-[rgba(196,238,24,0.1)]";

/** Кейсы на русском; на других языках кейсов нет — вместо них ссылка на страницу работ. */
function CasesOrWorks({ id, title, text, worksLink }: { id: string; title: string; text: string; worksLink: string }) {
  const { locale } = useStudioLocale();
  if (locale === "ru") return <CasesSection id={id} title={title} text={text} />;
  return (
    <section aria-labelledby={id} className="border-t border-[var(--st-line)]">
      <div className={cn(container, "py-16 md:py-20")}>
        <SectionHead id={id} title={title} text={text} />
        <a href={worksPath(locale)} className={ctaClass}>
          {worksLink}
          <ArrowRight className="h-4 w-4 transition-transform duration-[350ms] group-hover:translate-x-[5px]" />
        </a>
      </div>
    </section>
  );
}

/* ───────────────────────────── Услуги ───────────────────────────── */

function ServicesBody({ onContact }: { onContact: () => void }) {
  const { locale } = useStudioLocale();
  const S = SERVICES[locale];
  return (
    <main>
      <section className={cn(container, "pb-12 pt-[120px] md:pb-16 md:pt-[160px]")}>
        <Reveal>
          <a href={`${BASE_PATH}${LOCALE_PATH[locale]}`} className="st-micro st-ul inline-flex items-center gap-2 text-[var(--st-muted)] hover:text-[var(--st-text)]">
            <ArrowLeft className="h-4 w-4" /> {S.back}
          </a>
        </Reveal>
        <Reveal>
          <p className="st-micro mt-10 text-[var(--st-accent)]">{S.label}</p>
          <h1 className="mt-5 text-[clamp(44px,7.5vw,124px)] font-normal leading-[0.95] tracking-[-0.045em]">
            {S.title[0]}
            <br />
            <span className="st-sheen">{S.title[1]}</span>
          </h1>
          <p className="mt-6 max-w-[52ch] text-[18px] leading-[1.55] text-[var(--st-text-72)] md:text-[20px]">{S.lead}</p>
        </Reveal>
        <Reveal delay={0.1}>
          <div className="mt-10 flex flex-wrap items-center gap-6 sm:gap-8">
            <MagneticButton>
              <a
                href="#choose"
                className="group inline-flex items-center gap-4 rounded-full border border-[var(--st-accent)] px-7 py-3.5 text-[16px] font-medium transition-colors hover:border-[var(--st-accent-light)] hover:bg-[rgba(196,238,24,0.1)] md:px-9 md:py-[18px]"
              >
                {S.cta}
                <ArrowRight className="h-4 w-4 transition-transform duration-[350ms] group-hover:translate-x-[5px]" />
              </a>
            </MagneticButton>
            <button
              type="button"
              onClick={onContact}
              className="st-ul text-[16px] underline decoration-[rgba(244,241,236,0.5)] underline-offset-4 transition-colors hover:text-[var(--st-accent-light)] hover:decoration-transparent"
            >
              {S.ctaSecondary}
            </button>
          </div>
          <p className="mt-10 max-w-[60ch] border-l border-[var(--st-accent-45)] pl-5 text-[16px] leading-[1.6] text-[var(--st-muted)]">{S.note}</p>
        </Reveal>
      </section>

      <section id="choose" aria-labelledby="choose-title" className="border-t border-[var(--st-line)]">
        <div className={cn(container, "py-16 md:py-20")}>
          <Reveal>
            <p className="st-micro mb-4 text-[var(--st-accent)]">[ {S.chooseLabel} ]</p>
          </Reveal>
          <SectionHead id="choose-title" title={S.chooseTitle} text={S.chooseText} />
          <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2 md:gap-4 xl:grid-cols-3">
            {S.directions.map((d, i) => (
              <li key={d.title} className="flex">
                <Reveal delay={(i % 3) * 0.06} className="flex min-w-0 flex-1">
                  <article className={cn(cardClass, "flex-1")}>
                    <div className="flex items-baseline justify-between gap-4">
                      <span aria-hidden className="st-micro text-[var(--st-accent)]">/ {pad(i + 1)}</span>
                      <h3 className="text-right text-[16px] font-medium uppercase tracking-[0.08em] text-[var(--st-text-72)]">{d.title}</h3>
                    </div>
                    <p className="text-[24px] font-normal leading-[1.2] tracking-[-0.02em] md:text-[26px]">{S.quotes[0]}{d.need}{S.quotes[1]}</p>
                    <p className="text-[16px] leading-[1.6] text-[var(--st-muted)]">{d.text}</p>
                    <ul aria-label={d.title} className="m-0 flex list-none flex-wrap gap-2 p-0">
                      {d.tags.map((tag) => (
                        <li key={tag} className="rounded-full border border-[var(--st-line)] px-3 py-1 text-[14px] text-[var(--st-text-72)]">{tag}</li>
                      ))}
                    </ul>
                    <dl className="m-0 mt-auto grid grid-cols-2 gap-4 border-t border-[var(--st-line)] pt-4">
                      <div>
                        <dt className="text-[14px] uppercase tracking-[0.12em] text-[var(--st-muted)]">{S.termLabel}</dt>
                        <dd className="m-0 mt-1 text-[16px]">{d.term}</dd>
                      </div>
                      <div>
                        <dt className="text-[14px] uppercase tracking-[0.12em] text-[var(--st-muted)]">{S.priceLabel}</dt>
                        <dd className="m-0 mt-1 text-[16px]">{d.price}</dd>
                      </div>
                    </dl>
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                      <button type="button" onClick={onContact} className={ctaClass}>
                        {S.discuss}
                        <ArrowRight className="h-4 w-4 transition-transform duration-[350ms] group-hover:translate-x-[5px]" />
                      </button>
                      {d.promo && locale === "ru" ? (
                        <a href={`${BASE_PATH}${PROMO_PATH}`} className="st-ul text-[16px] text-[var(--st-muted)] transition-colors hover:text-[var(--st-text)]">
                          {S.promoMore}
                        </a>
                      ) : null}
                    </div>
                  </article>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="change-title" className="border-t border-[var(--st-line)]">
        <div className={cn(container, "py-16 md:py-20")}>
          <SectionHead id="change-title" title={S.changeTitle} text={S.changeText} />
          <Reveal delay={0.1}>
            <table className="w-full border-collapse text-left text-[16px]">
              <thead className="hidden md:table-header-group">
                <tr className="border-b border-[var(--st-line)] text-[var(--st-muted)]">
                  {S.changeCols.map((col) => (
                    <th key={col} scope="col" className="py-4 pr-6 text-[14px] font-normal uppercase tracking-[0.12em]">{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {S.changes.map((row) => (
                  <tr key={row.area} className="grid gap-2 border-b border-[var(--st-line)] py-5 md:table-row md:py-0">
                    <th scope="row" className="text-[20px] font-normal leading-[1.25] md:w-[18%] md:py-6 md:pr-6 md:align-top md:text-[22px]">{row.area}</th>
                    <td className="leading-[1.6] text-[var(--st-muted)] md:w-[41%] md:py-6 md:pr-6 md:align-top">
                      <span className="st-micro mr-2 text-[var(--st-muted)] md:hidden">{S.changeCols[1]}:</span>
                      {row.before}
                    </td>
                    <td className="leading-[1.6] md:py-6 md:align-top">
                      <span className="st-micro mr-2 text-[var(--st-accent)] md:hidden">{S.changeCols[2]}:</span>
                      <ArrowRight aria-hidden className="mr-2 hidden h-4 w-4 -translate-y-px text-[var(--st-accent)] md:inline" />
                      {row.after}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Reveal>

          <ol className="m-0 mt-14 grid list-none gap-3 p-0 md:grid-cols-3 md:gap-4">
            {S.benefits.map((b, i) => (
              <li key={b.title} className="flex">
                <Reveal delay={i * 0.06} className="flex min-w-0 flex-1">
                  <div className={cn(cardClass, "flex-1 gap-2.5")}>
                    <span aria-hidden className="text-[16px] tracking-[0.12em] text-[var(--st-accent)]">{pad(i + 1)}</span>
                    <h3 className="text-xl font-medium leading-[1.25]">{b.title}</h3>
                    <p className="text-[16px] leading-[1.6] text-[var(--st-muted)]">{b.text}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
          <Reveal>
            <div className="mt-10 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
              <p className="max-w-[60ch] text-[18px] leading-[1.55] text-[var(--st-text-72)]">{S.planText}</p>
              <button type="button" onClick={onContact} className={cn(ctaClass, "shrink-0")}>
                {S.planCta}
                <ArrowRight className="h-4 w-4 transition-transform duration-[350ms] group-hover:translate-x-[5px]" />
              </button>
            </div>
          </Reveal>
        </div>
      </section>

      <CasesOrWorks id="services-cases-title" title={S.casesTitle} text={S.casesText} worksLink={S.worksLink} />

      <section aria-labelledby="services-prices-title" className="border-t border-[var(--st-line)]">
        <div className={cn(container, "flex flex-col gap-6 py-16 md:flex-row md:items-end md:justify-between md:py-20")}>
          <Reveal>
            <h2 id="services-prices-title" className="st-title">{S.pricesTitle}</h2>
            <p className="mt-4 max-w-[48ch] text-[16px] leading-[1.6] text-[var(--st-muted)]">{S.pricesText}</p>
          </Reveal>
          <Reveal delay={0.1}>
            <a href={`${BASE_PATH}${pricingPath(locale)}`} className={ctaClass}>
              {S.pricesCta}
              <ArrowRight className="h-4 w-4 transition-transform duration-[350ms] group-hover:translate-x-[5px]" />
            </a>
          </Reveal>
        </div>
      </section>

      <Contact />
    </main>
  );
}

/** Страница «Услуги» на языке `locale`: /services/, /en/services/, /tj/services/. */
export function StudioServicesPage({ locale = "ru" }: { locale?: Locale }) {
  // «Заказать проект» открывает окно с формой брифа (studio-brief.tsx); короткая форма остаётся в блоке «Контакты».
  const goContact = useCallback(() => openBrief(), []);
  return (
    <StudioLocaleProvider locale={locale}>
      <StudioShell>
        <SmoothWheel />
        <ScrollProgress />
        <StudioHeader onContact={goContact} home={`${BASE_PATH}${LOCALE_PATH[locale]}`} page="services/" />
        <ServicesBody onContact={goContact} />
        <StudioFooter />
        <GrainOverlay />
        <CustomCursor />
      </StudioShell>
    </StudioLocaleProvider>
  );
}

/* ───────────────────────────── Цены ───────────────────────────── */

/** Карточка пакета на странице цен: номер, цена «от», срок, обычная вилка и что входит. */
function PackageCard({ plan, index, onContact }: { plan: PricingPackage; index: number; onContact: () => void }) {
  const P = PRICING[useStudioLocale().locale];
  return (
    <article className={cn(cardClass, "flex-1", index === 0 && "border-[var(--st-accent-45)]")}>
      <span aria-hidden className="st-micro text-[var(--st-accent)]">/ {pad(index + 1)}</span>
      {/* Место под две строки названия: цены соседних карточек в ряду стоят на одной линии. */}
      <h3 className="text-xl font-medium leading-[1.25] tracking-[-0.01em] md:min-h-[2.5em] md:text-[22px]">{plan.name}</h3>
      <p className="grid gap-2">
        <span className="text-[32px] font-normal leading-none tracking-[-0.03em] md:text-[36px]">{plan.price}</span>
        <span className="text-[16px] text-[var(--st-muted)]">{plan.term}</span>
      </p>
      <p className="text-[16px] leading-[1.6] text-[var(--st-text-72)]">{plan.text}</p>
      <p className="flex items-baseline justify-between gap-4 border-y border-[var(--st-line)] py-3 text-[16px]">
        <span className="text-[var(--st-muted)]">{P.rangeLabel}</span>
        <span className="text-right">{plan.range}</span>
      </p>
      <ul aria-label={P.includedAria} className="m-0 grid list-none gap-1.5 p-0">
        {plan.items.map((d) => (
          <li key={d} className="relative pl-[18px] text-[16px] leading-normal before:absolute before:left-0 before:top-[0.6em] before:h-px before:w-2 before:bg-[var(--st-accent)]">
            {d}
          </li>
        ))}
      </ul>
      <div className="mt-auto pt-4">
        <button type="button" onClick={onContact} className={ctaClass}>
          {plan.cta}
          <ArrowRight className="h-4 w-4 transition-transform duration-[350ms] group-hover:translate-x-[5px]" />
        </button>
      </div>
    </article>
  );
}

function CompareCell({ mark, label }: { mark: CompareMark; label: string }) {
  if (mark === "yes") return <Check aria-label={label} className="mx-auto h-5 w-5 text-[var(--st-accent)]" />;
  if (mark === "request") return <span className="text-[14px] text-[var(--st-text-72)] md:text-[16px]">{label.toLowerCase()}</span>;
  return <span aria-label={label} className="text-[var(--st-muted)]">—</span>;
}

function PricingBody({ onContact }: { onContact: () => void }) {
  const { locale, c } = useStudioLocale();
  const P = PRICING[locale];
  const subTitle = "mb-6 text-[28px] font-normal leading-[1.1] tracking-[-0.02em] md:mb-8 md:text-[34px]";
  return (
    <main>
      <section className={cn(container, "pb-12 pt-[120px] md:pb-16 md:pt-[160px]")}>
        <Reveal>
          <a href={`${BASE_PATH}${LOCALE_PATH[locale]}`} className="st-micro st-ul inline-flex items-center gap-2 text-[var(--st-muted)] hover:text-[var(--st-text)]">
            <ArrowLeft className="h-4 w-4" /> {P.back}
          </a>
        </Reveal>
        <Reveal>
          <p className="st-micro mt-10 text-[var(--st-accent)]">{P.label}</p>
          <h1 className="mt-5 text-[clamp(48px,8.5vw,140px)] font-normal leading-[0.92] tracking-[-0.045em]">
            {P.title[0]}
            <br />
            <span className="st-sheen">{P.title[1]}</span>
          </h1>
          <p className="mt-6 max-w-[48ch] text-[18px] leading-[1.55] text-[var(--st-text-72)] md:text-[20px]">{P.lead}</p>
        </Reveal>
        <Reveal delay={0.1}>
          <div className="mt-10 flex flex-wrap items-center gap-6 sm:gap-8">
            <MagneticButton>
              <button
                type="button"
                onClick={onContact}
                className="group inline-flex items-center gap-4 rounded-full border border-[var(--st-accent)] px-7 py-3.5 text-[16px] font-medium transition-colors hover:border-[var(--st-accent-light)] hover:bg-[rgba(196,238,24,0.1)] md:px-9 md:py-[18px]"
              >
                {P.cta}
                <ArrowRight className="h-4 w-4 transition-transform duration-[350ms] group-hover:translate-x-[5px]" />
              </button>
            </MagneticButton>
            <a href="#packages" className="st-ul text-[16px] underline decoration-[rgba(244,241,236,0.5)] underline-offset-4 transition-colors hover:text-[var(--st-accent-light)] hover:decoration-transparent">
              {P.seePackages}
            </a>
          </div>
        </Reveal>
      </section>

      <section aria-labelledby="budgets-title" className="border-t border-[var(--st-line)]">
        <div className={cn(container, "py-16 md:py-20")}>
          <Reveal>
            <h2 id="budgets-title" className="st-micro mb-8 text-[var(--st-muted)] md:mb-10">{P.budgetsTitle}</h2>
          </Reveal>
          <ul className="m-0 grid list-none gap-8 p-0 md:grid-cols-3">
            {P.packages.map((plan, i) => (
              <li key={plan.name}>
                <Reveal delay={i * 0.06}>
                  <p className="text-[clamp(40px,5vw,72px)] font-normal leading-none tracking-[-0.04em]">{plan.price.replace(`${P.from} `, "")}</p>
                  <p className="mt-3 text-[16px] text-[var(--st-muted)]">{plan.name}</p>
                </Reveal>
              </li>
            ))}
          </ul>
          <ul className="m-0 mt-12 grid list-none border-t border-[var(--st-line)] p-0 sm:grid-cols-3">
            {P.stats.map((s) => (
              <li key={s.label} className="flex items-baseline gap-4 border-b border-[var(--st-line)] py-5 sm:pr-8">
                <span className="text-[28px] leading-none tracking-[-0.02em] text-[var(--st-accent)]">{s.value}</span>
                <span className="text-[16px] text-[var(--st-muted)]">{s.label}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="packages" aria-labelledby="packages-title" className="border-t border-[var(--st-line)]">
        <div className={cn(container, "py-16 md:py-20")}>
          <SectionHead id="packages-title" title={P.packagesTitle} text={P.packagesText} />
          <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-3 md:gap-4">
            {P.packages.map((plan, i) => (
              <li key={plan.name} className="flex">
                <Reveal delay={i * 0.06} className="flex min-w-0 flex-1">
                  <PackageCard plan={plan} index={i} onContact={onContact} />
                </Reveal>
              </li>
            ))}
          </ul>
          <Reveal>
            <div className={cn(cardClass, "mt-3 gap-5 md:mt-4 md:flex-row md:items-center md:justify-between")}>
              <div className="grid gap-2">
                <span className="st-micro text-[var(--st-accent)]">{P.care.label}</span>
                <h3 className="text-xl font-medium leading-[1.25] md:text-[22px]">{P.care.name}</h3>
                <p className="max-w-[60ch] text-[16px] leading-[1.6] text-[var(--st-muted)]">{P.care.text}</p>
              </div>
              <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
                <p className="whitespace-nowrap">
                  <span className="text-[28px] tracking-[-0.02em]">{P.care.price}</span>{" "}
                  <span className="text-[16px] text-[var(--st-muted)]">{P.care.term}</span>
                </p>
                <button type="button" onClick={onContact} className={ctaClass}>
                  {P.care.cta}
                  <ArrowRight className="h-4 w-4 transition-transform duration-[350ms] group-hover:translate-x-[5px]" />
                </button>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <section id="solutions" aria-labelledby="solutions-title" className="border-t border-[var(--st-line)]">
        <div className={cn(container, "py-16 md:py-20")}>
          <SectionHead id="solutions-title" title={P.solutions.title} text={P.solutions.text} />
          <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2 md:gap-4">
            {P.solutions.items.map((item, i) => (
              <li key={item.name} className="flex">
                <Reveal delay={i * 0.06} className="flex min-w-0 flex-1">
                  <div className={cn(cardClass, "flex-1 gap-4")}>
                    <h3 className="text-xl font-medium leading-[1.25] md:text-[22px]">{item.name}</h3>
                    <p className="text-[16px] leading-[1.6] text-[var(--st-muted)]">{item.text}</p>
                    <p className="mt-auto">
                      <span className="text-[22px] tracking-[-0.02em] md:text-[24px]">{item.price}</span>{" "}
                      <span className="whitespace-nowrap text-[16px] text-[var(--st-muted)]">· {item.term}</span>
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                      <p className="flex flex-wrap gap-x-4 gap-y-1 text-[15px] text-[var(--st-muted)]">
                        <span>{P.solutions.caseLabel}:</span>
                        {item.cases.map((slug) => {
                          const study = caseBySlug(slug);
                          if (!study) return null;
                          const href = locale === "ru" ? `${BASE_PATH}/cases/${study.slug}/` : study.url;
                          const title = c.projects.find((p) => p.id === study.projectId)?.title ?? study.title;
                          return href ? (
                            <a key={slug} href={href} className="st-ul text-[var(--st-text)] underline decoration-[rgba(244,241,236,0.4)] underline-offset-4 hover:text-[var(--st-accent-light)] hover:decoration-transparent">
                              {title}
                            </a>
                          ) : (
                            <span key={slug}>{title}</span>
                          );
                        })}
                      </p>
                      <button type="button" onClick={onContact} className={ctaClass}>
                        {P.solutions.cta}
                        <ArrowRight className="h-4 w-4 transition-transform duration-[350ms] group-hover:translate-x-[5px]" />
                      </button>
                    </div>
                  </div>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="timeline-title" className="border-t border-[var(--st-line)]">
        <div className={cn(container, "py-16 md:py-20")}>
          <SectionHead id="timeline-title" title={P.timelineTitle} text={P.timelineText} />
          <ol className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 md:gap-4 lg:grid-cols-6">
            {P.timeline.map((step, i) => (
              <li key={step.title} className="flex">
                <Reveal delay={i * 0.05} className="flex min-w-0 flex-1">
                  <div className={cn(cardClass, "flex-1 gap-2.5", !step.pay && i === P.timeline.length - 1 && "border-dashed")}>
                    <div className="flex items-center justify-between gap-3">
                      <span className="st-micro text-[var(--st-accent)]">{step.when}</span>
                      {step.pay ? (
                        <span className="rounded-full border border-[var(--st-accent-45)] px-2.5 py-0.5 text-[14px] text-[var(--st-accent)]" title={P.payLabel}>
                          {step.pay}
                        </span>
                      ) : null}
                    </div>
                    <h3 className="text-[17px] font-medium leading-[1.3]">{step.title}</h3>
                    <p className="text-[16px] leading-[1.6] text-[var(--st-muted)]">
                      <span className="sr-only">{P.timelineSee}: </span>
                      {step.see}
                    </p>
                    {step.pay ? <span className="sr-only">{`${P.payLabel} ${step.pay}`}</span> : null}
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="extras-title" className="border-t border-[var(--st-line)]">
        <div className={cn(container, "grid items-start gap-10 py-16 md:grid-cols-2 md:gap-12 md:py-20")}>
          <div>
            <Reveal>
              <h2 id="extras-title" className="st-title mb-8 md:mb-10">{P.extrasTitle}</h2>
            </Reveal>
            <ol className="m-0 grid list-none gap-6 p-0">
              {P.extrasPoints.map((x, i) => (
                <li key={x.title}>
                  <Reveal delay={i * 0.06}>
                    <div className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5">
                      <span aria-hidden className="text-[16px] tracking-[0.12em] text-[var(--st-accent)]">{pad(i + 1)}</span>
                      <h3 className="text-xl font-medium leading-[1.25]">{x.title}</h3>
                      <p className="col-start-2 text-[16px] leading-[1.6] text-[var(--st-muted)]">{x.text}</p>
                    </div>
                  </Reveal>
                </li>
              ))}
            </ol>
          </div>
          <Reveal delay={0.1}>
            <div className="rounded border border-[var(--st-line)] bg-[var(--st-surface)] p-5 md:p-7">
              <table className="w-full border-collapse text-left text-[16px]">
                <caption className="st-micro pb-5 text-left text-[var(--st-muted)]">{P.receipt.title}</caption>
                <thead>
                  <tr className="border-b border-dashed border-[var(--st-line)] text-[var(--st-muted)]">
                    <th scope="col" className="py-3 pr-4 font-normal"><span className="sr-only">{P.itemCol}</span></th>
                    <th scope="col" className="py-3 pr-4 text-right font-normal">{P.receipt.elsewhere}</th>
                    <th scope="col" className="py-3 text-right font-normal">{P.receipt.withUs}</th>
                  </tr>
                </thead>
                <tbody>
                  {P.receipt.rows.map((r) => (
                    <tr key={r.item} className="border-b border-dashed border-[var(--st-line)]">
                      <th scope="row" className="py-3 pr-4 font-normal">{r.item}</th>
                      <td className="py-3 pr-4 text-right text-[var(--st-muted)] line-through decoration-[rgba(244,241,236,0.35)]">{r.elsewhere}</td>
                      <td className="py-3 text-right text-[var(--st-accent)]">{P.receipt.included}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row" colSpan={2} className="pt-5 text-[18px] font-medium">{P.receipt.total}</th>
                    <td className="pt-5 text-right text-[28px] leading-none tracking-[-0.02em] text-[var(--st-accent)]">{P.receipt.totalValue}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Reveal>
        </div>
      </section>

      <section aria-labelledby="formats-title" className="border-t border-[var(--st-line)]">
        <div className={cn(container, "py-16 md:py-20")}>
          <SectionHead id="formats-title" title={P.formatsTitle} text={P.formatsText} />
          <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-3 md:gap-4">
            {P.formats.map((f, i) => (
              <li key={f.name} className="flex">
                <Reveal delay={i * 0.06} className="flex min-w-0 flex-1">
                  <article className={cn(cardClass, "flex-1")}>
                    <span aria-hidden className="st-micro text-[var(--st-accent)]">/ {pad(i + 1)}</span>
                    <h3 className="text-xl font-medium leading-[1.25] md:text-[22px]">{f.name}</h3>
                    <dl className="m-0 grid gap-3">
                      {(["fit", "cost", "pay", "extra"] as const).map((k) => (
                        <div key={k} className="grid gap-1 border-t border-[var(--st-line)] pt-3">
                          <dt className="text-[14px] uppercase tracking-[0.12em] text-[var(--st-muted)]">{P.formatLabels[k]}</dt>
                          <dd className="m-0 text-[16px] leading-[1.5]">{f[k]}</dd>
                        </div>
                      ))}
                    </dl>
                  </article>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="compare-title" className="border-t border-[var(--st-line)]">
        <div className={cn(container, "py-16 md:py-20")}>
          <Reveal>
            <h2 id="compare-title" className={subTitle}>{P.compareTitle}</h2>
          </Reveal>
          <Reveal delay={0.1}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[340px] border-collapse text-[16px]">
                <thead>
                  <tr className="border-b border-[var(--st-line)]">
                    <th scope="col" className="py-4 pr-4 text-left font-normal text-[var(--st-muted)]"><span className="sr-only">{P.includedAria}</span></th>
                    {P.packages.map((plan) => (
                      <th key={plan.name} scope="col" title={plan.name} className="w-[22%] px-1 py-4 text-center font-medium leading-[1.3] md:px-2">{plan.short}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {P.compareRows.map((item, r) => (
                    <tr key={item} className="border-b border-[var(--st-line)]">
                      <th scope="row" className="py-4 pr-4 text-left font-normal">{item}</th>
                      {COMPARE_MARKS[r].map((mark, i) => (
                        <td key={i} className="px-2 py-4 text-center">
                          <CompareCell mark={mark} label={P.compareLegend[mark]} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-6 max-w-[80ch] text-[16px] leading-[1.6] text-[var(--st-muted)]">{P.compareNote}</p>
          </Reveal>
        </div>
      </section>

      <CasesOrWorks id="pricing-cases-title" title={P.casesTitle} text={P.casesText} worksLink={P.worksLink} />

      <section aria-labelledby="pricing-faq-title" className="border-t border-[var(--st-line)]">
        <div className={cn(container, "grid items-start gap-8 py-16 md:grid-cols-[1fr_2fr] md:gap-12 md:py-20")}>
          <Reveal>
            <h2 id="pricing-faq-title" className="st-title">{P.faqTitle}</h2>
          </Reveal>
          <Reveal delay={0.1}>
            <div className="border-t border-[var(--st-line)]">
              {P.faq.map((f, i) => (
                <details key={f.q} className="group border-b border-[var(--st-line)]">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-4 md:py-5">
                    <span className="flex gap-4 text-[17px] font-medium leading-[1.3] transition-colors group-hover:text-[var(--st-accent-light)] md:text-xl">
                      <span aria-hidden className="text-[var(--st-accent)]">{pad(i + 1)}</span>
                      {f.q}
                    </span>
                    <Plus className="st-faq-icon h-5 w-5 shrink-0 text-[var(--st-accent)] transition-transform duration-300" />
                  </summary>
                  <p className="max-w-[720px] pb-6 text-[16px] leading-[1.7] text-[var(--st-muted)]">{f.a}</p>
                </details>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      <Contact />
    </main>
  );
}

/** Страница «Цены» на языке `locale`: /pricing/, /en/pricing/, /tj/pricing/. */
export function StudioPricingPage({ locale = "ru" }: { locale?: Locale }) {
  // «Заказать проект» открывает окно с формой брифа (studio-brief.tsx); короткая форма остаётся в блоке «Контакты».
  const goContact = useCallback(() => openBrief(), []);
  return (
    <StudioLocaleProvider locale={locale}>
      <StudioShell>
        <SmoothWheel />
        <ScrollProgress />
        <StudioHeader onContact={goContact} home={`${BASE_PATH}${LOCALE_PATH[locale]}`} page="pricing/" />
        <PricingBody onContact={goContact} />
        <StudioFooter />
        <GrainOverlay />
        <CustomCursor />
      </StudioShell>
    </StudioLocaleProvider>
  );
}

/* ───────────────────────────── Разработка сайтов в городе ───────────────────────────── */

/**
 * Тексты страницы под город посетителя: «в Тюмени» → «в Москве» в заголовке, тексте, ценах и вопросах.
 * Факты о самой студии (она в Тюмени, можно встретиться лично) для другого города заменяются на
 * «работаем удалённо», а не на чужой город. Для поисковиков в HTML остаётся город по умолчанию.
 */
function cityForVisitor(city: StudioCity, inCity: string | null): StudioCity {
  if (!inCity || inCity === city.inCity) return city;
  const swap = (text: string) => text.split(city.inCity).join(inCity);
  return {
    ...city,
    inCity,
    label: "Студия Леммус · работаем удалённо",
    title: [city.title[0], swap(city.title[1])],
    lead: swap(city.lead),
    why: city.why.map((w) =>
      w.title.includes(city.inCity)
        ? { title: "Работаем удалённо", text: "Созвоны по видео, общение в мессенджере, все материалы — в одном месте." }
        : w,
    ),
    faq: city.faq.map((f) =>
      f.a.includes("студия находится")
        ? { q: "Как работаете с клиентами из другого города?", a: "Удалённо: созваниваемся по видео, общаемся в мессенджере, показываем промежуточные версии по ходу работы. Студия находится в Тюмени." }
        : { q: swap(f.q), a: swap(f.a) },
    ),
  };
}

function CityBody({ city: base, onContact }: { city: StudioCity; onContact: () => void }) {
  const { t, c } = useStudioLocale();
  const visitorCity = useGeoInCity();
  // Нишевая страница не про город: город посетителя не подставляем.
  const city = base.niche ? base : cityForVisitor(base, visitorCity);
  const niche = base.niche;
  // Пакеты сайтов: промо-игра на этой странице не нужна. У нишевой страницы — свои пакеты.
  const plans = niche ? niche.plans : t.pricing.plans.filter((p) => !p.promo);
  return (
    <main>
      <section className={cn(container, "pb-12 pt-[120px] md:pb-16 md:pt-[160px]")}>
        <Reveal>
          <a href={`${BASE_PATH}/`} className="st-micro st-ul inline-flex items-center gap-2 text-[var(--st-muted)] hover:text-[var(--st-text)]">
            <ArrowLeft className="h-4 w-4" /> На главную
          </a>
        </Reveal>
        <Reveal>
          <p className="st-micro mt-10 text-[var(--st-accent)]">{city.label}</p>
          <h1 className="mt-5 text-[clamp(48px,8.5vw,140px)] font-normal leading-[0.92] tracking-[-0.045em]">
            {city.title[0]}
            <br />
            <span className="st-sheen">{city.title[1]}</span>
          </h1>
          <p className="mt-6 max-w-[48ch] text-[18px] leading-[1.55] text-[var(--st-text-72)] md:text-[20px]">{city.lead}</p>
        </Reveal>
        <Reveal delay={0.1}>
          <div className="mt-10 flex flex-wrap items-center gap-6 sm:gap-8">
            <MagneticButton>
              <button
                type="button"
                onClick={onContact}
                className="group inline-flex items-center gap-4 rounded-full border border-[var(--st-accent)] px-7 py-3.5 text-[16px] font-medium transition-colors hover:border-[var(--st-accent-light)] hover:bg-[rgba(196,238,24,0.1)] md:px-9 md:py-[18px]"
              >
                {niche?.cta ?? "Обсудить сайт"}
                <ArrowRight className="h-4 w-4 transition-transform duration-[350ms] group-hover:translate-x-[5px]" />
              </button>
            </MagneticButton>
            <a href="#prices" className="st-ul text-[16px] underline decoration-[rgba(244,241,236,0.5)] underline-offset-4 transition-colors hover:text-[var(--st-accent-light)] hover:decoration-transparent">
              Цены и сроки
            </a>
          </div>
        </Reveal>
      </section>

      <section aria-labelledby="kinds-title" className="border-t border-[var(--st-line)]">
        <div className={cn(container, "py-16 md:py-20")}>
          <Reveal>
            <h2 id="kinds-title" className="st-title mb-8 md:mb-10">{city.kindsTitle}</h2>
          </Reveal>
          <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 md:gap-4 lg:grid-cols-3">
            {city.kinds.map((k, i) => (
              <li key={k.title} className="flex">
                <Reveal delay={(i % 3) * 0.06} className="flex min-w-0 flex-1">
                  <div className={cn(cardClass, "flex-1 gap-2.5")}>
                    <h3 className="text-xl font-medium leading-[1.25]">{k.title}</h3>
                    <p className="text-[16px] leading-[1.6] text-[var(--st-muted)]">{k.text}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="prices" aria-labelledby="prices-title" className="border-t border-[var(--st-line)]">
        <div className={cn(container, "py-16 md:py-20")}>
          <SectionHead
            id="prices-title"
            title={niche?.pricesTitle ?? `Цены на сайты ${city.inCity}`}
            text={niche?.pricesText ?? t.pricing.text}
          />
          <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-3 md:gap-4">
            {plans.map((plan, i) => (
              <li key={plan.name} className="flex">
                <Reveal delay={i * 0.06} className="flex min-w-0 flex-1">
                  <PlanCard plan={plan} accent={i === 0} onContact={onContact} />
                </Reveal>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-[16px] leading-[1.6] text-[var(--st-muted)]">{t.pricing.note}</p>
        </div>
      </section>

      <CasesSection id="city-cases-title" title="Наши проекты" text="Сайты и сервисы, которые мы запустили для клиентов." />

      <section aria-labelledby="why-title" className="border-t border-[var(--st-line)]">
        <div className={cn(container, "py-16 md:py-20")}>
          <Reveal>
            <h2 id="why-title" className="st-title mb-8 md:mb-10">{city.whyTitle}</h2>
          </Reveal>
          <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 md:gap-4 lg:grid-cols-4">
            {city.why.map((w, i) => (
              <li key={w.title} className="flex">
                <Reveal delay={i * 0.06} className="flex min-w-0 flex-1">
                  <div className={cn(cardClass, "flex-1 gap-2.5")}>
                    <span aria-hidden className="text-[16px] tracking-[0.12em] text-[var(--st-accent)]">{pad(i + 1)}</span>
                    <h3 className="text-xl font-medium leading-[1.25]">{w.title}</h3>
                    <p className="text-[16px] leading-[1.6] text-[var(--st-muted)]">{w.text}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ul>
          <Reveal>
            <h3 className="mb-6 mt-14 text-[28px] font-normal leading-[1.1] tracking-[-0.02em] md:mb-8 md:text-[34px]">{t.processTitle}</h3>
          </Reveal>
          <ol className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 md:gap-4 lg:grid-cols-5">
            {c.process.map((p, i) => (
              <li key={p.title} className="flex">
                <Reveal delay={i * 0.06} className="flex min-w-0 flex-1">
                  <div className={cn(cardClass, "flex-1 gap-2.5")}>
                    <span aria-hidden className="text-[16px] tracking-[0.12em] text-[var(--st-accent)]">{pad(i + 1)}</span>
                    <h4 className="text-[17px] font-medium leading-[1.3]">{p.title}</h4>
                    <p className="text-[16px] leading-[1.6] text-[var(--st-muted)]">{p.text}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="city-faq-title" className="border-t border-[var(--st-line)]">
        <div className={cn(container, "grid items-start gap-8 py-16 md:grid-cols-[1fr_2fr] md:gap-12 md:py-20")}>
          <Reveal>
            <h2 id="city-faq-title" className="st-title">{t.faqTitle}</h2>
          </Reveal>
          <Reveal delay={0.1}>
            <div className="border-t border-[var(--st-line)]">
              {city.faq.map((f) => (
                <details key={f.q} className="group border-b border-[var(--st-line)]">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-4 md:py-5">
                    <span className="text-[17px] font-medium leading-[1.3] transition-colors group-hover:text-[var(--st-accent-light)] md:text-xl">{f.q}</span>
                    <Plus className="st-faq-icon h-5 w-5 shrink-0 text-[var(--st-accent)] transition-transform duration-300" />
                  </summary>
                  <p className="max-w-[720px] pb-6 text-[16px] leading-[1.7] text-[var(--st-muted)]">{f.a}</p>
                </details>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      <Contact />
    </main>
  );
}

/** Страница «Разработка сайтов в <городе>» (/<city.slug>/). Только на русском. */
export function StudioCityPage({ slug }: { slug: string }) {
  const city = cityBySlug(slug);
  // «Заказать проект» открывает окно с формой брифа (studio-brief.tsx); короткая форма остаётся в блоке «Контакты».
  const goContact = useCallback(() => openBrief(), []);
  if (!city) return null;
  return (
    <StudioLocaleProvider locale="ru">
      <StudioShell>
        <SmoothWheel />
        <ScrollProgress />
        <StudioHeader onContact={goContact} home={`${BASE_PATH}/`} />
        <CityBody city={city} onContact={goContact} />
        <StudioFooter />
        <GrainOverlay />
        <CustomCursor />
      </StudioShell>
    </StudioLocaleProvider>
  );
}

/* ───────────────────────────── Страница ───────────────────────────── */

function StudioShell({ children }: { children: ReactNode }) {
  return (
    <div className="lmnt-studio min-h-dvh antialiased">
      <style href="lmnt-studio" precedence="default">
        {STYLES}
      </style>
      {children}
      <BriefForm />
      <StudioConsent />
    </div>
  );
}

/** Страница студии на языке `locale` (по умолчанию русский). */
export function StudioPage({ locale = "ru" }: { locale?: Locale }) {
  // «Заказать проект» открывает окно с формой брифа (studio-brief.tsx); короткая форма остаётся в блоке «Контакты».
  const goContact = useCallback(() => openBrief(), []);

  return (
    <StudioLocaleProvider locale={locale}>
      <StudioPageBody onContact={goContact} />
    </StudioLocaleProvider>
  );
}

function StudioPageBody({ onContact: goContact }: { onContact: () => void }) {
  return (
    <StudioShell>
      <StudioPreloader />
      <SmoothWheel />
      <ScrollProgress />
      <StudioHeader onContact={goContact} />
      <main>
        <Hero onContact={goContact} />
        <Manifesto />
        <Projects />
        <Gallery />
        <VelocityTicker />
        <Clients />
        <PixelEdge from="var(--st-bg)" to="#f4f1ec" />
        <Services />
        <PixelEdge from="#f4f1ec" to="var(--st-bg)" />
        <Pricing onContact={goContact} />
        <About onContact={goContact} />
        <Faq />
        <BuildTogether />
        <Contact />
      </main>
      <StudioFooter />
      <FloatingCta onContact={goContact} />
      <GrainOverlay />
      <CustomCursor />
    </StudioShell>
  );
}

/* ───────────────────────────── Юридические документы ───────────────────────────── */

function LegalBlockView({ block }: { block: LegalBlock }) {
  if (typeof block === "string") return <p className="m-0 text-[16px] leading-[1.7] text-[var(--st-text-72)] md:text-[17px]">{typo(block)}</p>;
  return (
    <ul className="m-0 grid list-none gap-2 p-0">
      {block.list.map((item) => (
        <li key={item} className="relative pl-[18px] text-[16px] leading-[1.65] text-[var(--st-text-72)] before:absolute before:left-0 before:top-[0.8em] before:h-px before:w-2 before:bg-[var(--st-accent)] md:text-[17px]">
          {typo(item)}
        </li>
      ))}
    </ul>
  );
}

/** Страница документа (политика, согласия, cookie): обычный текст на узкой колонке, слева — список документов. */
function LegalBody({ doc }: { doc: LegalDoc }) {
  return (
    <main>
      <section className={cn(container, "pb-20 pt-[120px] md:pb-28 md:pt-[160px]")}>
        <div className="grid gap-12 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-20">
          <nav aria-label="Документы" className="lg:sticky lg:top-[120px] lg:self-start">
            <a href={`${BASE_PATH}/legal/`} className="st-micro st-ul text-[var(--st-muted)] hover:text-[var(--st-text)]">
              Документы
            </a>
            <ul className="m-0 mt-4 grid list-none gap-3 p-0">
              {LEGAL_DOCS.map((d) => (
                <li key={d.slug}>
                  <a
                    href={`${BASE_PATH}${legalPath(d.slug)}`}
                    aria-current={d.slug === doc.slug ? "page" : undefined}
                    className={cn("st-ul text-[16px] transition-colors hover:text-[var(--st-accent-light)]", d.slug === doc.slug ? "text-[var(--st-accent)]" : "text-[var(--st-text-72)]")}
                  >
                    {d.short}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <article className="max-w-[760px]">
            <h1 className="m-0 text-[clamp(34px,4.6vw,60px)] font-normal leading-[1.05] tracking-[-0.03em]">{typo(doc.title)}</h1>
            <p className="mt-5 text-[16px] text-[var(--st-muted)]">Редакция от {doc.updated}</p>
            {LEGAL_DRAFT ? (
              <p role="note" className="mt-6 rounded border border-[var(--st-accent-45)] bg-[var(--st-accent-03)] p-4 text-[16px] leading-[1.6]">
                Черновик: реквизиты оператора ещё не заполнены (поля в [квадратных скобках]). Документ не опубликован официально.
              </p>
            ) : null}
            {doc.intro ? (
              <div className="mt-8 grid gap-4">
                {doc.intro.map((b, i) => (
                  <LegalBlockView key={i} block={b} />
                ))}
              </div>
            ) : null}
            {doc.sections.map((sec, si) => (
              <section key={si} className="mt-12 grid gap-4 border-t border-[var(--st-line)] pt-8">
                <h2 className="m-0 text-[22px] font-medium leading-[1.25] tracking-[-0.01em] md:text-[24px]">
                  {si + 1}. {typo(sec.title)}
                </h2>
                {sec.blocks.map((b, i) => (
                  <LegalBlockView key={i} block={b} />
                ))}
              </section>
            ))}
          </article>
        </div>
      </section>
    </main>
  );
}

/** /legal/ — список документов студии. */
function LegalIndexBody() {
  return (
    <main>
      <section className={cn(container, "pb-20 pt-[120px] md:pb-28 md:pt-[160px]")}>
        <p className="st-micro text-[var(--st-accent)]">Студия Леммус</p>
        <h1 className="m-0 mt-4 text-[clamp(40px,6vw,88px)] font-normal leading-[1] tracking-[-0.04em]">Документы</h1>
        <ul className="m-0 mt-12 list-none border-t border-[var(--st-line)] p-0">
          {LEGAL_DOCS.map((d, i) => (
            <li key={d.slug} className="border-b border-[var(--st-line)]">
              <a
                href={`${BASE_PATH}${legalPath(d.slug)}`}
                className={cn("group grid grid-cols-[40px_1fr_auto] items-center gap-x-4 gap-y-2 py-6 md:grid-cols-[64px_minmax(0,1fr)_minmax(0,1fr)_auto] md:gap-x-8 md:py-7", rowHover)}
              >
                {/* Телефон: номер · название · стрелка, описание второй строкой; ПК: всё в одну строку. */}
                <span className="col-start-1 row-start-1 text-[16px] tracking-[0.12em] text-[var(--st-muted)]">{String(i + 1).padStart(2, "0")}</span>
                <span className="col-start-2 row-start-1 text-[22px] leading-[1.2] tracking-[-0.01em] transition-colors group-hover:text-[var(--st-accent-light)] md:text-[28px]">{typo(d.title)}</span>
                <span className="col-start-2 row-start-2 text-[16px] leading-[1.5] text-[var(--st-muted)] md:col-start-3 md:row-start-1">{typo(d.description)}</span>
                <span className="col-start-3 row-start-1 md:col-start-4">
                  <ArrowCircle />
                </span>
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-8 text-[16px] text-[var(--st-muted)]">Редакция от {LEGAL_DOCS[0].updated}</p>
      </section>
    </main>
  );
}

export function StudioLegalIndexPage() {
  const goContact = useCallback(() => openBrief(), []);
  return (
    <StudioLocaleProvider locale="ru">
      <StudioShell>
        <SmoothWheel />
        <ScrollProgress />
        <StudioHeader onContact={goContact} home={`${BASE_PATH}/`} />
        <LegalIndexBody />
        <StudioFooter />
        <GrainOverlay />
        <CustomCursor />
      </StudioShell>
    </StudioLocaleProvider>
  );
}

export function StudioLegalPage({ slug }: { slug: string }) {
  const doc = LEGAL_DOCS.find((d) => d.slug === slug);
  const goContact = useCallback(() => openBrief(), []);
  if (!doc) return null;
  return (
    <StudioLocaleProvider locale="ru">
      <StudioShell>
        <SmoothWheel />
        <ScrollProgress />
        <StudioHeader onContact={goContact} home={`${BASE_PATH}/`} />
        <LegalBody doc={doc} />
        <StudioFooter />
        <GrainOverlay />
        <CustomCursor />
      </StudioShell>
    </StudioLocaleProvider>
  );
}


/* ───────────────────────────── Блог ───────────────────────────── */

const blogMeta = (p: BlogSummary) => `${blogDate(p.date)} · ${p.readingMinutes} мин`;

/** /blog/ — все вышедшие статьи, новые сверху, с фильтром по рубрикам. */
function BlogIndexBody({ posts }: { posts: readonly BlogSummary[] }) {
  const categories = useMemo(() => Array.from(new Set(posts.map((p) => p.category))), [posts]);
  const [cat, setCat] = useState<string | null>(null);
  const shown = cat ? posts.filter((p) => p.category === cat) : posts;
  return (
    <main>
      <section className={cn(container, "pb-20 pt-[120px] md:pb-28 md:pt-[160px]")}>
        <p className="st-micro text-[var(--st-accent)]">Студия Леммус</p>
        <h1 className="m-0 mt-4 text-[clamp(40px,6vw,88px)] font-normal leading-[1] tracking-[-0.04em]">Блог</h1>
        <p className="mt-6 max-w-[56ch] text-[18px] leading-[1.55] text-[var(--st-text-72)] md:text-[20px]">
          {typo("Пишем о том, что делаем каждый день: сайты, магазины и сервисы, интерфейсы, брендинг, промо-игры, ИИ-ассистенты и SEO.")}
        </p>
        {categories.length > 1 ? (
          <div role="group" aria-label="Рубрики" className="mt-10 flex flex-wrap gap-2">
            {[null, ...categories].map((c) => (
              <button
                key={c ?? "all"}
                type="button"
                aria-pressed={cat === c}
                onClick={() => setCat(c)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-5 py-2.5 text-[16px] transition-colors",
                  cat === c
                    ? "border-[var(--st-accent)] bg-[var(--st-accent)] text-[var(--st-bg)]"
                    : "border-[var(--st-line)] text-[var(--st-muted)] hover:border-[var(--st-accent-45)] hover:text-[var(--st-text)]",
                )}
              >
                {c ?? "Все"}
                <span className={cn("text-[14px] tabular-nums", cat === c ? "opacity-70" : "opacity-60")}>
                  {c ? posts.filter((p) => p.category === c).length : posts.length}
                </span>
              </button>
            ))}
          </div>
        ) : null}
        <ul className="m-0 mt-12 list-none border-t border-[var(--st-line)] p-0">
          {shown.map((p) => (
            <li key={p.slug} className="border-b border-[var(--st-line)]">
              <a
                href={`${BASE_PATH}${blogPath(p.slug)}`}
                className={cn("group grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-3 py-7 md:grid-cols-[200px_minmax(0,1.2fr)_minmax(0,1fr)_auto] md:gap-x-10 md:py-9", rowHover)}
              >
                {/* Телефон: рубрика и дата, ниже заголовок и описание; ПК: всё в одну строку. */}
                <span className="col-span-2 flex flex-col gap-1 text-[16px] text-[var(--st-muted)] md:col-span-1">
                  <span className="text-[var(--st-accent)]">{p.category}</span>
                  <span>{blogMeta(p)}</span>
                  {p.scheduled ? <span className="w-fit rounded-full border border-[var(--st-accent-45)] px-2.5 py-0.5 text-[13px] text-[var(--st-accent)]">Запланировано</span> : null}
                </span>
                <span className="text-[22px] leading-[1.2] tracking-[-0.01em] transition-colors group-hover:text-[var(--st-accent-light)] md:text-[28px]">{typo(p.title)}</span>
                <span className="col-span-2 row-start-3 text-[16px] leading-[1.5] text-[var(--st-muted)] md:col-span-1 md:row-start-auto">{typo(p.description)}</span>
                <span className="col-start-2 row-start-2 md:col-start-auto md:row-start-auto">
                  <ArrowCircle />
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

/** Статья: слева оглавление (на ПК), справа текст; ниже — предложение обсудить проект и похожие статьи. */
function BlogPostBody({ post, related, onContact }: { post: BlogPost; related: readonly BlogSummary[]; onContact: () => void }) {
  return (
    <main>
      <article className={cn(container, "pb-16 pt-[120px] md:pb-24 md:pt-[160px]")}>
        <nav aria-label="Хлебные крошки" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[16px] text-[var(--st-muted)]">
          <a href={`${BASE_PATH}/`} className="st-ul hover:text-[var(--st-text)]">Студия</a>
          <span aria-hidden>/</span>
          <a href={`${BASE_PATH}${BLOG_PATH}`} className="st-ul hover:text-[var(--st-text)]">Блог</a>
          <span aria-hidden>/</span>
          <span className="text-[var(--st-accent)]">{post.category}</span>
        </nav>
        <h1 className="m-0 mt-6 max-w-[22ch] text-[clamp(34px,5vw,72px)] font-normal leading-[1.04] tracking-[-0.035em]">{typo(post.title)}</h1>
        <p className="mt-6 text-[16px] text-[var(--st-muted)]">
          <time dateTime={post.date}>{blogDate(post.date)}</time> · {post.readingMinutes} мин чтения · Студия Леммус
        </p>
        {post.scheduled ? (
          <p role="note" className="mt-4 w-fit rounded border border-[var(--st-accent-45)] bg-[var(--st-accent-03)] px-4 py-2 text-[16px]">
            Предпросмотр: статья ещё не вышла, на сайте появится {blogDate(post.date)}
          </p>
        ) : null}
        <div className="mt-12 grid gap-12 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-20">
          <nav aria-label="Содержание" className="hidden lg:sticky lg:top-[120px] lg:block lg:self-start">
            <p className="st-micro text-[var(--st-muted)]">Содержание</p>
            <ol className="m-0 mt-4 grid list-none gap-3 p-0">
              {post.toc.map((h) => (
                <li key={h.id}>
                  <a href={`#${h.id}`} className="text-[16px] leading-[1.4] text-[var(--st-text-72)] transition-colors hover:text-[var(--st-accent-light)]">
                    {typo(h.title)}
                  </a>
                </li>
              ))}
              {post.faq.length ? (
                <li>
                  <a href="#faq" className="text-[16px] leading-[1.4] text-[var(--st-text-72)] transition-colors hover:text-[var(--st-accent-light)]">
                    Частые вопросы
                  </a>
                </li>
              ) : null}
            </ol>
          </nav>
          <div className="max-w-[760px]">
            <p className="m-0 text-[20px] leading-[1.6] text-[var(--st-text)] md:text-[24px] md:leading-[1.5]">{typo(post.lead)}</p>
            <div className="st-prose mt-10" dangerouslySetInnerHTML={{ __html: post.html }} />
            <aside className="mt-16 rounded-[20px] border border-[var(--st-line)] bg-[var(--st-surface)] p-7 md:p-10">
              <p className="st-micro text-[var(--st-accent)]">Студия Леммус</p>
              <p className="mt-4 text-[24px] leading-[1.25] tracking-[-0.01em] md:text-[30px]">{typo("Обсудим ваш проект? Ответим в течение дня и назовём сроки и вилку бюджета.")}</p>
              <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-4">
                <button
                  type="button"
                  onClick={onContact}
                  className="group inline-flex items-center gap-3 rounded-full border border-[var(--st-accent)] px-5 py-2.5 text-[16px] font-medium transition-colors hover:border-[var(--st-accent-light)] hover:bg-[rgba(196,238,24,0.1)]"
                >
                  Обсудить проект
                  <ArrowRight className="h-4 w-4 transition-transform duration-[350ms] group-hover:translate-x-[5px]" />
                </button>
                <a href={`${BASE_PATH}/pricing/`} className="st-ul text-[16px] text-[var(--st-text-72)] hover:text-[var(--st-text)]">Цены и пакеты</a>
              </div>
            </aside>
          </div>
        </div>
      </article>
      {related.length ? (
        <section aria-labelledby="blog-related" className={cn(container, "pb-20 md:pb-28")}>
          <h2 id="blog-related" className="m-0 text-[28px] font-normal tracking-[-0.02em] md:text-[40px]">Читайте также</h2>
          <ul className="m-0 mt-8 grid list-none gap-4 p-0 md:grid-cols-3">
            {related.map((p) => (
              <li key={p.slug}>
                <a
                  href={`${BASE_PATH}${blogPath(p.slug)}`}
                  className={cn("group flex h-full flex-col gap-4 rounded-[20px] border border-[var(--st-line)] p-6 transition-colors hover:border-[var(--st-accent-45)] md:p-7", rowHover)}
                >
                  <span className="text-[16px] text-[var(--st-muted)]">
                    <span className="text-[var(--st-accent)]">{p.category}</span> · {blogMeta(p)}
                  </span>
                  <span className="text-[21px] leading-[1.25] transition-colors group-hover:text-[var(--st-accent-light)]">{typo(p.title)}</span>
                  <span className="mt-auto pt-2">
                    <ArrowCircle size={40} />
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}

export function StudioBlogIndexPage({ posts }: { posts: readonly BlogSummary[] }) {
  const goContact = useCallback(() => openBrief(), []);
  return (
    <StudioLocaleProvider locale="ru">
      <StudioShell>
        <SmoothWheel />
        <ScrollProgress />
        <StudioHeader onContact={goContact} home={`${BASE_PATH}/`} />
        <BlogIndexBody posts={posts} />
        <StudioFooter />
        <GrainOverlay />
        <CustomCursor />
      </StudioShell>
    </StudioLocaleProvider>
  );
}

export function StudioBlogPostPage({ post, related }: { post: BlogPost; related: readonly BlogSummary[] }) {
  const goContact = useCallback(() => openBrief(), []);
  return (
    <StudioLocaleProvider locale="ru">
      <StudioShell>
        <SmoothWheel />
        <ScrollProgress />
        <StudioHeader onContact={goContact} home={`${BASE_PATH}/`} />
        <BlogPostBody post={post} related={related} onContact={goContact} />
        <StudioFooter />
        <GrainOverlay />
        <CustomCursor />
      </StudioShell>
    </StudioLocaleProvider>
  );
}
