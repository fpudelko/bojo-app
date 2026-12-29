import type { Metadata } from 'next';
import NowySparingClient from './NowySparingClient';

export const metadata: Metadata = { title: 'Szukamy rywala', robots: { index: false } };

export default function NowySparingPage() {
  return <NowySparingClient />;
}
