import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { STUDIO_SITE_URL } from "@/components/studio/studio-content";
import { LEGAL_DOCS, LEGAL_DRAFT, legalPath } from "@/components/studio/studio-legal";
import { StudioLegalPage } from "@/components/studio/studio-page";

export const dynamicParams = false;

export function generateStaticParams() {
  return LEGAL_DOCS.map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const doc = LEGAL_DOCS.find((d) => d.slug === slug);
  if (!doc) return {};
  const url = `${STUDIO_SITE_URL}${legalPath(doc.slug)}`;
  return {
    title: `${doc.title} — Студия Леммус`,
    description: doc.description,
    alternates: { canonical: url },
    // Черновик с незаполненными реквизитами не должен попасть в поиск.
    robots: LEGAL_DRAFT ? { index: false, follow: false } : undefined,
  };
}

export default async function LegalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!LEGAL_DOCS.some((d) => d.slug === slug)) notFound();
  return <StudioLegalPage slug={slug} />;
}
