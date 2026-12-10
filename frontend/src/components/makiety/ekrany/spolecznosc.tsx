import Link from 'next/link';
import { Awatar, DolnaNawigacja, Ekran, GornaNawigacja, Ikona, Kolumna, Licznik, Nadtytul, Naglowek, Plakietka, T, m } from '../wspolne';

const EKIPY = [
  { ini: 'CP', nazwa: 'Czwartkowa piątka', ludzi: 18, mecz: 'Czw 20:00 · 8/10', wiad: 3, nowosc: false },
  { ini: 'SM', nazwa: 'Siatka mieszana Rataje', ludzi: 24, mecz: 'Sob 10:00 · 8/12', wiad: 0, nowosc: true },
  { ini: 'BK', nazwa: 'Biuro po godzinach', ludzi: 9, mecz: 'Brak meczu w tym tygodniu', wiad: 0, nowosc: false },
];

export function Ekipy() {
  return (
    <Ekran zDolem>
      <GornaNawigacja aktywna="ekipy" />
      <Kolumna className="flex flex-col gap-4 px-0 md:max-w-3xl md:py-8">
        <Naglowek tytul="Ekipy" prawo={<Link href={m('ekipa')} aria-label="Nowa ekipa" className={`mr-2 flex h-11 w-11 items-center justify-center rounded-xl border ${T.ramka}`}><Ikona nazwa="plus" /></Link>} />
        <div className="flex flex-col gap-2.5 px-5">
          {EKIPY.map((e) => (
            <Link key={e.nazwa} href={m('ekipa')} className={`${T.karta} flex items-center gap-3.5 rounded-[18px] p-3.5`}>
              <span className="relative">
                <span className="flex h-14 w-14 items-center justify-center rounded-[16px] bg-primary-700 font-display text-lg font-extrabold">{e.ini}</span>
                {e.nowosc && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-[#0b2a1a] bg-orange-500" />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate font-bold">{e.nazwa}</div>
                <div className={`text-[13px] ${T.przygaszony}`}>{e.ludzi} osób · {e.mecz}</div>
              </div>
              {e.wiad > 0 && <Plakietka rodzaj="wiadomosci">{e.wiad}</Plakietka>}
            </Link>
          ))}
          <div className="mt-4 flex flex-col gap-3 rounded-[18px] border border-dashed border-[#4f7a62] p-5">
            <div className="font-bold">Masz kod od kolegi?</div>
            <div className="flex gap-2">
              <input aria-label="Kod ekipy" placeholder="np. K7M2QX" className="h-12 min-w-0 flex-1 rounded-[14px] border border-[#1d4a32] bg-[#0b2a1a] px-4 font-display text-lg font-extrabold uppercase tracking-[0.2em] text-white placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-[#6f9381]" />
              <button className={T.akcjaZielona}>Dołącz</button>
            </div>
          </div>
        </div>
      </Kolumna>
      <DolnaNawigacja aktywna="ekipy" />
    </Ekran>
  );
}

export function Ekipa() {
  const wpisy = [['AW', 'Ania W.', 'Ktoś ma pompkę? Piłka z zeszłego tygodnia ledwo żyje.', '2 godz.'], ['KM', 'Kamil M.', 'Od stycznia gramy na Szkolnej, Rataje zamykają na remont.', 'wczoraj']];
  return (
    <Ekran zDolem>
      <GornaNawigacja aktywna="ekipy" />
      <Kolumna className="flex flex-col gap-5 px-0 md:max-w-3xl md:py-8">
        <Naglowek wstecz={m('ekipy')} prawo={<button aria-label="Ustawienia ekipy" className="flex h-11 w-11 items-center justify-center"><Ikona nazwa="ustawienia" rozmiar={20} /></button>} />
        <div className="flex flex-col gap-5 px-5">
          <div className="flex items-center gap-4">
            <span className="flex h-16 w-16 items-center justify-center rounded-[18px] bg-primary-700 font-display text-2xl font-extrabold">CP</span>
            <div><h1 className="font-display text-[30px] font-extrabold leading-none">Czwartkowa piątka</h1><div className={`mt-1 text-sm ${T.przygaszony}`}>18 osób · gramy od 2024</div></div>
          </div>
          <Link href={m('mecz-organizator')} className={`${T.karta} flex flex-col gap-3 rounded-[22px] p-[18px]`}>
            <div className={`flex justify-between ${T.nadtytul}`}><span className="text-accent-500">Najbliższy · czw 20:00</span><span>Szkolna</span></div>
            <div className="flex items-center gap-2"><Licznik ile={8} z={10} rozmiar="sredni" /><span className={`ml-auto rounded-full bg-primary-700 px-3 py-1.5 text-sm font-semibold`}>Grasz</span></div>
          </Link>
          <div className="grid grid-cols-3 gap-2.5 text-center">
            {[['14', 'meczów'], ['9,6', 'średnio na mecz'], ['31', 'goli Kamila']].map(([l, p]) => (
              <div key={p} className={`${T.karta} rounded-[16px] px-2 py-3.5`}><div className="font-display text-[28px] font-extrabold leading-none">{l}</div><div className={`mt-1 text-xs ${T.przygaszony}`}>{p}</div></div>
            ))}
          </div>
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between"><Nadtytul>Tablica</Nadtytul><Link href={m('rozmowa')} className="flex items-center gap-1.5 text-sm font-semibold text-pink-300">Nowe <Plakietka rodzaj="wiadomosci">3</Plakietka></Link></div>
            {wpisy.map(([ini, n, t, k]) => (
              <div key={n} className="flex gap-3">
                <Awatar ini={ini} rozmiar={34} />
                <div className="flex-1 rounded-[16px] rounded-tl-[4px] bg-white/5 px-3.5 py-2.5">
                  <div className="flex justify-between text-[13px]"><span className="font-semibold">{n}</span><span className={T.przygaszony}>{k}</span></div>
                  <div className={`mt-0.5 text-[15px] leading-snug ${T.jasny}`}>{t}</div>
                </div>
              </div>
            ))}
          </section>
          <section className={`flex items-center gap-3 rounded-[18px] border border-dashed border-[#4f7a62] p-4`}>
            <div className="flex-1"><Nadtytul>Kod dla nowych</Nadtytul><div className="mt-1 font-display text-2xl font-extrabold tracking-[0.2em] text-accent-500">K7M2QX</div></div>
            <button className={T.akcjaZielona}><Ikona nazwa="udostepnij" rozmiar={16} />Zaproś</button>
          </section>
        </div>
      </Kolumna>
      <DolnaNawigacja aktywna="ekipy" />
    </Ekran>
  );
}

export function Rozmowy() {
  const lista = [
    ['mecz', 'Czwartkowa piątka', 'Tomek: biorę dwie piłki', '20:14', 3, 'CP'],
    ['ekipa', 'Siatka mieszana Rataje', 'Ola: ktoś zna salę na Winogradach?', '18:02', 1, 'SM'],
    ['dm', 'Ania W.', 'To do czwartku!', 'wt', 0, 'AW'],
    ['mecz', 'Kosz 3 na 3', 'Ty: będę 10 min później', 'pon', 0, 'K3'],
  ] as const;
  const podpis = { mecz: 'Mecz', ekipa: 'Ekipa', dm: 'Prywatna' };
  return (
    <Ekran zDolem>
      <GornaNawigacja aktywna="rozmowy" />
      <Kolumna className="flex flex-col gap-3 px-0 md:max-w-3xl md:py-8">
        <Naglowek tytul="Rozmowy" />
        <ul className="flex flex-col px-3">
          {lista.map(([typ, n, ost, k, ile, ini]) => (
            <li key={n}>
              <Link href={m('rozmowa')} className="flex items-center gap-3.5 rounded-[16px] px-2 py-3 hover:bg-white/5">
                {typ === 'dm' ? <Awatar ini={ini} rozmiar={52} /> : <span className={`flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[16px] font-display font-extrabold ${typ === 'mecz' ? 'bg-[#0b3420] text-accent-500' : 'bg-primary-700'}`}>{ini}</span>}
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2"><span className={`truncate ${ile ? 'font-bold' : 'font-semibold'}`}>{n}</span><span className={`shrink-0 text-xs ${T.przygaszony}`}>{k}</span></div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`truncate text-sm ${ile ? 'text-white' : T.przygaszony}`}><span className="text-[11px] font-bold uppercase tracking-wider text-[#6f9381]">{podpis[typ]} · </span>{ost}</span>
                    {ile > 0 && <Plakietka rodzaj="wiadomosci">{ile}</Plakietka>}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </Kolumna>
      <DolnaNawigacja aktywna="rozmowy" />
    </Ekran>
  );
}

export function Rozmowa() {
  const wiad = [
    ['KM', 'Kamil M.', 'Jutro gramy, komplet. Kto bierze znaczniki?', false, '19:40'],
    ['AW', 'Ania W.', 'Ja mam, wezmę', false, '19:42'],
    ['', '', 'Super, dzięki', true, '19:43'],
    ['TZ', 'Tomek Z.', 'Biorę dwie piłki', false, '20:14'],
  ] as const;
  return (
    <div className={`flex h-screen flex-col bg-[#061d12] font-sans text-white`}>
      <header className={`flex items-center gap-3 border-b ${T.ramka} px-2 py-2`}>
        <Link href={m('rozmowy')} aria-label="Wstecz" className="flex h-11 w-11 items-center justify-center"><Ikona nazwa="wstecz" /></Link>
        <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#0b3420] font-display text-sm font-extrabold text-accent-500">CP</span>
        <Link href={m('mecz-gram')} className="flex-1"><div className="font-bold leading-tight">Czwartkowa piątka</div><div className={`text-xs ${T.przygaszony}`}>Mecz czw 20:00 · 10/10</div></Link>
      </header>
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-end gap-2 overflow-y-auto px-4 py-4">
        <div className={`my-2 text-center text-xs font-semibold ${T.przygaszony}`}>Dziś</div>
        <div className={`mx-auto mb-2 rounded-full bg-white/5 px-3 py-1.5 text-xs ${T.jasny}`}>Filip dołączył do meczu. Jest komplet: 10/10</div>
        {wiad.map(([ini, n, t, ja, g], i) => (
          <div key={i} className={`flex items-end gap-2 ${ja ? 'justify-end' : ''}`}>
            {!ja && <Awatar ini={ini} rozmiar={28} />}
            <div className={`max-w-[75%] rounded-[18px] px-3.5 py-2 ${ja ? 'rounded-br-[4px] bg-primary-700' : 'rounded-bl-[4px] bg-white/10'}`}>
              {!ja && <div className="text-xs font-semibold text-accent-500">{n}</div>}
              <div className="text-[15px] leading-snug">{t}</div>
              <div className="text-right text-[10px] text-white/50">{g}</div>
            </div>
          </div>
        ))}
      </div>
      <div className={`border-t ${T.ramka} bg-[#04150d] px-3 pb-6 pt-2.5`}>
        <div className="mx-auto flex max-w-xl items-center gap-2">
          <input aria-label="Wiadomość" placeholder="Napisz do składu" className="h-12 min-w-0 flex-1 rounded-full border border-[#1d4a32] bg-[#0b2a1a] px-4 text-[15px] text-white placeholder:text-[#6f9381]" />
          <button aria-label="Wyślij" className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-500 text-[#1a1205]"><Ikona nazwa="wyslij" rozmiar={20} /></button>
        </div>
      </div>
    </div>
  );
}

export function Powiadomienia() {
  const lista = [
    ['blue', 'Wojtek S. prosi o dołączenie', 'Czwartkowa piątka · 10 min temu', true],
    ['blue', 'Zwolniło się miejsce. Wchodzisz?', 'Kosz 3 na 3 · jesteś 1. w kolejce · 1 godz.', true],
    ['green', 'Komplet! 10/10', 'Czwartkowa piątka · 2 godz.', false],
    ['amber', 'Jutro gracie o 20:00', 'Czwartkowa piątka · przypomnienie · wczoraj', false],
    ['slate', 'Kamil zamknął zapisy', 'Piątkowy futsal · wt', false],
  ] as const;
  const kropka = { blue: 'bg-blue-500', green: 'bg-primary-500', amber: 'bg-accent-500', slate: 'bg-slate-500' };
  return (
    <Ekran zDolem>
      <GornaNawigacja />
      <Kolumna className="flex flex-col gap-3 px-0 md:max-w-3xl md:py-8">
        <Naglowek tytul="Powiadomienia" wstecz={m('moje-gry')} />
        <ul className="flex flex-col px-3">
          {lista.map(([k, t, o, akcja]) => (
            <li key={t} className="flex gap-3.5 rounded-[16px] px-2 py-3.5">
              <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${kropka[k]}`} />
              <div className="flex flex-1 flex-col gap-2">
                <div><div className="font-semibold">{t}</div><div className={`text-[13px] ${T.przygaszony}`}>{o}</div></div>
                {akcja && <div className="flex gap-2"><button className="min-h-10 rounded-[10px] bg-blue-500 px-4 text-sm font-bold">Tak</button><button className="min-h-10 rounded-[10px] bg-white/10 px-4 text-sm font-semibold">Nie</button></div>}
              </div>
            </li>
          ))}
        </ul>
      </Kolumna>
      <DolnaNawigacja />
    </Ekran>
  );
}
