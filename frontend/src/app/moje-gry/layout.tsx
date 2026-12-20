import type { Metadata } from 'next';

// Your matches: the tab showed the landing page's title (audit G6).
// The page is a client component and cannot export `metadata`. Private view,
// never indexed.
export const metadata: Metadata = {
  title: 'Moje mecze',
  robots: { index: false, follow: false },
};

export default function MojeGryLayout({ children }: { children: React.ReactNode }) {
  return children;
}
