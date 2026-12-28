'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowRight, ArrowUp, RotateCcw, X } from 'lucide-react';
import { clsx } from 'clsx';
import type { Field } from '@/types';
import { WARSTWA } from '@/lib/warstwy';
import { useBlokadaPrzewijania } from '@/lib/blokadaPrzewijania';
import { useOknoCzatu } from '@/lib/oknoCzatu';
import { opisDaty } from '@/lib/eventDates';
import { withCount } from '@/lib/plural';
import { sportLabel } from '@/lib/sports';
import { zapytajBojo } from '@/lib/asystent/klient';
import { FORMAT_LABEL } from '@/lib/turniejEtykiety';
import { przekazDoKreatora, ustawOknoAsystenta } from '@/lib/asystent/okno';
import { brakujeMeczowi, brakujeTurniejowi, cenaOdOsoby, meczDoZapisu, turniejDoZapisu } from '@/lib/asystent/utworz';
import { displayName, useAuth } from '@/lib/auth';
import { createEvent } from '@/lib/events';
import { createTurniej } from '@/lib/turnieje';
import { dodajArene } from '@/lib/turniejMecze';
import { zapiszOstatnieBoisko } from '@/lib/lastVenue';
import { useToast } from '@/lib/toast';
import {
  LINKI_ASYSTENTA, MAKS_WIADOMOSCI, MAKS_ZNAKOW_WIADOMOSCI,
  type LinkAsystenta, type MeczZRozmowy, type TurniejZRozmowy, type WiadomoscAsystenta,
} from '@/lib/asystent/mecz';
import KartaGotowe from './KartaGotowe';
import PoczatekAsystenta from './PoczatekAsystenta';
import WyborBoiska from './WyborBoiska';
import WyborWidocznosci from './WyborWidocznosci';

interface Wpis extends WiadomoscAsystenta {
  przyciski?: string[];
  link?: LinkAsystenta | null;
}

function useKomputer(): boolean {
  const [tak, setTak] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const zmien = () => setTak(mq.matches);
    zmien();
    mq.addEventListener('change', zmien);
    return () => mq.removeEventListener('change', zmien);
  }, []);
  return tak;
}

export default function OknoAsystenta({ otwarte }: { otwarte: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const komputer = useKomputer();
  const { user } = useAuth();
  const { toast } = useToast();
  const [wpisy, setWpisy] = useState<Wpis[]>([]);
  const [mecz, setMecz] = useState<MeczZRozmowy | null>(null);
  const [turniej, setTurniej] = useState<TurniejZRozmowy | null>(null);
  const [boisko, setBoisko] = useState<Field | null>(null);
  /** Tournament only: the place stays as written, without a venue. */
  const [samaNazwa, setSamaNazwa] = useState(false);
  const [tworze, setTworze] = useState(false);
  const [tekst, setTekst] = useState('');
  const [czekam, setCzekam] = useState(false);
  const [blad, setBlad] = useState<string | null>(null);
  const [zostalo, setZostalo] = useState<number | null>(null);
  const koniec = useRef<HTMLDivElement>(null);
  const pole = useRef<HTMLTextAreaElement>(null);
  // An answer that comes back after "Zacznij od nowa" belongs to a
  // conversation that no longer exists.
  const rozmowa = useRef(0);

  useBlokadaPrzewijania(otwarte && !komputer);
  const okno = useOknoCzatu(otwarte && !komputer);

  // Desktop: the page makes room, so the panel stands next to the form.
  useEffect(() => {
    if (!otwarte) return;
    document.documentElement.dataset.asystent = '1';
    const klawisz = (e: KeyboardEvent) => { if (e.key === 'Escape') ustawOknoAsystenta(false); };
    window.addEventListener('keydown', klawisz);
    return () => {
      delete document.documentElement.dataset.asystent;
      window.removeEventListener('keydown', klawisz);
    };
  }, [otwarte]);

  // Not on a phone: the keyboard would cover the example.
  useEffect(() => { if (otwarte && komputer) pole.current?.focus(); }, [otwarte, komputer]);
  useEffect(() => { if (wpisy.length) koniec.current?.scrollIntoView({ block: 'end' }); }, [wpisy, czekam, blad, mecz, turniej, boisko, samaNazwa, otwarte]);

  // The field grows with the text, up to a third of a small screen.
  useEffect(() => {
    const p = pole.current;
    if (!p || !otwarte) return;
    p.style.height = 'auto';
    p.style.height = `${Math.min(p.scrollHeight + 2, 160)}px`;
  }, [tekst, otwarte]);

  const wyslij = async (tresc: string) => {
    const t = tresc.trim();
    if (!t || czekam || tworze) return;
    // Phone: the answer needs the space the keyboard takes.
    if (!komputer) pole.current?.blur();
    const nr = rozmowa.current;
    const noweWpisy: Wpis[] = [...wpisy, { rola: 'user', tekst: t }];
    setWpisy(noweWpisy);
    setTekst('');
    setBlad(null);
    setCzekam(true);
    try {
      const odp = await zapytajBojo({
        wiadomosci: noweWpisy.slice(-MAKS_WIADOMOSCI).map(({ rola, tekst: x }) => ({ rola, tekst: x })),
        mecz,
        turniej,
        boisko: boisko?.name,
      });
      if (nr !== rozmowa.current) return;
      setWpisy([...noweWpisy, { rola: 'assistant', tekst: odp.odpowiedz, przyciski: odp.przyciski, link: odp.link }]);
      setZostalo(odp.zostalo ?? null);
      // A side question ("a co z rezerwą?") must not throw the match away.
      const nowe = odp.turniej ?? odp.mecz;
      if (nowe) {
        if (nowe.miejsce !== (turniej ?? mecz)?.miejsce) { setBoisko(null); setSamaNazwa(false); }
        // The person's own choice survives an answer that forgot about it.
        const publiczny = nowe.publiczny ?? (turniej ?? mecz)?.publiczny;
        setMecz(odp.mecz && !odp.turniej ? { ...odp.mecz, publiczny } : null);
        setTurniej(odp.turniej && { ...odp.turniej, publiczny });
      }
    } catch (e) {
      if (nr !== rozmowa.current) return;
      // The question goes back to the field: nobody retypes a pasted ad.
      setWpisy(wpisy);
      setTekst(t);
      setBlad(e instanceof Error ? e.message : 'Coś poszło nie tak. Spróbuj jeszcze raz.');
    } finally {
      if (nr === rozmowa.current) setCzekam(false);
    }
  };

  const odNowa = () => {
    rozmowa.current += 1;
    setWpisy([]); setMecz(null); setTurniej(null); setBoisko(null); setSamaNazwa(false); setTekst(''); setBlad(null); setCzekam(false);
  };

  const naMape = () => {
    if (!mecz) return;
    przekazDoKreatora(mecz);
    odNowa();
    ustawOknoAsystenta(false);
    if (pathname !== '/wydarzenia/nowe') router.push('/wydarzenia/nowe');
  };

  // The one place where something comes into being, always from a click.
  const utworz = async () => {
    if (!user || tworze) return;
    setTworze(true);
    setBlad(null);
    try {
      let cel: string;
      if (turniej) {
        const id = await createTurniej(turniejDoZapisu(turniej, boisko), user.id);
        // The first pitch comes from a trigger; a failure here leaves a
        // tournament that works, so it must not look like nothing was created.
        for (let i = 2; i <= (turniej.liczbaBoisk ?? 1); i++) {
          try { await dodajArene(id, `Boisko ${i}`, i); }
          catch { toast('Nie wszystkie boiska się dodały, uzupełnisz je w panelu (Terminarz)', 'error'); break; }
        }
        toast('Turniej utworzony');
        cel = `/turnieje/${id}`;
      } else if (mecz && boisko) {
        const id = await createEvent(meczDoZapisu(mecz, boisko), user.id, displayName(user), mecz.organizatorGra ?? true);
        zapiszOstatnieBoisko({ id: boisko.id, name: boisko.name, lat: boisko.lat, lng: boisko.lng, address: boisko.address });
        cel = `/wydarzenia/${id}?utworzono=1`;
      } else return;
      odNowa();
      ustawOknoAsystenta(false);
      router.push(cel);
    } catch (e) {
      setBlad(e instanceof Error ? e.message : 'Nie udało się utworzyć. Spróbuj jeszcze raz.');
    } finally {
      setTworze(false);
    }
  };

  const ostatni = wpisy[wpisy.length - 1];
  const propozycja = turniej ?? mecz;
  const brakuje = turniej ? brakujeTurniejowi(turniej) : mecz ? brakujeMeczowi(mecz) : [];
  // One question at a time: first the model's, then the venue, then who sees it.
  const komplet = !czekam && !!propozycja && brakuje.length === 0;
  const maMiejsce = !!boisko || samaNazwa;
  const doZatwierdzenia = komplet && maMiejsce && propozycja.publiczny !== undefined;

  return (
    <div
      className={clsx('fixed inset-0 md:left-auto md:w-[400px]', WARSTWA.panelAsystenta, !otwarte && 'hidden')}
    >
      <div className="absolute inset-0 bg-black/60 md:hidden" onClick={() => ustawOknoAsystenta(false)} aria-hidden="true" />
      <section
        role="dialog"
        aria-modal={!komputer}
        aria-label="Napisz, co mam zrobić"
        data-okno-asystenta
        // Phone: the background runs past the bottom of the screen. Safari's
        // visible area ends above its floating address bar, so a panel cut to
        // that height let the page show through between it and the keyboard.
        className="absolute inset-x-0 -bottom-[50vh] top-10 overflow-hidden rounded-t-3xl border border-slate-700 bg-canvas shadow-xl md:bottom-0 md:top-0 md:rounded-none md:border-y-0 md:border-r-0"
      >
       <div
        className="flex h-[calc(100dvh_-_2.5rem)] flex-col md:h-full"
        style={!komputer && okno.wysokosc !== null ? { height: `calc(${okno.wysokosc}px - 2.5rem)` } : undefined}
       >
        <header className="flex items-center gap-1 border-b border-slate-700 py-2 pl-4 pr-2">
          <h2 className="min-w-0 flex-1 truncate font-display text-lg font-bold text-white">Napisz, co mam zrobić</h2>
          {wpisy.length > 0 && (
            <button type="button" onClick={odNowa} aria-label="Zacznij rozmowę od nowa" className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:text-white">
              <RotateCcw className="h-5 w-5" />
            </button>
          )}
          <button type="button" onClick={() => ustawOknoAsystenta(false)} aria-label="Zamknij" className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4" aria-live="polite">
          {wpisy.length === 0 && !czekam && <PoczatekAsystenta zPrzykladem={!okno.klawiatura} />}
          {wpisy.map((w, i) => (
            <div key={i} className="space-y-2">
              <Dymek moj={w.rola === 'user'}>{w.tekst}</Dymek>
              {w.link && (
                <Link
                  href={LINKI_ASYSTENTA[w.link].href}
                  onClick={() => { if (!komputer) ustawOknoAsystenta(false); }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-accent-500"
                >
                  {LINKI_ASYSTENTA[w.link].etykieta} <ArrowRight className="h-4 w-4" />
                </Link>
              )}
            </div>
          ))}
          {czekam && <Dymek><span className="animate-pulse">Już robię…</span></Dymek>}
          {!czekam && ostatni?.przyciski && <Przyciski lista={ostatni.przyciski} onWybierz={wyslij} />}

          {!czekam && !!propozycja && brakuje.length > 0 && !ostatni?.przyciski?.length && (
            <p className="text-sm text-slate-500">Brakuje jeszcze: {brakuje.join(', ')}.</p>
          )}
          {komplet && !maMiejsce && (
            <WyborBoiska
              fraza={propozycja.miejsce!}
              sport={propozycja.sport}
              onWybierz={setBoisko}
              inne={turniej
                ? { etykieta: `Zostaw samą nazwę: ${turniej.miejsce}`, onClick: () => setSamaNazwa(true) }
                : { etykieta: 'Wskażę inne miejsce na mapie', onClick: naMape }}
            />
          )}
          {komplet && maMiejsce && propozycja.publiczny === undefined && (
            <WyborWidocznosci
              rodzaj={turniej ? 'turniej' : 'mecz'}
              onWybierz={(publiczny) => (turniej ? setTurniej({ ...turniej, publiczny }) : setMecz(mecz && { ...mecz, publiczny }))}
            />
          )}

          {doZatwierdzenia && turniej && (
            <KartaGotowe
              tytul={turniej.nazwa!}
              wiersze={[
                `${opisDaty(turniej.data!).split(' · ')[0]}, ${turniej.godzina}`,
                boisko?.name ?? turniej.miejsce!,
                `${sportLabel(turniej.sport!)}, ${withCount(turniej.maxDruzyn!, 'drużyna', 'drużyny', 'drużyn')}, ${FORMAT_LABEL[turniej.format ?? 'grupy_puchar'].toLowerCase()}`,
                turniej.wpisoweZl ? `${turniej.wpisoweZl} zł wpisowego` : 'Bez wpisowego',
                turniej.publiczny ? 'Publiczny, każdy może zgłosić drużynę' : 'Prywatny, tylko z linku',
              ]}
              przycisk="Utwórz turniej"
              onUtworz={() => void utworz()}
              tworze={tworze}
            />
          )}
          {doZatwierdzenia && !turniej && mecz && (
            <KartaGotowe
              tytul={mecz.tytul ?? sportLabel(mecz.sport!)}
              wiersze={[
                `${opisDaty(mecz.data!).split(' · ')[0]}, ${mecz.godzina}`,
                boisko?.name ?? null,
                `${withCount(mecz.gracze!, 'miejsce', 'miejsca', 'miejsc')}, ${cenaOdOsoby(mecz) ? `${String(cenaOdOsoby(mecz)).replace('.', ',')} zł od osoby` : 'bez opłat'}`,
                mecz.publiczny ? 'Publiczny, każdy może się zapisać' : 'Prywatny, tylko z linku',
              ]}
              przycisk="Utwórz mecz"
              onUtworz={() => void utworz()}
              tworze={tworze}
            />
          )}
          {blad && <p role="alert" className="text-sm text-red-400">{blad}</p>}
          <div ref={koniec} />
        </div>

        <form
          onSubmit={(e) => { e.preventDefault(); void wyslij(tekst); }}
          className={clsx('border-t border-slate-700 px-4 pt-3', okno.klawiatura ? 'pb-3' : 'pb-[max(12px,env(safe-area-inset-bottom))]')}
        >
          <div className="flex items-end gap-2">
            <textarea
              ref={pole}
              value={tekst}
              onChange={(e) => setTekst(e.target.value)}
              onKeyDown={(e) => {
                if (komputer && e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void wyslij(tekst);
                }
              }}
              rows={1}
              maxLength={MAKS_ZNAKOW_WIADOMOSCI}
              placeholder={propozycja ? 'Coś zmienić? Napisz' : 'Napisz, co, gdzie i kiedy'}
              aria-label="Wiadomość do Bojo"
              className="min-h-[48px] min-w-0 flex-1 resize-none rounded-xl border border-slate-600 bg-slate-800 px-3 py-3 text-base text-white outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-primary-500"
            />
            <button
              type="submit"
              // Keeps the focus in the field until the click lands: losing it
              // moves the button away from under the finger.
              onMouseDown={(e) => e.preventDefault()}
              disabled={!tekst.trim() || czekam}
              aria-label="Wyślij"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent-500 text-[#1a1205] disabled:opacity-40"
            >
              <ArrowUp className="h-5 w-5" />
            </button>
          </div>
          <p className={clsx('mt-2 text-xs text-slate-500', okno.klawiatura && 'hidden')}>
            Asystent AI może się mylić.
            {zostalo !== null && zostalo <= 5 && ` Zostało na dziś: ${withCount(zostalo, 'wiadomość', 'wiadomości', 'wiadomości')}.`}
          </p>
        </form>
       </div>
      </section>
    </div>
  );
}

function Dymek({ moj = false, children }: { moj?: boolean; children: React.ReactNode }) {
  return (
    <div className={clsx('flex', moj && 'justify-end')}>
      <p className={clsx(
        'max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed text-white',
        moj ? 'rounded-br-md bg-primary-700' : 'rounded-bl-md bg-slate-800',
      )}
      >
        {children}
      </p>
    </div>
  );
}

function Przyciski({ lista, onWybierz }: { lista: string[]; onWybierz: (t: string) => void }) {
  if (!lista.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {lista.map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => onWybierz(p)}
          className="min-h-[44px] rounded-full border border-slate-600 px-4 text-sm font-semibold text-white transition-colors hover:border-accent-500"
        >
          {p}
        </button>
      ))}
    </div>
  );
}
