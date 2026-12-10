import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { MAKIETY, znajdzMakiete } from '@/components/makiety/rejestr';

export const dynamicParams = false;

export function generateStaticParams() {
  return MAKIETY.map((x) => ({ ekran: x.slug }));
}

export function generateMetadata({ params }: { params: { ekran: string } }): Metadata {
  const z = znajdzMakiete(params.ekran);
  return { title: z ? `Makieta: ${z.makieta.tytul}` : 'Makieta' };
}

export default function MakietaPage({ params }: { params: { ekran: string } }) {
  const z = znajdzMakiete(params.ekran);
  if (!z) notFound();
  const { makieta, poprzednia, nastepna } = z;
  const przycisk = 'flex h-9 w-6 items-center justify-center text-base font-bold text-white';
  return (
    <>
      <makieta.Ekran />
      {/* Review controls: a slim strip on the right edge, away from headers and bottom bars. */}
      <nav aria-label="Przełączanie makiet" className="fixed right-0 top-1/2 z-50 flex -translate-y-1/2 flex-col overflow-hidden rounded-l-lg bg-black/40 opacity-70 backdrop-blur transition hover:opacity-100">
        {poprzednia ? <Link href={`/makiety/${poprzednia.slug}`} aria-label={`Poprzednia: ${poprzednia.tytul}`} className={przycisk}>‹</Link> : <span className={`${przycisk} opacity-30`}>‹</span>}
        <Link href="/makiety" aria-label="Spis makiet" className={`${przycisk} text-[10px]`}>{MAKIETY.indexOf(makieta) + 1}</Link>
        {nastepna ? <Link href={`/makiety/${nastepna.slug}`} aria-label={`Następna: ${nastepna.tytul}`} className={przycisk}>›</Link> : <span className={`${przycisk} opacity-30`}>›</span>}
      </nav>
    </>
  );
}
