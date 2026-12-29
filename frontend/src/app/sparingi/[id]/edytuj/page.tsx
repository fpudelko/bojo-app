import type { Metadata } from 'next';
import EdytujSparingClient from './EdytujSparingClient';

export const revalidate = 86400;
export function generateStaticParams() { return []; }

export const metadata: Metadata = { title: 'Zmień sparing', robots: { index: false } };

export default function EdytujSparingPage({ params }: { params: { id: string } }) {
  return <EdytujSparingClient id={params.id} />;
}
