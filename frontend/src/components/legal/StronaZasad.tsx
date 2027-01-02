import Link from 'next/link';
import Header from '@/components/layout/Header';
import { LegalSection } from '@/components/legal/LegalSection';
import { LEGAL } from '@/lib/legal';
import type { SekcjaZasad } from '@/content/bezpieczenstwo';

/** The address is written inside sentences; here it becomes a link. */
function ZMailem({ tekst }: { tekst: string }) {
  const [przed, po] = tekst.split(LEGAL.contactEmail);
  if (po === undefined) return <>{tekst}</>;
  return <>{przed}<a href={`mailto:${LEGAL.contactEmail}`} className="text-primary-600 hover:underline">{LEGAL.contactEmail}</a>{po}</>;
}

/** Shared by /bezpieczenstwo and /usun-konto. */
export default function StronaZasad({ tytul, lead, sekcje, children }: {
  tytul: string; lead: string; sekcje: readonly SekcjaZasad[]; children?: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-900">
      <Header />
      <main className="flex-1 max-w-2xl mx-auto w-full px-4 py-10">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-2">{tytul}</h1>
        <p className="mb-8 text-base leading-relaxed text-slate-600 dark:text-slate-300">{lead}</p>
        {children}
        {sekcje.map((s) => (
          <LegalSection key={s.tytul} title={s.tytul}>
            {s.akapity.map((a) => <p key={a}><ZMailem tekst={a} /></p>)}
            {s.lista && <ul className="list-disc space-y-1 pl-5">{s.lista.map((l) => <li key={l}>{l}</li>)}</ul>}
          </LegalSection>
        ))}
        <p className="mt-10 border-t border-slate-200 pt-6 text-center text-xs text-slate-400 dark:border-slate-700">
          <Link href="/regulamin" className="inline-block py-2 hover:text-slate-300">Regulamin</Link>{' · '}
          <Link href="/prywatnosc" className="inline-block py-2 hover:text-slate-300">Polityka prywatności</Link>
        </p>
      </main>
    </div>
  );
}
