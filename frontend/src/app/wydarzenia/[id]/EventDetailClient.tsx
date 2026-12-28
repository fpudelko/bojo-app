'use client';

import { NAPIS_ZAPISY_ZAMKNIETE } from '@/lib/stanZapisow';
import PoleDaty from '@/components/ui/PoleDaty';
import { useAdres, useAdresWPasku } from '@/lib/useAdres';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { usePrzedMalowaniem } from '@/lib/pamiecEkranu';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { format, parseISO } from 'date-fns';
import { pl } from 'date-fns/locale';
import {
  Calendar, Clock, MapPin, Users, UserPlus, Trash2, Lock, Globe, Share2, Check, X, Pencil, Banknote, Trophy, Star, BanIcon, RotateCcw, Unlock, AlertTriangle, Copy, ChevronDown, ChevronRight, ArrowLeft, Navigation, Settings, Maximize2, Minimize2, Eye, Link2 as LinkIcon, ShieldCheck, WifiOff, ListOrdered, Info, Loader2, History, QrCode,
} from 'lucide-react';
import Header from '@/components/layout/Header';
import Button from '@/components/ui/Button';
import TimeSelect from '@/components/ui/TimeSelect';
import MatchResultForm from '@/components/events/MatchResultForm';
import TeamsPanel from '@/components/events/TeamsPanel';
import OknoKoduQr from '@/components/turnieje/OknoKoduQr';
import ZaprosZnajomychPanel from '@/components/events/ZaprosZnajomychPanel';
import OznaczenieKapitana from '@/components/events/OznaczenieKapitana';
import TeamProposals from '@/components/events/TeamProposals';
import PoMeczuCard from '@/components/events/PoMeczuCard';
import HarmonogramMeczu from '@/components/events/HarmonogramMeczu';
import { harmonogramMeczu, godzinaPolska } from '@/lib/harmonogramMeczu';
import DopiszGoscia from '@/components/events/DopiszGoscia';
import RozmowaWydarzenia from '@/components/events/RozmowaWydarzenia';
import { getComments, nieprzeczytaneKomentarze, kluczRozmowyWidziano } from '@/lib/comments';
import { zapiszPowrot } from '@/lib/powrot';
import { useWstecz } from '@/lib/historia';
import InviteFromGroupDialog from '@/components/events/InviteFromGroupDialog';
import WybierzGrupeDialog from '@/components/events/WybierzGrupeDialog';
import GuestInviteNudge from '@/components/events/GuestInviteNudge';
import CzyGramyPanel from '@/components/events/CzyGramyPanel';
import EventInvitesStatus from '@/components/events/EventInvitesStatus';
import { useAuth, displayName } from '@/lib/auth';
import TaktykaDruzyny from '@/components/events/TaktykaDruzyny';
import ZachetaPush, { zaproponujPowiadomienia } from '@/components/events/ZachetaPush';
import { useToast } from '@/lib/toast';
import { eventLocation, miejsceKrotko, zWielkiejLitery, linkDojazdu, adresZMiastemNaPoczatku, miastoMeczu } from '@/lib/utils';
import { PASEK_KOMPLET } from '@/lib/komplet';
import { kolumnySlotow } from '@/lib/slotyMeczu';
import IkonaRekawicy from '@/components/ui/IkonaRekawicy';
import { LogoIcon } from '@/components/Logo';
import { eventUrl, eventShareText, tekstBrakujacych, shareEvent, udostepnijOdwolanie, udostepnijPrzywrocenie, udostepnijSklad } from '@/lib/eventShare';
import { KORZYSCI_KONTA } from '@/content/kontoGoscia';
import TwojaPlatnosc from '@/components/events/TwojaPlatnosc';
import { zl } from '@/lib/kwota';
import { pobierzIcs, linkGoogleKalendarz } from '@/lib/kalendarz';
import PrzyciskKalendarza from '@/components/events/PrzyciskKalendarza';
import { komuDojdzie, konsekwencjeOdwolania, konsekwencjeZapisu } from '@/lib/zmianyMeczu';
import { pozycjaWKolejce, pozycjaPoZapisie, pominietyWKolejce, terminOferty } from '@/lib/kolejkaRezerwy';
import { HideBottomNav } from '@/lib/bottomNavVisibility';
import { useOknoCzatu, styleOknaCzatu, odstepNadPaskiem, WYSOKOSC_CZATU_BEZ_POMIARU } from '@/lib/oknoCzatu';
import {
  getEvent, toBrakWiersza, joinEvent, joinEventMaybe, confirmFromMaybe, addGuest, removeParticipant, setVisibility, deleteEvent,
  cancelEvent, restoreEvent, repeatEvent, setAllowGuestAdds, setEventGroup, setEventWhen,
  setZapisyZamkniete,
  approveParticipant, rejectParticipant,
  syncReserveClaim, acceptReserveClaim, declineReserveClaim, wolneMiejscaWgRol, ofertyWToku,
  awansujZRezerwy, cofnijNaRezerwe, getWypisania, momentZapisu, czasRezerwyTekst,
} from '@/lib/events';
import { mojTelefon, zapiszMojTelefon, telefonySkladu, przygotujTelefon, czyBladBrakuTelefonu } from '@/lib/telefon';
import { smsDlaMeczu, goscieZSms, numerDoSms, ustawTelefonGoscia, ustawSmsGoscia } from '@/lib/sms';
import ZgodaSms from '@/components/events/ZgodaSms';
import { telefonyPotwierdzone } from '@/lib/kodTelefonu';
import { usePotwierdzenieNumeru } from '@/components/events/PotwierdzNumer';
import TelefonUczestnika from '@/components/events/TelefonUczestnika';
import { invitePlayers, odbiorcyPowtorki, poprzedniSklad } from '@/lib/playerInvites';
import {
  updateParticipantTeam, updateParticipantPayment, ustawPlatnoscWszystkim,
  assignTeamsRandomly, clearTeams as clearTeamsDb, setCaptain,
  getMatchResult, getPlayerGoals,
  publishTeams, unpublishTeams, saveEventAdvancedSettings,
} from '@/lib/eventFeatures';
import type {
  EventItem, EventParticipant, MatchResult, PlayerGoal,
  PaymentMethod, SportsCardProvider, Visibility,
} from '@/types';
import { sportEmoji, sportLabel } from '@/lib/sports';
import {
  przejmijWpisGoscia, udostepnijZaproszenieGoscia, pobierzTokenGoscia, linkPrzejeciaWpisu,
  podejrzyjWpisGoscia, przyjmijOferteGoscia, odpuscOferteGoscia,
} from '@/lib/guestClaim';
import { zapamietajWpisGoscia, mojWpisGoscia, zapomnijWpisGoscia } from '@/lib/mojWpisGoscia';
import { tekstRozliczenia } from '@/lib/settlementShare';
import { track } from '@/lib/analytics';
import { domyslnyTerminPowtorki } from '@/lib/recurring';
import { eventDisplayTitle } from '@/lib/eventTitle';
import { minutesUntilStart, timeUntil, krotkiTermin, dzisLokalnie } from '@/lib/eventDates';
import {
  getTeamProposals, createTeamProposal, deleteTeamProposal,
  voteTeamProposal, unvoteTeamProposal, acceptTeamProposal,
  type TeamProposal,
} from '@/lib/teamProposals';
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS, sportsCardLabel, priceForParticipant, canSeeBlikPhone, winienWplate } from '@/lib/payments';
import {
  getMyDelegatePermissions, getDelegateCandidates, getEventDelegates, setEventDelegate, setPaymentSettings,
  type MyDelegatePermissions, type DelegateCandidate, type EventDelegate,
} from '@/lib/eventDelegates';
import { getNieobecni, oznaczNieobecnosc, cofnijNieobecnosc, type NieobecnyWpis } from '@/lib/attendance';
import { withCount, plural } from '@/lib/plural';
import { TEAM_LABELS, TEAM_LETTERS, TEAM_COLOR_CLASSES } from '@/lib/teamLabels';
import { WARSTWA } from '@/lib/warstwy';
import { zaproponujInstalacje } from '@/components/ZachetaInstalacji';
import { useBlokadaPrzewijania } from '@/lib/blokadaPrzewijania';
import { toMinutes, fromMinutes, etykietaZapisu } from '@/lib/time';
import { useSwipeZakladek } from '@/lib/useSwipeZakladek';
import { usePotwierdzenie } from '@/lib/usePotwierdzenie';

type EventTab = 'sklad' | 'taktyka' | 'rozmowa' | 'wynik' | 'rozliczenia' | 'ustawienia';
// Podział na drużyny należy do zakładki „Skład" i jest tam widoczny WPROST —
// nie w zwijanej sekcji i nie w osobnej zakładce. Obie te wersje były po
// drodze i obie okazały się gorsze: zwinięta chowała rzecz, po którą się tam
// wchodzi, a osobna zakładka rozdzielała skład od jego podziału.
//
// Wynik dochodzi dopiero po meczu (patrz `resultsAvailable`): przed gwizdkiem
// nie ma czego wpisywać, a zakładka i tak pokazywała wyłącznie notkę „wynik
// można wpisać po rozpoczęciu". Rozliczenia znikają, gdy mecz jest za darmo —
// wcześniej otwierały się puste.
const EVENT_TAB_LABELS: [EventTab, string][] = [
  // „Mecz", nie „Skład": ta zakładka trzyma opis, termin, miejsce, licznik
  // wolnych miejsc, listę graczy, podział na drużyny i zapisy — czyli cały
  // mecz, a nie sam skład. Nazwa opisywała jedną z siedmiu rzeczy, które tam
  // są (zgłoszone wprost). Klucz `sklad` zostaje bez zmian: siedzi w adresach
  // (`?tab=`), w kotwicy `#sklad` i w testach.
  // Direction A (2026-12-04): back to „Skład”. Date, place, match features,
  // description and organizer moved to the new „Info” tab, so this tab now
  // really is the squad: scoreboard above, numbered list below.
  ['sklad', 'Skład'],
  // „Taktyka" pojawia się DOPIERO po opublikowaniu składów — przed podziałem
  // na drużyny nie ma czego ustawiać, a zakładka pokazywałaby puste boisko.
  //
  // Widzi ją ten, kto GRA w tym meczu i ma przypisaną drużynę — i widzi
  // WYŁĄCZNIE swoją. Wcześniej bramką był `isAdmin`, co dawało dwa złe skutki
  // naraz: administrator oglądał obie drużyny (czyli też cudzą taktykę
  // i cudzy czat), a zwykły gracz nie widział własnej. Ustawia kapitan,
  // reszta czyta — patrz `TaktykaDruzyny`.
  ['taktyka', 'Taktyka'],
  // „Info” (2026-12-04 … 2026-12-13) folded back into Skład: three tabs for
  // one short page meant hunting for the date. `?tab=info` lands on Skład.
  ['rozmowa', 'Rozmowa'],
  ['wynik', 'Wynik'],
  ['rozliczenia', 'Rozliczenia'],
  ['ustawienia', 'Ustawienia'],
];

/** A labelled on/off switch — shows the current state clearly, unlike an
 *  action button whose label flips on every click. */
function SettingSwitch({ icon, title, desc, checked, disabled, onChange }: {
  icon: React.ReactNode; title: string; desc: string;
  checked: boolean; disabled?: boolean; onChange: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onChange}
      disabled={disabled}
      aria-pressed={checked}
      className="w-full flex items-start gap-3 rounded-xl px-3 py-3 text-left hover:bg-white disabled:opacity-50 transition-colors"
    >
      <span className={['mt-0.5 shrink-0', checked ? 'text-primary-700' : 'text-slate-400'].join(' ')}>{icon}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-medium text-ink">{title}</span>
        <span className="block text-xs text-slate-500 mt-0.5">{desc}</span>
      </span>
      <span
        className={[
          'relative mt-0.5 inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors',
          checked ? 'bg-primary-700' : 'bg-slate-300',
        ].join(' ')}
      >
        <span
          className={[
            'inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform',
            checked ? 'translate-x-5' : 'translate-x-0',
          ].join(' ')}
        />
      </span>
    </button>
  );
}

/** Player avatar — real photo when available, initials otherwise. */
function PlayerAvatar({ p }: { p: EventParticipant }) {
  return p.avatarUrl ? (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img src={p.avatarUrl} alt="" className="h-[34px] w-[34px] shrink-0 rounded-full object-cover" />
  ) : (
    <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-primary-700 text-xs font-bold text-white">
      {inicjalyGracza(p.name)}
    </span>
  );
}

function inicjalyGracza(name: string) {
  // Only words that start with a letter: "Szymon (gość Marka)" must give "S",
  // not "S(".
  const litery = (name || '').replace(/\([^)]*\)/g, ' ').split(/\s+/).filter((w) => w && w[0].toLowerCase() !== w[0].toUpperCase()).map((w) => w[0]);
  return (litery.join('').slice(0, 2) || '?').toUpperCase();
}

/** Wraps a participant row in a link to their public profile — but only for
 *  real accounts (guests have no profile page). */
function PlayerLink({ p, className, children }: {
  p: EventParticipant; className?: string; children: React.ReactNode;
}) {
  if (p.userId && !p.isGuest) {
    return (
      <Link href={`/gracz/${p.userId}`} className={className}>
        {children}
      </Link>
    );
  }
  return <div className={className}>{children}</div>;
}

/** Rola gracza w składzie — plakietka.
 *
 *  Bramkarz miał „🧤 BR", zawodnik z pola nie miał nic, więc jego rola czytała
 *  się jako „brak informacji", a nie jako decyzja. Obie role wyglądają teraz
 *  symetrycznie. Pokazujemy je wyłącznie, gdy mecz w ogóle rozróżnia bramkarzy
 *  (`goalkeepersEnabled`) — inaczej wszyscy mieliby tę samą plakietkę i byłaby
 *  ona czystym szumem. */
function RolaGracza({ bramkarz, wariant = 'pelny' }: { bramkarz: boolean; wariant?: 'pelny' | 'maly' }) {
  const wspolne = wariant === 'maly'
    ? 'shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold'
    : 'shrink-0 rounded-full border px-1.5 py-0.5 text-xs font-semibold';
  return bramkarz ? (
    <span title="Bramkarz" className={`${wspolne} border-primary-100 bg-primary-50 text-primary-700`}>🧤 BR</span>
  ) : (
    <span title="Zawodnik z pola" className={`${wspolne} border-slate-200 bg-slate-50 text-slate-500`}>⚽ POLE</span>
  );
}

/**
 * Czy ten wpis gościa ma jeszcze co przejmować — czyli czy pokazać przy nim
 * „Zaproś do Bojo".
 *
 * Do migracji `127` sprawdzało się to obecnością `claimToken` w wierszu składu.
 * Token przestał przychodzić z bazy (był sekretem na okaziciela wystawionym
 * każdemu, kto otworzył stronę meczu), więc pytamy o stan wpisu: gość, którego
 * nikt jeszcze nie przypisał do konta. Sam token dociąga się dopiero przy
 * kliknięciu, funkcją `pobierzTokenGoscia()`.
 *
 * Funkcja modułowa, nie metoda komponentu: korzysta z niej także
 * `ParticipantsList`, renderowany poza nim.
 */
function doPrzejecia(p: EventParticipant): boolean {
  return p.isGuest && !p.claimedAt && !p.userId;
}

/** Inline roster — rendered INSIDE the player-count card when the avatar stack
 *  is expanded. Always shows flat lists: regulars then reserves.
 *
 *  To jedyny widok składu po starcie meczu (kontrolki organizatora znikają —
 *  patrz `eventStarted` w komponencie nadrzędnym), więc przycisk „Zaproś do
 *  Bojo" musi tu żyć osobno, inaczej znika dokładnie wtedy, gdy organizator
 *  naturalnie wraca na stronę wpisać wynik i konwersja gościa jest najłatwiejsza. */
function ParticipantsList({
  regulars, reserves, gkEnabled, mozeZaprosic, skopiowanyToken, onZaprosDoBojo, golyMap, wypisania = [],
}: {
  regulars: EventParticipant[];
  reserves: EventParticipant[];
  gkEnabled: boolean;
  mozeZaprosic: (p: EventParticipant) => boolean;
  skopiowanyToken: string | null;
  onZaprosDoBojo: (p: EventParticipant) => void;
  golyMap: Record<string, number>;
  /** Kto odpadł ze składu i kiedy — z dziennika meczu (`getWypisania()`).
      Puste = sekcja się nie renderuje. */
  wypisania?: { id: string; name: string; kiedy: string; przezOrganizatora: boolean }[];
}) {
  return (
    <div className="space-y-3 text-left">
      <div className="divide-y divide-[#12392577]">
        {regulars.map((p, i) => (
          <div key={p.id} className="py-2.5">
            <PlayerLink p={p} className="flex items-center gap-3 rounded-lg transition-colors hover:bg-white/5">
              <span className="w-5 shrink-0 font-display text-sm font-extrabold text-[#4f7a62]">{i + 1}</span>
              <PlayerAvatar p={p} />
              {/* Bez godziny zapisu przy nazwisku (przegląd Lovable 21.12, P6):
                  przy każdym wierszu wyglądała jak surowe dane, a kolejność
                  zapisów mówi już numer po lewej. Na rezerwie godzina zostaje,
                  bo to ona ustawia kolejkę. `min-w-0` na kolumnie, bo bez
                  niego `truncate` na nazwisku przestaje działać. */}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] text-white">{p.name}</span>
              </span>
              {golyMap[p.id] > 0 && (
                <span className="shrink-0 text-xs font-semibold text-slate-500">⚽ {golyMap[p.id]}</span>
              )}
              {gkEnabled && <RolaGracza bramkarz={!!p.isGoalkeeper} />}
            </PlayerLink>
            {mozeZaprosic(p) && doPrzejecia(p) && (
              <button
                type="button"
                onClick={() => onZaprosDoBojo(p)}
                className="ml-11 mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-primary-700 hover:underline"
              >
                <LinkIcon className="h-3 w-3" />
                {skopiowanyToken === p.id ? 'Skopiowano link' : 'Zaproś do Bojo'}
              </button>
            )}
          </div>
        ))}
      </div>

      {reserves.length > 0 && (
        <>
          <div className="flex items-center gap-2 pt-2">
            <div className="flex-1 border-t border-slate-100 dark:border-slate-700" />
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Rezerwa</span>
            <div className="flex-1 border-t border-slate-100 dark:border-slate-700" />
          </div>
          <div className="divide-y divide-slate-50 dark:divide-slate-700">
            {reserves.map((p, i) => (
              <div key={p.id} className="py-2">
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-700 text-[11px] font-bold text-slate-400">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-500 dark:text-slate-400">{p.name}</span>
                    {/* Na rezerwie czas zapisu znaczy jeszcze więcej niż
                        w składzie: to on ustawia kolejkę. */}
                    {momentZapisu(p) && (
                      <span className="block text-[11px] text-slate-400">{etykietaZapisu(momentZapisu(p))}</span>
                    )}
                  </span>
                  {golyMap[p.id] > 0 && (
                    <span className="shrink-0 text-xs font-semibold text-slate-500">⚽ {golyMap[p.id]}</span>
                  )}
                  {/* Rola także na rezerwie: od migracji `075` kolejka biegnie
                      osobno dla bramkarzy i zawodników z pola, więc sam numer
                      w kolejce nie mówi, na co ta osoba właściwie czeka. */}
                  {gkEnabled && <RolaGracza bramkarz={!!p.isGoalkeeper} wariant="maly" />}
                </div>
                {mozeZaprosic(p) && doPrzejecia(p) && (
                  <button
                    type="button"
                    onClick={() => onZaprosDoBojo(p)}
                    className="ml-11 mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-primary-700 hover:underline"
                  >
                    <LinkIcon className="h-3 w-3" />
                    {skopiowanyToken === p.id ? 'Skopiowano link' : 'Zaproś do Bojo'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {wypisania.length > 0 && (
        <>
          <div className="flex items-center gap-2 pt-2">
            <div className="flex-1 border-t border-slate-100 dark:border-slate-700" />
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Wypisali się</span>
            <div className="flex-1 border-t border-slate-100 dark:border-slate-700" />
          </div>
          {/* Bez awatarów i bez odnośnika do profilu — te osoby nie są już
              częścią składu, a sekcja ma odpowiadać na „czy ktoś odpadł",
              nie zapraszać do klikania. */}
          <ul className="space-y-1.5">
            {wypisania.map((w) => (
              <li key={w.id} className="flex items-center gap-2 text-[11px] text-slate-400">
                <span className="min-w-0 truncate font-medium text-slate-500 line-through decoration-slate-300">
                  {w.name}
                </span>
                <span className="shrink-0">{etykietaZapisu(w.kiedy)}</span>
                {w.przezOrganizatora && <span className="shrink-0">· usunięty</span>}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** Public read-only teams view — shown when teams are published, separate from the participant list. */
function PublishedTeamsCard({
  teamA, teamB, unassigned, golyMap,
}: {
  teamA: EventParticipant[];
  teamB: EventParticipant[];
  unassigned: EventParticipant[];
  golyMap: Record<string, number>;
}) {
  return (
    <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-3">Składy</p>
      <div className="grid grid-cols-2 gap-4">
        {[{ key: 'A' as const, players: teamA },
          { key: 'B' as const, players: teamB }]
          .map(({ key, players }) => (
            <div key={key}>
              <p className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-bold mb-2 ${TEAM_COLOR_CLASSES[key].pill}`}>
                {TEAM_LABELS[key]} ({TEAM_LETTERS[key]}) · {players.length}
              </p>
              <div className="space-y-1.5">
                {players.length === 0
                  ? <p className="text-xs italic text-slate-400">Brak graczy</p>
                  : players.map((p) => (
                    <PlayerLink key={p.id} p={p} className="flex items-center gap-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors">
                      <PlayerAvatar p={p} />
                      <span className="text-sm font-medium text-ink truncate">{p.name}</span>
                      {golyMap[p.id] > 0 && <span className="text-[10px] font-semibold text-slate-500">⚽{golyMap[p.id]}</span>}
                      {p.isGoalkeeper && <span className="text-[10px]">🧤</span>}
                      {p.isCaptain && <OznaczenieKapitana />}
                    </PlayerLink>
                  ))}
              </div>
            </div>
          ))}
      </div>
      {unassigned.length > 0 && (
        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-700">
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide mb-2">
            Nieprzypisani: {unassigned.length}
          </p>
          <div className="space-y-1">
            {unassigned.map((p) => (
              <PlayerLink key={p.id} p={p} className="flex items-center gap-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors">
                <PlayerAvatar p={p} />
                <span className="text-sm font-medium text-ink truncate">{p.name}</span>
              </PlayerLink>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Real track+thumb switch — same visual language as "Biorę udział" etc.
 *  elsewhere in the app, so it unmistakably reads as clickable. */
function Switch({ checked, onChange, disabled, label }: {
  checked: boolean; onChange: () => void; disabled?: boolean; label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onChange}
      disabled={disabled}
      aria-label={label}
      aria-checked={checked}
      role="switch"
      className={[
        'relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors disabled:opacity-50',
        checked ? 'bg-green-600' : 'bg-slate-300',
      ].join(' ')}
    >
      <span className={[
        'pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform',
        checked ? 'translate-x-5' : 'translate-x-0',
      ].join(' ')} />
    </button>
  );
}

/**
 * Date row of the header card, always ONE line (owner, 2026-12-21). Measured
 * after render, so it follows the real width (font, phone, rotation) instead of
 * a guessed character count. While the line overflows it gives up, in order:
 * the long weekday („Śr., 23 grudnia": a full month reads better than „gru"),
 * the long month („Śr., 23 gru"), the end time and finally the countdown pill
 * (a cut „za …" pill reads as a glitch). Only then an ellipsis.
 */
function TerminJednaLinia({ daty, start, koniec, zaCzas }: { daty: string; start: string; koniec: string; zaCzas: string | null }) {
  // `daty`: the date forms joined with „|" so the prop compares by value.
  const warianty = useMemo(() => {
    const w = daty.split('|').map((data) => ({ data, godzina: koniec ? `${start}–${koniec}` : start, zaCzas }));
    const ost = w[w.length - 1];
    if (koniec) w.push({ ...ost, godzina: start });
    if (zaCzas) w.push({ ...w[w.length - 1], zaCzas: null });
    return w;
  }, [daty, start, koniec, zaCzas]);
  const ref = useRef<HTMLSpanElement>(null);
  const [poziom, setPoziom] = useState(0);
  useEffect(() => { setPoziom(0); }, [warianty]);
  // One step down per paint while the line still overflows.
  usePrzedMalowaniem(() => {
    const el = ref.current;
    if (el && el.scrollWidth > el.clientWidth + 1 && poziom < warianty.length - 1) setPoziom(poziom + 1);
  });
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let szer = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth !== szer) { szer = el.clientWidth; setPoziom(0); }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const w = warianty[Math.min(poziom, warianty.length - 1)];
  return (
    // `data-termin-meczu`: everything here changes from day to day, scenario
    // screenshots mask it.
    <span ref={ref} className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap py-2 text-sm" data-termin-meczu>
      <span className="font-semibold text-white">{w.data}</span>
      {w.godzina && <span className="text-slate-400"> · {w.godzina}</span>}
      {w.zaCzas && (
        <span className="ml-1.5 rounded-full bg-primary-950 px-2 py-0.5 text-xs font-bold text-primary-300">{w.zaCzas}</span>
      )}
    </span>
  );
}

export default function EventDetailClient() {
  const { id } = useParams<{ id: string }>();
  // Adres z nazwą (177): do linków udostępniania i do paska przeglądarki.
  const adresMeczu = useAdres('mecz', id) ?? id;
  useAdresWPasku({ [id]: adresMeczu });
  const router = useRouter();
  // Mecz otwiera się najczęściej z linku (powiadomienie, WhatsApp) — wtedy
  // historii w aplikacji nie ma i goły `router.back()` wyprowadzał z Bojo.
  const wstecz = useWstecz('/moje-gry');
  // Okna potwierdzeń zamiast systemowego `confirm()` — patrz `usePotwierdzenie`.
  // Jedno okno na całą stronę; renderuje się na samym końcu komponentu.
  const { potwierdz, oknoPotwierdzenia, pobierzNotatke } = usePotwierdzenie();
  const { user, loading: authLoading, signInWithGoogle, signInWithEmail, signUpWithEmail } = useAuth();
  const { toast } = useToast();

  const [event, setEvent] = useState<EventItem | null>(null);
  const [participants, setParticipants] = useState<EventParticipant[]>([]);
  const [wypisania, setWypisania] = useState<{ id: string; name: string; kiedy: string; przezOrganizatora: boolean }[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  // Osobno od `notFound`: „nie udało się wczytać" to nie to samo co „nie ma
  // takiego meczu". Patrz komentarz przy `load()` niżej.
  const [bladWczytania, setBladWczytania] = useState(false);
  const [busy, setBusy] = useState(false);
  // `copied` bez czytania wartości — jedynym sygnałem po skopiowaniu linku jest
  // toast. Stan został po wersji, w której przycisk zmieniał napis na „OK".
  const [, setCopied] = useState(false);
  // Zakładki: Skład (domyślnie), Rozmowa, Wynik, Rozliczenia, Ustawienia —
  // analogicznie do /grupy/[id]. Czytamy `?tab=` ręcznie z `window.location`,
  // NIE przez `useSearchParams()` — ten hak wywala produkcyjny build na tej
  // trasie (patrz komentarz przy `dolacz` niżej, ten sam powód).
  const [tab, setTab] = useState<EventTab>('sklad');
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const t = new URLSearchParams(window.location.search).get('tab');
    if (t === 'taktyka' || t === 'rozmowa' || t === 'wynik' || t === 'rozliczenia' || t === 'ustawienia') setTab(t);
  }, []);
  // Pomiar widocznego okna dla zakładki Rozmowa — hak siedzi tutaj, nad
  // wczesnymi returnami niżej (ładowanie, brak meczu), bo hak nie może wisieć
  // za `return`. `rozmowaPelnoekranowa` (dalej) dokłada warunek na prawo do
  // rozmowy; sam pomiar jest tani i nikomu nie szkodzi.
  // Rozmowa sits in the page like Skład and Rozliczenia (owner, 2026-12-21);
  // the full-screen chat is one tap away and is the only mode that needs the
  // viewport measurement (fixed height + composer glued above the keyboard).
  const [czatPelny, setCzatPelny] = useState(false);
  useEffect(() => { if (tab !== 'rozmowa') setCzatPelny(false); }, [tab]);
  const oknoCzatu = useOknoCzatu(tab === 'rozmowa' && czatPelny);

  // ZEJŚCIE ZE „SKŁADU" DOKŁADA JEDEN WPIS DO HISTORII — reszta przełączeń
  // (w tym swipe między zakładkami) dalej idzie przez `replaceState`.
  //
  // Zgłoszone wprost: „wstecz z rozmowy meczu wyrzuca z aplikacji" — pusta
  // `about:blank`, bo `replaceState` (poprzedni kod) NIGDY nie dokładał wpisu
  // do historii, więc systemowe „wstecz" z zakładki Rozmowa nie miało dokąd
  // wrócić w obrębie tej strony i szło o wpis DALEJ, niż użytkownik wszedł.
  //
  // Dlaczego nie `pushState` na KAŻDą zmianę: swipe między czterema
  // zakładkami zasypałby historię czterema wpisami, a każdy kolejny krok
  // „wstecz" cofałby o jedną zakładkę zamiast wyjść ze strony. Jeden wpis —
  // dokładnie tam, gdzie zaczyna się odejście od Składu — daje systemowemu
  // „wstecz" dokładnie jeden, przewidywalny cel: powrót do Składu.
  const zakladkaOdeszlaOdSkladu = useRef(false);
  const goToTab = (t: EventTab) => {
    if (t === tab) return;
    const startZeSkladu = tab === 'sklad';
    setTab(t);
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    if (t === 'sklad') sp.delete('tab'); else sp.set('tab', t);
    const qs = sp.toString();
    const url = `${window.location.pathname}${qs ? `?${qs}` : ''}`;
    if (startZeSkladu && !zakladkaOdeszlaOdSkladu.current) {
      zakladkaOdeszlaOdSkladu.current = true;
      window.history.pushState(null, '', url);
    } else {
      window.history.replaceState(null, '', url);
    }
  };

  // „Wstecz"/„dalej" przeglądarki zmienia adres, ale `tab` żyje w Reakcie
  // i bez słuchacza nie odświeży się sam — pasek adresu i widoczna zakładka
  // rozjechałyby się po jednym systemowym „wstecz". Powrót na Skład zeruje
  // znacznik z `goToTab` wyżej, żeby kolejne zejście z niego znów dostało
  // swój jeden wpis w historii.
  useEffect(() => {
    const naPopstate = () => {
      if (typeof window === 'undefined') return;
      const t = new URLSearchParams(window.location.search).get('tab');
      const nowy: EventTab =
        t === 'taktyka' || t === 'rozmowa' || t === 'wynik' || t === 'rozliczenia' || t === 'ustawienia'
          ? t : 'sklad';
      if (nowy === 'sklad') zakladkaOdeszlaOdSkladu.current = false;
      setTab(nowy);
    };
    window.addEventListener('popstate', naPopstate);
    return () => window.removeEventListener('popstate', naPopstate);
  }, []);

  // Nieprzeczytane wiadomości w rozmowie — wzorem `/grupy/[id]`
  // (GroupDetailClient). RLS na `event_comments` i tak zwróci pustkę temu, kto
  // nie ma prawa widzieć rozmowy, więc gate na `mozeWidziecRozmowe` (liczony
  // niżej, po early returnach) nie jest tu potrzebny.
  const [nieprzeczytaneRozmowa, setNieprzeczytaneRozmowa] = useState(0);
  useEffect(() => {
    if (!event || !user) { setNieprzeczytaneRozmowa(0); return; }
    getComments(event.id).then((comments) => {
      const widziano = typeof window !== 'undefined' ? window.localStorage.getItem(kluczRozmowyWidziano(event.id)) : null;
      setNieprzeczytaneRozmowa(nieprzeczytaneKomentarze(comments, widziano, user.id));
    }).catch(() => {});
  }, [event?.id, user?.id]);

  // Wejście na zakładkę Rozmowa zaznacza wszystko jako widziane.
  useEffect(() => {
    if (tab === 'rozmowa' && event && typeof window !== 'undefined') {
      window.localStorage.setItem(kluczRozmowyWidziano(event.id), new Date().toISOString());
      setNieprzeczytaneRozmowa(0);
    }
  }, [tab, event?.id]);
  const [, setRosterOpen] = useState(false);
  // Podział na drużyny duplikuje się w zakładce Skład (patrz `druzynySection`
  // niżej) — tam jest treścią poboczną, domyślnie zwiniętą, żeby nie
  // przesłaniać listy uczestników. W zakładce Wynik ten sam JSX renderuje się
  // zawsze rozwinięty, bo to jej główna treść.
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [joinDialogOpen, setJoinDialogOpen] = useState(false);
  const [joinAsGuestDialogOpen, setJoinAsGuestDialogOpen] = useState(false);
  const [joinAsReserve, setJoinAsReserve] = useState(false);
  const [joinRole, setJoinRole] = useState<'player' | 'goalkeeper'>('player');
  const [joinHasSportsCard, setJoinHasSportsCard] = useState(false);
  const [joinSportsCardProvider, setJoinSportsCardProvider] = useState<SportsCardProvider | undefined>(undefined);
  const [joinPaymentMethod, setJoinPaymentMethod] = useState<PaymentMethod | undefined>(undefined);
  // „Wymagaj numeru telefonu” (migracja `198`). `undefined` = jeszcze nie
  // wiadomo (nie pytaliśmy bazy), `null` = profil nie ma numeru — wtedy okno
  // zapisu pokazuje pole, a numer zapisuje się w profilu przed samym zapisem.
  const [mojNumer, setMojNumer] = useState<string | null | undefined>(undefined);
  const [joinPhone, setJoinPhone] = useState('');
  const [joinPhoneError, setJoinPhoneError] = useState<string | null>(null);
  const [guestPhone, setGuestPhone] = useState('');
  // SMS-y do gości bez konta (migracja `224`).
  const [smsCzynne, setSmsCzynne] = useState(false);
  const [smsZgodaGoscia, setSmsZgodaGoscia] = useState(false);
  const [dopisywanySms, setDopisywanySms] = useState(false);
  const [dopisywanyNumer, setDopisywanyNumer] = useState('');
  const [wpisyZSms, setWpisyZSms] = useState<Set<string>>(new Set());
  // Numery składu dla organizatora: id wpisu → numer (`telefony_skladu()`).
  const [telefonySkladuMapa, setTelefonySkladuMapa] = useState<Record<string, string> | null>(null);
  const [potwierdzoneNumery, setPotwierdzoneNumery] = useState<Record<string, boolean>>({});
  // Kod z SMS-a przy meczu z wymogiem numeru (migracja `236`).
  const { potwierdz: potwierdzNumer, okno: oknoKodu } = usePotwierdzenieNumeru();
  // Guest self-signup
  const [guestName, setGuestName] = useState('');
  // OSOBNY stan od `guestName`, który jest współdzielony z oknem zapisu gościa
  // bez konta. Tu chodzi o adres, który organizator (albo uczestnik) MOŻE podać
  // za dopisywanego znajomego — od migracji `133` to jedyna droga, żeby taki
  // gość dostał potwierdzenie, przypomnienie i wiadomość o odwołaniu meczu.
  const [emailDopisywanegoGoscia, setEmailDopisywanegoGoscia] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestRole, setGuestRole] = useState<'player' | 'goalkeeper'>('player');
  const [guestPaymentMethod, setGuestPaymentMethod] = useState<PaymentMethod | undefined>(undefined);
  const [guestHasSportsCard, setGuestHasSportsCard] = useState(false);
  const [guestSportsCardProvider, setGuestSportsCardProvider] = useState<SportsCardProvider | undefined>(undefined);
  const [guestBusy, setGuestBusy] = useState(false);
  const [showAccountPrompt, setShowAccountPrompt] = useState(false);
  // Guest post-join window: account details only after "Grasz częściej?".
  const [kontoPoZapisieOtwarte, setKontoPoZapisieOtwarte] = useState(false);
  // Logged-in post-join window (replaces the "Dołączyłeś do meczu!" toast).
  const [oknoPoZapisie, setOknoPoZapisie] = useState<{ bramkarz: boolean } | null>(null);
  // Zachęta do zaproszenia dopiero co dodanego gościa do Bojo
  const [nudgeOpen, setNudgeOpen] = useState(false);
  const [nudgeGuest, setNudgeGuest] = useState<{ name: string; claimToken: string; naRezerwie: boolean } | null>(null);
  const [newUserClaimToken, setNewUserClaimToken] = useState<string | null>(null);
  const [newUserEmail, setNewUserEmail] = useState<string | null>(null);
  const [newUserIsReserve, setNewUserIsReserve] = useState(false);
  // Mecz ma włączoną akceptację zapisów (111) — gość czeka na zgodę
  // organizatora tak samo jak zalogowany gracz, nie zajmuje miejsca w składzie.
  const [newUserPending, setNewUserPending] = useState(false);
  // Ten sam e-mail miał już nieprzejęty wpis w tym meczu (087 zwróciła istniejący
  // token zamiast duplikatu) — nagłówek ekranu zachęty mówi „wcześniej dołączyłeś",
  // nie „zapisano".
  const [newUserAlreadyJoined, setNewUserAlreadyJoined] = useState(false);
  // Podany e-mail ma już konto w Bojo (088: kolumna has_account) — ekran po zapisie
  // namawia wtedy na LOGOWANIE, nie na zakładanie drugiego konta.
  const [newUserHasAccount, setNewUserHasAccount] = useState(false);
  // Wpis ma już właściciela — 088 zwraca pusty claim_token, bo nie ma czego przejmować.
  // Osobny, uproszczony ekran: samo logowanie, bez listy korzyści i pola hasła.
  const [showAlreadyJoinedPrompt, setShowAlreadyJoinedPrompt] = useState(false);
  const [accountPassword, setAccountPassword] = useState('');
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);
  // Gdy signUpWithEmail zwróci „konto już istnieje" — przełącz to samo pole
  // hasła z rejestracji na logowanie, zamiast tylko pokazać czerwony błąd
  // i zostawić gościa bez dalszego kroku.
  const [accountEmailTaken, setAccountEmailTaken] = useState(false);
  // Legacy client-side teams (teamMode === 'brak' only)
  // Match data
  const [matchResult, setMatchResult] = useState<MatchResult | null>(null);
  const [playerGoals, setPlayerGoals] = useState<PlayerGoal[]>([]);
  // Repeat game dialog
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [repeatOpen, setRepeatOpen] = useState(false);
  const [repeatDate, setRepeatDate] = useState('');
  const [repeatTime, setRepeatTime] = useState('');
  const [repeatEnd, setRepeatEnd] = useState('');
  const [repeatBusy, setRepeatBusy] = useState(false);
  const [repeatJoin, setRepeatJoin] = useState(true);
  const [repeatRole, setRepeatRole] = useState<'player' | 'goalkeeper'>('player');
  // F-5 (docs/faza1-organizator-plan.md): „Powtórz mecz” dotąd kończyło się
  // pustym meczem — organizator znowu wklejał link i czekał, aż każdy wejdzie
  // sam. Domyślnie WŁĄCZONE (decyzja właściciela, 2026-09-23): cotygodniowa
  // ekipa jest przypadkiem głównym, nie wyjątkiem. Bez znaczenia (i bez
  // kontrolki), gdy mecz jest przypięty do grupy — tam powiadamia już
  // wyzwalacz `072` przy `INSERT` nowego meczu.
  const [zapraszajZeSkladu, setZapraszajZeSkladu] = useState(true);
  // Domyślnie rozwinięte — to teraz cała treść osobnej zakładki Ustawienia,
  // nie jedna z wielu kart na długiej stronie, więc zwijanie na wejściu
  // nie ma już sensu (dawniej `false` chroniło przed zajmowaniem miejsca).
  const [groupInfo, setGroupInfo] = useState<{ id: string; name: string; memberCount?: number } | null>(null);
  // Rozmowa meczu — poza uczestnikami widzą ją też organizator (bez względu
  // na to, czy sam gra) i cała ekipa, do której mecz jest przypięty (bez
  // względu na to, czy dany członek gra w tym konkretnym terminie).
  const [czlonekGrupyMeczu, setCzlonekGrupyMeczu] = useState(false);
  const [proposals, setProposals] = useState<TeamProposal[]>([]);
  const [inviteOpen, setInviteOpen] = useState(false);
  // B4 (audyt Lovable): skład poprzedniego meczu do zaproszenia jednym
  // kliknięciem z karty „Brakuje do kompletu". `zaproszeniPoprzedni` to liczba
  // wysłanych zaproszeń, po której przycisk mówi, co się stało.
  const [poprzedni, setPoprzedni] = useState<{ eventId: string; userIds: string[] } | null>(null);
  const [zaproszeniPoprzedni, setZaproszeniPoprzedni] = useState<number | null>(null);
  const [zapraszamPoprzednich, setZapraszamPoprzednich] = useState(false);
  const [skopiowanoBrakujacych, setSkopiowanoBrakujacych] = useState(false);
  const [qrBrakujacych, setQrBrakujacych] = useState(false);
  const [groupPickerOpen, setGroupPickerOpen] = useState(false);
  // Panel „Mecz gotowy" — tylko tuż po publikacji z kreatora.
  const [swiezoUtworzony, setSwiezoUtworzony] = useState(false);
  /** 5A (2026-12-06): the organiser's edit of the invitation in the "Mecz
   *  gotowy" panel; `null` = untouched, the generated text is used. */
  const [tekstZaproszenia, setTekstZaproszenia] = useState<string | null>(null);
  /** Token MOJEGO wpisu gościa na tym meczu, zapamiętany na tym urządzeniu.
   *  Czytany po montażu, nie przy renderze — `localStorage` nie istnieje na
   *  serwerze, a ta strona renderuje się serwerowo (metadane Open Graph). */
  const [mojTokenGoscia, setMojTokenGoscia] = useState<string | null>(null);
  // Player whose remove / to-reserve choices are open (the red X).
  const [akcjeGracza, setAkcjeGracza] = useState<string | null>(null);
  /** Podgląd wpisu gościa pod `mojTokenGoscia` — patrz useEffect niżej (X-9). */
  // Lovable audit A3: the entry behind the saved token is gone (request
  // declined or removed). Kept as a card for this visit instead of a toast
  // that vanished in seconds and left a page like a stranger's.
  const [zapisGosciaZniknal, setZapisGosciaZniknal] = useState(false);
  const [wpisGoscia, setWpisGoscia] = useState<Awaited<ReturnType<typeof podejrzyjWpisGoscia>>>(null);
  // Ile osób „Powtórz mecz” zaprosiło z poprzedniego składu (?zaproszono=N,
  // F-5) — panel „Mecz gotowy” dokłada o tym jedną linię.
  const [zaproszonoLiczba, setZaproszonoLiczba] = useState(0);
  // Wylogowany kliknął „Zaloguj się, aby dołączyć" (?dolacz=1) — po powrocie
  // z logowania otwieramy okno zapisu automatycznie zamiast zostawiać go na
  // widoku identycznym z tym sprzed logowania.
  const [chceDolaczyc, setChceDolaczyc] = useState(false);
  const [venueInfoOpen, setVenueInfoOpen] = useState(false);
  const [skopiowanyToken, setSkopiowanyToken] = useState<string | null>(null);
  const [rozliczenieSkopiowane, setRozliczenieSkopiowane] = useState(false);
  // Rescheduling from the badge. `whenConfirm` is the second gate: moving a
  // match that people already signed up for needs an explicit yes.
  const [whenOpen, setWhenOpen] = useState(false);
  const [whenDate, setWhenDate] = useState('');
  const [whenTime, setWhenTime] = useState('');
  const [whenEnd, setWhenEnd] = useState('');
  const [whenConfirm, setWhenConfirm] = useState(false);
  // Wybór widoczności z badge'a — okno zamiast natychmiastowego przełącznika.
  const [visOpen, setVisOpen] = useState(false);
  // Delegowanie uprawnień (migracja 089/090) — moje własne uprawnienia na
  // tym meczu (gdy nie jestem organizatorem) i, dla organizatora, panel
  // zarządzania listą delegatów.
  const [myDelegate, setMyDelegate] = useState<MyDelegatePermissions | null>(null);
  const [delegatesOpen, setDelegatesOpen] = useState(false);
  const [delegateCandidates, setDelegateCandidates] = useState<DelegateCandidate[]>([]);
  const [eventDelegatesList, setEventDelegatesList] = useState<EventDelegate[]>([]);
  // Lista rozwinięta u każdego kandydata z osobna zajmowała cały ekran przy
  // większej grupie — domyślnie tylko pierwsza osoba ma widoczne przełączniki,
  // reszta zwinięta do samej nazwy, rozwijalna pojedynczo.
  const [delegatesExpanded, setDelegatesExpanded] = useState<Set<string>>(new Set());
  const [delegatesBusy, setDelegatesBusy] = useState(false);
  // Oznaczanie nieobecności (Część 2C) — `nieobecniLoaded` odróżnia "jeszcze
  // nie wczytano" od "wczytano, nikt nie jest oznaczony", żeby nie dociągać
  // tego samego dwa razy (modal i przycisk rozliczenia dzielą ten sam stan).
  const [nieobecni, setNieobecni] = useState<NieobecnyWpis[]>([]);
  const [nieobecniLoaded, setNieobecniLoaded] = useState(false);
  const [nieobecniOpen, setNieobecniOpen] = useState(false);
  const [nieobecniBusy, setNieobecniBusy] = useState(false);
  // Panel "Sposoby płatności" dla delegata bez can_edit — osobny od pełnego
  // formularza edycji, bo tamten wymaga can_edit (patrz canManageEvent).
  const [payMethods, setPayMethods] = useState<PaymentMethod[]>([]);
  const [payBlik, setPayBlik] = useState('');
  const [payBusy, setPayBusy] = useState(false);

  // Jedno wywołanie dla wszystkich okien tej strony — hook musi lecieć
  // bezwarunkowo, więc stan „czy cokolwiek jest otwarte" liczymy tutaj.
  useBlokadaPrzewijania(
    joinDialogOpen || joinAsGuestDialogOpen || leaveConfirmOpen || deleteConfirmOpen || venueInfoOpen
    || repeatOpen || inviteOpen || groupPickerOpen || whenOpen || visOpen || showAccountPrompt
    || showAlreadyJoinedPrompt || nieobecniOpen || delegatesOpen,
  );
  const loadMatchData = useCallback(async (ev: EventItem) => {
    if (!ev.trackResults) return;
    const [result, goals] = await Promise.all([getMatchResult(ev.id), getPlayerGoals(ev.id)]);
    setMatchResult(result);
    setPlayerGoals(goals);
  }, []);

  const load = useCallback(async () => {
    setBladWczytania(false);
    setNotFound(false);
    try {
      const { event: ev, participants: parts } = await getEvent(id);
      setEvent(ev);
      setParticipants(parts);
      // PORZĄDKOWANIE KOLEJKI POZA ŚCIEŻKĄ KRYTYCZNĄ. Wygaszenie przeterminowanej
      // oferty i podanie miejsca dalej to czynność pomocnicza — nie ma crona, więc
      // robi to czyjeś wejście na stronę. Do 2026-09-03 stała jako `await` PRZED
      // `getEvent`, w tym samym `try`, którego `catch` renderował „Nie znaleziono
      // wydarzenia": awaria sprzątania gasiła całą stronę meczu. Ten sam wzorzec
      // co `getWypisania()` niżej.
      syncReserveClaim(id).catch(() => {});
      // Osobno i bez `await` w łańcuchu danych meczu: lista wypisań jest
      // dodatkiem, a nie warunkiem narysowania strony. `getWypisania()` sama
      // zwraca pustą listę przy błędzie.
      getWypisania(id).then(setWypisania).catch(() => setWypisania([]));
      setPayMethods(ev.acceptedPaymentMethods);
      setPayBlik(ev.blikPhone ?? '');
      // Wynik meczu to dodatek do strony, nie warunek jej narysowania.
      await loadMatchData(ev).catch(() => {});
      // Organizator nie musi pytać o własne uprawnienia — jest zawsze
      // w pełni uprawniony. Ktokolwiek inny: dociągamy jego wiersz delegata,
      // jeśli istnieje (`null`, gdy nie ma żadnego).
      if (user && user.id !== ev.organizerId) {
        getMyDelegatePermissions(id, user.id).then(setMyDelegate).catch(() => setMyDelegate(null));
      } else {
        setMyDelegate(null);
      }
      // Proposals only matter once the match actually uses teams.
      if (ev.teamMode !== 'brak') {
        getTeamProposals(id, user?.id).then(setProposals).catch(() => {});
      } else {
        setProposals([]);
      }
      if (ev.groupId) {
        import('@/lib/groups').then(({ getGroup, isGroupMember }) => {
          getGroup(ev.groupId!).then((g) => g && setGroupInfo({ id: g.id, name: g.name, memberCount: g.memberCount })).catch(() => {});
          if (user) isGroupMember(ev.groupId!, user.id).then(setCzlonekGrupyMeczu).catch(() => setCzlonekGrupyMeczu(false));
          else setCzlonekGrupyMeczu(false);
        });
      } else {
        setGroupInfo(null);
        setCzlonekGrupyMeczu(false);
      }
    } catch (e) {
      // JEDYNY BŁĄD, KTÓRY ZNACZY „NIE MA TAKIEGO MECZU", to `PGRST116` —
      // `.single()` przy zerze wierszy. Wszystko inne (brak zasięgu, 500,
      // odmowa polityki) to awaria po drodze. Wcześniej oba przypadki
      // renderowały ten sam ekran, więc gracz, który dostał od organizatora
      // link i miał chwilę słaby zasięg, czytał „Nie znaleziono wydarzenia" —
      // czyli „twój kolega wysłał ci link do czegoś, czego nie ma".
      if (toBrakWiersza(e)) setNotFound(true);
      else setBladWczytania(true);
    } finally {
      setLoading(false);
    }
  }, [id, loadMatchData, user?.id]);

  useEffect(() => { load(); }, [load]);

  // ILU LUDZI OTWIERA LINK, KTÓRY WYSŁAŁ ORGANIZATOR. To jest ta jedna liczba,
  // wokół której kręci się faza 1 — i jedyne zdarzenie, które musi powstawać
  // także dla NIEZALOGOWANYCH (polityka INSERT na `analytics_events` dopuszcza
  // `user_id IS NULL`). Bez niej „wysłałem link” i „ktoś dołączył”
  // to dwie liczby bez niczego pomiędzy.
  //
  // Trzy warunki, żeby to nie było licznikiem odsłon: tylko wejście z ZEWNĄTRZ
  // (`document.referrer` spoza tego hosta — czat, wyszukiwarka, wklejony link),
  // najwyżej raz na mecz na sesję karty (`sessionStorage`) i dopiero gdy mecz
  // faktycznie się wczytał.
  const linkPoliczony = useRef(false);
  useEffect(() => {
    if (linkPoliczony.current || !event) return;
    if (typeof window === 'undefined') return;
    linkPoliczony.current = true;
    try {
      const klucz = `bojo:link-policzony:${id}`;
      if (sessionStorage.getItem(klucz)) return;
      const ref = document.referrer;
      const zZewnatrz = !ref || new URL(ref).host !== window.location.host;
      if (!zZewnatrz) return;
      sessionStorage.setItem(klucz, '1');
      track('event_link_opened', { eventId: id, zalogowany: !!user });
    } catch {
      // Prywatne okno, zablokowane `sessionStorage`, dziwny `referrer` — pomiar
      // jest wygodą, nie funkcją. Milczymy.
    }
  }, [event, id, user]);

  // Czy na tym urządzeniu zapisał się gość bez konta. Zalogowanego to nie
  // dotyczy: albo przejął ten wpis (i wtedy jest zwykłym uczestnikiem), albo
  // ogląda mecz ze swojego konta — w obu przypadkach pasek „to Ty" byłby
  // mówieniem o cudzym wpisie.
  useEffect(() => {
    if (!user) {
      setMojTokenGoscia(mojWpisGoscia(id));
      return;
    }
    // Zalogowanie zamyka sprawę tego wpisu: albo właśnie go przejął (to jedyna
    // droga z tej strony do konta), albo ogląda mecz ze swojego konta. Tak czy
    // inaczej zapamiętany token przestaje cokolwiek znaczyć — zostawiony
    // wracałby jako „jesteś zapisany" po wylogowaniu.
    zapomnijWpisGoscia(id);
    setMojTokenGoscia(null);
  }, [id, user]);

  // Stan wpisu gościa POD TOKENEM — nie ten sam co `myConfirmed`/`myClaimOffer`
  // (te szukają po `userId`, gość go nie ma). Bez tego strona nie miała jak
  // się dowiedzieć, że wpis, do którego prowadzi zapamiętany token, już nie
  // istnieje (X-9): prośba odrzucona albo organizator usunął — a pasek
  // „Jesteś zapisany(a)" i tak zostawał, bo jedynym sygnałem był sam token
  // w `localStorage`, którego nikt nie kasował.
  useEffect(() => {
    if (!mojTokenGoscia) { setWpisGoscia(null); return; }
    let aktualny = true;
    podejrzyjWpisGoscia(mojTokenGoscia).then((wpis) => {
      if (!aktualny) return;
      if (!wpis) {
        // Wiersz zniknął (prośba odrzucona, organizator usunął) — token na
        // urządzeniu wskazuje już na nic. Zapominamy go, żeby pasek „Dołącz"
        // wrócił sam (`joinBarVisible` zależy od `!mojTokenGoscia`).
        zapomnijWpisGoscia(id);
        setMojTokenGoscia(null);
        setZapisGosciaZniknal(true);
        return;
      }
      setWpisGoscia(wpis);
    }).catch(() => { /* strona działa dalej na tym, co już wie — token spróbujemy odczytać przy następnym wejściu */ });
    return () => { aktualny = false; };
  }, [mojTokenGoscia, id]);

  // Kreator przekierowuje tu z `?utworzono=1`, żeby pokazać panel „Mecz gotowy".
  //
  // Parametr czytamy z `window.location`, a NIE przez `useSearchParams()`: ten
  // hak wymusza na trasie prerenderowanej bail-out do CSR i wywala produkcyjny
  // build błędem `missing-suspense-with-csr-bailout`. Lokalnie się to nie
  // powtórzy — wychodzi dopiero na Vercelu (patrz AGENTS.md).
  //
  // Zaraz po odczycie zdejmujemy parametr z adresu. Dwa powody: odświeżenie
  // strony nie pokaże panelu drugi raz, a „Kopiuj link" nie złapie go do
  // schowka — choć ten drugi jest już zabezpieczony osobno, bo kopiuje
  // `eventUrl()`, nie `window.location.href`.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const p = new URLSearchParams(window.location.search);
    const zap = Number(p.get('zaproszono') ?? '0');
    if (zap > 0) setZaproszonoLiczba(zap);
    // Wylogowany klika „Zaloguj się, aby dołączyć" i wraca na tę samą stronę
    // po zalogowaniu — dotąd lądował na widoku identycznym z tym sprzed
    // logowania i musiał od nowa znaleźć przycisk „Dołącz". `?dolacz=1` niesie
    // tę intencję przez logowanie, tym samym wzorem co `?utworzono=1`.
    const dolacz = p.get('dolacz') === '1';
    if (dolacz) setChceDolaczyc(true);
    if (p.get('utworzono') !== '1' && !dolacz) return;
    if (p.get('utworzono') === '1') setSwiezoUtworzony(true);
    p.delete('utworzono');
    p.delete('dolacz');
    p.delete('zaproszono');
    const q = p.toString();
    window.history.replaceState({}, '', `${window.location.pathname}${q ? `?${q}` : ''}`);
  }, []);

  // Otwarcie okna zapisu po powrocie z logowania — osobny efekt, bo musi
  // poczekać, aż skończy się `authLoading` i wczyta mecz. Nie zapisujemy
  // nikogo automatycznie: to łamałoby regułę „nikt nie trafia do składu po
  // cichu" (docs/domena.md) i przy meczu płatnym pominęłoby wybór sposobu
  // płatności.
  //
  // `eventStarted`/`regulars` są liczone niżej w komponencie (po early
  // returnach dla `loading`/`notFound`), więc ten efekt — hook, musi stać
  // przed nimi — liczy to samo inline z `event`/`participants`, żeby nie
  // odwoływać się do stałych `const`, które w tym miejscu pliku jeszcze
  // nie istnieją.
  useEffect(() => {
    if (!chceDolaczyc || authLoading || loading || !user || !event) return;
    setChceDolaczyc(false);
    if (event.status === 'cancelled') return;
    // Zamknięte zapisy zatrzymują to okno z tego samego powodu co odwołanie
    // linijkę wyżej — i ten warunek jest tu potrzebny OSOBNO, mimo że pasek
    // „Dołącz" ma już swój. Ta ścieżka pomija pasek całkowicie: `?dolacz=1`
    // niesie intencję przez logowanie i otwiera okno samo. Bez tego warunku
    // człowiek, który kliknął „Zaloguj się, aby dołączyć" chwilę przed
    // zamknięciem zapisów, wraca po zalogowaniu do otwartego okna zapisu
    // i dostaje odmowę z bazy dopiero po kliknięciu „Zapisz mnie".
    if (event.zapisyZamkniete) return;
    let started = true;
    try {
      const [y, m, d] = event.date.split('-').map(Number);
      const [h, min] = (event.time ?? '00:00').split(':').map(Number);
      started = Date.now() >= new Date(y, m - 1, d, h, min).getTime();
    } catch { /* started zostaje true — bezpieczniej nie otwierać okna */ }
    if (started) return;
    if (participants.some((p) => p.userId === user.id)) return; // już zapisany
    const takenSpots = participants.filter((p) => !p.pendingApproval && !p.isReserve).length;
    setJoinRole('player');
    setJoinAsReserve(takenSpots >= event.maxPlayers);
    otworzOknoZapisu();
  }, [chceDolaczyc, authLoading, loading, user, event, participants]);

  // Zakładki widoczne w pasku — musi być liczone TUTAJ, przed `if (loading)`/
  // `if (notFound || !event)` niżej, bo `useSwipeZakladek` to hook i musi
  // wywoływać się bezwarunkowo, w tej samej kolejności na każdym renderze.
  // Poniżej te same cztery reguły co przy `canManageEvent`/`resultsAvailable`/
  // `isCancelled`/`mojaDruzyna` (liczonych drugi raz, później, dla reszty
  // strony) — bo tamte konsty odwołują się wprost do `event.organizerId` itp.
  // i wywaliłyby się, dopóki `event` jest `null`. ZMIENIAJĄC REGUŁĘ WIDOCZNOŚCI
  // ZAKŁADKI, ZMIEŃ OBA MIEJSCA — ten sam wzorzec celowego zdublowania co
  // `joinEvent`/`addGuest`/`confirmFromMaybe` (patrz docs/domena.md).
  const widoczneZakladkiObiekty = useMemo<[EventTab, string][]>(() => {
    if (!event) return [EVENT_TAB_LABELS[0]];
    const canManageEventWczesnie = !!user && (user.id === event.organizerId || !!myDelegate?.canEdit);
    const isCancelledWczesnie = event.status === 'cancelled';
    // resultsAvailable: event started + 30 min buffer before result form is shown
    const resultsAvailableWczesnie = (() => {
      try {
        const [y, m, d] = event.date.split('-').map(Number);
        const [h, min] = (event.time ?? '00:00').split(':').map(Number);
        return Date.now() >= new Date(y, m - 1, d, h, min).getTime() + 30 * 60 * 1000;
      } catch { return true; }
    })();
    const mojaDruzynaWczesnie = (() => {
      const rzad = participants.find((p) => p.userId && p.userId === user?.id && !p.pendingApproval && p.rsvp !== 'maybe');
      return rzad?.team === 'A' || rzad?.team === 'B' ? rzad.team : null;
    })();
    return EVENT_TAB_LABELS.filter(([t]) => {
      if (t === 'ustawienia') return canManageEventWczesnie;
      // Wynik pojawia się DOPIERO po meczu. Wcześniej zakładka istniała od
      // stworzenia meczu i po kliknięciu mówiła tylko, że wyniku jeszcze nie
      // ma — czyli zajmowała miejsce w pasku, nie dając nic w zamian.
      if (t === 'wynik') return resultsAvailableWczesnie && !isCancelledWczesnie;
      // Rozliczenia bez kosztu to pusta zakładka — mecz za darmo nie ma
      // czego dzielić. Zgłoszone wprost: „rozliczenia są puste".
      // and only for someone in the match: a stranger opening the link has
      // nothing to settle (2026-12-07).
      if (t === 'rozliczenia') return event.costGrosze > 0 && (canManageEventWczesnie || participants.some((p) => !!p.userId && p.userId === user?.id));
      // Taktyka: po publikacji składów i tylko dla kogoś, kto ma drużynę
      // w tym meczu — patrz komentarz przy EVENT_TAB_LABELS.
      if (t === 'taktyka') return !!mojaDruzynaWczesnie && event.teamsPublished && !isCancelledWczesnie;
      return true;
    });
  }, [event, user, myDelegate, participants]);

  // Własny numer — tylko przy meczu, który go wymaga, i nie dla organizatora
  // (strażnik w bazie go nie pyta). Na innych meczach nie ma po co pytać.
  const wymagaTelefonuOdMnie = !!event?.requirePhone && !!user && user.id !== event?.organizerId;
  useEffect(() => {
    if (!wymagaTelefonuOdMnie) return;
    let anulowane = false;
    mojTelefon()
      .then((t) => { if (!anulowane) setMojNumer(t.phone); })
      .catch(() => { if (!anulowane) setMojNumer(null); });
    return () => { anulowane = true; };
  }, [wymagaTelefonuOdMnie]);

  // Numery składu: organizator i delegat od składu, wyłącznie przy wymogu.
  // Baza i tak odda pustą listę komuś innemu; warunek tutaj oszczędza tylko
  // zapytanie. Zależy od `participants`, żeby nowy zapis od razu miał numer.
  const widzeTelefonySkladu = !!event?.requirePhone && !!user
    && (user.id === event?.organizerId || !!myDelegate?.canEdit || !!myDelegate?.canManageSquad);
  useEffect(() => {
    if (!widzeTelefonySkladu || !event) { setTelefonySkladuMapa(null); return; }
    let anulowane = false;
    telefonySkladu(event.id)
      .then((m) => { if (!anulowane) setTelefonySkladuMapa(m); })
      .catch((e) => console.warn('[telefony_skladu]', e));
    void telefonyPotwierdzone(event.id).then((m) => { if (!anulowane) setPotwierdzoneNumery(m); });
    return () => { anulowane = true; };
  }, [widzeTelefonySkladu, event, participants]);

  // Czy ten mecz zbiera numery do SMS-ów. Przy wyłączonym kanale `false`.
  const idMeczu = event?.id;
  useEffect(() => {
    if (!idMeczu) return;
    let anulowane = false;
    void smsDlaMeczu(idMeczu).then((v) => { if (!anulowane) setSmsCzynne(v); });
    return () => { anulowane = true; };
  }, [idMeczu]);

  const zarzadzaSkladem = !!user
    && (user.id === event?.organizerId || !!myDelegate?.canEdit || !!myDelegate?.canManageSquad);
  useEffect(() => {
    if (!smsCzynne || !zarzadzaSkladem || !idMeczu) return;
    let anulowane = false;
    void goscieZSms(idMeczu).then((v) => { if (!anulowane) setWpisyZSms(v); });
    return () => { anulowane = true; };
  }, [smsCzynne, zarzadzaSkladem, idMeczu, participants]);

  // Skład poprzedniego meczu (B4). Liczy się tylko u kogoś, kto może
  // zapraszać do składu, i na nowo po każdej zmianie składu, żeby osoba,
  // która właśnie się zapisała, zniknęła z liczby.
  const mogeZapraszacPoprzednich = !!event && !!user
    && (user.id === event.organizerId || !!myDelegate?.canEdit || !!myDelegate?.canManageSquad);
  useEffect(() => {
    if (!mogeZapraszacPoprzednich || !event) { setPoprzedni(null); return; }
    let anulowane = false;
    poprzedniSklad(event, participants.map((p) => p.userId).filter((u): u is string => !!u))
      .then((w) => { if (!anulowane) setPoprzedni(w); })
      .catch((e) => console.warn('[poprzedni_sklad]', e));
    return () => { anulowane = true; };
  }, [mogeZapraszacPoprzednich, event, participants]);

  // The strip and the swipe skip Ustawienia: it opens from the gear in the top bar.
  const zakladkiPaska = widoczneZakladkiObiekty.filter(([t]) => t !== 'ustawienia');
  const gestSwipe = useSwipeZakladek(zakladkiPaska.map(([t]) => t), tab, goToTab);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 max-w-2xl mx-auto w-full px-4 py-8">
          <div className="h-40 bg-slate-100 rounded-xl animate-pulse" />
        </main>
      </div>
    );
  }
  if (bladWczytania) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 flex items-center justify-center px-4">
          <div className="w-full max-w-sm text-center">
            <WifiOff className="mx-auto mb-3 h-10 w-10 text-slate-300" />
            <p className="font-semibold text-ink">Nie udało się wczytać meczu</p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Sprawdź połączenie i spróbuj jeszcze raz, link jest w porządku.
            </p>
            <Button size="lg" className="mt-4 w-full" onClick={() => { setLoading(true); load(); }}>
              Spróbuj ponownie
            </Button>
          </div>
        </main>
      </div>
    );
  }
  if (notFound || !event) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 flex items-center justify-center px-4 text-center text-slate-500">
          <div>
            <X className="w-10 h-10 mx-auto mb-3 text-slate-300" />
            <p className="font-medium">Nie znaleziono wydarzenia</p>
          </div>
        </main>
      </div>
    );
  }

  // Deliberately broader than `isOwner` — drives support/moderation affordances
  // (guest management, entering the match result), not the management panel.
  // The "Zarządzaj wydarzeniem" panel below is gated on `isOwner`, so an admin
  // never gets a shortcut into someone else's match from there.
  // ADMINISTRATOR NIE JEST ORGANIZATOREM. Wcześniej `|| isAdmin` dawało mu
  // pełny panel: losowanie składu, przypisywanie drużyn, gwiazdkę kapitana,
  // ustawienia meczu. Kontrolki się pokazywały, a polityki w bazie znały
  // wyłącznie organizatora i delegata — więc klikanie kończyło się czerwonym
  // komunikatem o RLS. Łataliśmy to trzy razy po stronie bazy (`098`, `104`,
  // `106`) i za każdym razem wychodziło coś kolejnego: przypisanie drużyny,
  // zapis taktyki, głos na propozycję składu.
  //
  // Uprawnienie administratora jest tu po prostu niepotrzebne: mecze prowadzą
  // organizatorzy, a admin ma własne ekrany (`/admin/*`). Jeden warunek mniej
  // to koniec całej klasy błędów „przycisk, który nic nie robi".
  const isOrganizer = !!user && user.id === event.organizerId;
  // Strict ownership — only the actual creator, never admins. Drives the inline
  // "Edytuj" link so admins don't see an edit shortcut on other people's events.
  const isOwner = !!user && user.id === event.organizerId;
  // Gościa dopisuje często uczestnik, nie organizator (`allowGuestAdds`
  // pozwala każdemu) — i to właśnie ten, kto go przyprowadził, ma z nim
  // kontakt. Dotąd link przejęcia wpisu mógł wysłać wyłącznie organizator,
  // czyli najczęściej osoba, która gościa w ogóle nie zna.
  // Delegowanie uprawnień organizatora (migracja 089/090, `lib/eventDelegates.ts`).
  // `can_edit` u delegata daje wszystko — spójne z tym, że RLS też traktuje
  // can_edit jako nadzbiór can_manage_squad/can_manage_payments (patrz
  // `can_manage_squad()`/`can_manage_payments()` w migracji 089).
  const canEditDelegate = !!myDelegate?.canEdit;
  const canManageSquad = isOrganizer || canEditDelegate || !!myDelegate?.canManageSquad;
  const canManagePayments = isOrganizer || canEditDelegate || !!myDelegate?.canManagePayments;
  // Zastępuje `isOwner` w miejscach, gdzie chodzi o pełną edycję (termin,
  // ustawienia, odwołanie meczu) — NIE w miejscach, gdzie `isOwner` oznacza
  // ścisłą własność (np. "Usuń na stałe", zarządzanie listą delegatów).
  const canManageEvent = isOwner || canEditDelegate;
  const mozeZaprosic = (p: EventParticipant) => isOrganizer || canManageSquad || (!!user && p.addedBy === user.id);
  // Pending requests don't count toward the roster or capacity.
  const confirmed = participants.filter((p) => !p.pendingApproval);
  const pendingRequests = participants.filter((p) => p.pendingApproval);
  const regulars = confirmed.filter((p) => !p.isReserve);
  // Obserwujący („może") siedzi w bazie z `is_reserve = true` — to sztuczka,
  // żeby nie zajmował miejsca w składzie, a nie deklaracja gry. Bez tego filtru
  // wpadał do kolejki rezerwowej i człowiek, który kliknął „Obserwuj",
  // widział siebie jako rezerwowego.
  // Kto jest winien wpłatę organizatorowi — czyli `regulars` BEZ samego
  // organizatora. Płaci za obiekt i zbiera od reszty, jego własny wiersz
  // w składzie nigdy nie jest „zaległością", choć w bazie wygląda tak samo
  // jak każdy inny nieopłacony wpis (`has_paid = false`). Cała księgowość
  // rozliczenia (panel „Podział kosztów", „Wyślij rozliczenie ekipie", karta
  // „Po meczu") liczy z `placacy`, nigdy z `regulars` wprost.
  const placacy = regulars.filter((p) => winienWplate(p, event.organizerId));
  // Sortowane po `momentZapisu`, nie po kolejności z zapytania (to ostatnie
  // idzie po `created_at`, patrz `lib/events.ts:getEvent`): dla kogoś, kto
  // najpierw obserwował i potem dołączył, kolejka ma liczyć się od momentu
  // dołączenia, nie od momentu kliknięcia „Obserwuj" (migracja `110`).
  const reserves = confirmed
    .filter((p) => p.isReserve && p.rsvp !== 'maybe')
    .sort((a, b) => momentZapisu(a).localeCompare(momentZapisu(b)));
  // Gość przejmuje wpis, dopóki ma token — po przejęciu `is_guest` przechodzi
  // na false (migracja 066), więc licznik sam się zeruje bez dodatkowego stanu.
  // Wpis gościa, który ma jeszcze co przejmować. Do migracji `127` poznawaliśmy
  // to po obecności `claimToken` w wierszu — ale ten token był wtedy czytelny
  // dla każdego, kto otworzył stronę meczu. Dziś pytamy o STAN wpisu, a sam
  // token dociągamy dopiero w chwili wysyłania zaproszenia.
  const niePrzejeciGoscie = [...regulars, ...reserves].filter(doPrzejecia);
  const myConfirmed = confirmed.find((p) => p.userId && p.userId === user?.id && p.rsvp !== 'maybe');
  const myMaybe = confirmed.find((p) => p.userId && p.userId === user?.id && p.rsvp === 'maybe');
  const myPendingRequest = pendingRequests.find((p) => p.userId && p.userId === user?.id);
  // "myParticipation" = I'm in the roster (confirmed). Pending is handled separately.
  const myParticipation = myConfirmed;
  // My row whichever way I'm in — confirmed or "maybe" (used by the leave dialog).
  const myEntry = myConfirmed ?? myMaybe;
  // Am I already tied to this match in any way? Drives whether the UI still
  // pitches joining — a squad member, reserve, pending request or observer has
  // nothing to act on when the match fills up.
  const amIInvolved = !!(myConfirmed || myMaybe || myPendingRequest);
  // Rezerwowy nie ma miejsca w składzie, więc „wypisz się z meczu" myli —
  // sugeruje, że coś zwalnia. Wypisuje się z kolejki, nie ze składu.
  const amIReserve = !!myConfirmed?.isReserve;
  // Goalkeeper distinction is an explicit per-event setting now. Stoi TUTAJ,
  // a nie niżej przy `gkCount`, bo baza prowadzi osobne kolejki rezerwowe dla
  // pola i dla bramkarzy — pozycja w kolejce liczona linijkę niżej musi o tym
  // wiedzieć.
  const gkEnabled = event.goalkeepersEnabled;
  // Moje miejsce w kolejce rezerwowej (1 = następny). Liczone przez
  // `lib/kolejkaRezerwy.ts`, czyli tą samą regułą, którą baza rozdaje oferty.
  //
  // Wcześniej stało tu `reserves.filter((p) => !p.claimPassed).findIndex(...)`,
  // które IGNOROWAŁO ROLĘ — a baza prowadzi osobne kolejki dla pola i dla
  // bramkarzy. Bramkarz jedyny w swojej kolejce czytał „Rezerwa · 4." i „przed
  // Tobą 3 osoby", choć wchodził następny. Okno zapisu tuż obok liczyło to
  // z rolą, więc jedna aplikacja podawała dwie różne liczby.
  const myReservePosition = amIReserve && myConfirmed
    ? pozycjaWKolejce(myConfirmed, reserves, gkEnabled)
    : null;
  // A freed spot currently offered to me (I'm on the reserve and it's my turn).
  // `p.userId &&`: a guest row has no userId and a logged-out visitor has no
  // user, so `undefined === undefined` handed every stranger a guest's offer.
  const myClaimOffer = reserves.find((p) => p.userId && p.userId === user?.id && p.claimOfferedAt);
  const claimDeadline = myClaimOffer ? terminOferty(myClaimOffer, event.reserveClaimMinutes) : null;
  // An expired offer is not an offer: the card used to read "Masz czas czas
  // minął" while the guest bar still said "Masz czas do 23:06".
  const ofertaKontaAktywna = !!myClaimOffer && (!claimDeadline || claimDeadline.getTime() > Date.now());
  const ofertaGosciaDo = !user && wpisGoscia?.naRezerwie && wpisGoscia.ofertaDo ? new Date(wpisGoscia.ofertaDo) : null;
  const ofertaGosciaAktywna = !!ofertaGosciaDo && ofertaGosciaDo.getTime() > Date.now();
  const terminOfertyTeraz = ofertaGosciaAktywna ? ofertaGosciaDo : ofertaKontaAktywna ? claimDeadline : null;
  // A guest has no userId, so the queue position is found by name, and only
  // when the name is unique among guests on the reserve.
  const pozycjaGosciaNaRezerwie = (() => {
    if (user || !wpisGoscia?.naRezerwie) return 0;
    const kandydaci = reserves.map((p, i) => ({ p, i })).filter(({ p }) => !p.userId && p.name === wpisGoscia.imie);
    return kandydaci.length === 1 ? kandydaci[0].i + 1 : 0;
  })();
  // Rezerwowi z aktywną ofertą trzymają miejsce, choć formalnie są jeszcze na
  // rezerwie (X-4). Bez tego ktoś z zewnątrz widział „Zostało 1 wolne
  // miejsce" i okno „Zapisać się na mecz?", choć baza i tak kierowała zapis
  // na rezerwę — licznik obiecywał miejsce, którego nie było.
  const oferty = ofertyWToku(reserves, event.reserveClaimMinutes);
  const takenSpots = regulars.length;
  // Wolne miejsca liczone tak, jak faktycznie może je dostać KTOŚ Z ZEWNĄTRZ:
  // skład PLUS trzymane oferty. `wolne` (rozbicie na role) i `isFull` (dalej)
  // liczą z tego samego zbioru, żeby licznik, tytuł okna zapisu i pasek
  // zgadzały się z tym, co zrobi baza.
  const wolne = wolneMiejscaWgRol([...regulars, ...oferty], event);
  // Free spots exist, but only in goal: said once, in its own line under the counter.
  const tylkoBramkarze = gkEnabled && wolne.rozdzielone && wolne.pole === 0 && wolne.bramkarze > 0;
  const isFull = wolne.razem === 0;
  // Najbliższy termin, w którym trzymane miejsce wraca do kolejki — pod
  // licznik „X miejsce czeka na osobę z rezerwy" (X-4/X-3), nie tylko pod
  // kartę oferty samego rezerwowego.
  const najblizszaOfertaTermin = oferty.reduce<Date | null>((min, p) => {
    const t = terminOferty(p, event.reserveClaimMinutes);
    return t && (!min || t < min) ? t : min;
  }, null);
  const eventLoc = eventLocation(event);
  // Kafelek pokazuje NAZWĘ obiektu, adres dopiero w jej braku.
  //
  // Było odwrotnie, z uzasadnieniem „nazwy z katalogu są generyczne (»Boisko —
  // piłka nożna«), a ulica mówi więcej". Po imporcie z OSM to już nieprawda:
  // obiekty mają własne nazwy („Szkoła Podstawowa nr 5 — boisko piłkarskie"),
  // a miejscowość zniknęła z nazwy, więc nie dubluje adresu. Przy okazji
  // znikła sprzeczność: nagłówek mówił „ul. Pawia", a okno zapisu na ten sam
  // mecz — pełną nazwę szkoły.
  const venueBadgeLabel = eventLoc.primary || eventLoc.secondary;

  const showTeams = event.teamMode !== 'brak';
  const gkCount = regulars.filter((p) => p.isGoalkeeper).length;
  const gkFull = gkCount >= (event.maxGoalkeepers ?? 2);
  const costPln = event.costGrosze > 0 ? zl(event.costGrosze) : null;
  const goalsMap: Record<string, number> = {};
  for (const g of playerGoals) goalsMap[g.participantId] = g.goals;
  const teamA = regulars.filter((p) => p.team === 'A');
  const teamB = regulars.filter((p) => p.team === 'B');
  // Moja drużyna w tym meczu — zasila zakładkę „Taktyka". `undefined`, gdy nie
  // gram albo nie mam jeszcze przypisanej drużyny; wtedy zakładki nie ma.
  const mojaDruzyna = (myParticipation?.team === 'A' || myParticipation?.team === 'B')
    ? myParticipation.team
    : undefined;
  const mojiGracze = mojaDruzyna === 'A' ? teamA : mojaDruzyna === 'B' ? teamB : [];
  const kapitanMojejDruzyny = mojiGracze.find((p) => p.isCaptain)?.name;
  const unassigned = regulars.filter((p) => !p.team);

  // Gole przy nazwisku w składzie — jedyne aktywnie zapisywane źródło jest
  // `match_results.result_data.scorers` (tabela `player_goals` to martwy duplikat).
  const golyMap: Record<string, number> = {};
  if (matchResult?.resultData?.type === 'goals') {
    for (const s of matchResult.resultData.scorers ?? []) {
      if (s.goals > 0) golyMap[s.participantId] = s.goals;
    }
  }

  const timeStr = `${event.time?.slice(0, 5) ?? ''}${event.endTime ? `–${event.endTime.slice(0, 5)}` : ''}`;

  // ── Karta „Kiedy i gdzie" ────────────────────────────────────────────
  // Pełna data, nie skrót z paska nagłówka: karta ma miejsce, a „niedziela,
  // 30 sierpnia" czyta się bez dekodowania w przeciwieństwie do „niedz. 30 sie".
  let dataPelna = event.date;
  try {
    dataPelna = format(parseISO(event.date), 'EEEE, d MMMM', { locale: pl });
  } catch {}
  // The header card keeps the date on ONE line (owner, 2026-12-21): when it
  // does not fit, the weekday shortens first („Śr., 23 grudnia": the full
  // month reads better than „gru"), then the month too („Śr., 23 gru").
  // Steps for the one-line date in the header, see `TerminJednaLinia`.
  const wariantyDatyKlucz = (() => {
    try {
      const d = parseISO(event.date);
      return [dataPelna, format(d, 'EEE, d MMMM', { locale: pl }), format(d, 'EEE, d MMM', { locale: pl })].map(zWielkiejLitery).join('|');
    } catch {
      return zWielkiejLitery(dataPelna);
    }
  })();
  // Duration ("· 90 min") dropped from the card (owner, 2026-12-08).
  // Adres do dojazdu: `secondary` z `eventLocation()` to adres, `primary` bywa
  // samą nazwą obiektu. Do Map Google lepszy jest adres, ale gdy go nie ma,
  // nazwa własna („Orlik Rataje") też coś znajdzie.
  const adresPelny = eventLoc.secondary ?? eventLoc.primary ?? null;
  const dojazdHref = linkDojazdu({ lat: event.lat, lng: event.lng, adres: adresPelny });
  // Odliczanie w ostatnich 24h — ta sama funkcja i ten sam próg, co na kartach
  // list (`EventBrowseCard`). Strona SZCZEGÓŁÓW meczu pokazywała dotąd MNIEJ
  // informacji o terminie niż karta, z której się na nią weszło — data
  // dwunastopunktowym szarym tekstem, bez „za 3 h". Zgłoszone wprost.
  const zaCzas = timeUntil(event.date, event.time);

  // Handlers
  const handleMaybe = async () => {
    if (!user) return;
    setBusy(true);
    try {
      await joinEventMaybe(event.id, user.id, displayName(user));
      await load();
      toast('Obserwujesz ten mecz, znajdziesz go w Twoich meczach');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setBusy(false); }
  };

  const handleAcceptClaim = async () => {
    if (!ofertaKontaAktywna && !ofertaGosciaAktywna) return;
    setBusy(true);
    try {
      if (ofertaGosciaAktywna && mojTokenGoscia) {
        await przyjmijOferteGoscia(mojTokenGoscia);
        setWpisGoscia(await podejrzyjWpisGoscia(mojTokenGoscia));
      } else if (myClaimOffer) {
        await acceptReserveClaim(myClaimOffer.id);
      }
      await load();
      toast('Jesteś w składzie! ⚽');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setBusy(false); }
  };

  const handleDeclineClaim = async () => {
    if (!ofertaKontaAktywna && !ofertaGosciaAktywna) return;
    if (await potwierdz({
      tytul: 'Odpuszczasz to miejsce?',
      konsekwencje: [
        'Miejsce dostanie kolejna osoba z listy rezerwowej.',
        // Do 2026-09-08 stało tu, że „kolejna oferta przyjdzie, gdy zwolni się
        // następne miejsce" — a `claim_passed = true` wykluczało gracza
        // z kolejki na stałe (migracja `135` opisuje całość). Tekst obiecywał
        // dokładnie odwrotność tego, co robiła baza, i to w chwili podejmowania
        // decyzji. Odpuszczenie ZOSTAJE ostateczne — zmieniamy obietnicę, nie
        // zachowanie; nieodebrana w czasie oferta to osobna sprawa i tam gracz
        // wraca na koniec kolejki.
        'Wypadasz z kolejki rezerwowej, kolejnej oferty nie będzie. Organizator nadal może dopisać Cię ręcznie.',
        'Jeśli po prostu nie zdążysz odpowiedzieć, zostajesz w kolejce, na jej końcu.',
      ],
      potwierdzLabel: 'Odpuszczam',
    }) !== 'tak') return;
    setBusy(true);
    try {
      if (ofertaGosciaAktywna && mojTokenGoscia) {
        await odpuscOferteGoscia(mojTokenGoscia);
        setWpisGoscia(await podejrzyjWpisGoscia(mojTokenGoscia));
      } else if (myClaimOffer) {
        await declineReserveClaim(myClaimOffer.id, event.id);
      }
      await load();
      toast('Miejsce przeszło do kolejnej osoby');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setBusy(false); }
  };

  // --- Propozycje składów -------------------------------------------------
  const reloadProposals = async () => {
    try { setProposals(await getTeamProposals(event.id, user?.id)); } catch { /* ignore */ }
  };

  const handleProposeTeams = async (picks: Record<string, 'A' | 'B'>) => {
    if (!user) return;
    setBusy(true);
    try {
      await createTeamProposal(event.id, user.id, picks);
      await reloadProposals();
      toast('Propozycja wysłana, reszta może ją poprzeć');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setBusy(false); }
  };

  const handleVoteProposal = async (proposalId: string) => {
    if (!user) return;
    setBusy(true);
    try { await voteTeamProposal(proposalId, user.id); await reloadProposals(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Błąd', 'error'); }
    finally { setBusy(false); }
  };

  const handleUnvoteProposal = async (proposalId: string) => {
    if (!user) return;
    setBusy(true);
    try { await unvoteTeamProposal(proposalId, user.id); await reloadProposals(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Błąd', 'error'); }
    finally { setBusy(false); }
  };

  const handleAcceptProposal = async (proposalId: string) => {
    if (await potwierdz({
      tytul: 'Zatwierdzić tę propozycję?',
      konsekwencje: [
        'Zastąpi obecny podział na drużyny.',
        'Jeśli składy są już opublikowane, ekipa zobaczy nowy podział od razu.',
      ],
      potwierdzLabel: 'Zatwierdź podział',
    }) !== 'tak') return;
    setBusy(true);
    try {
      await acceptTeamProposal(proposalId);
      await load();
      // Zatwierdzenie i publikacja to DWA różne kroki (patrz migracja `059`:
      // `accept_team_proposal` przepisuje drużyny, ale nie rusza
      // `teams_published`) — i dobrze, bo między jednym a drugim organizator
      // zwykle jeszcze coś poprawia. Ale bez tego zdania łatwo uznać, że
      // zatwierdzenie już wszystko ogłosiło, i zostawić drużynę bez składów.
      toast(event.teamsPublished
        ? 'Składy zatwierdzone i widoczne dla graczy'
        : 'Składy zatwierdzone, opublikuj je, żeby zobaczyła je drużyna');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setBusy(false); }
  };

  const handleDeleteProposal = async (proposalId: string) => {
    if (await potwierdz({
      tytul: 'Usunąć tę propozycję?',
      konsekwencje: ['Zniknie razem z głosami, które już na nią oddano.'],
      potwierdzLabel: 'Usuń propozycję',
      wariant: 'destrukcyjny',
    }) !== 'tak') return;
    setBusy(true);
    try { await deleteTeamProposal(proposalId); await reloadProposals(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Błąd', 'error'); }
    finally { setBusy(false); }
  };

  /** Okno zapisu przy meczu z wymogiem numeru: bierze numer z profilu albo
   *  z pola, potwierdza go kodem z SMS-a (jeśli baza tego chce) i zapisuje
   *  w profilu, ZANIM okno się zamknie. Zwraca `false`, gdy trzeba zostać
   *  w oknie (zły numer, rezygnacja z kodu, błąd zapisu). */
  const upewnijSieNumeru = async (): Promise<boolean> => {
    if (!wymagaTelefonuOdMnie || !event) return true;
    setJoinPhoneError(null);
    let numer: string | null;
    try {
      numer = mojNumer || przygotujTelefon(joinPhone);
    } catch (e) {
      setJoinPhoneError(e instanceof Error ? e.message : 'Nieprawidłowy numer');
      return false;
    }
    if (!numer) {
      setJoinPhoneError('Podaj numer telefonu, organizator tego meczu go wymaga.');
      return false;
    }
    // Numer z profilu nie ma pola w oknie. Gdy trzeba go zmienić, pole wraca.
    const wrocDoPola = () => {
      if (!mojNumer) return;
      setJoinPhone(mojNumer);
      setMojNumer(null);
    };
    try {
      if (!(await potwierdzNumer(event.id, numer)).ok) { wrocDoPola(); return false; }
    } catch (e) {
      wrocDoPola();
      setJoinPhoneError(e instanceof Error ? e.message : 'Nie udało się potwierdzić numeru');
      return false;
    }
    if (mojNumer) return true;
    try {
      // Zgoda = świadome podanie numeru w oknie, które mówi wprost, kto go
      // zobaczy i po co. Ta sama zgoda, którą `/profil` zbiera checkboxem.
      await zapiszMojTelefon(numer, true);
      setMojNumer(numer);
      return true;
    } catch (e) {
      setJoinPhoneError(e instanceof Error ? e.message : 'Nie udało się zapisać numeru');
      return false;
    }
  };

  const handleJoin = async (asGoalkeeper = false) => {
    if (!user) return;
    setBusy(true);
    try {
      const platnosc = {
        method: joinPaymentMethod,
        hasSportsCard: joinHasSportsCard,
        sportsCardProvider: joinSportsCardProvider,
      };
      // Obserwujący ma już wiersz w `event_participants` — dosłowny `joinEvent`
      // wywaliłby się na unikalności. Przełączamy istniejący wpis, przekazując
      // te same decyzje (pozycja, płatność), które właśnie podjął w dialogu.
      const wynik = myMaybe
        ? await confirmFromMaybe(myMaybe.id, event.id, asGoalkeeper, platnosc, { userId: user.id, name: displayName(user) })
        : await joinEvent(event.id, user.id, displayName(user), asGoalkeeper, platnosc);
      await load();
      // Komunikat bierze się z TEGO, CO SIĘ STAŁO, nie z ustawień meczu.
      // Wcześniej zawsze mówił „Dołączyłeś do meczu!" — także wtedy, gdy zapis
      // wylądował na rezerwie, bo w wybranej roli był już komplet. Człowiek
      // wychodził przekonany, że gra, a jedynym śladem był przycisk „wypisz się
      // z rezerwy" gdzieś niżej na stronie.
      if (wynik.pending) {
        toast('Wysłano prośbę o dołączenie, czekaj na akceptację organizatora');
      } else if (wynik.isReserve) {
        toast(asGoalkeeper
          ? 'Komplet bramkarzy, jesteś na liście rezerwowej'
          : 'Komplet w polu, jesteś na liście rezerwowej');
      } else {
        // Lovable review 21.12 (P2): instead of a toast that covered the date
        // for a few seconds, the same window a guest gets (when, where, what
        // you pay, calendar, invite a friend), without the account part.
        setOknoPoZapisie({ bramkarz: asGoalkeeper });
      }
      // Moment, w którym proponujemy dodanie Bojo do ekranu głównego: człowiek
      // WŁAŚNIE zapisał się na mecz, więc obietnica „przypomnimy Ci o nim"
      // znaczy dla niego coś konkretnego. Prośba na wejściu na stronę byłaby
      // odruchowo zamknięta. Sama funkcja niczego nie wymusza — komponent
      // sprawdzi, czy w ogóle jest kogo pytać (`lib/instalacja.ts`).
      zaproponujInstalacje();
      // …i, osobno, propozycja powiadomień. Ta sama chwila, dwa różne pytania:
      // instalacja dotyczy tego, GDZIE Bojo mieszka, powiadomienia tego, CZY
      // odezwie się samo. Każde z nich ma własne reguły pokazywania, więc
      // wołamy oba i pozwalamy im zdecydować.
      zaproponujPowiadomienia();
    } catch (e) {
      // Baza odbiła zapis bez numeru (np. numer skasowany w innej karcie):
      // wracamy do okna z polem zamiast zostawiać sam czerwony dymek.
      if (czyBladBrakuTelefonu(e)) {
        setMojNumer(null);
        setJoinPhoneError('Podaj numer telefonu, organizator tego meczu go wymaga.');
        setJoinDialogOpen(true);
        return;
      }
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setBusy(false); }
  };

  const handleJoinAsGuest = async () => {
    if (!event) return;
    setGuestBusy(true);
    try {
      const { joinEventAsGuest } = await import('@/lib/events');
      const payment = {
        method: guestPaymentMethod,
        hasSportsCard: guestHasSportsCard,
        sportsCardProvider: guestSportsCardProvider,
      };
      // Numer tylko przy meczu z wymogiem: gdzie indziej pole się nie
      // pokazuje, więc nie ma czego wysyłać.
      const numerGoscia = event.requirePhone ? przygotujTelefon(guestPhone) : null;
      if (event.requirePhone && !numerGoscia) {
        throw new Error('Podaj numer telefonu, organizator tego meczu go wymaga.');
      }
      // Sprawdzany PRZED zapisem: literówka w numerze nie może wyjść dopiero
      // wtedy, gdy człowiek jest już w składzie, a okno zniknęło.
      const numerSms = smsCzynne && smsZgodaGoscia ? numerDoSms(guestPhone) : null;
      const kod = numerGoscia ? await potwierdzNumer(event.id, numerGoscia) : null;
      if (kod && !kod.ok) return;
      const result = await joinEventAsGuest(
        event.id,
        guestName,
        guestEmail,
        guestRole === 'goalkeeper',
        payment,
        numerGoscia,
        kod?.ok ? kod.potwierdzenie : null,
      );
      if (numerSms && result.claimToken) {
        await ustawTelefonGoscia(result.claimToken, numerSms)
          .catch((e) => toast(e instanceof Error ? e.message : 'Nie udało się zapisać numeru', 'error'));
      }
      // Odśwież listę uczestników PRZED pokazaniem ekranu zachęty — bez tego
      // wpis w bazie się udawał, ale lokalny stan komponentu go nie widział,
      // więc gość znikał z listy po zamknięciu modala.
      await load();
      setJoinAsGuestDialogOpen(false);
      setNewUserEmail(guestEmail);
      setAccountPassword('');
      setAccountError(null);

      // Wariant ekranu bierzemy z KSZTAŁTU wyniku, nie z treści komunikatu błędu.
      // Pusty token = ten adres już jest na liście meczu. Od migracji 211 baza
      // NIE oddaje tokenu istniejącego wpisu (wystarczyłoby znać czyjś e-mail),
      // tylko wysyła link na ten adres. Bez dymka „masz to w składzie”: po
      // drugiej stronie może stać ktoś, kto wpisał cudzy adres.
      if (!result.claimToken) {
        setShowAlreadyJoinedPrompt(true);
        return;
      }

      // ZAPAMIĘTUJEMY TOKEN NA URZĄDZENIU. Bez tego jedynym miejscem, w którym
      // gość widzi swój link, jest okno stojące właśnie na ekranie — kto je
      // zamknie („Nie teraz, zostaję bez konta"), traci go bezpowrotnie i przy
      // następnym wejściu na stronę meczu jest dla Bojo kimś obcym, mimo że
      // stoi w składzie. Stąd też brał się brak jakiejkolwiek drogi do
      // wypisania się.
      zapamietajWpisGoscia(event.id, result.claimToken);
      setMojTokenGoscia(result.claimToken);
      setNewUserClaimToken(result.claimToken);
      setNewUserIsReserve(result.isReserve);
      setNewUserPending(result.pendingApproval);
      setNewUserAlreadyJoined(result.alreadyJoined);
      setNewUserHasAccount(result.hasAccount);
      // Konto już istnieje — to samo pole hasła od razu loguje, zamiast próbować
      // rejestracji, która i tak skończyłaby się błędem „konto już istnieje".
      setAccountEmailTaken(result.hasAccount);
      setKontoPoZapisieOtwarte(false);
      // BEZ dymka (toastu). Okno, które właśnie wstaje, mówi to samo
      // nagłówkiem („Świetnie! Jesteś w składzie.”, „Zapisano! Jesteś na
      // liście rezerwowej.”…), a dymek przez kilka sekund zasłaniał jego
      // dolny przycisk (W-6, docs/faza1-przejscie-e2e-plan.md).
      setShowAccountPrompt(true);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Nie udało się zapisać';
      // Furtka zgodności: dopóki migracja 088 nie jest wgrana ręcznie w Supabase,
      // RPC sprzed niej rzuca wyjątek zamiast zwrócić wiersz z pustym tokenem.
      // Po wgraniu 088 ta gałąź przestaje się odpalać.
      if (msg.includes('już zapisany na ten mecz')) {
        setJoinAsGuestDialogOpen(false);
        setNewUserEmail(guestEmail);
        setShowAlreadyJoinedPrompt(true);
        return;
      }
      toast(msg, 'error');
    } finally {
      setGuestBusy(false);
    }
  };

  /** Zakładanie konta hasłem tuż po zapisie jako gość — imię i e-mail mamy już
   *  z formularza zapisu, więc user podaje tylko hasło. Gdy Supabase wymaga
   *  potwierdzenia e-maila, `auth.uid()` jeszcze nie istnieje i przejęcia nie
   *  da się dokonać od razu — link w mailu (z `?auto=1`) dokończy to później. */
  const handleCreateAccountFromGuest = async () => {
    if (!newUserClaimToken || !newUserEmail || !event) return;
    if (accountPassword.length < 6) {
      setAccountError('Hasło musi mieć co najmniej 6 znaków.');
      return;
    }
    setAccountBusy(true);
    setAccountError(null);
    try {
      const { needsConfirmation } = await signUpWithEmail(
        newUserEmail,
        accountPassword,
        guestName,
        `/gracz/przejmij/${newUserClaimToken}?auto=1`,
      );
      if (!needsConfirmation) {
        await przejmijWpisGoscia(newUserClaimToken, guestName);
        setShowAccountPrompt(false);
        router.push(`/wydarzenia/${event.id}`);
      } else {
        setShowAccountPrompt(false);
        toast('Sprawdź e-mail, żeby potwierdzić konto, Twoje miejsce w składzie już czeka.');
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Nie udało się założyć konta.';
      // `mapAuthError()` w lib/auth.tsx tłumaczy Supabase „user already
      // registered" na ten dokładnie polski tekst — rozpoznajemy go po
      // fragmencie, żeby przełączyć formularz na logowanie zamiast tylko
      // pokazać czerwony błąd i zostawić gościa bez dalszego kroku.
      if (msg.includes('już istnieje')) {
        setAccountEmailTaken(true);
      } else {
        setAccountError(msg);
      }
    } finally {
      setAccountBusy(false);
    }
  };

  /** Ten sam e-mail ma już konto (wykryte w handleCreateAccountFromGuest) —
   *  zamiast rejestracji logujemy się na istniejące konto i od razu
   *  przejmujemy wpis gościa, bez żądania ponownego podania danych. */
  const handleSignInFromGuest = async () => {
    if (!newUserClaimToken || !newUserEmail || !event) return;
    setAccountBusy(true);
    setAccountError(null);
    try {
      await signInWithEmail(newUserEmail, accountPassword);
      await przejmijWpisGoscia(newUserClaimToken, guestName);
      setShowAccountPrompt(false);
      router.push(`/wydarzenia/${event.id}`);
    } catch (e) {
      setAccountError(e instanceof Error ? e.message : 'Nie udało się zalogować.');
    } finally {
      setAccountBusy(false);
    }
  };

  /** Ręczny awans z rezerwy. Gdy w roli tej osoby nie ma już miejsca, pytamy —
   *  organizator może świadomie przekroczyć limit (dogadał się z obiektem,
   *  ktoś odpadnie w ostatniej chwili), ale nie powinien zrobić tego przez
   *  przypadek, bo licznik „14/14" zamieni się w „15/14". */
  const handleAwans = async (p: EventParticipant) => {
    const wolneWRoli = gkEnabled
      ? (p.isGoalkeeper ? wolne.bramkarze : wolne.pole)
      : wolne.razem;
    if (wolneWRoli <= 0) {
      const rola = !gkEnabled ? 'Skład jest' : p.isGoalkeeper ? 'Miejsca dla bramkarzy są' : 'Miejsca w polu są';
      if (await potwierdz({
        tytul: `${rola} już zajęte`,
        opis: `Chcesz mimo to wpuścić ${p.name} do składu?`,
        konsekwencje: [
          'Licznik miejsc pokaże więcej osób, niż ustawiłeś w meczu.',
          'Kolejka rezerwowa nie zaproponuje nikomu miejsca, dopóki skład nie zejdzie poniżej limitu.',
        ],
        potwierdzLabel: 'Dodaj mimo to',
      }) !== 'tak') return;
    }
    setBusy(true);
    try {
      await awansujZRezerwy(p.id, event.id);
      await load();
      toast(`${p.name}: w składzie`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setBusy(false); }
  };

  /** Odwrotność awansu — na koniec kolejki, zamiast usuwania z meczu. */
  const handleCofnijNaRezerwe = async (p: EventParticipant) => {
    if (await potwierdz({
      // Imię w mianowniku po dwukropku: „Przenieść Wojtek Bez Maila do
      // rezerwy?" wymagało biernika, którego bez słownika imion nie zrobimy.
      tytul: `Przenieść do rezerwy: ${p.name}?`,
      konsekwencje: [
        'Zwolni się miejsce w składzie i pierwsza osoba z rezerwy dostanie je do przyjęcia.',
        `${p.name} nie dostanie o tym osobnego powiadomienia, uprzedź go(ją).`,
      ],
      potwierdzLabel: 'Przenieś do rezerwy',
    }) !== 'tak') return;
    setBusy(true);
    try {
      await cofnijNaRezerwe(p.id, event.id);
      await load();
      toast(`${p.name}: na liście rezerwowej`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setBusy(false); }
  };

  const handleApprove = async (participantId: string) => {
    setBusy(true);
    try {
      await approveParticipant(participantId);
      await load();
      toast('Zaakceptowano gracza');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setBusy(false); }
  };

  /** Usuwa oczekującą prośbę o dołączenie. Ten sam DELETE obsługuje DWIE różne
   *  sytuacje: organizator odrzuca cudzą prośbę i gracz wycofuje własną
   *  (przycisk „Anuluj" w banerze „Oczekujesz na akceptację"). Komunikat musi
   *  je rozróżniać — „Odrzucono prośbę" powiedziane graczowi o jego własnej
   *  decyzji brzmi jak odmowa organizatora. Po stronie bazy tę samą pomyłkę
   *  naprawia migracja `135`: wyzwalacz przestał wysyłać „Organizator nie
   *  przyjął Twojej prośby" temu, kto sam ją wycofał. */
  const handleReject = async (participantId: string, wlasna = false) => {
    // Lovable audit B9: rejecting someone was one tap on a small cross next
    // to "Akceptuj", with no way back. Asking first, as for every other
    // decision that removes a person from the match.
    if (!wlasna) {
      const kto = participants.find((p) => p.id === participantId)?.name ?? 'Ta osoba';
      if (await potwierdz({
        tytul: 'Odrzucić prośbę?',
        konsekwencje: [
          `${kto} zniknie z listy próśb i nie zagra w tym meczu.`,
          'Może wysłać prośbę jeszcze raz, dopóki zapisy są otwarte.',
        ],
        potwierdzLabel: 'Odrzuć',
      }) !== 'tak') return;
    }
    setBusy(true);
    try {
      await rejectParticipant(participantId);
      await load();
      toast(wlasna ? 'Prośba anulowana' : 'Odrzucono prośbę');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setBusy(false); }
  };

  const smsDopisywanego = smsCzynne
    ? { zgoda: dopisywanySms, onZgoda: setDopisywanySms, numer: dopisywanyNumer, onNumer: setDopisywanyNumer }
    : undefined;

  const handleAddGuest = async () => {
    if (!guestName.trim()) return;
    setBusy(true);
    try {
      const dodanyGosc = guestName.trim();
      const { id: idGoscia, claimToken, isReserve: onReserve } = await addGuest(
        event.id, dodanyGosc, false, user?.id ?? undefined, guestRole === 'goalkeeper',
        emailDopisywanegoGoscia,
      );
      if (smsCzynne && dopisywanySms) {
        await ustawSmsGoscia(idGoscia, dopisywanyNumer)
          .catch((e) => toast(e instanceof Error ? e.message : 'Nie udało się zapisać numeru', 'error'));
      }
      setGuestName('');
      setEmailDopisywanegoGoscia('');
      setDopisywanySms(false);
      setDopisywanyNumer('');
      setGuestRole('player');
      await load();

      // Zachęta do zaproszenia gościa do Bojo — tylko raz na to wydarzenie,
      // żeby organizator dopisujący 14 osób pod rząd nie dostał 14 identycznych modali.
      const kluczWidziano = `bojo:goscie-cta-widziano:${event.id}`;
      const pokazZachete = typeof localStorage !== 'undefined' && !localStorage.getItem(kluczWidziano);
      if (pokazZachete && claimToken) {
        setNudgeGuest({ name: dodanyGosc, claimToken, naRezerwie: onReserve });
        setNudgeOpen(true);
      } else {
        // Toast TYLKO wtedy, gdy zachęta się nie pokaże. Oba naraz mówiły to
        // samo dwoma różnymi zdaniami — modal ma własny nagłówek „✓ w
        // składzie", więc toast pod spodem był czystym powtórzeniem, a przy
        // okazji zasłaniał przycisk w modalu. Zgłoszone wprost z sesji QA.
        toast(onReserve ? 'Komplet, gość dodany na rezerwę' : 'Gość dodany');
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setBusy(false); }
  };

  /** `komunikat` domyślnie brzmi jak decyzja organizatora („Uczestnik
   *  usunięty") — poprawne, gdy to on usuwa kogoś innego (`handleRemovePlayer`).
   *  Dwa inne wejścia (rezygnacja z rezerwy, wypisanie się z paska) to decyzja
   *  SAMEGO uczestnika i podają własny tekst, żeby toast opisywał to, co
   *  faktycznie zrobił — nie to, co zrobiłby organizator. */
  const handleRemove = async (participantId: string, komunikat = 'Uczestnik usunięty') => {
    setBusy(true);
    try {
      await removeParticipant(participantId);
      await load();
      toast(komunikat);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setBusy(false); }
  };

  /** Give up the spot but keep following the match. Two steps rather than one
   *  RPC: the spot must be freed first (so `sync_reserve_claim` can offer it on)
   *  before the observing row goes in, or the capacity check would see the old
   *  row and refuse. */
  const handleLeaveAndObserve = async (participantId: string) => {
    if (!user) return;
    setBusy(true);
    try {
      await removeParticipant(participantId);
      await joinEventMaybe(event.id, user.id, displayName(user));
      await load();
      toast('Nie grasz, ale obserwujesz ten mecz');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setBusy(false); }
  };

  /** Organizer removing someone else — always confirmed, so a misplaced tap in
   *  a dense list never silently kicks a player. Self-leave has its own
   *  confirm dialog already and calls handleRemove directly. */
  const handleRemovePlayer = async (p: EventParticipant) => {
    if (await potwierdz({
      tytul: `Usunąć ${p.name} ze składu?`,
      konsekwencje: [
        p.userId
          ? `${p.name} dostanie powiadomienie, że został(a) usunięty(a) z meczu.`
          : `${p.name} nie ma konta w Bojo, więc NIE dostanie powiadomienia, daj znać osobno.`,
        'Zwolnione miejsce trafi do pierwszej osoby z listy rezerwowej.',
      ],
      potwierdzLabel: 'Usuń ze składu',
      wariant: 'destrukcyjny',
    }) !== 'tak') return;
    handleRemove(p.id);
  };

  const handleTogglePayment = async (p: EventParticipant) => {
    if (!isOrganizer && !canManagePayments) return;
    setBusy(true);
    try {
      // Use the discounted amount when the player holds a sports card and the
      // organizer specified a fixed discount — otherwise fall back to full price.
      const owed = priceForParticipant(event.costGrosze, event.sportsCardDiscountGrosze, p.hasSportsCard).priceGrosze;
      await updateParticipantPayment(p.id, !p.hasPaid, !p.hasPaid ? owed : 0);
      await load();
      // Jedyną informacją zwrotną było dotąd przeładowanie listy. Przy wolnym
      // połączeniu przełącznik wracał do poprzedniego stanu bez słowa, a `busy`
      // blokuje w tym czasie WSZYSTKIE pozostałe przełączniki — więc odhaczanie
      // składu po meczu wyglądało jak zawieszona aplikacja. Akcja zbiorcza
      // („Wszyscy oddali") toasta miała od początku; ta była niespójnie cicha.
      toast(p.hasPaid ? `${p.name}: cofnięto wpłatę` : `${p.name}: wpłata odhaczona`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setBusy(false); }
  };

  /** „Wszyscy oddali" / „Cofnij" — masowe oznaczenie całego składu naraz.
   *  Kwota liczona per osoba przez `priceForParticipant()`, bo zniżka z karty
   *  sportowej różni kwoty w obrębie tego samego meczu. */
  const handleWszyscyOddali = async () => {
    if (!isOrganizer && !canManagePayments) return;
    const oplacone = placacy.some((p) => !p.hasPaid);
    const cel = oplacone ? placacy.filter((p) => !p.hasPaid) : placacy;
    if (await potwierdz(oplacone
      ? {
        tytul: `Oznaczyć ${withCount(cel.length, 'osobę', 'osoby', 'osób')} jako opłacone?`,
        konsekwencje: ['Dotyczy wyłącznie tych, którzy nie mają jeszcze odhaczonej wpłaty.'],
        potwierdzLabel: 'Wszyscy oddali',
      }
      : {
        tytul: `Cofnąć oznaczenie wpłaty wszystkim (${placacy.length})?`,
        konsekwencje: ['Nikt nie będzie miał odhaczonej wpłaty, zaczniesz odhaczanie od zera.'],
        potwierdzLabel: 'Cofnij wszystkim',
        wariant: 'destrukcyjny' as const,
      }) !== 'tak') return;
    setBusy(true);
    try {
      await ustawPlatnoscWszystkim(
        cel.map((p) => ({
          id: p.id,
          kwotaGrosze: priceForParticipant(event.costGrosze, event.sportsCardDiscountGrosze, p.hasSportsCard).priceGrosze,
        })),
        oplacone,
      );
      await load();
      toast(oplacone ? 'Oznaczono wpłaty' : 'Cofnięto oznaczenie wpłat');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setBusy(false); }
  };

  const handleAssignTeam = async (participantId: string, team: 'A' | 'B' | null) => {
    setBusy(true);
    try { await updateParticipantTeam(participantId, team); await load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Błąd', 'error'); }
    finally { setBusy(false); }
  };

  const handleAssignRandom = async () => {
    setBusy(true);
    try { await assignTeamsRandomly(event.id, regulars.map((p) => p.id)); await load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Błąd', 'error'); }
    finally { setBusy(false); }
  };

  const handleClearTeams = async () => {
    setBusy(true);
    try { await clearTeamsDb(event.id); await load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Błąd', 'error'); }
    finally { setBusy(false); }
  };

  const handleEnableTeams = async () => {
    setBusy(true);
    try { await saveEventAdvancedSettings(event.id, { teamMode: 'reczne' }); await load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Błąd', 'error'); }
    finally { setBusy(false); }
  };

  const handleDisableTeams = async () => {
    // A corner cross is easy to hit by accident and the split is lost for good.
    if (await potwierdz({
      tytul: 'Wyłączyć podział na drużyny?',
      konsekwencje: ['Przypisanie graczy do drużyn zostanie usunięte. Lista graczy zostaje bez zmian.'],
      potwierdzLabel: 'Wyłącz podział',
    }) !== 'tak') return;
    setBusy(true);
    try {
      await clearTeamsDb(event.id);
      await saveEventAdvancedSettings(event.id, { teamMode: 'brak' });
      await load();
    }
    catch (e) { toast(e instanceof Error ? e.message : 'Błąd', 'error'); }
    finally { setBusy(false); }
  };

  const handleToggleCaptain = async (p: EventParticipant) => {
    setBusy(true);
    try { await setCaptain(p.id, !p.isCaptain, { eventId: event.id, team: p.team }); await load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Błąd', 'error'); }
    finally { setBusy(false); }
  };

  // Widoczność zmienia się przez okno wyboru, nie jednym tknięciem badge'a.
  // Przełącznik w miejscu, w którym stoi etykieta, znaczył tyle, że przypadkowe
  // dotknięcie zdejmowało mecz z publicznej listy — bez pytania i bez śladu,
  // za to od razu dla wszystkich, którzy go szukali.
  /** „Otwórz dla okolicy” z panelu „Czy gramy?” — z pytaniem, bo to zmiana
   *  widoczności meczu. Osobno od `handleSetVisibility`, bo tamto woła też karta
   *  „Kto widzi ten mecz”, która ma własne okno wyboru i drugiego pytania nie
   *  potrzebuje. Trzecia linijka konsekwencji jest tu najważniejsza: `confirm()`
   *  nie mieścił informacji, że decyzję da się cofnąć, więc czytała się jak
   *  nieodwracalna. */
  const handleOtworzDlaOkolicy = async () => {
    if (await potwierdz({
      tytul: 'Zmienić mecz na publiczny?',
      konsekwencje: [
        // F-7 (docs/faza1-organizator-plan.md): „zobaczą go gracze z okolicy"
        // obiecywało podaż, której dziś za mało — landing mówi to samo wprost
        // w sekcji „Gdzie jesteśmy dziś" (`content.ts`, `LANDING_MISJA.uczciwie`).
        'Mecz trafi na publiczną listę otwartych meczów w Bojo. Graczy szukających '
          + 'meczu dopiero przybywa: najpewniej uzupełnisz skład linkiem do znajomych.',
        'Kto ma link, i tak mógł dołączyć, to nie zmienia dostępu, tylko dokłada mecz do listy.',
        'Da się cofnąć: „Kto widzi ten mecz" wraca na prywatny jednym kliknięciem.',
      ],
      potwierdzLabel: 'Zmień na publiczny',
      anulujLabel: 'Zostaw prywatny',
    }) !== 'tak') return;
    await handleSetVisibility('public');
  };

  const handleSetVisibility = async (next: Visibility) => {
    if (next === event.visibility) { setVisOpen(false); return; }
    setBusy(true);
    try {
      await setVisibility(event.id, next, user?.id, displayName(user ?? null));
      setVisOpen(false);
      await load();
      toast(next === 'public' ? 'Mecz jest teraz publiczny' : 'Mecz jest teraz prywatny');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setBusy(false); }
  };

  /**
   * „Zamknij zapisy" — trzecia możliwość obok zmniejszania liczby miejsc
   * i odwoływania meczu (migracja `141`).
   *
   * Zamknięcie pyta o potwierdzenie od 2026-12-20 (audyt Lovable B1, decyzja
   * właściciela). Wcześniej celowo bez okna, bo nic się nie wysyła i da się to
   * cofnąć; w testach organizatorzy klikali jednak „Zamknij zapisy" przy meczu
   * z wolnymi miejscami, nie wiedząc, że mecz znika z listy otwartych meczów.
   * Okno mówi to wprost i podaje liczbę osób w składzie. Otwarcie z powrotem
   * dalej bez pytania.
   */
  const handleToggleZapisy = async () => {
    if (!event.zapisyZamkniete && await potwierdz({
      tytul: 'Zamknąć zapisy?',
      konsekwencje: [
        `W składzie ${plural(takenSpots, 'jest', 'są', 'jest')} ${takenSpots} ${plural(takenSpots, 'osoba', 'osoby', 'osób')}. Nikt nowy się nie zapisze.`,
        'Mecz zniknie z listy otwartych meczów.',
        'Zapisy otworzysz w każdej chwili.',
      ],
      potwierdzLabel: 'Zamknij zapisy',
    }) !== 'tak') return;
    setBusy(true);
    try {
      await setZapisyZamkniete(event.id, !event.zapisyZamkniete);
      await load();
      toast(event.zapisyZamkniete
        ? 'Zapisy otwarte, znowu można dołączyć'
        : 'Zapisy zamknięte. Skład zostaje, mecz się odbywa');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setBusy(false); }
  };

  const handleToggleAllowGuestAdds = async () => {
    setBusy(true);
    try {
      await setAllowGuestAdds(event.id, !event.allowGuestAdds);
      await load();
      toast(event.allowGuestAdds ? 'Uczestnicy nie mogą już zapraszać gości' : 'Uczestnicy mogą teraz dodawać gości');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setBusy(false); }
  };

  // Filing an existing match under a group after the fact — matches created
  // outside a group otherwise never show up on the group's list.
  const handleSetGroup = async (groupId: string) => {
    setBusy(true);
    try {
      await setEventGroup(event.id, groupId || null);
      await load();
      toast(groupId ? 'Mecz przypisany do ekipy' : 'Mecz odpięty od ekipy');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setBusy(false); }
  };

  /** Udostępnia jednorazowy link, którym gość zwiąże ten wpis ze swoim kontem —
   *  razem z argumentem, nie samym adresem. Logika udostępniania (Web Share /
   *  schowek) współdzielona z `GuestInviteNudge.tsx` przez `guestClaim.ts`. */
  const kopiujLinkPrzejecia = async (p: EventParticipant) => {
    if (!doPrzejecia(p)) return;
    // Token wydaje baza (`token_wpisu_goscia`, migracja `127`) — organizatorowi
    // albo osobie, która tego gościa dopisała. Wcześniej przychodził w wierszu
    // składu, czyli razem z listą uczestników trafiał do KAŻDEGO.
    const token = await pobierzTokenGoscia(p.id).catch(() => null);
    if (!token) {
      toast('Nie udało się pobrać linku dla tego wpisu', 'error');
      return;
    }
    // Kto zaprasza: osoba, która ten wpis dopisała. Nie zawsze organizator —
    // przy `allowGuestAdds` robi to kolega z drużyny, a wiadomość podpisana
    // cudzym nazwiskiem myli bardziej niż brak podpisu.
    // Pusty `addedBy` = gość zapisał się sam. Bez tego warunku `find()` po
    // `userId === undefined` trafiał w pierwszego gościa bez konta i treść
    // brzmiała „Cześć Ola! Ola zapisał(a) Cię" (audyt Lovable, B2).
    const zapisSam = !p.addedBy;
    const zapraszajacy = zapisSam ? undefined
      : participants.find((x) => x.userId === p.addedBy)?.name
        ?? event.organizerName;

    // `eventStarted` rozstrzyga, czy to jest strona ZAPISU (przed meczem, bez
    // ściany konta) czy prośba o konto (po meczu) — ten sam próg, który
    // przełącza widok składu między edytowalną listą organizatora
    // a `ParticipantsList` (Z-4, docs/faza1-runda10-plan.md).
    const kontekst = {
      naRezerwie: p.isReserve,
      poMeczu: eventStarted,
      blik: event.costGrosze > 0 && event.acceptedPaymentMethods.includes('blik'),
      zapisSam,
    };
    const wynik = await udostepnijZaproszenieGoscia(p.name, token, event, kontekst, zapraszajacy);
    if (wynik === 'copied') {
      setSkopiowanyToken(p.id);
      setTimeout(() => setSkopiowanyToken(null), 2500);
      toast('Wiadomość skopiowana, wyślij ją tej osobie');
    } else if (wynik === 'failed' && typeof navigator !== 'undefined' && !navigator.share) {
      toast('Nie udało się skopiować linku', 'error');
    }
  };

  /** Rozliczenie kończyło się na ekranie organizatora: żeby powiedzieć ekipie,
   *  kto jeszcze nie oddał, trzeba było przepisać to ręcznie na czat. Goście
   *  bez konta w ogóle nie mają jak tego zobaczyć w samym Bojo. Bez `url`
   *  w `navigator.share` — to wiadomość do ludzi, którzy już są w meczu,
   *  a przy gościach bez konta link i tak nie pokazałby im nic nowego. */
  const handleWyslijRozliczenie = async () => {
    const nieobecniSwiezy = await zapewnijNieobecnychWczytanych();
    const text = tekstRozliczenia(
      event, regulars, event.organizerId,
      new Set(nieobecniSwiezy.map((n) => n.reportedParticipantId)),
    );
    track('settlement_shared', { eventId: event.id });
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'Rozliczenie', text });
      } catch {
        // anulowane przez użytkownika — nic nie pokazujemy, jak w shareEvent()
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setRozliczenieSkopiowane(true);
      setTimeout(() => setRozliczenieSkopiowane(false), 2500);
    } catch {
      toast('Nie udało się skopiować', 'error');
    }
  };

  /** Jedna ścieżka udostępniania dla całej strony — patrz `lib/eventShare.ts`.
   *  Adres bierzemy z `eventUrl`, a nie z `window.location.href`, bo ten drugi
   *  potrafi nieść parametry widoku (np. `?utworzono=1` tuż po publikacji). */
  /** „Do kalendarza" — plik `.ics` składany w przeglądarce (`lib/kalendarz.ts`).
   *  Miejsce składamy z obu części `eventLocation()`: `primary` bywa samą nazwą
   *  obiektu („Orlik Rataje"), `secondary` samym adresem — do kalendarza chcemy
   *  jedno i drugie, bo za tydzień sama nazwa nie wystarczy, żeby tam trafić. */
  const meczDoKalendarza = () => ({
    id: event.id,
    tytul: eventDisplayTitle(event),
    data: event.date,
    godzina: event.time,
    godzinaKonca: event.endTime,
    miejsce: [eventLoc.primary, eventLoc.secondary].filter(Boolean).join(', ') || null,
    opis: event.description,
    url: eventUrl(adresMeczu, window.location.origin),
  });
  /** Google Calendar: a pre-filled form in a new tab (`lib/kalendarz.ts`). */
  const handleGoogleKalendarz = () => {
    window.open(linkGoogleKalendarz(meczDoKalendarza()), '_blank', 'noopener,noreferrer');
    track('event_do_kalendarza', { eventId: event.id, kalendarz: 'google' });
  };
  const handleDoKalendarza = () => {
    const ok = pobierzIcs(meczDoKalendarza());
    if (ok) {
      // Potwierdzenie jest potrzebne, bo pobranie pliku na telefonie bywa
      // niewidoczne: Android chowa je w pasku powiadomień, a iOS pokazuje
      // arkusz dopiero po chwili. Bez tego dotknięcie wygląda na nieudane
      // i człowiek klika drugi raz.
      toast('Plik z terminem pobrany, otwórz go, żeby dodać mecz do kalendarza');
      track('event_do_kalendarza', { eventId: event.id });
    }
  };

  const handleShare = async () => {
    // Zdarzenie leci PRZED arkuszem systemowym, bo „anulowałem arkusz”
    // i „nie umiem odróżnić anulowania od udanego wysłania” to na
    // Androidzie ten sam wynik (`shareEvent` zwraca wtedy 'failed'). Mierzymy
    // INTENCJĘ organizatora — czy w ogóle sięga po wysłanie linku.
    track('event_shared', { eventId: event.id, skad: swiezoUtworzony ? 'po-publikacji' : 'strona-meczu' });
    const wynik = await shareEvent(
      event, eventUrl(adresMeczu, window.location.origin),
      { wolneMiejsca: wolne.razem, reserveEnabled: event.reserveEnabled, zapisyZamkniete: event.zapisyZamkniete },
    );
    if (wynik === 'copied') {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast('Skopiowano, wklej na czacie ze znajomymi');
    }
    // 'failed' obejmuje anulowanie arkusza przez użytkownika, więc milczymy.
    // Zachęta do pusha PO wysłaniu linku, nie od razu: główna akcja panelu
    // „Mecz gotowy” nie konkuruje z paskiem (Z-2, migracja `169`).
    if ((wynik === 'shared' || wynik === 'copied') && swiezoUtworzony && isOwner) {
      zaproponujPowiadomienia();
    }
  };

  const stanUdostepnienia = { wolneMiejsca: wolne.razem, reserveEnabled: event.reserveEnabled, zapisyZamkniete: event.zapisyZamkniete };
  const tekstZaproszeniaDomyslny = eventShareText(event, stanUdostepnienia);


  /** "Wyślij na grupę" from the 5A preview: the same share as `handleShare`,
   *  with the wording the organiser just read (and maybe corrected). */
  const wyslijZaproszenieZPodgladu = async () => {
    track('event_shared', { eventId: event.id, skad: 'po-publikacji' });
    const wynik = await shareEvent(
      event, eventUrl(adresMeczu, window.location.origin), stanUdostepnienia,
      tekstZaproszenia ?? undefined,
    );
    if (wynik === 'copied') toast('Skopiowano, wklej na czacie ze znajomymi');
    if (wynik === 'shared' || wynik === 'copied') zaproponujPowiadomienia();
  };

  const kopiujZaproszenieZPodgladu = async () => {
    const tekst = (tekstZaproszenia ?? tekstZaproszeniaDomyslny).trim() || tekstZaproszeniaDomyslny;
    try {
      await navigator.clipboard.writeText(`${tekst}\n${eventUrl(adresMeczu, window.location.origin)}`);
      toast('Skopiowano, wklej na czacie ze znajomymi');
    } catch {
      toast('Nie udało się skopiować', 'error');
    }
  };

  /** „Wyślij skład na czat" (F-4, docs/faza1-organizator-plan.md) — ponumerowana
   *  lista, którą organizator dziś przepisuje ręcznie na WhatsApp. `rezerwa`
   *  bierze WSZYSTKIE wpisy z rezerwy, nie tylko `reserves` (ten filtr
   *  wyklucza `rsvp === 'maybe'`, co jest tu bez znaczenia — `kolejkaRezerwy()`
   *  w `tekstSkladu()` i tak odsiewa obserwujących swoim własnym warunkiem). */
  const handleWyslijSklad = async () => {
    track('squad_shared', { eventId: event.id });
    const wynik = await udostepnijSklad(
      event, regulars, participants.filter((p) => p.isReserve),
      eventUrl(adresMeczu, window.location.origin),
      { wolneMiejsca: wolne.razem, reserveEnabled: event.reserveEnabled, zapisyZamkniete: event.zapisyZamkniete },
    );
    if (wynik === 'copied') toast('Skopiowano, wklej na czacie ze znajomymi');
  };

  const openEditWhen = () => {
    setWhenDate(event.date);
    setWhenTime((event.time ?? '18:00').slice(0, 5));
    setWhenEnd((event.endTime ?? '').slice(0, 5));
    setWhenConfirm(false);
    setWhenOpen(true);
  };

  /** Okno „Powtórz mecz" otwierało się z pustym polem daty i zablokowanym
   *  przyciskiem — dla cotygodniowej gierki to trzy zbędne kliknięcia
   *  w miejscu, w którym powinno być zero decyzji. `domyslnyTerminPowtorki()`
   *  (`lib/recurring.ts`) daje najbliższy przyszły termin tego samego dnia
   *  tygodnia; pole zostaje edytowalne, więc nic nie blokuje ręcznej zmiany. */
  const handleOpenRepeat = () => {
    const czas = event.time?.slice(0, 5) ?? '18:00';
    setRepeatDate(domyslnyTerminPowtorki(event.date, czas));
    setRepeatTime(czas);
    setRepeatEnd((event.endTime ?? '').slice(0, 5));
    setRepeatOpen(true);
  };

  /** Przycisk "Zaproś do Bojo" w karcie "Po meczu" skakał na `#sklad`, ale
   *  skład dla zakończonego meczu jest domyślnie zwinięty do samych awatarów
   *  (`rosterOpen` startuje jako `false`) — scroll trafiał więc w puste
   *  miejsce, bez listy gości do zaproszenia. */
  /** „Pokaż kogo" w karcie „Co Bojo zrobi za Ciebie" (`HarmonogramMeczu.tsx`) —
   *  ten sam wzorzec co `handleZaprosGosciaPoMeczu` niżej, ale bez `goToTab`:
   *  karta żyje wyłącznie na zakładce Skład, więc przełączanie jej nie dotyczy. */
  const handlePokazGoscBezWiadomosci = () => {
    setRosterOpen(true);
    requestAnimationFrame(() => {
      document.getElementById('sklad')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleZaprosGosciaPoMeczu = () => {
    // Karta "Po meczu" jest uniwersalna (widoczna na każdej zakładce), a lista
    // do zaproszenia gości mieszka na zakładce Skład — bez przełączenia scroll
    // trafiał w pustkę, gdy ktoś kliknął z innej zakładki.
    goToTab('sklad');
    setRosterOpen(true);
    // Rozwinięcie zmienia wysokość kontenera nad #sklad — scroll musi
    // poczekać na re-render, inaczej trafia w miejsce sprzed rozwinięcia.
    requestAnimationFrame(() => {
      document.getElementById('sklad')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleSaveWhen = async () => {
    setBusy(true);
    try {
      await setEventWhen(
        event.id, whenDate, whenTime, whenEnd || null,
        user?.id, displayName(user ?? null),
      );
      setWhenOpen(false);
      await load();
      toast('Termin zmieniony');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setBusy(false); }
  };

  const handleDelete = async () => {
    setBusy(true);
    try { await deleteEvent(event.id); router.push('/mapa?gry=1'); }
    catch (e) { toast(e instanceof Error ? e.message : 'Błąd', 'error'); setBusy(false); }
  };

  /**
   * Odwołanie meczu — jedyna akcja organizatora, która kosztuje ludzi wyjazd
   * na boisko, jeśli informacja do nich nie dotrze.
   *
   * Poprzednie okno (systemowe `confirm()`) mówiło jedno zdanie: „Uczestnicy
   * zobaczą że mecz jest odwołany”. Nie mówiło ani tego, że wychodzą
   * powiadomienia (migracja `070` plus push), ani tego, że GOŚCIE BEZ KONTA
   * ich nie dostaną — wyzwalacz ma warunek `user_id IS NOT NULL` — ani tego,
   * że odwołanie da się cofnąć przyciskiem „Przywróć mecz” obok.
   *
   * OD MIGRACJI `133` gość bez konta dostaje e-mail — ale tylko wtedy, gdy ma
   * zapisany adres: podaje go, zapisując się sam, albo dostaje go od tego, kto
   * go dopisał (pole obok imienia). Kolumna pochodna `ma_guest_email` (`137`)
   * niesie dokładną odpowiedź, więc zdania budujemy tą samą funkcją
   * `konsekwencjeOdwolania()` co okno edycji (`konsekwencjeZapisu()`) —
   * nie liczymy odbiorców po swojemu drugi raz. Odbiorcy to WSZYSCY związani
   * z meczem (`komuDojdzie()`), nie tylko `regulars`/`reserves`: wyzwalacz
   * `070` powiadamia też obserwujących i czekających na akceptację, więc
   * węższe liczenie pokazywało mniej ludzi, niż faktycznie dostanie
   * wiadomość (audyt 2026-09-12, ustalenie `S-4`).
   *
   * Stąd druga droga: „Odwołaj i wyślij wiadomość" odwołuje i od razu otwiera
   * arkusz udostępniania z gotowym tekstem. Dla gości bez konta czat jest
   * jedynym kanałem, jaki mają.
   */
  const handleCancel = async () => {
    // Świeżo z bazy: limity i godzina do meczu zmieniają się bez zmiany składu.
    const komu = komuDojdzie(participants, event.organizerId, smsCzynne ? await goscieZSms(event.id) : undefined);
    const wybor = await potwierdz({
      tytul: 'Odwołać mecz?',
      konsekwencje: [
        ...konsekwencjeOdwolania(komu),
        'Mecz zostanie na liście jako odwołany. Możesz go przywrócić tym samym panelem.',
      ],
      potwierdzLabel: 'Odwołaj mecz',
      wariant: 'destrukcyjny',
      akcjaDodatkowaLabel: 'Odwołaj i wyślij wiadomość',
      // Trafia do WSZYSTKICH kanałów, które i tak już wychodzą przy odwołaniu
      // (dzwonek, push, mail do konta i do gościa — migracja `142`), a przy
      // drugiej drodze też na czat (`tekstOdwolania` niżej). Bez tego pola
      // jedynym sposobem powiedzenia „dlaczego" i „co dalej" był właśnie czat
      // — czyli kanał, którego NIE dostaje ktoś, kto ma wyłącznie dzwonek.
      notatka: {
        etykieta: 'Notatka dla uczestników (opcjonalnie)',
        placeholder: 'Np. powód odwołania albo nowy termin, trafi do wszystkich powiadomień',
      },
    });
    if (wybor === 'nie') return;
    const notatka = pobierzNotatke();

    setBusy(true);
    try {
      await cancelEvent(event.id, user?.id, displayName(user ?? null), notatka);
      await load();
      toast('Mecz odwołany');
      // Wiadomość PO udanym odwołaniu, nie przed: inaczej ekipa dostałaby
      // informację o odwołaniu meczu, który dalej stoi w kalendarzu.
      if (wybor === 'dodatkowa') {
        const wynik = await udostepnijOdwolanie(event, notatka);
        if (wynik === 'copied') toast('Wiadomość skopiowana, wklej ją na czat ekipy');
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setBusy(false); }
  };

  /**
   * Przywrócenie odwołanego meczu — druga połowa decyzji, którą okno
   * odwołania wprost reklamuje („Możesz go przywrócić tym samym panelem”).
   *
   * DO MIGRACJI `139` TA POŁOWA BYŁA CICHA. `070` milczało przy przejściu
   * `cancelled` → `active` z uzasadnieniem „to nie jest zła wiadomość” — ale
   * skład dostał wcześniej „Mecz odwołany” i porobił inne plany, więc cisza
   * znaczyła dla niego dokładnie tyle, co brak meczu. Dziś powiadomienie
   * wychodzi do tych, którzy dostali odwołanie, i okno mówi o tym wprost:
   * bez tego organizator nie ma jak wiedzieć, czy musi jeszcze pisać sam.
   *
   * Gość bez konta dostaje mail tylko z zapisanym adresem (`133` + `139`) —
   * stąd druga droga „Przywróć i wyślij wiadomość”, dokładnie jak przy
   * odwołaniu. Dla gościa bez adresu czat jest jedynym kanałem.
   */
  const handleRestore = async () => {
    const bezKonta = [...regulars, ...reserves].filter((p) => !p.userId).length;
    const wybor = await potwierdz({
      tytul: 'Przywrócić mecz?',
      konsekwencje: [
        'Kto dostał powiadomienie o odwołaniu, dostanie teraz informację, że mecz jednak jest.',
        bezKonta > 0
          ? `${withCount(bezKonta, 'osoba', 'osoby', 'osób')} w składzie nie ma konta, dostanie e-mail, jeśli podała adres. Kto nie podał, dowie się tylko od Ciebie.`
          : 'Wszyscy w składzie mają konto, więc informacja dojdzie do każdego.',
        'Skład zostaje taki, jaki był przed odwołaniem, nikt nie wypadł.',
      ],
      potwierdzLabel: 'Przywróć mecz',
      akcjaDodatkowaLabel: 'Przywróć i wyślij wiadomość',
    });
    if (wybor === 'nie') return;

    setBusy(true);
    try {
      await restoreEvent(event.id, user?.id, displayName(user ?? null));
      await load();
      toast('Mecz przywrócony');
      // Wiadomość PO udanym przywróceniu, nie przed — ta sama zasada co przy
      // odwołaniu: nie ogłaszamy stanu, którego jeszcze nie ma.
      if (wybor === 'dodatkowa') {
        const wynik = await udostepnijPrzywrocenie(event, eventUrl(adresMeczu, window.location.origin));
        if (wynik === 'copied') toast('Wiadomość skopiowana, wklej ją na czat ekipy');
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setBusy(false); }
  };

  const handlePublishTeams = async () => {
    setBusy(true);
    try {
      await publishTeams(event.id);
      await load();
      toast('Składy opublikowane, uczestnicy mogą je teraz zobaczyć');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setBusy(false); }
  };

  const handleUnpublishTeams = async () => {
    setBusy(true);
    try {
      await unpublishTeams(event.id);
      await load();
      toast('Składy ukryte');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setBusy(false); }
  };

  const handleRepeat = async () => {
    if (!user || !repeatDate || !repeatTime) return;
    setRepeatBusy(true);
    try {
      const newId = await repeatEvent(
        event, repeatDate, repeatTime, user.id, displayName(user),
        repeatJoin, repeatJoin && repeatRole === 'goalkeeper',
        repeatEnd || undefined,
      );
      setRepeatOpen(false);
      toast('Wydarzenie skopiowane!');

      // F-5: zaproszenia przy powtórce — POZA meczem ekipy (`072` powiadamia
      // wtedy całą grupę o nowym meczu; zaproszenie dołożyłoby drugie
      // powiadomienie o tym samym). Błąd zaproszeń NIE cofa meczu — kopia
      // powstała i jest w pełni użyteczna, organizator wyśle link ręcznie.
      let zaproszono = 0;
      if (zapraszajZeSkladu && !event.groupId) {
        try {
          const odbiorcy = odbiorcyPowtorki(regulars, event.organizerId);
          zaproszono = await invitePlayers(newId, odbiorcy, { invitedBy: user.id });
          track('repeat_invited', { eventId: newId, ile: zaproszono });
        } catch {
          toast('Mecz utworzony, zaproszeń nie udało się wysłać. Wyślij link.');
        }
      }

      // `?utworzono=1` — ten sam panel „Mecz gotowy — wyślij link" co po
      // kreatorze i po „Powtórz" z `/moje-gry → Historia”. Brakowało go tu
      // (audyt 2026-09-12, ustalenie `S-6`): organizator powtarzający mecz
      // z jego własnej strony ląduje w dokładnie tym samym momencie —
      // nowy mecz bez wysłanego linku — co po utworzeniu od zera.
      // `&zaproszono=N` — panel dokłada linię „Zaproszono N osób z
      // poprzedniego składu”; zdejmowane z adresu tym samym kodem co
      // `utworzono`, więc nie trafi do linku wysyłanego dalej.
      router.push(`/wydarzenia/${newId}?utworzono=1${zaproszono > 0 ? `&zaproszono=${zaproszono}` : ''}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setRepeatBusy(false); }
  };

  /** Panel "Uprawnienia" — tylko prawdziwy organizator (nie inny delegat,
   *  nawet z can_edit) może zarządzać listą delegatów. Kandydaci: uczestnicy
   *  meczu z kontem + członkowie grupy, do której mecz jest przypięty. */
  const handleOpenDelegates = async () => {
    setDelegatesOpen(true);
    setDelegatesBusy(true);
    try {
      const [candidates, delegates] = await Promise.all([
        getDelegateCandidates(event.id, event.groupId ?? null),
        getEventDelegates(event.id),
      ]);
      setDelegateCandidates(candidates);
      setEventDelegatesList(delegates);
      setDelegatesExpanded(candidates.length > 0 ? new Set([candidates[0].userId]) : new Set());
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setDelegatesBusy(false); }
  };

  /** Zapis per-osoba przy każdej zmianie przełącznika — nie jeden zbiorczy
   *  "Zapisz", spójnie z resztą apki (np. `hasPaid`). Mniej okazji do utraty
   *  zmian przy przypadkowym zamknięciu modala. */
  const handleSetDelegate = async (
    userId: string,
    perms: { canEdit: boolean; canManageSquad: boolean; canManagePayments: boolean },
  ) => {
    setDelegatesBusy(true);
    try {
      await setEventDelegate(event.id, userId, perms);
      setEventDelegatesList(await getEventDelegates(event.id));
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setDelegatesBusy(false); }
  };

  /** Nieobecni dociągamy leniwie — albo przy otwarciu modala "Kto nie
   *  przyszedł", albo (jeśli jeszcze nie wczytano) przy pierwszym kliknięciu
   *  "Wyślij rozliczenie", bo tekst wiadomości niesie tę samą adnotację.
   *  Zwraca świeżą listę zamiast polegać na stanie `nieobecni` — `setState`
   *  jest asynchroniczne, więc wywołujący, który potrzebuje wyniku od razu
   *  (np. `handleWyslijRozliczenie`), dostałby nieaktualne domknięcie. */
  const zapewnijNieobecnychWczytanych = async (): Promise<NieobecnyWpis[]> => {
    if (nieobecniLoaded) return nieobecni;
    try {
      const swiezy = await getNieobecni(event.id);
      setNieobecni(swiezy);
      setNieobecniLoaded(true);
      return swiezy;
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
      return [];
    }
  };

  const handleOpenNieobecni = async () => {
    setNieobecniOpen(true);
    await zapewnijNieobecnychWczytanych();
  };

  const handleToggleNieobecny = async (p: EventParticipant) => {
    const istniejacy = nieobecni.find((n) => n.reportedParticipantId === p.id);
    setNieobecniBusy(true);
    try {
      if (istniejacy) {
        await cofnijNieobecnosc(istniejacy.reportId);
        setNieobecni((prev) => prev.filter((n) => n.reportId !== istniejacy.reportId));
      } else {
        await oznaczNieobecnosc(event.id, p.id);
        setNieobecni(await getNieobecni(event.id));
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setNieobecniBusy(false); }
  };

  /** Sposoby płatności i numer BLIK przez dedykowaną RPC (nie ogólny
   *  `updateEvent()`) — patrz `setPaymentSettings()` w `lib/eventDelegates.ts`. */
  const handleSavePaymentSettings = async () => {
    setPayBusy(true);
    try {
      await setPaymentSettings(event.id, payMethods, payMethods.includes('blik') ? (payBlik.trim() || null) : null);
      await load();
      toast('Zapisano sposoby płatności');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally { setPayBusy(false); }
  };

  // Zapisywanie wyniku i goli przeniosło się do `MatchResultForm` (ma własny
  // stan i `onSaved`), a `canManualAssign` do `TeamsPanel`. Osierocone kopie
  // zostały tu po refaktorze — nic ich nie wołało. Wykrył je dopiero ESLint
  // uruchomiony po raz pierwszy w tym repo.

  const isCancelled = event.status === 'cancelled';
  // eventStarted: event time has passed
  const eventStarted = (() => {
    try {
      const [y, m, d] = event.date.split('-').map(Number);
      const [h, min] = (event.time ?? '00:00').split(':').map(Number);
      return Date.now() >= new Date(y, m - 1, d, h, min).getTime();
    } catch { return true; }
  })();

  // Organizator widzi listę od razu: to jego narzędzie pracy, a przy pustym
  // składzie nie ma nawet awatarów, w które można by kliknąć, żeby ją rozwinąć
  // — i dopisanie gościa stawało się nieosiągalne.
  // Direction A (2026-12-04): the squad is always listed, numbered, under the
  // scoreboard, like on the mockup. The collapsed avatar stack is gone.
  const rosterRozwiniety = true;
  // Drives both the sticky join bar below and hiding the bottom nav while
  // it's up — the nav would otherwise cover "Dołącz"/"Obserwuj". Stays true
  // while merely observing (myMaybe), matching the join bar's own comment.
  // `!isCancelled` NIE jest kosmetyką: bez tego warunku odwołany mecz nadal
  // wystawiał dolny pasek z „Dołącz" — tuż pod banerem mówiącym, że mecz się
  // nie odbędzie. Złapane przez scenariusz „odwołany — baner zamiast zapisu",
  // który sprawdzał dokładnie to i padał, odkąd baner powstał.
  //
  // Wylogowany, który zapisał się TU jako gość, też nie ma co robić z paskiem
  // „Dołącz bez konta" — jest już w składzie. Rozpoznajemy go po tokenie
  // zapamiętanym na urządzeniu (`mojWpisGoscia`); zamiast paska dostaje pasek
  // „to Ty" z wejściem do zarządzania swoim zapisem.
  //
  // `!event.zapisyZamkniete` dokładnie z tego samego powodu co `!isCancelled`
  // linijkę wyżej: przycisk „Dołącz", który po kliknięciu daje odmowę z bazy
  // („Zapisy na ten mecz są zamknięte"), jest gorszy niż brak przycisku —
  // wygląda na zepsutą aplikację, a nie na decyzję organizatora. Odpowiedź na
  // pytanie „dlaczego nie mogę dołączyć" stoi wtedy w banerze wyżej.
  const joinBarVisible = !(user && (myParticipation || myPendingRequest))
    && !mojTokenGoscia
    && !eventStarted && !isCancelled && !event.zapisyZamkniete;

  // PASEK STANU DLA ZAPISANEGO — druga połowa tego, co `joinBarVisible` robi
  // dla niezapisanego, i dokładne dopełnienie warunku wyżej.
  //
  // Do 2026-09-09 zalogowany uczestnik nie miał na dole NICZEGO: pasek gasł
  // w chwili dołączenia, status („gram" / „rezerwa 2." / „czekam na
  // akceptację") zostawał wyłącznie w treści, a jedyne wyjście — „Wypisz się
  // z meczu" — leżało na końcu sekcji składu, poniżej zgięcia ekranu.
  // Zgłoszone wprost z sesji QA na telefonie. Gość bez konta miał taki pasek
  // od dawna (niżej, `mojTokenGoscia`), więc to była NIESPÓJNOŚĆ, nie decyzja.
  //
  // Obserwujący nie wchodzi tutaj i to jest zamierzone: `myParticipation` to
  // `myConfirmed`, czyli wiersz z miejscem w składzie albo w kolejce —
  // „Obserwuję" (`rsvp = 'maybe'`) do niego nie należy, więc obserwujący
  // dalej dostaje pasek „Dołącz", którego naprawdę potrzebuje.
  // Zakładka Rozmowa ma zachowywać się jak ekran czatu — stała wysokość
  // widocznego okna minus pasek nawigacji (który ZOSTAJE; klawiatura go
  // zakrywa, patrz `lib/oknoCzatu.ts`), żeby kontener rozmowy sięgnął
  // dokładnie nad pasek. Ta sama sztuczka co w GroupDetailClient.
  const mozeWidziecRozmowe = !!myParticipation || isOwner || czlonekGrupyMeczu;
  const rozmowaPelnoekranowa = tab === 'rozmowa' && mozeWidziecRozmowe && czatPelny;
  // resultsAvailable: event started + 30 min buffer before result form is shown
  const resultsAvailable = (() => {
    try {
      const [y, m, d] = event.date.split('-').map(Number);
      const [h, min] = (event.time ?? '00:00').split(':').map(Number);
      return Date.now() >= new Date(y, m - 1, d, h, min).getTime() + 30 * 60 * 1000;
    } catch { return true; }
  })();

  /** Helper — initials from "Imię N." */
  function initials(name: string) {
    // Skip "(gość Marka)" and similar: only words that start with a letter.
    const parts = name.replace(/\([^)]*\)/g, ' ').trim().split(/\s+/).filter((w) => w && w[0].toLowerCase() !== w[0].toUpperCase());
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  // `wolne` (z ofertami w toku wliczonymi) liczony wyżej, razem z `isFull`.
  const freeSpots = wolne.razem;

  /** "Brakuje N" card (Lovable review 21.12, P3): shown to whoever manages
   *  the squad whenever places are left before kick-off, not only in the
   *  last 72 hours. Not right after publishing: "Mecz gotowy" covers that. */
  const pokazBrakujacych = tab === 'sklad' && canManageSquad && !swiezoUtworzony && !isCancelled
    && !eventStarted && !event.zapisyZamkniete && freeSpots > 0;
  const tekstBrakujacychMeczu = tekstBrakujacych(event, freeSpots);
  const wyslijBrakujacych = async () => {
    track('event_shared', { eventId: event.id, skad: 'brakuje' });
    const wynik = await shareEvent(event, eventUrl(adresMeczu, window.location.origin), stanUdostepnienia, tekstBrakujacychMeczu);
    if (wynik === 'copied') toast('Skopiowano, wklej na czacie ze znajomymi');
  };
  const kopiujBrakujacych = async () => {
    try {
      await navigator.clipboard.writeText(`${tekstBrakujacychMeczu}\n${eventUrl(adresMeczu, window.location.origin)}`);
      setSkopiowanoBrakujacych(true);
      setTimeout(() => setSkopiowanoBrakujacych(false), 2500);
    } catch { /* clipboard blocked */ }
  };
  // Czy rola wybrana w oknie dołączania jest już pełna — i którym z kolei
  // będzie ten zapis. Liczone z tych samych danych, z których liczy je
  // `decydujCzyRezerwa()` po stronie zapisu, żeby zapowiedź zgadzała się
  // z tym, co faktycznie się stanie.
  /**
   * Otwarcie okna zapisu z gotowym wyborem tam, gdzie nie ma czego wybierać.
   *
   * Przy JEDNEJ akceptowanej metodzie płatności „Jak zapłacisz?" to pytanie
   * z jedną odpowiedzią: kliknięcie nie niesie żadnej decyzji, a nieodkliknięte
   * blokuje przycisk „Zapisz mnie". Ta sama zasada działa już przy kartach
   * sportowych (jedna akceptowana = wybrana automatycznie), więc płatność
   * dostaje ją dla spójności.
   */
  const otworzOknoZapisu = () => {
    if (event.costGrosze > 0 && event.acceptedPaymentMethods.length === 1) {
      setJoinPaymentMethod(event.acceptedPaymentMethods[0]);
    }
    setJoinDialogOpen(true);
  };
  // Ta sama zasada dla gościa bez konta: jego okno pytało o jedyną metodę
  // płatności i blokowało „Zapisz się", dopóki jej nie kliknął.
  const otworzOknoZapisuGoscia = () => {
    if (event.costGrosze > 0 && event.acceptedPaymentMethods.length === 1) {
      setGuestPaymentMethod(event.acceptedPaymentMethods[0]);
    }
    setJoinAsGuestDialogOpen(true);
  };

  const rolaPelna = joinAsReserve || (gkEnabled
    ? (joinRole === 'goalkeeper' ? wolne.bramkarze === 0 : wolne.pole === 0)
    : wolne.razem === 0);
  // Płatny mecz z listą akceptowanych metod wymaga deklaracji „jak zapłacę".
  // Bez tego wpis lądował w bazie z `payment_method = null` i organizator nie
  // miał czego rozliczyć — pole było widoczne, ale nic nie wymuszało wyboru.
  const brakWyboruPlatnosci = event.costGrosze > 0
    && event.acceptedPaymentMethods.length > 0
    && !joinPaymentMethod;
  const pozycjaPoZapisieWKolejce = pozycjaPoZapisie(reserves, gkEnabled, joinRole === 'goalkeeper');
  // To samo dla dialogu gościa bez konta — osobna rola (`guestRole`), bo dialog
  // gościa nie ma przełącznika „zapisz mnie od razu na rezerwę".
  //
  // Przy meczu z akceptacją zapisów komplet gościa NIE dotyczy: prośba czeka
  // w poczekalni i nie zajmuje miejsca (`dolacz_do_meczu_jako_goscie`, `115`),
  // tak jak w oknie zalogowanego (`!event.requireApproval && rolaPelna`).
  // Bez tego warunku gość czytał „zapiszesz się na listę rezerwową" albo
  // „zapisy są zamknięte" z wyszarzonym przyciskiem, choć baza przyjęłaby
  // jego prośbę.
  const guestRolaPelna = !event.requireApproval && (gkEnabled
    ? (guestRole === 'goalkeeper' ? wolne.bramkarze === 0 : wolne.pole === 0)
    : wolne.razem === 0);
  const guestPozycjaWKolejce = pozycjaPoZapisie(reserves, gkEnabled, guestRole === 'goalkeeper');

  // Po starcie meczu rozliczenie idzie przed składem/wynikiem — to wtedy
  // organizator/gracz faktycznie tego szukają. Treść sekcji bez zmian,
  // zmienia się wyłącznie kolejność (patrz `eventStarted` niżej w JSX).
  // Wydzielone osobno, bo podział na drużyny renderuje się teraz w DWÓCH
  // zakładkach naraz (Skład i Wynik) — ten sam JSX, ten sam stan z rodzica
  // (`teamA`/`teamB`/handlery), więc zmiana w jednym miejscu jest od razu
  // widoczna w drugim: to nie są dwie kopie, tylko dwa miejsca renderowania
  // tego samego stanu.
  const druzynySection = (
    <>
      {/* Published teams — visible to all participants (separate from roster) */}
      {/* Audit B11: with nobody assigned yet the card showed two empty
          "Brak graczy" columns; hide it until someone is in a team. */}
      {showTeams && event.teamsPublished && !isOwner && !canManageSquad && teamA.length + teamB.length > 0 && (
        <div className="px-4">
          <PublishedTeamsCard teamA={teamA} teamB={teamB} unassigned={unassigned} golyMap={golyMap} />
        </div>
      )}

      {/* Quick enable teams for organizer — po meczu nie ma co dzielić na
          drużyny na przyszłość; to wyłącznie CTA do UTWORZENIA składu, więc
          gaśnie razem z resztą przedmeczowych zaproszeń (`!eventStarted`).
          Sam odczyt już utworzonego składu (wyżej i w TeamsPanel niżej) tego
          warunku nie ma. */}
      {/* Teams split back on Skład as one quiet button, without the
          "Niebiescy vs Czerwoni" label that did not fit (owner, 2026-12-08). */}
      {!showTeams && !eventStarted && !isCancelled && (isOwner || canManageSquad) && (
        <div className="px-4">
          <button
            onClick={handleEnableTeams}
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white transition hover:border-primary-500 active:scale-[0.98] disabled:opacity-60"
          >
            <Users className="h-4 w-4" /> Podziel na drużyny
          </button>
        </div>
      )}

      {/* DB-persisted teams (when teamMode !== 'brak') — organizer manages privately, visible to all after publishing */}
      {showTeams && (isOwner || canManageSquad) && (
        <TeamsPanel
          teamMode={event.teamMode}
          teamA={teamA}
          teamB={teamB}
          unassigned={unassigned}
          isOrganizer={isOwner || canManageSquad}
          teamsPublished={event.teamsPublished}
          busy={busy}
          onAssignTeam={handleAssignTeam}
          onAssignRandom={handleAssignRandom}
          onClearTeams={handleClearTeams}
          onToggleCaptain={handleToggleCaptain}
          onPublishTeams={handlePublishTeams}
          onUnpublishTeams={handleUnpublishTeams}
          onDisableTeams={handleDisableTeams}
        />
      )}

      {/* Propozycje składów. Organizator ustawia drużyny wprost w panelu wyżej,
          więc sam nie proponuje — widzi tylko cudze propozycje i „Zatwierdź".
          Uczestnik odwrotnie: może zaproponować i poprzeć, ale nie tknie
          realnego składu. Po opublikowaniu składów temat jest zamknięty. */}
      {showTeams && !eventStarted && (
        <div className="px-4">
          <TeamProposals
            proposals={proposals}
            participants={regulars}
            teamMode={event.teamMode}
            isOrganizer={isOwner || canManageSquad}
            canPropose={!!user && !!myParticipation && !isOwner && !canManageSquad && !event.teamsPublished}
            mozeGlosowac={!!user && !!myParticipation}
            currentUserId={user?.id}
            busy={busy}
            onSubmit={handleProposeTeams}
            onVote={handleVoteProposal}
            onUnvote={handleUnvoteProposal}
            onAccept={handleAcceptProposal}
            onDelete={handleDeleteProposal}
          />
        </div>
      )}
    </>
  );

  const wynikFormSection = (
    // id: kotwica dla karty "Po meczu" (PoMeczuCard, "Wpisz wynik")
    <div id="wynik-meczu">
      {/* Pre-match "result coming" note — only the organizer enters results */}
      {(isOwner || canManageSquad) && event.trackResults && !resultsAvailable && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 flex items-center gap-3 text-sm text-slate-400">
          <Trophy className="w-4 h-4 shrink-0" />
          Wynik można wpisać po rozpoczęciu meczu ({event.date} {event.time?.slice(0, 5)})
        </div>
      )}
      {/* Ten sam moment z perspektywy uczestnika, nie organizatora — bez tego
          zakładka „Wynik" jest pustym ekranem dla każdego, kto nie zarządza
          meczem, dopóki mecz się nie zacznie (zgłoszone wprost). */}
      {!(isOwner || canManageSquad) && event.trackResults && !resultsAvailable && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 flex items-center gap-3 text-sm text-slate-400">
          <Trophy className="w-4 h-4 shrink-0" />
          Wynik pojawi się tutaj po zakończeniu meczu ({event.date} {event.time?.slice(0, 5)})
        </div>
      )}
      {(isOwner || canManageSquad) && eventStarted && resultsAvailable && (event.trackResults || regulars.length >= 2) && !matchResult && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5">
          Mecz się odbył, wpisz wynik, żeby zapisał się w statystykach graczy.
        </p>
      )}
      {/* Not only with the „track results” switch: a match that had a
          squad can always get a score (owner, 2026-12-08). */}
      {(myParticipation || canManageSquad) && (event.trackResults || regulars.length >= 2) && resultsAvailable && (
        <MatchResultForm
          sport={event.sport}
          eventId={event.id}
          organizerId={event.organizerId}
          currentUserId={user?.id ?? ''}
          isOrganizer={isOrganizer || canManageSquad}
          participants={participants}
          initialResult={matchResult}
          initialGoals={playerGoals.map((g) => ({ participantId: g.participantId, goals: g.goals }))}
          onSaved={(result) => setMatchResult(result)}
        />
      )}
    </div>
  );


  // Lovable review 21.12 (owner): someone who already has their own payment
  // card ("Twoja płatność") gets everything in that one card. The separate
  // "Jak zapłacić" card only repeated the method and stays for the organizer.
  const maKarteSwojejPlatnosci = event.costGrosze > 0 && !isOwner && !canManagePayments && (
    (!!myConfirmed && !myConfirmed.isReserve)
    || (!myConfirmed && !!wpisGoscia && !wpisGoscia.naRezerwie && !wpisGoscia.czekaNaAkceptacje)
  );
  const kartySportoweMeczu = event.acceptedSportsCards.length > 0
    ? event.acceptedSportsCards.map((c) => sportsCardLabel(c, event.sportsCardOtherName)).join(', ')
      + (event.sportsCardDiscountGrosze != null ? ` (−${(event.sportsCardDiscountGrosze / 100).toFixed(0)} zł)` : '')
    : null;
  const platnosciSection = (
    <>
      {/* Cost split summary — deliberately NOT gated by !eventStarted: rozliczenie
          kosztów zwykle dzieje się po meczu, więc chowanie go wtedy, gdy organizator
          faktycznie się rozlicza z ekipą, było błędem. */}
      {event.costGrosze > 0 && (isOwner || canManagePayments) && (
        <div id="podzial-kosztow" className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
          {/* Lovable audit B8: "Zebrano 0 z 20 zł" next to a field for 150 zł
              read like a calculator error: the old card compared the money
              against what the squad owes, not against the field. Now the
              card answers the organiser's question: how much is the field,
              how much did I get back, how much is still missing. The price per
              player is untouched (`priceForParticipant`), only the summary. */}
          <h2 className="font-semibold text-ink flex items-center gap-2 mb-4">
            <Banknote className="w-4 h-4" /> Rozliczenie boiska
          </h2>
          {(() => {
            // Sports-card discounts mean not everyone owes the same amount.
            const owed = (p: EventParticipant) =>
              priceForParticipant(event.costGrosze, event.sportsCardDiscountGrosze, p.hasSportsCard).priceGrosze;
            const collected = placacy.filter((p) => p.hasPaid).reduce((sum, p) => sum + owed(p), 0);
            const expected = placacy.reduce((sum, p) => sum + owed(p), 0);
            // The database stores the price per person only, so the field is
            // the price times the places, the same sum the creator showed.
            const boisko = event.maxPlayers > 0 ? event.costGrosze * event.maxPlayers : 0;
            const organizatorGra = regulars.some((p) => p.userId === event.organizerId);
            const czescOrganizatora = organizatorGra ? event.costGrosze : 0;
            const jaOrganizuje = user?.id === event.organizerId;
            // Review 2026-12-20 (B): one "Brakuje" mixed two different gaps:
            // money the signed-up players still owe and the cost of places
            // nobody took yet. With 2/14 it said 260 zł while the list of
            // debtors showed 20 zł. Now they are two lines.
            const doWplaty = Math.max(0, expected - collected);
            const wolneMiejscaKoszt = Math.max(0, boisko - expected - czescOrganizatora);
            return (
              <div className="space-y-2 text-sm" data-rozliczenie-boiska>
                {boisko > 0 && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500">{jaOrganizuje ? 'Opłacasz obiekt' : 'Koszt obiektu'}</span>
                    <span className="font-semibold text-ink">{zl(boisko)}</span>
                  </div>
                )}
                {organizatorGra && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500">{jaOrganizuje ? 'Twój udział' : 'Udział organizatora'}</span>
                    <span className="font-semibold text-ink">{zl(czescOrganizatora)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">Zebrane od graczy</span>
                  <span className="font-semibold text-ink">
                    {zl(collected)}
                    {expected > 0 && <span className="font-normal text-slate-400"> z {zl(expected)}</span>}
                  </span>
                </div>
                {expected > 0 && (
                  <div className="flex items-center justify-between gap-3" data-do-wplaty>
                    <span className="text-slate-500">Do wpłaty od zapisanych</span>
                    <span className={`font-semibold ${doWplaty > 0 ? 'text-accent-600' : 'text-green-700'}`}>{zl(doWplaty)}</span>
                  </div>
                )}
                {wolneMiejscaKoszt > 0 && (
                  <div className="flex items-center justify-between gap-3" data-koszt-wolnych-miejsc>
                    <span className="text-slate-500">Niepokryty koszt wolnych miejsc</span>
                    <span className="font-semibold text-slate-600">{zl(wolneMiejscaKoszt)}</span>
                  </div>
                )}
                <p className="pt-1 text-xs text-slate-500">
                  {zl(event.costGrosze)} od osoby{boisko > 0 ? ` × ${withCount(event.maxPlayers, 'miejsce', 'miejsca', 'miejsc')}` : ''}.
                  {placacy.length > 0
                    ? ` Oddało ${placacy.filter((p) => p.hasPaid).length} z ${placacy.length}.`
                    : ' Na razie nikt w składzie nie płaci.'}
                </p>
              </div>
            );
          })()}
          {/* Masowe oznaczenie zamiast klikania po jednej osobie — zgłoszone
              wprost. Na górze, od razu pod podsumowaniem, nie pod listą
              uczestników: to najczęstsza akcja na tej zakładce po meczu, więc
              nie ma czekać za przewijaniem całego składu. Dwa stany jednego
              przycisku, sterowane tym, czy ktoś jeszcze nie oddał; nie
              renderuje się, gdy skład jest pusty. */}
          {placacy.length > 0 && (
            <div className="mt-4 pt-4 border-t border-slate-100">
              <Button variant="outline" className="w-full" onClick={handleWszyscyOddali} disabled={busy}>
                {placacy.some((p) => !p.hasPaid)
                  ? 'Wszyscy oddali'
                  : <span className="text-slate-500">Cofnij (nikt nie oddał)</span>}
              </Button>
            </div>
          )}
          {/* Organizator płaci za obiekt i zbiera od reszty — jego wiersz nie ma
              przełącznika wpłaty (dotyczy samego siebie), ale musi być widoczny:
              bez niego organizator szukałby siebie na liście i wnioskowałby,
              że coś zniknęło (F-1, docs/faza1-organizator-plan.md). */}
          {(() => {
            const organizator = regulars.find((p) => p.userId === event.organizerId);
            if (!organizator) return null;
            const price = priceForParticipant(event.costGrosze, event.sportsCardDiscountGrosze, organizator.hasSportsCard);
            return (
              <div className="mt-4 pt-4 border-t border-slate-100">
                <div className="flex items-center gap-2.5 py-1">
                  {organizator.avatarUrl
                    ? <img src={organizator.avatarUrl} alt="" className="w-7 h-7 rounded-full object-cover shrink-0" />
                    : <span className="w-7 h-7 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center text-xs font-semibold shrink-0">{organizator.name.charAt(0).toUpperCase()}</span>
                  }
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-ink truncate">
                      {user?.id === organizator.userId ? 'Ty' : organizator.name}
                      <span className="text-slate-400 font-normal"> · opłaca obiekt</span>
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-slate-400">
                    {price.discountUnspecified ? '' : `udział ${zl(price.priceGrosze)}`}
                  </span>
                </div>
              </div>
            );
          })()}
          {/* Per-participant toggle — a real switch, not a colored pill, so
              it's unmistakable that clicking it changes something. */}
          <div className="mt-4 pt-4 border-t border-slate-100">
            <ul className="divide-y divide-slate-100">
              {placacy.map((p) => {
                const price = priceForParticipant(event.costGrosze, event.sportsCardDiscountGrosze, p.hasSportsCard);
                return (
                  // One line per player (amount beside the name, not under it),
                  // so a typical 10-14 person squad fits on one phone screen.
                  <li key={p.id} className="flex items-center gap-2.5 py-1.5">
                    {p.avatarUrl
                      ? <img src={p.avatarUrl} alt="" className="w-7 h-7 rounded-full object-cover shrink-0" />
                      : <span className="w-7 h-7 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center text-xs font-semibold shrink-0">{p.name.charAt(0).toUpperCase()}</span>
                    }
                    <span className="flex flex-1 min-w-0 items-center gap-1.5 text-sm text-ink">
                      <span className="truncate">{p.name}</span>
                      {p.hasSportsCard && (
                        <span title={p.sportsCardProvider ? sportsCardLabel(p.sportsCardProvider, event.sportsCardOtherName) : 'Karta sportowa'} className="text-xs shrink-0">💳</span>
                      )}
                    </span>
                    <span
                      className="shrink-0 text-xs text-slate-400 tabular-nums"
                      title={price.discountUnspecified ? 'Zniżka z karty, ustal kwotę' : undefined}
                    >
                      {price.discountUnspecified ? 'ustal kwotę' : zl(price.priceGrosze)}
                      {p.paymentMethod && <> · {PAYMENT_METHOD_LABELS[p.paymentMethod]}</>}
                    </span>
                    <Switch
                      checked={p.hasPaid}
                      onChange={() => handleTogglePayment(p)}
                      disabled={busy}
                      label={p.hasPaid ? `Oznacz ${p.name} jako nieopłacone` : `Oznacz ${p.name} jako opłacone`}
                    />
                  </li>
                );
              })}
            </ul>
          </div>
          {/* Rozliczenie kończyło się na ekranie: żeby powiedzieć ekipie,
              kto jeszcze nie oddał, organizator przepisywał to ręcznie na
              czat. Goście bez konta w ogóle nie mają jak tego zobaczyć
              w Bojo. */}
          <div className="mt-4 pt-4 border-t border-slate-100">
            <Button variant="outline" className="w-full" onClick={handleWyslijRozliczenie}>
              <Share2 className="h-4 w-4" strokeWidth={2.25} />
              {rozliczenieSkopiowane ? 'Skopiowano' : 'Wyślij rozliczenie ekipie'}
            </Button>
            <p className="mt-2 text-[11px] text-slate-400">
              Gotowa wiadomość z kwotą, listą zaległości{
                event.acceptedPaymentMethods.includes('blik') ? ' i numerem BLIK' : ''
              }, do wklejenia na czat.
            </p>
          </div>
          {/* Delegat z can_manage_payments, ale bez can_edit, nie ma dostępu
              do pełnego formularza edycji (RLS na `events` UPDATE go tam nie
              przepuszcza) — stąd osobny, lekki panel zamiast duplikować
              EventPaymentFields. Zapisuje przez RPC event_set_payment_settings,
              nie przez updateEvent(). Organizator/can_edit widzi to samo
              w formularzu edycji, więc tu się nie duplikuje. */}
          {canManagePayments && !canManageEvent && (
            <div className="mt-4 pt-4 border-t border-slate-100">
              <p className="text-xs font-medium text-slate-600 mb-1.5">Sposoby płatności</p>
              <div className="flex flex-wrap gap-2">
                {PAYMENT_METHODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPayMethods((prev) => (
                      prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]
                    ))}
                    aria-pressed={payMethods.includes(m)}
                    className={[
                      'inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors',
                      payMethods.includes(m)
                        ? 'border-primary-600 bg-primary-50 text-primary-700'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50',
                    ].join(' ')}
                  >
                    {PAYMENT_METHOD_LABELS[m]}
                    {payMethods.includes(m) && (
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                ))}
              </div>
              {payMethods.includes('blik') && (
                <input
                  type="text"
                  value={payBlik}
                  onChange={(e) => setPayBlik(e.target.value)}
                  placeholder="Numer BLIK"
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              )}
              <Button
                variant="outline"
                className="mt-2 w-full"
                onClick={handleSavePaymentSettings}
                isLoading={payBusy}
              >
                Zapisz sposoby płatności
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Uczestnik nigdy nie widział, ile ma zapłacić — widział to tylko
          organizator w „Podziale kosztów" wyżej. Rezerwowy nie widzi tej
          karty — jeszcze nie ma za co płacić, dopóki nie wejdzie do składu.

          `showPaymentStatus` NIE zasłania już kwoty ani sposobu płatności,
          tylko sam znacznik „opłacone / nieopłacone". To rozróżnienie zgłosił
          właściciel: przy zapisie wszystko było jasne, a po zapisaniu nie dało
          się sprawdzić, co się zaznaczyło i ile się płaci. Kwota i sposób to
          WŁASNE dane uczestnika — widział je w oknie zapisu i musi mieć jak do
          nich wrócić. Ukrywać da się wyłącznie księgowość organizatora, czyli
          kto już zapłacił. */}
      {event.costGrosze > 0 && !isOwner && !canManagePayments
        && myConfirmed && !myConfirmed.isReserve && (() => {
          // Reguła odsłonięcia numeru BLIK jak wszędzie (`canSeeBlikPhone`);
          // karta dostaje już wynik. Ta sama karta stoi na stronie wpisu gościa
          // (`/gracz/przejmij/[token]`, W-4, docs/faza1-przejscie-e2e-plan.md).
          const widacBlik = canSeeBlikPhone({
            isOrganizer: false,
            isInSquad: true,
            minutesToStart: minutesUntilStart(event.date, event.time),
          });
          return (
            <TwojaPlatnosc
              kosztGrosze={event.costGrosze}
              znizkaKartyGrosze={event.sportsCardDiscountGrosze}
              kartaSportowa={myConfirmed.hasSportsCard}
              metoda={myConfirmed.paymentMethod}
              metodyMeczu={event.acceptedPaymentMethods}
              kartySportowe={kartySportoweMeczu}
              blikTelefon={widacBlik ? event.blikPhone : null}
              blikPozniej={!!event.blikPhone && !widacBlik}
              pokazStatus={event.showPaymentStatus}
              oplacone={myConfirmed.hasPaid}
            />
          );
        })()}

      {/* Y-2a. Gość zapisany w Rozliczeniach — właściwa karta płatności zamiast
          wyłącznie „Jak zapłacić" (wcześniej gość nie widział, ile ma zapłacić).
          Warunki: musi być gość, nie w rezerwie, nie czekający na akceptację,
          a mecz kosztuje. To jest drugiego typu `TwojaPlatnosc` — z danymi gościa
          zamiast uczestnika z kontem. */}
      {event.costGrosze > 0 && !isOwner && !canManagePayments && !myConfirmed
        && wpisGoscia && !wpisGoscia.naRezerwie && !wpisGoscia.czekaNaAkceptacje && (() => {
          const widacBlik = wpisGoscia.blikTelefon !== null;
          return (
            <TwojaPlatnosc
              kosztGrosze={wpisGoscia.kosztGrosze}
              znizkaKartyGrosze={wpisGoscia.znizkaKartyGrosze ?? undefined}
              kartaSportowa={wpisGoscia.kartaSportowa}
              metoda={wpisGoscia.metodaPlatnosci}
              metodyMeczu={event.acceptedPaymentMethods}
              kartySportowe={kartySportoweMeczu}
              blikTelefon={widacBlik ? wpisGoscia.blikTelefon : null}
              blikPozniej={wpisGoscia.blikPozniej}
              pokazStatus={wpisGoscia.pokazStatusPlatnosci}
              oplacone={wpisGoscia.oplacone}
            />
          );
        })()}

      {/* ── JAK ZAPŁACIĆ ── co organizator PRZYJMUJE.
          Zeszło tu 2026-09-13 z nagłówka meczu, gdzie stało szarym akapitem nad
          licznikiem miejsc („Gotówka · Karty sportowe: …") i było jednym z dwóch
          powtórzeń, które kazano stamtąd zdjąć.

          RENDERUJE SIĘ KAŻDEMU, kto widzi tę zakładkę — nie tylko składowi.
          To nie jest kosmetyka: karta „Twoja płatność" wyżej wymaga
          `myConfirmed`, a okno zapisu wymienia akceptowane karty tylko PRZED
          dołączeniem. Bez tej karty zdanie „numer do BLIKA zobaczysz, jeśli
          dołączysz do składu" nie istniałoby nigdzie — a to jest dokładnie ta
          rzecz, której pilnuje scenariusz „ktoś spoza składu dostaje
          wyjaśnienie, nie pustkę" (migracje `120`/`121` wyjęły numer do osobnej
          tabeli z własnym RLS; warunek NIE pyta o sam numer, bo osoba spoza
          składu go w danych nie ma i wyjaśnienie zniknęłoby przed tym, komu
          jest potrzebne).

          Od 2026-12-21 (właściciel) NIE pokazuje się temu, kto ma już
          „Twoją płatność": tam są kwota, sposób, numer BLIK i karty sportowe,
          a druga karta powtarzała to samo. Zostaje organizatorowi i każdemu
          bez własnej karty płatności. */}
      {event.costGrosze > 0 && !maKarteSwojejPlatnosci
        && (event.acceptedPaymentMethods.length > 0 || event.acceptedSportsCards.length > 0) && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
          <h2 className="font-semibold text-ink flex items-center gap-2 mb-3">
            <Banknote className="w-4 h-4" /> Jak zapłacić
          </h2>
          {event.acceptedPaymentMethods.length > 0 && (
            <div className="flex items-start justify-between gap-3 text-sm">
              <span className="shrink-0 text-slate-500">Przyjmowane</span>
              <span className="min-w-0 text-right text-ink">
                {event.acceptedPaymentMethods.map((m) => PAYMENT_METHOD_LABELS[m]).join(', ')}
              </span>
            </div>
          )}
          {event.acceptedPaymentMethods.includes('blik') && (
            <div className="mt-2 flex items-start justify-between gap-3 text-sm">
              <span className="shrink-0 text-slate-500">Numer BLIK</span>
              <span className="min-w-0 text-right">
                {event.blikPhone && canSeeBlikPhone({
                  isOrganizer: isOwner || canManagePayments,
                  isInSquad: !!myParticipation,
                  minutesToStart: minutesUntilStart(event.date, event.time),
                }) ? (
                  <span className="font-semibold text-ink">{event.blikPhone}</span>
                ) : wpisGoscia?.blikTelefon ? (
                  <span className="font-semibold text-ink">{wpisGoscia.blikTelefon}</span>
                ) : myParticipation || (wpisGoscia && !wpisGoscia.naRezerwie) ? (
                  <span className="text-slate-400">zobaczysz na godzinę przed meczem</span>
                ) : (
                  <span className="text-slate-400">numer do BLIKA zobaczysz, jeśli dołączysz do składu</span>
                )}
              </span>
            </div>
          )}
          {event.acceptedSportsCards.length > 0 && (
            <div className="mt-2 flex items-start justify-between gap-3 text-sm">
              <span className="shrink-0 text-slate-500">Karty sportowe</span>
              <span className="min-w-0 text-right text-ink">
                {event.acceptedSportsCards.map((c) => sportsCardLabel(c, event.sportsCardOtherName)).join(', ')}
                {event.sportsCardDiscountGrosze != null
                  && ` (−${(event.sportsCardDiscountGrosze / 100).toFixed(0)} zł)`}
              </span>
            </div>
          )}
        </div>
      )}
    </>
  );

  return (
    <div
      className={`flex flex-col bg-canvas ${rozmowaPelnoekranowa ? `${WYSOKOSC_CZATU_BEZ_POMIARU} overflow-hidden` : 'min-h-screen'}`}
      style={rozmowaPelnoekranowa ? styleOknaCzatu(oknoCzatu) : undefined}
    >
      <Header />
      {/* pb-32 kompensował fixed pasek "Dołącz"/"Obserwuj" — a ten pokazuje
          się tylko dopóki joinBarVisible. Bez niego 128 px to czysta pustka
          pod treścią. Na zakładce Rozmowa oba paddingi są zbędne — rozmowa
          ma sięgać do samego dołu ekranu, nie zostawiać pod sobą odstęp. */}
      <main
        className={`flex-1 w-full max-w-2xl ${tab === 'sklad' ? 'lg:max-w-5xl' : ''} mx-auto space-y-4 ${
          rozmowaPelnoekranowa ? 'flex min-h-0 flex-col overflow-hidden' : joinBarVisible ? 'pb-32' : 'pb-8'
        }`}
        {...gestSwipe}
      >

        {/* Nazwa meczu i zakładki razem w jednym sticky kontenerze — tak jak
            na `/grupy/[id]`: dwa osobne `sticky top-0` elementy nakładałyby
            się na tej samej wysokości zamiast układać w stos. */}
        <div className="bg-canvas">
          {/* ── TOP BAR ── nazwa meczu, nie akcje — „Udostępnij"/„Kopiuj"
              przeniosły się pod zakładki, w miejsce dawnego <h1> (patrz HEADER
              niżej), żeby nazwa była pierwszą rzeczą widoczną na stronie,
              nad zakładkami, tak jak na `/grupy/[id]`. */}
          <div className="flex items-center gap-2 px-4 pt-4">
            <button
              type="button"
              // Prosto z kreatora „wstecz" wracałoby do wypełnionego formularza —
              // najgorsze możliwe miejsce tuż po opublikowaniu meczu. `replace`,
              // a nie `push`, żeby kreator zniknął też z historii przeglądarki.
              onClick={() => {
                if (rozmowaPelnoekranowa) { setCzatPelny(false); return; }
                if (swiezoUtworzony) router.replace('/moje-gry'); else wstecz();
              }}
              aria-label={rozmowaPelnoekranowa ? 'Zamknij pełny ekran rozmowy' : 'Wróć'}
              className="-ml-2 shrink-0 inline-flex items-center rounded-xl p-2 text-slate-600 transition hover:bg-slate-100 active:scale-95"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={2.25} />
            </button>
            {/* DIRECTION A (2026-12-04): amber date overline, title in the
                display face at full size, place underneath. In the full-screen
                chat the compact one-line title stays, so the thread keeps
                the room. */}
            {rozmowaPelnoekranowa ? (
              <>
                <h1 className="min-w-0 flex-1 truncate font-display text-lg font-extrabold tracking-tight text-ink">
                  {eventDisplayTitle(event)}
                </h1>
                <button
                  type="button"
                  onClick={() => setCzatPelny(false)}
                  aria-label="Zamknij pełny ekran rozmowy"
                  title="Zamknij pełny ekran"
                  className="shrink-0 inline-flex items-center rounded-xl p-2 text-slate-600 transition hover:bg-slate-100 active:scale-95"
                  data-czat-pelny-zamknij
                >
                  <Minimize2 className="h-5 w-5" strokeWidth={2.25} />
                </button>
              </>
            ) : <span className="flex-1" />}
            {/* Stały skrót do „Wyślij link znajomym". Panel „Mecz gotowy" żyje
                tylko tuż po publikacji (`?utworzono=1`), a organizator wraca
                do składu i chce wysłać link ponownie, więc akcja musi
                być pod ręką na każdej zakładce, nad zgięciem ekranu. */}
            {/* Ustawienia behind a gear (2026-12-07): six tabs did not fit a
                phone, and settings are not something you read like a tab. */}
            {canManageEvent && !rozmowaPelnoekranowa && (
              <button
                type="button"
                onClick={() => goToTab(tab === 'ustawienia' ? 'sklad' : 'ustawienia')}
                aria-label="Ustawienia meczu"
                aria-pressed={tab === 'ustawienia'}
                title="Ustawienia meczu"
                className={`shrink-0 inline-flex items-center rounded-xl p-2 transition active:scale-95 ${
                  tab === 'ustawienia' ? 'bg-primary-700 text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-primary-700'
                }`}
                data-ustawienia-meczu
              >
                <Settings className="h-5 w-5" strokeWidth={2.25} />
              </button>
            )}
            {!isCancelled && (
              <button
                type="button"
                onClick={handleShare}
                aria-label="Wyślij link"
                title="Wyślij link"
                className="-mr-2 shrink-0 inline-flex items-center rounded-xl p-2 text-slate-600 transition hover:bg-slate-100 hover:text-primary-700 active:scale-95"
              >
                <Share2 className="h-5 w-5" strokeWidth={2.25} />
              </button>
            )}
          </div>

          {!rozmowaPelnoekranowa && (
            <div className="flex flex-col gap-1.5 px-5 pb-4 pt-1" data-termin-meczu-naglowek>
              {/* O1 (owner, 2026-12-21): „Organizujesz" in amber where the date
                  overline used to be, so the pill row below speaks only about
                  playing and never wraps for the organiser. */}
              {isOrganizer && (
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.1em] text-accent-500" data-organizujesz>
                  <Star className="h-3.5 w-3.5 fill-current" strokeWidth={2.25} />
                  Organizujesz
                </p>
              )}
              <h1 className="font-display text-[32px] font-extrabold leading-[1.04] tracking-[-0.02em] text-white md:text-5xl">
                {eventDisplayTitle(event)}
              </h1>
              {/* Sport only when the title does not already say it
                  („Piłka nożna 7v7" · „Piłka nożna" read as a stutter). */}
              {!eventDisplayTitle(event).toLowerCase().includes(sportLabel(event.sport).toLowerCase()) && (
                <p className="text-sm text-slate-400 md:text-base">{sportLabel(event.sport)}</p>
              )}
              {/* ── KIEDY I GDZIE ── one compact card right under the title
                  (owner, 2026-12-21, variant „B2"). Replaces three things: the
                  amber date overline, the grey run-on place line and the
                  „Kiedy i gdzie" card that sat BELOW the whole squad, where no
                  one looked. Each row carries its own action: the date adds to
                  the calendar (organiser: tap to edit), the place opens the
                  venue page and „Nawiguj" opens Google Maps. The organiser's
                  name moved to the card at the bottom of Skład. */}
              <div className="mt-2 rounded-2xl border border-slate-700 bg-slate-800 px-3" data-kiedy-gdzie>
                <div className={`flex items-center gap-3 py-1.5 ${venueBadgeLabel ? 'border-b border-slate-700' : ''}`}>
                  {(() => {
                    const termin = (
                      <>
                        <Calendar className="h-[18px] w-[18px] shrink-0 text-accent-500" strokeWidth={2.25} />
                        <TerminJednaLinia daty={wariantyDatyKlucz} start={event.time?.slice(0, 5) ?? ''} koniec={event.endTime?.slice(0, 5) ?? ''} zaCzas={zaCzas} />
                      </>
                    );
                    return (isOrganizer || canEditDelegate) && !eventStarted ? (
                      <button type="button" onClick={openEditWhen} aria-label="Zmień termin meczu" className="flex min-w-0 flex-1 items-center gap-3 text-left">
                        {termin}
                        <Pencil className="h-3.5 w-3.5 shrink-0 text-slate-500" strokeWidth={2.25} />
                      </button>
                    ) : (
                      <p className="flex min-w-0 flex-1 items-center gap-3">{termin}</p>
                    );
                  })()}
                  {/* For everyone, also someone not signed up: it can decide
                      whether they join at all. Gone after kick-off. */}
                  {!eventStarted && !isCancelled && (
                    <PrzyciskKalendarza onGoogle={handleGoogleKalendarz} onPlik={handleDoKalendarza} />
                  )}
                </div>
                {venueBadgeLabel && (() => {
                  // Line 1: town and street; line 2: the venue name, cut to
                  // one line (owner, 2026-12-21). Without an address the name
                  // is the only line.
                  // `miastoMeczu` also reads the town from the address tail.
                  const gora = eventLoc.secondary
                    ? adresZMiastemNaPoczatku(eventLoc.secondary, miastoMeczu(event))
                    : eventLoc.primary;
                  const dol = eventLoc.secondary ? eventLoc.primary : null;
                  const tekst = (
                    <span className="min-w-0 flex-1 py-1 leading-snug">
                      <span className="block truncate text-sm font-semibold text-white">{gora}</span>
                      {dol && (
                        <span className={`block truncate text-[13px] text-slate-400 ${event.fieldId ? 'underline decoration-slate-600 underline-offset-2 group-hover:decoration-slate-300' : ''}`}>
                          {dol}
                        </span>
                      )}
                    </span>
                  );
                  return (
                    <div className="flex items-center gap-3 py-1.5" data-miejsce-meczu>
                      {event.fieldId ? (
                        <Link
                          href={`/boisko/${event.fieldId}`}
                          onClick={() => zapiszPowrot(`/wydarzenia/${event.id}`)}
                          className="group flex min-w-0 flex-1 items-center gap-3"
                        >
                          <MapPin className="h-[18px] w-[18px] shrink-0 text-accent-500" strokeWidth={2.25} />
                          {tekst}
                        </Link>
                      ) : (
                        // A place outside the catalogue has no page, so it
                        // does not pretend to be a link.
                        <p className="flex min-w-0 flex-1 items-center gap-3">
                          <MapPin className="h-[18px] w-[18px] shrink-0 text-accent-500" strokeWidth={2.25} />
                          {tekst}
                        </p>
                      )}
                      {dojazdHref && (
                        <a
                          href={dojazdHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Nawiguj do miejsca meczu w Mapach Google"
                          title="Nawiguj"
                          className="-mr-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-700 text-white transition hover:bg-primary-600 active:scale-95"
                        >
                          <Navigation className="h-[18px] w-[18px]" strokeWidth={2.25} />
                        </a>
                      )}
                    </div>
                  );
                })()}
              </div>
              {/* ── PIGUŁKI ── every pill of the page in this one row (owner,
                  2026-12-21: „wszystkie pigułki w jednym miejscu"): status,
                  visibility, price (after kick-off: payment state), approval,
                  crew. The second row under the squad is gone. Variant „R1". Status is short on purpose: the
                  reserve has its own section in the squad, the organiser has
                  the amber line above the title. Cards that need a decision
                  (freed-spot offer, pending request) stay as cards below. */}
              {(() => {
                const graMiejsce = myConfirmed && !myConfirmed.isReserve && !myConfirmed.pendingApproval
                  ? regulars.findIndex((p) => p.id === myConfirmed.id) + 1 : 0;
                const zielona = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-primary-700 px-3 py-1.5 text-[13px] font-semibold text-white';
                const niebieska = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-blue-500/15 px-3 py-1.5 text-[13px] font-semibold text-blue-200';
                const obrys = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-700 px-3 py-1.5 text-[13px] font-semibold text-slate-100';
                const grasz = (
                  <span className={zielona} data-status-meczu>
                    <Check className="h-3.5 w-3.5" strokeWidth={3} /> Grasz
                  </span>
                );
                const rezerwa = (poz: number | null | undefined) => (
                  <span className={niebieska} data-status-meczu>
                    <Clock className="h-3.5 w-3.5" strokeWidth={2.5} /> Rezerwa{poz ? ` · ${poz}.` : ''}
                  </span>
                );
                let status: React.ReactNode = null;
                if (!isCancelled && !eventStarted) {
                  if (graMiejsce > 0) status = grasz;
                  else if (terminOfertyTeraz || ofertaKontaAktywna) status = null;
                  else if (!user && mojTokenGoscia && wpisGoscia && !wpisGoscia.czekaNaAkceptacje) {
                    status = wpisGoscia.naRezerwie ? rezerwa(pozycjaGosciaNaRezerwie) : grasz;
                  } else if (user && !myPendingRequest && amIReserve) status = rezerwa(myReservePosition);
                  else if (myMaybe) {
                    // Amber, like the „Obserwuj" button in the join bar.
                    status = (
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-accent-500/50 px-3 py-1.5 text-[13px] font-semibold text-accent-500" data-status-meczu>
                        <Eye className="h-3.5 w-3.5" strokeWidth={2.25} /> Obserwujesz
                      </span>
                    );
                  }
                }
                // Before kick-off the price; after it, where the money stands
                // (what the row under the squad used to say).
                const zolta = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-accent-500/15 px-3 py-1.5 text-[13px] font-semibold text-accent-400';
                let pieniadze: React.ReactNode = (
                  <span className={obrys}>
                    <Banknote className="h-3.5 w-3.5 text-primary-300" strokeWidth={2.25} />
                    {costPln
                      ? `${costPln} / os.`
                      : 'Za darmo'}
                  </span>
                );
                if (eventStarted && event.costGrosze > 0) {
                  if (isOwner || canManagePayments) {
                    const nieZaplacili = placacy.filter((p) => !p.hasPaid).length;
                    pieniadze = nieZaplacili === 0
                      ? <span className={obrys}><Check className="h-3.5 w-3.5 text-primary-300" strokeWidth={2.5} /> Rozliczono</span>
                      : <span className={zolta}><Banknote className="h-3.5 w-3.5" strokeWidth={2.25} /> {withCount(nieZaplacili, 'osoba nie zapłaciła', 'osoby nie zapłaciły', 'osób nie zapłaciło')}</span>;
                  } else if (myConfirmed && !myConfirmed.isReserve) {
                    pieniadze = myConfirmed.hasPaid
                      ? <span className={obrys}><Check className="h-3.5 w-3.5 text-primary-300" strokeWidth={2.5} /> Zapłacono</span>
                      : <span className={zolta}><Clock className="h-3.5 w-3.5" strokeWidth={2.25} /> Zapłać</span>;
                  } else {
                    pieniadze = null;
                  }
                }
                // „Wymaga akceptacji": not for someone who sees the card that
                // explains it right below (stranger before asking).
                const kartaAkceptacji = !isCancelled && !eventStarted && event.requireApproval && !myConfirmed
                  && !mojTokenGoscia && !isOrganizer && !myPendingRequest;
                return (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5" data-pigulki-meczu>
                    {status}
                    {(() => {
                      const tresc = event.visibility === 'public'
                        ? <><Globe className="h-3.5 w-3.5 text-primary-300" strokeWidth={2.25} /> Publiczny</>
                        : <><Lock className="h-3.5 w-3.5 text-primary-300" strokeWidth={2.25} /> Prywatny</>;
                      // The organiser changes visibility right here (the
                      // duplicate pill under the squad, which did it before,
                      // is gone since 2026-12-21).
                      return (isOrganizer || canEditDelegate) ? (
                        <button type="button" onClick={() => setVisOpen(true)} disabled={busy} className={`${obrys} transition hover:border-slate-500 disabled:opacity-50`}>
                          {tresc}
                          <Pencil className="h-3 w-3 opacity-60" strokeWidth={2.25} />
                        </button>
                      ) : <span className={obrys}>{tresc}</span>;
                    })()}
                    {pieniadze}
                    {!eventStarted && event.requireApproval && !kartaAkceptacji && (
                      <span className={niebieska}>
                        <UserPlus className="h-3.5 w-3.5" strokeWidth={2.25} /> Wymaga akceptacji
                      </span>
                    )}
                    {/* Crew: the organiser picks it here, others get a link. */}
                    {canManageEvent ? (
                      <button type="button" onClick={() => setGroupPickerOpen(true)} disabled={busy} className={`${obrys} transition hover:border-slate-500 disabled:opacity-50`}>
                        <Users className="h-3.5 w-3.5 text-primary-300" strokeWidth={2.25} /> {groupInfo ? groupInfo.name : 'Dodaj do ekipy'}
                        <Pencil className="h-3 w-3 opacity-60" strokeWidth={2.25} />
                      </button>
                    ) : groupInfo && (
                      <Link href={`/grupy/${groupInfo.id}`} className={`${obrys} transition hover:border-slate-500`}>
                        <Users className="h-3.5 w-3.5 text-primary-300" strokeWidth={2.25} /> {groupInfo.name}
                      </Link>
                    )}
                    {!eventStarted && costPln && event.sportsCardDiscountGrosze != null && (
                      <span className="text-xs text-slate-400">z kartą sportową taniej</span>
                    )}
                  </div>
                );
              })()}
              {/* One status line instead of the big "Grasz" card (2026-12-07):
                  the card pushed the counter below the fold and said the same
                  thing as the dots. Organiser and player are two facts, so an
                  organiser who also plays sees both. */}
              {!isCancelled && !eventStarted && (() => {
                const graMiejsce = myConfirmed && !myConfirmed.isReserve && !myConfirmed.pendingApproval
                  ? regulars.findIndex((p) => p.id === myConfirmed.id) + 1 : 0;
                // Short states (playing, reserve, organiser) are pills and the
                // amber line above since 2026-12-21; only cards are left here.
                if (graMiejsce > 0) return null;
                // Lovable audit A2: the offer of a freed spot is THE thing to do on
                // this page, so it sits at the top. It used to be under the squad,
                // hidden behind the bottom bar, with a second "Przyjmij" in the bar
                // leading to another page.
                if (terminOfertyTeraz || ofertaKontaAktywna) {
                  return (
                    <div className="mt-3 rounded-2xl border-2 border-green-300 bg-green-50 p-4" data-status-meczu data-oferta-miejsca>
                      <p className="text-sm font-bold text-green-900">Zwolniło się miejsce, jesteś następny!</p>
                      <p className="mt-0.5 text-xs text-green-800">
                        {terminOfertyTeraz
                          ? <>Masz czas <span className="font-semibold">{krotkiTermin(terminOfertyTeraz)}</span>. Później miejsce przejdzie do kolejnej osoby, a Ty wrócisz na koniec kolejki.</>
                          : <>Potwierdź, żeby wejść do składu.</>}
                      </p>
                      <div className="mt-3 flex gap-2">
                        <button
                          onClick={handleAcceptClaim}
                          disabled={busy}
                          className="flex-1 rounded-xl bg-accent-500 px-3 py-2.5 text-sm font-bold text-[#1a1205] transition hover:bg-accent-400 disabled:opacity-50"
                        >
                          Wchodzę
                        </button>
                        <button
                          onClick={handleDeclineClaim}
                          disabled={busy}
                          className="rounded-xl border border-green-300 px-3 py-2.5 text-sm font-medium text-green-800 transition hover:bg-green-100 disabled:opacity-50"
                        >
                          Odpuszczam
                        </button>
                      </div>
                    </div>
                  );
                }
                // Lovable audit A1: a guest without an account saw the page as a
                // stranger would; now the same three states as a player with one.
                if (!user && zapisGosciaZniknal && !mojTokenGoscia) {
                  return (
                    <div className="mt-3 rounded-2xl border border-slate-600 bg-slate-800 px-4 py-3.5" data-status-meczu data-zapis-zniknal>
                      <div className="flex items-start gap-3">
                        <Info className="mt-0.5 h-5 w-5 shrink-0 text-slate-300" strokeWidth={2.25} />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-white">Nie ma Cię już na liście</p>
                          <p className="mt-0.5 text-xs leading-snug text-slate-300">
                            Organizator nie przyjął prośby albo usunął zapis. Jeśli to pomyłka, napisz do niego albo zapisz się jeszcze raz.
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                }
                if (!user && mojTokenGoscia && wpisGoscia) {
                  if (wpisGoscia.czekaNaAkceptacje) {
                    return (
                      <div className="mt-3 rounded-2xl border border-blue-400/40 bg-blue-500/10 px-4 py-3.5" data-status-meczu>
                        <div className="flex items-center gap-3">
                          <Clock className="h-5 w-5 shrink-0 text-blue-300" strokeWidth={2.25} />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-white">Oczekujesz na akceptację</p>
                            <p className="mt-0.5 text-xs leading-snug text-slate-300">
                              Gdy organizator zatwierdzi prośbę, napiszemy na e-mail. Stan widać też tutaj.
                            </p>
                          </div>
                          <Link
                            href={`/gracz/przejmij/${mojTokenGoscia}`}
                            className="shrink-0 rounded-xl border border-slate-500 px-3 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-white/10"
                          >
                            Anuluj
                          </Link>
                        </div>
                      </div>
                    );
                  }
                  return null;
                }
                if (myPendingRequest) {
                  // One card at the top instead of a pill plus a second box
                  // under the squad (2026-12-08). Blue = "waiting for a
                  // decision" across the app; text kept light on the dark card.
                  return (
                    <div className="mt-3 rounded-2xl border border-blue-400/40 bg-blue-500/10 px-4 py-3.5" data-status-meczu>
                      <div className="flex items-center gap-3">
                        <Clock className="h-5 w-5 shrink-0 text-blue-300" strokeWidth={2.25} />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-white">Oczekujesz na akceptację</p>
                          {/* „Skąd będę wiedział, że zaakceptował?" — bez tego zdania
                              jedyną odpowiedzią było wchodzenie i sprawdzanie. */}
                          <p className="mt-0.5 text-xs leading-snug text-slate-300">
                            Gdy organizator zatwierdzi prośbę, dostaniesz
                            powiadomienie w Bojo.
                          </p>
                        </div>
                        <button
                          onClick={() => handleReject(myPendingRequest.id, true)}
                          disabled={busy}
                          className="shrink-0 rounded-xl border border-slate-500 px-3 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-white/10 disabled:opacity-50"
                        >
                          Anuluj
                        </button>
                      </div>
                    </div>
                  );
                }
                if (amIReserve || isOrganizer) return null;
                // Lovable audit A4: before joining, say that this is a request,
                // not a seat. Blue = "needs approval" across the app. Not for a
                // guest who already has an entry here (the bottom bar covers it).
                if (event.requireApproval && !myConfirmed && !mojTokenGoscia) {
                  return (
                    <div className="mt-3 rounded-2xl border border-blue-400/40 bg-blue-500/10 px-4 py-3" data-status-meczu>
                      <p className="text-sm font-semibold text-white">Wymaga akceptacji</p>
                      <p className="mt-0.5 text-xs leading-snug text-slate-300">
                        Organizator przyjmuje każdego ręcznie. Wysyłasz prośbę, a miejsce dostajesz po zatwierdzeniu.
                      </p>
                    </div>
                  );
                }
                return null;
              })()}
              {/* ── CANCELLED BANNER ── */}
        {isCancelled && (
          <div className="mt-4 flex items-center gap-3 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
            <AlertTriangle className="w-5 h-5 text-red-500 shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-red-700">Mecz odwołany</p>
              <p className="text-xs text-red-500">Ten mecz został odwołany przez organizatora.</p>
              {/* Ta sama notatka, co w powiadomieniach (`142`) — kto trafił na
                  stronę bez dzwonka/maila (np. z linku wysłanego wcześniej),
                  ma ją zobaczyć tu, a nie dopiero po zapytaniu organizatora. */}
              {event.notatkaOdwolania && (
                <p className="mt-1 text-xs text-red-600 whitespace-pre-line">{event.notatkaOdwolania}</p>
              )}
            </div>
            {canManageEvent && (
              <Button variant="outline" size="sm" onClick={handleRestore} disabled={busy}
                className="shrink-0 border-red-200 text-red-600 hover:bg-red-50">
                <RotateCcw className="w-3.5 h-3.5" /> Przywróć
              </Button>
            )}
          </div>
        )}

        {/* ── MECZ GOTOWY — pierwsza minuta po publikacji ──
            Kreator kończył się przekierowaniem na tę stronę i niczym więcej:
            organizator lądował na widoku identycznym z tym, który widzi każdy
            inny, i sam musiał znaleźć, co dalej. A cała obietnica produktu
            brzmi „stwórz grę i wyślij znajomym jeden link" — to jest ten moment.

            Układ mobile-first: główna akcja pełnej szerokości, dwie poboczne
            w siatce 2×1, która mieści się już na 320 px. */}
        {tab !== 'rozmowa' && swiezoUtworzony && isOwner && !isCancelled && (
          <div className="mt-4 rounded-2xl border border-primary-200 bg-primary-50 p-4 dark:border-primary-800 dark:bg-primary-950">
            <div className="flex items-start gap-2">
              <p className="min-w-0 flex-1 font-semibold text-ink">Mecz gotowy</p>
              <button
                type="button"
                onClick={() => setSwiezoUtworzony(false)}
                aria-label="Ukryj"
                className="-mr-1 -mt-1 shrink-0 rounded-lg p-1 text-slate-500 transition hover:bg-white/60"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {/* 5A (2026-12-06): a new organiser sees the message the way
                friends will get it, can fix the wording, and sends it in one
                tap. The card under the text stands for the link preview the
                chat app builds from the page. */}
            <label htmlFor="tekst-zaproszenia" className="mt-2 block text-xs font-semibold text-slate-600 dark:text-slate-400">
              Tak zobaczą to znajomi
            </label>
            <textarea
              id="tekst-zaproszenia"
              rows={5}
              value={tekstZaproszenia ?? tekstZaproszeniaDomyslny}
              onChange={(e) => setTekstZaproszenia(e.target.value)}
              // As tall as the text (Lovable 21.12, 3.3): with five fixed rows
              // the line with places and price was cut off, so the organiser
              // did not see the whole message they were sending. An inline
              // ref runs on every render, so the height follows each edit.
              ref={(el) => {
                if (!el) return;
                el.style.height = 'auto';
                el.style.height = `${el.scrollHeight + 2}px`;
              }}
              className="mt-1.5 w-full resize-none overflow-hidden rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-[15px] leading-snug text-ink focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-800"
              data-podglad-zaproszenia
            />
            <div className="mt-1.5 flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-800" aria-hidden="true">
              <LogoIcon size={36} className="shrink-0 rounded-[8px]" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-ink">{eventDisplayTitle(event)}</span>
                <span className="block truncate text-xs text-slate-500 dark:text-slate-400">bojo.pl</span>
              </span>
            </div>
            <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
              <Button size="lg" variant="accent" className="w-full" onClick={wyslijZaproszenieZPodgladu}>
                <Share2 className="h-4 w-4" strokeWidth={2.25} /> Wyślij na grupę
              </Button>
              <Button size="lg" variant="secondary" onClick={kopiujZaproszenieZPodgladu}>
                Kopiuj
              </Button>
            </div>

            {/* Jedno zdanie zamiast dawnych dwóch (widoczność + przypomnienie)
                — zgłoszone wprost: ta karta, "Zaproś z grupy" przy liczniku
                miejsc i sekcja „Zaproś" niżej mówiły to samo trzy
                razy. "Kopiuj link" i "Zaproś z grupy" zostają wyłącznie w tych
                dwóch stałych miejscach, nie powtarzają się tutaj.

                Zdanie było STAŁE i obiecywało coś, co bywa nieprawdą (F-3,
                docs/faza1-organizator-plan.md): `wyslij_przypomnienia()` łapie
                wyłącznie mecze na JUTRO, więc mecz założony po 18:00 dzień
                przed terminem albo w dniu meczu nie dostaje ŻADNEGO automatu.
                Liczone tą samą funkcją co karta „Co Bojo zrobi za Ciebie". */}
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
              {(() => {
                const pozycja = harmonogramMeczu(event, participants)
                  .find((p) => p.klucz === 'przypomnienie' || p.klucz === 'przypomnienie_za_pozno');
                return pozycja?.klucz === 'przypomnienie'
                  ? `Przypomnienie pójdzie do składu automatycznie, ok. ${godzinaPolska(pozycja.kiedy)}. Ty wyślij tylko link.`
                  : 'Mecz jest za wcześnie na automatyczne przypomnienie: wyślij link teraz.';
              })()}
            </p>

            {/* F-5: „Powtórz mecz” zaprosiło poprzedni skład — organizator ma
                widzieć, że to się stało, dokładnie w tej samej chwili, w której
                widzi panel „Mecz gotowy”. */}
            {zaproszonoLiczba > 0 && (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                <UserPlus className="h-3.5 w-3.5 shrink-0" strokeWidth={2.25} />
                Zaproszono {withCount(zaproszonoLiczba, 'osobę', 'osoby', 'osób')} z poprzedniego składu.
              </p>
            )}
          </div>
        )}

        {/* ── BRAKUJE N (Lovable review 21.12, P3; earlier audit B4) ──
            One card, high on the page, with the number, a ready message and
            one amber action. Until 2026-12-21 it showed only in the last 72
            hours; a match published weeks ahead got a small tile at the very
            bottom with "Zmień na publiczny" as the only help, while the thing
            that works is a message to the group with the gap in it. The
            public list is the second step, with the same confirmation. */}
        {pokazBrakujacych && (
          <div className="mt-4 rounded-2xl border border-slate-700 bg-slate-800 p-4" data-brakuje-do-kompletu>
            <div className="flex items-start justify-between gap-3">
              <p className="font-display text-[28px] font-extrabold leading-none text-accent-500">
                Brakuje {freeSpots}
              </p>
              <p className="shrink-0 text-right text-xs text-slate-400">
                {takenSpots} z {event.maxPlayers}{zaCzas ? <><br />{zaCzas}</> : null}
              </p>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-900" aria-hidden>
              <div className="h-full rounded-full bg-primary-500" style={{ width: `${Math.min(100, Math.round((takenSpots / Math.max(1, event.maxPlayers)) * 100))}%` }} />
            </div>
            <p className="mt-3 whitespace-pre-line rounded-xl bg-slate-900 px-3 py-2.5 text-sm leading-relaxed text-slate-200" data-tekst-brakujacych>
              {tekstBrakujacychMeczu}
            </p>
            <button
              type="button"
              onClick={wyslijBrakujacych}
              className="mt-3 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-accent-500 text-[15px] font-bold text-[#1a1205] transition hover:bg-accent-400 active:scale-[0.98]"
            >
              <Share2 className="h-4 w-4" /> Wyślij na grupę
            </button>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={kopiujBrakujacych}
                className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-600 px-2 text-sm font-semibold text-slate-200 transition hover:bg-white/5"
              >
                {skopiowanoBrakujacych ? <><Check className="h-4 w-4 text-green-500" /> Skopiowano</> : <><Copy className="h-4 w-4" /> Kopiuj tekst</>}
              </button>
              {user ? (
                <button
                  type="button"
                  onClick={() => setInviteOpen(true)}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-600 px-2 text-sm font-semibold text-slate-200 transition hover:bg-white/5"
                >
                  <UserPlus className="h-4 w-4 shrink-0" /> {groupInfo ? 'Zaproś z ekipy' : 'Zaproś imiennie'}
                </button>
              ) : <span />}
            </div>
            <div className="mt-2 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setQrBrakujacych(true)}
                className="flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-600 px-3 text-left text-sm font-semibold text-slate-200 transition hover:bg-white/5"
              >
                <QrCode className="h-4 w-4 shrink-0" /> Pokaż kod QR na boisku
              </button>
                {user && (zaproszeniPoprzedni !== null || (poprzedni && poprzedni.userIds.length > 0)) && (
                  <button
                    type="button"
                    data-zapros-poprzedni-sklad
                    disabled={zapraszamPoprzednich || zaproszeniPoprzedni !== null}
                    onClick={async () => {
                      if (!poprzedni) return;
                      setZapraszamPoprzednich(true);
                      try {
                        const n = await invitePlayers(event.id, poprzedni.userIds, { invitedBy: user.id, groupId: event.groupId });
                        setZaproszeniPoprzedni(n);
                        toast(n > 0 ? `Zaproszono ${withCount(n, 'osobę', 'osoby', 'osób')} z poprzedniego meczu` : 'Wszyscy z poprzedniego meczu są już zaproszeni');
                      } catch (e) {
                        toast(e instanceof Error ? e.message : 'Nie udało się wysłać zaproszeń', 'error');
                      } finally {
                        setZapraszamPoprzednich(false);
                      }
                    }}
                    className="flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-600 px-3 text-left text-sm font-semibold text-slate-200 transition hover:bg-white/5 disabled:opacity-60"
                  >
                    {zapraszamPoprzednich
                      ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                      : zaproszeniPoprzedni !== null ? <Check className="h-4 w-4 shrink-0 text-green-500" /> : <History className="h-4 w-4 shrink-0" />}
                    {zaproszeniPoprzedni !== null
                      ? `Zaproszono skład z poprzedniego meczu (${zaproszeniPoprzedni})`
                      : `Zaproś skład z poprzedniego meczu (${withCount(poprzedni?.userIds.length ?? 0, 'osoba', 'osoby', 'osób')})`}
                  </button>
                )}
            </div>
            {qrBrakujacych && (
              <OknoKoduQr
                tytul="Kod QR meczu"
                opis="Pokaż ekran telefonu: po zeskanowaniu otworzy się ten mecz."
                link={eventUrl(adresMeczu, window.location.origin)}
                onZamknij={() => setQrBrakujacych(false)}
              />
            )}
            {event.visibility === 'private' && (
              <div className="mt-4 border-t border-slate-700 pt-3" data-otworz-dla-okolicy>
                <p className="text-sm font-semibold text-white">Znajomi nie wystarczą?</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Pokaż mecz graczom z okolicy na publicznej liście. Graczy szukających meczu dopiero przybywa, więc najpewniej zbierzesz skład linkiem. Da się cofnąć.
                </p>
                <button
                  type="button"
                  onClick={handleOtworzDlaOkolicy}
                  disabled={busy}
                  className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-600 text-sm font-semibold text-slate-200 transition hover:bg-white/5 disabled:opacity-50"
                >
                  <Globe className="h-4 w-4" /> Zmień na publiczny
                </button>
              </div>
            )}
          </div>
        )}

              <div className="mt-4">
            <div data-licznik-meczu className="rounded-[20px] border border-slate-700 bg-slate-800 p-[18px] md:p-8">
              {/* Scoreboard (direction A, 2026-12-04): the headcount is the one
                  number a player opens this page for, so it gets the display
                  face at full size, price on the right, then one slot per place.
                  Same data as before, only the presentation. */}
              {/* Smaller since 2026-12-13 (owner: "the fraction must fit
                  better, the circles take half the screen"): 96 px digits plus
                  a 10-column grid of 31 px circles ate ~230 px of a phone. */}
              {/* L1 (owner, 2026-12-21): slots NEXT TO the fraction, not
                  under it, so the card is half as tall. Price moved to the
                  pill row in the header. */}
              <div className="flex items-center gap-4">
              <div className="flex shrink-0 items-baseline gap-1.5 font-display tabular-nums">
                <span className={`text-[48px] font-extrabold leading-[0.85] tracking-[-0.04em] ${
                  isFull ? 'text-blue-300' : 'text-accent-500'
                }`}>{takenSpots}</span>
                {/* A real space between the numbers: the counter must read as
                    "2 / 10" as text too (screen readers, the scenario helper
                    `otworzMecz`), not "2/ 10" glued by flex gap. */}
                {' '}
                <span className="text-xl font-semibold leading-none text-[#4f7a62]">/ {event.maxPlayers}</span>
              </div>
              {event.maxPlayers > 0 && event.maxPlayers <= 30 && (
                <div
                  className="ml-auto grid min-w-0 flex-1 justify-end gap-1"
                  // 24 px circles, rows balanced: 14 places draw as 7 + 7
                  // instead of 10 + 4, and a 3-spot match no longer stretches
                  // three circles across the card (2026-12-07). See
                  // `kolumnySlotow` for the per-row limit.
                  style={{ gridTemplateColumns: `repeat(${kolumnySlotow(event.maxPlayers)}, minmax(0, 1.375rem))` }}
                  aria-hidden="true"
                >
                  {Array.from({ length: event.maxPlayers }, (_, i) => {
                    const p = regulars[i];
                    // Goalkeeper places carry a glove (owner, 2026-12-08): the
                    // free ones at the end of the row when places are split.
                    const pustychPrzedBramka = event.maxPlayers - regulars.length - (gkEnabled && wolne.rozdzielone ? wolne.bramkarze : 0);
                    if (!p) {
                      const dlaBramkarza = i - regulars.length >= pustychPrzedBramka;
                      return (
                        <span key={i} className={`flex aspect-square items-center justify-center rounded-full border-[1.5px] border-dashed text-[10px] leading-none ${isCancelled ? 'border-slate-600' : 'border-accent-500/80'}`}>
                          {dlaBramkarza ? <IkonaRekawicy className="h-3 w-3 text-accent-500" /> : null}
                        </span>
                      );
                    }
                    // Letters only: a guest "Szymon (gość Marka)" drew "S(".
                    const ini = ((p.name || '?').split(/\s+/).filter((w) => /^[a-zA-ZÀ-ž]/.test(w)).map((w) => w[0]).join('').slice(0, 2) || '?').toUpperCase();
                    return (
                      <span key={i} className="relative flex aspect-square items-center justify-center rounded-full bg-primary-700 text-[9px] font-bold text-white">
                        {ini}
                        {gkEnabled && p.isGoalkeeper && <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-slate-900"><IkonaRekawicy className="h-3 w-3 text-accent-500" /></span>}
                      </span>
                    );
                  })}
                </div>
              )}
              </div>

              {/* Kolor paska i komplet = NIEBIESKI, nie czerwony — tak jak
                  wszędzie indziej w apce (`lib/komplet.ts`, decyzja właściciela
                  z 2026-08-19: czerwień znaczy „coś poszło źle", a komplet jest
                  stanem, o który się gra, nie awarią). Ta strona była JEDYNYM
                  miejscem, które tego nie stosowało — `#ef4444` malowało pasek
                  na czerwono dokładnie w chwili, gdy organizator osiągnął cel. */}
              <div className={`mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-700 ${event.maxPlayers > 0 && event.maxPlayers <= 30 ? 'hidden' : ''}`}>
                <div
                  className={`h-full rounded-full transition-all ${
                    isFull ? PASEK_KOMPLET : takenSpots / event.maxPlayers >= 0.8 ? 'bg-amber-400' : 'bg-primary-600'
                  }`}
                  style={{ width: `${Math.min(100, Math.round((takenSpots / event.maxPlayers) * 100))}%` }}
                />
              </div>

              {/* Bursztyn dopiero, gdy zostaje NAPRAWDĘ mało miejsc (≤2) — od
                  2026-08-30. Wcześniej tekst był bursztynowy niezależnie od
                  liczby: „Zostało 11 wolnych miejsc" wyglądało tak samo pilnie
                  jak „Zostało 1 miejsce", choć bursztyn w tej apce znaczy
                  pilność („Zapłać", „nie zapłacili"). Zgłoszone wprost z sesji
                  QA. Komplet dostaje kolor „komplet" (niebieski), nie bursztyn —
                  to inny stan, nie ostrzeżenie. */}
              {/* X-11: „wolne miejsca"/„Komplet" nie ma znaczenia dla meczu,
                  który się nie odbędzie — baner „Mecz odwołany" stoi tuż nad
                  tym licznikiem i to on odpowiada na pytanie „co z tym meczem".
                  Sama liczba (3/4) i pasek wyżej zostają — to fakt o składzie,
                  nie zapowiedź wolnych miejsc. */}
              {/* Only when it says more than the dots above: full, nearly full or
                  a queue (2026-12-07). "Zostało 8 wolnych miejsc" under 2 / 10
                  and eight empty circles was the same number a third time. */}
              {/* Review 2026-12-20 (C): closed sign-ups win over "full" and the
                  reserve pitch, the same order as the cards (`stanZapisow.ts`).
                  Before, a full and closed match said "Komplet: dołącz do
                  rezerwy" right above "Zapisy zamknięte, nikt nowy już nie
                  dołączy", two answers to "can I join". */}
              {!isCancelled && event.zapisyZamkniete && (
              <p className="mt-3 text-sm font-bold text-zinc-300" data-licznik-zamkniete>
                {NAPIS_ZAPISY_ZAMKNIETE}
                {reserves.length > 0 && (
                  <span className="font-normal text-slate-400"> · Rezerwa: {withCount(reserves.length, 'osoba', 'osoby', 'osób')} w kolejce</span>
                )}
              </p>
              )}
              {!isCancelled && !event.zapisyZamkniete && !tylkoBramkarze && (isFull || freeSpots <= 2 || reserves.length > 0) && (
              <p className={`mt-3 text-sm font-bold ${
                isFull ? 'text-blue-300' : freeSpots <= 2 ? 'text-accent-500' : 'text-slate-300'
              }`}>
                {isFull
                  // Miejsce trzymane dla oferty NIE JEST kompletem w zwykłym
                  // sensie — jest chwilowo obsadzone, do konkretnego terminu, nie
                  // na zawsze. „Komplet" tu obiecywałby coś stałego, choć miejsce
                  // za chwilę może wrócić do kolejki (X-4).
                  ? (oferty.length > 0
                      ? `${withCount(oferty.length, 'miejsce czeka', 'miejsca czekają', 'miejsc czeka')} na osobę z rezerwy${
                          najblizszaOfertaTermin ? ` (do ${format(najblizszaOfertaTermin, 'HH:mm', { locale: pl })})` : ''
                        }`
                      // Only pitch the reserve list to someone who could actually act on
                      // it — a player already signed up (squad, reserve, pending or
                      // observing) is told the match is full, not invited to join again.
                      // Po starcie meczu dołączenie do rezerwy jest już bez sensu
                      // (`joinBarVisible` niżej z tego samego powodu chowa cały pasek
                      // zapisu) — sam napis wtedy też nie zaprasza do rezerwy.
                      : (amIInvolved || eventStarted ? 'Komplet' : 'Komplet: dołącz do rezerwy'))
                  : `Zostało ${withCount(freeSpots, 'wolne miejsce', 'wolne miejsca', 'wolnych miejsc')}`}
                {reserves.length > 0 && (
                  <span className="font-normal text-slate-400"> · Rezerwa: {withCount(reserves.length, 'osoba', 'osoby', 'osób')} w kolejce</span>
                )}
              </p>
              )}

              {/* Rozbicie na role. Sam licznik zbiorczy kłamał przez przemilczenie:
                  „zostały 2 wolne miejsca" przy komplecie w polu znaczyło
                  „2 miejsca dla bramkarzy", a zawodnik z pola i tak lądował na
                  rezerwie — dowiadując się o tym dopiero po zapisaniu się. */}
              {!isCancelled && !event.zapisyZamkniete && gkEnabled && !isFull && (
                tylkoBramkarze ? (
                  // The case that used to fool a field player: free spots exist,
                  // but none of them is theirs.
                  <p className="mt-3 text-sm font-bold text-accent-500">
                    Wolne tylko {withCount(wolne.bramkarze, 'miejsce dla bramkarza', 'miejsca dla bramkarzy', 'miejsc dla bramkarzy')}
                  </p>
                ) :
                <p className="mt-1 text-xs text-slate-400">
                  {wolne.rozdzielone
                    ? <>
                        {wolne.pole > 0 ? `${wolne.pole} w polu` : 'pole: komplet'}
                        {' · '}
                        {wolne.bramkarze > 0
                          ? `${wolne.bramkarze} dla ${wolne.bramkarze === 1 ? 'bramkarza' : 'bramkarzy'}`
                          : 'bramkarze: komplet'}
                      </>
                    // Wspólna pula — miejsca nie są podzielone, więc licznik nie
                    // może ich rozdzielać. Jedyne ograniczenie to sufit bramkarzy.
                    : wolne.bramkarze > 0
                      ? `dla wszystkich ról, w tym do ${wolne.bramkarze} dla ${wolne.bramkarze === 1 ? 'bramkarza' : 'bramkarzy'}`
                      : 'bramkarze: komplet, miejsca tylko w polu'}
                </p>
              )}
            </div>
              </div>
            </div>
          )}
        </div>

        <div className={`${rozmowaPelnoekranowa ? '' : 'sticky top-0 z-[1010]'} bg-canvas pb-2`}>
          {/* Zakładki — analogicznie do /grupy/[id], dostosowane do pojedynczego
              meczu: Skład to lista uczestników i zapisy (dawne "Info"), Rozmowa
              zastępuje dawne komentarze (EventComments) tym samym mechanizmem
              czatu co w ekipie, Wynik to drużyny i wpisany rezultat, Rozliczenia
              to podział kosztów, Ustawienia to panel organizatora. Alerty
              o statusie meczu (odwołany, świeżo opublikowany), podstawowe dane
              meczu i sticky pasek dołączenia są uniwersalne — widoczne na każdej
              zakładce oprócz Rozmowy. `scrollbar-hide`: przewijanie zakładek
              w bok nie ma pokazywać poziomego paska przewijania. */}
          <div className="px-4 pt-1">
            <div className="scrollbar-hide flex gap-1.5 overflow-x-auto rounded-[14px] bg-slate-800 p-1">
              {/* „Ustawienia" to panel organizatora (treść niżej i tak
                  wymaga `canManageEvent`) — sam przycisk zakładki musi
                  zniknąć razem z nią, inaczej ktoś bez żadnej roli w meczu
                  widzi zakładkę, która po kliknięciu jest pusta. Zgłoszone
                  wprost, ten sam wyciek co w `/grupy/[id]` (patrz commit
                  o zerowaniu `permissions`). */}
              {zakladkiPaska.map(([t, label]) => (
                <button
                  key={t}
                  onClick={() => goToTab(t)}
                  className={`flex min-h-10 flex-1 items-center justify-center whitespace-nowrap rounded-[10px] px-3 text-sm transition-colors ${
                    tab === t
                      ? 'bg-primary-700 font-bold text-white'
                      : 'font-semibold text-slate-200 hover:text-white'
                  }`}
                >
                  {label}
                  {/* Różowy = zawsze wiadomości w tej apce (patrz AGENTS.md,
                      Konwencje). Własne komentarze nigdy nie liczą się jako
                      nieprzeczytane. */}
                  {t === 'rozmowa' && nieprzeczytaneRozmowa > 0 && (
                    <span className="ml-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent-500 px-1.5 text-[11px] font-extrabold text-[#1a1205]">{nieprzeczytaneRozmowa}</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Uniwersalne — widoczne na każdej zakładce, bo to podstawowy status
            meczu, nie treść żadnej konkretnej sekcji. */}

        {/* ── ZAPISY ZAMKNIĘTE ──
            SZARY, nie niebieski i nie czerwony, i to nie jest obojętność przy
            wyborze koloru. Czerwień znaczy w tej aplikacji „coś poszło źle" —
            a tu nic się nie zepsuło. Niebieski jest zajęty przez „wymaga
            akceptacji" i „komplet" (`lib/komplet.ts`, AGENTS.md), a zamknięte
            zapisy to ani jedno, ani drugie: mecz nie musi być pełny, żeby
            organizator powiedział „gramy w tym składzie". Szarość nie niesie
            w tej aplikacji żadnego zarezerwowanego znaczenia i dlatego jest
            tutaj właściwa.

            Baner widzą WSZYSCY, nie tylko niezapisani. Uczestnik też musi to
            wiedzieć — inaczej wyśle koledze link do meczu, do którego kolega
            nie wejdzie. */}
        {tab !== 'rozmowa' && !isCancelled && event.zapisyZamkniete && (
          <div className="mx-3 flex items-center gap-3 bg-slate-100 border border-slate-200 rounded-xl px-4 py-3">
            <Lock className="w-5 h-5 text-slate-500 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-700">Zapisy zamknięte</p>
              <p className="text-xs text-slate-500">
                Organizator gra w tym składzie. Mecz się odbywa, nikt nowy już nie dołączy.
              </p>
            </div>
            {canManageEvent && (
              <Button variant="outline" size="sm" onClick={handleToggleZapisy} disabled={busy}
                className="shrink-0">
                <Unlock className="w-3.5 h-3.5" /> Otwórz
              </Button>
            )}
          </div>
        )}

        {/* ── PO MECZU — zadania organizatora w jednym miejscu ──
            `resultsAvailable` = start meczu + 30 min, ten sam próg, który
            już odsłania formularz wyniku niżej — przed nim nic nie jest
            jeszcze "po meczu". */}
        {tab === 'sklad' && (isOwner || canManageSquad || canManagePayments) && resultsAvailable && !isCancelled && (
          <PoMeczuCard
            maPlatnosc={event.costGrosze > 0}
            liczbaNieoplaconych={placacy.filter((p) => !p.hasPaid).length}
            liczbaWSkladzie={placacy.length}
            onWyslijRozliczenie={handleWyslijRozliczenie}
            onWszyscyOddali={handleWszyscyOddali}
            busy={busy}
            trackResults={event.trackResults}
            wynikWpisany={matchResult != null}
            onWpiszWynik={() => goToTab('wynik')}
            liczbaGosciDoZaproszenia={niePrzejeciGoscie.length}
            onZaprosGoscia={handleZaprosGosciaPoMeczu}
            onOznaczNieobecnych={(isOwner || canManageSquad) ? handleOpenNieobecni : undefined}
            onPowtorzMecz={handleOpenRepeat}
          />
        )}

        {/* ── DAWNY „HEADER: meta" — BLOK ZNIKNĄŁ, 2026-09-13 ──
            Stały tu kolejno: „Udostępnij"/„Kopiuj", opis meczu i rząd pigułek.
            Wszystkie trzy zeszły niżej, każde z własnego powodu, i nic tu po
            nich nie zostało — stąd brak pustego kontenera.

            1. „Udostępnij"/„Kopiuj" → karta „Wyślij link znajomym", gdzie mają
            nagłówek i zdanie tłumaczące, po co to klikać. Dwa wejścia do tej
            samej akcji kosztowały pół ekranu nad licznikiem miejsc.

            2. Opis meczu → karta „O meczu" pod składem. Ma do tysiąca znaków
            (`LIMIT_OPISU`), więc organizator, który opisał zasady akapitem,
            spychał termin, adres i „ile zostało miejsc" pod zgięcie ekranu.

            3. Pigułki → blok „CECHY MECZU" pod kartą „Kiedy i gdzie" (niżej).
            Rząd pigułek nad kartą wchodził na ekran przed terminem i adresem,
            czyli przed odpowiedzią na dwa pierwsze pytania zadawane przy meczu.

            Zasada wspólna dla całej trójki i dla warunku `tab === 'sklad'`
            w blokach niżej: szczegóły meczu mieszkają w „Składzie", a nad
            licznikiem miejsc stoi tylko to, po co się na tę stronę wchodzi. */}

        {tab === 'sklad' && (<>

        {/* ── PROŚBY O DOŁĄCZENIE — tylko organizator, gdy są oczekujące ── */}
        {/* NAD kartą „Kiedy i gdzie": to jedyne miejsce na tej stronie,
            które czeka na DECYZJĘ organizatora, a termin i adres są
            informacją, którą zna on na pamięć. Prośba schowana pod kartą
            z dojazdem wymagała przewinięcia, żeby w ogóle zobaczyć, że
            ktoś czeka na akceptację — zgłoszone wprost. Zasada ta sama,
            co przy plakietce na ikonie „Mecze": akcja do wykonania nie
            może zniknąć pod informacją. */}
        {/* Only with pending requests (owner, 2026-12-13: an empty card
            "clutters the view"). It used to stay with zero requests so the
            feature looked alive; the "Wymaga akceptacji" setting says that
            already, and a request arrives on the bell anyway. */}
        {tab === 'sklad' && (isOwner || canManageSquad) && event.requireApproval && pendingRequests.length > 0 && (
          <div className="px-4">
            <div className="rounded-2xl border border-blue-400/40 bg-slate-800 p-4">
              <div className="flex items-center gap-2 mb-3">
                <UserPlus className="w-4 h-4 text-blue-300" />
                <p className="text-sm font-semibold text-white">
                  Prośby o dołączenie
                  {pendingRequests.length > 0 && (
                    <span className="ml-1.5 rounded-full bg-blue-500 px-1.5 py-0.5 text-[11px] font-bold text-white">{pendingRequests.length}</span>
                  )}
                </p>
              </div>
              <ul className="space-y-2">
                {pendingRequests.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 rounded-xl bg-white px-3 py-2.5 border border-blue-100">
                    {p.avatarUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={p.avatarUrl} alt="" className="h-9 w-9 rounded-full object-cover shrink-0" />
                    ) : (
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-50 text-primary-700">
                        <UserPlus className="w-4 h-4" />
                      </span>
                    )}
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-medium text-ink truncate">{p.name}</span>
                      {p.isGoalkeeper && <span className="text-[11px] text-slate-500">Bramkarz 🧤</span>}
                      {/* Przy prośbie numer przydaje się najbardziej: można
                          zadzwonić, ZANIM się kogoś przyjmie. */}
                      {telefonySkladuMapa && <TelefonUczestnika telefon={telefonySkladuMapa[p.id]} potwierdzony={potwierdzoneNumery[p.id]} />}
                    </span>
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        onClick={() => handleApprove(p.id)}
                        disabled={busy}
                        className="inline-flex items-center gap-1 rounded-lg bg-primary-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-primary-800 active:scale-95 transition disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" /> Akceptuj
                      </button>
                      <button
                        onClick={() => handleReject(p.id)}
                        disabled={busy}
                        className="inline-flex items-center justify-center rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-red-50 hover:text-red-600 hover:border-red-200 active:scale-95 transition disabled:opacity-50"
                      >
                        Odrzuć
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* ── CZY GRAMY? ── odpowiada na to, co ekipy dziś liczą ręcznie na
            czacie: próg minimum, otwarcie dla okolicy gdy brakuje ludzi.
            Renderuje się tylko organizatorowi/delegatowi i tylko wtedy, gdy
            faktycznie ma coś do powiedzenia. */}
        {tab === 'sklad' && !eventStarted && (
          <div className="px-4">
            <CzyGramyPanel
              event={event}
              participants={participants}
              canManage={canManageSquad}
            />
          </div>
        )}

        {/* ── POWIADOMIENIA — propozycja, nie prośba na wejściu ──
            Pytamy tego, kto gra w tym meczu, ORAZ organizatora (migracja `169`,
            Z-2 — wcześniej `zaproponujPowiadomienia()` wołał wyłącznie zapis
            gracza, więc organizator nigdy nie widział tej zachęty), i tylko
            przed startem meczu: wtedy widać, po co to komu (wiadomość od
            ekipy, zwolnione miejsce, odwołanie — albo, dla organizatora,
            prośba o dołączenie i rozliczenie). Prośba na starcie aplikacji
            kończy się trwałym „Zablokuj", którego nie da się cofnąć ze strony.

            Pasek jest `fixed`, więc miejsce w drzewie nie ma znaczenia dla
            wyglądu — ale gate na zakładkę zostaje: w „Rozmowie" przykryłby
            pole pisania wiadomości, które też siedzi przy dolnej krawędzi. */}
        {tab === 'sklad' && (
          <ZachetaPush
            widoczna={!!user && (!!myParticipation || isOwner) && !eventStarted && !isCancelled}
            organizator={isOwner}
          />
        )}

        {/* Review 2026-12-20 (E): at 1280 px the organiser page was one narrow
            column with empty sides. From `lg:` the squad goes left and the
            match details right; the phone keeps the same order. */}
        <div className="space-y-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-start lg:gap-2 lg:space-y-0" data-uklad-meczu>
        <div className="min-w-0 space-y-4">
        {/* ── PLAYER COUNT BLOCK ── */}
        {/* id: kotwica dla karty "Po meczu" (PoMeczuCard, "Zaproś do Bojo").
            Też wyłącznie w „Składzie" — patrz komentarz przy nagłówku wyżej. */}
        {tab === 'sklad' && (
        <div id="sklad" className="px-4">
          <div className="mt-1">

            {/* „Zaproś z grupy" żył tu jako osobny, stały przycisk — usunięty
                2026-09-13 (zgłoszone wprost: to samo zaproszenie powtarzało
                się na tej stronie w trzech miejscach z osobnym opisem
                każdym razem). Jedyne miejsce dziś: sekcja „Zaproś"
                niżej (`ZaprosZnajomychPanel`, `onZaprosZGrupy`), razem
                z „Udostępnij"/„Kopiuj". */}

            {/* Avatar stack — tap to expand. Hidden when roster is open.
                Rezerwa też otwiera listę: przy pustym składzie i kimś w kolejce
                (np. mecz 1v1, do którego organizator zapisał się na rezerwę)
                nie było czego kliknąć, więc rezerwowi byli niewidoczni. */}
            {regulars.length === 0 && reserves.length > 0 && !rosterRozwiniety && (
              <button
                type="button"
                onClick={() => setRosterOpen(true)}
                className="mt-5 flex w-full items-center justify-center gap-1.5 text-sm text-slate-500"
              >
                Nikt nie ma jeszcze miejsca w składzie · {withCount(reserves.length, 'osoba', 'osoby', 'osób')} na rezerwie
                <ChevronDown className="h-4 w-4 text-slate-400" />
              </button>
            )}
            {regulars.length > 0 && !rosterRozwiniety && (
              <button
                type="button"
                onClick={() => setRosterOpen(true)}
                className="mt-5 flex w-full items-center justify-center gap-2"
              >
                <div className="flex">
                  {regulars.slice(0, 8).map((p, i) => (
                    p.avatarUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        key={p.id}
                        src={p.avatarUrl}
                        alt={p.name}
                        title={p.name}
                        className="h-8 w-8 rounded-full ring-2 ring-white object-cover"
                        style={{ marginLeft: i === 0 ? 0 : -8, zIndex: regulars.length - i }}
                      />
                    ) : (
                      <div
                        key={p.id}
                        title={p.name}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-100 text-[11px] font-bold text-primary-700 ring-2 ring-white"
                        style={{ marginLeft: i === 0 ? 0 : -8, zIndex: regulars.length - i }}
                      >
                        {initials(p.name)}
                      </div>
                    )
                  ))}
                  {regulars.length > 8 && (
                    <div
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold text-slate-500 ring-2 ring-white"
                      style={{ marginLeft: -8 }}
                    >
                      +{regulars.length - 8}
                    </div>
                  )}
                </div>
                <ChevronDown className="h-4 w-4 text-slate-400" />
              </button>
            )}
            {regulars.length === 0 && reserves.length === 0 && (
              <p className="mt-5 text-center text-sm text-slate-400">Nikt jeszcze nie dołączył, bądź pierwszy!</p>
            )}

            {/* Roster — replaces avatar row when open */}
            {(regulars.length > 0 || reserves.length > 0 || isOwner || canManageSquad) && rosterRozwiniety && (
              <div className="mt-2">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="min-w-0 shrink-0 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                    {withCount(regulars.length, 'gracz', 'gracze', 'graczy')}
                    {reserves.length > 0 && ` · ${reserves.length} na rezerwie`}
                  </span>
                  <div className="flex items-center gap-3">
                    {/* „Wyślij skład na czat" (F-4) — zamiennik listy, którą
                        organizator dziś przepisuje ręcznie na WhatsApp. Tylko
                        do startu meczu: potem skład się już nie zmienia w sposób,
                        o którym trzeba kogokolwiek informować. */}
                    {(isOwner || canManageSquad) && !isCancelled && !eventStarted && (
                      <button
                        type="button"
                        onClick={handleWyslijSklad}
                        className="flex items-center gap-1 text-xs font-semibold text-primary-700 hover:text-primary-800"
                      >
                        <ListOrdered className="h-3.5 w-3.5" strokeWidth={2.25} /> Wyślij skład
                      </button>
                    )}
                  </div>
                </div>
                {/* Sygnał do organizatora: skoro przycisk „Zaproś do Bojo" żyje
                    przy pojedynczym wierszu gościa, łatwo go nie zauważyć,
                    zwłaszcza po meczu, gdy skład jest zwinięty do samej listy
                    (`ParticipantsList` niżej). Jedna linia nad składem, licząca
                    i skład, i rezerwę — gość na rezerwie też może przejąć wpis. */}
                {/* B3 (audyt Lovable 2026-12): ramka miała cztery linie i stała
                    także przy gościach z e-mailem, którzy link do zapisu dostają
                    sami (mail `zapis`, migracja `133`) i dowiedzą się o odwołaniu.
                    Dziś liczy WYŁĄCZNIE gości bez e-maila, bo tylko przy nich
                    organizator ma coś do zrobienia. Przycisk przy imieniu zostaje
                    dla wszystkich. */}
                {(isOrganizer || canManageSquad) && (() => {
                  const gosciBezeMaila = niePrzejeciGoscie.filter((p) => !p.maGuestEmail && !wpisyZSms.has(p.id));
                  if (gosciBezeMaila.length === 0) return null;
                  const n = gosciBezeMaila.length;
                  return (
                    <p className="mb-3 rounded-lg bg-primary-50 px-3 py-2 text-xs text-primary-800">
                      <span className="font-semibold">
                        {withCount(n, 'gość', 'goście', 'gości')} bez e-maila ({gosciBezeMaila.map((p) => p.name).join(', ')})
                      </span>
                      {eventStarted
                        ? <>: kliknij „Zaproś do Bojo” przy imieniu, z kontem zapisz{n === 1 ? 'e' : 'ą'} się na kolejny mecz jednym kliknięciem.</>
                        : <>{' '}nie {n === 1 ? 'dowie' : 'dowiedzą'} się o odwołaniu ani zmianie terminu. Wyślij link do zapisu przy imieniu.</>}
                    </p>
                  );
                })()}
                {/* Organizator dostaje tu listę z kontrolkami zamiast osobnej
                    karty „Skład". Dwie sekcje mówiące to samo — licznik na
                    górze i lista niżej — kazały szukać, w której z nich
                    właściwie się jest. */}
                {(isOwner || canManageSquad) && !eventStarted ? (
                  <>
              <ul className="divide-y divide-[#12392577]">
                {regulars.map((p, nr) => (
                  // `flex-wrap` + `sm:flex-nowrap`: na wąskim telefonie przyciski
                  // zarządzania schodzą do drugiego wiersza, zamiast rozpychać
                  // kartę i ucinać imię.
                  <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
                    <span className="w-5 shrink-0 font-display text-sm font-extrabold text-[#4f7a62]">{nr + 1}</span>
                    <PlayerAvatar p={p} />

                    {/* Name + attribution.
                        Bez `max-w-[140px]` — to ograniczenie robi `truncate`
                        w `min-w-0` (X-2). Przy 390px imię ucinało się do
                        „Mateu…", a przy 360px imię gościa miało 0px: dwa
                        przyciski obok zabierały cały wiersz. Dziś ograniczeniem
                        jest wyłącznie szerokość wiersza, bo przyciski schodzą
                        pod imię (niżej), nie stoją obok niego.

                        `flex-wrap` na wierszu odznak (nie `overflow-hidden`
                        bez zawijania): przy kilku odznakach naraz (gość + rola
                        + org. + kapitan…) sam brak zawijania ściskał JEDYNY
                        elastyczny element w wierszu, czyli imię — do 0px, bo
                        odznaki mają `shrink-0`. Imię znikało całkowicie,
                        a odznaki zostawały. Zawijanie przenosi nadmiarowe
                        odznaki niżej i zostawia imieniu jego naturalną
                        szerokość zamiast ją zerować. */}
                    <div className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[15px] text-white">
                        {p.userId && !p.isGuest ? (
                          <Link href={`/gracz/${p.userId}`} className="max-w-full truncate hover:text-primary-700 hover:underline">
                            {p.name}
                          </Link>
                        ) : (
                          <span className="max-w-full truncate">{p.name}</span>
                        )}
                        {p.isGuest && (
                          <span
                            title="Gość bez konta: dopisany ręcznie"
                            className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-1.5 py-0.5 shrink-0"
                          >
                            gość
                          </span>
                        )}
                        {gkEnabled && <RolaGracza bramkarz={!!p.isGoalkeeper} />}
                        {p.userId === event.organizerId && <span className="text-xs text-primary-600 shrink-0">organizator</span>}
                        {p.isCaptain && <OznaczenieKapitana />}
                        {showTeams && p.team && (
                          <span className={`text-xs px-1.5 py-0.5 rounded font-bold shrink-0 ${TEAM_COLOR_CLASSES[p.team].pill}`}>
                            {/* Audit B11: a bare "N"/"C" meant nothing to a new player. */}
                            {TEAM_LABELS[p.team]}
                          </span>
                        )}
                        {golyMap[p.id] > 0 && (
                          <span className="text-xs font-semibold text-slate-500 shrink-0">⚽ {golyMap[p.id]}</span>
                        )}
                      </span>
                      {/* "Brought by" line — who added this guest (visible to everyone) */}
                      {p.isGuest && p.addedBy && (() => {
                        const adderName = participants.find((x) => x.userId === p.addedBy)?.name
                          ?? (p.addedBy === event.organizerId ? event.organizerName : undefined)
                          ?? 'innego gracza';
                        return (
                          <span className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400">
                            <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-slate-200 text-[8px] font-bold text-slate-600 shrink-0">
                              {adderName.charAt(0).toUpperCase()}
                            </span>
                            dodał(a): <span className="font-medium text-slate-500 truncate">{adderName}</span>
                          </span>
                        );
                      })()}
                      {/* Numer do zadzwonienia (migracja `198`) — wyłącznie
                          organizatorowi meczu z wymogiem numeru. Przy samym
                          organizatorze nie ma czego pokazywać. */}
                      {telefonySkladuMapa && p.userId !== event.organizerId && (
                        <TelefonUczestnika telefon={telefonySkladuMapa[p.id]} potwierdzony={potwierdzoneNumery[p.id]} />
                      )}
                      {/* Gość może przejąć swój wpis po założeniu konta —
                          link jest jednorazowy i wędruje kanałem, który wybierze
                          wysyłający. Dopasowanie po imieniu byłoby fałszywą
                          tożsamością: na osiedlowym meczu bywa trzech Marków,
                          a przejęcie cudzego wpisu to cudze miejsce w składzie
                          i cudza historia gier.

                          Wysłać może też ten, kto gościa dopisał (`allowGuestAdds`
                          pozwala każdemu uczestnikowi), nie tylko organizator —
                          to on zna gościa i ma z nim kontakt, organizator często
                          nie. */}
                      {/* „Wyślij link do zapisu", nie „Zaproś do Bojo" — przed
                          meczem ten link NIE jest ścianą konta, tylko stroną
                          zapisu gościa (skład, koszt, „Nie mogę grać"),
                          Z-4, docs/faza1-runda10-plan.md. */}
                      {mozeZaprosic(p) && doPrzejecia(p) && (
                        <button
                          type="button"
                          onClick={() => kopiujLinkPrzejecia(p)}
                          className="mt-1 inline-flex items-center gap-1 self-start text-[11px] font-medium text-primary-700 hover:underline"
                        >
                          <LinkIcon className="h-3 w-3" />
                          {skopiowanyToken === p.id ? 'Skopiowano link' : 'Wyślij link do zapisu'}
                        </button>
                      )}
                    </div>

                    {/* ── USUŃ / NA REZERWĘ — przy graczu, nie w osobnej karcie ──
                        Do 2026-09-13 te dwa przyciski stały niżej, w karcie
                        „Zarządzanie graczami", która wypisywała TĘ SAMĄ listę
                        drugi raz. Organizator widział więc każde nazwisko
                        dwukrotnie i musiał przewinąć do drugiej listy, żeby
                        cokolwiek z nim zrobić — a wracając nie wiedział, czy
                        patrzy na skład, czy na jego kopię. Zgłoszone wprost.

                        Organizatora nie ma na tej liście akcji (`p.userId !==
                        event.organizerId`): sam siebie wypisuje przyciskiem
                        w dolnym pasku, a „Usuń" na własnym wpisie zostawiłoby
                        mecz bez gospodarza. Ten sam warunek miała karta. */}
                    {/* Na bazie: pełny wiersz POD imieniem, wcięty o szerokość
                        awatara (`pl-10` = w-7 + gap-x-3), pełnej wysokości
                        dotyku. Od `sm:` wraca obok imienia, jak dotąd —
                        decyzja D-6 (runda 9): akcje mają zostać widoczne przy
                        graczu, nie schować się w menu „⋯", bo to one, nie
                        samo imię, są tu najczęściej używane. */}
                    {/* Owner, 2026-12-08 (replaces D-6): two outlined buttons under
                        every name made the squad look like a form. Now one quiet
                        red X per player; tapping it opens the two choices in
                        place. */}
                    {p.userId !== event.organizerId && !isCancelled && (
                      akcjeGracza === p.id ? (
                        <div className="flex w-full gap-2 pl-10" data-akcje-gracza>
                          <button
                            onClick={() => { setAkcjeGracza(null); handleRemovePlayer(p); }}
                            disabled={busy}
                            className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-red-500/15 px-3 text-xs font-semibold text-red-300 transition-colors hover:bg-red-500/25 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Usuń z meczu
                          </button>
                          {/* „Na rezerwę" zamiast usuwania: gracz zostaje w meczu,
                              tylko bez miejsca w składzie. */}
                          <button
                            onClick={() => { setAkcjeGracza(null); handleCofnijNaRezerwe(p); }}
                            disabled={busy}
                            className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs font-semibold text-slate-100 transition-colors hover:bg-white/15 disabled:opacity-50"
                          >
                            <Clock className="h-3.5 w-3.5" /> Na rezerwę
                          </button>
                          <button
                            onClick={() => setAkcjeGracza(null)}
                            aria-label="Zamknij"
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setAkcjeGracza(p.id)}
                          disabled={busy}
                          aria-label={`Usuń albo przenieś na rezerwę: ${p.name}`}
                          title="Usuń albo przenieś na rezerwę"
                          className="ml-auto inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-red-400 transition-colors hover:bg-red-500/10 disabled:opacity-50"
                        >
                          <X className="h-4 w-4" strokeWidth={2.5} />
                        </button>
                      )
                    )}
                  </li>
                ))}
                {regulars.length === 0 && (
                  <li className="py-4 text-sm text-slate-400 text-center">
                    {reserves.length > 0 ? 'Nikt nie ma jeszcze miejsca w składzie' : 'Nikt jeszcze nie dołączył'}
                  </li>
                )}
              </ul>

              {/* Rezerwa siedzi w tej samej liście co skład, a nie w osobnej
                  karcie na dole strony. Przy pustym składzie osobna karta dawała
                  sprzeczny obraz: „nikt jeszcze nie dołączył" tuż nad listą osób,
                  które dołączyły. Numer to pozycja w kolejce z `pozycjaWKolejce()`
                  — TA SAMA reguła (rola + kolejność po wygasłych ofertach), którą
                  `sync_reserve_claim` obchodzi przy zwolnionym miejscu, nie goły
                  indeks z `.map()`. Gołym indeksem był to bug: przy włączonym
                  rozróżnieniu bramkarzy jedyny bramkarz na rezerwie czytał „4."
                  zamiast „1.", bo liczyło się razem z kolejką do pola — ta sama
                  pomyłka, którą `myReservePosition` naprawiono wyżej, tu wracała
                  dla WIDOKU, który widzi każdy, nie tylko sam zainteresowany.
                  `null` (ktoś przepuścił ofertę na stałe) pokazuje kreskę, nie
                  zgadywany numer. */}
              {reserves.length > 0 && (
                <div className="mt-4 border-t border-slate-100 pt-3">
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Rezerwa: kolejka do zwolnionego miejsca
                  </p>
                  <ul className="divide-y divide-slate-100">
                    {reserves.map((p) => {
                      const pozycja = pozycjaWKolejce(p, reserves, gkEnabled);
                      const deadline = terminOferty(p, event.reserveClaimMinutes);
                      return (
                      <li key={p.id} className="flex items-start justify-between gap-2 py-2.5">
                        <div className="min-w-0 flex-1">
                          {/* `flex-wrap` — te same odznaki co w składzie (`RolaGracza`,
                              „czeka na decyzję" itd.) mają `shrink-0`; bez zawijania
                              ściskały imię do 0px zamiast przejść niżej. Patrz
                              komentarz przy analogicznym wierszu w `regulars.map`. */}
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-medium text-slate-500">{pozycja ?? '-'}</span>
                            <span className="max-w-full truncate">{p.name}</span>
                            {gkEnabled && <RolaGracza bramkarz={!!p.isGoalkeeper} wariant="maly" />}
                            {p.isGuest && <span className="shrink-0 text-xs text-slate-400">(gość)</span>}
                            {/* Termin widoczny dla KAŻDEGO patrzącego na kolejkę,
                                nie tylko dla osoby, której dotyczy oferta —
                                zgłoszone wprost (audyt S-1, druga część): reszta
                                rezerwy i organizator nie wiedzieli, ile czasu
                                zostało koledze na kliknięcie „Wchodzę". */}
                            {p.claimOfferedAt && (
                              <span title="Zaproponowano zwolnione miejsce, czeka na decyzję" className="shrink-0 rounded-full border border-green-200 bg-green-50 px-1.5 py-0.5 text-[10px] font-bold text-green-700">
                                czeka na decyzję{deadline ? ` · ${krotkiTermin(deadline)}` : ''}
                              </span>
                            )}
                            {p.claimPassed && !p.claimOfferedAt && (
                              <span title="Odpuścił(a) miejsce, możesz awansować ręcznie" className="shrink-0 rounded-full border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                                przepuścił(a)
                              </span>
                            )}
                            {/* Wygasła oferta ≠ przepuszczenie: brak odpowiedzi
                                w czasie odsuwa na koniec kolejki, ale zostawia
                                w grze (migracja `135`) — inny badge, żeby to było
                                widać, nie tylko w treści powiadomienia. */}
                            {p.ofertaWygaslaAt && !p.claimOfferedAt && !p.claimPassed && (
                              <span title="Nie zdążył(a) odpowiedzieć w czasie, wraca na koniec kolejki, ale zostaje w grze" className="shrink-0 rounded-full border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                                nie zdążył(a)
                              </span>
                            )}
                          </span>
                          {/* Ta sama atrybucja i przycisk co przy graczach w składzie
                              (patrz regulars.map wyżej) — gość na rezerwie też ma kogoś,
                              kto go dodał, i też może przejąć swój wpis. */}
                          {p.isGuest && p.addedBy && (() => {
                            const adderName = participants.find((x) => x.userId === p.addedBy)?.name
                              ?? (p.addedBy === event.organizerId ? event.organizerName : undefined)
                              ?? 'innego gracza';
                            return (
                              <span className="ml-9 mt-0.5 flex items-center gap-1 text-[11px] text-slate-400">
                                <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-slate-200 text-[8px] font-bold text-slate-600 shrink-0">
                                  {adderName.charAt(0).toUpperCase()}
                                </span>
                                dodał(a): <span className="font-medium text-slate-500 truncate">{adderName}</span>
                              </span>
                            );
                          })()}
                          {telefonySkladuMapa && p.userId !== event.organizerId && (
                            <TelefonUczestnika telefon={telefonySkladuMapa[p.id]} potwierdzony={potwierdzoneNumery[p.id]} className="ml-9" />
                          )}
                          {/* KOGO KOLEJKA POMINIE. Oferta zwolnionego miejsca
                              idzie powiadomieniem (konto) albo mailem (gość
                              z adresem, od migracji `137`). Gość BEZ adresu
                              stoi w kolejce i nie zostanie zaproszony nigdy —
                              organizator musi to widzieć, bo inaczej patrzy na
                              listę rezerwową, której część jest martwa, i nie
                              ma skąd o tym wiedzieć. */}
                          {(isOrganizer || canManageSquad) && pominietyWKolejce(p) && (
                            <span className="ml-9 mt-0.5 text-[11px] font-medium text-amber-700">
                              Bez adresu e-mail, nie dostanie oferty miejsca. Awansuj ręcznie albo daj znać poza Bojo.
                            </span>
                          )}
                          {mozeZaprosic(p) && doPrzejecia(p) && (
                            <button
                              type="button"
                              onClick={() => kopiujLinkPrzejecia(p)}
                              className="ml-9 mt-1 inline-flex items-center gap-1 self-start text-[11px] font-medium text-primary-700 hover:underline"
                            >
                              <LinkIcon className="h-3 w-3" />
                              {skopiowanyToken === p.id ? 'Skopiowano link' : 'Wyślij link do zapisu'}
                            </button>
                          )}
                        </div>
                        <span className="flex shrink-0 items-center gap-1">
                          {/* Ręczny awans — poza kolejnością i niezależnie od
                              tego, czy miejsce się zwolniło. Bez tego jedyną
                              drogą było usunięcie wpisu i dopisanie tej samej
                              osoby od nowa, co gubi jej konto, historię
                              i deklarację płatności. */}
                          {(isOrganizer || canManageSquad) && !eventStarted && (
                            <button
                              onClick={() => handleAwans(p)}
                              disabled={busy}
                              className="shrink-0 rounded-lg border border-primary-200 bg-primary-50 px-2 py-1 text-[11px] font-semibold text-primary-800 transition-colors hover:bg-primary-100 disabled:opacity-50"
                              title="Przenieś do składu"
                            >
                              Do składu
                            </button>
                          )}
                          {p.userId && p.userId === user?.id ? (
                            <button onClick={() => handleRemove(p.id, 'Zrezygnowano z rezerwy')} disabled={busy} className="shrink-0 rounded p-1.5 text-slate-400 hover:text-red-500" title="Zrezygnuj z rezerwy">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          ) : (isOrganizer || canManageSquad) && (
                            <button onClick={() => handleRemovePlayer(p)} disabled={busy} className="shrink-0 rounded p-1.5 text-slate-400 hover:text-red-500" title="Usuń z rezerwy">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </span>
                      </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {/* Add guest — dopisuje osobę bez konta wprost do składu (to NIE wysyła zaproszenia).
                  Modal, nie stały formularz — patrz `DopiszGoscia.tsx`. */}
              {(isOrganizer || canManageSquad) && !isCancelled && (
                <div className="mt-4 pt-4 border-t border-slate-100">
                  <DopiszGoscia
                    guestName={guestName}
                    onGuestNameChange={setGuestName}
                    email={emailDopisywanegoGoscia}
                    onEmailChange={setEmailDopisywanegoGoscia}
                    gkEnabled={gkEnabled}
                    guestRole={guestRole}
                    onGuestRoleChange={setGuestRole}
                    onAdd={handleAddGuest}
                    sms={smsDopisywanego}
                    busy={busy}
                  />
                </div>
              )}
                  </>
                ) : (
                  <ParticipantsList
                    regulars={regulars}
                    reserves={reserves}
                    gkEnabled={gkEnabled}
                    mozeZaprosic={mozeZaprosic}
                    skopiowanyToken={skopiowanyToken}
                    onZaprosDoBojo={kopiujLinkPrzejecia}
                    golyMap={golyMap}
                    wypisania={canManageEvent ? wypisania : []}
                  />
                )}
              </div>
            )}
          </div>
        </div>
        )}

        {/* Podział na drużyny — WPROST w zakładce Skład, bez zwijania i bez
            osobnej zakładki. To jest ta sama treść, którą wcześniej trzeba było
            odszukać w „Wyniku". */}
        {/* Nothing to split, move or add on a cancelled match (2026-12-07). */}
        {tab === 'sklad' && !isCancelled && druzynySection}

        {/* ── "WYPISZ SIĘ" — inline, nie w sticky ── */}
        {tab === 'sklad' && user && myParticipation && !eventStarted && (
          <div className="px-4">
            {!isOrganizer && !canManageSquad && event.allowGuestAdds && (
              <div className="mb-3">
                <DopiszGoscia
                  guestName={guestName}
                  onGuestNameChange={setGuestName}
                  email={emailDopisywanegoGoscia}
                  onEmailChange={setEmailDopisywanegoGoscia}
                  gkEnabled={gkEnabled}
                  guestRole={guestRole}
                  onGuestRoleChange={setGuestRole}
                  onAdd={handleAddGuest}
                  sms={smsDopisywanego}
                  busy={busy}
                />
              </div>
            )}
          </div>
        )}

        {/* ── JESTEM NA REZERWIE — co to znaczy i co się musi stać ──
            Sam badge „Rezerwa · 3." mówi, GDZIE jestem, ale nie mówi, czego
            mam się spodziewać. Bez tego jedyne wyjście to pytać organizatora
            albo wchodzić i sprawdzać — czyli dokładnie to, co aplikacja miała
            zdjąć z głowy. */}
        {tab === 'sklad' && amIReserve && !myClaimOffer && !eventStarted && (
          <div className="px-4">
            <div className="rounded-2xl border border-slate-300 bg-slate-100 p-4">
              <div className="flex items-start gap-2.5">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" strokeWidth={2.25} />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-800">
                    Jesteś na liście rezerwowej
                    {myReservePosition ? `: ${myReservePosition}. w kolejce` : ''}
                    {myConfirmed?.isGoalkeeper ? ' · jako bramkarz' : ''}
                  </p>
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-600">
                    <li>
                      <span className="font-semibold">Nie masz miejsca w składzie.</span>{' '}
                      {myConfirmed?.claimPassed
                        ? 'Odpuściłeś(-aś) zaproponowane miejsce, więc kolejnej oferty nie będzie, poproś organizatora, jeśli jednak chcesz zagrać.'
                        : 'Wejdziesz, gdy ktoś zapisany się wypisze.'}
                    </li>
                    {myReservePosition && (
                      <li>
                        Wtedy Bojo{' '}
                        <span className="font-semibold">
                          zaproponuje miejsce pierwszej osobie z kolejki
                        </span>
                        {myReservePosition > 1
                          ? `, przed Tobą ${myReservePosition - 1} ${myReservePosition === 2 ? 'osoba' : 'osoby'}.`
                          : ', czyli Tobie.'}
                      </li>
                    )}
                    {myReservePosition && (
                      <li>
                        Na przyjęcie miejsca masz{' '}
                        <span className="font-semibold">{czasRezerwyTekst(event.reserveClaimMinutes)}</span>; po tym
                        czasie przechodzi do kolejnej osoby, a Ty{' '}
                        <span className="font-semibold">wracasz na koniec kolejki</span>, nie wypadasz z niej.
                      </li>
                    )}
                    <li>
                      Powiadomienie zobaczysz w Bojo, pod dzwonkiem, a jeśli włączysz powiadomienia,
                      także na telefonie.
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── OBSERVING BANNER — RSVP "maybe": watching, not signed up ──
            `!isCancelled && !event.zapisyZamkniete` — obserwujący to jedyna
            osoba, która widzi „Dołącz" POZA dolnym paskiem, więc warunek
            z `joinBarVisible` go nie obejmuje. Bez tego przycisk zostaje na
            meczu, do którego nie da się wejść, i kończy się odmową z bazy.
            Odwołanie dołożone przy okazji: ta sama martwa ścieżka istniała tu
            już wcześniej, tylko z drugiego powodu. */}
        {tab === 'sklad' && user && myMaybe && !eventStarted && !isCancelled && !event.zapisyZamkniete && (
          <div className="px-4">
            {/* Stacked, not side-by-side: on a phone the two buttons next to
                a two-line paragraph wrapped into a mess. */}
            <div className="rounded-2xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 p-4">
              <div className="flex items-start gap-2.5">
                <Eye className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" strokeWidth={2.25} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">Obserwujesz ten mecz</p>
                  <p className="text-xs text-amber-700 dark:text-amber-400">
                    Nie masz zajętego miejsca, dołącz, gdy będziesz pewny.
                  </p>
                </div>
              </div>
              <div className="mt-3 flex gap-2">
                <button
                  onClick={() => { setJoinRole('player'); setJoinAsReserve(false); otworzOknoZapisu(); }}
                  disabled={busy}
                  className="flex-1 rounded-xl bg-primary-700 px-3 py-2.5 text-sm font-bold text-white hover:bg-primary-800 transition disabled:opacity-50"
                >
                  Dołącz
                </button>
                <button
                  onClick={() => { setLeaveConfirmOpen(true); }}
                  disabled={busy}
                  className="rounded-xl border border-amber-300 dark:border-amber-700 px-3 py-2.5 text-sm font-medium text-amber-800 dark:text-amber-400 hover:bg-amber-100 transition"
                >
                  Przestań
                </button>
              </div>
            </div>
          </div>
        )}

        {/* KARTY „Twoja ekipa tu gra. Nie dasz rady? / Nie zagram" TU NIE MA —
            zdjęta 2026-09-13, zgłoszone wprost. Powód mocniejszy niż sam
            nadmiar kontrolek: odpowiedzi NIKT NIE OGLĄDAŁ. `odmow()` pisała do
            `event_declines` (migracja `097`), a `getDeclines()` czytał
            wyłącznie ten przycisk, żeby wiedzieć, czy sam już kliknął — żaden
            widok organizatora tej tabeli nie pokazuje. Pytaliśmy więc gracza
            o deklarację i chowaliśmy ją przed jedyną osobą, której była
            potrzebna. Tabela, RLS i `lib/eventDeclines.ts` zostają nietknięte:
            gdy powstanie widok „kto odpadł", wejście wraca razem z nim
            (BACKLOG.md). */}

        </div>
        <div className="min-w-0 space-y-4">
        {/* Since 2026-12-13 Info is part of Skład (owner: "not sure the
            split makes sense, try to fit it"): when/where, schedule and
            features come after the squad, the header carries the date. */}
        {/* The „Kiedy i gdzie" card that stood here moved to the header
            (`data-kiedy-gdzie`, owner 2026-12-21). */}

        {/* ── CO BOJO ZROBI ZA CIEBIE (F-3) ── tylko dla organizatora/delegata
            z pełną edycją, tylko przed startem meczu i tylko na meczu, który
            nie został odwołany (harmonogramMeczu() i tak zwraca pustą listę
            dla `status === 'cancelled'`, ale strona nie pokazuje wtedy nawet
            pustej karty). Pod kartą „Kiedy i gdzie" — to jest jej naturalna
            kontynuacja: „wiesz kiedy i gdzie, a oto co się stanie samo". */}
        {tab === 'sklad' && (isOwner || canManageEvent) && !eventStarted && !isCancelled && (
          <HarmonogramMeczu
            event={event}
            sklad={participants}
            onWyslijLinkTeraz={handleShare}
            onPokazGoscBezWiadomosci={handlePokazGoscBezWiadomosci}
          />
        )}

        {/* ── CECHY MECZU (pigułki) ── cena, widoczność, ekipa, akceptacja.
            STOJĄ PONIŻEJ KARTY „Kiedy i gdzie", nie nad nią (2026-09-13,
            zgłoszone wprost). Rząd pigułek nad kartą wchodził na ekran
            przed terminem i adresem, czyli przed odpowiedzią na dwa
            pierwsze pytania, jakie się zadaje przy meczu. Cena zostaje
            nad licznikiem miejsc, żeby „ile to kosztuje" nie schodziło
            pod zgięcie ekranu. */}
          {/* NAD LICZNIKIEM NIE MA JUŻ DWÓCH SZARYCH AKAPITÓW — zdjęte
              2026-09-13, zgłoszone wprost („za dużo tekstów i opisów").

              1. Zdanie „Prywatny — na liście ekipy X. Zobaczą go N członków…"
              powtarzało własnymi słowami to, co niosą pigułki w tym rzędzie
              („Prywatne" + nazwa ekipy). `opisWidocznosciWGrupie()` zostaje
              w `lib/eventFeatures.ts` dla KREATORA — tam stoi pod kartą
              widoczności w chwili, gdy decyzja dopiero zapada i nie ma jeszcze
              żadnej pigułki, która by ją pokazała.

              2. Wiersz „Gotówka · Karty sportowe: …" PRZENIÓSŁ SIĘ do zakładki
              Rozliczenia, do karty „Jak zapłacić". Nie dało się go po prostu
              skasować: okno zapisu wymienia akceptowane karty tylko PRZED
              dołączeniem, więc zapisany gracz nie miałby już gdzie sprawdzić,
              czy przejdzie jego Multisport. Reguła dostępu do numeru BLIK
              (`canSeeBlikPhone`) siedzi nietknięta tam, gdzie była. Cenę i tak
              niesie pigułka „7 zł / os." w rzędzie pigułek. */}
        {/* The second row of pills that stood here moved to the header row
            (`data-pigulki-meczu`, owner 2026-12-21: all pills in one place). */}

        {/* ── O MECZU ── opis od organizatora. Przyjechał tu z samej góry
            zakładki (patrz komentarz przy rzędzie pigułek): to jedyny blok
            na tej stronie o nieograniczonej z góry wysokości, a odpowiada na
            pytanie zadawane PO tym, jak się już wie kiedy, gdzie i czy jest
            miejsce. Nagłówek jest nowy — bez niego akapit wyrwany z góry
            strony wyglądałby tu jak komentarz bez autora. */}
        {tab === 'sklad' && event.description && (
          <div className="px-4">
            <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
              <h2 className="text-sm font-semibold text-ink">O meczu</h2>
              <p className="mt-2 whitespace-pre-line text-sm text-slate-600 dark:text-slate-400">
                {event.description}
              </p>
            </div>
          </div>
        )}

        </div>
        </div>

        </>)}

        {/* ── STICKY JOIN BAR ── uniwersalny na każdej zakładce OPRÓCZ Rozmowy
            — tam ma być widać wyłącznie okno czatu, bez dodatkowych
            elementów. Wszędzie indziej osoba, która jeszcze nie dołączyła,
            ma mieć dostęp do "Dołącz" niezależnie od tego, którą zakładkę
            akurat przegląda.
            Stays visible while merely OBSERVING: "Obserwuj" used to swap the
            whole bar away, so anyone who watched first had to hunt for a way
            to actually join. Now "Dołącz" holds its place until you're in, and
            the second button just reports the state you're already in. */}
        {/* ── TO TY, GOŚCIU ──
            Wylogowany, który zapisał się tu bez konta, widział dotąd stronę
            dokładnie tak jak ktoś zupełnie obcy: z zaproszeniem „Dołącz bez
            konta", choć stoi w składzie. Nie miał też ŻADNEJ drogi do zmiany
            swojego zapisu — wypisać go mógł wyłącznie organizator.

            Pasek stoi w miejscu paska „Dołącz" (ten się wtedy nie renderuje,
            patrz `joinBarVisible`) i prowadzi na stronę wpisu, gdzie widać
            stan meczu i jest „Nie mogę grać". */}
        {(tab !== 'rozmowa' || !mozeWidziecRozmowe) && mojTokenGoscia && !eventStarted && !ofertaGosciaAktywna && <HideBottomNav />}
        {/* Hidden while an offer stands: the offer card at the top has the
            buttons, and a second "Przyjmij" here led to another page (A2). */}
        {(tab !== 'rozmowa' || !mozeWidziecRozmowe) && mojTokenGoscia && !eventStarted && !ofertaGosciaAktywna && (
          <div
            data-pasek-meczu className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-100 bg-canvas/90 px-4 pt-3 backdrop-blur-md dark:border-slate-700"
            style={{ paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom))' }}
          >
            <div className="mx-auto flex max-w-2xl items-center gap-3">
              <p className="min-w-0 flex-1 text-sm">
                {/* Lovable audit A1: the state, not a generic "Jesteś zapisany(a)"
                    shown alike to the waiting, the reserve and the squad. */}
                <span className="font-semibold text-ink">
                  {wpisGoscia?.czekaNaAkceptacje
                    ? 'Czekasz na akceptację'
                    : wpisGoscia?.naRezerwie
                      ? `Rezerwa${pozycjaGosciaNaRezerwie ? `: ${pozycjaGosciaNaRezerwie}. w kolejce` : ''}`
                      : wpisGoscia ? 'Grasz w tym meczu' : 'Jesteś zapisany(a)'}
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  {wpisGoscia?.czekaNaAkceptacje
                    ? 'Organizator jeszcze nie przyjął prośby'
                    : wpisGoscia?.naRezerwie
                      ? 'Nie grasz, dopóki nie zwolni się miejsce'
                      : 'Zapis bez konta'}
                </span>
              </p>
              <Link
                href={`/gracz/przejmij/${mojTokenGoscia}`}
                className="flex h-11 shrink-0 items-center justify-center rounded-2xl bg-primary-700 px-4 text-[15px] font-bold text-white transition active:scale-[0.99]"
              >
                Zarządzaj zapisem →
              </Link>
            </div>
          </div>
        )}

        {/* On "Rozmowa" the composer needs the bottom, but only for someone
            who sees the chat. Everyone else lost the join bar exactly where
            the page told them to join (2026-12-10). */}
        {(tab !== 'rozmowa' || !mozeWidziecRozmowe) && joinBarVisible && <HideBottomNav />}
        {(tab !== 'rozmowa' || !mozeWidziecRozmowe) && joinBarVisible && (
          <div
            data-pasek-dolny
            data-pasek-meczu className="fixed bottom-0 inset-x-0 z-30 border-t border-slate-700 bg-slate-950 px-5 pb-6 pt-3.5"
            // Ten pasek chowa dolną nawigację (`HideBottomNav` wyżej), więc
            // `--bottom-nav-h` jest wtedy zerem — samo `pb-6` w apce kończyło
            // się przyciskiem tuż nad kreską gestów iOS.
            style={{ paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom))' }}
          >
            <div className="mx-auto flex max-w-2xl items-center gap-3.5">
              {/* Price next to the CTA, as on the mockup (direction A). Not for
                  a visitor without an account: the scoreboard right above says
                  the same, and the bar needs the width for two buttons. */}
              {user && <div className="shrink-0">
                <div className="text-xs text-slate-400">
                  {isFull ? 'Komplet' : freeSpots === 1 ? 'Ostatnie miejsce' : withCount(freeSpots, 'wolne miejsce', 'wolne miejsca', 'wolnych miejsc')}
                </div>
                <div className="font-display text-xl font-extrabold text-white">{costPln ?? 'Za darmo'}</div>
              </div>}
              <div className="min-w-0 flex-1">
              {/* KOMPLET BEZ REZERWY ROZSTRZYGA SIĘ PRZED PYTANIEM O KONTO.
                  Ta gałąź stała dotąd niżej i miała warunek `user &&`, więc
                  dotyczyła WYŁĄCZNIE zalogowanych. Niezalogowany widział
                  „Dołącz bez konta →" na meczu, który zapisów nie przyjmuje:
                  otwierał okno, wpisywał imię, e-mail i metodę płatności,
                  klikał „Zapisz się" i dostawał czerwony toast z surowym
                  komunikatem wyzwalacza `pilnuj_wylaczonej_rezerwy()`.
                  A to jest dokładnie ta ścieżka, którą idzie gracz zaproszony
                  linkiem od organizatora — czyli ta, na której Bojo musi być
                  najbardziej przewidywalne.

                  „Obserwuj" wymaga konta, więc niezalogowanemu proponujemy
                  logowanie zamiast niego. */}
              {!authLoading && isFull && !event.reserveEnabled ? (
                <div className="flex gap-2">
                  <div className="flex h-12 flex-1 items-center justify-center rounded-2xl bg-slate-200 dark:bg-slate-700 px-4 text-center text-[13px] font-semibold text-slate-600 dark:text-slate-300">
                    Komplet: zapisy zamknięte
                  </div>
                  {!user ? (
                    <button
                      onClick={() => {
                        const powrot = `${window.location.pathname}`;
                        window.location.href = `/logowanie?next=${encodeURIComponent(powrot)}`;
                      }}
                      className="flex min-h-[56px] items-center justify-center rounded-[14px] bg-white/10 px-4 text-[15px] font-bold text-white transition active:scale-[0.99]"
                    >
                      Zaloguj się
                    </button>
                  ) : myMaybe ? (
                    <button
                      onClick={() => setLeaveConfirmOpen(true)}
                      disabled={busy}
                      className="flex min-h-[56px] items-center justify-center gap-1.5 rounded-[14px] border border-accent-500/50 bg-transparent px-5 text-[14px] font-semibold text-accent-400 transition active:scale-[0.99] disabled:opacity-50"
                    >
                      <Eye className="h-4 w-4" strokeWidth={2.25} /> Obserwujesz
                    </button>
                  ) : (
                    <button
                      onClick={handleMaybe}
                      disabled={busy}
                      className="flex min-h-[56px] items-center justify-center rounded-[14px] bg-white/10 px-5 text-[15px] font-semibold text-white hover:bg-white/15 transition active:scale-[0.99] disabled:opacity-50"
                    >
                      Obserwuj
                    </button>
                  )}
                </div>
              ) : !authLoading && !user ? (
                <div className="flex gap-2">
                  <button
                    onClick={otworzOknoZapisuGoscia}
                    className={`flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-[14px] text-[17px] font-bold transition active:scale-[0.99] ${
                      event.requireApproval && !isFull ? 'bg-blue-600 text-white hover:bg-blue-500' : 'bg-accent-500 text-[#1a1205] hover:bg-accent-400'
                    }`}
                  >
                    {/* Przy komplecie mówimy to WPROST na przycisku, a nie
                        dopiero w oknie: „Dołącz bez konta" na pełnym meczu
                        obiecuje miejsce w składzie, którego nie ma. */}
                    {isFull ? 'Komplet: na rezerwę' : event.requireApproval ? 'Poproś o miejsce →' : 'Dołącz bez konta →'}
                  </button>
                  <button
                    onClick={() => {
                      const powrot = `${window.location.pathname}?dolacz=1`;
                      window.location.href = `/logowanie?next=${encodeURIComponent(powrot)}&powod=dolacz`;
                    }}
                    className="flex min-h-[56px] items-center justify-center rounded-[14px] bg-white/10 text-[15px] font-bold text-white transition active:scale-[0.99] px-4"
                  >
                    Zaloguj się
                  </button>
                </div>
              ) : user && !isFull ? (
                <div className="flex gap-2">
                  <button
                    onClick={() => { setJoinRole('player'); setJoinAsReserve(false); otworzOknoZapisu(); }}
                    disabled={busy}
                    className={`flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-[14px] text-[17px] font-bold transition active:scale-[0.99] disabled:opacity-50 ${
                      event.requireApproval ? 'bg-blue-600 text-white hover:bg-blue-500' : 'bg-accent-500 text-[#1a1205] hover:bg-accent-400'
                    }`}
                  >
                    {event.requireApproval ? 'Poproś o miejsce →' : 'Dołącz →'}
                  </button>
                  {myMaybe ? (
                    <button
                      onClick={() => setLeaveConfirmOpen(true)}
                      disabled={busy}
                      className="flex min-h-[56px] items-center justify-center gap-1.5 rounded-[14px] border border-accent-500/50 bg-transparent px-5 text-[14px] font-semibold text-accent-400 transition active:scale-[0.99] disabled:opacity-50"
                    >
                      <Eye className="h-4 w-4" strokeWidth={2.25} /> Obserwujesz
                    </button>
                  ) : (
                    <button
                      onClick={handleMaybe}
                      disabled={busy}
                      className="flex min-h-[56px] items-center justify-center rounded-[14px] bg-white/10 px-5 text-[15px] font-semibold text-white hover:bg-white/15 transition active:scale-[0.99] disabled:opacity-50"
                    >
                      Obserwuj
                    </button>
                  )}
                </div>
              ) : user && isFull ? (
                <>
                  {/* „Obserwuj" MUSI być także przy komplecie. Wcześniej pasek
                      podmieniał się wtedy na samą rezerwę, więc jedyną drogą
                      do śledzenia pełnego meczu było wejście do kolejki — a to
                      nie to samo. Rezerwa mówi „chcę zagrać, jak się zwolni";
                      obserwowanie mówi „nie gram, ale chcę wiedzieć, co się
                      dzieje" (mecz ląduje w Twoich meczach, widać rozmowę).
                      Kto nie chce grać, nie powinien blokować miejsca w kolejce
                      tylko po to, żeby mieć mecz na oku. */}
                  <div className="flex gap-2">
                    <button
                      onClick={() => { setJoinRole('player'); setJoinAsReserve(true); otworzOknoZapisu(); }}
                      className="flex h-12 flex-1 items-center justify-center rounded-2xl bg-slate-200 dark:bg-slate-700 text-[15px] font-bold text-slate-600 dark:text-slate-300 transition active:scale-[0.99]"
                    >
                      Komplet: na rezerwę
                    </button>
                    {myMaybe ? (
                      <button
                        onClick={() => setLeaveConfirmOpen(true)}
                        disabled={busy}
                        className="flex min-h-[56px] items-center justify-center gap-1.5 rounded-[14px] border border-accent-500/50 bg-transparent px-5 text-[14px] font-semibold text-accent-400 transition active:scale-[0.99] disabled:opacity-50"
                      >
                        <Eye className="h-4 w-4" strokeWidth={2.25} /> Obserwujesz
                      </button>
                    ) : (
                      <button
                        onClick={handleMaybe}
                        disabled={busy}
                        className="flex min-h-[56px] items-center justify-center rounded-[14px] bg-white/10 px-5 text-[15px] font-semibold text-white hover:bg-white/15 transition active:scale-[0.99] disabled:opacity-50"
                      >
                        Obserwuj
                      </button>
                    )}
                  </div>
                  <p className="mt-2 text-center text-[11px] text-slate-500 dark:text-slate-400">Na rezerwie dostaniesz znać, jeśli zwolni się miejsce</p>
                </>
              ) : null}
            </div>
            </div>
          </div>
        )}

        {tab === 'sklad' && (<>

        {/* ── MECZ JUŻ TRWA / PO MECZU — komunikat zamiast przycisku dołączania ── */}
        {!(user && myParticipation) && eventStarted && (
          <div className="px-4">
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-3.5 text-sm font-medium text-slate-500 dark:text-slate-400">
              <Clock className="w-4 h-4 shrink-0" />
              {event.status === 'cancelled'
                ? 'Mecz został odwołany'
                : resultsAvailable
                  ? 'Mecz już się odbył: zapisy zamknięte'
                  : 'Mecz już się rozpoczął: zapisy zamknięte'}
            </div>
          </div>
        )}

        {/* KARTA „ZARZĄDZANIE GRACZAMI" ZNIKNĘŁA — 2026-09-13, zgłoszone wprost.
            Wypisywała skład DRUGI RAZ, tylko po to, żeby doczepić do nazwisk
            „Usuń" i „Na rezerwę". Organizator widział więc każdego gracza
            dwukrotnie na jednym ekranie i musiał przewinąć z listy składu do
            jej kopii, żeby cokolwiek zrobić. Oba przyciski stoją teraz przy
            graczu w SKŁADZIE (patrz `regulars.map` wyżej, gałąź dla
            organizatora) — tam, gdzie się na niego patrzy.

            Dawne uzasadnienie osobnej karty brzmiało „żeby nic nie zniknęło
            przez przypadkowe kliknięcie w gęstej liście". Nie broni się:
            przed przypadkiem chroni okno potwierdzenia przy usuwaniu
            (`handleRemovePlayer`), a nie odległość od listy. */}

        </>)}

        {/* Wynik — sam formularz, bez drużyn. Drużyny renderują się wyżej,
            w zakładce Skład. */}
        {tab === 'taktyka' && mojaDruzyna && event.teamsPublished && (
          <div className="px-4 py-4">
            {/* JEDNA drużyna — moja. Rywal ma swoje ustawienie i swój czat,
                i nie ma powodu, żebym je czytał: to jest ekran do uzgodnienia
                gry ze swoimi, a nie podgląd cudzej szatni. */}
            {/* Kapitan przy nazwie drużyny, na stałe — nie tylko w pustym
                stanie. To pierwsza rzecz, o którą pyta się na tym ekranie:
                „kto to w ogóle ustawia". */}
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <p className={`inline-block rounded-full px-2.5 py-1 text-xs font-bold ${TEAM_COLOR_CLASSES[mojaDruzyna].pill}`}>
                {TEAM_LABELS[mojaDruzyna]} ({TEAM_LETTERS[mojaDruzyna]}) · {mojiGracze.length}
              </p>
              {kapitanMojejDruzyny ? (
                <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                  <Star className="h-3 w-3 shrink-0 text-amber-500" />
                  Kapitan: <b className="font-semibold text-slate-700">{kapitanMojejDruzyny}</b>
                </span>
              ) : (
                <span className="text-xs text-slate-400">bez kapitana</span>
              )}
            </div>
            <TaktykaDruzyny
              eventId={event.id}
              team={mojaDruzyna}
              nazwa={TEAM_LABELS[mojaDruzyna]}
              sport={event.sport}
              gracze={mojiGracze}
              mozeEdytowac={!!myParticipation?.isCaptain}
              kapitan={kapitanMojejDruzyny}
              mozeWskazacKapitana={isOwner || canManageSquad}
            />
          </div>
        )}

        {tab === 'wynik' && wynikFormSection}

        {/* Podział kosztów — dawniej `platnosciSection`, dziś cała treść
            zakładki Rozliczenia. */}
        {tab === 'rozliczenia' && platnosciSection}

        {/* Organizer controls (`canManageEvent`: owner or delegate with
            can_edit); „Usuń na stałe" and „Uprawnienia" stay `isOwner` only.
            ORDER (owner, 2026-12-07): what is changed most often first
            (details, closing sign-ups, who may help), then the switches,
            then the one-off copy, the destructive pair last. The old
            collapsible „Zarządzaj wydarzeniem" header is gone: in its own
            tab it only hid the very thing the tab was opened for. */}
        {tab === 'ustawienia' && canManageEvent && (
          <div className="mx-4 rounded-2xl border border-slate-100 bg-white p-3 space-y-1">
                {/* Edit event details (separate form page) */}
                <Link
                  href={`/wydarzenia/${event.id}/edytuj`}
                  className="w-full flex items-center gap-2 text-sm text-slate-700 hover:bg-slate-50 rounded-lg px-3 py-2"
                >
                  <Pencil className="w-4 h-4" /> Edytuj szczegóły (data, miejsce, liczba graczy)
                </Link>
                {/* „Zamknij zapisy" stoi NAD „Odwołaj mecz" świadomie: to jest
                    ta łagodniejsza z dwóch decyzji i to po nią organizator
                    najczęściej sięga („gramy w tym składzie"). Odwołanie
                    zostawało dotąd jedynym widocznym sposobem powiedzenia
                    „koniec zapisów" — i bywało używane właśnie tak, wysyłając
                    całemu składowi komunikat odwrotny do prawdy. */}
                {!eventStarted && !isCancelled && (
                  <button
                    onClick={handleToggleZapisy} disabled={busy}
                    className="w-full flex items-center gap-2 text-sm text-slate-700 hover:bg-slate-50 rounded-lg px-3 py-2"
                  >
                    {event.zapisyZamkniete ? (
                      <><Unlock className="w-4 h-4" /> Otwórz zapisy</>
                    ) : (
                      <><Lock className="w-4 h-4" /> Zamknij zapisy (gramy w tym składzie)</>
                    )}
                  </button>
                )}
                {isOwner && (
                  <button
                    onClick={handleOpenDelegates}
                    disabled={busy}
                    className="w-full flex items-center gap-2 text-sm text-slate-700 hover:bg-slate-50 rounded-lg px-3 py-2"
                  >
                    <ShieldCheck className="w-4 h-4" /> Uprawnienia
                  </button>
                )}
                  {/* Settings switches. `!eventStarted` — oba przełączniki sterują
                      wyłącznie ZAPISAMI: kto zobaczy mecz na liście i kto może
                      dopisać gościa. Po gwizdku nie ma już czego zapisywać, więc
                      na rozegranym meczu były decyzją bez skutku (zgłoszone
                      wprost). Reszta panelu zostaje — powtórka, uprawnienia,
                      edycja szczegółów i usunięcie mają sens także po meczu. */}
                  {!eventStarted && (
                    <div className="my-2 rounded-xl border border-slate-100 bg-slate-50 p-1 divide-y divide-slate-100">
                      <SettingSwitch
                        icon={<Globe className="w-4 h-4" />}
                        title="Mecz publiczny"
                        desc="Mecz pojawia się w Otwarte mecze i może do niego dołączyć każdy. Wyłączone = prywatny, tylko przez link."
                        checked={event.visibility === 'public'}
                        disabled={busy}
                        // Lovable review 2026-12-21: this switch went public on a
                        // single tap, while the button with the same effect asked
                        // first. Going public now goes through the same question;
                        // going private narrows access, so it needs none.
                        onChange={() => (event.visibility === 'public'
                          ? handleSetVisibility('private')
                          : handleOtworzDlaOkolicy())}
                      />
                      <SettingSwitch
                        icon={<UserPlus className="w-4 h-4" />}
                        title="Uczestnicy mogą dodawać gości"
                        desc="Każdy zapisany może dopisać osobę bez konta."
                        checked={event.allowGuestAdds}
                        disabled={busy}
                        onChange={handleToggleAllowGuestAdds}
                      />
                    </div>
                  )}
                <button
                  onClick={handleOpenRepeat}
                  disabled={busy}
                  className="w-full flex items-center gap-2 text-sm text-slate-700 hover:bg-slate-50 rounded-lg px-3 py-2"
                >
                  <Copy className="w-4 h-4" /> Powtórz mecz (skopiuj)
                </button>
                {/* Odwołaj / Usuń apart from everyday settings (2026-12-07). */}
                {(!eventStarted || isOwner) && <div className="!mt-3 border-t border-slate-100 pt-2" />}
                {!eventStarted && (!isCancelled ? (
                  <button
                    onClick={handleCancel} disabled={busy}
                    className="w-full flex items-center gap-2 text-sm font-semibold text-red-600 hover:bg-red-50 rounded-lg px-3 py-2"
                  >
                    <BanIcon className="w-4 h-4" /> Odwołaj mecz
                  </button>
                ) : (
                  <button
                    onClick={handleRestore} disabled={busy}
                    className="w-full flex items-center gap-2 text-sm text-green-700 hover:bg-green-50 rounded-lg px-3 py-2"
                  >
                    <RotateCcw className="w-4 h-4" /> Przywróć mecz
                  </button>
                ))}
                {isOwner && (
                  <button
                    onClick={() => setDeleteConfirmOpen(true)} disabled={busy}
                    className="w-full flex items-center gap-2 text-xs text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg px-3 py-2"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Usuń na stałe
                  </button>
                )}
          </div>
        )}

        {tab === 'sklad' && (<>

        {/* ── Zaproś — tylko dla uczestników ──
            Warunek nie zależy już od `event.joinCode`: link jest kanoniczny,
            więc panel ma sens także przy meczach sprzed migracji 041.

            JEDYNE miejsce na stronie z "Zaproś z grupy" (`onZaprosZGrupy`,
            od 2026-09-13) — wcześniej ten sam przycisk stał osobno tuż pod
            licznikiem wolnych miejsc (`O-20` w audycie ścieżki organizatora)
            i osobno w karcie „Mecz gotowy"; trzy miejsca z tą samą akcją
            i osobnym opisem każde. `!eventStarted`: po meczu nikogo się już
            nie zaprasza. */}
        {/* Hidden while the "Brakuje N" card is up: it carries the same
            link, QR and invite, and two amber buttons on one page would
            compete (Lovable review 21.12, P3). */}
        {!isCancelled && !eventStarted && (myParticipation || isOwner || !!myDelegate) && !pokazBrakujacych && (
          <div className="px-4">
            <ZaprosZnajomychPanel
              event={event}
              stan={{ wolneMiejsca: wolne.razem, reserveEnabled: event.reserveEnabled, zapisyZamkniete: event.zapisyZamkniete }}
            />
            {/* The "Brakuje ludzi?" tile that stood here (2026-12-13) moved
                into the "Brakuje N" card at the top as its second step
                (Lovable review 21.12, P3). */}
          </div>
        )}

        {/* Kogo zaprosiłem, kto odpowiedział — dotąd nigdzie tego nie było
            widać, mimo że `dismissed_at` istnieje w bazie od migracji 060.
            Organizator i delegat od składu: RLS na `event_player_invites`
            (migracja 090) i tak nie przepuści reszty. `joinedUserIds` liczone
            z uczestnictwa, które strona ma już wczytane — zero dodatkowego
            zapytania o skład. */}
        {(isOwner || canManageSquad) && (
          <div className="px-4">
            <EventInvitesStatus
              eventId={event.id}
              joinedUserIds={new Set(participants.map((p) => p.userId).filter((id): id is string => !!id))}
            />
          </div>
        )}

        {/* ── WYPISZ SIĘ ── at the very bottom of the Skład tab, not in a bar
            that follows the scroll (owner's call, 2026-12-04, as on the
            mockup). Clearly visible: an outlined red button, still not a full
            red fill, which stays reserved for "Usuń na stałe". A cancelled
            match has nothing to leave (X-11). A guest who came with a token
            uses the same button. */}
        {user && myParticipation && !eventStarted && !isCancelled && (
          <div className="px-4 pt-2">
            <button
              onClick={() => setLeaveConfirmOpen(true)}
              disabled={busy}
              className="flex min-h-[48px] w-full items-center justify-center rounded-[12px] border border-red-500/40 text-[15px] font-bold text-red-400 transition-colors hover:bg-red-500/10 disabled:opacity-50"
            >
              {amIReserve ? 'Wypisz się z rezerwy' : 'Wypisz się z meczu'}
            </button>
          </div>
        )}

        </>)}

        {/* Dialogi — uniwersalne, poza zakładkami: wyzwalane z przycisku
            "Zaproś z grupy" w sekcji „Zaproś" wyżej, więc same nie
            mogą być zamknięte razem z jedną konkretną zakładką. */}
        {inviteOpen && user && (
          <InviteFromGroupDialog
            eventId={event.id}
            userId={user.id}
            participantUserIds={participants.map((p) => p.userId).filter((id): id is string => !!id)}
            onClose={() => setInviteOpen(false)}
            onInvited={(count) => {
              setInviteOpen(false);
              toast(count === 0 ? 'Wszyscy wybrani mieli już zaproszenie' : `Zaproszono ${count}`);
            }}
          />
        )}

        {groupPickerOpen && user && (
          <WybierzGrupeDialog
            userId={user.id}
            wybranaId={groupInfo?.id}
            onWybierz={(g) => { setGroupPickerOpen(false); handleSetGroup(g?.id ?? ''); }}
            onClose={() => setGroupPickerOpen(false)}
          />
        )}

        {tab === 'sklad' && (<>

        {/* ── Organizator (zawsze na dole, widoczne dla wszystkich) ── */}
        {(() => {
          const organizerParticipant = participants.find((p) => p.userId && p.userId === event.organizerId);
          const organizerAvatar = organizerParticipant?.avatarUrl;
          const organizerLabel = event.organizerName || organizerParticipant?.name || 'Organizator';
          const inner = (
            <>
              {organizerAvatar ? (
                <img src={organizerAvatar} alt="" className="h-10 w-10 rounded-full object-cover shrink-0" />
              ) : (
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-50 dark:bg-primary-950 text-sm font-bold text-primary-700">
                  {initials(organizerLabel)}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Organizator</p>
                <p className="font-semibold text-ink truncate">{organizerLabel}</p>
              </div>
              {event.organizerId && <ChevronRight className="w-4 h-4 shrink-0 text-slate-300 dark:text-slate-600" />}
            </>
          );
          return (
            <div className="px-4">
              {event.organizerId ? (
                <Link
                  href={`/gracz/${event.organizerId}?z=${event.id}`}
                  className="flex items-center gap-3 rounded-2xl bg-white dark:bg-slate-800 p-4 shadow-sm border border-slate-100 dark:border-slate-700 hover:border-primary-200 dark:hover:border-primary-800 transition-colors"
                >
                  {inner}
                </Link>
              ) : (
                <div className="flex items-center gap-3 rounded-2xl bg-white dark:bg-slate-800 p-4 shadow-sm border border-slate-100 dark:border-slate-700">
                  {inner}
                </div>
              )}
            </div>
          );
        })()}
        </>)}

        {tab === 'rozmowa' && (mozeWidziecRozmowe ? (
          <>
            {/* Dolna nawigacja ZOSTAJE — jest `fixed bottom-0`, a wysokość
                ekranu czatu odejmuje `--bottom-nav-h`, więc composer siada nad
                paskiem, nie pod nim. Przy otwartej klawiaturze zmienna schodzi
                do zera (`lib/oknoCzatu.ts`): pasek jest wtedy schowany za
                klawiaturą, więc jego miejsce byłoby pustym pasem. Stąd też
                brak własnego wcięcia na kreskę gestów — niesie je pasek.
                Zostaje tylko `odstepNadPaskiem`: tyle, ile guzik „Nowy"
                wystaje ponad pasek, i zero przy otwartej klawiaturze. */}
            {czatPelny ? (
              <div className={`min-h-0 flex-1 px-4 ${odstepNadPaskiem(oknoCzatu)}`}>
                <RozmowaWydarzenia eventId={event.id} klawiatura={oknoCzatu.klawiatura} />
              </div>
            ) : (
              // In the page, like the other tabs (owner, 2026-12-21): the
              // header with date, place and pills stays above, the thread is a
              // fixed-height box and „Pełny ekran" switches to the chat screen.
              <div className="px-4" data-czat-w-stronie>
                <div className="mb-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setCzatPelny(true)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-slate-300 transition hover:bg-slate-800 hover:text-white active:scale-95"
                  >
                    <Maximize2 className="h-4 w-4" strokeWidth={2.25} /> Pełny ekran
                  </button>
                </div>
                <div className="h-[60svh] min-h-[340px]">
                  <RozmowaWydarzenia eventId={event.id} />
                </div>
              </div>
            )}
          </>
        ) : mojTokenGoscia && wpisGoscia ? (
          // Lovable audit A8: a guest who is already signed up read "Dołącz,
          // żeby pisać" as if the sign-up had failed. Say where they stand and
          // what unlocks the chat: confirming the entry with an account.
          <div className="py-10 text-center text-sm text-slate-400">
            <p className="font-semibold text-white">
              {wpisGoscia.czekaNaAkceptacje
                ? `Twoja prośba czeka na akceptację (zapis jako „${wpisGoscia.imie}”).`
                : wpisGoscia.naRezerwie
                  ? `Jesteś na liście rezerwowej jako „${wpisGoscia.imie}”.`
                  : `Jesteś w składzie jako „${wpisGoscia.imie}”.`}
            </p>
            <p className="mx-auto mt-1 max-w-xs">
              Żeby czytać i pisać, potrzebujesz konta. Twój zapis zostaje.
            </p>
            <Link
              href={`/gracz/przejmij/${mojTokenGoscia}`}
              className="mt-4 inline-flex h-11 items-center rounded-2xl bg-accent-500 px-5 text-[15px] font-bold text-[#1a1205]"
            >
              Zaloguj się lub załóż konto
            </Link>
          </div>
        ) : (
          <p className="py-10 text-center text-sm text-slate-400">
            Rozmowę widzą uczestnicy meczu, organizator i (jeśli mecz należy do
            ekipy) jej członkowie. Dołącz, żeby pisać z ekipą.
          </p>
        ))}
      </main>

      {/* Reschedule — opened from the date chip. Two gates when people are
          already signed up: the save button first asks for a tick, because a
          moved match that nobody noticed is worse than no match. */}
      {(() => {
        // X-6: to okno liczyło `confirmed.length` — organizatora i
        // obserwujących WLICZAJĄC, a gości bez adresu (którzy nie dostaną
        // niczego) NIE ODEJMUJĄC. „6 osób jest zapisanych" nie mówiło, do ilu
        // z nich faktycznie pójdzie powiadomienie. Ta sama funkcja, której
        // używa okno odwołania (`konsekwencjeOdwolania`), tu z jedną zmianą —
        // terminem, która zawsze powiadamia.
        const komuZmianaTerminu = komuDojdzie(participants, event.organizerId, wpisyZSms);
        const laczniePowiadomieni = komuZmianaTerminu.zKontem + komuZmianaTerminu.gosciezAdresem
          + komuZmianaTerminu.gosciebezAdresu + (komuZmianaTerminu.gosciezSms ?? 0);
        const konsekwencjeZmianyTerminu = konsekwencjeZapisu(
          [{ klucz: 'termin', etykieta: 'Termin', przed: '', po: '', powiadamia: true }],
          komuZmianaTerminu,
        );
        return whenOpen && (
        <div
          className={`fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center ${WARSTWA.modal} p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]`}
          onClick={() => setWhenOpen(false)}
        >
          <div className="relative w-full max-w-sm rounded-2xl bg-white p-6" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setWhenOpen(false)}
              aria-label="Zamknij"
              className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
            <h3 className="mb-4 pr-8 font-semibold text-ink">Zmień termin</h3>

            <label className="mb-1 block text-sm font-medium text-slate-700">Data</label>
            <PoleDaty
              value={whenDate}
              min={dzisLokalnie()}
              onChange={(e) => { setWhenDate(e.target.value); setWhenConfirm(false); }}
              aria-label="Data"
              className="mb-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 focus-within:ring-2 focus-within:ring-primary-500"
            />

            <div className="mb-4 grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Rozpoczęcie</label>
                <TimeSelect
                  value={whenTime}
                  onChange={(v) => {
                    // Przesuwamy koniec o tę samą deltę, żeby czas gry się nie
                    // zmienił — TYLKO gdy koniec jest w ogóle ustawiony. Zmiana
                    // końca (pole obok) nigdy nie rusza początku — jednokierunkowe
                    // celowo.
                    if (whenEnd) {
                      const diff = toMinutes(v) - toMinutes(whenTime);
                      const nowyKoniec = toMinutes(whenEnd) + diff;
                      if (nowyKoniec >= 0 && nowyKoniec < 24 * 60) setWhenEnd(fromMinutes(nowyKoniec));
                    }
                    setWhenTime(v);
                    setWhenConfirm(false);
                  }}
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Zakończenie</label>
                <TimeSelect value={whenEnd} allowEmpty onChange={setWhenEnd} />
              </div>
            </div>

            {laczniePowiadomieni > 0 && (
              <label className="mb-4 flex cursor-pointer select-none items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
                <input
                  type="checkbox"
                  checked={whenConfirm}
                  onChange={(e) => setWhenConfirm(e.target.checked)}
                  className="mt-0.5 rounded border-amber-300 text-primary-600 focus:ring-primary-500"
                />
                <span className="text-xs text-amber-800">
                  Wiem, że termin się zmienia. {konsekwencjeZmianyTerminu.join(' ')}
                </span>
              </label>
            )}

            <Button
              onClick={handleSaveWhen}
              isLoading={busy}
              disabled={!whenDate || !whenTime || (laczniePowiadomieni > 0 && !whenConfirm)}
              className="w-full"
            >
              Zapisz termin
            </Button>
          </div>
        </div>
        );
      })()}

      {visOpen && (
        <div
          className={`fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center ${WARSTWA.modal} p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]`}
          onClick={() => setVisOpen(false)}
        >
          <div className="relative w-full max-w-sm rounded-2xl bg-white p-6" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setVisOpen(false)}
              aria-label="Zamknij"
              className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
            <h3 className="mb-1 pr-8 font-semibold text-ink">Kto widzi ten mecz</h3>
            <p className="mb-4 text-xs text-slate-500">
              Zmiana działa od razu, także dla osób, które już mają link.
            </p>

            <div className="space-y-2">
              {([
                {
                  value: 'public' as const,
                  icon: <Globe className="h-4 w-4 shrink-0 text-slate-600" strokeWidth={2.25} />,
                  label: 'Publiczny',
                  desc: 'Widoczne na liście meczów, dołączyć może każdy, także bez konta.',
                },
                {
                  value: 'private' as const,
                  icon: <Lock className="h-4 w-4 shrink-0 text-slate-600" strokeWidth={2.25} />,
                  label: 'Prywatny',
                  desc: 'Nie pojawia się na liście. Wchodzą zaproszeni, ekipa i osoby z linkiem lub kodem.',
                },
              ]).map((opt) => {
                const wybrane = event.visibility === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleSetVisibility(opt.value)}
                    disabled={busy}
                    className={[
                      'flex w-full items-start gap-2.5 rounded-xl border p-3 text-left transition-colors disabled:opacity-60',
                      wybrane
                        ? 'border-primary-500 bg-primary-50'
                        : 'border-slate-300 hover:border-slate-400',
                    ].join(' ')}
                  >
                    {opt.icon}
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 text-sm font-medium text-slate-900">
                        {opt.label}
                        {wybrane && <Check className="h-3.5 w-3.5 text-primary-600" strokeWidth={3} />}
                      </span>
                      <span className="mt-0.5 block text-xs text-slate-500">{opt.desc}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            {event.visibility === 'public' && confirmed.length > 0 && (
              <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                Na mecz zapisało się już{' '}
                <span className="font-semibold">
                  {withCount(confirmed.length, 'osoba', 'osoby', 'osób')}
                </span>
                . Zmiana na prywatny nikogo nie wypisuje, po prostu nowi nie znajdą meczu na liście.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Venue details for a hand-typed location — it has no venue page, so the
          address and directions live in a small modal instead of a dead chip. */}
      {venueInfoOpen && (
        <div
          className={`fixed inset-0 ${WARSTWA.modal} flex items-end justify-center bg-black/50 p-4 sm:items-center`}
          onClick={() => setVenueInfoOpen(false)}
        >
          <div className="relative w-full max-w-sm rounded-2xl bg-white p-6" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setVenueInfoOpen(false)}
              aria-label="Zamknij"
              className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
            <h3 className="mb-1 pr-8 font-semibold text-ink">{eventLoc.primary}</h3>
            {eventLoc.secondary && <p className="text-sm text-slate-500">{eventLoc.secondary}</p>}
            <p className="mt-3 text-xs text-slate-400">
              Miejsce wpisane ręcznie przez organizatora, nie ma go w katalogu boisk.
            </p>
            {event.lat && event.lng && (
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${event.lat},${event.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl bg-primary-700 px-4 py-2.5 text-sm font-bold text-white transition active:scale-95"
              >
                <Navigation className="h-4 w-4" strokeWidth={2.25} /> Nawiguj
              </a>
            )}
          </div>
        </div>
      )}

      {/* Leave confirmation */}
      {leaveConfirmOpen && myEntry && (
        <div
          className={`fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center ${WARSTWA.modal} p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]`}
          onClick={() => setLeaveConfirmOpen(false)}
        >
          <div className="relative bg-white rounded-2xl p-6 w-full max-w-sm max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            {/* Explicit close: tapping the backdrop already cancels, but that's
                invisible — and "Zostań" as the only way out reads like a trap. */}
            <button
              type="button"
              onClick={() => setLeaveConfirmOpen(false)}
              aria-label="Zamknij"
              className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
            <h3 className="font-semibold text-ink mb-1 pr-8">
              {myMaybe ? 'Przestać obserwować?' : amIReserve ? 'Wypisać się z rezerwy?' : 'Wypisać się z meczu?'}
            </h3>
            <p className="text-sm text-slate-500 mb-5">
              {myMaybe
                ? 'Mecz zniknie z Twoich meczów. Możesz zacząć obserwować ponownie.'
                : amIReserve
                  ? 'Znikniesz z listy rezerwowej i nie dostaniesz propozycji, gdy zwolni się miejsce. Możesz zapisać się ponownie, ale na koniec kolejki.'
                  : 'Twoje miejsce zwolni się i może je zająć ktoś z listy rezerwowej.'}
            </p>
            <div className="space-y-2">
              <Button
                onClick={() => { setLeaveConfirmOpen(false); handleRemove(myEntry.id, 'Wypisano Cię z meczu'); }}
                isLoading={busy}
                className="w-full bg-red-600 hover:bg-red-700"
              >
                {myMaybe ? 'Przestań obserwować' : 'Wypisz mnie'}
              </Button>
              {/* Leaving is rarely "I'm out for good" — usually it's "not sure
                  any more". Observing keeps the match in their list instead of
                  dropping it out of sight entirely. */}
              {!myMaybe && (
                <Button
                  variant="outline"
                  onClick={() => { setLeaveConfirmOpen(false); handleLeaveAndObserve(myEntry.id); }}
                  disabled={busy}
                  className="w-full"
                >
                  <Eye className="h-4 w-4" /> Wypisz mnie, ale obserwuj
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Join confirmation — role choice + explicit confirm so nobody signs up by accident */}
      {joinDialogOpen && user && (
        <div
          className={`fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center ${WARSTWA.modal} p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]`}
          onClick={() => setJoinDialogOpen(false)}
        >
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-semibold text-ink mb-1">
              {joinAsReserve ? 'Zapisać się na listę rezerwową?' : 'Zapisać się na mecz?'}
            </h3>
            <p className="text-sm text-slate-500 mb-4">
              {sportEmoji(event.sport)} {eventDisplayTitle(event)}
              {eventLoc.primary ? ` · ${eventLoc.primary}` : ''}
            </p>

            {event.requireApproval && !joinAsReserve && !isOwner && (
              <p className="mb-4 rounded-lg bg-blue-50 border border-blue-200 px-3 py-2 text-xs font-medium text-blue-700">
                Organizator musi zaakceptować Twoją prośbę, zanim wejdziesz do składu.
              </p>
            )}

            {/* „Wymagaj numeru telefonu” (migracja `198`). Mówi wprost, KTO
                zobaczy numer i PO CO: to jest moment zgody, nie formalność. */}
            {wymagaTelefonuOdMnie && (
              <div className="mb-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-2">Numer telefonu</p>
                {mojNumer ? (
                  <p className="text-sm text-slate-600">
                    Organizator zobaczy Twój numer <span className="font-semibold text-ink">{mojNumer}</span>, żeby zadzwonić w sprawie meczu.
                  </p>
                ) : (
                  <>
                    <input
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      value={joinPhone}
                      onChange={(e) => { setJoinPhone(e.target.value); setJoinPhoneError(null); }}
                      placeholder="np. 501234567"
                      maxLength={16}
                      className="w-full px-4 py-2.5 border border-slate-300 rounded-xl bg-white text-ink focus:ring-2 focus:ring-primary-500 outline-none"
                    />
                    {joinPhoneError && <p className="mt-1 text-xs text-red-600">{joinPhoneError}</p>}
                    <p className="mt-1.5 text-[11px] text-slate-400">
                      Organizator wymaga numeru, żeby móc zadzwonić w sprawie meczu (zmiana godziny, miejsca, czy wpadasz). Zobaczy go tylko organizator. Numer zapisze się w Twoim profilu, usuniesz go tam w każdej chwili.
                    </p>
                  </>
                )}
              </div>
            )}

            {/* Komplet w WYBRANEJ roli — zanim ktoś kliknie „Zapisz mnie".
                Bez tego jedyną informacją o rezerwie był komunikat po zapisie,
                a przy meczu z bramkarzami licznik „zostały 2 miejsca" mógł
                dotyczyć wyłącznie drugiej roli. */}
            {!event.requireApproval && rolaPelna && (
              <p className="mb-4 rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700">
                {joinRole === 'goalkeeper'
                  ? 'Bramkarze mają już komplet.'
                  : gkEnabled ? 'W polu jest już komplet.' : 'Mecz ma już komplet.'}
                {/* Bez rezerwy nie ma czego zapowiadać — a obietnica „zapiszesz
                    się na listę rezerwową" kończyła się odmową z wyzwalacza
                    `pilnuj_wylaczonej_rezerwy()` dopiero po kliknięciu. Przy
                    bramkarzach `isFull` liczy sam skład, więc pełna JEDNA rola
                    przy wolnym polu przechodziła przez pasek na dole. */}
                {event.reserveEnabled ? (
                  <>
                    {' '}Zapiszesz się na <span className="font-bold">listę rezerwową</span> jako{' '}
                    <span className="font-bold">{pozycjaPoZapisieWKolejce}.</span> w kolejce, wejdziesz, gdy ktoś się wypisze.
                  </>
                ) : (
                  <> Ten mecz nie prowadzi listy rezerwowej, więc w tej roli zapisy są zamknięte.
                    {gkEnabled && joinRole === 'goalkeeper' ? ' Sprawdź, czy jest miejsce w polu.' : ''}</>
                )}
              </p>
            )}

            {/* Role chooser — only when the event distinguishes goalkeepers */}
            {gkEnabled && (
              <div className="mb-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-2">Twoja rola</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setJoinRole('player')}
                    className={[
                      'h-12 rounded-xl border text-sm font-semibold transition-colors',
                      joinRole === 'player'
                        ? 'border-primary-600 bg-primary-50 text-primary-700'
                        : 'border-slate-200 text-slate-600 hover:border-slate-300',
                    ].join(' ')}
                  >
                    ⚽ Zawodnik
                  </button>
                  <button
                    onClick={() => setJoinRole('goalkeeper')}
                    className={[
                      'h-12 rounded-xl border text-sm font-semibold transition-colors',
                      joinRole === 'goalkeeper'
                        ? 'border-primary-600 bg-primary-50 text-primary-700'
                        : 'border-slate-200 text-slate-600 hover:border-slate-300',
                    ].join(' ')}
                  >
                    🧤 Bramkarz
                  </button>
                </div>
                {joinRole === 'goalkeeper' && gkFull && !joinAsReserve && (
                  <p className="mt-2 text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    Jest już {gkCount} bramkarzy, dołączysz jako rezerwa.
                  </p>
                )}
              </div>
            )}

            {/* Sports card — only when the event actually offers a discount for one */}
            {event.costGrosze > 0 && event.acceptedSportsCards.length > 0 && (
              <div className="mb-4">
                <label className="flex items-center gap-2 text-sm text-ink select-none cursor-pointer">
                  <input
                    type="checkbox"
                    checked={joinHasSportsCard}
                    onChange={(e) => {
                      setJoinHasSportsCard(e.target.checked);
                      // Auto-pick when there's only one accepted card — nothing to choose.
                      setJoinSportsCardProvider(
                        e.target.checked && event.acceptedSportsCards.length === 1
                          ? event.acceptedSportsCards[0]
                          : undefined,
                      );
                    }}
                    className="rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                  />
                  Mam kartę sportową
                </label>
                <p className="mt-1 ml-6 text-xs text-slate-500">
                  Akceptowane: {event.acceptedSportsCards.map((c) => sportsCardLabel(c, event.sportsCardOtherName)).join(', ')}
                </p>
                {joinHasSportsCard && event.acceptedSportsCards.length > 1 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {event.acceptedSportsCards.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setJoinSportsCardProvider(c)}
                        className={[
                          'rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
                          joinSportsCardProvider === c
                            ? 'border-primary-600 bg-primary-50 text-primary-700'
                            : 'border-slate-200 text-slate-600 hover:border-slate-300',
                        ].join(' ')}
                      >
                        {sportsCardLabel(c, event.sportsCardOtherName)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Payment method — how you'll settle up with the organizer */}
            {event.costGrosze > 0 && event.acceptedPaymentMethods.length > 0 && (
              <div className="mb-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-2">Jak zapłacisz?</p>
                <div className="flex flex-wrap gap-2">
                  {event.acceptedPaymentMethods.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setJoinPaymentMethod(m)}
                      aria-pressed={joinPaymentMethod === m}
                      className={[
                        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
                        joinPaymentMethod === m
                          ? 'border-primary-600 bg-primary-50 text-primary-700'
                          : 'border-slate-200 text-slate-600 hover:border-slate-300',
                      ].join(' ')}
                    >
                      {PAYMENT_METHOD_LABELS[m]}
                      {joinPaymentMethod === m && (
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                  ))}
                </div>
                {joinPaymentMethod === 'blik' && (
                  <p className="mt-2 text-xs text-slate-500">
                    {event.blikPhone ? (
                      <>BLIK na numer: <span className="font-semibold text-ink">{event.blikPhone}</span></>
                    ) : (
                      // Y-3: Numer należy do organizatora i od migracji `120` czyta go
                      // wyłącznie skład (RLS na `event_blik`). Wariant A (decyzja D-9):
                      // tekst mówi prawdę — numer jest widoczny na godzinę przed meczem
                      // (reguła migracji `163`), nie od razu po zapisaniu.
                      <>Numer do BLIKA zobaczysz na godzinę przed meczem, w zakładce Rozliczenia.</>
                    )}
                  </p>
                )}
              </div>
            )}

            {/* Cost */}
            {(() => {
              const price = priceForParticipant(event.costGrosze, event.sportsCardDiscountGrosze, joinHasSportsCard);
              return (
                <div className="rounded-xl bg-slate-50 px-4 py-3 mb-5 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Koszt</span>
                    {price.discountApplied ? (
                      <span className="flex items-center gap-1.5">
                        <span className="text-slate-400 line-through">{costPln}</span>
                        <span className="font-semibold text-green-700">{zl(price.priceGrosze)}</span>
                      </span>
                    ) : (
                      <span className="font-semibold text-ink">{costPln ?? 'Za darmo'}</span>
                    )}
                  </div>
                  {price.discountUnspecified && (
                    <p className="mt-1.5 text-xs text-amber-700">
                      Karta sportowa daje zniżkę, o dokładną kwotę zapytaj organizatora.
                    </p>
                  )}
                </div>
              );
            })()}

            {brakWyboruPlatnosci && (
              <p className="mb-2 text-center text-xs font-medium text-slate-500">
                Wybierz sposób płatności, żeby się zapisać.
              </p>
            )}

            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setJoinDialogOpen(false)} className="flex-1">
                Anuluj
              </Button>
              <Button
                onClick={async () => {
                  // Numer sprawdzamy i zapisujemy PRZED zamknięciem okna:
                  // błąd pod polem jest czytelny tylko wtedy, gdy pole widać.
                  setBusy(true);
                  const mamNumer = await upewnijSieNumeru();
                  setBusy(false);
                  if (!mamNumer) return;
                  setJoinDialogOpen(false);
                  handleJoin(joinRole === 'goalkeeper');
                }}
                isLoading={busy}
                disabled={brakWyboruPlatnosci || (wymagaTelefonuOdMnie && mojNumer === undefined)}
                // E2 (audyt Lovable): ten sam kolor co przycisk na pasku, który
                // otworzył to okno. Zielony był tu drugim „głównym" kolorem.
                variant={event.requireApproval && !isFull ? 'akceptacja' : 'accent'}
                className="flex-1"
              >
                Zapisz mnie
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Guest self-signup dialog */}
      {joinAsGuestDialogOpen && (
        <div
          className={`fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center ${WARSTWA.modal} p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]`}
          onClick={() => setJoinAsGuestDialogOpen(false)}
        >
          <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 w-full max-w-sm max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-semibold text-ink mb-1">
              Dołącz do meczu bez logowania
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
              {sportEmoji(event.sport)} {eventDisplayTitle(event)}
              {/* Lovable audit A5: the form covers the page, so the day and hour
                  have to be visible here, not only behind the overlay. */}
              <span className="block font-semibold text-slate-700 dark:text-slate-200">
                {zWielkiejLitery(dataPelna.replace(',', ''))}{timeStr ? `, ${timeStr.replace('–', ' do ')}` : ''}
              </span>
              {eventLoc.primary ? <span className="block">{eventLoc.primary}</span> : null}
            </p>

            {event.requireApproval && (
              <p className="mb-4 rounded-lg bg-blue-50 border border-blue-200 px-3 py-2 text-xs font-medium text-blue-700">
                Organizator musi zaakceptować Twoją prośbę, zanim wejdziesz do składu.
              </p>
            )}

            {/* Imię i e-mail */}
            <div className="mb-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-400 mb-1.5">
                  Imię i nazwisko
                </label>
                <input
                  type="text"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="np. Jan Kowalski"
                  maxLength={80}
                  className="w-full px-4 py-2.5 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-700 text-ink focus:ring-2 focus:ring-primary-500 outline-none"
                  disabled={guestBusy}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-400 mb-1.5">
                  E-mail
                </label>
                <input
                  type="email"
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                  placeholder="twoj@email.pl"
                  className="w-full px-4 py-2.5 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-700 text-ink focus:ring-2 focus:ring-primary-500 outline-none"
                  disabled={guestBusy}
                />
                {/* F-6 (docs/faza1-organizator-plan.md): pole samo w sobie
                    wygląda jak rejestracja i newsletter, dokładnie ten sam
                    mur, który organizator próbuje przebić linkiem „bez konta".
                    E-mail zostaje WYMAGANY — bez niego gość nie dowie się
                    o odwołaniu meczu (`O-36`/`P-3`), zmienia się wyłącznie to,
                    co widać. Y-7: Tekst wymienia przypomnienie jeśli jeszcze czasu. */}
                <p className="mt-1.5 text-[11px] text-slate-400">
                  {(() => {
                    const harmonogram = harmonogramMeczu(event, [...regulars, ...reserves]);
                    const mayPrzypomnienie = harmonogram.some((p) => p.klucz === 'przypomnienie');
                    return mayPrzypomnienie
                      ? 'Tylko do wiadomości o tym meczu: przypomnienie dzień wcześniej, zmiana, odwołanie, zwolnione miejsce. Bez hasła i bez zakładania konta.'
                      : 'Tylko do wiadomości o tym meczu: zmiana, odwołanie, zwolnione miejsce. Bez hasła i bez zakładania konta.';
                  })()}
                </p>
              </div>
              {event.requirePhone && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-400 mb-1.5">
                    Numer telefonu
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    placeholder="np. 501234567"
                    maxLength={16}
                    className="w-full px-4 py-2.5 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-700 text-ink focus:ring-2 focus:ring-primary-500 outline-none"
                    disabled={guestBusy}
                  />
                  <p className="mt-1.5 text-[11px] text-slate-400">
                    Organizator wymaga numeru, żeby móc zadzwonić w sprawie meczu. Zobaczy go tylko organizator.
                  </p>
                </div>
              )}
              {smsCzynne && (
                <ZgodaSms
                  etykieta="Chcę też SMS, gdy mecz się zmieni albo odwoła"
                  opis="Tylko o tym meczu, także gdy zwolni się miejsce z rezerwy. Wyłączysz to jednym kliknięciem."
                  zgoda={smsZgodaGoscia}
                  onZgoda={setSmsZgodaGoscia}
                  numer={guestPhone}
                  onNumer={setGuestPhone}
                  bezPola={event.requirePhone}
                  disabled={guestBusy}
                />
              )}
            </div>

            {/* Komplet w wybranej roli — ta sama zapowiedź co w dialogu dla
                zalogowanych (linie ok. 3140–3151), tylko liczona z `guestRole`. */}
            {guestRolaPelna && (
              <p className="mb-4 rounded-lg border border-slate-300 bg-slate-100 dark:border-slate-600 dark:bg-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                {guestRole === 'goalkeeper'
                  ? 'Bramkarze mają już komplet.'
                  : gkEnabled ? 'W polu jest już komplet.' : 'Mecz ma już komplet.'}
                {event.reserveEnabled ? (
                  <>
                    {' '}Zapiszesz się na <span className="font-bold">listę rezerwową</span> jako{' '}
                    <span className="font-bold">{guestPozycjaWKolejce}.</span> w kolejce, wejdziesz, gdy ktoś się wypisze.
                  </>
                ) : (
                  <> Ten mecz nie prowadzi listy rezerwowej, więc w tej roli zapisy są zamknięte.
                    {gkEnabled && guestRole === 'goalkeeper' ? ' Sprawdź, czy jest miejsce w polu.' : ''}</>
                )}
              </p>
            )}

            {/* Role — tylko gdy `gkEnabled` */}
            {gkEnabled && (
              <div className="mb-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-2">Twoja rola</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setGuestRole('player')}
                    disabled={guestBusy}
                    className={[
                      'h-10 rounded-xl border text-sm font-semibold transition-colors disabled:opacity-50',
                      guestRole === 'player'
                        ? 'border-primary-600 bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300'
                        : 'border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:border-slate-300',
                    ].join(' ')}
                  >
                    ⚽ Zawodnik
                  </button>
                  <button
                    onClick={() => setGuestRole('goalkeeper')}
                    disabled={guestBusy}
                    className={[
                      'h-10 rounded-xl border text-sm font-semibold transition-colors disabled:opacity-50',
                      guestRole === 'goalkeeper'
                        ? 'border-primary-600 bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300'
                        : 'border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:border-slate-300',
                    ].join(' ')}
                  >
                    🧤 Bramkarz
                  </button>
                </div>
                {guestRole === 'goalkeeper' && gkFull && (
                  <p className="mt-2 text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    Jest już {gkCount} bramkarzy, dołączysz jako rezerwa.
                  </p>
                )}
              </div>
            )}

            {/* Karta sportowa — to samo pole co w oknie dla zalogowanego.
                Wcześniej gość go nie dostawał wcale: mecz przyjmujący
                Multisport pokazywał gościowi pełną cenę, a organizator nie
                wiedział, że gość wejdzie na kartę. Zgłoszone z produkcji. */}
            {event.costGrosze > 0 && event.acceptedSportsCards.length > 0 && (
              <div className="mb-4">
                <label className="flex items-center gap-2 text-sm text-ink select-none cursor-pointer">
                  <input
                    type="checkbox"
                    checked={guestHasSportsCard}
                    disabled={guestBusy}
                    onChange={(e) => {
                      setGuestHasSportsCard(e.target.checked);
                      setGuestSportsCardProvider(
                        e.target.checked && event.acceptedSportsCards.length === 1
                          ? event.acceptedSportsCards[0]
                          : undefined,
                      );
                    }}
                    className="rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                  />
                  Mam kartę sportową
                </label>
                <p className="mt-1 ml-6 text-xs text-slate-500 dark:text-slate-400">
                  Akceptowane: {event.acceptedSportsCards.map((c) => sportsCardLabel(c, event.sportsCardOtherName)).join(', ')}
                </p>
                {guestHasSportsCard && event.acceptedSportsCards.length > 1 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {event.acceptedSportsCards.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setGuestSportsCardProvider(c)}
                        disabled={guestBusy}
                        className={[
                          'rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50',
                          guestSportsCardProvider === c
                            ? 'border-primary-600 bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300'
                            : 'border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:border-slate-300',
                        ].join(' ')}
                      >
                        {sportsCardLabel(c, event.sportsCardOtherName)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Metoda płatności — tylko gdy `costGrosze > 0` */}
            {event.costGrosze > 0 && event.acceptedPaymentMethods.length > 0 && (
              <div className="mb-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-2">Jak zapłacisz?</p>
                <div className="flex flex-wrap gap-2">
                  {event.acceptedPaymentMethods.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setGuestPaymentMethod(m)}
                      disabled={guestBusy}
                      className={[
                        'rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50',
                        guestPaymentMethod === m
                          ? 'border-primary-600 bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300'
                          : 'border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:border-slate-300',
                      ].join(' ')}
                    >
                      {PAYMENT_METHOD_LABELS[m]}
                    </button>
                  ))}
                </div>
                {/* Gość bez konta numeru BLIK tu NIE zobaczy: RLS na
                    `event_blik` (120) nie oddaje go anonimowi. Dawna linia
                    „BLIK na numer:” nie renderowała się więc nigdy i gość
                    wybierający BLIK nie dostawał ani słowa. Numer pokazuje
                    strona jego wpisu, na tej samej zasadzie co kontu
                    (migracja 163, W-4, docs/faza1-przejscie-e2e-plan.md). */}
                {guestPaymentMethod === 'blik' && (
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    Numer do BLIKA zobaczysz godzinę przed meczem pod linkiem do swojego zapisu (przyjdzie też mailem).
                  </p>
                )}
              </div>
            )}

            {/* Kwota WPROST, jak w oknie dla zalogowanego („Koszt”). Wcześniej
                gość wybierał sposób płatności, nie widząc, ile zapłaci.
                Cena przez `priceForParticipant()`, jak wszędzie: zniżka za
                kartę sportową musi być widać TUTAJ, nie dopiero po zapisie. */}
            {event.costGrosze > 0 && (() => {
              const price = priceForParticipant(event.costGrosze, event.sportsCardDiscountGrosze, guestHasSportsCard);
              return (
                <div className="mb-4 rounded-xl bg-slate-50 px-4 py-3 text-sm dark:bg-slate-700/50">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Koszt</span>
                    {price.discountApplied ? (
                      <span className="flex items-center gap-1.5">
                        <span className="text-slate-400 line-through">{zl(event.costGrosze)}</span>
                        <span className="font-semibold text-green-700">{zl(price.priceGrosze)}</span>
                      </span>
                    ) : (
                      <span className="font-semibold text-ink">{zl(event.costGrosze)}</span>
                    )}
                  </div>
                  {price.discountUnspecified && (
                    <p className="mt-1.5 text-xs text-amber-700">
                      Karta sportowa daje zniżkę, o dokładną kwotę zapytaj organizatora.
                    </p>
                  )}
                </div>
              );
            })()}

            {/* Czego brakuje do zapisu — WPROST, zamiast wyszarzonego przycisku
                bez słowa wyjaśnienia. Zgłoszone z audytu UX: „użytkownik może
                myśleć, że aplikacja się zawiesiła albo przycisk nie działa".
                Zdanie pokazuje się dopiero, gdy czegoś faktycznie brakuje —
                przy komplecie pól znika, żeby nie strofować kogoś, kto właśnie
                wszystko wypełnił. */}
            {(() => {
              // Zapisy zamknięte to NIE brak w formularzu — uzupełnianie pól
              // niczego tu nie odblokuje, więc „Uzupełnij…" byłoby myleniem.
              // Powód stoi już w zdaniu o komplecie wyżej.
              if (guestRolaPelna && !event.reserveEnabled) return null;
              const braki: string[] = [];
              if (!guestName.trim()) braki.push('imię');
              if (!guestEmail.trim()) braki.push('e-mail');
              if ((event.requirePhone || (smsCzynne && smsZgodaGoscia)) && !guestPhone.trim()) braki.push('numer telefonu');
              // Only when there is something to choose: a paid match with no
              // payment method (the creator warns, it does not block) used to
              // leave a guest with a disabled button and nothing to pick.
              if (event.costGrosze > 0 && event.acceptedPaymentMethods.length > 0 && !guestPaymentMethod) braki.push('sposób płatności');
              if (braki.length === 0) return null;
              const lista = braki.length === 1
                ? braki[0]
                : `${braki.slice(0, -1).join(', ')} i ${braki[braki.length - 1]}`;
              return (
                <p className="mb-3 text-center text-xs text-slate-500 dark:text-slate-400">
                  Uzupełnij {lista}, żeby się zapisać.
                </p>
              );
            })()}
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => setJoinAsGuestDialogOpen(false)}
                className="flex-1"
                disabled={guestBusy}
              >
                Anuluj
              </Button>
              <Button
                onClick={handleJoinAsGuest}
                isLoading={guestBusy}
                disabled={!guestName.trim() || !guestEmail.trim() || (event.costGrosze > 0 && event.acceptedPaymentMethods.length > 0 && !guestPaymentMethod)
                  || ((event.requirePhone || (smsCzynne && smsZgodaGoscia)) && !guestPhone.trim())
                  || (guestRolaPelna && !event.reserveEnabled)}
                variant={event.requireApproval && !isFull ? 'akceptacja' : 'accent'}
                className="flex-1"
              >
                Zapisz się
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Nad oknem zapisu: ta sama warstwa, później w drzewie. */}
      {oknoKodu}

      {/* Window after a logged-in join (Lovable 21.12, P2). */}
      {oknoPoZapisie && (
        <div
          className={`fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center ${WARSTWA.modal} p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]`}
          onClick={() => setOknoPoZapisie(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="okno-po-zapisie-tytul"
            className="bg-white dark:bg-slate-800 rounded-2xl p-6 w-full max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
            data-okno-po-zapisie
          >
            <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-[0.12em] text-primary-700 dark:text-primary-400">
              <Check className="h-3.5 w-3.5" /> Zapis przyjęty
            </p>
            <h2 id="okno-po-zapisie-tytul" className="mt-1 font-display text-xl font-bold text-ink">
              {oknoPoZapisie.bramkarz ? 'Jesteś w składzie, na bramce' : 'Jesteś w składzie'}
            </h2>
            <div className="mt-4 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700">
              <p className="font-semibold text-ink">{eventDisplayTitle(event)}</p>
              <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                {zWielkiejLitery(dataPelna.replace(',', ''))}{timeStr ? `, ${timeStr.replace('–', ' do ')}` : ''}
              </p>
              {miejsceKrotko(event) && <p className="text-slate-600 dark:text-slate-300">{miejsceKrotko(event)}</p>}
              {event.costGrosze > 0 && (
                <div className="mt-2.5 flex items-baseline justify-between gap-3 border-t border-slate-200 pt-2.5 dark:border-slate-700">
                  <span className="text-slate-500 dark:text-slate-400">Płacisz organizatorowi</span>
                  <span className="shrink-0 font-bold text-ink">
                    {zl(priceForParticipant(event.costGrosze, event.sportsCardDiscountGrosze, joinHasSportsCard).priceGrosze)}
                    {joinPaymentMethod ? ` · ${joinPaymentMethod === 'blik' ? PAYMENT_METHOD_LABELS.blik : PAYMENT_METHOD_LABELS[joinPaymentMethod].toLowerCase()}` : ''}
                  </span>
                </div>
              )}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {/* Same Google / .ics choice as the "Kiedy i gdzie" card. */}
              <PrzyciskKalendarza
                onGoogle={handleGoogleKalendarz}
                onPlik={handleDoKalendarza}
                podpis="Do kalendarza"
                klasa="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 text-sm font-semibold text-ink transition hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-700"
              />
              <button
                type="button"
                onClick={handleShare}
                className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-300 text-sm font-semibold text-ink transition hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-700"
              >
                <Share2 className="h-4 w-4" /> Zaproś kolegę
              </button>
            </div>
            <button
              type="button"
              onClick={() => setOknoPoZapisie(null)}
              className="mt-4 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-accent-500 text-[15px] font-bold text-[#1a1205] transition hover:bg-accent-400 active:scale-[0.98]"
            >
              Gotowe, pokaż mecz
            </button>
          </div>
        </div>
      )}

      {/* Account prompt after guest join */}
      {showAccountPrompt && newUserClaimToken && (
        <div
          className={`fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center ${WARSTWA.modal} p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]`}
          onClick={() => setShowAccountPrompt(false)}
        >
          <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 w-full max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-display text-xl font-bold text-ink">
              {newUserAlreadyJoined
                // Bez rodzaju, jak reszta okna (X-11) — „dołączyłeś" zakłada
                // mężczyznę, a to jedyne zdanie w tym oknie, które to robiło.
                ? 'Ten zapis już jest na liście.'
                : newUserPending
                  ? 'Prośba wysłana, czeka na akceptację.'
                  : newUserIsReserve ? 'Jesteś na liście rezerwowej' : 'Jesteś w składzie'}
            </h2>
            {newUserHasAccount ? (
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Ten e-mail ma już konto w Bojo. Zaloguj się, żeby zobaczyć więcej szczegółów, przypiszemy ten zapis do Ciebie.
              </p>
            ) : (
              <>
                {/* Lovable review 21.12 (P2): the guest has just done what they
                    came for. They learn what they pay and how, close the window
                    with ONE main action, and the account is one calm prompt
                    below (details only after a tap). Before: six stacked
                    actions and three names for one thing (konto, profil,
                    profil gracza). */}
                <div className="mt-4 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700" data-podsumowanie-zapisu>
                  <p className="font-semibold text-ink">{eventDisplayTitle(event)}</p>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                    {zWielkiejLitery(dataPelna.replace(',', ''))}{timeStr ? `, ${timeStr.replace('–', ' do ')}` : ''}
                  </p>
                  {miejsceKrotko(event) && <p className="text-slate-600 dark:text-slate-300">{miejsceKrotko(event)}</p>}
                  {event.costGrosze > 0 && (
                    <div className="mt-2.5 flex items-baseline justify-between gap-3 border-t border-slate-200 pt-2.5 dark:border-slate-700" data-kwota-po-zapisie>
                      <span className="text-slate-500 dark:text-slate-400">
                        {newUserPending || newUserIsReserve ? 'Koszt, gdy wejdziesz do składu' : 'Płacisz organizatorowi'}
                      </span>
                      <span className="shrink-0 font-bold text-ink">
                        {zl(priceForParticipant(event.costGrosze, event.sportsCardDiscountGrosze, false).priceGrosze)}
                        {guestPaymentMethod ? ` · ${guestPaymentMethod === 'blik' ? PAYMENT_METHOD_LABELS.blik : PAYMENT_METHOD_LABELS[guestPaymentMethod].toLowerCase()}` : ''}
                      </span>
                    </div>
                  )}
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {/* Same Google / .ics choice as the "Kiedy i gdzie" card. */}
                  <PrzyciskKalendarza
                    onGoogle={handleGoogleKalendarz}
                    onPlik={handleDoKalendarza}
                    podpis="Do kalendarza"
                    klasa="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 text-sm font-semibold text-ink transition hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-700"
                  />
                  <button
                    type="button"
                    onClick={handleShare}
                    className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-300 text-sm font-semibold text-ink transition hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-700"
                  >
                    <Share2 className="h-4 w-4" /> Zaproś kolegę
                  </button>
                </div>
                {newUserEmail && (
                  <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                    {/* Review 2026-12-20 (D): the reserve was told about a
                        reminder before the match, as if it had a place. The
                        guest mail `oferta` (powiadom-goscia) is what matters. */}
                    {newUserPending
                      ? `Gdy organizator przyjmie prośbę, napiszemy na ${newUserEmail}.`
                      : newUserIsReserve
                        ? `To jeszcze nie miejsce w składzie. Gdy się zwolni, napiszemy na ${newUserEmail} z ofertą i terminem decyzji.`
                        : `Przypomnienie przed meczem wyślemy na ${newUserEmail}.`}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => setShowAccountPrompt(false)}
                  disabled={accountBusy}
                  className="mt-4 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-accent-500 text-[15px] font-bold text-[#1a1205] transition hover:bg-accent-400 active:scale-[0.98] disabled:opacity-50"
                  data-gotowe-po-zapisie
                >
                  Gotowe, pokaż mecz
                </button>
                {!kontoPoZapisieOtwarte && (
                  <button
                    type="button"
                    onClick={() => setKontoPoZapisieOtwarte(true)}
                    className="mt-3 flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-left transition hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-700/50"
                    data-zacheta-konta
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-bold text-ink">Grasz częściej?</span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">Z kontem zapisujesz się jednym kliknięciem.</span>
                    </span>
                    <span className="shrink-0 text-sm font-bold text-primary-700 dark:text-primary-400">Załóż konto ›</span>
                  </button>
                )}
              </>
            )}

            {/* Benefits only for people WITHOUT an account, and only after they
                asked for them ("Grasz częściej?"). One source with
                `/gracz/przejmij/[token]` (`content/kontoGoscia.ts`, F-6). */}
            {!newUserHasAccount && kontoPoZapisieOtwarte && (
              <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-700">
                <p className="text-base font-bold text-ink">Załóż konto w 30 sekund</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{newUserPending
                    ? 'Nie musisz, prośba już wysłana. Konto daje:'
                    : newUserIsReserve
                      ? 'Nie musisz, miejsce w kolejce już masz. Konto daje:'
                      : 'Nie musisz, zapis już jest. Konto daje:'}</p>
                <ul className="mt-2.5 space-y-2 text-xs text-slate-700 dark:text-slate-300">
                  {KORZYSCI_KONTA.map((korzysc) => (
                    <li key={korzysc} className="flex gap-2">
                      <Check className="h-4 w-4 text-primary-600 dark:text-primary-400 shrink-0 mt-0.5" />
                      <span>{korzysc}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {(newUserHasAccount || kontoPoZapisieOtwarte) && (<>
            {/* Potwierdzenie przez Google — natychmiastowe, jeden klik */}
            <div className="mt-5 space-y-2">
              <button
                onClick={() => {
                  signInWithGoogle(`/gracz/przejmij/${newUserClaimToken}?auto=1`);
                  setShowAccountPrompt(false);
                }}
                disabled={accountBusy}
                className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-ink font-semibold transition hover:bg-slate-50 dark:hover:bg-slate-600 disabled:opacity-50"
              >
                {newUserHasAccount ? 'Zaloguj przez Google' : 'Załóż konto przez Google'}
              </button>

              <div className="flex items-center gap-2 py-1">
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-600" />
                <span className="text-[11px] uppercase tracking-wide text-slate-400">lub</span>
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-600" />
              </div>

              {/* Hasło wystarczy — imię i e-mail mamy już z formularza zapisu.
                  Gdy signUpWithEmail wykryje, że ten e-mail ma już konto,
                  to samo pole przełącza się na logowanie zamiast rejestracji. */}
              {/* Gdy konto wykryła dopiero nieudana rejestracja — przy `has_account`
                  z RPC to samo mówi już podlinia nagłówka, więc nie dublujemy. */}
              {accountEmailTaken && !newUserHasAccount && (
                <p className="rounded-lg border border-slate-300 bg-slate-100 dark:border-slate-600 dark:bg-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  Ten e-mail ma już konto w Bojo, podaj hasło, żeby się zalogować i przypisać ten zapis do siebie.
                </p>
              )}
              <input
                type="password"
                value={accountPassword}
                onChange={(e) => { setAccountPassword(e.target.value); setAccountError(null); }}
                placeholder="Hasło (min. 6 znaków)"
                autoComplete={accountEmailTaken ? 'current-password' : 'new-password'}
                disabled={accountBusy}
                className="w-full px-4 py-2.5 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-700 text-ink focus:ring-2 focus:ring-primary-500 outline-none disabled:opacity-50"
              />
              {accountError && (
                <p className="text-xs text-red-600 dark:text-red-400">{accountError}</p>
              )}
              <button
                onClick={accountEmailTaken ? handleSignInFromGuest : handleCreateAccountFromGuest}
                disabled={accountBusy || accountPassword.length < 6}
                className="w-full h-11 rounded-xl bg-primary-700 hover:bg-primary-800 dark:bg-primary-600 dark:hover:bg-primary-700 text-white font-semibold transition disabled:opacity-50"
              >
                {accountEmailTaken
                  ? (accountBusy ? 'Loguję…' : 'Zaloguj się i przypisz zapis')
                  : (accountBusy ? 'Zakładam konto…' : 'Załóż konto')}
              </button>
            </div>

            </>)}

            {/* Skip, only on the short login screen: for a guest without an
                account "Gotowe, pokaż mecz" above is the way out. The old
                "Lub potwierdź tutaj" link is gone: it did not say what it
                confirmed (Lovable 21.12, P2). */}
            {newUserHasAccount && (
              <button
                onClick={() => setShowAccountPrompt(false)}
                disabled={accountBusy}
                className="mt-3 w-full text-xs text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 disabled:opacity-50"
              >
                Pomiń i zobacz skład bez logowania
              </button>
            )}

            {/* TRZECIE WYJŚCIE: wziąć link ze sobą.
                Konto to najlepsza droga i dlatego stoi wyżej — ale kto go teraz
                nie chce, wychodził stąd z niczym: bez linku, bez możliwości
                wypisania się, bez powiadomienia o odwołaniu meczu. Link
                zostaje zapisany także na tym urządzeniu (`zapamietajWpisGoscia`
                przy zapisie), a to jest kopia na wypadek innego telefonu. */}
            <button
              type="button"
              onClick={async () => {
                const url = linkPrzejeciaWpisu(newUserClaimToken);
                const text = `Twój zapis na mecz w Bojo: ${eventDisplayTitle({ title: event.title, sport: event.sport, maxPlayers: event.maxPlayers })}.\nTym linkiem sprawdzisz skład i wypiszesz się, gdyby coś wypadło.`;
                try {
                  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
                    await navigator.share({ title: 'Mój zapis w Bojo', text, url });
                  } else {
                    await navigator.clipboard.writeText(`${text}\n${url}`);
                    toast('Link do Twojego zapisu skopiowany');
                  }
                } catch { /* anulowane — nic nie pokazujemy, jak w shareEvent() */ }
              }}
              className="mt-3 flex w-full items-center justify-center gap-1.5 py-1 text-xs font-semibold text-slate-500 underline-offset-2 transition hover:underline dark:text-slate-400"
            >
              <LinkIcon className="h-3.5 w-3.5" /> Zapisz sobie link do swojego zapisu
            </button>
          </div>
        </div>
      )}

      {/* Adres już jest na liście tego meczu (pusty claim_token, migracja 211).
          Ten sam tekst dla wpisu gościa i dla konta: okno nie zdradza, czy adres
          ma konto. Link do wpisu gościa baza wysłała mailem na ten adres. */}
      {showAlreadyJoinedPrompt && (
        <div
          className={`fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center ${WARSTWA.modal} p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]`}
          onClick={() => setShowAlreadyJoinedPrompt(false)}
        >
          <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-display text-xl font-bold text-ink">
              Ten zapis już jest na liście.
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Link do tego zapisu jest w mailu od Bojo na ten adres. Nie widzisz go? Zajrzyj do spamu.
            </p>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Masz konto w Bojo? Zaloguj się, żeby zobaczyć swój zapis.
            </p>
            <div className="mt-5 space-y-2">
              <button
                onClick={() => {
                  const powrot = window.location.pathname;
                  window.location.href = `/logowanie?next=${encodeURIComponent(powrot)}`;
                }}
                className="w-full h-11 rounded-xl bg-primary-700 hover:bg-primary-800 dark:bg-primary-600 dark:hover:bg-primary-700 text-white font-semibold transition"
              >
                Zaloguj się
              </button>
            </div>
            <button
              onClick={() => setShowAlreadyJoinedPrompt(false)}
              className="mt-3 w-full text-xs text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
            >
              Pomiń i zobacz skład bez logowania
            </button>
          </div>
        </div>
      )}

      {/* Repeat game dialog */}
      {repeatOpen && (
        <div
          className={`fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center ${WARSTWA.modal} p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]`}
          onClick={() => setRepeatOpen(false)}
        >
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-semibold text-ink mb-1">Powtórz mecz</h3>
            <p className="text-sm text-slate-500 mb-4">
              Skopiuje wszystkie ustawienia do nowego meczu. Wybierz nową datę i godzinę,
              resztę, np. cenę czy widoczność, zmienisz później na nowym meczu.
            </p>
            <div className="space-y-3 mb-5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Data</label>
                <PoleDaty
                  value={repeatDate}
                  onChange={(e) => setRepeatDate(e.target.value)}
                  min={dzisLokalnie()}
                  aria-label="Data"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm focus-within:ring-2 focus-within:ring-primary-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Godzina</label>
                  <TimeSelect
                    value={repeatTime}
                    onChange={(v) => {
                      // Ten sam wzorzec co w modalu "Zmień termin": przesuwamy
                      // koniec o deltę, żeby zachować długość meczu. Zmiana
                      // końca (pole obok) nigdy nie rusza startu.
                      if (repeatEnd) {
                        const diff = toMinutes(v) - toMinutes(repeatTime);
                        const nowyKoniec = toMinutes(repeatEnd) + diff;
                        if (nowyKoniec >= 0 && nowyKoniec < 24 * 60) setRepeatEnd(fromMinutes(nowyKoniec));
                      }
                      setRepeatTime(v);
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Koniec</label>
                  <TimeSelect value={repeatEnd} allowEmpty onChange={setRepeatEnd} />
                </div>
              </div>
              <div className="flex items-center justify-between pt-1">
                <div>
                  <p className="text-sm font-medium text-slate-900">Biorę udział</p>
                  <p className="text-xs text-slate-500">Zapisz mnie jako uczestnika kopii</p>
                </div>
                <button
                  type="button"
                  onClick={() => setRepeatJoin((v) => !v)}
                  className={['relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors', repeatJoin ? 'bg-primary-600' : 'bg-slate-200'].join(' ')}
                  role="switch"
                  aria-checked={repeatJoin}
                >
                  <span className={['pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform', repeatJoin ? 'translate-x-5' : 'translate-x-0'].join(' ')} />
                </button>
              </div>
              {/* F-5 (docs/faza1-organizator-plan.md): bez tego „Powtórz mecz”
                  kończyło się pustym meczem — organizator znowu wklejał link
                  i czekał, aż każdy wejdzie sam. Mecz przypięty do grupy nie
                  ma tej kontrolki: tam powiadamia już wyzwalacz przy
                  utworzeniu nowego meczu w grupie — drugie zaproszenie
                  dublowałoby to samo powiadomienie. */}
              {event.groupId ? (
                <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-slate-600 dark:bg-slate-700 dark:text-slate-400">
                  Członkowie ekipy dostaną powiadomienie o nowym meczu.
                </p>
              ) : (
                <div className="flex items-center justify-between pt-1">
                  <div className="min-w-0 pr-3">
                    <p className="text-sm font-medium text-slate-900">Zaproś skład z tego meczu</p>
                    <p className="text-xs text-slate-500">
                      {(() => {
                        const odbiorcy = odbiorcyPowtorki(regulars, event.organizerId);
                        const bezKonta = regulars.filter((p) => p.isGuest).length;
                        if (odbiorcy.length === 0 && bezKonta === 0) return 'Nikogo nie ma jeszcze w składzie.';
                        const zKontem = `${withCount(odbiorcy.length, 'osoba z kontem dostanie zaproszenie', 'osoby z kontem dostaną zaproszenie', 'osób z kontem dostanie zaproszenie')}.`;
                        return bezKonta > 0
                          ? `${zKontem} ${withCount(bezKonta, 'osoba', 'osoby', 'osób')} bez konta: wyślesz link po utworzeniu.`
                          : zKontem;
                      })()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setZapraszajZeSkladu((v) => !v)}
                    className={['relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors', zapraszajZeSkladu ? 'bg-primary-600' : 'bg-slate-200'].join(' ')}
                    role="switch"
                    aria-checked={zapraszajZeSkladu}
                  >
                    <span className={['pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform', zapraszajZeSkladu ? 'translate-x-5' : 'translate-x-0'].join(' ')} />
                  </button>
                </div>
              )}
              {gkEnabled && repeatJoin && (
                <div>
                  <p className="text-xs font-medium text-slate-600 mb-1">Twoja rola</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setRepeatRole('player')}
                      className={[
                        'h-10 rounded-xl border text-sm font-semibold transition-colors',
                        repeatRole === 'player'
                          ? 'border-primary-600 bg-primary-50 text-primary-700'
                          : 'border-slate-200 text-slate-600 hover:border-slate-300',
                      ].join(' ')}
                    >
                      ⚽ Zawodnik
                    </button>
                    <button
                      type="button"
                      onClick={() => setRepeatRole('goalkeeper')}
                      className={[
                        'h-10 rounded-xl border text-sm font-semibold transition-colors',
                        repeatRole === 'goalkeeper'
                          ? 'border-primary-600 bg-primary-50 text-primary-700'
                          : 'border-slate-200 text-slate-600 hover:border-slate-300',
                      ].join(' ')}
                    >
                      🧤 Bramkarz
                    </button>
                  </div>
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setRepeatOpen(false)} className="flex-1">Anuluj</Button>
              <Button
                onClick={handleRepeat}
                isLoading={repeatBusy}
                disabled={!repeatDate || !repeatTime}
                className="flex-1"
              >
                Stwórz kopię
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* "Kto nie przyszedł" — oznaczenia idą do player_reports (report_type
          'nie_przyszedl'), a get_player_stats() już liczy je w no_shows,
          widoczne na /gracz/[id] jako pasek frekwencji i plakietka
          "Niezawodny" (patrz lib/attendance.ts). Osobny modal, celowo poza
          głównym widokiem składu — nie zaśmieca go dodatkowymi kontrolkami. */}
      {nieobecniOpen && (
        <div
          className={`fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center ${WARSTWA.modal} p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]`}
          onClick={() => setNieobecniOpen(false)}
        >
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-semibold text-ink mb-1">Kto nie przyszedł</h3>
            <p className="text-sm text-slate-500 mb-4">
              Wpływa na wiarygodność gracza na jego profilu, nie zmienia niczego w tym widoku meczu.
            </p>
            <ul className="divide-y divide-slate-100">
              {regulars.map((p) => {
                const oznaczony = nieobecni.some((n) => n.reportedParticipantId === p.id);
                return (
                  <li key={p.id} className="flex items-center gap-3 py-2.5">
                    <span className="min-w-0 flex-1 truncate text-sm text-ink">{p.name}</span>
                    <Switch
                      checked={oznaczony}
                      onChange={() => handleToggleNieobecny(p)}
                      disabled={nieobecniBusy}
                      label={oznaczony ? `Oznacz ${p.name} jako obecnego` : `Oznacz ${p.name} jako nieobecnego`}
                    />
                  </li>
                );
              })}
              {regulars.length === 0 && (
                <li className="py-4 text-sm text-slate-400 text-center">Nikt nie ma miejsca w składzie</li>
              )}
            </ul>
            <Button variant="outline" onClick={() => setNieobecniOpen(false)} className="mt-4 w-full">
              Gotowe
            </Button>
          </div>
        </div>
      )}

      {/* Uprawnienia (delegowanie) — wyłącznie prawdziwy organizator zarządza
          tą listą (migracja 089/090, lib/eventDelegates.ts). Kandydaci:
          uczestnicy meczu z kontem + członkowie grupy, do której mecz jest
          przypięty. Zapis per-osoba przy każdej zmianie przełącznika. */}
      {delegatesOpen && (
        <div
          className={`fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center ${WARSTWA.modal} p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]`}
          onClick={() => setDelegatesOpen(false)}
        >
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-semibold text-ink mb-1">Uprawnienia</h3>
            <p className="text-sm text-slate-500 mb-4">
              Dla osób, które pomagają Ci prowadzić ten mecz. Nie zmienia niczego w widoku meczu dla reszty.
            </p>
            {delegateCandidates.length === 0 ? (
              <p className="py-4 text-sm text-slate-400 text-center">
                Brak kandydatów, dopisz kogoś do składu albo przypnij mecz do grupy.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {delegateCandidates.map((c) => {
                  const aktualne = eventDelegatesList.find((d) => d.userId === c.userId);
                  const perms = {
                    canEdit: aktualne?.canEdit ?? false,
                    canManageSquad: aktualne?.canManageSquad ?? false,
                    canManagePayments: aktualne?.canManagePayments ?? false,
                  };
                  const rozwiniete = delegatesExpanded.has(c.userId);
                  return (
                    <li key={c.userId} className="py-3">
                      <button
                        type="button"
                        onClick={() => setDelegatesExpanded((prev) => {
                          const next = new Set(prev);
                          if (next.has(c.userId)) next.delete(c.userId); else next.add(c.userId);
                          return next;
                        })}
                        className="flex w-full items-center justify-between gap-2 text-left"
                      >
                        <span className="text-sm font-medium text-ink">
                          {c.name}
                          <span className="ml-1.5 text-xs font-normal text-slate-400">
                            {c.source === 'grupa' ? '· z ekipy' : '· uczestnik'}
                          </span>
                        </span>
                        <ChevronDown className={['h-4 w-4 shrink-0 text-slate-400 transition-transform', rozwiniete ? 'rotate-180' : ''].join(' ')} />
                      </button>
                      {rozwiniete && (
                        <div className="mt-2 space-y-2">
                          <label className="flex cursor-pointer items-center justify-between gap-3">
                            <span className="text-xs text-slate-600">Może edytować jak organizator</span>
                            <Switch
                              checked={perms.canEdit}
                              disabled={delegatesBusy}
                              onChange={() => handleSetDelegate(c.userId, { ...perms, canEdit: !perms.canEdit })}
                            />
                          </label>
                          <label className="flex cursor-pointer items-center justify-between gap-3">
                            <span className="text-xs text-slate-600">Dzieli składy i wpisuje wyniki</span>
                            <Switch
                              checked={perms.canManageSquad}
                              disabled={delegatesBusy}
                              onChange={() => handleSetDelegate(c.userId, { ...perms, canManageSquad: !perms.canManageSquad })}
                            />
                          </label>
                          <label className="flex cursor-pointer items-center justify-between gap-3">
                            <span className="text-xs text-slate-600">Oznacza rozliczenia i BLIK</span>
                            <Switch
                              checked={perms.canManagePayments}
                              disabled={delegatesBusy}
                              onChange={() => handleSetDelegate(c.userId, { ...perms, canManagePayments: !perms.canManagePayments })}
                            />
                          </label>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            <Button variant="outline" onClick={() => setDelegatesOpen(false)} className="mt-4 w-full">
              Gotowe
            </Button>
          </div>
        </div>
      )}

      {/* Delete confirmation modal */}
      {deleteConfirmOpen && (
        <div
          className={`fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center ${WARSTWA.modal} p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]`}
          onClick={() => setDeleteConfirmOpen(false)}
        >
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-semibold text-ink mb-1">Usunąć wydarzenie?</h3>
            <p className="text-sm text-slate-500 mb-5">Tej operacji nie można cofnąć. Wszyscy uczestnicy stracą dostęp do meczu.</p>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setDeleteConfirmOpen(false)} className="flex-1">
                Anuluj
              </Button>
              <Button
                onClick={() => { setDeleteConfirmOpen(false); handleDelete(); }}
                isLoading={busy}
                className="flex-1 bg-red-600 hover:bg-red-700"
              >
                Usuń na stałe
              </Button>
            </div>
          </div>
        </div>
      )}

      {nudgeOpen && nudgeGuest && (
        <GuestInviteNudge
          onClose={() => {
            setNudgeOpen(false);
            localStorage.setItem(`bojo:goscie-cta-widziano:${event.id}`, '1');
          }}
          guestName={nudgeGuest.name}
          claimToken={nudgeGuest.claimToken}
          naRezerwie={nudgeGuest.naRezerwie}
          blik={event.costGrosze > 0 && event.acceptedPaymentMethods.includes('blik')}
          event={event}
          zapraszajacy={displayName(user) || event.organizerName}
        />
      )}

      {/* Jedno okno dla wszystkich potwierdzeń na tej stronie (odwołanie meczu,
          usunięcie ze składu, przeniesienie do rezerwy, propozycje składów,
          masowe oznaczenie wpłat). Treść ustawia `potwierdz()` w miejscu
          wywołania — patrz `lib/usePotwierdzenie.tsx`. */}
      {oknoPotwierdzenia}
    </div>
  );
}
