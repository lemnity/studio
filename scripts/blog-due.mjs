#!/usr/bin/env node
/**
 * Контент-завод блога: какие статьи уже должны быть на сайте и каких там ещё нет.
 *
 *   node scripts/blog-due.mjs            — список вышедших статей (дата ≤ сегодня по Москве)
 *   node scripts/blog-due.mjs --missing  — вышедшие статьи, которых нет в живой карте сайта
 *   node scripts/blog-due.mjs --queue    — вся очередь с датами
 *
 * Используется в .github/workflows/blog-publish.yml: сборка и выкладка идут, только когда --missing
 * что-то вернул. Пишет адреса по одному на строку.
 */
import fs from "node:fs";
import path from "node:path";

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://lemmus.studio").replace(/\/+$/, "");
const dir = path.join(process.cwd(), "content", "blog");
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Moscow", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

const posts = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith(".md") && !f.startsWith("_"))
  .map((f) => {
    const date = /^date:\s*(\d{4}-\d{2}-\d{2})\s*$/m.exec(fs.readFileSync(path.join(dir, f), "utf8"))?.[1];
    if (!date) throw new Error(`${f}: нет даты`);
    return { slug: f.slice(0, -3), date, url: `${SITE}/blog/${f.slice(0, -3)}/` };
  })
  .sort((a, b) => a.date.localeCompare(b.date));

const arg = process.argv[2];
if (arg === "--queue") {
  for (const p of posts) console.log(`${p.date}  ${p.date <= today ? "вышла " : "ждёт  "}  ${p.slug}`);
} else {
  const due = posts.filter((p) => p.date <= today);
  let out = due;
  if (arg === "--missing") {
    const res = await fetch(`${SITE}/sitemap.xml`, { headers: { "user-agent": "lemmus-blog-publish" } });
    const live = res.ok ? await res.text() : "";
    out = due.filter((p) => !live.includes(p.url));
  }
  for (const p of out) console.log(p.url);
}
