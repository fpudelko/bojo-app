'use client';

// Clickable mockups for "sparingi" (a team looking for an opponent), agreed
// with the owner on 2026-12-28. State lives in the component only: nothing is
// saved. The rules these screens assume are listed in docs/makiety.md.
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import KolumnaBoiska from '@/components/ui/KolumnaBoiska';
import { DolnaNawigacja, Ekran, GornaNawigacja, Ikona, Kolumna, Nadtytul, Naglowek, T, m } from '../wspolne';

const POZIOMY = [
  { nazwa: 'Dla zabawy', opis: 'Wynik jest na drugim planie' },
  { nazwa: 'Gramy regularnie', opis: 'Znamy się z boiska, gramy co tydzień' },
  { nazwa: 'Gramy w lidze', opis: 'Mamy stały skład i doświadczenie w rozgrywkach' },
];

const SPORTY = [
  { id: 'piłka nożna', nazwa: 'Piłka nożna', ikona: 'pilka', formaty: ['5 na 5', '7 na 7', '11 na 11'] },
  { id: 'siatkówka', nazwa: 'Siatkówka', ikona: 'siatka', formaty: ['6 na 6', '4 na 4'] },
  { id: 'koszykówka', nazwa: 'Koszykówka', ikona: 'kosz', formaty: ['3 na 3', '5 na 5'] },
  { id: 'siatkówka plażowa', nazwa: 'Siatkówka plażowa', ikona: 'plaza', formaty: ['2 na 2', '3 na 3', '4 na 4'] },
];

// ---------------------------------------------------------------- small parts

function PlakietkaSparing() {
  return <span className="inline-flex rounded-md bg-[#e6f4ec] px-1.5 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.06em] text-[#061d12]">Sparing</span>;
}

function Wybor({ zaznaczony, onClick, tytul, opis, ikona }: { zaznaczony: boolean; onClick: () => void; tytul: string; opis?: string; ikona?: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={zaznaczony}
      onClick={onClick}
      className={`flex min-h-[56px] w-full items-center gap-3 rounded-[16px] bg-[#0b2a1a] px-4 py-3 text-left ${zaznaczony ? 'border-2 border-accent-500' : `border-2 ${T.ramka}`}`}
    >
      {ikona && <Ikona nazwa={ikona} className={zaznaczony ? 'text-accent-500' : T.przygaszony} />}
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-white">{tytul}</span>
        {opis && <span className={`block text-[13px] leading-snug ${T.przygaszony}`}>{opis}</span>}
      </span>
    </button>
  );
}

function Pigulka({ zaznaczona, onClick, children }: { zaznaczona: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={zaznaczona}
      onClick={onClick}
      className={`min-h-[44px] whitespace-nowrap rounded-full px-4 text-sm font-semibold ${zaznaczona ? 'bg-primary-700 text-white' : `border ${T.ramka} ${T.jasny}`}`}
    >
      {children}
    </button>
  );
}

function Grupa({ tytul, children }: { tytul: string; children: ReactNode }) {
  return (
    <section role="group" aria-label={tytul} className="flex flex-col gap-2.5">
      <h2 className={`text-[15px] font-semibold ${T.jasny}`}>{tytul}</h2>
      {children}
    </section>
  );
}

const poleTekstowe = 'w-full rounded-[14px] border border-[#1d4a32] bg-[#0b2a1a] px-3.5 py-3 text-[16px] text-white placeholder:text-[#7fa390]';

/** Bottom sheet on the phone, centred card from md. */
function Okno({ tytul, zamknij, children }: { tytul: string; zamknij: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 md:items-center" onClick={zamknij}>
      <div role="dialog" aria-modal="true" aria-label={tytul} onClick={(e) => e.stopPropagation()} className={`flex max-h-[90vh] w-full flex-col gap-4 overflow-y-auto rounded-t-[24px] border ${T.ramka} bg-[#061d12] p-5 pb-8 md:max-w-lg md:rounded-[24px]`}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-[26px] font-extrabold leading-tight">{tytul}</h2>
          <button type="button" onClick={zamknij} aria-label="Zamknij" className="flex h-11 w-11 shrink-0 items-center justify-center"><Ikona nazwa="zamknij" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function DolnyPasek({ children }: { children: ReactNode }) {
  return (
    <div className={`fixed inset-x-0 bottom-0 z-40 border-t ${T.ramka} bg-[#04150d] px-5 pb-6 pt-3.5`}>
      <div className="mx-auto max-w-xl">{children}</div>
    </div>
  );
}

/** "Who is playing": shared by the ad form and by the "Zagramy" sheet. */
function KtoGra({ kto, ustaw, nazwa, ustawNazwe, opis, ustawOpis }: { kto: Kto; ustaw: (k: Kto) => void; nazwa: string; ustawNazwe: (s: string) => void; opis: string; ustawOpis: (s: string) => void }) {
  return (
    <div className="flex flex-col gap-2.5">
      <div role="radiogroup" aria-label="Kto gra?" className="flex flex-col gap-2.5">
        <Wybor zaznaczony={kto === 'ekipa'} onClick={() => ustaw('ekipa')} ikona="ludzie" tytul="Czwartek Rataje" opis="Twoja ekipa w Bojo, 14 osób" />
        <Wybor zaznaczony={kto === 'druzyna'} onClick={() => ustaw('druzyna')} ikona="plus" tytul="Mam drużynę, ale nie w Bojo" opis="Wystarczy nazwa. Ekipę możesz założyć później" />
      </div>
      {kto === 'druzyna' && (
        <div className="flex flex-col gap-2.5">
          <label className={`flex flex-col gap-1.5 text-sm ${T.jasny}`}>
            Nazwa drużyny
            <input value={nazwa} onChange={(e) => ustawNazwe(e.target.value)} placeholder="np. FC Winogrady" className={poleTekstowe} />
          </label>
          <label className={`flex flex-col gap-1.5 text-sm ${T.jasny}`}>
            Kilka słów o was (opcjonalnie)
            <textarea value={opis} onChange={(e) => ustawOpis(e.target.value)} rows={2} placeholder="np. gramy razem 3 lata, co czwartek na Ratajach" className={poleTekstowe} />
          </label>
        </div>
      )}
    </div>
  );
}

type Kto = 'ekipa' | 'druzyna';

// ------------------------------------------------------------------ the list

type SparingNaLiscie = { sport: string; godzina: string; dzien: string; kto: string; miejsce: string; format: string; poziom: string; koszt: string };

export function KartaSparingu({ s, href }: { s: SparingNaLiscie; href?: string }) {
  const tresc = (
    <>
      <KolumnaBoiska sport={s.sport} className="-my-3.5 -ml-3.5">
        <span className={`font-display font-extrabold leading-tight tracking-[-0.02em] text-white ${s.godzina.length > 5 ? 'text-[15px]' : 'text-[22px]'}`}>{s.godzina}</span>
        <span className="mt-1 text-[11px] font-semibold leading-tight text-slate-200">{s.dzien}</span>
      </KolumnaBoiska>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <span className="flex items-center gap-2"><PlakietkaSparing /><span className="whitespace-nowrap font-display text-[15px] font-extrabold">{s.format}</span></span>
        <h3 className="line-clamp-2 break-words text-[15px] font-semibold leading-snug">{s.kto} szuka rywala</h3>
        <span className={`line-clamp-2 text-[13px] ${T.przygaszony}`}>{s.miejsce}</span>
        <span className={`text-[13px] font-semibold ${T.jasny}`}>{s.poziom} · {s.koszt}</span>
      </div>
    </>
  );
  const klasy = `${T.karta} flex items-stretch gap-3.5 overflow-hidden rounded-[18px] p-3.5`;
  return href ? <Link href={href} className={`${klasy} transition hover:border-[#2c6a49]`}>{tresc}</Link> : <div className={klasy}>{tresc}</div>;
}

function KartaMeczu({ sport, godzina, dzien, tytul, miejsce, cena, ile, z }: { sport: string; godzina: string; dzien: string; tytul: string; miejsce: string; cena: string; ile: number; z: number }) {
  return (
    <Link href={m('mecz')} className={`${T.karta} flex items-stretch gap-3.5 overflow-hidden rounded-[18px] p-3.5 transition hover:border-[#2c6a49]`}>
      <KolumnaBoiska sport={sport} className="-my-3.5 -ml-3.5">
        <span className="font-display text-[22px] font-extrabold leading-none text-white">{godzina}</span>
        <span className="mt-1 text-[11px] font-semibold text-slate-200">{dzien}</span>
      </KolumnaBoiska>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug">{tytul}</h3>
        <span className={`line-clamp-2 text-[13px] ${T.przygaszony}`}>{miejsce}</span>
        <span className={`text-[13px] font-semibold ${T.jasny}`}>{cena}</span>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#1d4a32]"><div className="h-full rounded-full bg-primary-500" style={{ width: `${(ile / z) * 100}%` }} /></div>
      </div>
      <span className="shrink-0 self-center font-display text-2xl font-extrabold">{ile}/{z}</span>
    </Link>
  );
}

export function SparingLista() {
  const [filtr, setFiltr] = useState<'wszystko' | 'mecze' | 'sparingi'>('wszystko');
  const mecze = filtr !== 'sparingi';
  const sparingi = filtr !== 'mecze';
  return (
    <Ekran zDolem>
      <GornaNawigacja aktywna="szukaj" />
      <Kolumna className="flex flex-col gap-4 md:max-w-2xl md:py-8">
        <div className="-mx-5"><Naglowek tytul="Znajdź grę" /></div>
        <div className={T.pole}><Ikona nazwa="szukaj" rozmiar={18} />Nazwa, boisko albo dzielnica</div>
        <div className="-mx-5 flex gap-2 overflow-x-auto px-5">
          <Pigulka zaznaczona={filtr === 'wszystko'} onClick={() => setFiltr('wszystko')}>Wszystko</Pigulka>
          <Pigulka zaznaczona={filtr === 'mecze'} onClick={() => setFiltr('mecze')}>Mecze</Pigulka>
          <Pigulka zaznaczona={filtr === 'sparingi'} onClick={() => setFiltr('sparingi')}>Sparingi</Pigulka>
        </div>
        {filtr === 'sparingi' && (
          <Link href={m('sparing-nowy')} className={`${T.akcjaDruga} w-full`}><Ikona nazwa="plus" rozmiar={18} />Szukasz rywala? Dodaj ogłoszenie</Link>
        )}
        <div className="flex flex-col gap-2.5">
          <Nadtytul className="pt-1">Później</Nadtytul>
          {mecze && <KartaMeczu sport="piłka nożna" godzina="19:00" dzien="Śr. 6 sty" tytul="Środowa piłka na Ratajach" miejsce="Poznań · Orlik Rataje" cena="15 zł / os." ile={9} z={14} />}
          {sparingi && <KartaSparingu href={m('sparing-ogloszenie')} s={{ sport: 'piłka nożna', godzina: '18:00', dzien: 'Sob. 9 sty', kto: 'FC Winogrady', miejsce: 'Poznań · Orlik Winogrady', format: '7 na 7', poziom: 'Gramy regularnie', koszt: '80 zł / drużyna' }} />}
          {mecze && <KartaMeczu sport="siatkówka" godzina="20:00" dzien="Sob. 9 sty" tytul="Siatkówka w sobotę" miejsce="Poznań · Hala Śródka" cena="20 zł / os." ile={7} z={12} />}
          {sparingi && <KartaSparingu s={{ sport: 'koszykówka', godzina: '11:00', dzien: 'Ndz. 10 sty', kto: 'Kosze Jeżyce', miejsce: 'Poznań · Hala przy Słowackiego', format: '5 na 5', poziom: 'Gramy w lidze', koszt: 'za darmo' }} />}
          {sparingi && (
            <>
              <Nadtytul className="pt-4">Termin do ustalenia</Nadtytul>
              <KartaSparingu s={{ sport: 'siatkówka', godzina: 'Weekendy', dzien: 'do ustalenia', kto: 'Blok Party', miejsce: 'Poznań i 15 km wokół', format: '6 na 6', poziom: 'Dla zabawy', koszt: 'koszt na pół' }} />
            </>
          )}
        </div>
      </Kolumna>
      <DolnaNawigacja aktywna="szukaj" />
    </Ekran>
  );
}

// -------------------------------------------------- the ad, as an opponent sees it

export function SparingOgloszenie() {
  const [okno, setOkno] = useState(false);
  const [wyslane, setWyslane] = useState(false);
  const [kto, setKto] = useState<Kto>('ekipa');
  const [nazwa, setNazwa] = useState('');
  const [opis, setOpis] = useState('');
  const brakNazwy = kto === 'druzyna' && !nazwa.trim();
  return (
    <Ekran zDolem>
      <GornaNawigacja aktywna="szukaj" />
      <Kolumna className="flex flex-col gap-5 md:max-w-2xl md:py-6">
        <div className="-mx-5"><Naglowek wstecz={m('sparing-lista')} prawo={<button type="button" aria-label="Udostępnij" className="flex h-11 w-11 items-center justify-center"><Ikona nazwa="udostepnij" /></button>} /></div>
        {wyslane && (
          <div role="status" className="rounded-[16px] border-2 border-primary-600 bg-primary-950/60 p-4">
            <div className="font-semibold">Zgłoszenie wysłane</div>
            <p className={`mt-1 text-sm ${T.jasny}`}>Kuba wybiera rywala. Dostaniesz powiadomienie, gdy odpowie.</p>
          </div>
        )}
        <div className="flex flex-col items-start gap-3">
          <PlakietkaSparing />
          <h1 className="font-display text-[38px] font-extrabold leading-none tracking-[-0.02em]">FC Winogrady szuka rywala</h1>
          <p className={T.jasny}>Sobota, 9 stycznia, 18:00 do 19:30</p>
        </div>
        <dl className={`${T.karta} divide-y divide-[#1d4a32] px-4`}>
          {[['Gramy', 'Piłka nożna, 7 na 7'], ['Boisko', 'Orlik Winogrady, Poznań (zarezerwowane)'], ['Koszt', '80 zł od drużyny'], ['Poziom', 'Gramy regularnie: znamy się z boiska, gramy co tydzień']].map(([k, w]) => (
            <div key={k} className="flex gap-4 py-3.5"><dt className={`w-16 shrink-0 text-sm ${T.przygaszony}`}>{k}</dt><dd className="min-w-0 text-[15px] font-semibold">{w}</dd></div>
          ))}
        </dl>
        <section className={`${T.karta} flex flex-col gap-2 p-4`}>
          <Nadtytul>Kto wystawia</Nadtytul>
          <div className="text-[15px] font-semibold">Kuba Maj, FC Winogrady</div>
          <div className={`text-[13px] ${T.przygaszony}`}>Drużyna spoza Bojo · Kuba ma 12 rozegranych meczów w Bojo</div>
          <p className={`text-[15px] ${T.jasny}`}>Gramy razem 3 lata, głównie czwartki. Szukamy kogoś na wyrównany mecz, bez spiny.</p>
        </section>
      </Kolumna>
      <DolnyPasek>
        {wyslane ? (
          <div className="flex gap-2.5">
            <Link href={m('rozmowa')} className={`${T.akcjaDruga} flex-1`}><Ikona nazwa="czat" rozmiar={18} />Napisz do Kuby</Link>
            <button type="button" onClick={() => setWyslane(false)} className={`${T.akcjaDruga} flex-1`}>Wycofaj</button>
          </div>
        ) : (
          <button type="button" onClick={() => setOkno(true)} className={`${T.akcja} w-full`}>Zagramy</button>
        )}
      </DolnyPasek>
      {okno && (
        <Okno tytul="Kto zagra z FC Winogrady?" zamknij={() => setOkno(false)}>
          <KtoGra kto={kto} ustaw={setKto} nazwa={nazwa} ustawNazwe={setNazwa} opis={opis} ustawOpis={setOpis} />
          <label className={`flex flex-col gap-1.5 text-sm ${T.jasny}`}>
            Wiadomość do Kuby (opcjonalnie)
            <textarea rows={2} placeholder="np. pasuje nam, mamy swoje koszulki" className={poleTekstowe} />
          </label>
          <button type="button" disabled={brakNazwy} onClick={() => { setWyslane(true); setOkno(false); window.scrollTo(0, 0); }} className={`${T.akcja} w-full disabled:opacity-40`}>Wyślij zgłoszenie</button>
          {brakNazwy && <p className={`text-center text-[13px] ${T.przygaszony}`}>Podaj nazwę drużyny, żeby wysłać.</p>}
        </Okno>
      )}
    </Ekran>
  );
}

// --------------------------------------------------------- creating the ad

export function SparingNowy() {
  const [kto, setKto] = useState<Kto>('druzyna');
  const [nazwa, setNazwa] = useState('FC Winogrady');
  const [opis, setOpis] = useState('');
  const [sport, setSport] = useState(SPORTY[0]);
  const [format, setFormat] = useState('7 na 7');
  const [staly, setStaly] = useState(true);
  const [kiedy, setKiedy] = useState('Weekendy');
  const [poziom, setPoziom] = useState(1);
  const [gotowe, setGotowe] = useState(false);
  const [ekipa, setEkipa] = useState(false);

  const druzyna = kto === 'ekipa' ? 'Czwartek Rataje' : nazwa.trim();
  const podglad: SparingNaLiscie = {
    sport: sport.id, format, poziom: POZIOMY[poziom].nazwa, kto: druzyna || 'Twoja drużyna',
    godzina: staly ? '18:00' : kiedy, dzien: staly ? 'Sob. 9 sty' : 'do ustalenia',
    miejsce: staly ? 'Poznań · Orlik Winogrady' : 'Poznań i 15 km wokół', koszt: staly ? '80 zł / drużyna' : 'koszt na pół',
  };

  if (gotowe) {
    return (
      <Ekran zDolem>
        <Kolumna className="flex flex-col gap-5 pt-10">
          <h1 className="font-display text-[38px] font-extrabold leading-none tracking-[-0.02em]">Ogłoszenie wisi. Wyślij je dalej.</h1>
          <p className={T.jasny}>Wrzuć link na grupę na Facebooku albo do znajomych kapitanów. Zgłoszenia zbiorą się w jednym miejscu.</p>
          <KartaSparingu s={podglad} />
          <button type="button" className={`${T.akcja} w-full`}><Ikona nazwa="udostepnij" />Wyślij link</button>
          {kto === 'druzyna' && (
            <section className={`${T.karta} flex flex-col gap-3 p-4`}>
              {ekipa ? (
                <div role="status"><div className="font-semibold">Ekipa {druzyna} gotowa</div><p className={`mt-1 text-sm ${T.jasny}`}>Jest już podpięta pod ogłoszenie. Link do zaproszenia ludzi znajdziesz na stronie ekipy.</p></div>
              ) : (
                <>
                  <div><div className="font-semibold">Zrób z {druzyna} ekipę w Bojo</div><p className={`mt-1 text-sm ${T.jasny}`}>Rywale zobaczą, z kim grają, a Ty zbierzesz skład jednym linkiem.</p></div>
                  <button type="button" onClick={() => setEkipa(true)} className={T.akcjaDruga}>Załóż ekipę</button>
                </>
              )}
            </section>
          )}
          <button type="button" onClick={() => setGotowe(false)} className={`min-h-[44px] text-sm underline ${T.przygaszony}`}>Wróć do formularza</button>
        </Kolumna>
        <DolnyPasek><Link href={m('sparing-zgloszenia')} className={`${T.akcjaDruga} w-full`}>Zobacz, jak wyglądają zgłoszenia</Link></DolnyPasek>
      </Ekran>
    );
  }

  return (
    <Ekran zDolem>
      <Kolumna className="flex flex-col gap-7 pt-3">
        <div className="-mx-5 -mb-3"><Naglowek tytul="Szukamy rywala" wstecz={m('sparing-lista')} /></div>
        <nav aria-label="Co tworzysz" className={`grid grid-cols-3 gap-1 rounded-[14px] border ${T.ramka} bg-[#0b2a1a] p-1 text-center text-[15px] font-semibold`}>
          <Link href={m('kreator-sport')} className={`flex min-h-[44px] items-center justify-center ${T.jasny}`}>Mecz</Link>
          <span aria-current="page" className="flex min-h-[44px] items-center justify-center rounded-[10px] bg-primary-700">Sparing</span>
          <Link href={m('turnieje')} className={`flex min-h-[44px] items-center justify-center ${T.jasny}`}>Turniej</Link>
        </nav>
        <Grupa tytul="Kto gra?"><KtoGra kto={kto} ustaw={setKto} nazwa={nazwa} ustawNazwe={setNazwa} opis={opis} ustawOpis={setOpis} /></Grupa>
        <Grupa tytul="W co?">
          <div className="grid grid-cols-2 gap-2.5">
            {SPORTY.map((s) => <Wybor key={s.id} zaznaczony={sport.id === s.id} onClick={() => { setSport(s); setFormat(s.formaty[0]); }} ikona={s.ikona} tytul={s.nazwa} />)}
          </div>
          <div className="flex flex-wrap gap-2">
            {[...sport.formaty, 'Inny'].map((f) => <Pigulka key={f} zaznaczona={format === f} onClick={() => setFormat(f)}>{f}</Pigulka>)}
          </div>
        </Grupa>
        <Grupa tytul="Termin i boisko">
          <div role="radiogroup" aria-label="Termin i boisko" className="flex flex-col gap-2.5">
            <Wybor zaznaczony={staly} onClick={() => setStaly(true)} ikona="kalendarz" tytul="Mamy termin i boisko" opis="Rywal tylko potwierdza" />
            <Wybor zaznaczony={!staly} onClick={() => setStaly(false)} ikona="czat" tytul="Do ustalenia z rywalem" opis="Podajecie okolicę i dni, które wam pasują" />
          </div>
          {staly ? (
            <div className="flex flex-col gap-2">
              <div className={T.pole}><Ikona nazwa="zegar" rozmiar={18} /><span className="text-white">Sobota, 9 stycznia, 18:00</span></div>
              <div className={T.pole}><Ikona nazwa="pinezka" rozmiar={18} /><span className="text-white">Orlik Winogrady</span></div>
              <div className={T.pole}><Ikona nazwa="portfel" rozmiar={18} /><span className="text-white">80 zł od drużyny</span></div>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <div className={T.pole}><Ikona nazwa="pinezka" rozmiar={18} /><span className="text-white">Poznań i 15 km wokół</span></div>
              <div className="flex flex-wrap gap-2">{['Weekendy', 'Wieczory', 'Obojętnie'].map((k) => <Pigulka key={k} zaznaczona={kiedy === k} onClick={() => setKiedy(k)}>{k}</Pigulka>)}</div>
            </div>
          )}
        </Grupa>
        <Grupa tytul="Jak gracie?">
          <div role="radiogroup" aria-label="Jak gracie?" className="flex flex-col gap-2.5">
            {POZIOMY.map((p, i) => <Wybor key={p.nazwa} zaznaczony={poziom === i} onClick={() => setPoziom(i)} tytul={p.nazwa} opis={p.opis} />)}
          </div>
        </Grupa>
        <Grupa tytul="Tak zobaczą to inni"><KartaSparingu s={podglad} /></Grupa>
        <p className={`pb-6 text-[13px] ${T.przygaszony}`}>Sparingi są na razie dla drużyn dorosłych (18+). Ogłoszenie {staly ? 'znika po terminie meczu' : 'znika po 30 dniach'} albo gdy wybierzesz rywala.</p>
      </Kolumna>
      <DolnyPasek><button type="button" disabled={!druzyna} onClick={() => { setGotowe(true); window.scrollTo(0, 0); }} className={`${T.akcja} w-full disabled:opacity-40`}>{druzyna ? 'Opublikuj' : 'Podaj nazwę drużyny'}</button></DolnyPasek>
    </Ekran>
  );
}

// ------------------------------------------- the author picks an opponent

const ZGLOSZENIA = [
  { nazwa: 'Czwartek Rataje', kto: 'Marek Nowak', skad: 'Ekipa w Bojo · 14 osób · 31 meczów', tekst: 'Pasuje nam termin, mamy żółte koszulki.' },
  { nazwa: 'Orły Piątkowo', kto: 'Tomek Lis', skad: 'Drużyna spoza Bojo', tekst: 'Gramy razem od wiosny, chętnie się sprawdzimy.' },
  { nazwa: 'Dębiec Team', kto: 'Paweł Kania', skad: 'Ekipa w Bojo · 9 osób · 6 meczów', tekst: '' },
];

export function SparingZgloszenia() {
  const [pytam, setPytam] = useState<string | null>(null);
  const [rywal, setRywal] = useState<string | null>(null);
  const [ekipa, setEkipa] = useState(false);

  if (rywal) {
    return (
      <Ekran zDolem>
        <Kolumna className="flex flex-col gap-5 pt-10">
          <Nadtytul>Sparing dogadany</Nadtytul>
          <h1 className="font-display text-[42px] font-extrabold leading-none tracking-[-0.02em]">FC Winogrady<br /><span className={T.przygaszony}>kontra</span><br />{rywal}</h1>
          <p className={T.jasny}>Sobota, 9 stycznia, 18:00 · Orlik Winogrady</p>
          <section className={`${T.karta} flex flex-col gap-3 p-4`}>
            {ekipa ? (
              <>
                <div role="status"><div className="text-lg font-semibold">Ekipa gotowa. Zaproś ludzi.</div><p className={`mt-1 text-sm ${T.jasny}`}>Kto wejdzie z linku, dołącza do ekipy i od razu widzi mecz z {rywal}.</p></div>
                <button type="button" className={`${T.akcja} w-full`}><Ikona nazwa="udostepnij" />Wyślij link ekipie</button>
              </>
            ) : (
              <>
                <div><div className="text-lg font-semibold">Teraz zbierz skład</div><p className={`mt-1 text-sm ${T.jasny}`}>Zrób z FC Winogrady ekipę. Nazwę, sport i miasto już mamy, zostaje wysłanie linku.</p></div>
                <button type="button" onClick={() => setEkipa(true)} className={`${T.akcja} w-full`}>Załóż ekipę i zbierz skład</button>
                <button type="button" className={`${T.akcjaDruga} w-full`}>Wyślij sam link do meczu</button>
              </>
            )}
          </section>
          <Link href={m('rozmowa')} className={`${T.akcjaDruga} w-full`}><Ikona nazwa="czat" rozmiar={18} />Napisz do kapitana rywali</Link>
          <button type="button" onClick={() => { setRywal(null); setEkipa(false); }} className={`min-h-[44px] text-sm underline ${T.przygaszony}`}>Wróć do zgłoszeń</button>
        </Kolumna>
        <DolnyPasek><Link href={m('mecz-organizator')} className={`${T.akcjaDruga} w-full`}>Otwórz mecz</Link></DolnyPasek>
      </Ekran>
    );
  }

  return (
    <Ekran zDolem>
      <GornaNawigacja aktywna="mecze" />
      <Kolumna className="flex flex-col gap-4 md:max-w-2xl md:py-6">
        <div className="-mx-5"><Naglowek tytul="Wybierz rywala" wstecz={m('sparing-lista')} /></div>
        <p className={T.jasny}>Zgłosiły się 3 drużyny na sobotę, 9 stycznia, 18:00.</p>
        {ZGLOSZENIA.map((z) => (
          <article key={z.nazwa} className={`${T.karta} flex flex-col gap-3 p-4`}>
            <div>
              <h2 className="text-lg font-semibold">{z.nazwa}</h2>
              <div className={`text-[13px] ${T.przygaszony}`}>{z.skad}</div>
              <div className={`text-[13px] ${T.przygaszony}`}>Kapitan: {z.kto}</div>
            </div>
            {z.tekst && <p className={`text-[15px] ${T.jasny}`}>„{z.tekst}”</p>}
            <div className="flex gap-2.5">
              <Link href={m('rozmowa')} className={`${T.akcjaDruga} flex-1`}>Napisz</Link>
              <button type="button" onClick={() => setPytam(z.nazwa)} className="flex min-h-[48px] flex-1 items-center justify-center rounded-[12px] bg-primary-700 text-[15px] font-bold hover:bg-primary-600">Gramy z nimi</button>
            </div>
          </article>
        ))}
      </Kolumna>
      <DolnaNawigacja aktywna="mecze" />
      {pytam && (
        <Okno tytul={`Gracie z ${pytam}?`} zamknij={() => setPytam(null)}>
          <p className={T.jasny}>Powstanie prywatny mecz, a obaj kapitanowie dostaną do niego link. Pozostałe dwie drużyny dowiedzą się, że termin jest już zajęty.</p>
          <button type="button" onClick={() => { setRywal(pytam); setPytam(null); window.scrollTo(0, 0); }} className={`${T.akcja} w-full`}>Tak, gramy</button>
          <button type="button" onClick={() => setPytam(null)} className={`${T.akcjaDruga} w-full`}>Jeszcze nie</button>
        </Okno>
      )}
    </Ekran>
  );
}
