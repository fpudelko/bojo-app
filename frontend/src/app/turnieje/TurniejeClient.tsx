'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Trophy } from 'lucide-react';
import PrzyciskNowego from '@/components/ui/PrzyciskNowego';
import Header from '@/components/layout/Header';
import TytulEkranu from '@/components/layout/TytulEkranu';
import MobileIdentityRow from '@/components/layout/MobileIdentityRow';
import Button from '@/components/ui/Button';
import { useAuth } from '@/lib/auth';
import { getTurniejePubliczne, getMojeTurniejeZRola, getWszystkieTurnieje, type RolaWTurnieju } from '@/lib/turnieje';
import KartaTurnieju from '@/components/turnieje/KartaTurnieju';
import { terminMinal } from '@/lib/turniejEtykiety';
import TurniejTelefon from '@/components/turnieje/animacja/TurniejTelefon';
import { TURNIEJ_ANIMACJA } from '@/content/turniejAnimacja';
import { ORGANIZUJ_TURNIEJ } from '@/content/organizujTurniej';
import { useAdmin } from '@/lib/admin';
import { czytajPamiec, zapiszPamiec, uidZSesji, usePrzedMalowaniem } from '@/lib/pamiecEkranu';
import type { Turniej } from '@/types';

// „Wszystkie” tylko dla admina (2026-11-22, prośba właściciela): także
// szkice, prywatne, odwołane i próby, czyli turnieje, których nie ma na
// żadnej publicznej liście, a admin prowadzi je za organizatorów.
type Karta = 'wszystkie' | 'moje' | 'zapisy' | 'trwaja' | 'zakonczone';

const ETYKIETY: Record<Karta, string> = {
  wszystkie: 'Wszystkie',
  // „Moje”, nie „Biorę udział”: od 184 są tu też obserwowane (2026-11-22).
  moje: 'Moje',
  zapisy: 'Zapisy',
  // Nie czasownik, tylko przymiotnik: obok stoi plakietka o trwających
  // zapisach i dwa czasowniki obok siebie czytały się jak jedno zdanie.
  trwaja: 'Trwające',
  zakonczone: 'Zakończone',
};

const PUSTE: Record<Karta, string> = {
  wszystkie: 'W bazie nie ma jeszcze żadnego turnieju.',
  moje: 'Nie masz jeszcze turniejów. Dołącz do drużyny z linku od kapitana albo kliknij „Obserwuj turniej” na stronie turnieju.',
  zapisy: 'Żaden turniej nie przyjmuje teraz zgłoszeń.',
  trwaja: 'Nic się teraz nie rozgrywa.',
  zakonczone: 'Żaden turniej jeszcze się nie zakończył.',
};

// Pusty stan jest ekranem, nie awarią: ma mówić, co zrobić dalej. Kapitan
// przychodzi tu raz, z pytaniem „gdzie mogę zgłosić ósemkę", i do tej pory
// wychodził bez odpowiedzi i bez śladu po sobie. Zgłoszone z audytu UX.
const AKCJA_PUSTEGO: Partial<Record<Karta, { tekst: string; href: string }>> = {
  zapisy: { tekst: 'Utwórz własny turniej', href: '/turnieje/nowe' },
  trwaja: { tekst: 'Utwórz własny turniej', href: '/turnieje/nowe' },
};

// Cached shape: a Map is not JSON, so roles travel as pairs.
type ZapisTurniejow = { publiczne: Turniej[]; moje: Turniej[]; role: [string, RolaWTurnieju][] };

export default function TurniejeClient() {
  const { user, loading: authLoading } = useAuth();
  const jestAdmin = useAdmin();
  const [publiczne, setPubliczne] = useState<Turniej[]>([]);
  const [wszystkie, setWszystkie] = useState<Turniej[]>([]);
  const [moje, setMoje] = useState<Turniej[]>([]);
  const [role, setRole] = useState<Map<string, RolaWTurnieju>>(new Map());
  const [ladowanie, setLadowanie] = useState(true);
  // `null` = użytkownik jeszcze nie wybrał, więc obowiązuje karta domyślna
  // liczona z danych. Zwykły `useState('moje')` pokazałby pustą kartę każdemu,
  // kto w niczym nie gra — czyli większości wchodzących.
  const [wybrana, setWybrana] = useState<Karta | null>(null);

  // Last list first, fresh one in the background (`lib/pamiecEkranu.ts`).
  // While auth is settling the id comes from storage, so a reload neither
  // waits for `getSession()` nor fetches twice (guest first, then signed in).
  const uid = user?.id ?? (authLoading ? uidZSesji() : null);
  const klucz = `turnieje:${uid ?? 'gosc'}`;
  usePrzedMalowaniem(() => {
    const zapis = czytajPamiec<ZapisTurniejow>(klucz);
    if (!zapis) return;
    setPubliczne(zapis.publiczne);
    setMoje(zapis.moje);
    setRole(new Map(zapis.role));
    setLadowanie(false);
  }, [klucz]);

  useEffect(() => {
    let aktualne = true;
    Promise.all([
      getTurniejePubliczne(),
      uid ? getMojeTurniejeZRola(uid) : Promise.resolve([]),
    ])
      .then(([pub, mine]) => {
        if (!aktualne) return;
        const zapis: ZapisTurniejow = {
          publiczne: pub,
          moje: mine.map((m) => m.turniej),
          role: mine.map((m) => [m.turniej.id, m.rola]),
        };
        setPubliczne(zapis.publiczne);
        setMoje(zapis.moje);
        setRole(new Map(zapis.role));
        zapiszPamiec(klucz, zapis);
      })
      .catch(() => { if (aktualne) { setPubliczne([]); setMoje([]); } })
      .finally(() => { if (aktualne) setLadowanie(false); });
    return () => { aktualne = false; };
  }, [uid, klucz]);

  useEffect(() => {
    if (!jestAdmin) { setWszystkie([]); return; }
    let aktualne = true;
    getWszystkieTurnieje()
      .then((lista) => { if (aktualne) setWszystkie(lista); })
      .catch(() => { if (aktualne) setWszystkie([]); });
    return () => { aktualne = false; };
  }, [jestAdmin]);

  // „Zamknięte zapisy" idą do TRWAJĄCYCH, nie do zapisów: wejść się już nie da,
  // a turniej dzieje się lada chwila. Karta „Zapisy" ma zawierać wyłącznie to,
  // do czego da się dopisać drużynę — inaczej kliknięcie kończy się ślepą uliczką.
  const jestOrganizatorem = Array.from(role.values()).some((r) => r === 'organizujesz' || r === 'wspolorganizujesz' || r === 'prowadzisz');
  const zawartosc: Record<Karta, Turniej[]> = {
    wszystkie,
    moje,
    // Past start date with registration still open is not "Zapisy" any more
    // (owner review 2026-12-05): it goes with the finished ones.
    zapisy: publiczne.filter((t) => t.status === 'zapisy' && !terminMinal(t)),
    trwaja: publiczne.filter((t) => t.status === 'trwa' || t.status === 'zamkniete_zapisy'),
    zakonczone: publiczne.filter((t) => t.status === 'zakonczony' || terminMinal(t)),
  };

  // Kolejność kart jest kolejnością pytań, z którymi się tu wchodzi: najpierw
  // „co z moimi", potem „gdzie mogę wejść", potem „co się dzieje".
  const karty: Karta[] = jestAdmin
    ? ['wszystkie', 'moje', 'zapisy', 'trwaja', 'zakonczone']
    : user ? ['moje', 'zapisy', 'trwaja', 'zakonczone'] : ['zapisy', 'trwaja', 'zakonczone'];
  const domyslna: Karta = karty.find((k) => zawartosc[k].length > 0) ?? (user ? 'moje' : 'zapisy');
  const aktywna: Karta = wybrana && karty.includes(wybrana) ? wybrana : domyslna;
  const widoczne = zawartosc[aktywna];
  const pustoWszedzie = karty.every((k) => zawartosc[k].length === 0);

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Header />
      <main className="mx-auto w-full max-w-2xl flex-1 space-y-5 px-4 pb-28 pt-8">
        <TytulEkranu
          tytul="Turnieje"
          className="-mt-6"
          prawo={<span className="md:hidden"><MobileIdentityRow /></span>}
        />

        {ladowanie ? (
          <div className="py-16 text-center text-sm text-slate-400">Ładuję…</div>
        ) : pustoWszedzie ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 py-16 text-center">
            <Trophy className="h-8 w-8 text-slate-300" />
            <p className="font-medium text-ink">Nie ma jeszcze żadnego turnieju</p>
            {user ? (
              <>
                <p className="max-w-xs text-sm text-slate-500 dark:text-slate-400">
                  Organizujesz turniej? Bojo poprowadzi zapisy drużyn, terminarz i wyniki na żywo.
                </p>
                <Link prefetch={false} href="/turnieje/nowe" className="mt-1"><Button size="sm">Utwórz turniej</Button></Link>
              </>
            ) : (
              <>
                <p className="max-w-xs text-sm text-slate-500 dark:text-slate-400">
                  Organizujesz turniej? Bojo poprowadzi zapisy drużyn, terminarz i wyniki na żywo.
                </p>
                <Link prefetch={false} href="/logowanie?next=%2Fturnieje%2Fnowe" className="mt-1"><Button size="sm">Utwórz turniej</Button></Link>
              </>
            )}
          </div>
        ) : (
          <>
            <div className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 scrollbar-hide">
              {karty.map((k) => (
                <button
                  key={k}
                  onClick={() => setWybrana(k)}
                  className={[
                    'shrink-0 whitespace-nowrap rounded-full px-2.5 py-2 text-[13px] transition-colors sm:px-3.5 sm:text-sm',
                    aktywna === k ? 'bg-accent-500 font-bold text-[#1a1205]' : 'border border-slate-700 font-semibold text-slate-200 hover:text-white',
                  ].join(' ')}
                >
                  {ETYKIETY[k]}
                  {zawartosc[k].length > 0 && (
                    <span className={aktywna === k ? 'ml-1 opacity-70' : 'ml-1 text-slate-400'}>
                      {zawartosc[k].length}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {widoczne.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-12 text-center">
                <p className="text-sm text-slate-400">{PUSTE[aktywna]}</p>
                {AKCJA_PUSTEGO[aktywna] && (
                  <Link prefetch={false} href={AKCJA_PUSTEGO[aktywna]!.href}>
                    <Button size="sm" variant="outline">{AKCJA_PUSTEGO[aktywna]!.tekst}</Button>
                  </Link>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {widoczne.map((t) => <KartaTurnieju key={t.id} t={t} rola={aktywna === 'moje' ? role.get(t.id) : undefined} />)}
              </div>
            )}
          </>
        )}

        {/* How a tournament looks from three sides (2026-12-05). Below the
            list, so it never pushes the tournaments themselves down. */}
        {/* Someone who already runs a tournament knows what it looks like: one
            row to the organisers' page instead of the whole phone (2026-12-05). */}
        {!ladowanie && jestOrganizatorem && (
          <Link
            prefetch={false}
            href={ORGANIZUJ_TURNIEJ.sciezka}
            className="flex items-center justify-between gap-3 rounded-[20px] border border-slate-700 bg-slate-800 px-5 py-4 text-sm font-semibold text-slate-200 hover:border-[#2c6a49]"
          >
            <span>{TURNIEJ_ANIMACJA.naglowek}</span>
            <span className="shrink-0 text-accent-500">Zobacz →</span>
          </Link>
        )}
        {!ladowanie && !jestOrganizatorem && (
          <section aria-labelledby="jak-wyglada-turniej" className="rounded-[20px] border border-slate-700 bg-slate-800 px-5 py-6 sm:px-8">
            <h2 id="jak-wyglada-turniej" className="font-display text-xl font-bold leading-tight text-ink">
              {TURNIEJ_ANIMACJA.naglowek}
            </h2>
            <p className="mt-1 text-sm text-slate-200">
              {TURNIEJ_ANIMACJA.opis}{' '}
              <Link prefetch={false} href={ORGANIZUJ_TURNIEJ.sciezka} className="font-semibold text-accent-500 hover:underline">
                {TURNIEJ_ANIMACJA.wiecej}
              </Link>
            </p>
            <div className="mt-5" style={{ ['--ha-h' as string]: '520px' }}>
              <TurniejTelefon className="mx-auto w-full" />
            </div>
          </section>
        )}
      </main>
      {/* Visible ALSO without an account: the tap goes through login.
          Not over the empty state (owner, 2026-12-08): "Utwórz turniej" is
          right there, a second amber button only doubles it. */}
      {!(!ladowanie && pustoWszedzie) && <PrzyciskNowego
        href={user ? '/turnieje/nowe' : '/logowanie?next=%2Fturnieje%2Fnowe'}
        etykieta="Nowy turniej"
      />}
    </div>
  );
}
