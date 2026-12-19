/**
 * Типы блога, общие для серверной сборки (studio-blog.ts читает content/blog/*.md) и клиентских страниц
 * (studio-page.tsx). Здесь нет fs — модуль можно импортировать из "use client".
 */

export type BlogFaq = { q: string; a: string };

/** Карточка статьи для списков: без текста. */
export type BlogSummary = {
  slug: string;
  title: string;
  description: string;
  /** Дата выхода, YYYY-MM-DD (по Москве). */
  date: string;
  category: string;
  tags: readonly string[];
  readingMinutes: number;
  /** Дата выхода ещё не наступила: видно только в предпросмотре (next dev), в сборку такие статьи не попадают. */
  scheduled?: boolean;
};

export type BlogPost = BlogSummary & {
  /** Первый абзац обычным текстом: короткий ответ, его же цитируют ИИ-поисковики. */
  lead: string;
  /** Тело статьи без лида: готовый HTML (экранирован и прогнан через типограф при сборке). */
  html: string;
  toc: readonly { id: string; title: string }[];
  faq: readonly BlogFaq[];
  words: number;
};

export const BLOG_PATH = "/blog/";
export const blogPath = (slug: string) => `/blog/${slug}/`;

const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

/** 2027-01-13 → «13 января 2027». */
export function blogDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
