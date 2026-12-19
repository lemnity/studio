import type { Metadata } from "next";

import { STUDIO_SITE_URL } from "@/components/studio/studio-content";
import { LEGAL_DRAFT } from "@/components/studio/studio-legal";
import { StudioLegalIndexPage } from "@/components/studio/studio-page";

export const metadata: Metadata = {
  title: "Документы — Студия Леммус",
  description: "Политика обработки персональных данных, согласия, политика cookie, условия использования и реквизиты Студии Леммус.",
  alternates: { canonical: `${STUDIO_SITE_URL}/legal/` },
  robots: LEGAL_DRAFT ? { index: false, follow: false } : undefined,
};

export default function LegalIndexPage() {
  return <StudioLegalIndexPage />;
}
