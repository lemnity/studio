import type { Metadata } from "next";

import { getBlogPosts } from "@/components/studio/studio-blog";
import { BLOG_PATH, blogPath } from "@/components/studio/studio-blog-types";
import { STUDIO_SITE_URL } from "@/components/studio/studio-content";
import { StudioBlogIndexPage } from "@/components/studio/studio-page";

const TITLE = "Блог о сайтах, дизайне, брендинге и играх — Студия Леммус";
const DESCRIPTION =
  "Практика студии разработки: сколько стоит сайт, как подготовить ТЗ, UX, брендинг, промо-игры, ИИ-ассистенты и SEO. Новая статья раз в три дня.";
const URL = `${STUDIO_SITE_URL}${BLOG_PATH}`;
const OG = { url: "/studio/og/home.png", width: 1200, height: 630 };

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: URL, types: { "application/rss+xml": `${URL}rss.xml` } },
  openGraph: { type: "website", locale: "ru_RU", url: URL, title: TITLE, description: DESCRIPTION, images: [OG] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: [OG.url] },
};

export default function BlogIndexPage() {
  const posts = getBlogPosts();
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Blog",
        "@id": `${URL}#blog`,
        name: "Блог Студии Леммус",
        description: DESCRIPTION,
        url: URL,
        inLanguage: "ru",
        publisher: { "@type": "Organization", name: "Студия Леммус", url: `${STUDIO_SITE_URL}/` },
        blogPost: posts.map((p) => ({
          "@type": "BlogPosting",
          headline: p.title,
          description: p.description,
          datePublished: p.date,
          url: `${STUDIO_SITE_URL}${blogPath(p.slug)}`,
        })),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Студия Леммус", item: `${STUDIO_SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: "Блог", item: URL },
        ],
      },
    ],
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <StudioBlogIndexPage posts={posts} />
    </>
  );
}
