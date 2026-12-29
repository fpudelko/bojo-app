'use client';

import { useEffect, useMemo } from 'react';
import { useParams } from 'next/navigation';
import Header from '@/components/layout/Header';
import RozmowaWydarzenia from '@/components/events/RozmowaWydarzenia';
import NaglowekRozmowy from '@/components/rozmowy/NaglowekRozmowy';
import { BrakSparingu } from '@/components/sparingi/czesci';
import { useStronaSparingu } from '@/components/sparingi/useStronaSparingu';
import EkranLadowania from '@/components/ui/EkranLadowania';
import { odstepNadPaskiem, styleOknaCzatu, useOknoCzatu, WYSOKOSC_CZATU_BEZ_POMIARU } from '@/lib/oknoCzatu';
import { sportEmoji } from '@/lib/sports';
import { oznaczRozmoweSkladu, rozmowaSkladu, tytulSparingu } from '@/lib/sparingi';

/** Squad chat as a full screen, the twin of `/rozmowy/mecz/[id]`. The database
 *  answers with a squad only to its members. */
export default function RozmowaSkladuClient() {
  const { id } = useParams<{ id: string }>();
  const okno = useOknoCzatu(true);
  const zrodlo = useMemo(() => rozmowaSkladu(id), [id]);
  const { strona, sklad, blad } = useStronaSparingu(id);
  const swoj = !!sklad && (sklad.jestemKapitanem || sklad.mojaOdpowiedz === 'gra');

  useEffect(() => {
    if (!swoj) return;
    oznaczRozmoweSkladu(id);
    return () => oznaczRozmoweSkladu(id);
  }, [swoj, id]);

  if (blad && !strona) return <><Header /><p role="alert" className="p-8 text-center text-slate-300">{blad}</p></>;
  if (strona === undefined) return <EkranLadowania className="min-h-screen" />;
  if (strona === null || !swoj) return <BrakSparingu />;

  return (
    <div className={`flex flex-col overflow-hidden bg-canvas ${WYSOKOSC_CZATU_BEZ_POMIARU}`} style={styleOknaCzatu(okno)}>
      <Header hideMobileBarForUser />
      <main className={`mx-auto flex min-h-0 w-full max-w-lg flex-1 flex-col overflow-hidden px-4 pt-4 ${odstepNadPaskiem(okno)}`}>
        <NaglowekRozmowy
          tytul={`Skład ${sklad.nazwa}`} podtytul={`Otwórz sparing · ${tytulSparingu(strona.sparing, strona.rywal)}`}
          href={`/sparingi/${id}`} awatar={<span className="text-white">{sportEmoji(strona.sparing.sport)}</span>}
        />
        <div className="mt-2 min-h-0 flex-1"><RozmowaWydarzenia eventId={id} zrodlo={zrodlo} podpowiedz="Napisz do składu…" klawiatura={okno.klawiatura} /></div>
      </main>
    </div>
  );
}
