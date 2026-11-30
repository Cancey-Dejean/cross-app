import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Frame } from "../../_shared/frame";
import { sourceKeys } from "../../_shared/xref";
import { Explorer } from "../explorer";

// The address names the verse, so wait for the server-rendered page.
export const instant = false;

export function generateStaticParams() {
  return sourceKeys.map((verseKey) => ({ verseKey }));
}

export const metadata: Metadata = { title: "Cross-reference design · Cross App" };

export default async function Page({ params }: { params: Promise<{ verseKey: string }> }) {
  const { verseKey } = await params;
  if (!sourceKeys.includes(verseKey)) notFound();
  return (
    <Frame current="explore">
      <Suspense fallback={<p className="p-6">Loading cross-references…</p>}>
        <Explorer key={verseKey} verseKey={verseKey} />
      </Suspense>
    </Frame>
  );
}
