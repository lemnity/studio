"use client";

/**
 * Окно «Заказать проект»: форма брифа. Клиент отмечает тип проекта, объём, сроки и бюджет, оставляет контакт
 * и при желании прикрепляет готовый бриф файлом. Всё уходит в группу Telegram студии через сервис заявок
 * (server/lead/lead_service.py, POST /api/brief/submit) — без ИИ: сайт статический, токена бота в браузере нет.
 *
 * Окно открывается событием openBrief() с любой кнопки «Заказать проект»; черновик брифа (без файла) живёт
 * в sessionStorage до закрытия вкладки. Если отправить не вышло, окно предлагает Telegram и короткую форму в «Контактах».
 */

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, FileText, Paperclip, RotateCcw, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import { LemmusMark } from "@/components/lemmus-logo";
import { cn } from "@/lib/utils";

import { AD_SOURCE_KEY, STUDIO_CONSENT_URL, STUDIO_CONTACT_TG, STUDIO_METRIKA_ID, STUDIO_PRIVACY_URL } from "./studio-content";
import type { Locale } from "./studio-i18n";
import { useStudioLocale } from "./studio-locale";

export const STUDIO_BRIEF_URL = (process.env.NEXT_PUBLIC_BRIEF_URL || "https://lemmus.studio/api/brief").replace(/\/+$/, "");

const OPEN_EVENT = "lmm:brief";
const STORE_KEY = "lmm-brief-form-v2";
const MAX_FILE = 4 * 1024 * 1024;

/** Открыть окно брифа (кнопки «Заказать проект»). */
export const openBrief = () => window.dispatchEvent(new Event(OPEN_EVENT));

type Form = {
  name: string;
  contact: string;
  company: string;
  city: string;
  project: string;
  goal: string;
  scope: string;
  features: string[];
  assets: string[];
  references: string;
  deadline: string;
  budget: string;
  notes: string;
};

const EMPTY: Form = {
  name: "",
  contact: "",
  company: "",
  city: "",
  project: "",
  goal: "",
  scope: "",
  features: [],
  assets: [],
  references: "",
  deadline: "",
  budget: "",
  notes: "",
};

/** Готовый бриф файлом: уходит в Telegram документом. В черновик не сохраняется — он может весить до 4 МБ. */
type Attached = { name: string; data: string };

type BriefUi = {
  title: string;
  status: string;
  close: string;
  restart: string;
  intro: string;
  secYou: string;
  secProject: string;
  secTerms: string;
  name: string;
  contact: string;
  contactHint: string;
  company: string;
  city: string;
  project: string;
  projects: readonly string[];
  goal: string;
  goalHint: string;
  scope: string;
  scopeHint: string;
  features: string;
  featureList: readonly string[];
  assets: string;
  assetList: readonly string[];
  references: string;
  referencesHint: string;
  deadline: string;
  deadlines: readonly string[];
  budget: string;
  budgets: readonly string[];
  notes: string;
  file: string;
  fileHint: string;
  fileRemove: string;
  fileTooBig: string;
  fileType: string;
  optional: string;
  submit: string;
  sending: string;
  required: string;
  back: string;
  sentTitle: string;
  sentText: string;
  sentAgain: string;
  failText: string;
  failTg: string;
  failForm: string;
  rate: string;
  badName: string;
  badContact: string;
  footer: [string, string];
  /** Согласие перед отправкой: до ссылки, текст ссылки, после. */
  consent: [string, string, string];
};

const UI: Record<Locale, BriefUi> = {
  ru: {
    title: "Бриф на проект",
    status: "Ответим в течение рабочего дня",
    close: "Закрыть",
    restart: "Очистить бриф",
    intro: "Заполните, что знаете, — остальное уточним на созвоне. Или прикрепите готовый бриф файлом.",
    secYou: "О вас",
    secProject: "Проект",
    secTerms: "Сроки и бюджет",
    name: "Как вас зовут",
    contact: "Контакт для связи",
    contactHint: "Telegram, телефон или email",
    company: "Компания и сфера",
    city: "Город или страна",
    project: "Что нужно сделать",
    projects: ["Лендинг", "Корпоративный сайт", "Интернет-магазин", "Веб-сервис или личный кабинет", "Мобильное приложение", "Игра", "UI/UX-дизайн", "Брендинг и логотип", "Другое"],
    goal: "Цель и аудитория",
    goalHint: "Зачем проект и для кого: например, заявки от частных клиентов",
    scope: "Объём и ключевые функции",
    scopeHint: "Разделы, страницы, что должен уметь сайт — каждое с новой строки",
    features: "Что подключить",
    featureList: ["CRM", "Онлайн-оплата", "1С", "Доставка", "Личный кабинет", "Несколько языков", "Блог", "ИИ-ассистент"],
    assets: "Что уже есть",
    assetList: ["Логотип и фирменный стиль", "Тексты", "Фото и видео", "Текущий сайт"],
    references: "Сайты, которые нравятся",
    referencesHint: "Ссылки через запятую",
    deadline: "Когда нужен запуск",
    deadlines: ["Как можно скорее", "1–2 месяца", "3–4 месяца", "Не горит"],
    budget: "Ориентир по бюджету",
    budgets: ["до 300 тыс. ₽", "300–700 тыс. ₽", "700 тыс. – 1,5 млн ₽", "больше 1,5 млн ₽", "Пока не знаю"],
    notes: "Что ещё важно знать",
    file: "Прикрепить готовый бриф",
    fileHint: "PDF, DOCX, TXT или другой документ до 4 МБ",
    fileRemove: "Убрать файл",
    fileTooBig: "Файл больше 4 МБ. Прикрепите файл поменьше или опишите проект в полях формы.",
    fileType: "Такой файл не подойдёт. Прикрепите PDF, DOCX, TXT, RTF, ODT, PPTX или XLSX.",
    optional: "необязательно",
    submit: "Отправить бриф",
    sending: "Отправляю…",
    required: "Заполните имя, контакт и что нужно сделать — или прикрепите готовый бриф.",
    back: "Вернуться к брифу",
    sentTitle: "Бриф отправлен",
    sentText: "Спасибо! Мы изучим бриф и свяжемся с вами в течение рабочего дня по контакту, который вы оставили.",
    sentAgain: "Заполнить новый бриф",
    failText: "Не получилось отправить бриф. Напишите нам в Telegram или оставьте заявку в форме — ответим в течение дня.",
    failTg: "Написать в Telegram",
    failForm: "Заполнить форму",
    rate: "Слишком много отправок подряд. Подождите пару минут и отправьте снова.",
    badName: "Напишите, пожалуйста, как к вам обращаться.",
    badContact: "Кажется, в контакте ошибка. Укажите настоящий телефон, email или Telegram — иначе мы не сможем ответить.",
    footer: ["Бриф получит команда студии ·", "политика конфиденциальности"],
    consent: ["Даю согласие на обработку персональных данных на условиях", "Согласия", ""],
  },
  en: {
    title: "Project brief",
    status: "We reply within a business day",
    close: "Close",
    restart: "Clear the brief",
    intro: "Fill in what you know — we'll clarify the rest on a call. Or attach a ready-made brief as a file.",
    secYou: "About you",
    secProject: "Project",
    secTerms: "Timeline and budget",
    name: "Your name",
    contact: "How to reach you",
    contactHint: "Telegram, phone or email",
    company: "Company and industry",
    city: "City or country",
    project: "What do you need",
    projects: ["Landing page", "Company website", "Online store", "Web service or client portal", "Mobile app", "Game", "UI/UX design", "Branding and logo", "Something else"],
    goal: "Goal and audience",
    goalHint: "Why the project and for whom: e.g. leads from private clients",
    scope: "Scope and key features",
    scopeHint: "Sections, pages, what the site should do — one per line",
    features: "Integrations",
    featureList: ["CRM", "Online payments", "1C", "Delivery", "Client account", "Several languages", "Blog", "AI assistant"],
    assets: "What you already have",
    assetList: ["Logo and brand identity", "Copy", "Photos and video", "Current website"],
    references: "Websites you like",
    referencesHint: "Links, comma separated",
    deadline: "When to launch",
    deadlines: ["As soon as possible", "1–2 months", "3–4 months", "No rush"],
    budget: "Budget range",
    budgets: ["under $3,000", "$3,000–8,000", "$8,000–17,000", "over $17,000", "Not sure yet"],
    notes: "Anything else we should know",
    file: "Attach a ready-made brief",
    fileHint: "PDF, DOCX, TXT or another document up to 4 MB",
    fileRemove: "Remove file",
    fileTooBig: "The file is over 4 MB. Attach a smaller file or describe the project in the form.",
    fileType: "This file type won't work. Attach a PDF, DOCX, TXT, RTF, ODT, PPTX or XLSX.",
    optional: "optional",
    submit: "Send the brief",
    sending: "Sending…",
    required: "Fill in your name, contact and what you need — or attach a ready-made brief.",
    back: "Back to the brief",
    sentTitle: "Brief sent",
    sentText: "Thank you! We'll study the brief and get back to you within a business day using the contact you left.",
    sentAgain: "Fill in a new brief",
    failText: "Couldn't send the brief. Message us on Telegram or use the contact form — we reply within a day.",
    failTg: "Message on Telegram",
    failForm: "Use the form",
    rate: "Too many submissions in a row. Please wait a couple of minutes and send again.",
    badName: "Please tell us how to address you.",
    badContact: "The contact seems to be mistyped. Please give a real phone, email or Telegram so we can reply.",
    footer: ["The studio team will receive your brief ·", "privacy policy"],
    consent: ["I consent to the processing of my personal data under the", "Consent terms", ""],
  },
  tj: {
    title: "Бриф барои лоиҳа",
    status: "Дар давоми рӯзи корӣ ҷавоб медиҳем",
    close: "Пӯшидан",
    restart: "Тоза кардани бриф",
    intro: "Он чиро, ки медонед, пур кунед — боқимондаро ҳангоми занг дақиқ мекунем. Ё брифи тайёрро ҳамчун файл замима кунед.",
    secYou: "Дар бораи шумо",
    secProject: "Лоиҳа",
    secTerms: "Мӯҳлат ва буҷет",
    name: "Номи шумо",
    contact: "Тамос барои алоқа",
    contactHint: "Telegram, телефон ё email",
    company: "Ширкат ва соҳа",
    city: "Шаҳр ё кишвар",
    project: "Чӣ кор кардан лозим аст",
    projects: ["Лендинг", "Сайти ширкат", "Мағозаи онлайн", "Хизматрасонии веб ё кабинети шахсӣ", "Барномаи мобилӣ", "Бозӣ", "Дизайни UI/UX", "Брендинг ва логотип", "Дигар"],
    goal: "Мақсад ва аудитория",
    goalHint: "Лоиҳа барои чӣ ва барои кӣ: масалан, дархостҳо аз мизоҷони хусусӣ",
    scope: "Ҳаҷм ва функсияҳои асосӣ",
    scopeHint: "Бахшҳо, саҳифаҳо, сайт бояд чӣ кор карда тавонад — ҳар кадом аз сатри нав",
    features: "Чӣ пайваст кардан лозим",
    featureList: ["CRM", "Пардохти онлайн", "1C", "Расонидан", "Кабинети шахсӣ", "Якчанд забон", "Блог", "Ёрдамчии ИИ"],
    assets: "Чӣ аллакай ҳаст",
    assetList: ["Логотип ва услуби фирмавӣ", "Матнҳо", "Акс ва видео", "Сайти ҳозира"],
    references: "Сайтҳое, ки ба шумо писанданд",
    referencesHint: "Пайвандҳо бо вергул",
    deadline: "Оғоз кай лозим аст",
    deadlines: ["Ҳарчи зудтар", "1–2 моҳ", "3–4 моҳ", "Шитоб нест"],
    budget: "Буҷети тахминӣ",
    budgets: ["то 300 ҳазор ₽", "300–700 ҳазор ₽", "700 ҳазор – 1,5 млн ₽", "зиёда аз 1,5 млн ₽", "Ҳоло намедонам"],
    notes: "Боз чӣ донистан муҳим аст",
    file: "Замима кардани брифи тайёр",
    fileHint: "PDF, DOCX, TXT ё ҳуҷҷати дигар то 4 МБ",
    fileRemove: "Хориҷ кардани файл",
    fileTooBig: "Файл аз 4 МБ калон аст. Файли хурдтар замима кунед ё лоиҳаро дар майдонҳои форма тавсиф кунед.",
    fileType: "Ин навъи файл мувофиқ нест. PDF, DOCX, TXT, RTF, ODT, PPTX ё XLSX замима кунед.",
    optional: "ихтиёрӣ",
    submit: "Фиристодани бриф",
    sending: "Мефиристам…",
    required: "Ном, тамос ва чӣ кор кардан лозимро пур кунед — ё брифи тайёрро замима кунед.",
    back: "Бозгашт ба бриф",
    sentTitle: "Бриф фиристода шуд",
    sentText: "Ташаккур! Брифро меомӯзем ва дар давоми як рӯзи корӣ бо тамосе, ки гузоштед, ба шумо ҷавоб медиҳем.",
    sentAgain: "Пур кардани брифи нав",
    failText: "Брифро фиристодан нашуд. Ба мо дар Telegram нависед ё дар форма дархост гузоред — дар давоми рӯз ҷавоб медиҳем.",
    failTg: "Навиштан ба Telegram",
    failForm: "Пур кардани форма",
    rate: "Фиристодан пай дар пай зиёд аст. Якчанд дақиқа сабр кунед ва боз фиристед.",
    badName: "Лутфан нависед, ки ба шумо чӣ тавр муроҷиат кунем.",
    badContact: "Ба назар мерасад, дар тамос хато ҳаст. Телефон, email ё Telegram-и воқеиро нишон диҳед, то ҷавоб дода тавонем.",
    footer: ["Брифро дастаи студия мегирад ·", "сиёсати махфият"],
    consent: ["Ба коркарди маълумоти шахсӣ дар асоси", "Розинома", " розигӣ медиҳам"],
  },
};

/** Типы файлов, которые принимает сервер (BRIEF_FILE_TYPES в lead_service.py). */
const FILE_TYPES = [".pdf", ".docx", ".doc", ".txt", ".md", ".rtf", ".odt", ".pptx", ".xlsx"];

/** Цель в Яндекс Метрике; ошибка счётчика не должна ломать форму. */
const goal = (name: string) => {
  try {
    const ym = (window as { ym?: unknown }).ym;
    if (STUDIO_METRIKA_ID && typeof ym === "function") ym(STUDIO_METRIKA_ID, "reachGoal", name);
  } catch {
    /* счётчик недоступен */
  }
};

const readAdSource = () => {
  try {
    const src = JSON.parse(sessionStorage.getItem(AD_SOURCE_KEY) || "null") as Record<string, string> | null;
    if (!src) return "";
    return Object.entries(src)
      .map(([k, v]) => `${k.replace("utm_", "")}=${v}`)
      .join(" · ");
  } catch {
    return "";
  }
};

async function post<T>(path: string, body: unknown, timeoutMs: number): Promise<{ status: number; data: T | null }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${STUDIO_BRIEF_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    return { status: res.status, data: (await res.json().catch(() => null)) as T | null };
  } catch {
    return { status: 0, data: null };
  } finally {
    clearTimeout(timer);
  }
}

const fileToBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

/** Поля брифа для сервиса заявок (BRIEF_FIELDS в lead_service.py). */
const toBrief = (f: Form) => ({
  name: f.name.trim(),
  contact: f.contact.trim(),
  company: f.company.trim(),
  city: f.city.trim(),
  project_type: f.project,
  goal: f.goal.trim(),
  scope: f.scope.trim(),
  integrations: f.features,
  assets: f.assets,
  references: f.references.trim(),
  deadline: f.deadline,
  budget: f.budget,
  notes: f.notes.trim(),
});

type Phase = { kind: "form" } | { kind: "sending" } | { kind: "sent" } | { kind: "error"; text: string; fallback: boolean };
type Note = { text: string; field?: "name" | "contact" };

export function BriefForm() {
  const { locale } = useStudioLocale();
  const u = UI[locale];
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(EMPTY);
  const [file, setFile] = useState<Attached | null>(null);
  // Согласие на обработку ПДн до отправки (152-ФЗ): без него сервер бриф не примет.
  const [agreed, setAgreed] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "form" });
  const [note, setNote] = useState<Note | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const firstRef = useRef<HTMLInputElement>(null);
  const contactRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const openedAt = useRef(0);
  const restored = useRef(false);

  // Черновик переживает переходы по страницам и перезагрузку, пока открыта вкладка.
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORE_KEY) || "null") as { form?: Partial<Form>; agreed?: boolean } | null;
      if (saved?.form) setForm({ ...EMPTY, ...saved.form });
      if (saved?.agreed) setAgreed(true);
    } catch {
      /* без сохранения — пустая форма */
    }
    restored.current = true;
  }, []);
  useEffect(() => {
    if (!restored.current) return;
    try {
      sessionStorage.setItem(STORE_KEY, JSON.stringify({ form, agreed }));
    } catch {
      /* приватный режим — просто не сохраняем */
    }
  }, [form, agreed]);

  useEffect(() => {
    const onOpen = () => {
      setOpen(true);
      if (!openedAt.current) openedAt.current = Date.now();
      goal("brief_open");
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  // Пока окно открыто, страница под ним не прокручивается (плавная прокрутка тоже смотрит на overflow).
  useEffect(() => {
    if (!open) return;
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    const t = setTimeout(() => firstRef.current?.focus({ preventScroll: true }), 250);
    return () => {
      document.documentElement.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
      clearTimeout(t);
    };
  }, [open]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));
  const toggle = (key: "features" | "assets", value: string) =>
    setForm((f) => ({ ...f, [key]: f[key].includes(value) ? f[key].filter((x) => x !== value) : [...f[key], value] }));
  const pick = (key: "project" | "deadline" | "budget", value: string) => setForm((f) => ({ ...f, [key]: f[key] === value ? "" : value }));

  const ready = !!form.name.trim() && !!form.contact.trim() && (!!form.project || !!file);
  const sending = phase.kind === "sending";

  const onFile = async (picked: File | undefined) => {
    if (fileRef.current) fileRef.current.value = "";
    if (!picked) return;
    setNote(null);
    const ext = picked.name.slice(picked.name.lastIndexOf(".")).toLowerCase();
    if (!FILE_TYPES.includes(ext)) {
      setNote({ text: u.fileType });
      return;
    }
    if (picked.size > MAX_FILE) {
      setNote({ text: u.fileTooBig });
      return;
    }
    try {
      setFile({ name: picked.name, data: await fileToBase64(picked) });
    } catch {
      setNote({ text: u.fileType });
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (sending) return;
    if (!ready || !agreed) {
      setNote({ text: u.required });
      return;
    }
    setNote(null);
    setPhase({ kind: "sending" });
    const { status, data } = await post<{ ok?: boolean; error?: string }>(
      "/submit",
      {
        brief: toBrief(form),
        file,
        consent: true,
        elapsed: openedAt.current ? Date.now() - openedAt.current : null,
        website: "",
        lang: locale,
        page: window.location.href,
        source: readAdSource(),
      },
      60000,
    );
    if (data?.ok) {
      setPhase({ kind: "sent" });
      setForm(EMPTY);
      setFile(null);
      goal("brief_sent");
      bodyRef.current?.scrollTo({ top: 0 });
      return;
    }
    if (data?.error === "contact" || data?.error === "name") {
      // Форма остаётся заполненной: исправить только это поле.
      const field = data.error;
      setPhase({ kind: "form" });
      setNote({ text: field === "contact" ? u.badContact : u.badName, field });
      setTimeout(() => (field === "contact" ? contactRef : firstRef).current?.focus(), 50);
      return;
    }
    if (data?.error === "file" || data?.error === "size") {
      setPhase({ kind: "form" });
      setNote({ text: data.error === "size" ? u.fileTooBig : u.fileType });
      return;
    }
    setPhase({ kind: "error", text: status === 429 ? u.rate : u.failText, fallback: status !== 429 });
  };

  const restart = () => {
    if (sending) return;
    setForm(EMPTY);
    setFile(null);
    setNote(null);
    setPhase({ kind: "form" });
    bodyRef.current?.scrollTo({ top: 0 });
    setTimeout(() => firstRef.current?.focus(), 30);
  };

  const toForm = () => {
    setOpen(false);
    setTimeout(() => document.getElementById("contact")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };

  const dirty = !!file || JSON.stringify(form) !== JSON.stringify(EMPTY);
  const fieldError = (field: Note["field"]) => (note && note.field === field ? note.text : undefined);

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="brief"
          className="fixed inset-0 z-[90] flex items-end justify-end md:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          <button
            type="button"
            tabIndex={-1}
            aria-label={u.close}
            onClick={() => setOpen(false)}
            className="absolute inset-0 cursor-default bg-black/55 backdrop-blur-[2px]"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="brief-title"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 32, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.98 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="relative flex h-dvh w-full flex-col overflow-hidden bg-[#121211] text-[var(--st-text)] shadow-[0_24px_80px_rgba(0,0,0,0.6)] md:h-[min(820px,calc(100dvh-48px))] md:w-[560px] md:rounded-[22px] md:border md:border-[var(--st-line)]"
          >
            {/* Шапка */}
            <div className="flex items-center gap-3 border-b border-[var(--st-line)] px-4 pb-3 pt-[calc(env(safe-area-inset-top,0px)+12px)] md:px-5 md:pt-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--st-accent)] text-[var(--st-bg)]">
                <LemmusMark className="h-[18px] w-auto" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="brief-title" className="text-[17px] font-semibold leading-tight">
                  {u.title}
                </h2>
                <div className="text-[15px] leading-snug text-[var(--st-muted)]">{u.status}</div>
              </div>
              <button
                type="button"
                onClick={restart}
                disabled={sending || (!dirty && phase.kind === "form")}
                title={u.restart}
                aria-label={u.restart}
                className="grid h-11 w-11 place-items-center rounded-full text-[var(--st-muted)] transition-colors hover:bg-white/5 hover:text-[var(--st-text)] disabled:opacity-30"
              >
                <RotateCcw className="h-[18px] w-[18px]" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={u.close}
                className="grid h-11 w-11 place-items-center rounded-full text-[var(--st-muted)] transition-colors hover:bg-white/5 hover:text-[var(--st-text)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {phase.kind === "form" || phase.kind === "sending" ? (
              <form onSubmit={submit} noValidate className="ym-disable-keys flex min-h-0 flex-1 flex-col">
                <div ref={bodyRef} className="flex-1 overflow-y-auto overscroll-contain px-4 pb-6 pt-5 md:px-6">
                  <p className="text-[16px] leading-relaxed text-[var(--st-text-72)]">{u.intro}</p>

                  {/* Готовый бриф файлом */}
                  <input
                    ref={fileRef}
                    type="file"
                    accept={FILE_TYPES.join(",")}
                    className="hidden"
                    onChange={(e) => void onFile(e.target.files?.[0])}
                  />
                  {file ? (
                    <div className="mt-4 flex items-center gap-3 rounded-2xl border border-[var(--st-accent-35)] bg-[var(--st-accent-03)] py-1 pl-4 pr-1">
                      <FileText className="h-5 w-5 shrink-0 text-[var(--st-accent)]" aria-hidden />
                      <span className="min-w-0 flex-1 truncate text-[16px]">{file.name}</span>
                      <button
                        type="button"
                        onClick={() => setFile(null)}
                        aria-label={u.fileRemove}
                        title={u.fileRemove}
                        className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[var(--st-muted)] hover:bg-white/5 hover:text-[var(--st-text)]"
                      >
                        <X className="h-[18px] w-[18px]" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="mt-4 flex min-h-11 w-full items-center gap-3 rounded-2xl border border-dashed border-[var(--st-line)] px-4 py-3 text-left transition-colors hover:border-[var(--st-accent)]"
                    >
                      <Paperclip className="h-5 w-5 shrink-0 text-[var(--st-accent)]" aria-hidden />
                      <span className="min-w-0">
                        <span className="block text-[16px]">{u.file}</span>
                        <span className="block text-[14px] text-[var(--st-muted)]">{u.fileHint}</span>
                      </span>
                    </button>
                  )}

                  <Section title={u.secYou}>
                    <Field id="brief-name" label={u.name} error={fieldError("name")}>
                      <input
                        ref={firstRef}
                        id="brief-name"
                        value={form.name}
                        onChange={(e) => {
                          set("name", e.target.value);
                          if (note?.field === "name") setNote(null);
                        }}
                        autoComplete="name"
                        aria-invalid={fieldError("name") ? true : undefined}
                        className={cn(inputCls, fieldError("name") && "border-[#ff7a59]")}
                      />
                    </Field>
                    <Field id="brief-contact" label={u.contact} hint={u.contactHint} error={fieldError("contact")}>
                      <input
                        ref={contactRef}
                        id="brief-contact"
                        value={form.contact}
                        onChange={(e) => {
                          set("contact", e.target.value);
                          if (note?.field === "contact") setNote(null);
                        }}
                        autoComplete="tel"
                        aria-invalid={fieldError("contact") ? true : undefined}
                        aria-describedby="brief-contact-note"
                        className={cn(inputCls, fieldError("contact") && "border-[#ff7a59]")}
                      />
                    </Field>
                    <Field id="brief-company" label={u.company} optional={u.optional}>
                      <input id="brief-company" value={form.company} onChange={(e) => set("company", e.target.value)} autoComplete="organization" className={inputCls} />
                    </Field>
                    <Field id="brief-city" label={u.city} optional={u.optional}>
                      <input id="brief-city" value={form.city} onChange={(e) => set("city", e.target.value)} autoComplete="address-level2" className={inputCls} />
                    </Field>
                  </Section>

                  <Section title={u.secProject}>
                    <Chips label={u.project} options={u.projects} isOn={(o) => form.project === o} onPick={(o) => pick("project", o)} />
                    <Field id="brief-goal" label={u.goal} optional={u.optional}>
                      <textarea id="brief-goal" value={form.goal} onChange={(e) => set("goal", e.target.value)} placeholder={u.goalHint} rows={2} className={areaCls} />
                    </Field>
                    <Field id="brief-scope" label={u.scope} optional={u.optional}>
                      <textarea id="brief-scope" value={form.scope} onChange={(e) => set("scope", e.target.value)} placeholder={u.scopeHint} rows={3} className={areaCls} />
                    </Field>
                    <Chips label={u.features} optional={u.optional} options={u.featureList} isOn={(o) => form.features.includes(o)} onPick={(o) => toggle("features", o)} />
                    <Chips label={u.assets} optional={u.optional} options={u.assetList} isOn={(o) => form.assets.includes(o)} onPick={(o) => toggle("assets", o)} />
                    <Field id="brief-refs" label={u.references} optional={u.optional}>
                      <input id="brief-refs" value={form.references} onChange={(e) => set("references", e.target.value)} placeholder={u.referencesHint} className={inputCls} />
                    </Field>
                  </Section>

                  <Section title={u.secTerms}>
                    <Chips label={u.deadline} optional={u.optional} options={u.deadlines} isOn={(o) => form.deadline === o} onPick={(o) => pick("deadline", o)} />
                    <Chips label={u.budget} optional={u.optional} options={u.budgets} isOn={(o) => form.budget === o} onPick={(o) => pick("budget", o)} />
                    <Field id="brief-notes" label={u.notes} optional={u.optional}>
                      <textarea id="brief-notes" value={form.notes} onChange={(e) => set("notes", e.target.value)} rows={3} className={areaCls} />
                    </Field>
                  </Section>

                  <p className="mt-6 text-[14px] leading-snug text-[var(--st-muted)]">
                    {u.footer[0]}{" "}
                    <a href={STUDIO_PRIVACY_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-[var(--st-text)]">
                      {u.footer[1]}
                    </a>
                  </p>
                </div>

                {/* Отправка */}
                <div className="border-t border-[var(--st-line)] px-4 pb-[calc(env(safe-area-inset-bottom,0px)+12px)] pt-3 md:px-6">
                  {note && !note.field ? (
                    <p role="alert" className="mb-2 text-[15px] leading-snug text-[#ff9b80]">
                      {note.text}
                    </p>
                  ) : null}
                  <label className="st-check mb-3 text-[15px] leading-snug">
                    <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
                    <span>
                      {u.consent[0]}{" "}
                      <a href={STUDIO_CONSENT_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-[var(--st-accent-light)]">
                        {u.consent[1]}
                      </a>
                      {u.consent[2]}
                    </span>
                  </label>
                  <button
                    type="submit"
                    disabled={!agreed || sending}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--st-accent)] px-6 text-[16px] font-semibold text-[var(--st-bg)] transition-opacity disabled:opacity-40"
                  >
                    {sending ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--st-bg)] border-t-transparent" aria-hidden /> : null}
                    {sending ? u.sending : u.submit}
                  </button>
                </div>
              </form>
            ) : (
              <div ref={bodyRef} className="flex-1 overflow-y-auto px-4 py-6 md:px-6" aria-live="polite">
                {phase.kind === "sent" ? (
                  <div className="rounded-2xl border border-[var(--st-accent-35)] bg-[var(--st-accent-03)] p-5">
                    <div className="flex items-center gap-2 text-[20px] font-semibold">
                      <span className="grid h-8 w-8 place-items-center rounded-full bg-[var(--st-accent)] text-[var(--st-bg)]">
                        <Check className="h-5 w-5" aria-hidden />
                      </span>
                      {u.sentTitle}
                    </div>
                    <p className="mt-3 text-[16px] leading-relaxed text-[var(--st-text-72)]">{u.sentText}</p>
                    <button
                      type="button"
                      onClick={restart}
                      className="mt-5 inline-flex h-11 items-center rounded-full border border-[var(--st-line)] px-5 text-[16px] hover:border-[var(--st-accent)]"
                    >
                      {u.sentAgain}
                    </button>
                  </div>
                ) : null}
                {phase.kind === "error" ? (
                  <div className="rounded-2xl border border-[var(--st-line)] bg-[#1d1d1b] px-4 py-4 text-[16px] leading-relaxed">
                    <p>{phase.text}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {phase.fallback ? (
                        <>
                          <a
                            href={STUDIO_CONTACT_TG}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-11 items-center rounded-full bg-[var(--st-accent)] px-4 font-semibold text-[var(--st-bg)]"
                          >
                            {u.failTg}
                          </a>
                          <button type="button" onClick={toForm} className="inline-flex h-11 items-center rounded-full border border-[var(--st-line)] px-4 hover:border-[var(--st-accent)]">
                            {u.failForm}
                          </button>
                        </>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setPhase({ kind: "form" })}
                        className="inline-flex h-11 items-center rounded-full border border-[var(--st-line)] px-4 hover:border-[var(--st-accent)]"
                      >
                        {u.back}
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

const inputCls =
  "h-12 w-full rounded-xl border border-[var(--st-line)] bg-[#1a1a18] px-3.5 text-[16px] text-[var(--st-text)] outline-none transition-colors placeholder:text-[var(--st-muted)] focus:border-[var(--st-accent-35)] focus-visible:ring-2 focus-visible:ring-[var(--st-accent-35)]";
const areaCls = cn(inputCls, "h-auto min-h-12 resize-y py-3 leading-6");

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="mt-7 space-y-4 border-0 p-0">
      <legend className="mb-4 text-[19px] font-semibold leading-tight">{title}</legend>
      {children}
    </fieldset>
  );
}

function Field({
  id,
  label,
  hint,
  optional,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  optional?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[15px] leading-snug">
        {label}
        {optional ? <span className="text-[var(--st-muted)]"> · {optional}</span> : null}
      </label>
      {children}
      {error ? (
        <p id={`${id}-note`} role="alert" className="mt-1.5 text-[14px] leading-snug text-[#ff9b80]">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-note`} className="mt-1.5 text-[14px] leading-snug text-[var(--st-muted)]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function Chips({
  label,
  optional,
  options,
  isOn,
  onPick,
}: {
  label: string;
  optional?: string;
  options: readonly string[];
  isOn: (o: string) => boolean;
  onPick: (o: string) => void;
}) {
  return (
    <div role="group" aria-label={label}>
      <div className="mb-2 text-[15px] leading-snug">
        {label}
        {optional ? <span className="text-[var(--st-muted)]"> · {optional}</span> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = isOn(o);
          return (
            <button
              key={o}
              type="button"
              aria-pressed={on}
              onClick={() => onPick(o)}
              className={cn(
                "min-h-11 rounded-full border px-4 py-2 text-left text-[15px] leading-snug transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--st-accent)]",
                on
                  ? "border-[var(--st-accent)] bg-[var(--st-accent)] text-[var(--st-bg)]"
                  : "border-[var(--st-line)] text-[var(--st-text)] hover:border-[var(--st-text-72)]",
              )}
            >
              {o}
            </button>
          );
        })}
      </div>
    </div>
  );
}
