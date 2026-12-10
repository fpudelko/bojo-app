import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  Awatar, DolnaNawigacja, Ekran, GornaNawigacja, Ikona, Kolumna, Licznik, Nadtytul, Naglowek, Pasek, Sloty, Stan, T, m,
} from '../wspolne';

type StanMeczu = '' | 'ostatnie' | 'komplet' | 'zamkniete';
type Gra = { kiedy: string; godz: string; sport: string; tytul: string; miejsce: string; ile: number; z: number; stan: StanMeczu; naglowek?: string };

const GRY: Gra[] = [
  { kiedy: 'Dziś', godz: '18:30', sport: 'Piłka', tytul: 'Gierka po pracy 6 na 6', miejsce: 'Orlik przy Szkolnej · 1,2 km', ile: 11, z: 12, stan: 'ostatnie', naglowek: 'Dziś · czwartek' },
  { kiedy: 'Dziś', godz: '20:00', sport: 'Piłka', tytul: 'Czwartkowa piątka', miejsce: 'Hala Rataje · 3,4 km', ile: 10, z: 10, stan: 'komplet' },
  { kiedy: 'Dziś', godz: '21:00', sport: 'Siatka', tytul: 'Siatkówka mieszana', miejsce: 'SP 12, sala gimnastyczna · 2,1 km', ile: 7, z: 12, stan: '' },
  { kiedy: 'Jutro', godz: '19:00', sport: 'Kosz', tytul: 'Kosz 3 na 3', miejsce: 'Boisko Malta · 4,0 km', ile: 4, z: 6, stan: '', naglowek: 'Jutro · piątek' },
  { kiedy: 'Jutro', godz: '20:00', sport: 'Futsal', tytul: 'Piątkowy futsal', miejsce: 'Hala Arena · 5,8 km', ile: 9, z: 14, stan: 'zamkniete' },
  { kiedy: 'Sob', godz: '10:00', sport: 'Piłka', tytul: 'Sobota rano 7 na 7', miejsce: 'Orlik Wilda · 2,9 km', ile: 3, z: 14, stan: '', naglowek: 'Sobota' },
];

function opisStanu(g: Gra) {
  if (g.stan === 'komplet') return { kolor: 'text-blue-300', pasek: 'bg-blue-500', stan: <Stan rodzaj="komplet">Komplet</Stan>, href: 'mecz-komplet' };
  if (g.stan === 'zamkniete') return { kolor: 'text-slate-400', pasek: 'bg-slate-500', stan: <Stan rodzaj="zamkniete">Zamknięte</Stan>, href: 'mecz' };
  if (g.stan === 'ostatnie') return { kolor: 'text-accent-500', pasek: 'bg-accent-500', stan: <Stan rodzaj="ostatnie">Ostatnie miejsce</Stan>, href: 'mecz' };
  return { kolor: 'text-white', pasek: 'bg-primary-500', stan: <Stan rodzaj="wolne">Wolne {g.z - g.ile}</Stan>, href: 'mecz' };
}

function WierszGry({ g }: { g: Gra }) {
  const s = opisStanu(g);
  return (
    <Link href={m(s.href)} className={`${T.karta} flex items-center gap-3.5 rounded-[18px] p-3.5 transition hover:border-[#2c6a49]`}>
      <div className="w-14 shrink-0 text-center">
        <div className="font-display text-[22px] font-extrabold leading-none">{g.godz}</div>
        <div className={`mt-1 text-[11px] ${T.przygaszony}`}>{g.sport}</div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="truncate text-[15px] font-semibold">{g.tytul}</div>
        <div className={`truncate text-[13px] ${T.przygaszony}`}>{g.miejsce}</div>
        <div className="mt-1"><Pasek procent={(g.ile / g.z) * 100} kolor={s.pasek} /></div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className={`font-display text-2xl font-extrabold leading-none ${s.kolor}`}>{g.ile}/{g.z}</span>
        <span className="scale-90 origin-right">{s.stan}</span>
      </div>
    </Link>
  );
}

function KartaGry({ g }: { g: Gra }) {
  const s = opisStanu(g);
  return (
    <Link href={m(s.href)} className={`${T.karta} flex flex-col gap-2.5 rounded-[18px] p-[18px] transition hover:border-[#2c6a49]`}>
      <div className={`flex justify-between ${T.nadtytul}`}><span>{g.kiedy} · {g.godz}</span><span>{g.sport}</span></div>
      <div className="truncate text-[17px] font-bold">{g.tytul}</div>
      <div className={`text-[13px] ${T.przygaszony}`}>{g.miejsce}</div>
      <div className="mt-1 flex items-center gap-2">
        <Licznik ile={g.ile} z={g.z} rozmiar="maly" kolor={s.kolor} />
        <span className="ml-auto">{s.stan}</span>
      </div>
    </Link>
  );
}

function Filtry() {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {['Wszystkie', 'Dziś', 'Jutro', 'Piłka', 'Siatkówka', 'Kosz'].map((f, i) => (
        <span key={f} className={`shrink-0 rounded-full px-3.5 py-2 text-sm ${i === 0 ? 'bg-accent-500 font-bold text-[#1a1205]' : `border ${T.ramka} font-semibold ${T.jasny}`}`}>{f}</span>
      ))}
    </div>
  );
}

function Wyszukiwarka() {
  return (
    <label className={T.pole}>
      <Ikona nazwa="szukaj" rozmiar={18} />
      <input aria-label="Szukaj" placeholder="Boisko, dzielnica albo nazwa" className="min-w-0 flex-1 bg-transparent text-white outline-none placeholder:text-[#6f9381]" />
    </label>
  );
}

const PINEZKI = [
  { t: '11/12', x: 40, y: 32, k: 'bg-accent-500 text-[#1a1205]' },
  { t: '10/10', x: 64, y: 48, k: 'bg-blue-900 text-blue-100' },
  { t: '7/12', x: 26, y: 57, k: 'bg-primary-700 text-white' },
  { t: '4/6', x: 57, y: 72, k: 'bg-primary-700 text-white' },
  { t: '3/14', x: 16, y: 20, k: 'bg-primary-700 text-white' },
];

function MapaSzkic({ children }: { children?: ReactNode }) {
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0a2418]">
      <svg aria-hidden="true" className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" stroke="#1d4a32" strokeWidth="0.6">
        <path d="M-5 25 C 20 22, 45 32, 105 26" /><path d="M-5 62 C 30 58, 60 72, 105 64" />
        <path d="M30 -5 C 34 25, 24 60, 38 105" /><path d="M72 -5 C 66 35, 80 62, 70 105" />
        <path d="M45 38 C 55 44, 52 50, 62 56" stroke="#14532d" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
      {PINEZKI.map((p) => (
        <Link key={p.t} href={m('mecz')} className={`absolute rounded-full px-2.5 py-1.5 font-display text-sm font-extrabold shadow-[0_6px_16px_rgba(0,0,0,0.4)] ${p.k}`} style={{ left: `${p.x}%`, top: `${p.y}%` }}>{p.t}</Link>
      ))}
      <span className="absolute bottom-3 left-3 text-xs text-[#6f9381]">[mapa w ciemnym motywie]</span>
      {children}
    </div>
  );
}

export function ZnajdzGre() {
  return (
    <Ekran zDolem>
      <GornaNawigacja aktywna="szukaj" />
      <div className="md:mx-auto md:grid md:max-w-6xl md:grid-cols-[640px_1fr] md:gap-0">
        <div className="flex flex-col gap-4 md:py-8 md:pl-12 md:pr-8">
          <div className="md:-ml-5"><Naglowek tytul="Znajdź grę" prawo={<Link href={m('mapa')} aria-label="Mapa" className={`flex h-11 w-11 items-center justify-center rounded-xl border ${T.ramka} bg-[#0b2a1a] md:hidden`}><Ikona nazwa="mapa" rozmiar={20} /></Link>} /></div>
          <div className="flex flex-col gap-3 px-5 md:px-0">
            <div className={`hidden text-sm md:block ${T.przygaszony}`}>Poznań · 12 otwartych gier w tym tygodniu</div>
            <Wyszukiwarka />
            <Filtry />
          </div>
          <div className="flex flex-col gap-2.5 px-5 md:hidden">
            {GRY.map((g) => (
              <div key={g.tytul} className="flex flex-col gap-2.5">
                {g.naglowek && <Nadtytul className="pt-2">{g.naglowek}</Nadtytul>}
                <WierszGry g={g} />
              </div>
            ))}
          </div>
          <div className="hidden grid-cols-2 gap-3.5 md:grid">
            {GRY.map((g) => <KartaGry key={g.tytul} g={g} />)}
          </div>
        </div>
        <div className={`sticky top-0 hidden h-[calc(100vh-85px)] border-l ${T.ramka} md:block`}><MapaSzkic /></div>
      </div>
      <DolnaNawigacja aktywna="szukaj" />
    </Ekran>
  );
}

export function ZnajdzGrePusto() {
  return (
    <Ekran zDolem>
      <GornaNawigacja aktywna="szukaj" />
      <Kolumna className="flex flex-col gap-4 px-0">
        <Naglowek tytul="Znajdź grę" />
        <div className="flex flex-col gap-3 px-5"><Wyszukiwarka /><Filtry /></div>
        <div className="flex flex-col items-center gap-5 px-8 pt-12 text-center">
          <div className="flex items-baseline gap-2 font-display"><span className="text-[96px] font-extrabold leading-[0.8] text-[#4f7a62]">0</span><span className="text-4xl font-semibold text-[#1d4a32]">/ 0</span></div>
          <h2 className="font-display text-[28px] font-extrabold leading-tight">Na razie cisza na boiskach w okolicy.</h2>
          <p className={T.jasny}>Załóż mecz jako pierwszy: zobaczą go gracze w promieniu 10 km. Albo daj znać, że czekasz.</p>
          <Link href={m('kreator-sport')} className={`${T.akcja} w-full`}>Zorganizuj mecz</Link>
          <button className={`${T.akcjaDruga} w-full`}><Ikona nazwa="dzwonek" rozmiar={18} />Powiadom mnie, gdy się pojawi</button>
        </div>
      </Kolumna>
      <DolnaNawigacja aktywna="szukaj" />
    </Ekran>
  );
}

export function Mapa() {
  return (
    <div className="relative h-screen bg-[#061d12] font-sans text-white">
      <MapaSzkic>
        <div className="absolute inset-x-0 top-0 flex gap-2 p-3">
          <Link href={m('znajdz-gre')} aria-label="Wstecz" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-[#061d12]/90"><Ikona nazwa="wstecz" /></Link>
          <div className="flex-1"><Wyszukiwarka /></div>
        </div>
        <div className="absolute inset-x-3 bottom-24 md:bottom-6 md:left-6 md:right-auto md:w-[380px]">
          <Link href={m('mecz')} className={`${T.karta} flex flex-col gap-3 p-4 shadow-[0_20px_50px_rgba(0,0,0,0.5)]`}>
            <div className={`flex justify-between ${T.nadtytul}`}><span className="text-accent-500">Dziś · 18:30</span><span>1,2 km</span></div>
            <div className="text-lg font-bold">Gierka po pracy 6 na 6</div>
            <div className={`text-sm ${T.przygaszony}`}>Orlik przy Szkolnej · sztuczna trawa</div>
            <div className="flex items-center gap-2"><Licznik ile={11} z={12} rozmiar="maly" /><span className="ml-auto"><Stan rodzaj="ostatnie">Ostatnie miejsce</Stan></span></div>
          </Link>
        </div>
      </MapaSzkic>
      <DolnaNawigacja aktywna="szukaj" />
    </div>
  );
}

const SKLAD = [
  ['KM', 'Kamil M.', 'organizator', true], ['AW', 'Ania W.', '', true], ['PB', 'Piotrek B.', '', false], ['TZ', 'Tomek Z.', '+ gość', true],
  ['MD', 'Michał D.', '', true], ['JK', 'Jakub K.', '', false], ['OL', 'Ola L.', '', true], ['RS', 'Radek S.', '', true], ['FP', 'Filip P.', '', false],
] as const;

function GlowaMeczu({ wstecz = 'znajdz-gre' }: { wstecz?: string }) {
  return (
    <>
      <div className="-mx-5 md:hidden">
        <Naglowek wstecz={m(wstecz)} prawo={<button aria-label="Udostępnij" className="flex h-11 w-11 items-center justify-center"><Ikona nazwa="udostepnij" rozmiar={20} /></button>} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Link href={m(wstecz)} className={`hidden text-sm md:block ${T.przygaszony}`}>← Wróć</Link>
        <Nadtytul className="text-accent-500">Czwartek 10 grudnia · 20:00 do 21:30</Nadtytul>
        <h1 className="font-display text-[34px] font-extrabold leading-[1.02] tracking-[-0.02em] md:text-[56px]">Czwartkowa piątka</h1>
        <div className={`text-sm md:text-base ${T.przygaszony}`}>Piłka 5 na 5 · Orlik przy Szkolnej, Poznań · sztuczna trawa</div>
      </div>
    </>
  );
}

function TablicaZapisow({ ile, z, podpis, kolor, inicjaly }: { ile: number; z: number; podpis: string; kolor?: string; inicjaly: string[] }) {
  return (
    <section aria-label="Stan zapisów" className={`${T.karta} relative flex flex-col gap-3 overflow-hidden p-[18px] md:flex-row md:items-center md:gap-10 md:p-8`}>
      <div className="flex items-baseline gap-2">
        <Licznik ile={ile} z={z} rozmiar="ogromny" kolor={kolor} />
        <div className="ml-auto self-center text-right md:hidden">
          <div className="font-bold">15 zł / os.</div>
          <div className={`text-xs ${T.przygaszony}`}>Multisport: 5 zł</div>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-3">
        <div className="hidden text-xl font-bold md:block">{podpis}</div>
        <Sloty inicjaly={inicjaly} wszystkich={z} />
        <div className={`text-[13px] md:text-sm ${T.przygaszony}`}><span className="md:hidden">{podpis} · </span>Rezerwa: 2 osoby w kolejce</div>
      </div>
    </section>
  );
}

function Zakladki({ aktywna }: { aktywna: 'sklad' | 'rozmowa' | 'info' }) {
  const z = (id: string, t: ReactNode, href: string) => (
    <Link href={href} className={`flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-[10px] text-sm ${aktywna === id ? 'bg-primary-700 font-bold text-white' : `font-semibold ${T.jasny}`}`}>{t}</Link>
  );
  return (
    <div role="tablist" className="flex gap-1.5 rounded-[14px] bg-[#0b2a1a] p-1">
      {z('sklad', 'Skład', m('mecz'))}
      {z('rozmowa', <>Rozmowa <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-pink-500 px-1.5 text-[11px] font-bold">3</span></>, m('rozmowa'))}
      {z('info', 'Info', m('mecz'))}
    </div>
  );
}

function ListaSkladu({ platnosci = false }: { platnosci?: boolean }) {
  return (
    <ul className="grid md:grid-cols-3 md:gap-x-6">
      {SKLAD.map(([ini, imie, dop, zaplacil], i) => (
        <li key={ini} className="flex items-center gap-3 border-b border-[#12392577] py-2.5">
          <span className="w-5 font-display text-sm font-extrabold text-[#4f7a62]">{i + 1}</span>
          <Awatar ini={ini} rozmiar={34} />
          <span className="flex-1 text-[15px]">{imie}{dop && <span className={`text-[13px] ${T.przygaszony}`}> · {dop}</span>}</span>
          {platnosci && <span className={`text-xs font-bold ${zaplacil ? 'text-primary-300' : 'text-accent-500'}`}>{zaplacil ? 'Zapłacone' : '15 zł'}</span>}
        </li>
      ))}
    </ul>
  );
}

function BokMeczu({ children }: { children: ReactNode }) {
  return <aside className="hidden flex-col gap-4 md:flex">{children}</aside>;
}

function Szczegoly() {
  return (
    <dl className={`grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 rounded-[22px] border ${T.ramka} p-6 text-sm`}>
      <dt className={T.przygaszony}>Organizator</dt><dd className="font-semibold">Kamil M.</dd>
      <dt className={T.przygaszony}>Adres</dt><dd>ul. Szkolna 12, Poznań</dd>
      <dt className={T.przygaszony}>Nawierzchnia</dt><dd>Sztuczna trawa, oświetlenie</dd>
      <dt className={T.przygaszony}>Zapisy</dt><dd>Otwarte, bez akceptacji</dd>
    </dl>
  );
}

function UkladMeczu({ glowa, tresc, bok, dol, wstecz }: { glowa?: ReactNode; tresc: ReactNode; bok: ReactNode; dol?: ReactNode; wstecz?: string }) {
  return (
    <Ekran zDolem={!!dol}>
      <GornaNawigacja aktywna="szukaj" />
      <div className="mx-auto flex max-w-6xl flex-col gap-5 px-5 md:grid md:grid-cols-[1fr_340px] md:gap-12 md:px-12 md:py-9">
        <div className="flex min-w-0 flex-col gap-5 md:gap-7">
          {glowa ?? <GlowaMeczu wstecz={wstecz} />}
          {tresc}
        </div>
        <BokMeczu>{bok}</BokMeczu>
      </div>
      {dol && <div className={`fixed inset-x-0 bottom-0 border-t ${T.ramka} bg-[#04150d] px-5 pb-6 pt-3.5 md:hidden`}><div className="mx-auto flex max-w-xl items-center gap-3.5">{dol}</div></div>}
    </Ekran>
  );
}

export function Mecz() {
  return (
    <UkladMeczu
      tresc={<>
        <TablicaZapisow ile={9} z={10} podpis="Zostało 1 miejsce" inicjaly={SKLAD.map((s) => s[0])} />
        <Zakladki aktywna="sklad" />
        <ListaSkladu />
      </>}
      bok={<>
        <div className={`${T.karta} flex flex-col gap-4 rounded-[22px] p-6`}>
          <div className="flex items-baseline justify-between"><span className="font-display text-4xl font-extrabold">15 zł</span><span className={`text-sm ${T.przygaszony}`}>za osobę</span></div>
          <div className={`text-[13px] ${T.przygaszony}`}>Z kartą Multisport 5 zł. Płacisz organizatorowi, Bojo pilnuje rozliczenia.</div>
          <Link href={m('mecz-gram')} className={T.akcja}>Dołącz do meczu</Link>
          <button className={`text-sm font-semibold ${T.jasny}`}>Obserwuj</button>
        </div>
        <Szczegoly />
      </>}
      dol={<>
        <div className="shrink-0"><div className={`text-xs ${T.przygaszony}`}>Ostatnie miejsce</div><div className="font-display text-xl font-extrabold">15 zł</div></div>
        <Link href={m('mecz-gram')} className={`${T.akcja} flex-1`}>Dołącz do meczu</Link>
      </>}
    />
  );
}

export function MeczGram() {
  const platnosc = (
    <div className={`${T.karta} flex flex-col gap-3 p-5`}>
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-500/15 text-accent-500"><Ikona nazwa="portfel" rozmiar={20} /></span>
        <div className="flex-1"><div className="font-bold">Do zapłaty 15 zł</div><div className={`text-[13px] ${T.przygaszony}`}>Kamilowi, najpóźniej przed meczem</div></div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button className={T.akcjaZielona}>BLIK na telefon</button>
        <button className={`${T.akcjaDruga} min-h-[44px] text-sm`}>Mam Multisport</button>
      </div>
      <div className={`rounded-xl bg-white/5 px-3 py-2.5 text-[13px] ${T.jasny}`}>Numer do BLIK: 600 *** 812 · tytuł: Czwartkowa piątka</div>
    </div>
  );
  return (
    <UkladMeczu
      tresc={<>
        <section className="flex items-center gap-4 rounded-[20px] bg-primary-700 p-5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/15"><Ikona nazwa="ok" rozmiar={26} /></span>
          <div className="flex-1"><div className="font-display text-2xl font-extrabold leading-tight">Grasz. Jesteś dziesiąty.</div><div className="text-sm text-primary-100">Komplet. Przypomnimy dzień przed meczem.</div></div>
        </section>
        <TablicaZapisow ile={10} z={10} podpis="Komplet" kolor="text-blue-300" inicjaly={[...SKLAD.map((s) => s[0]), 'TY']} />
        <div className="md:hidden">{platnosc}</div>
        <div className="grid grid-cols-2 gap-2.5">
          <button className={`${T.akcjaDruga} text-sm`}><Ikona nazwa="kalendarz" rozmiar={18} />Do kalendarza</button>
          <button className={`${T.akcjaDruga} text-sm`}><Ikona nazwa="pinezka" rozmiar={18} />Dojazd</button>
        </div>
        <Zakladki aktywna="sklad" />
        <ListaSkladu platnosci />
        <button className="py-3 text-sm font-semibold text-red-300">Wypisz się z meczu</button>
      </>}
      bok={<>{platnosc}<Szczegoly /></>}
    />
  );
}

export function MeczKomplet() {
  return (
    <UkladMeczu
      tresc={<>
        <TablicaZapisow ile={10} z={10} podpis="Komplet" kolor="text-blue-300" inicjaly={[...SKLAD.map((s) => s[0]), 'WS']} />
        <section className={`${T.karta} flex flex-col gap-3 p-5`}>
          <Nadtytul>Kolejka rezerwowa</Nadtytul>
          {['Kuba P.', 'Szymon W.'].map((n, i) => (
            <div key={n} className="flex items-center gap-3">
              <span className="w-6 font-display text-xl font-extrabold text-accent-500">{i + 1}.</span><span className="flex-1">{n}</span>
              <span className={`text-xs ${T.przygaszony}`}>od wtorku</span>
            </div>
          ))}
          <div className={`flex items-center gap-3 border-t border-dashed ${T.ramka} pt-3`}>
            <span className="w-6 font-display text-xl font-extrabold text-[#4f7a62]">3.</span><span className={`flex-1 ${T.przygaszony}`}>Tu możesz być Ty</span>
          </div>
          <p className={`text-[13px] ${T.przygaszony}`}>Gdy ktoś się wypisze, organizator da znać pierwszej osobie z kolejki. Nikt nie wskakuje automatycznie.</p>
        </section>
        <Zakladki aktywna="sklad" />
        <ListaSkladu />
      </>}
      bok={<>
        <div className={`${T.karta} flex flex-col gap-4 rounded-[22px] p-6`}>
          <div className="flex items-center justify-between"><span className="font-display text-2xl font-extrabold">Komplet</span><Stan rodzaj="komplet">10 / 10</Stan></div>
          <Link href={m('mecz-gram')} className={T.akcja}>Zapisz się na rezerwę</Link>
        </div>
        <Szczegoly />
      </>}
      dol={<>
        <div className="shrink-0"><div className={`text-xs ${T.przygaszony}`}>Komplet</div><div className="font-display text-xl font-extrabold">3. w kolejce</div></div>
        <Link href={m('mecz-gram')} className={`${T.akcja} flex-1`}>Zapisz się na rezerwę</Link>
      </>}
    />
  );
}

export function MeczOrganizator() {
  return (
    <UkladMeczu
      wstecz="moje-gry"
      tresc={<>
        <TablicaZapisow ile={8} z={10} podpis="Zostały 2 miejsca" inicjaly={SKLAD.slice(0, 8).map((s) => s[0])} />
        <section className="flex flex-col gap-3 rounded-[20px] border border-blue-800 bg-blue-950/60 p-5">
          <div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-blue-400" /><span className="font-bold text-blue-100">2 prośby o dołączenie</span></div>
          {[['WS', 'Wojtek S.', 'grał z Tobą 4 razy'], ['NN', 'Natalia N.', 'pierwszy raz w Bojo']].map(([ini, n, o]) => (
            <div key={ini} className="flex items-center gap-3">
              <Awatar ini={ini} />
              <div className="flex-1"><div className="font-semibold">{n}</div><div className="text-xs text-blue-200/80">{o}</div></div>
              <button className="min-h-[40px] rounded-[10px] bg-blue-500 px-3.5 text-sm font-bold text-white">Przyjmij</button>
              <button aria-label="Odrzuć" className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-white/10"><Ikona nazwa="zamknij" rozmiar={18} /></button>
            </div>
          ))}
        </section>
        <section className="grid grid-cols-3 gap-2.5">
          {[['wyslij', 'Wyślij link'], ['ludzie', 'Drużyny'], ['portfel', 'Rozliczenie']].map(([ik, t]) => (
            <Link key={t} href={m(t === 'Rozliczenie' ? 'rozliczenie' : 'mecz-gotowy')} className={`${T.karta} flex flex-col items-center gap-2 rounded-[16px] py-4 text-sm font-semibold`}><Ikona nazwa={ik} className="text-accent-500" />{t}</Link>
          ))}
        </section>
        <section className={`${T.karta} flex flex-col gap-3 p-5`}>
          <div className="flex items-center justify-between"><Nadtytul>Płatności</Nadtytul><span className="text-sm font-bold">5 z 8 zapłaciło</span></div>
          <Pasek procent={62} kolor="bg-primary-400" />
          <p className={`text-[13px] ${T.przygaszony}`}>Piotrek, Jakub i Filip jeszcze nie. Przypomnienie pójdzie samo dzień przed meczem.</p>
        </section>
        <ListaSkladu platnosci />
      </>}
      bok={<>
        <div className={`${T.karta} flex flex-col gap-3 rounded-[22px] p-6`}>
          <Nadtytul>Organizujesz</Nadtytul>
          <Link href={m('mecz-gotowy')} className={T.akcja}>Wyślij link ekipie</Link>
          <button className={T.akcjaDruga}>Edytuj mecz</button>
          <button className={`${T.akcjaDruga}`}>Zamknij zapisy</button>
          <button className="py-2 text-sm font-semibold text-red-300">Odwołaj mecz</button>
        </div>
        <Szczegoly />
      </>}
    />
  );
}

export function MojeGry() {
  const dalej = [
    ['SOB', '12', 'Siatkówka mieszana', '10:00 · SP 12 · grasz', '8/12'],
    ['WT', '15', 'Kosz 3 na 3', '19:00 · Boisko Malta · rezerwa, 1. miejsce', '6/6'],
    ['CZW', '17', 'Czwartkowa piątka', '20:00 · Orlik przy Szkolnej · organizujesz', '2/10'],
  ];
  return (
    <Ekran zDolem>
      <GornaNawigacja aktywna="mecze" />
      <Kolumna className="flex flex-col gap-4 px-0 md:max-w-3xl md:py-8">
        <Naglowek tytul="Moje gry" prawo={<Link href={m('profil')} aria-label="Twój profil" className="pr-2 md:hidden"><Awatar ini="KM" rozmiar={40} /></Link>} />
        <div className="flex flex-col gap-3.5 px-5">
          <div role="tablist" className="flex gap-1.5 rounded-[14px] bg-[#0b2a1a] p-1 text-sm">
            <span className="flex min-h-10 flex-1 items-center justify-center rounded-[10px] bg-primary-700 font-bold">Nadchodzące</span>
            <span className={`flex min-h-10 flex-1 items-center justify-center font-semibold ${T.jasny}`}>Zaproszenia</span>
            <span className={`flex min-h-10 flex-1 items-center justify-center font-semibold ${T.jasny}`}>Historia</span>
          </div>
          <Link href={m('mecz-organizator')} className={`${T.karta} flex flex-col gap-3 rounded-[22px] p-[18px]`}>
            <div className={`flex justify-between ${T.nadtytul}`}><span className="text-accent-500">Za 2 dni · czw 20:00</span><span>Organizujesz</span></div>
            <div className="font-display text-2xl font-extrabold leading-tight">Czwartkowa piątka</div>
            <div className="flex items-center gap-2">
              <Licznik ile={8} z={10} rozmiar="sredni" />
              <span className="ml-auto flex items-center gap-1.5 text-[13px] font-semibold text-blue-300"><span className="h-2 w-2 rounded-full bg-blue-500" />2 prośby</span>
            </div>
            <Pasek procent={80} />
          </Link>
          <Nadtytul className="pt-1.5">Dalej w kalendarzu</Nadtytul>
          {dalej.map(([dz, d, t, o, l]) => (
            <Link key={t + d} href={m('mecz-gram')} className={`${T.karta} flex items-center gap-3.5 rounded-[16px] px-3.5 py-3`}>
              <div className="w-12 shrink-0 text-center"><div className={`text-[11px] font-bold ${T.przygaszony}`}>{dz}</div><div className="font-display text-2xl font-extrabold leading-none">{d}</div></div>
              <div className="min-w-0 flex-1"><div className="truncate font-semibold">{t}</div><div className={`truncate text-[13px] ${T.przygaszony}`}>{o}</div></div>
              <span className="font-display text-lg font-extrabold">{l}</span>
            </Link>
          ))}
          <Link href={m('rozliczenie')} className="flex items-center gap-3.5 rounded-[16px] border border-dashed border-[#4f7a62] p-3.5">
            <div className="flex-1"><Nadtytul>Do rozliczenia</Nadtytul><div className="mt-1 font-semibold">Wtorek, Hala Rataje: 3 osoby nie zapłaciły</div></div>
            <span className={T.akcjaZielona}>Rozlicz</span>
          </Link>
        </div>
      </Kolumna>
      <DolnaNawigacja aktywna="mecze" />
    </Ekran>
  );
}

export function Rozliczenie() {
  const gracze = [['KM', 'Kamil M.', 2, true, true], ['AW', 'Ania W.', 1, true, true], ['PB', 'Piotrek B.', 0, true, false], ['TZ', 'Tomek Z.', 0, true, true], ['MD', 'Michał D.', 1, false, false]] as const;
  return (
    <Ekran zDolem>
      <GornaNawigacja aktywna="mecze" />
      <Kolumna className="flex flex-col gap-5 px-0 md:max-w-3xl md:py-8">
        <Naglowek wstecz={m('moje-gry')} />
        <div className="flex flex-col gap-5 px-5">
          <div className="flex flex-col gap-1.5">
            <Nadtytul className="text-accent-500">Wtorek 8 grudnia · rozegrany</Nadtytul>
            <h1 className="font-display text-[34px] font-extrabold leading-none">Jak poszło?</h1>
          </div>
          <section className={`${T.karta} flex items-center justify-between p-5`}>
            {[['Zieloni', 7, 'text-white'], ['Biali', 5, 'text-[#4f7a62]']].map(([d, w, k], i) => (
              <div key={d as string} className={`flex flex-col items-center gap-1 ${i ? 'order-3' : ''}`}>
                <span className={`font-display text-[72px] font-extrabold leading-[0.85] ${k}`}>{w}</span>
                <span className={`text-sm ${T.przygaszony}`}>{d}</span>
              </div>
            ))}
            <span className={`order-2 font-display text-3xl ${T.ciemnyNumer}`}>:</span>
          </section>
          <section className="flex flex-col gap-1">
            <div className="flex items-center justify-between pb-2"><Nadtytul>Kto był i kto zapłacił</Nadtytul><span className="text-sm font-bold">45 zł do odebrania</span></div>
            {gracze.map(([ini, n, gole, byl, zaplacil]) => (
              <div key={ini} className="flex items-center gap-3 border-b border-[#12392577] py-2.5">
                <Awatar ini={ini} rozmiar={34} />
                <span className={`flex-1 ${byl ? '' : 'text-[#6f9381] line-through'}`}>{n}</span>
                {gole > 0 && <span className="text-sm font-bold text-accent-500">{gole} gol{gole > 1 ? 'e' : ''}</span>}
                <button className={`min-h-9 rounded-full px-3 text-xs font-bold ${!byl ? 'bg-slate-700 text-slate-200' : zaplacil ? 'bg-primary-700 text-white' : 'border border-accent-500 text-accent-500'}`}>{!byl ? 'Nie był' : zaplacil ? 'Zapłacone' : '15 zł'}</button>
              </div>
            ))}
          </section>
        </div>
      </Kolumna>
      <div className={`fixed inset-x-0 bottom-0 border-t ${T.ramka} bg-[#04150d] px-5 pb-6 pt-3.5`}>
        <div className="mx-auto flex max-w-xl gap-3"><button className={`${T.akcjaDruga} flex-1`}>Przypomnij</button><Link href={m('moje-gry')} className={`${T.akcja} flex-[2]`}>Zapisz wynik</Link></div>
      </div>
    </Ekran>
  );
}
