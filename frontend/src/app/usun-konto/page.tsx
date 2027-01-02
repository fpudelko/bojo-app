import type { Metadata } from 'next';
import Link from 'next/link';
import StronaZasad from '@/components/legal/StronaZasad';
import { USUN_KONTO, USUN_KONTO_LEAD } from '@/content/bezpieczenstwo';

export const metadata: Metadata = {
  title: 'Usunięcie konta w Bojo',
  description: 'Jak usunąć konto w Bojo, co znika od razu, a co zostaje bez związku z Tobą.',
  alternates: { canonical: '/usun-konto' },
};

export default function UsunKontoPage() {
  return (
    <StronaZasad tytul="Usunięcie konta" lead={USUN_KONTO_LEAD} sekcje={USUN_KONTO}>
      <Link href="/profil" className="mb-10 flex min-h-[48px] items-center justify-center rounded-xl border border-slate-600 px-4 text-base font-semibold text-white hover:bg-white/5">
        Przejdź do Profilu
      </Link>
    </StronaZasad>
  );
}
