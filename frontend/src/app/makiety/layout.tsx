import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { HideBottomNav } from '@/lib/bottomNavVisibility';

// Design mockups (direction "A", scoreboard look) to be reviewed on Vercel
// previews and locally. Not a feature: hidden on production, never indexed.
// See docs/makiety.md.
export const metadata: Metadata = {
  title: 'Makiety',
  robots: { index: false, follow: false },
};

export default function MakietyLayout({ children }: { children: React.ReactNode }) {
  if (process.env.VERCEL_ENV === 'production') notFound();
  return (
    <>
      <HideBottomNav />
      {children}
    </>
  );
}
