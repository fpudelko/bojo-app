import type { Metadata } from 'next';
import RaportClient from './RaportClient';

// Raport turnieju do pobrania jako PDF (migracja 216): dla admina, a dla
// organizatora po udostępnieniu statystyk. Dostępu pilnuje baza; strona bez
// indeksowania, bo to dokument, nie strona do wyszukiwarki.
export const metadata: Metadata = {
  title: 'Raport turnieju',
  robots: { index: false, follow: false },
};

export default function RaportTurniejuPage() {
  return <RaportClient />;
}
