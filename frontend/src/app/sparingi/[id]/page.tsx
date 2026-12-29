import type { Metadata } from 'next';
import SparingClient from './SparingClient';

// Rendered on first visit, never per row at build time (AGENTS.md, "Pułapki").
export const revalidate = 86400;
export function generateStaticParams() { return []; }

export const metadata: Metadata = { title: 'Sparing', robots: { index: false } };

export default function SparingPage({ params }: { params: { id: string } }) {
  return <SparingClient id={params.id} />;
}
