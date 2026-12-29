'use client';

// Clickable mockups for "sparingi" (a team looking for an opponent), agreed
// with the owner on 2026-12-28. State lives in the component only: nothing is
// saved. The rules these screens assume are listed in docs/makiety.md.
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { ArrowLeft, Banknote, Calendar, CalendarPlus, Check, ChevronRight, Lock, MapPin, Navigation, Pencil, Phone, Settings, Share2, Star, Swords, UserPlus, Users, X } from 'lucide-react';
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
      className={`flex min-h-[56px] w-full items-center gap-2.5 rounded-[16px] bg-[#0b2a1a] px-3 py-3 text-left ${zaznaczony ? 'border-2 border-accent-500' : `border-2 ${T.ramka}`}`}
    >
      {ikona && <Ikona nazwa={ikona} className={zaznaczony ? 'text-accent-500' : T.przygaszony} />}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-white">{tytul}</span>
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

/** Team name, one field. An existing ekipa is only a shortcut that fills it in. */
function PoleDruzyny({ nazwa, ustaw }: { nazwa: string; ustaw: (s: string) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <label className={`flex flex-col gap-1.5 text-[15px] font-semibold ${T.jasny}`}>
        Nazwa drużyny
        <input value={nazwa} onChange={(e) => ustaw(e.target.value)} placeholder="np. FC Winogrady" className={`${poleTekstowe} font-normal`} />
      </label>
      <div className={`flex flex-wrap items-center gap-2 text-[13px] ${T.przygaszony}`}>
        Twoja ekipa:
        <Pigulka zaznaczona={nazwa === 'Czwartek Rataje'} onClick={() => ustaw('Czwartek Rataje')}>Czwartek Rataje</Pigulka>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ the list

type SparingNaLiscie = { sport: string; godzina: string; dzien: string; kto: string; miejsce: string; format: string; poziom: string; koszt: string };

export function KartaSparingu({ s, href }: { s: SparingNaLiscie; href?: string }) {
  const tresc = (
    <>
      <KolumnaBoiska
        sport={s.sport} className="-my-3.5 -ml-3.5"
        gora={<span className={`font-display font-extrabold leading-tight tracking-[-0.02em] text-[color:var(--tekst-boiska)] ${s.godzina.length > 5 ? 'text-[15px]' : 'text-[22px]'}`}>{s.godzina}</span>}
        dol={<span className="mt-1 text-[11px] font-semibold leading-tight text-[color:var(--data-boiska)]">{s.dzien}</span>}
      />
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
      <KolumnaBoiska
        sport={sport} className="-my-3.5 -ml-3.5"
        gora={<span className="font-display text-[22px] font-extrabold leading-none text-[color:var(--tekst-boiska)]">{godzina}</span>}
        dol={<span className="mt-1 text-[11px] font-semibold text-[color:var(--data-boiska)]">{dzien}</span>}
      />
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

// --------------------------------------------------------- creating the ad

export function SparingNowy() {
  const [nazwa, setNazwa] = useState('FC Winogrady');
  const [opis, setOpis] = useState('');
  const [sport, setSport] = useState(SPORTY[0]);
  const [format, setFormat] = useState('7 na 7');
  const [staly, setStaly] = useState(true);
  const [kiedy, setKiedy] = useState('Weekendy');
  const [poziom, setPoziom] = useState(1);
  const [gotowe, setGotowe] = useState(false);
  const [telefon, setTelefon] = useState(true);
  const [pytamONumer, setPytamONumer] = useState(false);
  const [numerOk, setNumerOk] = useState(false);

  const druzyna = nazwa.trim();
  const opublikuj = () => { setPytamONumer(false); setGotowe(true); window.scrollTo(0, 0); };
  const podglad: SparingNaLiscie = {
    sport: sport.id, format, poziom: POZIOMY[poziom].nazwa, kto: druzyna || 'Twoja drużyna',
    godzina: staly ? '18:00' : kiedy, dzien: staly ? 'Sob. 9 sty' : 'do ustalenia',
    miejsce: staly ? 'Poznań · Orlik Winogrady' : 'Poznań i 15 km wokół', koszt: staly ? '80 zł / drużyna' : 'koszt na pół',
  };

  if (gotowe) {
    return (
      <Ekran zDolem>
        <Kolumna className="flex flex-col gap-5 pt-10">
          <h1 className="font-display text-[38px] font-extrabold leading-none tracking-[-0.02em]">Ogłoszenie wisi. Wyślij je kapitanom.</h1>
          <p className={T.jasny}>Wrzuć link na grupę na Facebooku albo do znajomych drużyn. Zgłoszenia zbiorą się w jednym miejscu.</p>
          <KartaSparingu s={podglad} />
          <button type="button" className={`${T.akcja} w-full`}><Ikona nazwa="udostepnij" />Wyślij link</button>
          <button type="button" onClick={() => setGotowe(false)} className={`min-h-[44px] text-sm underline ${T.przygaszony}`}>Wróć do formularza</button>
        </Kolumna>
        <DolnyPasek><Link href={m('sparing-zgloszenia')} className={`${T.akcjaDruga} w-full`}>Przejdź do sparingu</Link></DolnyPasek>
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
        <PoleDruzyny nazwa={nazwa} ustaw={setNazwa} />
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
        <label className={`flex flex-col gap-1.5 text-[15px] font-semibold ${T.jasny}`}>
          Kilka słów o was (opcjonalnie)
          <textarea value={opis} onChange={(e) => setOpis(e.target.value)} rows={2} placeholder="np. gramy razem 3 lata, szukamy wyrównanego meczu" className={`${poleTekstowe} font-normal`} />
        </label>
        <div className={`${T.karta} rounded-[16px] px-4`}><Przelacznik {...OPCJA_TELEFON} wlaczony={telefon} ustaw={setTelefon} /></div>
        <Grupa tytul="Tak zobaczą to inni"><KartaSparingu s={podglad} /></Grupa>
        <p className={`pb-6 text-[13px] ${T.przygaszony}`}>Sparingi są na razie dla drużyn dorosłych (18+). Ogłoszenie {staly ? 'znika po terminie meczu' : 'znika po 30 dniach'} albo gdy zaakceptujesz rywala.</p>
      </Kolumna>
      <DolnyPasek><button type="button" disabled={!druzyna} onClick={() => (telefon && !numerOk ? setPytamONumer(true) : opublikuj())} className={`${T.akcja} w-full disabled:opacity-40`}>{druzyna ? 'Opublikuj' : 'Podaj nazwę drużyny'}</button></DolnyPasek>
      {pytamONumer && (
        <Okno tytul="Potwierdź swój numer" zamknij={() => setPytamONumer(false)}>
          <PotwierdzNumer potwierdzony={numerOk} potwierdz={() => { setNumerOk(true); opublikuj(); }} opis="Wymagasz numeru od rywali, więc potwierdzasz też swój. Rywal zobaczy go dopiero po akceptacji." />
        </Okno>
      )}
    </Ekran>
  );
}

// ------------------------------------------------------- the sparing page
//
// Same skeleton as the real match page (EventDetailClient): top bar, title,
// "when and where" card, pill row, counter with circles, Skład | Rozmowa,
// squad list, organiser card, bottom bar. One shell for all three viewers,
// so the page cannot drift apart between them.

const MIEJSC = 7;
const OPCJA_TELEFON = {
  tytul: 'Tylko z potwierdzonym numerem telefonu',
  opis: 'Ty i kapitan rywali potwierdzacie numer kodem z SMS-a. Jego numer zobaczysz przy zgłoszeniu, on Twój po akceptacji.',
};

function Przelacznik({ tytul, opis, wlaczony, ustaw }: { tytul: string; opis: string; wlaczony: boolean; ustaw: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={wlaczony} aria-label={tytul} onClick={() => ustaw(!wlaczony)} className="flex w-full items-start gap-4 py-3.5 text-left">
      <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{tytul}</span><span className={`mt-0.5 block text-[13px] leading-snug ${T.przygaszony}`}>{opis}</span></span>
      <span aria-hidden="true" className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full ${wlaczony ? 'bg-primary-600' : 'bg-[#2f4d3d]'}`}><span className={`absolute top-1 h-4 w-4 rounded-full bg-[#e6f4ec] ${wlaczony ? 'right-1' : 'left-1'}`} /></span>
    </button>
  );
}

const PIGULKA = `inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-[13px] font-semibold ${T.ramka}`;
const PRZYCISK_W_KARCIE = 'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-700 text-white';

function Licznik7({ sklad }: { sklad: string[] }) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <div className="whitespace-nowrap font-display tabular-nums"><span className={`font-extrabold leading-none tracking-[-0.04em] text-accent-500 text-[60px]`}>{sklad.length}</span><span className={`ml-1.5 text-xl font-semibold ${T.ciemnyNumer}`}>/ {MIEJSC}</span></div>
        <div className="grid shrink-0 grid-cols-7 gap-1" aria-hidden="true">
        {Array.from({ length: MIEJSC }, (_, i) => i < sklad.length
          ? <span key={i} className="flex h-5 w-5 items-center justify-center rounded-full bg-primary-700 text-[9px] font-bold min-[360px]:h-6 min-[360px]:w-6">{sklad[i].slice(0, 1)}</span>
          : <span key={i} className="h-5 w-5 rounded-full border-2 border-dashed min-[360px]:h-6 min-[360px]:w-6 border-accent-500/70" />)}
        </div>
      </div>
    </div>
  );
}

function StronaSparingu({ rywal, sklad, organizuje = false, gra = false, telefon, ustawienia, zebatka, nadLicznikiem, wSkladzie, podSkladem, dolny }: {
  rywal: string | null; sklad: string[] | null; organizuje?: boolean; gra?: boolean; telefon: boolean;
  ustawienia?: ReactNode; zebatka?: () => void; nadLicznikiem?: ReactNode; wSkladzie?: ReactNode; podSkladem?: ReactNode; dolny: ReactNode;
}) {
  const [zakladka, setZakladka] = useState<'sklad' | 'rozmowa'>('sklad');
  return (
    <Ekran zDolem>
      <GornaNawigacja aktywna={organizuje ? 'mecze' : 'szukaj'} />
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-5 pt-4">
        <div>
          <div className="flex items-center gap-2">
            <Link href={m('sparing-lista')} aria-label="Wróć" className="-ml-2 rounded-xl p-2"><ArrowLeft className="h-4 w-4" /></Link>
            <span className="flex-1" />
            {zebatka && <button type="button" onClick={zebatka} aria-label="Ustawienia sparingu" aria-pressed={!!ustawienia} className={`rounded-xl p-2 ${ustawienia ? 'bg-primary-700' : ''}`}><Settings className="h-5 w-5" /></button>}
            <button type="button" aria-label="Wyślij link" className="-mr-2 rounded-xl p-2"><Share2 className="h-5 w-5" /></button>
          </div>
          {organizuje && <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.1em] text-accent-500"><Star className="h-3.5 w-3.5 fill-current" />Organizujesz</p>}
          <h1 className="mt-1 font-display text-[32px] font-extrabold leading-[1.04] tracking-[-0.02em] md:text-5xl">{rywal ? `FC Winogrady kontra ${rywal}` : 'FC Winogrady szuka rywala'}</h1>
          <p className={`mt-1 text-sm ${T.przygaszony}`}>Piłka nożna</p>
          <div className={`mt-3 rounded-2xl border bg-[#0b2a1a] px-3 ${T.ramka}`}>
            <div className={`flex items-center gap-3 border-b py-1.5 ${T.ramka}`}>
              <Calendar className="h-[18px] w-[18px] shrink-0 text-accent-500" />
              <span className="min-w-0 flex-1 truncate text-sm"><b className="font-semibold">Sob., 9 sty</b> <span className={T.przygaszony}>· 18:00-19:30</span></span>
              <button type="button" aria-label="Dodaj do kalendarza" className={PRZYCISK_W_KARCIE}><CalendarPlus className="h-[18px] w-[18px]" /></button>
            </div>
            <div className="flex items-center gap-3 py-1.5">
              <MapPin className="h-[18px] w-[18px] shrink-0 text-accent-500" />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">Orlik Winogrady</span>
              <button type="button" aria-label="Nawiguj" className={PRZYCISK_W_KARCIE}><Navigation className="h-[18px] w-[18px]" /></button>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {gra && <span className={`${PIGULKA} border-transparent bg-primary-700`}><Check className="h-3.5 w-3.5" strokeWidth={3} />Grasz</span>}
            <span className={PIGULKA}><Swords className="h-3.5 w-3.5 text-primary-300" />Sparing 7 na 7</span>
            <span className={PIGULKA}><Banknote className="h-3.5 w-3.5 text-primary-300" />80 zł / drużyna</span>
            <span className={PIGULKA}><Users className="h-3.5 w-3.5 text-primary-300" />Gramy regularnie</span>
            {telefon && !rywal && <span className={PIGULKA}><Phone className="h-3.5 w-3.5 text-primary-300" />Wymaga numeru</span>}
          </div>
        </div>
        {!ustawienia && nadLicznikiem}
        {/* The other team never sees how many players this side has. */}
        {sklad && (<>
        <section aria-label="Składy" className={`${T.karta} flex flex-col gap-3 p-4`}>
          {rywal && <h2 className="text-sm font-semibold">FC Winogrady</h2>}
          <Licznik7 sklad={sklad} />
        </section>
        <div role="tablist" className={`grid grid-cols-2 rounded-[14px] border bg-[#0b2a1a] p-1 text-sm font-semibold ${T.ramka}`}>
          {(['sklad', 'rozmowa'] as const).map((z) => <button key={z} type="button" role="tab" aria-selected={!ustawienia && zakladka === z} onClick={() => { setZakladka(z); if (ustawienia) zebatka?.(); }} className={`min-h-[42px] rounded-[10px] ${!ustawienia && zakladka === z ? 'bg-primary-700' : T.jasny}`}>{z === 'sklad' ? 'Skład' : 'Rozmowa'}</button>)}
        </div>
        </>)}
        {ustawienia ?? (zakladka === 'rozmowa'
          ? <p className={`py-10 text-center text-sm ${T.przygaszony}`}>Rozmowa składu FC Winogrady. Rywale jej nie widzą.</p>
          : (
            <>
              {wSkladzie}
              {sklad && (
              <section aria-label="Lista zawodników">
                <h2 className={T.nadtytul}>{rywal ? 'FC Winogrady' : 'Skład'} · {sklad.length}</h2>
                <ol>
                  {sklad.map((o, i) => (
                    <li key={`${o}-${i}`} className={`flex items-center gap-3 border-b py-2.5 ${T.ramka}`}>
                      <span className={`w-4 text-xs ${T.przygaszony}`}>{i + 1}</span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-700 text-xs font-bold">{o.slice(0, 1)}</span>
                      <span className="min-w-0 flex-1 truncate text-[15px]">{o}</span>
                      {i === 0 && <span className="text-xs text-primary-300">kapitan</span>}
                    </li>
                  ))}
                </ol>
                {podSkladem}
              </section>
              )}
              <section className={`${T.karta} p-4`}><h2 className="text-sm font-semibold">O sparingu</h2><p className={`mt-1.5 text-sm ${T.jasny}`}>Gramy razem 3 lata, głównie czwartki. Szukamy kogoś na wyrównany mecz, bez spiny.</p></section>
              <Link href={m('gracz')} className={`${T.karta} flex items-center gap-3 p-4`}>
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-700 text-xs font-bold">K</span>
                <span className="flex-1"><span className={`block text-[11px] font-bold uppercase tracking-[0.1em] ${T.przygaszony}`}>Organizator</span><span className="font-semibold">Kuba Maj</span></span>
                <ChevronRight className={`h-4 w-4 ${T.przygaszony}`} />
              </Link>
            </>
          ))}
      </main>
      {dolny}
    </Ekran>
  );
}

/** Same bottom bar as "Dołącz" on a match: price on the left, action on the right. */
function PasekAkcji({ gora, dol, children }: { gora: string; dol: string; children: ReactNode }) {
  return <DolnyPasek><div className="flex items-center gap-2"><div className="flex-1 whitespace-nowrap"><div className={`text-xs ${T.przygaszony}`}>{gora}</div><div className="font-display text-lg font-extrabold leading-tight">{dol}</div></div>{children}</div></DolnyPasek>;
}

const SKLAD = ['Kuba Maj', 'Bartek W.', 'Olek P.', 'Michał Z.'];

// ---------------------------------------- 2. captain of another team

function PotwierdzNumer({ potwierdzony, potwierdz, opis }: { potwierdzony: boolean; potwierdz: () => void; opis: string }) {
  const [numer, setNumer] = useState('');
  const [kod, setKod] = useState('');
  const [wyslano, setWyslano] = useState(false);
  if (potwierdzony) return <p role="status" className="flex items-center gap-2 text-[15px] font-semibold"><Check className="h-4 w-4 text-primary-300" strokeWidth={3} />Numer {numer} potwierdzony</p>;
  return (
    <div className="flex flex-col gap-2">
      <label className={`flex flex-col gap-1.5 text-[15px] font-semibold ${T.jasny}`}>
        Numer telefonu
        <span className="flex gap-2">
          <input type="tel" inputMode="tel" autoComplete="tel" value={numer} onChange={(e) => { setNumer(e.target.value); setWyslano(false); }} placeholder="600 100 200" className={`${poleTekstowe} min-w-0 flex-1 font-normal`} />
          <button type="button" disabled={numer.replace(/\D/g, '').length < 9} onClick={() => setWyslano(true)} className={`${T.akcjaDruga} whitespace-nowrap disabled:opacity-40`}>{wyslano ? 'Jeszcze raz' : 'Wyślij kod'}</button>
        </span>
      </label>
      {wyslano ? (
        <label className={`flex flex-col gap-1.5 text-[15px] font-semibold ${T.jasny}`}>
          Kod z SMS-a
          <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={kod} onChange={(e) => { const v = e.target.value.replace(/\D/g, ''); setKod(v); if (v.length === 6) potwierdz(); }} placeholder="6 cyfr (w makiecie dowolne)" className={`${poleTekstowe} font-normal`} />
        </label>
      ) : <p className={`text-[13px] ${T.przygaszony}`}>{opis} Potwierdzasz raz, potem Bojo pamięta.</p>}
    </div>
  );
}

export function SparingOgloszenie() {
  const [okno, setOkno] = useState(false);
  const [wyslane, setWyslane] = useState(false);
  const [nazwa, setNazwa] = useState('');
  const [numerOk, setNumerOk] = useState(false);
  const brak = !nazwa.trim() ? 'Podaj nazwę drużyny.' : !numerOk ? 'Potwierdź numer telefonu.' : null;
  return (
    <>
      <StronaSparingu
        rywal={null}
        sklad={null}
        telefon
        nadLicznikiem={(
          <div role={wyslane ? 'status' : undefined} className="rounded-2xl border border-blue-800 bg-blue-950/60 p-4">
            <div className="text-sm font-semibold">{wyslane ? 'Zgłoszenie wysłane' : 'Wymaga akceptacji'}</div>
            <p className={`mt-0.5 text-[13px] ${T.jasny}`}>{wyslane ? 'Czeka na akceptację kapitana FC Winogrady. Damy Ci znać.' : 'Zgłaszasz drużynę, a kapitan FC Winogrady musi ją zaakceptować.'}</p>
          </div>
        )}
        dolny={(
          <PasekAkcji gora="od drużyny" dol="80 zł">
            {wyslane ? (
              <><Link href={m('rozmowa')} className={T.akcjaDruga}>Napisz</Link><button type="button" onClick={() => setWyslane(false)} className={T.akcjaDruga}>Wycofaj</button></>
            ) : <button type="button" onClick={() => setOkno(true)} className="min-h-[52px] rounded-[14px] bg-blue-600 px-8 text-[17px] font-bold hover:bg-blue-500">Zagramy</button>}
          </PasekAkcji>
        )}
      />
      {okno && (
        <Okno tytul="Zgłoś swoją drużynę" zamknij={() => setOkno(false)}>
          <PoleDruzyny nazwa={nazwa} ustaw={setNazwa} />
          <PotwierdzNumer potwierdzony={numerOk} potwierdz={() => setNumerOk(true)} opis="Kapitan FC Winogrady zobaczy Twój numer przy zgłoszeniu. On też potwierdził swój." />
          <label className={`flex flex-col gap-1.5 text-[15px] font-semibold ${T.jasny}`}>
            Wiadomość do Kuby (opcjonalnie)
            <textarea rows={2} placeholder="np. gramy razem od roku, mamy swoje koszulki" className={`${poleTekstowe} font-normal`} />
          </label>
          <button type="button" disabled={!!brak} onClick={() => { setWyslane(true); setOkno(false); window.scrollTo(0, 0); }} className={`${T.akcja} w-full disabled:opacity-40`}>Wyślij zgłoszenie</button>
          {brak && <p className={`text-center text-[13px] ${T.przygaszony}`}>{brak}</p>}
        </Okno>
      )}
    </>
  );
}

// ------------------------------------------------------- 4. the organiser

const ZGLOSZENIA = [
  { nazwa: 'Czwartek Rataje', kto: 'Marek Nowak', numer: '600 100 200', tekst: 'Pasuje nam termin, mamy żółte koszulki.' },
  { nazwa: 'Orły Piątkowo', kto: 'Tomek Lis', numer: '600 100 300', tekst: 'Gramy razem od wiosny.' },
  { nazwa: 'Dębiec Team', kto: 'Paweł Kania', numer: '600 100 400', tekst: '' },
];
const ZAPISANI = ['Bartek W.', 'Olek P.', 'Michał Z.', 'Darek S.', 'Igor N.', 'Wojtek R.'];

export function SparingZgloszenia() {
  const [pytam, setPytam] = useState<string | null>(null);
  const [rywal, setRywal] = useState<string | null>(null);
  const [sklad, setSklad] = useState(['Kuba Maj']);
  const [telefon, setTelefon] = useState(true);
  const [publiczne, setPubliczne] = useState(true);
  const [wUstawieniach, setWUstawieniach] = useState(false);
  const [reczne, setReczne] = useState(false);
  const [imie, setImie] = useState('');
  const [ekipa, setEkipa] = useState(false);
  const wolne = MIEJSC - sklad.length;
  const zaprosSwoich = () => setSklad((x) => [...x, ...ZAPISANI.filter((o) => !x.includes(o)).slice(0, MIEJSC - x.length)]);
  const kapitan = ZGLOSZENIA.find((z) => z.nazwa === rywal);
  const wiersz = 'flex min-h-[48px] w-full items-center gap-3 text-left text-[15px]';

  // One big card at a time, like "Brakuje N" on a match: first the opponent,
  // then the missing players.
  const karta = !rywal ? (
    <section className={`${T.karta} flex flex-col gap-3 p-4`}>
      <div><h2 className="font-display text-2xl font-extrabold text-accent-500">Brakuje rywala</h2><p className={`mt-1 text-sm ${T.jasny}`}>3 zgłoszenia czekają na Twoją akceptację.</p></div>
      <button type="button" className={`${T.akcja} w-full`}><Share2 className="h-4 w-4" />Wyślij rywalom</button>
    </section>
  ) : wolne > 0 ? (
    <section className={`${T.karta} flex flex-col gap-3 p-4`}>
      <div><h2 className="font-display text-2xl font-extrabold text-accent-500">Brakuje {wolne}</h2><p className={`mt-1 text-sm ${T.jasny}`}>Kto wejdzie z tego linku, zapisze się do FC Winogrady.</p></div>
      <button type="button" onClick={zaprosSwoich} className={`${T.akcja} w-full`}><Share2 className="h-4 w-4" />Wyślij swoim</button>
    </section>
  ) : null;

  return (
    <>
      <StronaSparingu
        rywal={rywal}
        sklad={sklad}
                organizuje
        gra
        telefon={telefon}
        zebatka={() => setWUstawieniach((x) => !x)}
        ustawienia={wUstawieniach ? (
          <section aria-label="Ustawienia" className={`${T.karta} px-4 py-2`}>
            <button type="button" className={wiersz}><Pencil className="h-4 w-4" />Edytuj szczegóły</button>
            <div className={`divide-y border-y ${T.ramka} divide-[#1d4a32]`}>
              <Przelacznik tytul="Sparing publiczny" opis="Ogłoszenie widać w Szukaj. Wyłączone: tylko z linku." wlaczony={publiczne} ustaw={setPubliczne} />
              <Przelacznik {...OPCJA_TELEFON} wlaczony={telefon} ustaw={setTelefon} />
            </div>
            <button type="button" className={wiersz}><Lock className="h-4 w-4" />Zamknij zgłoszenia</button>
            <button type="button" className={`${wiersz} text-red-400`}><X className="h-4 w-4" />Odwołaj sparing</button>
          </section>
        ) : undefined}
        nadLicznikiem={karta}
        wSkladzie={!rywal ? (
          <section aria-label="Zgłoszenia rywali" className={`${T.karta} flex flex-col gap-3 p-4`}>
            <h2 className="flex items-center gap-2 text-sm font-semibold"><Swords className="h-4 w-4 text-primary-300" />Chcą z wami zagrać<span className="rounded-full bg-blue-600 px-2 py-0.5 text-xs">3</span></h2>
            {ZGLOSZENIA.map((z) => (
              <article key={z.nazwa} className={`flex flex-col gap-2.5 rounded-xl border p-3 ${T.ramka}`}>
                <div>
                  <h3 className="font-semibold">{z.nazwa}</h3>
                  <div className={`flex flex-wrap items-center gap-x-1.5 text-[13px] ${T.przygaszony}`}>{z.kto}{telefon && <><span>·</span><span className="inline-flex items-center gap-1 text-primary-300"><Check className="h-3 w-3" strokeWidth={3} />{z.numer}</span></>}</div>
                  {z.tekst && <p className={`mt-1 text-sm ${T.jasny}`}>{z.tekst}</p>}
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setPytam(z.nazwa)} className={`${T.akcjaZielona} flex-1`}><Check className="h-4 w-4" />Akceptuj</button>
                  <Link href={m('rozmowa')} className={`flex min-h-[44px] flex-1 items-center justify-center rounded-[12px] border text-sm font-semibold ${T.ramka}`}>Napisz</Link>
                </div>
              </article>
            ))}
          </section>
        ) : (
          <section aria-label="Kapitan rywali" className={`${T.karta} flex items-center gap-2 p-4`}>
            <div className="min-w-0 flex-1"><div className={`text-[11px] font-bold uppercase tracking-[0.1em] ${T.przygaszony}`}>Kapitan rywali</div><div className="truncate font-semibold">{kapitan?.kto}</div></div>
            {telefon && <button type="button" aria-label={`Zadzwoń: ${kapitan?.numer}`} className={PRZYCISK_W_KARCIE}><Phone className="h-4 w-4" /></button>}
            <Link href={m('rozmowa')} className={T.akcjaDruga}>Napisz</Link>
          </section>
        )}
        podSkladem={(
          <div className="flex flex-col items-start pt-2">
            {!rywal && wolne > 0 && <button type="button" onClick={zaprosSwoich} className="flex min-h-[44px] items-center gap-2 text-sm font-semibold text-primary-300"><Share2 className="h-4 w-4" />Wyślij link swoim</button>}
            {wolne > 0 && (reczne ? (
              <form onSubmit={(e) => { e.preventDefault(); if (imie.trim()) { setSklad((x) => [...x, imie.trim()]); setImie(''); } }} className="flex w-full gap-2">
                <input aria-label="Imię zawodnika" value={imie} onChange={(e) => setImie(e.target.value)} placeholder="Imię" className={`${poleTekstowe} min-w-0 flex-1`} />
                <button type="submit" className={T.akcjaDruga}>Dopisz</button>
              </form>
            ) : <button type="button" onClick={() => setReczne(true)} className="flex min-h-[44px] items-center gap-2 text-sm font-semibold text-primary-300"><UserPlus className="h-4 w-4" />Dopisz osobę bez konta</button>)}
            {sklad.length > MIEJSC / 2 && (ekipa
              ? <p role="status" className={`py-2.5 text-sm ${T.jasny}`}>Zapisane. FC Winogrady znajdziesz w zakładce Ekipy.</p>
              : <button type="button" onClick={() => setEkipa(true)} className={`min-h-[44px] text-left text-sm ${T.przygaszony}`}>Gracie częściej? <span className="underline">Zapisz ten skład jako ekipę</span></button>)}
          </div>
        )}
        dolny={<DolnaNawigacja aktywna="mecze" />}
      />
      {pytam && (
        <Okno tytul={`Zaakceptować ${pytam}?`} zamknij={() => setPytam(null)}>
          <p className={T.jasny}>Ogłoszenie zniknie z listy, a pozostałe dwie drużyny dowiedzą się, że termin jest zajęty. Każdy kapitan zbiera swój skład.</p>
          <button type="button" onClick={() => { setRywal(pytam); setPytam(null); window.scrollTo(0, 0); }} className={`${T.akcja} w-full`}>Akceptuj</button>
          <button type="button" onClick={() => setPytam(null)} className={`${T.akcjaDruga} w-full`}>Jeszcze nie</button>
        </Okno>
      )}
    </>
  );
}

// ------------------------------------ 5. a player opening the squad link

export function SparingDlaZawodnika() {
  const [gram, setGram] = useState<boolean | null>(null);
  return (
    <StronaSparingu
      rywal="Czwartek Rataje"
      sklad={gram ? [...SKLAD, 'Ty'] : SKLAD}
            gra={!!gram}
      telefon={false}
      nadLicznikiem={gram === null
        ? <p className={`text-sm ${T.jasny}`}>Kuba zaprasza Cię do składu <b className="text-white">FC Winogrady</b>.</p>
        : <p role="status" className="text-sm font-semibold">{gram ? 'Jesteś w składzie FC Winogrady.' : 'Kuba wie, że Cię nie będzie.'}</p>}
      dolny={(
        <PasekAkcji gora="od drużyny" dol="80 zł">
          {gram === null
            ? <><button type="button" onClick={() => setGram(true)} className="min-h-[52px] rounded-[14px] bg-accent-500 px-5 text-[17px] font-bold text-[#1a1205]">Dołącz</button><button type="button" onClick={() => setGram(false)} className={`${T.akcjaDruga} whitespace-nowrap`}>Nie mogę</button></>
            : <button type="button" onClick={() => setGram(null)} className={T.akcjaDruga}>{gram ? 'Wypisz się' : 'Jednak gram'}</button>}
        </PasekAkcji>
      )}
    />
  );
}
