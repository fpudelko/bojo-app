import type { Metadata } from 'next';
import TvClient from './TvClient';

// KRÓTKI ADRES TABLICY NA TELEWIZOR (2026-11-30). Wpisanie pilotem długiego
// adresu turnieju w przeglądarce smart TV jest nierealne; `bojo.pl/tv` ma
// pięć znaków po kropce i prowadzi do listy dzisiejszych turniejów.
export const metadata: Metadata = {
  title: 'Tablica na telewizor',
  robots: { index: false },
};

export default function Page() {
  return <TvClient />;
}
