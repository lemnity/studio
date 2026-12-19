/**
 * Языки сайта: русский (основной, /), английский (/en/) и таджикский (/tj/, кириллица).
 * В адресе и в коде таджикский — `tj`; в атрибуте lang и hreflang — стандартный код языка `tg`.
 *
 * Здесь два слоя: подписи интерфейса (UI) на всех трёх языках и переводы контента для en и tj.
 * Русский контент остаётся источником правды в studio-content.ts; localizeContent() подставляет
 * переводы поверх него, сохраняя картинки, ссылки и порядок. Модуль без "use client": им пользуются
 * и страницы (метаданные, JSON-LD), и клиентские компоненты.
 */

import {
  STUDIO_CLIENTS,
  STUDIO_FAQ,
  STUDIO_PROCESS,
  STUDIO_PROJECTS,
  STUDIO_QUOTE,
  STUDIO_SERVICES,
  STUDIO_STATS,
  STUDIO_TOPICS,
  STUDIO_WORKS,
  type StudioProject,
  type StudioService,
  type StudioStat,
  type StudioWork,
} from "./studio-content";

export type Locale = "ru" | "en" | "tj";

export const LOCALES: readonly Locale[] = ["ru", "en", "tj"];
/** Путь страницы языка от корня сайта (без basePath). */
export const LOCALE_PATH: Record<Locale, string> = { ru: "/", en: "/en/", tj: "/tj/" };
/** Код языка для атрибута lang и hreflang (ISO 639-1): у таджикского это tg, хотя в адресе — tj. */
export const LOCALE_HTML: Record<Locale, string> = { ru: "ru", en: "en", tj: "tg" };
export const LOCALE_LABEL: Record<Locale, string> = { ru: "RU", en: "EN", tj: "TJ" };
export const LOCALE_NAME: Record<Locale, string> = { ru: "Русский", en: "English", tj: "Тоҷикӣ" };
export const LOCALE_OG: Record<Locale, string> = { ru: "ru_RU", en: "en_US", tj: "tg_TJ" };

export type Ui = {
  nav: readonly [projects: string, works: string, services: string, about: string, contacts: string];
  studio: string;
  homeAria: string;
  sectionsAria: string;
  languageAria: string;
  openMenu: string;
  closeMenu: string;
  menu: string;
  contacts: string;
  heroEyebrow: string;
  heroLines: readonly [string, string, string];
  /** Какая строка заголовка первого экрана выделена акцентом. */
  heroAccent: number;
  /** Множитель кегля заголовка первого экрана: длинные слова (таджикское «Мураккабро») иначе не влезают. */
  heroScale: number;
  heroText: string;
  /** Манифест после первого экрана; фрагменты в [квадратных скобках] выделяются акцентом. */
  manifesto: string;
  /** Блок «что можем сделать вместе» перед формой заявки: подпись и список через косую черту. */
  buildTitle: string;
  buildItems: readonly string[];
  seeWork: string;
  writeUs: string;
  heroSide: { top: readonly string[]; since: string; places: readonly string[] };
  openProject: (title: string) => string;
  cursorView: string;
  cursorOpen: string;
  soon: string;
  gameBadge: string;
  /** Статус игр Lemnity: ещё дорабатываются. */
  inDevelopment: string;
  ourProduct: string;
  /** Полоса собственных продуктов студии под клиентскими проектами. */
  ourProducts: string;
  platformBadge: string;
  workTitle: string;
  workText: string;
  closeView: string;
  prevWork: string;
  nextWork: string;
  galleryTitle: string;
  galleryText: string;
  /** Страница «Работы» (/works/): всё портфолио с фильтрами. */
  works: {
    title: string;
    text: string;
    all: string;
    allWorks: string;
    back: string;
    caseBadge: string;
    filters: { all: string; site: string; ui: string; app: string; brand: string; game: string };
    meta: { title: string; description: string };
  };
  openWork: (alt: string) => string;
  clientsTitle: string;
  clientsText: string;
  logoInvite: readonly [string, string];
  servicesTitle: string;
  servicesText: string;
  included: string;
  processTitle: string;
  infinity: string;
  togetherAria: string;
  togetherLines: readonly string[];
  aboutHead: readonly [string, string];
  aboutText: string;
  teamTitle: string;
  /** `id` — имя файла фото: public/studio/team/<id>.webp (см. TEAM_PHOTOS в studio-page). */
  team: readonly { id: "sokolov" | "simakov" | "shabunin"; name: string; role: string }[];
  discuss: string;
  /** Блок «Пакеты и цены» на главной: ориентиры «от», чтобы заказчик понимал порядок цифр до заявки. */
  pricing: {
    title: string;
    text: string;
    note: string;
    discuss: string;
    /** Подпись ссылки на страницу промо-игр (она есть только на русском). */
    more: string;
    plans: readonly { name: string; price: string; term: string; text: string; items: readonly string[]; promo?: boolean }[];
  };
  faqTitle: string;
  form: {
    subject: (topic: string) => string;
    name: string;
    contact: string;
    topic: string;
    errName: string;
    errContact: string;
    /** Сервер не принял контакт: похож на выдумку (9999999999, test@test.ru). */
    errContactBad: string;
    errMessage: string;
    label: string;
    head: readonly [string, string];
    text: string;
    need: string;
    namePlaceholder: string;
    contactPlaceholder: string;
    message: string;
    messagePlaceholder: string;
    send: string;
    sending: string;
    sentTitle: string;
    sentText: string;
    sendAnother: string;
    /** Заявка не ушла: предлагаем написать напрямую. */
    failText: string;
    failMail: string;
    /** Обязательная галочка согласия: текст до ссылки, ссылка на политику, текст после (с пробелом, если нужен). */
    consent: readonly [before: string, link: string, after: string];
    /** Ссылка на условия рассылки после галочки «Хочу получать рассылку». */
    newsletterTerms: string;
    /** Строка под галочками со ссылкой на политику обработки ПДн. */
    policyNote: readonly [string, string];
    errConsent: string;
    /** Необязательные галочки: рассылка, NDA до обсуждения, можно позвонить. */
    options: { newsletter: string; nda: string; call: string };
  };
  orderProject: string;
  footerTagline: string;
  /** Подпись к логотипу Минцифры: ООО «ЛЕМНИТИ» в реестре аккредитованных ИТ-компаний. */
  accreditation: readonly [string, string];
  mincifryAlt: string;
  ardaAlt: string;
  platform: string;
  privacy: string;
  cookieSettings: string;
  company: string;
  documents: string;
  linksAria: string;
  preloaderTagline: string;
  ticker: readonly string[];
  game: { aria: string; hint: string; praise: readonly string[] };
};

const RU: Ui = {
  nav: ["Проекты", "Работы", "Услуги", "О студии", "Контакты"],
  studio: "Студия",
  homeAria: "Студия Леммус, наверх",
  sectionsAria: "Разделы",
  languageAria: "Язык",
  openMenu: "Открыть меню",
  closeMenu: "Закрыть меню",
  menu: "Меню",
  contacts: "Контакты",
  heroEyebrow: "Студия Леммус · Разработка · UI/UX · Игры",
  heroLines: ["Делаем", "сложное", "простым."],
  heroAccent: 2,
  heroScale: 1,
  heroText: "Создаём сайты, интерфейсы, бренды, цифровые продукты и казуальные игры, которые помогают людям и бизнесу расти.",
  buildTitle: "Что мы можем сделать вместе",
  buildItems: [
    "корпоративный сайт", "лендинг", "интернет-магазин", "маркетплейс", "веб-приложение", "личный кабинет",
    "SaaS-платформа", "мобильное приложение", "дашборд", "CRM-система", "сервис бронирования", "внутренний инструмент",
    "AI-ассистент", "чат-бот", "MVP стартапа", "кликабельный прототип", "UX-аудит", "дизайн-система", "UI-кит",
    "логотип", "фирменный стиль", "брендбук", "мерч", "казуальная игра", "мини-игра в Telegram", "промо-игра",
    "геймификация", "анимация", "презентация", "контент для соцсетей",
  ],
  manifesto:
    "Студия Леммус соединяет дизайн и технологии, чтобы создавать сайты, игры и [цифровые продукты]. От идеи до [UX], [UI], [кода] и запуска. За нами — [12 лет опыта] и команда, которой важны качество, ясность и смысл. Дизайнеры, которые думают как инженеры. Инженеры, которые проектируют с чувством. Вместе мы превращаем [сложное] в [простое], которое работает.",
  seeWork: "Смотреть работы",
  writeUs: "Обсудить проект",
  heroSide: { top: ["Идеи", "Продукты", "Люди"], since: "Студия Леммус", places: ["Тюмень", "Россия", "Весь мир"] },
  openProject: (title) => `Открыть проект ${title}`,
  cursorView: "Смотреть",
  cursorOpen: "Открыть",
  soon: "Скоро",
  gameBadge: "Игра",
  inDevelopment: "В доработке",
  ourProduct: "Наш продукт",
  ourProducts: "Наши продукты",
  platformBadge: "Платформа",
  workTitle: "Избранные проекты",
  workText: "Продукты, бренды и цифровые решения, которые превращают идеи в работающие вещи.",
  closeView: "Закрыть просмотр",
  prevWork: "Предыдущая работа",
  nextWork: "Следующая работа",
  galleryTitle: "Галерея работ",
  galleryText: "Сайты, интерфейсы, приложения и брендинг: подборка работ разных лет.",
  works: {
    title: "Работы",
    text: "Всё портфолио студии: продукты, сайты, интерфейсы, приложения, брендинг и игры.",
    all: "Все работы",
    allWorks: "Смотреть все работы",
    back: "На главную",
    caseBadge: "Кейс",
    filters: { all: "Все", site: "Сайты", ui: "Интерфейсы", app: "Приложения", brand: "Брендинг", game: "Игры" },
    meta: {
      title: "Работы — портфолио Студии Леммус",
      description: "Портфолио Студии Леммус: сайты, интернет-магазины, интерфейсы, приложения, брендинг и казуальные игры.",
    },
  },
  openWork: (alt) => `Открыть работу: ${alt}`,
  clientsTitle: "Нам доверяют",
  clientsText: "Компании и команды, с которыми мы запускали бренды, сайты и продукты.",
  logoInvite: ["Здесь может быть", "ваш логотип →"],
  servicesTitle: "Чем мы занимаемся",
  servicesText: "Сайты, интерфейсы, бренды, цифровые продукты и игры: от идеи до запуска.",
  included: "Что входит",
  processTitle: "Как мы работаем",
  infinity: "бесконечность",
  togetherAria: "Давайте создадим что-то вместе: перейти к форме заявки",
  togetherLines: ["Давайте", "создадим", "что-то вместе"],
  aboutHead: ["Больше, чем", "дизайн"],
  teamTitle: "Команда",
  team: [
    { id: "sokolov", name: "Владислав Соколов", role: "CEO" },
    { id: "simakov", name: "Александр Симаков", role: "Креативный директор" },
    { id: "shabunin", name: "Иван Шабунин", role: "Коммерческий директор" },
  ],
  aboutText:
    "Больше 12 лет в дизайне, продуктовой разработке и визуальных коммуникациях. Соединяем стратегию, дизайн и технологии, чтобы делать продукты с реальной пользой. На этом опыте выросла и наша платформа Lemnity.",
  discuss: "Обсудить проект",
  pricing: {
    title: "Пакеты и цены",
    text: "Цены «от» — для ориентира. Точную смету называем после короткого созвона.",
    note: "Цены без НДС. Если задача не похожа ни на один пакет, оценим её отдельно.",
    discuss: "Обсудить",
    more: "Подробнее о промо-играх",
    plans: [
      {
        name: "Лендинг или сайт-визитка",
        price: "от 70 000 ₽",
        term: "за 10 дней",
        text: "Лендинг или небольшой сайт для бизнеса, которым потом легко управлять самим.",
        items: ["дизайн под ваш бренд", "адаптив для телефона", "формы заявок и аналитика", "инструкция по работе с сайтом"],
      },
      {
        name: "Промо-игра для бренда",
        price: "от 150 000 ₽",
        term: "2–3 недели",
        text: "Игра для акции: собирает подписчиков, контакты и продажи через промокоды.",
        items: ["механика под цель акции", "графика в стиле бренда", "браузер, сайт или Telegram", "призы, промокоды, таблица лидеров"],
        promo: true,
      },
      {
        name: "Сайт, магазин или ПО под ключ",
        price: "от 250 000 ₽",
        term: "4–8 недель",
        text: "Корпоративный сайт, интернет-магазин, веб-сервис или программа для бизнеса: CRM, личные кабинеты, внутренние системы.",
        items: ["структура и прототип", "индивидуальный дизайн", "каталог, корзина, интеграции", "своя логика, роли и админка", "запуск и обучение сотрудников"],
      },
      {
        name: "Поддержка и развитие",
        price: "от 15 000 ₽",
        term: "в месяц",
        text: "Остаёмся на связи после запуска: правки, доработки и новые разделы.",
        items: ["часы на доработки каждый месяц", "обновления и резервные копии", "ответ в течение рабочего дня", "план развития сайта"],
      },
    ],
  },
  faqTitle: "Частые вопросы",
  form: {
    subject: (topic) => `Заявка в Студию Леммус: ${topic}`,
    name: "Имя",
    contact: "Контакт",
    topic: "Тема",
    errName: "Укажите имя",
    errContact: "Укажите телефон, email или Telegram",
    errContactBad: "Похоже, в контакте ошибка. Укажите настоящий телефон, email или Telegram — иначе мы не сможем ответить",
    errMessage: "Напишите пару слов о задаче, хотя бы 10 символов",
    label: "Контакты",
    head: ["Обсудим", "проект"],
    text: "Пара слов о задаче, и мы вернёмся с идеями, сроками и следующим шагом. Обычно отвечаем в течение дня.",
    need: "Что нужно",
    namePlaceholder: "Имя",
    contactPlaceholder: "Телефон, email или Telegram",
    message: "Сообщение",
    messagePlaceholder: "Что делаем, для кого и к какому сроку",
    send: "Отправить",
    sending: "Отправляем…",
    sentTitle: "Заявка отправлена",
    sentText: "Спасибо! Мы получили вашу заявку и ответим в течение дня.",
    sendAnother: "Отправить ещё одну",
    failText: "Не получилось отправить заявку. Напишите нам в Telegram или на почту — ответим так же быстро.",
    failMail: "Отправить письмом",
    // Согласие — отдельным документом, без «принимаю политику» (ч. 1 ст. 9 152-ФЗ в ред. 156-ФЗ, с 01.09.2025).
    consent: ["Даю согласие на обработку персональных данных на условиях", "Согласия", ""],
    newsletterTerms: "условия рассылки",
    policyNote: ["Как мы обрабатываем данные —", "Политика обработки персональных данных"],
    errConsent: "Отметьте согласие на обработку персональных данных",
    options: {
      newsletter: "Хочу получать рассылку Студии Леммус: кейсы, новости и полезные материалы — не чаще раза в месяц",
      nda: "Перед обсуждением деталей нужно подписать NDA",
      call: "Можно позвонить или написать в мессенджер для уточнения деталей",
    },
  },
  orderProject: "Обсудить проект",
  footerTagline: "Дизайн. Продукты. Идеи.",
  accreditation: ["Аккредитованная", "ИТ-компания"],
  mincifryAlt: "Минцифры России",
  ardaAlt: "ARDA — Ассоциация развития digital-агентств",
  platform: "Продукты",
  privacy: "Политика конфиденциальности",
  cookieSettings: "Настройки cookie",
  company: "Реквизиты",
  documents: "Документы",
  linksAria: "Ссылки",
  preloaderTagline: "Дизайн · Продукты · Идеи",
  ticker: ["Сайты", "Интерфейсы", "Брендинг", "Продукты", "Приложения", "Lemnity"],
  game: {
    aria: "Мини-игра «Лопай соты»: нажимайте на группы сот одного цвета",
    hint: "👆 Нажмите на соты",
    praise: ["Супер!", "Вау!", "Отлично!", "Комбо!"],
  },
};

const EN: Ui = {
  nav: ["Projects", "Work", "Services", "About", "Contact"],
  studio: "Studio",
  homeAria: "Lemmus Studio, back to top",
  sectionsAria: "Sections",
  languageAria: "Language",
  openMenu: "Open menu",
  closeMenu: "Close menu",
  menu: "Menu",
  contacts: "Contact",
  heroEyebrow: "Lemmus Studio · Development · UI/UX · Games",
  heroLines: ["We make", "the complex", "simple."],
  heroAccent: 2,
  heroScale: 0.76,
  heroText: "We build websites, interfaces, brands, digital products and casual games that help people and businesses grow.",
  buildTitle: "Things we can build together",
  buildItems: [
    "corporate website", "landing page", "online store", "marketplace", "web application", "customer portal",
    "SaaS platform", "mobile app", "dashboard", "CRM system", "booking service", "internal tool",
    "AI assistant", "chatbot", "startup MVP", "clickable prototype", "UX audit", "design system", "UI kit",
    "logo", "brand identity", "brand book", "merch", "casual game", "Telegram mini game", "promo game",
    "gamification", "animation", "presentation deck", "social content",
  ],
  manifesto:
    "Lemmus Studio brings design and technology together to create websites, games and [digital products]. From idea to [UX], [UI], [code] and launch. Behind it stand [12 years of experience] and a team that cares about craft, clarity and purpose. Designers who think like engineers. Engineers who design with feeling. Together, we turn [complexity] into [simplicity] that works.",
  seeWork: "See our work",
  writeUs: "Discuss a project",
  heroSide: { top: ["Ideas", "Products", "People"], since: "Lemmus Studio", places: ["Cyprus", "Russia", "Worldwide"] },
  openProject: (title) => `Open project ${title}`,
  cursorView: "View",
  cursorOpen: "Open",
  soon: "Soon",
  gameBadge: "Game",
  inDevelopment: "In development",
  ourProduct: "Our product",
  ourProducts: "Our products",
  platformBadge: "Platform",
  workTitle: "Selected projects",
  workText: "Products, brands and digital solutions that turn ideas into things that work.",
  closeView: "Close preview",
  prevWork: "Previous work",
  nextWork: "Next work",
  galleryTitle: "Work gallery",
  galleryText: "Websites, interfaces, apps and branding: a selection of work from different years.",
  works: {
    title: "Work",
    text: "The studio's full portfolio: products, websites, interfaces, apps, branding and games.",
    all: "All work",
    allWorks: "See all work",
    back: "Home",
    caseBadge: "Case",
    filters: { all: "All", site: "Websites", ui: "Interfaces", app: "Apps", brand: "Branding", game: "Games" },
    meta: {
      title: "Work — Lemmus Studio portfolio",
      description: "Lemmus Studio portfolio: websites, online stores, interfaces, apps, branding and casual games.",
    },
  },
  openWork: (alt) => `Open work: ${alt}`,
  clientsTitle: "Trusted by",
  clientsText: "Companies and teams we have launched brands, websites and products with.",
  logoInvite: ["This spot is for", "your logo →"],
  servicesTitle: "What we do",
  servicesText: "Websites, interfaces, brands, digital products and games: from idea to launch.",
  included: "What's included",
  processTitle: "How we work",
  infinity: "infinity",
  togetherAria: "Let's create something together: go to the request form",
  togetherLines: ["Let's", "create", "something together"],
  aboutHead: ["More than", "design"],
  teamTitle: "Team",
  team: [
    { id: "sokolov", name: "Vladislav Sokolov", role: "CEO" },
    { id: "simakov", name: "Alexander Simakov", role: "Creative Director" },
    { id: "shabunin", name: "Ivan Shabunin", role: "Commercial Director" },
  ],
  aboutText:
    "Over 12 years in design, product development and visual communication. We combine strategy, design and technology to build products that are genuinely useful. Our Lemnity platform grew out of the same experience.",
  discuss: "Discuss a project",
  pricing: {
    title: "Packages and prices",
    text: "“From” prices are a guide. We give an exact estimate after a short call.",
    note: "Prices exclude VAT. If your task doesn't fit any package, we'll estimate it separately.",
    discuss: "Discuss",
    more: "",
    plans: [
      {
        name: "Landing page or small website",
        price: "from ₽70,000",
        term: "in 10 days",
        text: "A landing page or small business website you can easily manage yourself.",
        items: ["design in your brand style", "mobile-friendly layout", "request forms and analytics", "a guide to managing the site"],
      },
      {
        name: "Promo game for a brand",
        price: "from ₽150,000",
        term: "2–3 weeks",
        text: "A game for your campaign that brings subscribers, contacts and sales through promo codes.",
        items: ["mechanics built around the campaign goal", "graphics in your brand style", "browser, website or Telegram", "prizes, promo codes, leaderboard"],
        promo: true,
      },
      {
        name: "Turnkey website, store or software",
        price: "from ₽250,000",
        term: "4–8 weeks",
        text: "A corporate website, online store, web service or business software: CRM, customer accounts, internal systems.",
        items: ["structure and prototype", "custom design", "catalog, cart, integrations", "custom logic, roles and admin panel", "launch and team training"],
      },
      {
        name: "Support and growth",
        price: "from ₽15,000",
        term: "per month",
        text: "We stay in touch after launch: fixes, improvements and new sections.",
        items: ["monthly hours for improvements", "updates and backups", "reply within a business day", "a growth plan for the site"],
      },
    ],
  },
  faqTitle: "Frequently asked questions",
  form: {
    subject: (topic) => `Request to Lemmus Studio: ${topic}`,
    name: "Name",
    contact: "Contact",
    topic: "Topic",
    errName: "Please enter your name",
    errContact: "Please enter your phone, email or Telegram",
    errContactBad: "This contact looks mistyped. Please enter a real phone, email or Telegram so we can reply",
    errMessage: "Write a few words about the task, at least 10 characters",
    label: "Contact",
    head: ["Let's discuss", "your project"],
    text: "A few words about the task, and we'll come back with ideas, a timeline and the next step. We usually reply within a day.",
    need: "What you need",
    namePlaceholder: "Name",
    contactPlaceholder: "Phone, email or Telegram",
    message: "Message",
    messagePlaceholder: "What we're building, for whom and by when",
    send: "Send",
    sending: "Sending…",
    sentTitle: "Request sent",
    sentText: "Thank you! We've received your request and will reply within a day.",
    sendAnother: "Send another",
    failText: "We couldn't send your request. Please message us on Telegram or by email, and we'll reply just as fast.",
    failMail: "Send by email",
    consent: ["I consent to the processing of my personal data under the", "Consent terms", ""],
    newsletterTerms: "newsletter terms",
    policyNote: ["How we process your data:", "Personal Data Policy"],
    errConsent: "Please tick the consent to personal data processing",
    options: {
      newsletter: "I'd like to receive the Lemmus Studio newsletter: case studies, news and useful materials — no more than once a month",
      nda: "We need to sign an NDA before discussing details",
      call: "You can call or message me to clarify details",
    },
  },
  orderProject: "Discuss a project",
  footerTagline: "Design. Products. Ideas.",
  accreditation: ["Accredited", "IT company"],
  mincifryAlt: "Ministry of Digital Development of Russia",
  ardaAlt: "ARDA — Association for the Development of Digital Agencies",
  platform: "Products",
  privacy: "Privacy policy",
  cookieSettings: "Cookie settings",
  company: "Company details",
  documents: "Legal",
  linksAria: "Links",
  preloaderTagline: "Design · Products · Ideas",
  ticker: ["Websites", "Interfaces", "Branding", "Products", "Apps", "Lemnity"],
  game: {
    aria: "Mini-game “Pop the hexes”: tap groups of same-coloured hexes",
    hint: "👆 Tap the hexes",
    praise: ["Super!", "Wow!", "Great!", "Combo!"],
  },
};

const TJ: Ui = {
  nav: ["Лоиҳаҳо", "Корҳо", "Хизматҳо", "Дар бораи мо", "Тамос"],
  studio: "Студия",
  homeAria: "Студияи Леммус, ба боло",
  sectionsAria: "Бахшҳо",
  languageAria: "Забон",
  openMenu: "Кушодани меню",
  closeMenu: "Пӯшидани меню",
  menu: "Меню",
  contacts: "Тамос",
  heroEyebrow: "Студияи Леммус · Таҳия · UI/UX · Бозиҳо",
  heroLines: ["Мураккабро", "содда", "мекунем."],
  heroAccent: 1,
  heroScale: 0.78,
  heroText:
    "Мо сайтҳо, интерфейсҳо, брендҳо, маҳсулоти рақамӣ ва бозиҳои казуалӣ месозем, ки ба одамон ва тиҷорат дар рушд кӯмак мекунанд.",
  buildTitle: "Чӣ метавонем якҷоя созем",
  buildItems: [
    "сайти корпоративӣ", "лендинг", "мағозаи онлайн", "маркетплейс", "веб-барнома", "кабинети шахсӣ",
    "платформаи SaaS", "барномаи мобилӣ", "дашборд", "системаи CRM", "хизмати фармоиш", "абзори дохилӣ",
    "ёрдамчии AI", "чат-бот", "MVP-и стартап", "прототипи кликшаванда", "аудити UX", "дизайн-система", "UI-кит",
    "логотип", "услуби фирмавӣ", "брендбук", "мерч", "бозии казуалӣ", "мини-бозӣ дар Telegram", "бозии таблиғотӣ",
    "геймификатсия", "аниматсия", "презентатсия", "контент барои шабакаҳои иҷтимоӣ",
  ],
  manifesto:
    "Студияи Леммус дизайн ва технологияро муттаҳид мекунад, то сайтҳо, бозиҳо ва [маҳсулоти рақамӣ] созад. Аз ғоя то [UX], [UI], [код] ва оғоз. Пушти мо [12 сол таҷриба] ва дастае истодааст, ки барояш сифат, равшанӣ ва маъно муҳим аст. Дизайнерҳое, ки мисли муҳандисон фикр мекунанд. Муҳандисоне, ки бо эҳсос тарҳрезӣ мекунанд. Якҷоя мо [мураккабро] [содда] ва коркунанда мекунем.",
  seeWork: "Дидани корҳо",
  writeUs: "Муҳокимаи лоиҳа",
  heroSide: { top: ["Ғояҳо", "Маҳсулот", "Одамон"], since: "Студияи Леммус", places: ["Тоҷикистон", "Русия", "Тамоми ҷаҳон"] },
  openProject: (title) => `Кушодани лоиҳаи ${title}`,
  cursorView: "Дидан",
  cursorOpen: "Кушодан",
  soon: "Ба зудӣ",
  gameBadge: "Бозӣ",
  inDevelopment: "Дар такмил",
  ourProduct: "Маҳсулоти мо",
  ourProducts: "Маҳсулотҳои мо",
  platformBadge: "Платформа",
  workTitle: "Лоиҳаҳои мунтахаб",
  workText: "Маҳсулот, брендҳо ва ҳалли рақамӣ, ки ғояҳоро ба чизҳои коркунанда табдил медиҳанд.",
  closeView: "Пӯшидани намоиш",
  prevWork: "Кори қаблӣ",
  nextWork: "Кори навбатӣ",
  galleryTitle: "Галереяи корҳо",
  galleryText: "Сайтҳо, интерфейсҳо, барномаҳо ва брендинг: интихоби корҳои солҳои гуногун.",
  works: {
    title: "Корҳо",
    text: "Тамоми портфолиои студия: маҳсулот, сайтҳо, интерфейсҳо, барномаҳо, брендинг ва бозиҳо.",
    all: "Ҳамаи корҳо",
    allWorks: "Дидани ҳамаи корҳо",
    back: "Ба саҳифаи асосӣ",
    caseBadge: "Кейс",
    filters: { all: "Ҳама", site: "Сайтҳо", ui: "Интерфейсҳо", app: "Барномаҳо", brand: "Брендинг", game: "Бозиҳо" },
    meta: {
      title: "Корҳо — портфолиои Студияи Леммус",
      description: "Портфолиои Студияи Леммус: сайтҳо, мағозаҳои онлайн, интерфейсҳо, барномаҳо, брендинг ва бозиҳои казуалӣ.",
    },
  },
  openWork: (alt) => `Кушодани кор: ${alt}`,
  clientsTitle: "Ба мо эътимод доранд",
  clientsText: "Ширкатҳо ва дастаҳое, ки бо онҳо брендҳо, сайтҳо ва маҳсулот ба кор андохтем.",
  logoInvite: ["Ин ҷо метавонад бошад", "логотипи шумо →"],
  servicesTitle: "Мо чӣ кор мекунем",
  servicesText: "Сайтҳо, интерфейсҳо, брендҳо, маҳсулоти рақамӣ ва бозиҳо: аз ғоя то оғоз.",
  included: "Чӣ дохил мешавад",
  processTitle: "Чӣ тавр кор мекунем",
  infinity: "беохирӣ",
  togetherAria: "Биёед якҷоя чизе созем: гузариш ба шакли дархост",
  togetherLines: ["Биёед", "якҷоя", "чизе созем"],
  aboutHead: ["Бештар аз", "дизайн"],
  teamTitle: "Даста",
  team: [
    { id: "sokolov", name: "Владислав Соколов", role: "CEO" },
    { id: "simakov", name: "Александр Симаков", role: "Директори эҷодӣ" },
    { id: "shabunin", name: "Иван Шабунин", role: "Директори тиҷоратӣ" },
  ],
  aboutText:
    "Зиёда аз 12 сол дар дизайн, таҳияи маҳсулот ва коммуникатсияҳои визуалӣ. Стратегия, дизайн ва технологияҳоро муттаҳид мекунем, то маҳсулоти воқеан муфид созем. Платформаи мо Lemnity низ аз ҳамин таҷриба ба вуҷуд омадааст.",
  discuss: "Муҳокимаи лоиҳа",
  pricing: {
    title: "Бастаҳо ва нархҳо",
    text: "Нархҳои «аз» барои мувофиқат. Сметаи дақиқро пас аз сӯҳбати кӯтоҳ мегӯем.",
    note: "Нархҳо бе ААИ. Агар вазифа ба ягон баста монанд набошад, онро алоҳида арзёбӣ мекунем.",
    discuss: "Муҳокима",
    more: "",
    plans: [
      {
        name: "Лендинг ё сайти визитка",
        price: "аз 70 000 ₽",
        term: "дар 10 рӯз",
        text: "Лендинг ё сайти хурд барои тиҷорат, ки баъд идора карданаш осон аст.",
        items: ["дизайн дар услуби бренди шумо", "мутобиқ барои телефон", "шаклҳои дархост ва таҳлил", "дастур барои кор бо сайт"],
      },
      {
        name: "Бозии промо барои бренд",
        price: "аз 150 000 ₽",
        term: "2–3 ҳафта",
        text: "Бозӣ барои аксия: обуначиён, тамосҳо ва фурӯшро тавассути промокодҳо ҷамъ мекунад.",
        items: ["механика мувофиқи мақсади аксия", "графика дар услуби бренд", "браузер, сайт ё Telegram", "ҷоизаҳо, промокодҳо, ҷадвали пешсафон"],
        promo: true,
      },
      {
        name: "Сайт, мағоза ё нармафзор пурра",
        price: "аз 250 000 ₽",
        term: "4–8 ҳафта",
        text: "Сайти корпоративӣ, мағозаи онлайн, веб-хизматрасонӣ ё барнома барои тиҷорат: CRM, кабинетҳои шахсӣ, системаҳои дохилӣ.",
        items: ["сохтор ва прототип", "дизайни инфиродӣ", "каталог, сабад, интегратсияҳо", "мантиқи худ, нақшҳо ва панели админ", "оғоз ва омӯзиши кормандон"],
      },
      {
        name: "Дастгирӣ ва рушд",
        price: "аз 15 000 ₽",
        term: "дар як моҳ",
        text: "Пас аз оғоз дар тамос мемонем: ислоҳҳо, такмил ва бахшҳои нав.",
        items: ["соатҳо барои такмил ҳар моҳ", "навсозӣ ва нусхаҳои эҳтиётӣ", "ҷавоб дар давоми рӯзи корӣ", "нақшаи рушди сайт"],
      },
    ],
  },
  faqTitle: "Саволҳои маъмул",
  form: {
    subject: (topic) => `Дархост ба Студияи Леммус: ${topic}`,
    name: "Ном",
    contact: "Тамос",
    topic: "Мавзӯъ",
    errName: "Номи худро нависед",
    errContact: "Телефон, email ё Telegram-и худро нависед",
    errContactBad: "Ба назар мерасад, ки дар тамос хато ҳаст. Телефон, email ё Telegram-и воқеиро нависед, то мо ҷавоб дода тавонем",
    errMessage: "Дар бораи вазифа чанд калима нависед, на камтар аз 10 аломат",
    label: "Тамос",
    head: ["Лоиҳаро", "муҳокима кунем"],
    text: "Дар бораи вазифа чанд калима нависед, ва мо бо ғояҳо, мӯҳлатҳо ва қадами навбатӣ бармегардем. Одатан дар давоми як рӯз ҷавоб медиҳем.",
    need: "Чӣ лозим аст",
    namePlaceholder: "Ном",
    contactPlaceholder: "Телефон, email ё Telegram",
    message: "Паём",
    messagePlaceholder: "Чӣ месозем, барои кӣ ва то кадом мӯҳлат",
    send: "Фиристодан",
    sending: "Фиристода истодаем…",
    sentTitle: "Дархост фиристода шуд",
    sentText: "Ташаккур! Дархости шуморо гирифтем ва дар давоми як рӯз ҷавоб медиҳем.",
    sendAnother: "Боз як дархост",
    failText: "Дархостро фиристода натавонистем. Ба мо дар Telegram ё ба почта нависед, ҳамон қадар зуд ҷавоб медиҳем.",
    failMail: "Бо почта фиристодан",
    consent: ["Ба коркарди маълумоти шахсӣ дар асоси", "Розинома", "розигӣ медиҳам"],
    newsletterTerms: "шартҳои хабарнома",
    policyNote: ["Чӣ тавр мо маълумотро коркард мекунем —", "Сиёсати коркарди маълумоти шахсӣ"],
    errConsent: "Розигӣ ба коркарди маълумоти шахсиро қайд кунед",
    options: {
      newsletter: "Мехоҳам хабарномаи Студияи Леммусро гирам: кейсҳо, хабарҳо ва маводи муфид — на бештар аз як бор дар як моҳ",
      nda: "Пеш аз муҳокимаи тафсилот бояд NDA имзо карда шавад",
      call: "Барои аниқ кардани тафсилот занг задан ё дар мессенҷер навиштан мумкин аст",
    },
  },
  orderProject: "Муҳокимаи лоиҳа",
  footerTagline: "Дизайн. Маҳсулот. Ғояҳо.",
  accreditation: ["Ширкати IT-и", "аккредитатсияшуда"],
  mincifryAlt: "Вазорати рақамии Русия",
  ardaAlt: "ARDA — Ассотсиатсияи рушди агентиҳои digital",
  platform: "Маҳсулот",
  privacy: "Сиёсати махфият",
  cookieSettings: "Танзимоти cookie",
  company: "Реквизитҳо",
  documents: "Ҳуҷҷатҳо",
  linksAria: "Пайвандҳо",
  preloaderTagline: "Дизайн · Маҳсулот · Ғояҳо",
  ticker: ["Сайтҳо", "Интерфейсҳо", "Брендинг", "Маҳсулот", "Барномаҳо", "Lemnity"],
  game: {
    aria: "Мини-бозии «Шонаҳоро таркон»: ба гурӯҳҳои шонаҳои ҳамранг пахш кунед",
    hint: "👆 Ба шонаҳо пахш кунед",
    praise: ["Офарин!", "Вау!", "Аъло!", "Комбо!"],
  },
};

export const UI: Record<Locale, Ui> = { ru: RU, en: EN, tj: TJ };

/* ───────────────────────────── Переводы контента ───────────────────────────── */

type ProjectTr = { title?: string; description: string; tags: readonly string[] };
type ContentTr = {
  projects: Record<string, ProjectTr>;
  /** Подписи работ галереи — в том же порядке, что STUDIO_WORKS. */
  works: readonly string[];
  /** Названия клиентов, которые переводятся (остальные — латиницей как есть). */
  clients: Record<string, string>;
  services: readonly Pick<StudioService, "title" | "text" | "deliverables">[];
  process: readonly { title: string; text: string }[];
  /** Подписи цифр — в том же порядке, что STUDIO_STATS. */
  stats: readonly string[];
  quote: readonly string[];
  faq: readonly { q: string; a: string }[];
  topics: readonly string[];
};

const EN_CONTENT: ContentTr = {
  projects: {
    lemnity: { description: "Our own platform for building websites, chatbots and digital products", tags: ["SaaS", "Builder", "AI", "Product"] },
    "spin-meet": { title: "Spin & Meet", description: "A casual game for meeting new people", tags: ["Game", "Casual", "Lemnity"] },
    rps: { title: "Rock, Paper, Scissors", description: "A fantasy card take on the classic", tags: ["Game", "Card game", "Lemnity"] },
    tumtipb: { title: "House of Science and Technology", description: "An educational platform for professionals", tags: ["Education", "Website", "Public sector"] },
    prostyle: { description: "Promotional merchandise and corporate gifts", tags: ["Brand", "Online store", "Design"] },
    sphagnum: { description: "Living substrates for green roofs, vertical gardens and interiors", tags: ["Website", "Eco", "B2B"] },
    turdus: {
      title: "TURDUS Fashion Theatre",
      description: "Immersive performances in bars, restaurants, apartments and on the streets of Yekaterinburg",
      tags: ["Website", "Playbill", "Theatre"],
    },
  },
  works: [
    "Fifty Four coworking landing page",
    "Fiscal data operator dashboard",
    "Fashion store mobile app",
    "MANSON logo for a pest control service",
    "iDoors door manufacturer website",
    "“Planyorka” task manager",
    "Lemnity online store",
    "Merch: an event-branded hoodie",
    "Grocery online store",
    "Admin panel with widgets",
    "Construction company corporate website",
    "AntiConf conference landing page",
    "MSP pharmaceutical marketplace",
    "Reger Diamond logo",
    "Smart Metal online store",
    "Employee HR portal",
    "Savoy lighting online store",
    "MStroy landing page",
  ],
  clients: { "Театр «Либерта»": "Liberta Theatre", "Идеальная пара": "Idealnaya Para" },
  services: [
    {
      title: "Websites and web applications",
      text: "We build websites and web apps that load fast and make sense from the first screen. One team handles design and code, so nothing gets lost between the mockup and the finished site. A good fit for companies, services and educational platforms.",
      deliverables: ["corporate website or service", "responsive layout for phone and desktop", "user accounts and forms"],
    },
    {
      title: "UI/UX interface design",
      text: "We design interfaces where people don't have to think about where to click. We start with user flows and structure, then draw mockups and a prototype. You get the result in a form developers find easy to work with.",
      deliverables: ["structure and user flows", "prototype", "screen mockups", "design system and UI kit", "handoff to development"],
    },
    {
      title: "Digital product and MVP",
      text: "We help turn an idea into a working product, from hypothesis and prototype to the first version. We launched the Lemnity platform ourselves and know what matters at the start and what can wait.",
      deliverables: ["refining the idea and the scope of version one", "clickable prototype", "MVP design and development", "product roadmap", "launch and first iterations"],
    },
    {
      title: "Game development",
      text: "We make casual and mini games for the browser, Telegram and promo campaigns, as well as commercial games built around business goals. We design the game loop, draw the graphics and take it all the way to release. Try it: the game in this card is live.",
      deliverables: ["casual games for browser and mobile", "mini games for Telegram, websites and campaigns", "commercial games with monetisation", "game design, graphics and animation", "release and support"],
    },
  ],
  process: [
    { title: "Getting to know the task", text: "You tell us about the task, audience and timeline. We ask questions and say honestly what's realistic and what's better left out." },
    { title: "Structure and concept", text: "We put together the structure, user flows and the first concept, and agree on direction before the detailed work." },
    { title: "Design and prototype", text: "We draw mockups and a clickable prototype. You see how the product will work and make changes early on." },
    { title: "Development", text: "We build the layout and write the code, showing interim versions along the way rather than at the very end." },
    { title: "Launch and support", text: "We test on different devices, launch, and stay in touch for further improvements." },
  ],
  stats: ["years of experience", "projects", "countries", "ideas in progress"],
  quote: ["Good design makes", "the complex clear", "and the possible closer."],
  faq: [
    {
      q: "How long does a project take?",
      a: "It depends on the scope: a landing page is quicker than a service with user accounts. After a short introduction to the task we give you a realistic timeline and stages, not a guess.",
    },
    {
      q: "How much does it cost?",
      a: "See the “Packages and prices” section for a guide: a landing page from ₽70,000, a promo game from ₽150,000, a turnkey website from ₽250,000. The exact price depends on the scope and timeline: tell us what you need and we'll give an estimate and explain what it is made of.",
    },
    {
      q: "What technologies do you use?",
      a: "We pick the tool for the task. If the Lemnity platform suits the project, we build on it, and you can easily manage the site yourself afterwards. If you need custom logic, we write it from scratch in React and TypeScript.",
    },
    {
      q: "Do you work remotely?",
      a: "Yes. The studio is based in Cyprus, and our clients come from different cities and countries. We talk in whichever messenger suits you or by video.",
    },
    {
      q: "Who will run the project?",
      a: "Each project gets a dedicated manager who keeps track of deadlines and collects feedback. Design and development are done by the studio team, without outsourcing.",
    },
    {
      q: "Do you support the site after launch?",
      a: "Yes. After launch we stay in touch: we fix issues, improve and grow the project. We agree on the support format in advance.",
    },
  ],
  topics: ["Website", "Brand and identity", "Product and UI", "Game or promo", "Other"],
};

const TJ_CONTENT: ContentTr = {
  projects: {
    lemnity: { description: "Платформаи худи мо барои сохтани сайтҳо, чат-ботҳо ва маҳсулоти рақамӣ", tags: ["SaaS", "Конструктор", "AI", "Маҳсулот"] },
    "spin-meet": { title: "Чарх зан ва шинос шав", description: "Бозии казуалӣ барои шиносоӣ", tags: ["Бозӣ", "Казуалӣ", "Lemnity"] },
    rps: { title: "Санг, қайчӣ, коғаз", description: "Версияи кортии бозии классикӣ дар услуби фэнтезӣ", tags: ["Бозӣ", "Кортӣ", "Lemnity"] },
    tumtipb: { title: "Хонаи илм ва техника", description: "Платформаи таълимӣ барои мутахассисон", tags: ["Маориф", "Сайт", "Бахши давлатӣ"] },
    prostyle: { description: "Маҳсулоти тӯҳфавӣ ва тӯҳфаҳои корпоративӣ", tags: ["Бренд", "Мағозаи онлайн", "Дизайн"] },
    sphagnum: { description: "Субстратҳои зинда барои бомҳои сабз, боғҳои амудӣ ва интерйерҳо", tags: ["Сайт", "Эко", "B2B"] },
    turdus: {
      title: "Театри мӯди TURDUS",
      description: "Намоишҳои иммерсивӣ дар барҳо, тарабхонаҳо, хонаҳо ва кӯчаҳои Екатеринбург",
      tags: ["Сайт", "Афиша", "Театр"],
    },
  },
  works: [
    "Лендинги коворкинги Fifty Four",
    "Дашборди оператори маълумоти фискалӣ",
    "Барномаи мобилии мағозаи мӯд",
    "Логотипи MANSON барои хадамоти дезинсексия",
    "Сайти истеҳсолкунандаи дарҳои iDoors",
    "Менеҷери вазифаҳои «Планёрка»",
    "Мағозаи онлайни Lemnity",
    "Мерч: ҳудӣ бо айдентикаи чорабинӣ",
    "Мағозаи онлайни маҳсулоти хӯрокворӣ",
    "Панели админ бо виҷетҳо",
    "Сайти корпоративии ширкати сохтмонӣ",
    "Лендинги конфронси AntiConf",
    "Маркетплейси фармасевтии MSP",
    "Логотипи Reger Diamond",
    "Мағозаи онлайни Smart Metal",
    "Портали HR барои кормандон",
    "Мағозаи онлайни чароғҳои Savoy",
    "Лендинги MStroy",
  ],
  clients: { "Театр «Либерта»": "Театри «Либерта»" },
  services: [
    {
      title: "Таҳияи сайтҳо ва веб-барномаҳо",
      text: "Сайтҳо ва веб-барномаҳое месозем, ки зуд бор мешаванд ва аз экрани аввал фаҳмоанд. Дизайн ва кодро як даста пеш мебарад, бинобар ин байни макет ва сайти тайёр чизе гум намешавад. Барои ширкатҳо, хизматрасониҳо ва платформаҳои таълимӣ мувофиқ аст.",
      deliverables: ["сайти корпоративӣ ё хизматрасонӣ", "тарҳбандии мутобиқ барои телефон ва компютер", "кабинетҳои шахсӣ ва шаклҳо"],
    },
    {
      title: "Дизайни интерфейсҳои UI/UX",
      text: "Интерфейсҳое тарҳрезӣ мекунем, ки дар онҳо одам фикр намекунад, ки куҷо пахш кунад. Аз сенарияҳо ва сохтор оғоз мекунем, баъд макетҳо ва прототип мекашем. Натиҷаро дар шакле месупорем, ки бо он кор кардан барои таҳиягарон қулай аст.",
      deliverables: ["сохтор ва сенарияҳои корбарон", "прототип", "макетҳои экранҳо", "дизайн-система ва UI-кит", "супоридани макетҳо ба таҳия"],
    },
    {
      title: "Маҳсулоти рақамӣ ва MVP",
      text: "Кӯмак мекунем, ки ғоя ба маҳсулоти коркунанда табдил ёбад: аз фарзия ва прототип то версияи аввал. Мо худамон платформаи Lemnity-ро ба кор андохтем ва медонем, ки дар оғоз чӣ муҳим аст ва чиро метавон ба таъхир гузошт.",
      deliverables: ["аниқ кардани ғоя ва таркиби версияи аввал", "прототипи кликшаванда", "дизайн ва таҳияи MVP", "нақшаи рушди маҳсулот", "оғоз ва такмилҳои аввал"],
    },
    {
      title: "Таҳияи бозиҳо",
      text: "Бозиҳои казуалӣ ва мини-бозиҳо барои браузер, Telegram ва аксияҳои таблиғотӣ, инчунин бозиҳои тиҷоратӣ барои вазифаҳои бизнес месозем. Сикли бозиро фикр мекунем, графика мекашем ва то релиз мерасонем. Санҷед: бозӣ дар ин корт зинда аст.",
      deliverables: ["бозиҳои казуалӣ барои браузер ва телефон", "мини-бозиҳо барои Telegram, сайтҳо ва аксияҳо", "бозиҳои тиҷоратӣ бо монетизатсия", "геймдизайн, графика ва аниматсия", "релиз ва дастгирӣ"],
    },
  ],
  process: [
    { title: "Шиносоӣ ва вазифа", text: "Шумо дар бораи вазифа, аудитория ва мӯҳлатҳо нақл мекунед. Мо савол медиҳем ва ростқавлона мегӯем, ки чӣ воқеӣ аст ва чиро беҳтар аст хориҷ кард." },
    { title: "Сохтор ва консепсия", text: "Сохтор, сенарияҳо ва консепсияи аввалро ҷамъ меорем. Пеш аз кори муфассал дар бораи самт мувофиқа мекунем." },
    { title: "Дизайн ва прототип", text: "Макетҳо ва прототипи кликшаванда мекашем. Шумо мебинед, ки маҳсулот чӣ тавр кор мекунад, ва онро дар марҳилаи аввал ислоҳ мекунед." },
    { title: "Таҳия", text: "Тарҳбандӣ ва барномасозӣ мекунем. Версияҳои фосилавиро дар ҷараёни кор нишон медиҳем, на дар охир." },
    { title: "Оғоз ва дастгирӣ", text: "Дар дастгоҳҳои гуногун месанҷем, ба кор меандозем ва барои такмил дар тамос мемонем." },
  ],
  stats: ["сол таҷриба", "лоиҳа", "кишвар", "ғоя дар кор"],
  quote: ["Дизайни хуб", "мураккабро фаҳмо", "ва имконпазирро наздик мекунад."],
  faq: [
    {
      q: "Лоиҳа чӣ қадар вақт мегирад?",
      a: "Аз ҳаҷм вобаста аст: лендинг нисбат ба хизматрасонӣ бо кабинети шахсӣ зудтар сохта мешавад. Пас аз шиносоии кӯтоҳ бо вазифа мӯҳлат ва марҳилаҳои воқеиро мегӯем, на рақами тахминӣ.",
    },
    {
      q: "Нархаш чанд аст?",
      a: "Барои мувофиқат бахши «Бастаҳо ва нархҳо»-ро бинед: лендинг аз 70 000 ₽, бозии промо аз 150 000 ₽, сайти пурра аз 250 000 ₽. Нархи дақиқ аз ҳаҷм ва мӯҳлат вобаста аст: нависед, ки чӣ лозим аст, арзёбӣ карда мефаҳмонем, ки арзиш аз чӣ иборат аст.",
    },
    {
      q: "Бо кадом технологияҳо кор мекунед?",
      a: "Абзорро мувофиқи вазифа интихоб мекунем. Агар платформаи Lemnity ба лоиҳа мувофиқ бошад, дар он месозем ва баъд идора кардани сайт барои худатон осон мешавад. Агар мантиқи худӣ лозим бошад, аз сифр бо React ва TypeScript менависем.",
    },
    {
      q: "Шумо фосилавӣ кор мекунед?",
      a: "Бале. Студия дар Тоҷикистон ҷойгир аст, мизоҷон бошанд аз шаҳрҳо ва кишварҳои гуногун. Дар мессенҷери барои шумо қулай ё тавассути видео муошират мекунем.",
    },
    {
      q: "Лоиҳаро кӣ пеш мебарад?",
      a: "Ба лоиҳа менеҷер вобаста карда мешавад: ӯ мӯҳлатҳоро назорат мекунад ва ислоҳҳоро ҷамъ меорад. Дизайн ва таҳияро дастаи студия анҷом медиҳад, бе супоридан ба тарафи сеюм.",
    },
    {
      q: "Оё пас аз оғоз сайтро дастгирӣ мекунед?",
      a: "Бале. Пас аз оғоз дар тамос мемонем: камбудиҳоро ислоҳ мекунем, лоиҳаро такмил медиҳем ва рушд медиҳем. Шакли дастгириро пешакӣ муҳокима мекунем.",
    },
  ],
  topics: ["Сайт", "Бренд ва айдентика", "Маҳсулот ва UI", "Бозӣ ё промо", "Дигар"],
};

const CONTENT_TR: Record<Exclude<Locale, "ru">, ContentTr> = { en: EN_CONTENT, tj: TJ_CONTENT };

export type StudioContent = {
  projects: readonly StudioProject[];
  works: readonly StudioWork[];
  clients: typeof STUDIO_CLIENTS;
  services: readonly StudioService[];
  process: readonly { title: string; text: string }[];
  stats: readonly StudioStat[];
  quote: readonly string[];
  faq: readonly { q: string; a: string }[];
  topics: readonly string[];
};

/** Контент на нужном языке: картинки, ссылки и порядок — из studio-content.ts, тексты — из переводов. */
export function localizeContent(locale: Locale): StudioContent {
  if (locale === "ru") {
    return {
      projects: STUDIO_PROJECTS,
      works: STUDIO_WORKS,
      clients: STUDIO_CLIENTS,
      services: STUDIO_SERVICES,
      process: STUDIO_PROCESS,
      stats: STUDIO_STATS,
      quote: STUDIO_QUOTE,
      faq: STUDIO_FAQ,
      topics: STUDIO_TOPICS,
    };
  }
  const tr = CONTENT_TR[locale];
  return {
    projects: STUDIO_PROJECTS.map((p) => {
      const t = tr.projects[p.id];
      return t ? { ...p, title: t.title ?? p.title, description: t.description, tags: t.tags } : p;
    }),
    works: STUDIO_WORKS.map((w, i) => ({ ...w, alt: tr.works[i] ?? w.alt })),
    clients: STUDIO_CLIENTS.map((c) => ({ ...c, name: tr.clients[c.name] ?? c.name })),
    services: STUDIO_SERVICES.map((s, i) => ({ ...s, ...tr.services[i] })),
    process: tr.process,
    stats: STUDIO_STATS.map((s, i) => ({ ...s, label: tr.stats[i] ?? s.label })),
    quote: tr.quote,
    faq: tr.faq,
    topics: tr.topics,
  };
}
