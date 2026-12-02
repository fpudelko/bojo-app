import type { Metadata } from 'next';
import PlakatClient from './PlakatClient';

// Plakat turnieju do wydruku (A4/A3) z kodem QR do wyników na żywo.
// Publiczny jak strona turnieju, ale bez indeksowania: to kartka do druku,
// nie strona do wyszukiwarki.
export const metadata: Metadata = {
  title: 'Plakat turnieju',
  robots: { index: false, follow: false },
};

export default function PlakatTurniejuPage() {
  return <PlakatClient />;
}
