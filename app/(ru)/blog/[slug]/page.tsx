import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getBlogPost, getBlogPosts, getRelatedPosts } from "@/components/studio/studio-blog";
import { BLOG_PATH, blogPath, type BlogPost } from "@/components/studio/studio-blog-types";
import { STUDIO_SITE_URL } from "@/components/studio/studio-content";
import { StudioBlogPostPage } from "@/components/studio/studio-page";

/** Страницы есть только у вышедших статей: будущие появятся со сборкой в день выхода. */
export const dynamicParams = false;

export function generateStaticParams() {
  return getBlogPosts().map((p) => ({ slug: p.slug }));
}

const OG = { url: "/studio/og/home.png", width: 1200, height: 630 };

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const post = getBlogPost((await params).slug);
  if (!post) return {};
  const url = `${STUDIO_SITE_URL}${blogPath(post.slug)}`;
  const title = `${post.title} — Студия Леммус`;
  return {
    title,
    description: post.description,
    keywords: [...post.tags],
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      locale: "ru_RU",
      url,
      title: post.title,
      description: post.description,
      publishedTime: post.date,
      section: post.category,
      tags: [...post.tags],
      images: [OG],
    },
    twitter: { card: "summary_large_image", title: post.title, description: post.description, images: [OG.url] },
  };
}

/** Статья, её вопросы-ответы и путь от главной: для расширенного сниппета и для ИИ-поисковиков. */
function jsonLd(post: BlogPost) {
  const url = `${STUDIO_SITE_URL}${blogPath(post.slug)}`;
  const org = { "@type": "Organization", name: "Студия Леммус", alternateName: "Lemmus Studio", url: `${STUDIO_SITE_URL}/` };
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BlogPosting",
        "@id": `${url}#article`,
        headline: post.title,
        description: post.description,
        abstract: post.lead,
        datePublished: post.date,
        dateModified: post.date,
        inLanguage: "ru",
        articleSection: post.category,
        keywords: post.tags.join(", "),
        wordCount: post.words,
        url,
        mainEntityOfPage: url,
        image: `${STUDIO_SITE_URL}${OG.url}`,
        author: org,
        publisher: { ...org, logo: { "@type": "ImageObject", url: `${STUDIO_SITE_URL}/icon.png` } },
        isPartOf: { "@type": "Blog", "@id": `${STUDIO_SITE_URL}${BLOG_PATH}#blog` },
      },
      ...(post.faq.length
        ? [
            {
              "@type": "FAQPage",
              inLanguage: "ru",
              mainEntity: post.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
            },
          ]
        : []),
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Студия Леммус", item: `${STUDIO_SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: "Блог", item: `${STUDIO_SITE_URL}${BLOG_PATH}` },
          { "@type": "ListItem", position: 3, name: post.title, item: url },
        ],
      },
    ],
  };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const post = getBlogPost((await params).slug);
  if (!post) notFound();
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd(post)).replace(/</g, "\\u003c") }} />
      <StudioBlogPostPage post={post} related={getRelatedPosts(post.slug)} />
    </>
  );
}
