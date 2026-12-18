import type { Metadata } from 'next';

// The page itself is a client component and cannot export `metadata`, so the
// tab showed the landing page's title (review 2026-12-18). Never indexed:
// robots.ts already blocks crawling, this says the same to anyone who lands
// here from a link.
export const metadata: Metadata = {
  title: 'Zaloguj się',
  description: 'Zaloguj się do Bojo przez Google, e-mailem albo linkiem bez hasła.',
  robots: { index: false, follow: true },
};

export default function LogowanieLayout({ children }: { children: React.ReactNode }) {
  return children;
}
