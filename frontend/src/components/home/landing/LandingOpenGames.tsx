import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { getPublicEvents } from '@/lib/events';
import { czyPrzedStartemWPolsce } from '@/lib/czasPolski';
import { EventBrowseCard } from '@/components/EventBrowseCard';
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
  const events = await getPublicEvents().catch(() => []);

  const openEvents = events.filter((e) => {
    if (e.status === 'cancelled') return false;
    const taken = e.participantsCount ?? 0;
    // Czas POLSKI, nie strefa procesu: to jest komponent serwerowy, a serwer
    // stoi na UTC — `isEventJoinable()` pokazywało tu latem mecz przez dwie
    // godziny po jego starcie (W-3, docs/faza1-przejscie-e2e-plan.md).
    return czyPrzedStartemWPolsce(e.date, e.time) && taken < e.maxPlayers;
  });

  if (openEvents.length === 0) return null;

  return (
    <section className={SEKCJA}>
      <div className={KONTENER}>
        <NaglowekSekcji
          nadtytul="Otwarte mecze"
          tytul="Możesz dołączyć już dziś"
          prawo={(
            <Link href="/wydarzenia" className={LINK_SEKCJI}>
              Wszystkie <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        />
        <div className="mt-8 max-w-3xl space-y-3">
          {openEvents.slice(0, 3).map((e) => (
            <EventBrowseCard key={e.id} event={e} />
          ))}
        </div>
      </div>
    </section>
  );
}
