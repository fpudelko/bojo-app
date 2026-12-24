'use client';

import { czyLiga } from '@/lib/rodzajTurnieju';
import { type ReactNode, useEffect, useState } from 'react';
import Link from 'next/link';
import { Trophy } from 'lucide-react';
import Header from '@/components/layout/Header';
import TytulEkranu from '@/components/layout/TytulEkranu';
import MobileIdentityRow from '@/components/layout/MobileIdentityRow';
import Button from '@/components/ui/Button';
import { useAuth } from '@/lib/auth';
import { getTurniejePubliczne, getMojeTurniejeZRola, getWszystkieTurnieje, turniejeNadchodzace, turniejeMojeIZakonczone, type RolaWTurnieju } from '@/lib/turnieje';
import KartaTurnieju from '@/components/turnieje/KartaTurnieju';
import KartaCyklu from '@/components/turnieje/KartaCyklu';
import { getCykle, zwinCykle } from '@/lib/turniejCykle';
import { terminMinal } from '@/lib/turniejEtykiety';
import TurniejTelefon from '@/components/turnieje/animacja/TurniejTelefon';
import { TURNIEJ_ANIMACJA } from '@/content/turniejAnimacja';
import { ORGANIZUJ_TURNIEJ } from '@/content/organizujTurniej';
import { useAdminStan } from '@/lib/admin';
import { czytajPamiec, zapiszPamiec, uidZSesji, usePrzedMalowaniem } from '@/lib/pamiecEkranu';
import type { Turniej, TurniejCykl } from '@/types';
import EkranLadowania from '@/components/ui/EkranLadowania';

// „Wszystkie” tylko dla admina (2026-11-22, prośba właściciela): także
// szkice, prywatne, odwołane i próby, czyli turnieje, których nie ma na
// żadnej publicznej liście, a admin prowadzi je za organizatorów.
type Karta = 'wszystkie' | 'moje' | 'nadchodzace' | 'zakonczone';

const ETYKIETY: Record<Karta, string> = {
  wszystkie: 'Wszystkie',
  // „Moje”, nie „Biorę udział”: od 184 są tu też obserwowane (2026-11-22).
  moje: 'Moje',
  // Dawne „Zapisy” i „Trwające” w jednej karcie (2026-12-07): turniej
  // z zamkniętymi zapisami stał w „Trwających”, choć jeszcze się nie zaczął.
  nadchodzace: 'Nadchodzące',
  zakonczone: 'Zakończone',
};

const PUSTE: Record<Karta, string> = {
  wszystkie: 'W bazie nie ma jeszcze żadnego turnieju.',
  moje: 'Nie masz jeszcze turniejów. Dołącz do drużyny z linku od kapitana albo kliknij „Obserwuj turniej” na stronie turnieju.',
  nadchodzace: 'Nie ma teraz żadnego nadchodzącego turnieju.',
  zakonczone: 'Żaden turniej jeszcze się nie zakończył.',
};

/** „Moje” jest puste, bo wszystkie moje turnieje się skończyły (2026-12-20):
 *  przeszły do „Zakończonych”, więc „Nie masz jeszcze turniejów” kłamało. */
const PUSTE_MOJE_PO_KONCU = 'Nie masz teraz trwających ani nadchodzących turniejów. Te, które już się skończyły, są w karcie „Zakończone”.';

// Pusty stan jest ekranem, nie awarią: ma mówić, co zrobić dalej. Kapitan
// przychodzi tu raz, z pytaniem „gdzie mogę zgłosić ósemkę", i do tej pory
// wychodził bez odpowiedzi i bez śladu po sobie. Zgłoszone z audytu UX.
const AKCJA_PUSTEGO: Partial<Record<Karta, { tekst: string; href: string }>> = {
  nadchodzace: { tekst: 'Utwórz własny turniej', href: '/turnieje/nowe' },
  moje: { tekst: 'Utwórz turniej', href: '/turnieje/nowe' },
};

// Cached shape: a Map is not JSON, so roles travel as pairs.
type ZapisTurniejow = { publiczne: Turniej[]; moje: Turniej[]; role: [string, RolaWTurnieju][]; cykle?: TurniejCykl[] };

interface Kafelek { klucz: string; liga: boolean; karta: ReactNode }

/**
 * Turnieje i ligi osobno (właściciel, 2026-12-23): turniej to jeden dzień,
 * liga trwa sezon, a na jednej liście wyglądały tak samo. Na szerokim ekranie
 * dwie kolumny z nagłówkami, węziej przełącznik. Gdy jest tylko jeden rodzaj,
 * zostaje sama lista.
 */
function ListaZPodzialem({ turnieje, ligi, waska }: { turnieje: Kafelek[]; ligi: Kafelek[]; waska: boolean }) {
  const [wybor, setWybor] = useState<'turnieje' | 'ligi'>('turnieje');
  if (turnieje.length === 0 || ligi.length === 0) {
    return (
      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-ink">{ligi.length > 0 ? 'Ligi' : 'Turnieje'}</h2>
        <div className={`grid grid-cols-1 gap-3 lg:grid-cols-2 ${waska ? '2xl:grid-cols-3' : 'xl:grid-cols-3 2xl:grid-cols-4'}`}>
          {[...turnieje, ...ligi].map((k) => <div key={k.klucz} className="min-w-0">{k.karta}</div>)}
        </div>
      </section>
    );
  }
  const czesci = [
    { klucz: 'turnieje', tytul: 'Turnieje', lista: turnieje, siatka: waska ? '2xl:grid-cols-2' : 'xl:grid-cols-2' },
    { klucz: 'ligi', tytul: 'Ligi', lista: ligi, siatka: waska ? '' : '2xl:grid-cols-2' },
  ] as const;
  return (
    <>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-800 p-1 lg:hidden" role="group" aria-label="Turnieje albo ligi">
        {czesci.map((c) => (
          <button
            key={c.klucz} type="button" aria-pressed={wybor === c.klucz} onClick={() => setWybor(c.klucz)}
            className={`min-h-[44px] rounded-lg text-sm font-semibold ${wybor === c.klucz ? 'bg-slate-600 text-white' : 'text-slate-300'}`}
          >
            {c.tytul} <span className="tabular-nums opacity-70">{c.lista.length}</span>
          </button>
        ))}
      </div>
      <div className={`lg:grid lg:items-start lg:gap-8 ${waska ? 'lg:grid-cols-2 2xl:grid-cols-[2fr_1fr]' : 'lg:grid-cols-2 xl:grid-cols-[2fr_1fr] 2xl:grid-cols-2'}`}>
        {czesci.map((c) => (
          <section key={c.klucz} className={`min-w-0 space-y-3 ${wybor === c.klucz ? '' : 'hidden lg:block'}`} data-rodzaj={c.klucz}>
            <h2 className="hidden font-display text-lg font-bold text-ink lg:block">
              {c.tytul} <span className="font-semibold tabular-nums text-slate-400">{c.lista.length}</span>
            </h2>
            <div className={`grid grid-cols-1 gap-3 ${c.siatka}`}>
              {c.lista.map((k) => <div key={k.klucz} className="min-w-0">{k.karta}</div>)}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}

export default function TurniejeClient() {
  const { user, loading: authLoading } = useAuth();
  // Admin sees one more tab ("Wszystkie"), chosen by default. Both the role
  // and that list are waited for under the loading screen: they used to land
  // after the screen was drawn, add the tab and switch the selection
  // (owner's recording 2026-12-07).
  const adminStan = useAdminStan();
  const jestAdmin = adminStan ?? false;
  const [publiczne, setPubliczne] = useState<Turniej[]>([]);
  const [wszystkieStan, setWszystkie] = useState<Turniej[] | null>(null);
  const wszystkie = wszystkieStan ?? [];
  const [moje, setMoje] = useState<Turniej[]>([]);
  const [cykle, setCykle] = useState<TurniejCykl[]>([]);
  const [cykleWszystkich, setCykleWszystkich] = useState<TurniejCykl[]>([]);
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
    setCykle(zapis.cykle ?? []);
    setRole(new Map(zapis.role));
    setLadowanie(false);
  }, [klucz]);

  useEffect(() => {
    let aktualne = true;
    Promise.all([
      getTurniejePubliczne(),
      uid ? getMojeTurniejeZRola(uid) : Promise.resolve([]),
    ])
      .then(async ([pub, mine]) => {
        // Before the list is drawn, so eight tiles do not collapse into one
        // under the reader's thumb. A failure leaves plain tiles.
        const noweCykle = await getCykle([...pub, ...mine.map((m) => m.turniej)].map((t) => t.cyklId)).catch(() => []);
        if (!aktualne) return;
        const zapis: ZapisTurniejow = {
          publiczne: pub,
          moje: mine.map((m) => m.turniej),
          cykle: noweCykle,
          role: mine.map((m) => [m.turniej.id, m.rola]),
        };
        setPubliczne(zapis.publiczne);
        setMoje(zapis.moje);
        setCykle(noweCykle);
        setRole(new Map(zapis.role));
        zapiszPamiec(klucz, zapis);
      })
      .catch(() => { if (aktualne) { setPubliczne([]); setMoje([]); } })
      .finally(() => { if (aktualne) setLadowanie(false); });
    return () => { aktualne = false; };
  }, [uid, klucz]);

  usePrzedMalowaniem(() => {
    if (!jestAdmin || !uid) return;
    const zapis = czytajPamiec<Turniej[]>(`turnieje-wszystkie:${uid}`);
    if (!zapis) return;
    setCykleWszystkich(czytajPamiec<TurniejCykl[]>(`turnieje-wszystkie-cykle:${uid}`) ?? []);
    setWszystkie(zapis);
  }, [jestAdmin, uid]);
  useEffect(() => {
    if (!jestAdmin) { setWszystkie(null); return; }
    let aktualne = true;
    getWszystkieTurnieje()
      .then(async (lista) => {
        const jego = await getCykle(lista.map((t) => t.cyklId)).catch(() => []);
        if (!aktualne) return;
        setCykleWszystkich(jego);
        setWszystkie(lista);
        if (!uid) return;
        zapiszPamiec(`turnieje-wszystkie-cykle:${uid}`, jego);
        zapiszPamiec(`turnieje-wszystkie:${uid}`, lista);
      })
      .catch(() => { if (aktualne) setWszystkie((p) => p ?? []); });
    return () => { aktualne = false; };
  }, [jestAdmin, uid]);

  // „Nadchodzące”: trwający na górze, potem od najbliższego terminu
  // (`turniejeNadchodzace()`); „Zakończone” od najnowszego. Turniej, którego dzień startu minął, a kolumna
  // dalej mówi „zapisy” (`terminMinal`), idzie do zakończonych, nie wisi jako
  // otwarty (przegląd właściciela 2026-12-05).
  const jestOrganizatorem = Array.from(role.values()).some((r) => r === 'organizujesz' || r === 'wspolorganizujesz' || r === 'prowadzisz');
  // A finished tournament moves from "Moje" to "Zakończone" (owner, 2026-12-20).
  const podzial = turniejeMojeIZakonczone(publiczne, moje);
  const zawartosc: Record<Karta, Turniej[]> = {
    wszystkie,
    moje: podzial.moje,
    nadchodzace: turniejeNadchodzace(publiczne.filter((t) => !terminMinal(t))),
    zakonczone: podzial.zakonczone,
  };

  // Kolejność kart jest kolejnością pytań, z którymi się tu wchodzi: najpierw
  // „co z moimi", potem „co przede mną", potem „co już było".
  const karty: Karta[] = jestAdmin
    ? ['wszystkie', 'moje', 'nadchodzace', 'zakonczone']
    : user ? ['moje', 'nadchodzace', 'zakonczone'] : ['nadchodzace', 'zakonczone'];
  const domyslna: Karta = karty.find((k) => zawartosc[k].length > 0) ?? (user ? 'moje' : 'nadchodzace');
  const aktywna: Karta = wybrana && karty.includes(wybrana) ? wybrana : domyslna;
  // Categories of one event (223) stand as ONE tile in every tab: eight of
  // them would push every other tournament off the screen. Until 2026-12-24
  // only "Nadchodzące" did it, so the organiser and the admin still saw eight.
  const zwin = (k: Karta) => zwinCykle(zawartosc[k], k === 'wszystkie' ? cykleWszystkich : cykle);
  const widoczne = zwin(aktywna);
  const ile = (k: Karta) => zwin(k).length;
  const zRola = aktywna === 'moje' || aktywna === 'zakonczone';
  // One role for the whole event only when it is the same everywhere.
  const rolaCyklu = (lista: Turniej[]) => {
    const role0 = role.get(lista[0].id);
    return zRola && lista.every((t) => role.get(t.id) === role0) ? role0 : undefined;
  };
  const kafelki: Kafelek[] = widoczne.map((p) => (p.typ === 'cykl'
    ? { klucz: p.cykl.id, liga: p.turnieje.every((t) => czyLiga(t.format)), karta: <KartaCyklu cykl={p.cykl} turnieje={p.turnieje} rola={rolaCyklu(p.turnieje)} /> }
    : { klucz: p.turniej.id, liga: czyLiga(p.turniej.format), karta: <KartaTurnieju t={p.turniej} rola={zRola ? role.get(p.turniej.id) : undefined} /> }));
  const pustoWszedzie = karty.every((k) => zawartosc[k].length === 0);

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Header />
      {/* From lg (variant B, owner 2026-12-21): the list on the left, the
          "how a tournament looks" panel in a sticky column on the right.
          Before, everything stood in one 672 px column and over half of a
          computer screen was empty, with the phone at the very bottom. On a
          phone nothing changes: the panel still follows the list. */}
      <main className={`mx-auto w-full max-w-2xl flex-1 px-4 pb-28 pt-8 lg:max-w-screen-2xl lg:px-8 ${
        // An organiser gets one row above the list instead of the panel, so the
        // list takes the whole width (owner, 2026-12-23).
        ladowanie || jestOrganizatorem ? '' : 'lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-10'
      }`}>
        <div className="min-w-0 space-y-5">
        <TytulEkranu
          tytul="Turnieje i ligi"
          className="-mt-6"
          prawo={<span className="md:hidden"><MobileIdentityRow /></span>}
        />

        {ladowanie || (uid && adminStan === undefined) || (jestAdmin && wszystkieStan === null) ? (
          <EkranLadowania />
        ) : pustoWszedzie ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 py-16 text-center">
            <Trophy className="h-8 w-8 text-slate-300" />
            <p className="font-medium text-ink">Nie ma jeszcze żadnego turnieju</p>
            {user ? (
              <>
                <p className="max-w-xs text-sm text-slate-500 dark:text-slate-400">
                  Organizujesz turniej? Bojo poprowadzi zapisy drużyn, terminarz i wyniki na żywo.
                </p>
                <Link prefetch={false} href="/turnieje/nowe" className="mt-1"><Button size="sm" variant="accent">Utwórz turniej</Button></Link>
              </>
            ) : (
              <>
                <p className="max-w-xs text-sm text-slate-500 dark:text-slate-400">
                  Organizujesz turniej? Bojo poprowadzi zapisy drużyn, terminarz i wyniki na żywo.
                </p>
                <Link prefetch={false} href="/logowanie?next=%2Fturnieje%2Fnowe" className="mt-1"><Button size="sm" variant="accent">Utwórz turniej</Button></Link>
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
                  {ile(k) > 0 && (
                    <span className={aktywna === k ? 'ml-1 opacity-70' : 'ml-1 text-slate-400'}>
                      {ile(k)}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {widoczne.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-12 text-center">
                <p className="text-sm text-slate-400">
                  {/* All of mine are finished: "no tournaments yet" would be false. */}
                  {aktywna === 'moje' && moje.length > podzial.moje.length ? PUSTE_MOJE_PO_KONCU : PUSTE[aktywna]}
                </p>
                {AKCJA_PUSTEGO[aktywna] && (
                  <Link prefetch={false} href={AKCJA_PUSTEGO[aktywna]!.href}>
                    <Button size="sm" variant="outline">{AKCJA_PUSTEGO[aktywna]!.tekst}</Button>
                  </Link>
                )}
              </div>
            ) : (
              <ListaZPodzialem
                turnieje={kafelki.filter((k) => !k.liga)}
                ligi={kafelki.filter((k) => k.liga)}
                waska={!jestOrganizatorem}
              />
            )}
          </>
        )}

        </div>

        {/* Sticky only on a screen tall enough for the whole panel (~840 px
            with the phone): on a lower one a sticky panel would hide its
            own bottom (captions, chapter bars) until the end of the list. */}
        <aside className={`mt-5 space-y-5 ${ladowanie || jestOrganizatorem ? '' : 'lg:mt-0'} lg:top-24 lg:[@media(min-height:960px)]:sticky`}>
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
            <Link prefetch={false} href={ORGANIZUJ_TURNIEJ.sciezka} className="mt-4 inline-block" data-zorganizuj-turniej>
              <Button size="sm" variant="outline">{TURNIEJ_ANIMACJA.przycisk}</Button>
            </Link>
            <div className="mt-5" style={{ ['--ha-h' as string]: '520px' }}>
              <TurniejTelefon className="mx-auto w-full" />
            </div>
          </section>
        )}
        </aside>
      </main>
      {/* No floating "Nowy turniej" (owner, 2026-12-10): the "+" in the
          bottom menu creates a tournament too, and the button covered the
          cookie banner and the last card. */}
    </div>
  );
}
