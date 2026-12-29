'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarDays, MessageCircle, Share2 } from 'lucide-react';
import Header from '@/components/layout/Header';
import Button from '@/components/ui/Button';
import PoleDaty from '@/components/ui/PoleDaty';
import TimeSelect from '@/components/ui/TimeSelect';
import ToggleRow from '@/components/ui/ToggleRow';
import UnifiedLocationPicker, { type LocationResult } from '@/components/map/UnifiedLocationPicker';
import WyborMiejscowosci from '@/components/map/WyborMiejscowosci';
import PrzelacznikTworzenia from '@/components/events/PrzelacznikTworzenia';
import { GLOWNA_KREATORA, PasekAkcji, PasekKreatora, PodgladKarty, TYTUL_KREATORA, WyborSportu } from '@/components/events/RamaKreatora';
import { HideBottomNav } from '@/lib/bottomNavVisibility';
import { terazWPolsce, czyPrzedStartemWPolsce } from '@/lib/czasPolski';
import { useWstecz } from '@/lib/historia';
import { kodyDostepne } from '@/lib/kodTelefonu';
import type { Miejscowosc } from '@/lib/miejscowosci';
import { FOCUS_SPORTS } from '@/lib/sports';
import { useToast } from '@/lib/toast';
import { miastoMeczu, nazwaZAdresu } from '@/lib/utils';
import { FORMATY, KIEDY, POZIOMY, udostepnijSparing, zapiszSparing, type DaneSparingu, type Kiedy, type Sparing } from '@/lib/sparingi';
import WejscieAsystenta from '@/components/asystent/WejscieAsystenta';
import KartaSparingu from './KartaSparingu';
import { DRUGI, ETYKIETA, GLOWNY, Pigulka, POLE, PoleDruzyny, useNumerKapitana } from './czesci';

const CZASY = [60, 90, 120];
const MOJA_POZYCJA = 'Moja lokalizacja';

function Wybor({ zaznaczony, onClick, tytul, opis, ikona }: { zaznaczony: boolean; onClick: () => void; tytul: string; opis?: string; ikona?: ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={zaznaczony}
      onClick={onClick}
      className={`flex min-h-[56px] w-full items-center gap-2 rounded-[16px] border-2 bg-slate-800 px-2.5 py-3 text-left ${zaznaczony ? 'border-accent-500' : 'border-slate-700'}`}
    >
      {ikona && <span aria-hidden className={`shrink-0 ${zaznaczony ? 'text-accent-500' : 'text-slate-400'}`}>{ikona}</span>}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-white">{tytul}</span>
        {opis && <span className="block text-[13px] leading-snug text-slate-400">{opis}</span>}
      </span>
    </button>
  );
}

function Grupa({ tytul, children }: { tytul: string; children: ReactNode }) {
  return (
    <section role="group" aria-label={tytul} className="flex flex-col gap-2.5">
      <h2 className="text-[15px] font-semibold text-slate-200">{tytul}</h2>
      {children}
    </section>
  );
}

/** A number typed by hand after "Inny". Empty is `null`, checked on save. */
function PoleLiczby({ etykieta, wartosc, ustaw, przyklad, dopisek }: { etykieta: string; wartosc: number | null; ustaw: (n: number | null) => void; przyklad: string; dopisek: string }) {
  return (
    <div className="flex items-center gap-3 font-normal">
      <input
        inputMode="numeric"
        autoFocus={wartosc === null}
        value={wartosc ?? ''}
        onChange={(e) => { const cyfry = e.target.value.replace(/\D/g, '').slice(0, 3); ustaw(cyfry ? Number(cyfry) : null); }}
        aria-label={etykieta}
        placeholder={przyklad}
        className={`${POLE} max-w-[8rem]`}
      />
      <span className="text-[15px] text-slate-300">{dopisek}</span>
    </div>
  );
}

/** The switch promises a CONFIRMED number only while SMS codes are on. */
export function useOpcjaNumeru(): { label: string; desc: string } {
  const [kody, setKody] = useState(false);
  useEffect(() => { void kodyDostepne().then(setKody); }, []);
  return {
    label: kody ? 'Tylko z potwierdzonym numerem telefonu' : 'Tylko z numerem telefonu',
    desc: `${kody ? 'Ty i kapitan rywali potwierdzacie numer kodem z SMS-a.' : 'Ty i kapitan rywali podajecie numer.'} Jego numer zobaczysz przy zgłoszeniu, on Twój po akceptacji.`,
  };
}

/** One form for a new ad and for editing it (`sparing`). */
export default function FormularzSparingu({ sparing }: { sparing?: Sparing }) {
  const router = useRouter();
  const wstecz = useWstecz(sparing ? `/sparingi/${sparing.id}` : '/mapa?gry=1');
  const { toast } = useToast();
  const opcjaNumeru = useOpcjaNumeru();
  // The opponent already agreed to a date, so "do ustalenia" is gone for good.
  const terminUzgodniony = sparing?.status === 'dogadany' && !!sparing.data;

  const [druzyna, setDruzyna] = useState(sparing?.druzyna ?? '');
  const [sport, setSport] = useState(sparing?.sport ?? FOCUS_SPORTS[0]);
  const [naStrone, setNaStrone] = useState<number | null>(sparing ? sparing.naStrone : FORMATY[FOCUS_SPORTS[0]][0]);
  const [innyFormat, setInnyFormat] = useState(!!sparing && !FORMATY[sparing.sport]?.includes(sparing.naStrone ?? 0));
  const [staly, setStaly] = useState(sparing ? !!sparing.data : true);
  const [data, setData] = useState(sparing?.data ?? '');
  const [godzina, setGodzina] = useState(sparing?.godzina ?? '18:00');
  const [czasMin, setCzasMin] = useState<number | null>(sparing?.czasMin ?? 90);
  const [innyCzas, setInnyCzas] = useState(!!sparing && !CZASY.includes(sparing.czasMin));
  const [miejsce, setMiejsce] = useState<LocationResult>(sparing?.data
    ? { venue: null, lat: sparing.lat, lng: sparing.lng, address: sparing.adres ?? sparing.miejsce }
    : { venue: null, lat: null, lng: null, address: '' });
  const [nazwaMiejsca, setNazwaMiejsca] = useState(sparing?.data ? sparing.miejsce : '');
  // Set when editing: the picker cannot restore a catalogue venue, so its id
  // is kept until another place is picked.
  const [stareMiejsce, setStareMiejsce] = useState(!!sparing?.data);
  const [koszt, setKoszt] = useState(sparing?.kosztGrosze ? String(sparing.kosztGrosze / 100).replace('.', ',') : '');
  const [okolica, setOkolica] = useState<Miejscowosc | null>(sparing && !sparing.data
    ? { nazwa: sparing.miasto ?? sparing.miejsce, kontekst: '', lat: sparing.lat, lng: sparing.lng } : null);
  const [promien, setPromien] = useState(sparing?.promienKm ?? 15);
  const [kiedy, setKiedy] = useState<Kiedy>(sparing?.kiedy ?? 'weekendy');
  const [poziom, setPoziom] = useState(sparing?.poziom ?? 'regularnie');
  const [opis, setOpis] = useState(sparing?.opis ?? '');
  const [wymagaTelefonu, setWymagaTelefonu] = useState(sparing?.wymagaTelefonu ?? true);
  const [busy, setBusy] = useState(false);
  const [blad, setBlad] = useState<string | null>(null);
  const [gotowe, setGotowe] = useState<string | null>(null);
  const numer = useNumerKapitana(wymagaTelefonu, 'Rywal zobaczy go dopiero, gdy zaakceptujesz jego drużynę.');

  const wybierzOkolice = (m: Miejscowosc | null, km: number) => {
    setPromien(km);
    setOkolica(m);
    if (m?.nazwa !== MOJA_POZYCJA) return;
    // "Moja lokalizacja" would mean nothing to the reader: name the town.
    fetch(`/api/geocode?lat=${m.lat}&lon=${m.lng}`)
      .then((r) => r.json())
      .then((w) => {
        const nazwa = w?.address?.city ?? w?.address?.town ?? w?.address?.village ?? w?.address?.municipality;
        setOkolica((o) => (o?.nazwa !== MOJA_POZYCJA ? o : nazwa ? { ...o, nazwa } : null));
      })
      .catch(() => setOkolica(null));
  };

  const grosze = koszt.trim() ? Math.round(Number(koszt.trim().replace(',', '.')) * 100) : 0;
  const nazwa = stareMiejsce ? nazwaMiejsca.trim() : miejsce.venue?.name ?? (nazwaMiejsca.trim() || nazwaZAdresu(miejsce.address));
  const wspolne = { druzyna: druzyna.trim() || 'Twoja drużyna', sport, naStrone, poziom };
  const podglad = staly
    ? { ...wspolne, data: data || null, godzina, kiedy: null, miejsce: nazwa || 'Boisko', miasto: miastoMeczu({ fieldCity: miejsce.venue?.city, fieldAddress: miejsce.address }), kosztGrosze: Number.isFinite(grosze) ? grosze : 0 }
    : { ...wspolne, data: null, godzina: null, kiedy, miejsce: okolica ? `${okolica.nazwa} i ${promien} km wokół` : 'Okolica', miasto: okolica?.nazwa ?? null, kosztGrosze: 0 };

  const brak = (): string | null => {
    if (druzyna.trim().length < 2) return 'Podaj nazwę drużyny.';
    if (!naStrone || naStrone > 15) return 'Wpisz, ilu graczy ma drużyna na boisku (od 1 do 15).';
    if (!staly) return !okolica || okolica.nazwa === MOJA_POZYCJA ? 'Podaj miejscowość.' : null;
    if (!data) return 'Wybierz datę.';
    if (!czyPrzedStartemWPolsce(data, godzina)) return 'Ten termin już minął.';
    if (!czasMin || czasMin < 15 || czasMin > 480) return 'Wpisz, ile minut gracie (od 15 do 480).';
    if (miejsce.lat == null || miejsce.lng == null || !nazwa) return 'Wybierz boisko.';
    if (!Number.isFinite(grosze) || grosze < 0 || grosze > 1_000_000) return 'Popraw koszt: wpisz kwotę w złotych.';
    return null;
  };

  const zapisz = async () => {
    const b = brak();
    if (b) { setBlad(b); return; }
    setBlad(null);
    setBusy(true);
    try {
      if (!(await numer.przygotuj())) { setBlad(wymagaTelefonu ? 'Potwierdź numer telefonu.' : null); return; }
      const dane: DaneSparingu = {
        ...podglad,
        druzyna: druzyna.trim(),
        czasMin: czasMin && czasMin >= 15 && czasMin <= 480 ? czasMin : 90,
        fieldId: staly ? (stareMiejsce ? sparing!.fieldId : miejsce.venue?.id ?? null) : null,
        adres: staly ? miejsce.address.slice(0, 300) || null : null,
        miejsce: podglad.miejsce.slice(0, 200),
        promienKm: staly ? null : promien,
        lat: staly ? miejsce.lat! : okolica!.lat,
        lng: staly ? miejsce.lng! : okolica!.lng,
        opis: opis.trim() || null,
        publiczny: sparing?.publiczny ?? true,
        wymagaTelefonu,
      };
      const id = await zapiszSparing(sparing?.id ?? null, dane);
      if (sparing) { toast('Zmiany zapisane'); wstecz(); return; }
      setGotowe(id);
      window.scrollTo(0, 0);
    } catch (e) {
      setBlad(e instanceof Error ? e.message : 'Nie udało się zapisać.');
    } finally {
      setBusy(false);
    }
  };

  if (gotowe) {
    const wyslij = async () => {
      if (await udostepnijSparing({ id: gotowe, druzyna: druzyna.trim() }) === 'copied') toast('Link skopiowany');
    };
    return (
      <div className="min-h-screen bg-canvas text-white">
        <HideBottomNav />
        <Header />
        <main className="mx-auto flex w-full max-w-xl flex-col gap-5 px-5 pb-10 pt-8">
          <h1 className="font-display text-[38px] font-extrabold leading-none tracking-[-0.02em]">Ogłoszenie wisi. Wyślij je kapitanom.</h1>
          <p className="text-slate-200">Wrzuć link na grupę na Facebooku albo do znajomych drużyn. Zgłoszenia zbiorą się w jednym miejscu.</p>
          <KartaSparingu s={podglad} />
          <button type="button" onClick={() => void wyslij()} className={`${GLOWNY} w-full`}><Share2 className="h-5 w-5" />Wyślij link</button>
          <button type="button" onClick={() => router.replace(`/sparingi/${gotowe}`)} className={`${DRUGI} w-full`}>Przejdź do sparingu</button>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas text-white">
      <HideBottomNav />
      <Header />
      <PasekKreatora zamknij={wstecz} etykieta={sparing ? 'Zamknij edycję sparingu' : 'Zamknij tworzenie sparingu'} />
      <main className={GLOWNA_KREATORA}>
        {!sparing && <PrzelacznikTworzenia aktywny="sparing" />}
        <h1 className={TYTUL_KREATORA}>{sparing ? 'Zmień sparing' : 'Nowy sparing'}</h1>
        <form onSubmit={(e) => { e.preventDefault(); void zapisz(); }} onChange={() => setBlad(null)} className="flex flex-col gap-7">
          <WyborSportu sporty={FOCUS_SPORTS} sport={sport} onChange={(s) => { setSport(s); setNaStrone(FORMATY[s]?.[0] ?? null); setInnyFormat(false); }} />
          {!sparing && <WejscieAsystenta rodzaj="sparing" />}
          <PoleDruzyny nazwa={druzyna} ustaw={setDruzyna} />

          <Grupa tytul="Ilu na ilu">
            <div className="flex flex-wrap gap-2">
              {(FORMATY[sport] ?? []).map((n) => <Pigulka key={n} zaznaczona={!innyFormat && naStrone === n} onClick={() => { setInnyFormat(false); setNaStrone(n); }}>{n} na {n}</Pigulka>)}
              <Pigulka zaznaczona={innyFormat} onClick={() => { if (!innyFormat) { setInnyFormat(true); setNaStrone(null); } }}>Inny</Pigulka>
            </div>
            {innyFormat && (
              <PoleLiczby etykieta="Ilu graczy w drużynie na boisku" wartosc={naStrone} ustaw={setNaStrone} przyklad="np. 8" dopisek={naStrone ? `${naStrone} na ${naStrone}` : 'osób'} />
            )}
          </Grupa>

          <Grupa tytul="Termin i boisko">
            {!terminUzgodniony && (
              <div role="radiogroup" aria-label="Termin i boisko" className="flex flex-col gap-2.5">
                <Wybor zaznaczony={staly} onClick={() => setStaly(true)} ikona={<CalendarDays className="h-5 w-5" />} tytul="Mamy termin i boisko" opis="Rywal tylko potwierdza" />
                <Wybor zaznaczony={!staly} onClick={() => setStaly(false)} ikona={<MessageCircle className="h-5 w-5" />} tytul="Do ustalenia z rywalem" opis="Podajecie okolicę i dni, które wam pasują" />
              </div>
            )}
            {staly ? (
              <div className="flex flex-col gap-4 pt-1">
                <div className={ETYKIETA}>
                  Data
                  <PoleDaty value={data} min={terazWPolsce().data} onChange={(e) => setData(e.target.value)} aria-label="Data" className={POLE} />
                </div>
                <div className={ETYKIETA}>Godzina<TimeSelect value={godzina} onChange={setGodzina} /></div>
                <div className={ETYKIETA}>
                  Ile gramy
                  <div className="flex flex-wrap gap-2">
                    {CZASY.map((c) => <Pigulka key={c} zaznaczona={!innyCzas && czasMin === c} onClick={() => { setInnyCzas(false); setCzasMin(c); }}>{c} min</Pigulka>)}
                    <Pigulka zaznaczona={innyCzas} onClick={() => { if (!innyCzas) { setInnyCzas(true); setCzasMin(null); } }}>Inny</Pigulka>
                  </div>
                  {innyCzas && <PoleLiczby etykieta="Ile minut gramy" wartosc={czasMin} ustaw={setCzasMin} przyklad="np. 75" dopisek="min" />}
                </div>
                <div className={ETYKIETA}>
                  Boisko
                  {stareMiejsce ? (
                    <div className="flex items-center justify-between gap-3 rounded-[14px] border border-slate-700 bg-slate-800 py-1.5 pl-3.5 pr-2 font-normal text-white">
                      <span className="min-w-0 truncate">{nazwaMiejsca}</span>
                      <button type="button" onClick={() => { setStareMiejsce(false); setNazwaMiejsca(''); setMiejsce({ venue: null, lat: null, lng: null, address: '' }); }} className="min-h-[44px] shrink-0 px-2 text-sm font-semibold text-primary-300">Zmień</button>
                    </div>
                  ) : (
                    <>
                      {/* `isolate`: the map's own z-[1001] controls stay below the bottom bar. */}
                      <div className="isolate h-72 overflow-hidden rounded-[14px] border border-slate-700 font-normal">
                        <UnifiedLocationPicker sport={sport} value={miejsce} onChange={setMiejsce} />
                      </div>
                      {miejsce.lat != null && !miejsce.venue && (
                        <input value={nazwaMiejsca} onChange={(e) => setNazwaMiejsca(e.target.value)} maxLength={80} aria-label="Nazwa miejsca" placeholder={nazwaZAdresu(miejsce.address) || 'Nazwa miejsca'} className={POLE} />
                      )}
                    </>
                  )}
                </div>
                <label className={ETYKIETA}>
                  Koszt od drużyny (zł)
                  <input inputMode="decimal" value={koszt} onChange={(e) => setKoszt(e.target.value)} maxLength={8} placeholder="0" className={POLE} />
                </label>
              </div>
            ) : (
              <div className="flex flex-col gap-3 pt-1">
                <WyborMiejscowosci wybrana={okolica} promienKm={promien} naZmiane={wybierzOkolice} />
                <div className="flex flex-wrap gap-2">
                  {KIEDY.map((k) => <Pigulka key={k.id} zaznaczona={kiedy === k.id} onClick={() => setKiedy(k.id)}>{k.nazwa}</Pigulka>)}
                </div>
              </div>
            )}
          </Grupa>

          <Grupa tytul="Jak gracie?">
            <div role="radiogroup" aria-label="Jak gracie?" className="flex flex-col gap-2.5">
              {POZIOMY.map((p) => <Wybor key={p.id} zaznaczony={poziom === p.id} onClick={() => setPoziom(p.id)} tytul={p.nazwa} opis={p.opis} />)}
            </div>
          </Grupa>

          <label className={ETYKIETA}>
            Kilka słów o was (opcjonalnie)
            <textarea value={opis} onChange={(e) => setOpis(e.target.value)} rows={3} maxLength={1000} placeholder="np. gramy razem 3 lata, szukamy wyrównanego meczu" className={POLE} />
          </label>

          <div className="flex flex-col gap-3 rounded-[16px] border border-slate-700 bg-slate-800 px-4 py-1">
            <ToggleRow {...opcjaNumeru} checked={wymagaTelefonu} onChange={setWymagaTelefonu} />
            {numer.pole && <div className="pb-4">{numer.pole}</div>}
          </div>

          <PodgladKarty><KartaSparingu s={podglad} /></PodgladKarty>
          <p className="text-[13px] text-slate-400">
            Sparingi są na razie dla drużyn dorosłych (18+). Ogłoszenie znika {staly ? 'po terminie meczu' : 'po 30 dniach'} albo gdy zaakceptujesz rywala.
          </p>

          <PasekAkcji>
            {blad && <p role="alert" className="mb-2 text-sm text-red-400">{blad}</p>}
            <Button type="submit" variant="accent" size="lg" disabled={busy} className="w-full">{busy ? 'Zapisuję…' : sparing ? 'Zapisz zmiany' : 'Opublikuj'}</Button>
          </PasekAkcji>
        </form>
        {numer.okno}
      </main>
    </div>
  );
}
