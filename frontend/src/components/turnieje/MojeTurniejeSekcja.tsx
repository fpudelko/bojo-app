'use client';

// „Twoje turnieje” na `/moje-gry` (2026-11-22, prośba właściciela): turniej,
// w którego drużynie grasz, który organizujesz albo obserwujesz, stoi na
// koncie jako karta, nie tylko jako wejście „🏆 Turnieje”. Bez turniejów
// zostaje samo wejście (dla tych, którzy w ogóle widzą moduł).
//
// Since 2026-12-05 cards only: the "🏆 Turnieje" / "Wszystkie turnieje" link
// went away, the bottom bar has a Turnieje tab. No tournaments → nothing.
// ONE card (master, 2026-12-05): three organised tournaments filled the screen.
import { useEffect, useState } from 'react';
import { getMojeTurniejeZRola, turniejeNaMojeMecze, turniejNaMojeMecze, type MojTurniej } from '@/lib/turnieje';
import { terazWPolsce } from '@/lib/czasPolski';
import KartaTurnieju from './KartaTurnieju';

export default function MojeTurniejeSekcja({ userId }: { userId: string | null }) {
  const [moje, setMoje] = useState<MojTurniej[]>([]);

  useEffect(() => {
    if (!userId) { setMoje([]); return; }
    let aktualne = true;
    getMojeTurniejeZRola(userId)
      .then((lista) => { if (aktualne) setMoje(turniejeNaMojeMecze(lista, terazWPolsce().data)); })
      .catch(() => { if (aktualne) setMoje([]); });
    return () => { aktualne = false; };
  }, [userId]);

  const pokazany = turniejNaMojeMecze(moje, terazWPolsce().data);
  if (!pokazany) return null;

  return (
    <section className="space-y-2" aria-label="Twoje turnieje">
      {/* Sama karta, bez nagłówka „Twoje turnieje” (2026-11-28): rola
          („Organizujesz”, „Grasz w …”) stoi już na karcie. */}
      <KartaTurnieju t={pokazany.turniej} rola={pokazany.rola} druzyna={pokazany.druzyna} />
    </section>
  );
}
