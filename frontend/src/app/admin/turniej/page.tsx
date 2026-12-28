'use client';

import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import Header from '@/components/layout/Header';
import { Baner, Grafika } from '@/components/turniejPokaz/Boisko';
import Wieczor from '@/components/turniejPokaz/Wieczor';
import { FOKUS } from '@/components/rezerwacje/styl';
import { withCount } from '@/lib/plural';
import { BEZ_SZCZEGOLOW, LITERY, trescTurnieju, zmyslonySezon, type TrescTurnieju } from '@/lib/turniejTrojki';

const DRUZYNY = ['Nocna Zmiana', 'Pod Prąd', 'Stara Gwardia', 'Zderzak', 'Zielona Fala', 'Kometa', 'Spalony', 'Poprzeczka', 'Sami Swoi', 'Dziki Aut', 'Tornado', 'Wolny Elektron', 'Trzecia Połowa', 'Huragan', 'Granit', 'Górka', 'Kapcie', 'Lampart', 'Bez Rozgrzewki', 'Klub Kontuzjowanych', 'Iskra', 'Kontra', 'Druga Zmiana', 'Szybcy i Senni', 'Rakieta', 'Lewa Noga', 'Czwartkowa Ekipa', 'Orły Północy', 'Strefa Zrzutu', 'Boczna Trybuna', 'Ostatni Gwizdek', 'Długi Róg', 'Piąty Bieg', 'Zakwasy', 'Późny Wślizg', 'Bramka Kontaktowa'];
const SEZON = zmyslonySezon(DRUZYNY);
const ETAPY = [
  { n: 36, nazwa: 'Grupy', opis: '12 zwycięzców idzie prosto do 1/8, 12 drugich do baraży. 12 trzecich odpada po jednym wieczorze.' },
  { n: 12, nazwa: 'Baraże', opis: 'Znowu trójki: 4 wieczory, zwycięzca każdego bierze ostatnie miejsce w 1/8.' },
  { n: 16, nazwa: '1/8 finału', opis: '12 zwycięzców grup i 4 zwycięzców baraży. Od teraz zwykłe mecze, przegrany odpada.' },
  { n: 8, nazwa: 'Ćwierćfinały', opis: 'Zwycięzcy grają w dniu finałowym.' },
  { n: 4, nazwa: 'Dzień finałowy', opis: 'Półfinały, mecz o 3. miejsce i finał.' },
];
const H2 = 'font-display text-[28px] font-extrabold leading-tight tracking-tight text-white md:text-4xl';
const OPIS = 'mt-2 max-w-[66ch] text-[17px] leading-relaxed text-[#b3cfbf]';

function Pas({ jasny, children }: { jasny?: boolean; children: React.ReactNode }) {
  return <section className={clsx('px-4 py-11 md:py-16', jasny && 'bg-[#0c2c1c]')}><div className="mx-auto max-w-5xl">{children}</div></section>;
}
function Liczby({ lista }: { lista: { ile: string; co: string }[] }) {
  return <dl className="mt-7 grid grid-cols-2 gap-x-4 gap-y-5 md:grid-cols-4">{lista.map((l) => <div key={l.co} className="flex min-w-0 flex-col-reverse justify-end"><dt className="text-[15px] text-[#b3cfbf]">{l.co}</dt><dd className="font-display text-2xl font-extrabold text-white md:text-3xl">{l.ile}</dd></div>)}</dl>;
}

export default function PropozycjaTurniejuPage() {
  const [tresc, setTresc] = useState<TrescTurnieju | null | undefined>(undefined);
  const [blad, setBlad] = useState(false);
  const [wybrana, setWybrana] = useState(2);
  const droga = useRef<HTMLDivElement>(null);
  useEffect(() => { trescTurnieju().then(setTresc).catch(() => { setBlad(true); setTresc(null); }); }, []);
  const t = tresc ?? BEZ_SZCZEGOLOW;
  const d = SEZON[wybrana];

  function wybierz(i: number) {
    setWybrana(i);
    const r = droga.current?.getBoundingClientRect();
    if (r && (r.top < 72 || r.bottom > window.innerHeight)) droga.current?.scrollIntoView({ block: 'start' });
  }

  return (
    <div className="min-h-screen bg-canvas pb-24">
      <Header />
      <Baner className="block h-[250px] w-full md:h-[440px]" />
      <Pas>
        <h1 className="font-display text-[38px] font-extrabold leading-[1.05] tracking-tight text-white md:text-6xl">{[t.tytul, t.podtytul].filter(Boolean).join(' ')}</h1>
        <p className="mt-3.5 max-w-[60ch] text-xl leading-relaxed text-white">Darmowe rozgrywki 5+1. Jeden wieczór w trójce rozstrzyga: pierwsza drużyna idzie dalej, druga gra baraż, trzecia odpada.</p>
        <Liczby lista={[{ ile: '32–36', co: 'drużyn po minimum 8 osób' }, { ile: '0 zł', co: 'wpisowego' }, { ile: '2 godziny', co: 'trwa wieczór grupowy' }, { ile: '4', co: 'drużyny w dniu finałowym' }]} />
        <p className="mt-6 text-sm text-[#b3cfbf]">Propozycja do rozmowy, widzą ją tylko administratorzy.</p>
        {tresc === null && <p role="status" className="mt-2 text-sm text-accent-500">{blad ? 'Nie udało się wczytać miejsca, dat i kosztów. Odśwież stronę.' : 'Miejsce, daty i koszty nie są jeszcze wpisane do bazy.'}</p>}
      </Pas>

      <Pas jasny>
        <h2 className={H2}>Trzy drużyny, trzy mecze, dwie godziny</h2>
        <p className={OPIS}>Ustaw wyniki i zobacz, kto przechodzi. W drugim meczu gra przegrany pierwszego, więc ostatni mecz zwykle o czymś decyduje.</p>
        <Wieczor />
      </Pas>

      <Pas>
        <h2 className={H2}>Każdy wieczór kogoś odsyła do domu</h2>
        <p className={OPIS}>Przy pełnych 36 drużynach. Jeden pasek to jedna drużyna.</p>
        <ol className="mt-7 grid gap-6">
          {ETAPY.map((e) => (
            <li key={e.nazwa}>
              <span className="flex justify-between gap-4 text-white"><strong className="text-xl">{e.nazwa}</strong><b>{withCount(e.n, 'drużyna', 'drużyny', 'drużyn')}</b></span>
              <span aria-hidden="true" className="my-1.5 grid h-4 grid-cols-[repeat(36,minmax(0,1fr))] gap-[3px]">{Array.from({ length: e.n }, (_, i) => <i key={i} className="rounded-[3px] bg-accent-500" />)}</span>
              <span className="text-[#b3cfbf]">{e.opis}</span>
            </li>
          ))}
        </ol>
      </Pas>

      <Pas jasny>
        <h2 className={H2}>Sprawdź drogę drużyny</h2>
        <p className={OPIS}>Zmyślony sezon na 36 drużyn. Wybierz dowolną.</p>
        <div ref={droga} aria-live="polite" className="mt-5 min-h-[150px] scroll-mt-20 rounded-2xl bg-canvas p-5">
          <h3 className="text-xl font-bold text-white">{d.nazwa}</h3>
          <p className="text-sm text-[#b3cfbf]">{withCount(d.wieczory, 'wieczór', 'wieczory', 'wieczorów')} gry</p>
          <ol className="mt-2.5 list-decimal space-y-1 pl-5 text-white">{d.kroki.map((k) => <li key={k}>{k}</li>)}</ol>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-4 md:gap-x-8">
          {LITERY.split('').map((litera, g) => (
            <section key={litera} className="min-w-0">
              <h3 className="mb-1.5 text-lg font-bold text-white">Grupa {litera}</h3>
              <ol>{[0, 1, 2].map((m) => { const i = g * 3 + m; return (
                <li key={i} className="border-t border-[#1d4a32]"><button type="button" aria-pressed={wybrana === i} onClick={() => wybierz(i)} className={clsx('min-h-[44px] w-full rounded-lg px-1.5 py-1 text-left text-[15px]', FOKUS, wybrana === i ? 'bg-accent-500 font-bold text-[#1a1205]' : 'text-white hover:bg-white/[0.05]')}>{m + 1}. {DRUZYNY[i]}</button></li>
              ); })}</ol>
            </section>
          ))}
        </div>
      </Pas>

      {t.etapy.length > 0 && (
        <Pas>
          <h2 className={H2}>Kalendarz</h2>
          <ul className="mt-6">{t.etapy.map((e) => <li key={e.kiedy} className="grid gap-x-6 border-t border-[#1d4a32] py-3.5 text-[17px] sm:grid-cols-[13rem_1fr]"><b className="text-white">{e.kiedy}</b><span className="text-[#b3cfbf]">{e.co}</span></li>)}</ul>
          <p className={OPIS}>Kapitan przy zapisie zaznacza, w które wieczory drużyna może grać. Grupy losujemy tak, żeby wieczór pasował wszystkim trzem.</p>
        </Pas>
      )}
      {t.koszty.length > 0 && <Pas jasny><h2 className={H2}>Ile to kosztuje</h2><Liczby lista={t.koszty} /><p className={clsx(OPIS, 'mt-6')}>{t.kosztyOpis}</p></Pas>}

      <Pas>
        <h2 className={H2}>Grafiki</h2>
        <p className={OPIS}>Boisko z góry, B z logo w kole środkowym, tekst w polach karnych.</p>
        <div className="mt-6 grid grid-cols-2 items-end gap-4 md:grid-cols-3">
          {([['plakat', 'Plakat na boiska'], ['relacja', 'Relacja'], ['post', 'Post']] as const).map(([rodzaj, podpis], i) => (
            <figure key={rodzaj} className={clsx('min-w-0', i === 0 && 'col-span-2 md:col-span-1')}><Grafika rodzaj={rodzaj} tytul={t.tytul} podtytul={t.podtytul} haslo={t.haslo} /><figcaption className="mt-2 text-sm text-[#b3cfbf]">{podpis}</figcaption></figure>
          ))}
        </div>
      </Pas>
      {t.pytania.length > 0 && <Pas jasny><h2 className={H2}>Do rozstrzygnięcia</h2><ul className="mt-4 max-w-[70ch] list-disc space-y-2.5 pl-5 text-[17px] text-white">{t.pytania.map((p) => <li key={p}>{p}</li>)}</ul></Pas>}
    </div>
  );
}
