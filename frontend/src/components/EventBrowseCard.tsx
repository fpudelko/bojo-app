'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { format, parseISO } from 'date-fns';
import { pl } from 'date-fns/locale';
import { Crown, MessageCircle, Share2 } from 'lucide-react';
import { eventUrl, shareEvent, tekstBrakujacych } from '@/lib/eventShare';
import { track } from '@/lib/analytics';
import type { EventItem } from '@/types';
import type { MyEventStatus, MyEventRelation } from '@/lib/events';
import { sportColor } from '@/lib/sports';
import { miejsceZMiastem } from '@/lib/utils';
import { eventDisplayTitle } from '@/lib/eventTitle';
import { timeUntil } from './EventListCard';
import { isUpcoming } from './EventCard';
import { withCount } from '@/lib/plural';
import { plakietkaStanuZapisow, kolorPaskaStanuZapisow } from '@/lib/stanZapisow';
import KolumnaBoiska from '@/components/ui/KolumnaBoiska';
import { usePoMontazu } from '@/lib/usePoMontazu';

/**
 * Participation status → the bottom-right slot, where "Dołącz →" normally sits.
 * This is "my standing / what's next", one value at a time.
 *
 * Ownership is deliberately NOT in here: it's a separate axis rendered as a tag
 * in the meta row, so a match you organize AND play shows both.
 */
// „GRASZ" JEST WYPEŁNIONE, reszta to blade obwódki — i to jest celowa
// nierówność. Na liście własnych meczów pytanie brzmi „w których z nich
// naprawdę gram", a blada plakietka w prawym dolnym rogu odpowiadała na nie
// dopiero po wpatrzeniu się (zgłoszone wprost). Pozostałe stany są słabsze,
// bo znaczą „jesteś obok meczu", nie „jesteś w składzie".
//
// Zieleń, nie różowy/niebieski/pomarańczowy: te trzy mają w całej apce
// zarezerwowane znaczenia (wiadomości / wymaga akceptacji / nowość), a udział
// w składzie nie jest żadnym z nich — to stan, tak samo jak zielony licznik
// nadchodzących meczów na ikonie „Mecze" (AGENTS.md, Konwencje).
const STATUS_CHIP: Partial<Record<MyEventStatus, { label: string; cls: string }>> = {
  playing:   { label: 'Grasz ✓',              cls: 'bg-primary-700 text-white border-primary-700' },
  reserve:   { label: 'Rezerwa',              cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  observing: { label: 'Obserwujesz',          cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  pending:   { label: 'Czeka na akceptację',  cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  invited:   { label: 'Odpowiedz →',        cls: 'bg-accent-100 text-primary-900 border-accent-200' },
};

// Past-tense labels for the history tab — "Grasz ✓" on an already-played match
// reads wrong, so a match that has happened gets its own wording.
const PAST_STATUS_CHIP: Partial<Record<MyEventStatus, { label: string; cls: string }>> = {
  playing:   { label: 'Zagrałeś',       cls: 'bg-green-50 text-green-700 border-green-200' },
  reserve:   { label: 'Byłeś rezerwą',  cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  observing: { label: 'Obserwowałeś',   cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  pending:   { label: 'Nie zaakceptowano', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

/** Compact list-view card with left sport-color border accent. Used on /wydarzenia. */
export function EventBrowseCard({ event, distance, relation, unreadMessages, odznakiOrganizatora }: {
  event: EventItem; distance?: number; relation?: MyEventRelation;
  /** Nieprzeczytane wiadomości w rozmowie tego meczu — wyłącznie dla kogoś,
   *  kto gra, organizuje albo jest na rezerwie (nie dla „obserwuję" ani
   *  „czeka na akceptację", patrz `getMyActiveEventIds()` w `lib/events.ts`).
   *  Różowy = zawsze wiadomości w tej apce (patrz AGENTS.md, Konwencje). */
  unreadMessages?: number;
  /** Ten konkretny mecz jest nowy od ostatniej wizyty na liście/w ekipie —
   *  pomarańczowa kropka na ikonie sportu, ten sam ślad co zbiorcza kropka
   *  na `/wydarzenia`/karcie ekipy (patrz AGENTS.md, Konwencje: pomarańczowy
   *  = „nowość"). Bez tego zbiorcza kropka nie miała jak wskazać, KTÓRY
   *  konkretnie wpis na liście jest nowy — zgłoszone wprost. */
  isNew?: boolean;
  /** Plakietka dla ORGANIZATORA: ile próśb o dołączenie czeka na decyzję.
   *  Opt-in, bo poza `/moje-gry` ta liczba nie ma komu służyć — na publicznej
   *  liście czy na mapie karta odpowiada na „czy mogę tu zagrać", nie na
   *  „co mam do ogarnięcia".
   *
   *  Zastąpiły DWIE OSOBNE SEKCJE („Czekają na Twoją decyzję", „Brakuje
   *  graczy"), które kroiły tę samą listę nadchodzących meczów co lista
   *  główna. Mecz organizowany, bez kompletu i z prośbą o dołączenie
   *  pojawiał się przez to na jednym ekranie TRZY RAZY. Fakt o meczu należy
   *  do karty meczu, nie do własnego nagłówka. */
  odznakiOrganizatora?: boolean;
}) {
  const pokazNieprzeczytane = !!unreadMessages && unreadMessages > 0
    && !!relation && (relation.isOrganizer || relation.status === 'playing' || relation.status === 'reserve');

  // Świadomie TYLKO prośby. „Brakuje N" też tu kiedyś było i wyleciało:
  // karta mówi to samo już trzy razy — paskiem postępu, licznikiem
  // „7/10 graczy" i bursztynową plakietką „3 wolne miejsca". Czwarta kopia
  // tej samej liczby nic nie dodawała, a zabierała miejsce tytułowi.
  const ilePrósb = relation?.isOrganizer && odznakiOrganizatora
    ? (event.pendingApprovalCount ?? 0)
    : 0;
  const color = sportColor(event.sport);
  const router = useRouter();
  // Not useToast(): the card also renders outside the provider (SSR test,
  // server-rendered home sections), where that hook throws.
  const [skopiowano, setSkopiowano] = useState(false);
  // Etykiety WZGLĘDNE („Dzisiaj”, „Jutro”, „za 2 h”) zależą od „teraz” i od
  // strefy czasowej. Karta renderuje się też na serwerze (sekcja „Możesz
  // dołączyć już dziś” na stronie głównej), a serwer liczy w UTC — tekst
  // różnił się od pierwszego renderu u gracza w Warszawie i React wyrzucał
  // cały HTML strony głównej (W-3, docs/faza1-przejscie-e2e-plan.md). Do
  // montażu karta pokazuje datę bezwzględną; na listach klienckich dane
  // przychodzą i tak po montażu, więc tam nic się nie zmienia.
  const poMontazu = usePoMontazu();

  // Plakietka prowadzi PROSTO do zakładki Rozmowa, nie do zakładki Mecz jak
  // reszta karty — zgłoszone wprost. Nie może być zagnieżdżonym <a> (cała
  // karta to już <Link>), więc przejmuje klik i nawiguje sama, z `stopPropagation`
  // żeby nie odpalić też kliknięcia karty.
  const idzDoRozmowy = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
    router.push(`/wydarzenia/${event.id}?tab=rozmowa`);
  };
  const plakietkaRozmowy = pokazNieprzeczytane ? (
    <span
      role="link"
      tabIndex={0}
      aria-label={`Otwórz rozmowę: ${withCount(unreadMessages!, 'nieprzeczytana wiadomość', 'nieprzeczytane wiadomości', 'nieprzeczytanych wiadomości')}`}
      onClick={idzDoRozmowy}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') idzDoRozmowy(e); }}
      className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-accent-500 px-2 py-0.5 text-[11px] font-extrabold text-[#1a1205] transition-colors hover:bg-accent-400"
    >
      <MessageCircle className="h-3 w-3" /> {unreadMessages}
    </span>
  ) : null;

  const max = event.maxPlayers ?? 0;
  const taken = event.participantsCount ?? 0;
  const left = max > 0 ? Math.max(0, max - taken) : 0;
  const full = max > 0 && taken >= max;
  const pct = max > 0 ? Math.min(100, Math.round((taken / max) * 100)) : 0;
  // Zamknięte zapisy wygrywają z kompletem — uzasadnienie w `lib/stanZapisow.ts`.
  const stanZapisow = plakietkaStanuZapisow(event.zapisyZamkniete, full);
  const barColor = kolorPaskaStanuZapisow(event.zapisyZamkniete, full, color);

  let dayLabel = '';
  try {
    const d = parseISO(event.date);
    const now = new Date(); now.setHours(0, 0, 0, 0);
    const evDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const diff = Math.round((evDay.getTime() - now.getTime()) / 86400000);
    if (poMontazu && diff === 0) dayLabel = 'Dzisiaj';
    else if (poMontazu && diff === 1) dayLabel = 'Jutro';
    else dayLabel = format(d, 'EEE d MMM', { locale: pl }).replace(/^(\S+?)\.? /, '$1. ');
  } catch { /* ignore */ }
  const timeLabel = event.time ? event.time.slice(0, 5) : '';
  const until = poMontazu ? timeUntil(event.date, event.time ?? undefined) : null;
  const cancelled = event.status === 'cancelled';
  const past = cancelled || !isUpcoming(event);
  const statusChip = relation ? (past ? PAST_STATUS_CHIP : STATUS_CHIP)[relation.status] : undefined;

  // Own match in "Moje mecze" with free places (Lovable 21.12, 4.3): the
  // organiser came back and did not see that 11 were missing, nor a way to
  // send the link. One row "Brakuje N · Wyślij link", the same ready text as
  // the "Brakuje N" card on the match page (`tekstBrakujacych`). Not a nested
  // <a>: the whole card is a <Link>, so the row takes the click itself.
  const pokazWyslij = !!relation?.isOrganizer && !!odznakiOrganizatora && !past
    && !event.zapisyZamkniete && max > 0 && left > 0;
  const wyslij = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
    track('event_shared', { eventId: event.id, skad: 'moje-mecze' });
    const wynik = await shareEvent(event, eventUrl(event.id, window.location.origin), undefined, tekstBrakujacych(event, left));
    if (wynik === 'copied') { setSkopiowano(true); setTimeout(() => setSkopiowano(false), 2500); }
  };
  const wyslijBrakujacym = pokazWyslij ? (
    <span className="mt-1 flex items-center gap-2 text-[13px]" data-wyslij-brakujacym>
      <span className="font-bold text-accent-500">Brakuje {left}</span>
      <span aria-hidden className="text-slate-500">·</span>
      <span
        role="button"
        tabIndex={0}
        onClick={wyslij}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') wyslij(e); }}
        className="inline-flex cursor-pointer items-center gap-1 font-semibold text-white underline underline-offset-2 hover:text-accent-400"
      >
        <Share2 className="h-3.5 w-3.5" aria-hidden /> {skopiowano ? 'Skopiowano' : 'Wyślij link'}
      </span>
    </span>
  ) : null;

  // Town first, then the place (owner, 2026-12-05): "Poznań · Ośrodek…".
  const location = miejsceZMiastem(event);
  const title = eventDisplayTitle(event);
  const costGrosze = event.costGrosze ?? 0;
  // Lovable audit F4: the price was only on the match page, so choosing
  // between two matches meant opening both. Short form, as on the mockups:
  // "20 zł / os.", whole złoty without ",00".
  const cena = past || cancelled
    ? null
    : costGrosze > 0
      ? `${(costGrosze / 100).toFixed(costGrosze % 100 === 0 ? 0 : 2).replace('.', ',')} zł / os.`
      : 'za darmo';

  // Po meczu cena traci znaczenie — liczy się rozliczenie. Organizator widzi ile
  // osób jeszcze nie zapłaciło, gracz widzi swój własny status.
  const paymentBadge = (() => {
    if (cancelled || costGrosze <= 0) return null;
    if (relation?.isOrganizer) {
      const unpaid = event.unpaidCount ?? 0;
      return unpaid === 0
        ? { label: 'Rozliczono', cls: 'bg-green-50 text-green-700' }
        : { label: withCount(unpaid, 'osoba nie zapłaciła', 'osoby nie zapłaciły', 'osób nie zapłaciło'), cls: 'bg-amber-100 text-amber-700' };
    }
    if (relation?.status === 'playing') {
      return relation.hasPaid
        ? { label: 'Zapłacono', cls: 'bg-green-50 text-green-700' }
        : { label: 'Zapłać', cls: 'bg-amber-100 text-amber-700' };
    }
    return null;
  })();

  // CAŁA KARTA ZIELENIEJE, gdy naprawdę gram (zgłoszone wprost). Sama
  // plakietka „Grasz ✓" w rogu wymagała szukania wzrokiem; zielone tło i obwódka
  // dają odpowiedź „to jest moje" z odległości ręki, bez czytania.
  //
  // Tylko `status === 'playing'` — nie rezerwa, nie oczekiwanie na akceptację
  // i nie „organizuję, ale nie gram". Zieleń ma tu znaczyć DOKŁADNIE jedno:
  // jesteś w składzie. Rozmyta na „prawie gram" przestałaby cokolwiek znaczyć.
  //
  // Lewa krawędź zostaje w kolorze SPORTU — to inna informacja i nie ma powodu,
  // żeby jedna wypierała drugą.
  const gram = !past && relation?.status === 'playing';
  // An invitation is not a sign-up (owner, 2026-12-05: "wyraźniej że to
  // zaproszenie a nie biorę udział"): amber frame + overline, amber chip.
  const zaproszenie = !past && relation?.status === 'invited';

  // DIRECTION A (2026-12-04): scoreboard row. Time in the display face on the
  // left, headcount as a big number on the right, everything else in between.
  // Every badge and rule from the previous card is still here; only the
  // layout and type changed.
  const kolorLicznika = past
    ? 'text-slate-500'
    : event.zapisyZamkniete
      ? 'text-zinc-400'
      : full
        ? 'text-blue-300'
        : max > 0 && left <= 2
          ? 'text-accent-500'
          : 'text-white';
  const kolorPaska = event.zapisyZamkniete || full
    ? barColor
    : left <= 2 ? '#F5A623' : '#22a05a';

  return (
    <Link
      href={`/wydarzenia/${event.id}`}
      className={`flex items-stretch gap-3.5 overflow-hidden rounded-[18px] border p-3.5 transition-colors active:scale-[0.995] ${
        gram
          ? 'border-primary-600 bg-primary-950/60'
          : zaproszenie
            ? 'border-accent-500/70 bg-slate-800'
            : 'border-slate-700 bg-slate-800'
      } ${past ? 'opacity-60' : 'hover:border-[#2c6a49]'}`}
    >
      {/* Time column on the pitch of the match's sport, edge to edge. */}
      <KolumnaBoiska
        sport={event.sport}
        className="-my-3.5 -ml-3.5"
        gora={
          <span className="font-display text-[22px] font-extrabold leading-none tracking-[-0.02em] text-[color:var(--tekst-boiska)] tabular-nums">
            {timeLabel || '--:--'}
          </span>
        }
        dol={<>
          {/* Date under the hour (owner, 2026-12-05): the left column reads as
              "when", and the middle row has room for the whole place. */}
          {dayLabel && (
            <span className="mt-1 whitespace-nowrap text-[11px] font-semibold text-[color:var(--data-boiska)]">{dayLabel}</span>
          )}
          {/* Countdown sits under the hour it counts down to (owner's call,
              2026-12-04). */}
          {until && !cancelled && (
            <span className="mt-1 text-[11px] font-bold leading-tight text-[color:var(--akcent-boiska)]">{until}</span>
          )}
        </>}
      />

      {/* min-w-0: lets long titles clamp instead of pushing the counter out. */}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {zaproszenie && (
          <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-accent-500">Zaproszenie</span>
        )}
        {/* Two lines, not one (Lovable 21.12, 4.3): "Czwartkowa piłka na…" was
            cut although the card had room for the rest. */}
        <h3 className="line-clamp-2 break-words text-[15px] font-semibold leading-snug text-white">{title}</h3>
        {(location || distance !== undefined) && (
          <div className="flex items-start gap-1.5 text-[13px] text-slate-400">
            {location && <span className="min-w-0 line-clamp-2">{location}</span>}
            {distance !== undefined && (
              <span className="shrink-0">· {distance < 1 ? `${Math.round(distance * 1000)} m` : `${distance.toFixed(1)} km`}</span>
            )}
          </div>
        )}
        {cena && <span className="text-[13px] font-semibold text-slate-300" data-cena-meczu>{cena}</span>}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-bold">
          {relation?.isOrganizer && (
            <span className="flex items-center gap-1 text-primary-400">
              <Crown className="h-3 w-3 shrink-0" /> Organizujesz
            </span>
          )}
          {!past && (ilePrósb > 0 ? (
            <span className="rounded-full bg-blue-900 px-2 py-0.5 text-blue-100">
              {withCount(ilePrósb, 'prośba', 'prośby', 'próśb')}
            </span>
          ) : event.requireApproval && !relation?.isOrganizer && (!relation || relation.status === 'none') && (
            // Only for someone still deciding whether to join: next to
            // „Czeka na akceptację” it said the same thing twice (2026-12-07).
            <span className="whitespace-nowrap rounded-full bg-blue-900 px-2 py-0.5 text-blue-100">Wymaga akceptacji</span>
          ))}
          {past && paymentBadge && (
            <span className={`rounded-full px-2 py-0.5 ${paymentBadge.label === 'Zapłać' || paymentBadge.label.includes('nie zapła') ? 'bg-accent-500 text-[#1a1205]' : 'bg-primary-900 text-primary-200'}`}>
              {paymentBadge.label}
            </span>
          )}
          {plakietkaRozmowy}
        </div>
        {!past && max > 0 && (
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-700">
            <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: kolorPaska }} />
          </div>
        )}
        {wyslijBrakujacym}
      </div>

      {/* Scoreboard column */}
      <div className="flex shrink-0 flex-col items-end justify-center gap-1.5">
        {max > 0 && (
          <span className={`text-right font-display font-extrabold leading-none tabular-nums ${kolorLicznika}`}>
            <span className="text-2xl tracking-[-0.03em]">{taken}/{max}</span>
            <span className="sr-only"> graczy</span>
          </span>
        )}
        {past ? (
          cancelled ? (
            <span className="rounded-full bg-red-900 px-2.5 py-1 text-[11px] font-bold text-red-100">Anulowany</span>
          ) : statusChip ? (
            <span className="rounded-full bg-slate-700 px-2.5 py-1 text-[11px] font-bold text-slate-200">{statusChip.label}</span>
          ) : (
            <span className="rounded-full border border-slate-700 px-2.5 py-1 text-[11px] font-bold text-slate-400">Rozegrany</span>
          )
        ) : statusChip ? (
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${STATUS_CHIP_A[relation!.status] ?? 'bg-slate-700 text-slate-200'}`}>
            {statusChip.label}
          </span>
        ) : stanZapisow ? (
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${stanZapisow.klasy}`}>{stanZapisow.napis}</span>
        ) : max > 0 && left <= 2 ? (
          // Only the last places get a pill (Lovable audit F4: the reason to
          // join this match rather than another). "Wolne 10" and the word
          // "graczy" repeated the fraction and the bar (owner, 2026-12-28).
          <span className="rounded-full bg-accent-500 px-2.5 py-1 text-[11px] font-bold text-[#1a1205]">
            Brakuje {left}
          </span>
        ) : null}
      </div>
    </Link>
  );
}

// Direction A colours for the participation chip (same meanings as STATUS_CHIP).
const STATUS_CHIP_A: Partial<Record<MyEventStatus, string>> = {
  playing: 'bg-primary-600 text-white',
  reserve: 'bg-slate-700 text-slate-200',
  observing: 'border border-slate-600 text-slate-200',
  pending: 'bg-blue-900 text-blue-100',
  invited: 'bg-accent-500 text-[#1a1205]',
};
