import type { Metadata } from 'next';

// The wizard is a client component and cannot export `metadata`, so the tab
// showed the landing page's title (review 2026-12-18). Not indexed: a form
// behind login (see robots.ts, group 2).
export const metadata: Metadata = {
  title: 'Zorganizuj mecz',
  description: 'Kreator meczu w Bojo: termin, boisko i liczba miejsc, a potem jeden link dla ekipy.',
  robots: { index: false, follow: true },
};

export default function NowyMeczLayout({ children }: { children: React.ReactNode }) {
  return children;
}
