import type { Metadata } from 'next';

// Profile: the tab showed the landing page's title (audit G6).
// The page is a client component and cannot export `metadata`. Private view,
// never indexed.
export const metadata: Metadata = {
  title: 'Twój profil',
  robots: { index: false, follow: false },
};

export default function ProfilLayout({ children }: { children: React.ReactNode }) {
  return children;
}
