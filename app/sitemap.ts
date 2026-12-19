import type { MetadataRoute } from "next";

import { STUDIO_SITE_URL } from "@/components/studio/studio-content";
import { STUDIO_CASES } from "@/components/studio/studio-cases";
import { LOCALES, LOCALE_HTML, LOCALE_PATH } from "@/components/studio/studio-i18n";
import { PROMO_PATH } from "@/components/studio/studio-promo";
import { pricingPath } from "@/components/studio/studio-pricing";
import { servicesPath } from "@/components/studio/studio-services";
import { STUDIO_CITIES } from "@/components/studio/studio-city";
import { LEGAL_DOCS, LEGAL_DRAFT, legalPath } from "@/components/studio/studio-legal";
import { getBlogPosts } from "@/components/studio/studio-blog";
import { BLOG_PATH, blogPath } from "@/components/studio/studio-blog-types";

export const dynamic = "force-static";

/** Три языковые версии главной, услуг и цен (у каждой — ссылки на остальные, hreflang), городские страницы, кейсы, промо-игры и блог. */
export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  const languages = Object.fromEntries(LOCALES.map((l) => [LOCALE_HTML[l], `${STUDIO_SITE_URL}${LOCALE_PATH[l]}`]));
  const pages: MetadataRoute.Sitemap = LOCALES.map((l) => ({
    url: `${STUDIO_SITE_URL}${LOCALE_PATH[l]}`,
    lastModified,
    changeFrequency: "monthly",
    priority: l === "ru" ? 1 : 0.8,
    alternates: { languages },
  }));
  const cases: MetadataRoute.Sitemap = STUDIO_CASES.map((c) => ({
    url: `${STUDIO_SITE_URL}/cases/${c.slug}/`,
    lastModified,
    changeFrequency: "monthly",
    priority: 0.7,
  }));
  const works: MetadataRoute.Sitemap = LOCALES.map((l) => ({
    url: `${STUDIO_SITE_URL}${LOCALE_PATH[l]}works/`,
    lastModified,
    changeFrequency: "monthly",
    priority: 0.8,
  }));
  const promo: MetadataRoute.Sitemap = [{ url: `${STUDIO_SITE_URL}${PROMO_PATH}`, lastModified,
    changeFrequency: "monthly", priority: 0.8 }];
  // Страницы услуг и цен есть на всех языках: у каждой версии ссылки на остальные.
  const translated: MetadataRoute.Sitemap = [servicesPath, pricingPath].flatMap((path) => {
    const languages = Object.fromEntries(LOCALES.map((l) => [LOCALE_HTML[l], `${STUDIO_SITE_URL}${path(l)}`]));
    return LOCALES.map((l) => ({
      url: `${STUDIO_SITE_URL}${path(l)}`,
      lastModified,
      changeFrequency: "monthly" as const,
      priority: 0.8,
      alternates: { languages },
    }));
  });
  const cities: MetadataRoute.Sitemap = STUDIO_CITIES.map((c) => ({
    url: `${STUDIO_SITE_URL}/${c.slug}/`,
    lastModified,
    changeFrequency: "monthly",
    priority: 0.9,
  }));
  // Документы попадают в карту сайта, только когда реквизиты оператора заполнены (не черновик).
  const legal: MetadataRoute.Sitemap = LEGAL_DRAFT
    ? []
    : [`${STUDIO_SITE_URL}/legal/`, ...LEGAL_DOCS.map((d) => `${STUDIO_SITE_URL}${legalPath(d.slug)}`)].map((url) => ({ url, lastModified, changeFrequency: "yearly" as const, priority: 0.3 }));
  // Блог: только вышедшие статьи (будущие появятся в карте со сборкой в день выхода).
  const posts = getBlogPosts();
  const blog: MetadataRoute.Sitemap = [
    { url: `${STUDIO_SITE_URL}${BLOG_PATH}`, lastModified: posts[0] ? new Date(posts[0].date) : lastModified, changeFrequency: "daily", priority: 0.7 },
    ...posts.map((p) => ({ url: `${STUDIO_SITE_URL}${blogPath(p.slug)}`, lastModified: new Date(p.date), changeFrequency: "monthly" as const, priority: 0.6 })),
  ];
  return [...pages, ...cities, ...works, ...translated, ...promo, ...cases, ...blog, ...legal];
}
