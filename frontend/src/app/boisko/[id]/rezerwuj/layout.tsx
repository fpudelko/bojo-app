import type { Metadata } from 'next';
import TylkoAdmin from '@/components/rezerwacje/TylkoAdmin';

export const metadata: Metadata = { title: 'Rezerwacja obiektu', robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <TylkoAdmin>{children}</TylkoAdmin>;
}
