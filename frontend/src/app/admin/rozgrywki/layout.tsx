import type { Metadata } from 'next';
import TylkoAdmin from '@/components/rezerwacje/TylkoAdmin';

export const metadata: Metadata = { title: 'Bojo', robots: { index: false, follow: false } };

// Draft of one person (owner's decision, 2026-12-28). On purpose there is no
// entry in lib/adminLinks.ts: other admins would see it.
export default function Layout({ children }: { children: React.ReactNode }) {
  return <TylkoAdmin>{children}</TylkoAdmin>;
}
