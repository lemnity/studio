/**
 * /blog/rss.xml — лента блога (RSS 2.0): её читают Яндекс, агрегаторы и ИИ-краулеры, узнающие о новых
 * статьях. В статической сборке становится файлом out/blog/rss.xml.
 */

import { getBlogPost, getBlogPosts } from "@/components/studio/studio-blog";
import { BLOG_PATH, blogPath } from "@/components/studio/studio-blog-types";
import { STUDIO_SITE_URL } from "@/components/studio/studio-content";

export const dynamic = "force-static";

const x = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const rfc822 = (iso: string) => new Date(`${iso}T06:00:00+03:00`).toUTCString();

export function GET() {
  const posts = getBlogPosts().slice(0, 30);
  const items = posts.map((p) => {
    const url = `${STUDIO_SITE_URL}${blogPath(p.slug)}`;
    const full = getBlogPost(p.slug);
    return [
      "<item>",
      `<title>${x(p.title)}</title>`,
      `<link>${url}</link>`,
      `<guid isPermaLink="true">${url}</guid>`,
      `<pubDate>${rfc822(p.date)}</pubDate>`,
      `<category>${x(p.category)}</category>`,
      `<description>${x(full?.lead || p.description)}</description>`,
      "</item>",
    ].join("");
  });
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "<channel>",
    "<title>Блог Студии Леммус</title>",
    `<link>${STUDIO_SITE_URL}${BLOG_PATH}</link>`,
    `<atom:link href="${STUDIO_SITE_URL}${BLOG_PATH}rss.xml" rel="self" type="application/rss+xml"/>`,
    "<description>Сайты, интерфейсы, брендинг, игры, ИИ и SEO — практика студии разработки</description>",
    "<language>ru</language>",
    posts[0] ? `<lastBuildDate>${rfc822(posts[0].date)}</lastBuildDate>` : "",
    ...items,
    "</channel>",
    "</rss>",
  ].join("\n");
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
