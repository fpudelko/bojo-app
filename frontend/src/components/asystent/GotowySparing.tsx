'use client';

import { useState } from 'react';
import { useNumerKapitana } from '@/components/sparingi/czesci';
import { opisDaty } from '@/lib/eventDates';
import { formatTekst, kiedyTekst, kosztTekst, poziomTekst, type DaneSparingu } from '@/lib/sparingi';
import { sportLabel } from '@/lib/sports';
import KartaGotowe from './KartaGotowe';

const wielka = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The sparing to approve. Separate from the other two cards because the
 *  captain's number has to be confirmed first, exactly as in the form. */
export default function GotowySparing({ dane, onUtworz, tworze }: { dane: DaneSparingu; onUtworz: () => Promise<void>; tworze: boolean }) {
  const numer = useNumerKapitana(dane.wymagaTelefonu, 'Rywal zobaczy go dopiero, gdy zaakceptujesz jego drużynę.');
  const [sprawdzam, setSprawdzam] = useState(false);

  const opublikuj = async () => {
    setSprawdzam(true);
    try { if (await numer.przygotuj()) await onUtworz(); } finally { setSprawdzam(false); }
  };

  return (
    <>
      <KartaGotowe
        tytul={`${dane.druzyna} szuka rywala`}
        wiersze={[
          dane.data ? `${opisDaty(dane.data).split(' · ')[0]}, ${dane.godzina}` : `${kiedyTekst(dane.kiedy)}, termin do ustalenia z rywalem`,
          dane.miejsce,
          `${sportLabel(dane.sport)}, ${formatTekst(dane.naStrone)}, ${poziomTekst(dane.poziom).toLowerCase()}`,
          wielka(kosztTekst(dane)),
          dane.publiczny ? 'Publiczny, każda drużyna może się zgłosić' : 'Prywatny, tylko z linku',
          'Tylko dla drużyn dorosłych (18+)',
        ]}
        przycisk="Opublikuj sparing"
        onUtworz={() => void opublikuj()}
        tworze={tworze || sprawdzam}
      >
        {numer.pole && <div className="mt-4">{numer.pole}</div>}
      </KartaGotowe>
      {numer.okno}
    </>
  );
}
