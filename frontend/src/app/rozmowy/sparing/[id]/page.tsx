import type { Metadata } from 'next';
import RozmowaSkladuClient from './RozmowaSkladuClient';

export const metadata: Metadata = {
  title: 'Rozmowa składu',
  description: 'Rozmowa składu drużyny na sparing w Bojo.',
  robots: { index: false, follow: false },
};

export default function RozmowaSkladuPage() {
  return <RozmowaSkladuClient />;
}
