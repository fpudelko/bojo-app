'use client';

import Link from 'next/link';
import Header from '@/components/layout/Header';
import EkranLadowania from '@/components/ui/EkranLadowania';
import { useAdminStan } from '@/lib/admin';

/**
 * Gate for screens only an admin may know about. Children are not mounted
 * until the role is confirmed, so nothing is fetched for anybody else. The
 * real boundary is RLS; this keeps the unfinished module out of sight, hence
 * "no such page" instead of "admins only".
 */
export default function TylkoAdmin({ children }: { children: React.ReactNode }) {
  const jestAdmin = useAdminStan();
  if (jestAdmin) return <>{children}</>;
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Header />
      {jestAdmin === undefined ? <EkranLadowania /> : (
        <main className="flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
          <h1 className="text-2xl font-bold text-white">Nie ma takiej strony</h1>
          <Link href="/" className="font-semibold text-accent-500">Wróć na stronę główną</Link>
        </main>
      )}
    </div>
  );
}
