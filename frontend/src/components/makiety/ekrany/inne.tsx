import Link from 'next/link';
import type { ReactNode } from 'react';
import { Awatar, DolnaNawigacja, Ekran, GornaNawigacja, Ikona, Kolumna, Licznik, Nadtytul, Naglowek, Stan, T, m } from '../wspolne';

function Wiersz({ ikona, children, prawo, href = '#' }: { ikona: string; children: ReactNode; prawo?: ReactNode; href?: string }) {
  return (
    <Link href={href} className={`flex min-h-[56px] items-center gap-3.5 border-b border-[#12392577] px-1 py-3`}>
      <Ikona nazwa={ikona} rozmiar={20} className="text-[#9dbfab]" />
      <span className="flex-1">{children}</span>
      {prawo ?? <span className={`text-lg ${T.przygaszony}`} aria-hidden="true">›</span>}
    </Link>
  );
}

function Statystyki() {
  return (
    <div className="grid grid-cols-3 gap-2.5 text-center">
      {[['47', 'meczów'], ['23', 'gole'], ['94%', 'obecności']].map(([l, p]) => (
        <div key={p} className={`${T.karta} rounded-[16px] px-2 py-4`}><div className="font-display text-[34px] font-extrabold leading-none text-accent-500">{l}</div><div className={`mt-1.5 text-xs ${T.przygaszony}`}>{p}</div></div>
      ))}
    </div>
  );
}

export function Profil() {
  return (
    <Ekran zDolem>
      <GornaNawigacja />
      <Kolumna className="flex flex-col gap-5 px-0 md:max-w-3xl md:py-8">
        <Naglowek tytul="Profil" />
        <div className="flex flex-col gap-5 px-5">
          <div className="flex items-center gap-4">
            <Awatar ini="KM" rozmiar={72} />
            <div className="flex-1"><div className="font-display text-[26px] font-extrabold leading-tight">Kamil Mazur</div><div className={`text-sm ${T.przygaszony}`}>kamil@przyklad.pl</div></div>
            <button className={`text-sm font-semibold text-accent-500`}>Edytuj</button>
          </div>
          <Statystyki />
          <Link href={m('gracz')} className={`text-center text-sm font-semibold ${T.jasny}`}>Zobacz, jak widzą Cię inni <span aria-hidden="true">→</span></Link>
          <section>
            <Nadtytul className="pb-1">Ustawienia</Nadtytul>
            <Wiersz ikona="dzwonek" href={m('powiadomienia')} prawo={<span className={`text-sm ${T.przygaszony}`}>Telefon i mail</span>}>Powiadomienia</Wiersz>
            <Wiersz ikona="pinezka" prawo={<span className={`text-sm ${T.przygaszony}`}>2 alerty</span>}>Alerty o nowych meczach</Wiersz>
            <Wiersz ikona="portfel" prawo={<span className={`text-sm ${T.przygaszony}`}>Multisport</span>}>Karta sportowa</Wiersz>
            <Wiersz ikona="czat">Zgłoś błąd</Wiersz>
            <Wiersz ikona="wyloguj" href={m('logowanie')} prawo={<span />}>Wyloguj się</Wiersz>
          </section>
          <button className="py-2 text-sm text-red-300/80">Usuń konto</button>
        </div>
      </Kolumna>
      <DolnaNawigacja />
    </Ekran>
  );
}

export function Gracz() {
  const historia = [['Wt 8.12', 'Czwartkowa piątka', 'W 7:5', '2 gole'], ['Czw 3.12', 'Czwartkowa piątka', 'P 4:6', '1 gol'], ['Sob 28.11', 'Siatka mieszana', 'W 3:1', '']];
  return (
    <Ekran zDolem>
      <GornaNawigacja />
      <div className="relative overflow-hidden border-b border-[#1d4a32] bg-[#0a2418]">
        <svg aria-hidden="true" className="absolute inset-0 h-full w-full" viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" fill="none" stroke="white" strokeOpacity="0.05" strokeWidth="2"><line x1="200" y1="0" x2="200" y2="200" /><circle cx="200" cy="100" r="50" /></svg>
        <Kolumna className="relative flex flex-col gap-4 px-0 pb-6 md:max-w-3xl">
          <Naglowek wstecz={m('mecz')} />
          <div className="flex items-center gap-4 px-5">
            <Awatar ini="KM" rozmiar={80} />
            <div>
              <div className="font-display text-[32px] font-extrabold leading-none">Kamil M.</div>
              <div className={`mt-1.5 text-sm ${T.przygaszony}`}>Poznań · w Bojo od marca 2025</div>
              <div className="mt-2 flex gap-1.5"><Stan rodzaj="grasz">Organizator</Stan><Stan rodzaj="wolne">Bramkarz</Stan></div>
            </div>
          </div>
        </Kolumna>
      </div>
      <Kolumna className="flex flex-col gap-5 py-5 md:max-w-3xl">
        <Statystyki />
        <section className="flex flex-col">
          <Nadtytul className="pb-1">Ostatnie mecze</Nadtytul>
          {historia.map(([d, t, w, g]) => (
            <div key={d} className="flex items-center gap-3 border-b border-[#12392577] py-3">
              <span className={`w-16 text-[13px] ${T.przygaszony}`}>{d}</span>
              <span className="flex-1 truncate">{t}</span>
              {g && <span className="text-[13px] font-bold text-accent-500">{g}</span>}
              <span className={`w-14 text-right font-display font-extrabold ${w.startsWith('W') ? 'text-primary-300' : 'text-[#6f9381]'}`}>{w}</span>
            </div>
          ))}
        </section>
        <button className={T.akcjaDruga}><Ikona nazwa="czat" rozmiar={18} />Napisz wiadomość</button>
      </Kolumna>
      <DolnaNawigacja />
    </Ekran>
  );
}

export function Obiekt() {
  return (
    <Ekran zDolem>
      <GornaNawigacja aktywna="szukaj" />
      <div className="relative h-56 overflow-hidden bg-[#0a2418] md:h-72">
        <div className="absolute inset-0 flex items-center justify-center p-8 text-center text-sm text-[#6f9381]">[ZDJĘCIE OBIEKTU: prawdziwe, z boku boiska, wieczorem]</div>
        <div className="absolute left-0 top-0 md:hidden"><Naglowek wstecz={m('mapa')} /></div>
      </div>
      <Kolumna className="flex flex-col gap-5 py-5 md:max-w-3xl">
        <div className="flex flex-col gap-1.5">
          <Nadtytul>Orlik · Poznań, Jeżyce</Nadtytul>
          <h1 className="font-display text-[34px] font-extrabold leading-none">Orlik przy Szkolnej</h1>
          <div className={`text-sm ${T.przygaszony}`}>ul. Szkolna 12 · 1,2 km od Ciebie</div>
        </div>
        <div className="flex flex-wrap gap-2">
          {['Sztuczna trawa', 'Oświetlenie', '30 × 62 m', 'Szatnie', 'Bezpłatny'].map((c) => <span key={c} className={`rounded-full border ${T.ramka} px-3 py-1.5 text-sm ${T.jasny}`}>{c}</span>)}
        </div>
        <section className="flex flex-col gap-2.5">
          <Nadtytul>Nadchodzące mecze tutaj</Nadtytul>
          {([['Dziś · 18:30', 'Gierka po pracy 6 na 6', 11, 12], ['Czw · 20:00', 'Czwartkowa piątka', 8, 10]] as const).map(([k, t, i, z]) => (
            <Link key={t} href={m('mecz')} className={`${T.karta} flex items-center gap-3 rounded-[18px] p-4`}>
              <div className="flex-1"><div className={`text-xs font-bold uppercase tracking-wider text-accent-500`}>{k}</div><div className="font-semibold">{t}</div></div>
              <Licznik ile={i} z={z} rozmiar="maly" kolor={i === z - 1 ? 'text-accent-500' : 'text-white'} />
            </Link>
          ))}
        </section>
        <div className="grid grid-cols-2 gap-2.5">
          <Link href={m('kreator-sport')} className={T.akcja}>Zagraj tutaj</Link>
          <button className={T.akcjaDruga}><Ikona nazwa="pinezka" rozmiar={18} />Dojazd</button>
        </div>
      </Kolumna>
      <DolnaNawigacja aktywna="szukaj" />
    </Ekran>
  );
}

export function Turnieje() {
  const lista = [
    ['Na żywo', 'Zimowy Puchar Jeżyc', 'Piłka 5 na 5 · 8 drużyn · Hala Arena', 'grasz'],
    ['Sob 19.12', 'Mikołajkowa siatka', 'Siatkówka · 6 drużyn · zapisy do 15.12', 'wolne'],
    ['Zakończony', 'Liga Orlików jesień', 'Piłka 6 na 6 · 10 drużyn', 'zamkniete'],
  ] as const;
  return (
    <Ekran zDolem>
      <GornaNawigacja aktywna="turnieje" />
      <Kolumna className="flex flex-col gap-4 px-0 md:max-w-3xl md:py-8">
        <Naglowek tytul="Turnieje" prawo={<Link href={m('kreator-sport')} aria-label="Nowy turniej" className={`mr-2 flex h-11 w-11 items-center justify-center rounded-xl border ${T.ramka}`}><Ikona nazwa="plus" /></Link>} />
        <div className="flex flex-col gap-2.5 px-5">
          {lista.map(([k, n, o, s]) => (
            <Link key={n} href={m('turniej')} className={`${T.karta} flex flex-col gap-2 rounded-[18px] p-[18px]`}>
              <div className="flex items-center justify-between">
                <span className={`flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider ${k === 'Na żywo' ? 'text-primary-300' : 'text-[#9dbfab]'}`}>{k === 'Na żywo' && <span className="h-2 w-2 animate-pulse rounded-full bg-primary-400" />}{k}</span>
                <Stan rodzaj={s}>{s === 'grasz' ? 'Twoja drużyna gra' : s === 'wolne' ? 'Zapisy otwarte' : 'Wyniki'}</Stan>
              </div>
              <div className="font-display text-[22px] font-extrabold leading-tight">{n}</div>
              <div className={`text-sm ${T.przygaszony}`}>{o}</div>
            </Link>
          ))}
        </div>
      </Kolumna>
      <DolnaNawigacja />
    </Ekran>
  );
}

export function Turniej() {
  const tabela = [['FC Szkolna', 3, 7, '+6', true], ['Biuro FC', 3, 6, '+3', true], ['Rataje United', 3, 3, '-2', false], ['Wilda Boys', 3, 1, '-7', false]] as const;
  return (
    <Ekran zDolem>
      <GornaNawigacja aktywna="turnieje" />
      <Kolumna className="flex flex-col gap-5 px-0 md:max-w-3xl md:py-8">
        <Naglowek wstecz={m('turnieje')} />
        <div className="flex flex-col gap-5 px-5">
          <div className="flex flex-col gap-1.5">
            <Nadtytul className="text-primary-300">Na żywo · Hala Arena</Nadtytul>
            <h1 className="font-display text-[34px] font-extrabold leading-none">Zimowy Puchar Jeżyc</h1>
          </div>
          <section className={`${T.karta} flex flex-col gap-3 p-5`}>
            <div className={`flex justify-between ${T.nadtytul}`}><span>Półfinał · 2. połowa</span><span className="text-primary-300">14:32</span></div>
            <div className="flex items-center justify-between gap-3">
              <span className="flex-1 text-right font-bold">FC Szkolna</span>
              <span className="flex items-baseline gap-2 font-display font-extrabold"><span className="text-[56px] leading-none text-accent-500">3</span><span className="text-2xl text-[#4f7a62]">:</span><span className="text-[56px] leading-none">2</span></span>
              <span className="flex-1 font-bold">Rataje United</span>
            </div>
            <div className={`text-center text-[13px] ${T.przygaszony}`}>Gole: Mazur 2, Wiśniewska · Zieliński, Pawlak</div>
          </section>
          <section>
            <Nadtytul className="pb-2">Grupa A</Nadtytul>
            <div className={`${T.karta} overflow-hidden rounded-[18px]`}>
              <div className={`grid grid-cols-[1fr_40px_44px_44px] px-4 py-2 text-xs font-bold ${T.przygaszony}`}><span>Drużyna</span><span className="text-center">M</span><span className="text-center">+/-</span><span className="text-right">Pkt</span></div>
              {tabela.map(([n, mecze, pkt, bil, awans], i) => (
                <div key={n} className={`grid grid-cols-[1fr_40px_44px_44px] items-center border-t ${T.ramka} px-4 py-3 ${awans ? '' : 'opacity-70'}`}>
                  <span className="flex items-center gap-2.5"><span className={`w-4 font-display font-extrabold ${awans ? 'text-accent-500' : 'text-[#4f7a62]'}`}>{i + 1}</span>{n}</span>
                  <span className="text-center">{mecze}</span><span className="text-center">{bil}</span>
                  <span className="text-right font-display text-lg font-extrabold">{pkt}</span>
                </div>
              ))}
            </div>
            <div className={`mt-2 flex items-center gap-2 text-xs ${T.przygaszony}`}><span className="h-2 w-2 rounded-full bg-accent-500" />Awans do półfinału</div>
          </section>
          <section>
            <Nadtytul className="pb-2">Drabinka</Nadtytul>
            <div className="grid grid-cols-2 gap-3">
              {[[['FC Szkolna', 3], ['Rataje United', 2]], [['Biuro FC', 1], ['Grunwald Team', 1]]].map((para, i) => (
                <div key={i} className={`${T.karta} flex flex-col rounded-[14px]`}>
                  {para.map(([d, w], j) => (
                    <div key={d as string} className={`flex items-center justify-between px-3 py-2.5 text-sm ${j ? `border-t ${T.ramka}` : ''}`}><span className="truncate">{d}</span><span className="font-display font-extrabold">{w}</span></div>
                  ))}
                </div>
              ))}
            </div>
            <div className={`mt-3 rounded-[14px] border border-dashed border-[#4f7a62] py-4 text-center ${T.przygaszony}`}>Finał · 16:00</div>
          </section>
        </div>
      </Kolumna>
      <DolnaNawigacja />
    </Ekran>
  );
}
