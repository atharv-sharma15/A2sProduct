import Link from "next/link";
import type { ReactNode } from "react";

export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "[your contact email]";
export const UPDATED = "14 December 2026";

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto min-h-dvh max-w-2xl px-6 py-10 text-white">
      <Link href="/" className="text-sm text-muted underline">
        ← Back to A2S
      </Link>
      <h1 className="display mt-6 text-5xl">{title}</h1>
      <p className="mt-2 text-sm text-muted">Last updated: {UPDATED}</p>
      <div className="mt-8 space-y-4 text-[15px] leading-relaxed text-white/85 [&_a]:underline [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-white [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5">
        {children}
      </div>
    </main>
  );
}
