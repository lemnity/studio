"use client";

/**
 * Согласие на аналитические cookie и запуск Яндекс Метрики только после него (152-ФЗ: идентификаторы
 * Метрики вместе с IP — персональные данные, основание — согласие посетителя). Выбор хранится
 * в localStorage 12 месяцев; ссылка «Настройки cookie» в подвале снова открывает окно (событие
 * OPEN_COOKIE_SETTINGS). Документ — /legal/cookies/ (studio-legal.ts).
 */

import { useEffect, useState } from "react";

import { STUDIO_COOKIES_URL, STUDIO_METRIKA_ID } from "./studio-content";
import { useStudioLocale } from "./studio-locale";

const KEY = "lemmus_consent";
const TTL = 365 * 24 * 3600 * 1000;
export const OPEN_COOKIE_SETTINGS = "lemmus:cookie-settings";

type Choice = "granted" | "denied";

const TEXT = {
  ru: {
    text: "Мы используем Яндекс Метрику, чтобы понимать, как посетители пользуются сайтом. Она ставит cookie и включается только с вашего согласия.",
    more: "Подробнее",
    allow: "Разрешить",
    deny: "Только необходимые",
    aria: "Согласие на cookie",
  },
  en: {
    text: "We use Yandex Metrica to understand how visitors use the site. It sets cookies and runs only with your consent.",
    more: "Learn more",
    allow: "Allow",
    deny: "Necessary only",
    aria: "Cookie consent",
  },
  tj: {
    text: "Мо Яндекс Метрикаро барои фаҳмидани истифодаи сайт истифода мебарем. Он cookie мегузорад ва танҳо бо розигии шумо фаъол мешавад.",
    more: "Муфассал",
    allow: "Иҷозат додан",
    deny: "Танҳо заруриҳо",
    aria: "Розигӣ ба cookie",
  },
} as const;

function readChoice(): Choice | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const { v, at } = JSON.parse(raw) as { v: Choice; at: number };
    if (Date.now() - at > TTL) return null;
    return v === "granted" || v === "denied" ? v : null;
  } catch {
    return null;
  }
}

/** Цели на клики по контактам (Telegram, почта, телефон) — для оптимизации Директа по конверсиям. */
function contactGoals(id: number) {
  document.addEventListener(
    "click",
    (e) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      const ym = (window as unknown as { ym?: (...args: unknown[]) => void }).ym;
      if (!a || !ym) return;
      const h = a.getAttribute("href") || "";
      if (h.includes("t.me/")) ym(id, "reachGoal", "click_tg");
      else if (h.startsWith("mailto:")) ym(id, "reachGoal", "click_email");
      else if (h.startsWith("tel:")) ym(id, "reachGoal", "click_phone");
    },
    true,
  );
}

let started = false;

/** Подключает счётчик (один раз за загрузку страницы). Поля форм помечены ym-disable-keys — Вебвизор их не пишет. */
function startMetrika() {
  const id = STUDIO_METRIKA_ID;
  if (!id || started) return;
  started = true;
  const w = window as unknown as { ym?: ((...args: unknown[]) => void) & { a?: unknown[]; l?: number } };
  w.ym =
    w.ym ||
    Object.assign(
      function (...args: unknown[]) {
        (w.ym!.a = w.ym!.a || []).push(args);
      },
      { l: Date.now() },
    );
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://mc.yandex.ru/metrika/tag.js?id=${id}`;
  document.head.appendChild(s);
  w.ym(id, "init", {
    ssr: true,
    webvisor: true,
    clickmap: true,
    ecommerce: "dataLayer",
    referrer: document.referrer,
    url: location.href,
    accurateTrackBounce: true,
    trackLinks: true,
  });
  contactGoals(id);
}

export function StudioConsent() {
  const { locale } = useStudioLocale();
  const t = TEXT[locale];
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const choice = readChoice();
    if (choice === "granted") {
      // Как раньше (lazyOnload): счётчик стартует, когда страница уже загрузилась и браузер простаивает.
      const run = () => startMetrika();
      if (document.readyState === "complete") window.setTimeout(run, 0);
      else window.addEventListener("load", run, { once: true });
    } else if (!choice) setOpen(true);
    const reopen = () => setOpen(true);
    window.addEventListener(OPEN_COOKIE_SETTINGS, reopen);
    return () => window.removeEventListener(OPEN_COOKIE_SETTINGS, reopen);
  }, []);

  const decide = (v: Choice) => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ v, at: Date.now() }));
    } catch {
      /* приватный режим: выбор действует до перезагрузки */
    }
    setOpen(false);
    if (v === "granted") startMetrika();
    // Отказ после согласия: счётчик уже запущен в этой вкладке, перестанет работать со следующей загрузки.
  };

  if (!open || !STUDIO_METRIKA_ID) return null;

  return (
    <div
      role="dialog"
      aria-label={t.aria}
      className="fixed inset-x-3 bottom-3 z-[70] rounded-xl border border-[var(--st-line)] bg-[rgba(12,12,12,0.96)] p-5 text-[15px] leading-[1.55] text-[var(--st-text)] shadow-[0_20px_60px_rgba(0,0,0,0.6)] backdrop-blur-md md:inset-x-auto md:left-6 md:bottom-6 md:max-w-[440px]"
    >
      <p className="m-0 text-[var(--st-text-72)]">
        {t.text}{" "}
        <a href={STUDIO_COOKIES_URL} className="text-[var(--st-text)] underline underline-offset-4 hover:text-[var(--st-accent-light)]">
          {t.more}
        </a>
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" onClick={() => decide("granted")} className="rounded-full bg-[var(--st-accent)] px-5 py-2.5 font-semibold text-[var(--st-bg)] transition-transform hover:-translate-y-0.5">
          {t.allow}
        </button>
        <button type="button" onClick={() => decide("denied")} className="rounded-full border border-[var(--st-line)] px-5 py-2.5 transition-colors hover:border-[var(--st-accent-45)]">
          {t.deny}
        </button>
      </div>
    </div>
  );
}
