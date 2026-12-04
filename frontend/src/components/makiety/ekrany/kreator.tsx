import Link from 'next/link';
import type { ReactNode } from 'react';
import { Ekran, Ikona, Kolumna, Licznik, Nadtytul, T, m } from '../wspolne';

function UkladKreatora({ krok, tytul, dalej, dalejHref, wstecz, children }: { krok: 1 | 2 | 3; tytul: string; dalej: string; dalejHref: string; wstecz: string; children: ReactNode }) {
  return (
    <Ekran zDolem>
      <header className="mx-auto flex max-w-xl items-center gap-2 px-3 pt-3">
        <Link href={m(wstecz)} aria-label={krok === 1 ? 'Zamknij' : 'Wstecz'} className="flex h-11 w-11 items-center justify-center"><Ikona nazwa={krok === 1 ? 'zamknij' : 'wstecz'} /></Link>
        <div className="flex flex-1 gap-1.5">
          {[1, 2, 3].map((k) => <span key={k} className={`h-1 flex-1 rounded-full ${k <= krok ? 'bg-accent-500' : 'bg-[#1d4a32]'}`} />)}
        </div>
        <span className={`px-3 text-[13px] ${T.przygaszony}`}>{krok} z 3</span>
      </header>
      <Kolumna className="flex flex-col gap-6 pt-5">
        <h1 className="font-display text-[36px] font-extrabold leading-none tracking-[-0.02em]">{tytul}</h1>
        {children}
      </Kolumna>
      <div className={`fixed inset-x-0 bottom-0 border-t ${T.ramka} bg-[#04150d] px-5 pb-6 pt-3.5`}>
        <div className="mx-auto max-w-xl"><Link href={m(dalejHref)} className={T.akcja}>{dalej}</Link></div>
      </div>
    </Ekran>
  );
}

function Etykieta({ children }: { children: ReactNode }) {
  return <div className={`text-[15px] font-semibold ${T.jasny}`}>{children}</div>;
}

export function KreatorSport() {
  const sporty = [['pilka', 'Piłka nożna'], ['siatka', 'Siatkówka'], ['kosz', 'Koszykówka'], ['plaza', 'Siatkówka plażowa']];
  return (
    <UkladKreatora krok={1} tytul="W co gracie?" dalej="Dalej: boisko i godzina" dalejHref="kreator-miejsce" wstecz="moje-gry">
      <div className="grid grid-cols-2 gap-2.5">
        {sporty.map(([ik, n], i) => (
          <button key={n} className={`flex min-h-[92px] flex-col items-start justify-between rounded-[18px] bg-[#0b2a1a] p-3.5 text-left ${i === 0 ? 'border-2 border-accent-500 font-bold text-white' : `border ${T.ramka} font-semibold ${T.jasny}`}`}>
            <Ikona nazwa={ik} rozmiar={26} className={i === 0 ? 'text-accent-500' : ''} />
            <span>{n}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-2.5">
        <Etykieta>Ile miejsc?</Etykieta>
        <div className={`${T.karta} flex items-center justify-between rounded-[18px] p-3`}>
          <button aria-label="Mniej" className={`flex h-[52px] w-[52px] items-center justify-center rounded-[14px] border ${T.ramka} bg-[#061d12]`}><Ikona nazwa="minus" /></button>
          <div className="text-center">
            <div className="font-display text-[64px] font-extrabold leading-[0.9] tracking-[-0.03em] text-accent-500">10</div>
            <div className={`text-xs ${T.przygaszony}`}>5 na 5</div>
          </div>
          <button aria-label="Więcej" className={`flex h-[52px] w-[52px] items-center justify-center rounded-[14px] border ${T.ramka} bg-[#061d12]`}><Ikona nazwa="plus" /></button>
        </div>
        <label className={`flex items-center justify-between rounded-[14px] px-1 py-1 text-sm ${T.jasny}`}>
          Osobny limit dla bramkarzy
          <span className="relative h-7 w-12 rounded-full bg-[#1d4a32]"><span className="absolute left-1 top-1 h-5 w-5 rounded-full bg-[#9dbfab]" /></span>
        </label>
      </div>
      <div className="flex flex-col gap-2.5">
        <Etykieta>Kiedy?</Etykieta>
        <div className="flex gap-2">
          {[['DZIŚ', '4'], ['SOB', '5'], ['NDZ', '6'], ['PON', '7'], ['WT', '8']].map(([d, n], i) => (
            <button key={n} className={`flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 rounded-[14px] ${i === 0 ? 'bg-accent-500 text-[#1a1205]' : `border ${T.ramka} bg-[#0b2a1a]`}`}>
              <span className="text-[11px] font-semibold opacity-80">{d}</span><span className="font-display text-[22px] font-extrabold">{n}</span>
            </button>
          ))}
        </div>
      </div>
    </UkladKreatora>
  );
}

export function KreatorMiejsce() {
  return (
    <UkladKreatora krok={2} tytul="Gdzie i o której?" dalej="Dalej: zasady i cena" dalejHref="kreator-zasady" wstecz="kreator-sport">
      <div className="flex flex-col gap-2.5">
        <Etykieta>Boisko</Etykieta>
        <label className={T.pole}><Ikona nazwa="szukaj" rozmiar={18} /><input aria-label="Szukaj boiska" defaultValue="orlik szkolna" className="min-w-0 flex-1 bg-transparent text-white outline-none" /></label>
        <div className={`${T.karta} overflow-hidden rounded-[18px]`}>
          <div className="relative h-32 bg-[#0a2418]">
            <svg aria-hidden="true" className="absolute inset-0 h-full w-full" viewBox="0 0 100 40" preserveAspectRatio="none" fill="none" stroke="#1d4a32" strokeWidth="0.6"><path d="M-5 12 C 30 8, 60 18, 105 10" /><path d="M40 -5 C 44 15, 36 30, 46 45" /></svg>
            <span className="absolute left-[42%] top-[30%] text-accent-500"><Ikona nazwa="pinezka" rozmiar={34} /></span>
          </div>
          {[['Orlik przy Szkolnej', 'ul. Szkolna 12 · sztuczna trawa · oświetlenie', true], ['Orlik SP 44', 'ul. Dmowskiego 30 · sztuczna trawa', false]].map(([n, o, wyb]) => (
            <button key={n as string} className={`flex w-full items-center gap-3 border-t ${T.ramka} px-4 py-3 text-left`}>
              <span className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${wyb ? 'border-accent-500' : 'border-[#4f7a62]'}`}>{wyb && <span className="h-2.5 w-2.5 rounded-full bg-accent-500" />}</span>
              <span className="flex-1"><span className="block font-semibold">{n}</span><span className={`block text-[13px] ${T.przygaszony}`}>{o}</span></span>
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2.5">
        <Etykieta>Godzina</Etykieta>
        <div className="grid grid-cols-4 gap-2">
          {['18:00', '19:00', '20:00', '21:00'].map((g, i) => (
            <button key={g} className={`min-h-12 rounded-[12px] font-display text-lg font-extrabold ${i === 2 ? 'bg-accent-500 text-[#1a1205]' : `border ${T.ramka} bg-[#0b2a1a]`}`}>{g}</button>
          ))}
        </div>
        <div className={`flex items-center justify-between text-sm ${T.jasny}`}><span>Gracie</span><span className="font-semibold text-white">90 minut</span></div>
      </div>
    </UkladKreatora>
  );
}

export function KreatorZasady() {
  const opcja = (tytul: string, opis: string, wlaczona: boolean) => (
    <div className={`flex items-center gap-3 border-b border-[#12392577] py-3.5`}>
      <div className="flex-1"><div className="font-semibold">{tytul}</div><div className={`text-[13px] ${T.przygaszony}`}>{opis}</div></div>
      <span className={`relative h-7 w-12 shrink-0 rounded-full ${wlaczona ? 'bg-accent-500' : 'bg-[#1d4a32]'}`}><span className={`absolute top-1 h-5 w-5 rounded-full ${wlaczona ? 'right-1 bg-[#1a1205]' : 'left-1 bg-[#9dbfab]'}`} /></span>
    </div>
  );
  return (
    <UkladKreatora krok={3} tytul="Ostatnie szczegóły" dalej="Załóż mecz" dalejHref="mecz-gotowy" wstecz="kreator-miejsce">
      <div className={`${T.karta} flex flex-col gap-2 p-5`}>
        <Nadtytul>Koszt boiska</Nadtytul>
        <div className="flex items-baseline gap-3">
          <span className="font-display text-[56px] font-extrabold leading-none text-accent-500">150</span><span className="font-display text-2xl text-[#4f7a62]">zł</span>
          <span className={`ml-auto text-right text-sm ${T.jasny}`}>po <span className="font-bold text-white">15 zł</span><br />na osobę</span>
        </div>
        <div className={`text-[13px] ${T.przygaszony}`}>Multisport, FitProfit, Medicover: 5 zł z kartą</div>
      </div>
      <div className="flex flex-col">
        {opcja('Mecz publiczny', 'Trafi na listę otwartych gier w okolicy', true)}
        {opcja('Akceptuję zapisy', 'Każdą osobę z zewnątrz przyjmujesz ręcznie', false)}
        {opcja('Przypomnienie dzień przed', 'Mail i powiadomienie do całego składu', true)}
      </div>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">Nazwa meczu (opcjonalnie)
        <input defaultValue="Czwartkowa piątka" className="h-12 rounded-[14px] border border-[#1d4a32] bg-[#0b2a1a] px-4 text-[15px] font-normal text-white" />
      </label>
    </UkladKreatora>
  );
}

export function MeczGotowy() {
  return (
    <Ekran className="flex flex-col">
      <header className="mx-auto flex w-full max-w-xl justify-end px-3 pt-3">
        <Link href={m('mecz-organizator')} aria-label="Zamknij" className="flex h-11 w-11 items-center justify-center"><Ikona nazwa="zamknij" /></Link>
      </header>
      <Kolumna className="flex flex-1 flex-col gap-5">
        <div className="flex flex-col gap-2.5">
          <span className="flex items-center gap-1.5 text-[13px] font-bold text-primary-300"><Ikona nazwa="ok" rozmiar={16} />Mecz założony</span>
          <h1 className="font-display text-[44px] font-extrabold leading-[0.98] tracking-[-0.03em]">Teraz wyślij<br />link ekipie.</h1>
          <p className={`text-[15px] leading-relaxed ${T.jasny}`}>Każdy zapisze się sam, bez konta. Ty tylko patrzysz, jak licznik rośnie.</p>
        </div>
        <figure aria-label="Podgląd linku w rozmowie" className="ml-auto w-[300px] max-w-full overflow-hidden rounded-[18px_18px_4px_18px] border border-[#1d4a32] bg-[#0b2a1a]">
          <div className="relative flex h-[136px] flex-col justify-between bg-[#0b3420] px-4 py-3.5">
            <svg aria-hidden="true" className="absolute inset-0 h-full w-full" viewBox="0 0 300 136" fill="none" stroke="white" strokeOpacity="0.08" strokeWidth="2"><line x1="150" y1="0" x2="150" y2="136" /><circle cx="150" cy="68" r="34" /></svg>
            <div className={`relative flex justify-between text-[11px] font-bold tracking-wider ${T.przygaszony}`}><span>CZW · 20:00</span><span>bojo</span></div>
            <div className="relative flex items-center"><Licznik ile={1} z={10} rozmiar="sredni" /><span className="ml-auto text-xs font-semibold">9 wolnych miejsc</span></div>
          </div>
          <figcaption className="flex flex-col gap-0.5 px-3.5 py-3">
            <span className="text-sm font-bold">Czwartkowa piątka · Orlik przy Szkolnej</span>
            <span className={`text-xs ${T.przygaszony}`}>bojo.pl/m/czwartkowa-piatka</span>
          </figcaption>
        </figure>
        <div className="-mt-3 text-right text-[11px] text-[#6f9381]">Tak link wygląda w Messengerze i na WhatsAppie</div>
        <div className={`flex items-center gap-2 rounded-[14px] border ${T.ramka} bg-[#0b2a1a] py-1.5 pl-3.5 pr-1.5`}>
          <span className={`min-w-0 flex-1 truncate text-sm ${T.jasny}`}>bojo.pl/m/czwartkowa-piatka</span>
          <button className={T.akcjaZielona}><Ikona nazwa="kopiuj" rozmiar={16} />Kopiuj</button>
        </div>
        <div className="mt-auto flex flex-col gap-2.5 pb-6">
          <button className={T.akcja}><Ikona nazwa="udostepnij" rozmiar={20} />Wyślij ekipie</button>
          <Link href={m('mecz-organizator')} className={`flex min-h-12 items-center justify-center font-semibold ${T.jasny}`}>Przejdź do meczu</Link>
        </div>
      </Kolumna>
    </Ekran>
  );
}
