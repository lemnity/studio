/**
 * Блог студии: статьи лежат в content/blog/<slug>.md (шапка title/description/date/category/tags + Markdown).
 *
 * Контент-завод: статьи пишутся заранее, у каждой своя дата выхода (раз в 3 дня). В сборку попадают
 * только статьи с датой не позже сегодняшней по Москве — остальные не получают страниц, не попадают в
 * список, карту сайта, RSS и llms.txt. Сайт статический, поэтому выход статьи = новая сборка: её раз в
 * сутки делает .github/workflows/blog-publish.yml и выкладывает на сервер, если появилась новая статья.
 *
 * В режиме разработки (next dev) и с BLOG_SHOW_ALL=1 видны все статьи, включая будущие, — для проверки
 * вёрстки. В продакшен-сборке — только вышедшие.
 *
 * Только для сервера (читает файлы): страницы получают готовые данные через props.
 */

import fs from "node:fs";
import path from "node:path";

import { BASE_PATH } from "@/lib/utils";

import { blogPath, type BlogFaq, type BlogPost, type BlogSummary } from "./studio-blog-types";
import { typo } from "./studio-typo";

const DIR = path.join(process.cwd(), "content", "blog");
const FAQ_TITLE = "Частые вопросы";

/** Сегодняшняя дата по Москве, YYYY-MM-DD. */
export function moscowToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Moscow", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

type Raw = { slug: string; meta: Record<string, string>; body: string };

function readAll(): Raw[] {
  if (!fs.existsSync(DIR)) return [];
  return fs
    .readdirSync(DIR)
    .filter((f) => f.endsWith(".md") && !f.startsWith("_"))
    .map((f) => {
      const src = fs.readFileSync(path.join(DIR, f), "utf8").replace(/\r\n/g, "\n");
      const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(src);
      if (!m) throw new Error(`content/blog/${f}: нет шапки --- … ---`);
      const meta: Record<string, string> = {};
      for (const line of m[1].split("\n")) {
        const i = line.indexOf(":");
        if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^"(.*)"$/, "$1");
      }
      for (const key of ["title", "description", "date", "category"]) {
        if (!meta[key]) throw new Error(`content/blog/${f}: в шапке нет поля ${key}`);
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) throw new Error(`content/blog/${f}: дата не в формате YYYY-MM-DD`);
      return { slug: f.replace(/\.md$/, ""), meta, body: m[2].trim() };
    });
}

let cache: { all: Raw[] } | null = null;
const all = () => (cache ??= { all: readAll() }).all;

const SHOW_ALL = process.env.BLOG_SHOW_ALL === "1" || process.env.NODE_ENV === "development";
const isOut = (date: string, today: string) => SHOW_ALL || date <= today;

/** Вышедшие статьи, новые сверху. */
function published(today = moscowToday()): Raw[] {
  return all()
    .filter((r) => isOut(r.meta.date, today))
    .sort((a, b) => (a.meta.date < b.meta.date ? 1 : a.meta.date > b.meta.date ? -1 : a.slug.localeCompare(b.slug)));
}

const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length;

function summary(r: Raw): BlogSummary {
  return {
    slug: r.slug,
    title: r.meta.title,
    description: r.meta.description,
    date: r.meta.date,
    category: r.meta.category,
    tags: (r.meta.tags || "").split(",").map((t) => t.trim()).filter(Boolean),
    readingMinutes: Math.max(1, Math.round(wordCount(r.body) / 180)),
    ...(r.meta.date > moscowToday() ? { scheduled: true } : {}),
  };
}

export function getBlogPosts(): BlogSummary[] {
  return published().map(summary);
}

/** Вся очередь (и будущие статьи) — для отчёта в CI, на страницы не идёт. */
export function getBlogSchedule(): { slug: string; date: string; title: string }[] {
  return all()
    .map((r) => ({ slug: r.slug, date: r.meta.date, title: r.meta.title }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function getBlogPost(slug: string): BlogPost | undefined {
  const list = published();
  const r = list.find((x) => x.slug === slug);
  if (!r) return undefined;
  const live = new Set(list.map((x) => x.slug));
  return { ...summary(r), ...render(r.body, live), words: wordCount(r.body) };
}

/** Похожие статьи: сначала той же рубрики, затем ближайшие по дате. */
export function getRelatedPosts(slug: string, count = 3): BlogSummary[] {
  const list = getBlogPosts();
  const self = list.find((p) => p.slug === slug);
  if (!self) return [];
  const others = list.filter((p) => p.slug !== slug);
  const same = others.filter((p) => p.category === self.category);
  const rest = others.filter((p) => p.category !== self.category);
  return [...same, ...rest].slice(0, count);
}

/* ───────────── Markdown → HTML (узкое подмножество, описанное в правилах для авторов) ───────────── */

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Обычный текст без разметки: для лида, FAQ и JSON-LD. */
export function plain(md: string): string {
  return md.replace(/\*\*(.+?)\*\*/g, "$1").replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1").replace(/\s+/g, " ").trim();
}

function inline(md: string, live: Set<string>): string {
  let out = esc(typo(md));
  out = out.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text: string, href: string) => {
    const url = href.replace(/&amp;/g, "&");
    if (url.startsWith("/")) {
      // Ссылка на статью, которая ещё не вышла, — обычным текстом, чтобы не вести на 404.
      const blog = /^\/blog\/([^/]+)\/?$/.exec(url);
      if (blog && !live.has(blog[1])) return text;
      const local = blog ? blogPath(blog[1]) : url;
      return `<a href="${esc(BASE_PATH + local)}">${text}</a>`;
    }
    if (/^https?:\/\//.test(url)) return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${text}</a>`;
    return text;
  });
  return out;
}

function render(body: string, live: Set<string>): Pick<BlogPost, "lead" | "html" | "toc" | "faq"> {
  const lines = body.split("\n");
  const html: string[] = [];
  const toc: { id: string; title: string }[] = [];
  const faq: BlogFaq[] = [];
  let lead = "";
  let inFaq = false;
  let pendingQ: string | null = null;
  let i = 0;

  const para = (text: string) => {
    if (!lead) {
      lead = plain(text);
      return;
    }
    if (inFaq && pendingQ) {
      faq.push({ q: pendingQ, a: plain(text) });
      pendingQ = null;
    } else if (inFaq && faq.length) {
      faq[faq.length - 1] = { ...faq[faq.length - 1], a: `${faq[faq.length - 1].a} ${plain(text)}` };
    }
    html.push(`<p>${inline(text, live)}</p>`);
  };

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    let m: RegExpExecArray | null;
    if ((m = /^##\s+(.+)$/.exec(line))) {
      const title = m[1].trim();
      inFaq = title === FAQ_TITLE;
      const id = inFaq ? "faq" : `s${toc.length + 1}`;
      toc.push({ id, title });
      html.push(`<h2 id="${id}">${inline(title, live)}</h2>`);
      i++;
      continue;
    }
    if ((m = /^###\s+(.+)$/.exec(line))) {
      const title = m[1].trim();
      if (inFaq) pendingQ = plain(title);
      html.push(`<h3>${inline(title, live)}</h3>`);
      i++;
      continue;
    }
    if (/^>\s?/.test(line)) {
      const buf: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ""));
      html.push(`<blockquote><p>${inline(buf.join(" "), live)}</p></blockquote>`);
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i])) items.push(lines[i++].replace(/^[-*]\s+/, ""));
      html.push(`<ul>${items.map((x) => `<li>${inline(x, live)}</li>`).join("")}</ul>`);
      continue;
    }
    if (/^\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\d+[.)]\s+/, ""));
      html.push(`<ol>${items.map((x) => `<li>${inline(x, live)}</li>`).join("")}</ol>`);
      continue;
    }
    if (/^\|.*\|\s*$/.test(line)) {
      const rows: string[][] = [];
      while (i < lines.length && /^\|.*\|\s*$/.test(lines[i])) {
        const row = lines[i++].trim().slice(1, -1).split("|").map((c) => c.trim());
        if (!row.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(row);
      }
      const [head, ...rest] = rows;
      html.push(
        `<div class="st-table"><table><thead><tr>${head.map((c) => `<th>${inline(c, live)}</th>`).join("")}</tr></thead>` +
          `<tbody>${rest.map((r) => `<tr>${r.map((c) => `<td>${inline(c, live)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`,
      );
      continue;
    }
    // Абзац: подряд идущие строки текста.
    const buf: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{2,3}\s|>|[-*]\s|\d+[.)]\s|\|)/.test(lines[i])) buf.push(lines[i++].trim());
    para(buf.join(" "));
  }

  return { lead, html: html.join("\n"), toc: toc.filter((t) => t.id !== "faq"), faq };
}
