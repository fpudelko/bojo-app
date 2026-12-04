import type { Metadata } from 'next';
import InstrukcjaClient from './InstrukcjaClient';

// Instrukcja dla kapitanów i zawodników (A4 do wydruku albo PDF na WhatsAppa).
// Publiczna jak strona turnieju, bez indeksowania: to kartka, nie strona do wyszukiwarki.
export const metadata: Metadata = {
  title: 'Instrukcja dla drużyn',
  robots: { index: false, follow: false },
};

export default function InstrukcjaTurniejuPage() {
  return <InstrukcjaClient />;
}
