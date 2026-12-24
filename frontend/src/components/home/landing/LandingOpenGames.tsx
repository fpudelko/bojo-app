import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { EventBrowseCard } from '@/components/EventBrowseCard';
import { pobierzOtwarteMecze } from './otwarteMecze';
import { pobierzLiczbyBojo } from './liczbyBojo';
import KartaCyklu from '@/components/turnieje/KartaCyklu';
import { getCykle, zwinCykle } from '@/lib/turniejCykle';
import KartaTurnieju from '@/components/turnieje/KartaTurnieju';
import NaglowekSekcji, { KONTENER, LINK_SEKCJI, SEKCJA } from './NaglowekSekcji';

/**
 * Proof, not promise: shows real open games when there are any.
 *
 * Server component, nie kliencki ze stanem `loading` — do 2026-08-24 dane
 * dociągały się w `useEffect`, więc ta sekcja nie istniała w HTML pierwszej
 * odpowiedzi serwera: strona główna nie miała ani jednego linku do meczu
 * w tym, co dostaje robot (docs/seo-geo-strategia.md, D18). `relation` na
 * karcie zostaje bez wartości: to jest landing wyłącznie dla NIEZALOGOWANYCH
 * (HomeSwitch w app/page.tsx), więc dla każdego odwiedzającego wynik
 * `useMyParticipation()` i tak zawsze był `undefined` — ten sam stan, tylko
 * liczony po stronie klienta zamiast wprost.
 *
 * Puste zapytanie nadal renderuje `null`: pusta/szkieletowa sekcja na zimnej
 * bazie mówiłaby pierwszy raz odwiedzającemu, że produkt jest pusty.
 */
export default async function LandingOpenGames() {
  const [openEvents, liczby] = await Promise.all([pobierzOtwarteMecze(), pobierzLiczbyBojo()]);
  const mecze = openEvents.slice(0, 3);
  // Fewer than three open matches (audit 2026-12-10): the section looked
  // dead with one card, while tournaments next door were taking teams.
  const cykle = await getCykle(liczby.wolneTurnieje.map((t) => t.cyklId)).catch(() => []);
  const turnieje = zwinCykle(liczby.wolneTurnieje, cykle).slice(0, 3 - mecze.length);

  if (mecze.length === 0 && turnieje.length === 0) return null;

  const tytul = turnieje.length === 0
    ? (mecze.length === 1 ? 'Najbliższy otwarty mecz' : 'Najbliższe otwarte mecze')
    : mecze.length === 0 ? 'Turnieje z wolnymi miejscami' : 'Gdzie można dołączyć';

  return (
    <section className={SEKCJA}>
      <div className={KONTENER}>
        <NaglowekSekcji
          nadtytul={turnieje.length === 0 ? 'Otwarte mecze' : 'Otwarte zapisy'}
          tytul={tytul}
          prawo={(
            <Link href={mecze.length === 0 ? '/turnieje' : '/mapa?gry=1'} className={LINK_SEKCJI}>
              Wszystkie <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        />
        <div className="mt-8 max-w-3xl space-y-3">
          {mecze.map((e) => (
            <EventBrowseCard key={e.id} event={e} />
          ))}
          {turnieje.map((p) => (p.typ === 'cykl'
            ? <KartaCyklu key={p.cykl.id} cykl={p.cykl} turnieje={p.turnieje} />
            : <KartaTurnieju key={p.turniej.id} t={p.turniej} />
          ))}
        </div>
      </div>
    </section>
  );
}
