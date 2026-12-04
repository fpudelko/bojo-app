import Link from 'next/link';
import { Awatar, Ekran, Ikona, Kolumna, Licznik, LinieBoiska, Logo, Nadtytul, Sloty, Stan, T, m } from '../wspolne';

const SKLAD = ['KM', 'AW', 'PB', 'TZ', 'MD', 'JK', 'OL', 'RS', 'FP'];

function TablicaMeczu() {
  return (
    <section aria-label="Przykładowy mecz" className={`${T.karta} flex flex-col gap-4 p-5 shadow-[0_30px_80px_rgba(0,0,0,0.45)] md:p-8`}>
      <div className={`flex justify-between ${T.nadtytul}`}><span>Czwartek · 20:00</span><span>Piłka 5 na 5</span></div>
      <div className="text-lg font-semibold md:text-xl">Orlik przy Szkolnej</div>
      <div className="flex items-center gap-3">
        <Licznik ile={9} z={10} rozmiar="duzy" />
        <span className="ml-auto rounded-full bg-primary-700 px-3 py-1.5 text-sm font-semibold">Zostało 1 miejsce</span>
      </div>
      <Sloty inicjaly={SKLAD} wszystkich={10} />
      <div className={`flex justify-between border-t ${T.ramka} pt-4 text-sm ${T.przygaszony}`}>
        <span>Rezerwa: 2 osoby w kolejce</span><span className="font-semibold text-white">15 zł / os.</span>
      </div>
    </section>
  );
}

const WATEK = [
  ['kto w czwartek?', true], ['ja', false], ['+1', false], ['ja chyba też', false],
  ['ile nas jest??', true], ['Kuba pisał że może', false], ['to gramy czy nie', false], ['kto płaci za orlik', true],
] as const;

export function StronaGlowna() {
  return (
    <Ekran>
      <div className="relative overflow-hidden">
        <LinieBoiska />
        <header className="relative mx-auto flex max-w-6xl items-center justify-between px-5 py-4 md:px-12 md:py-6">
          <Logo />
          <nav className="flex items-center gap-6">
            <Link href={m('znajdz-gre')} className={`hidden text-[15px] md:block ${T.jasny}`}>Otwarte gry</Link>
            <Link href={m('mapa')} className={`hidden text-[15px] md:block ${T.jasny}`}>Mapa boisk</Link>
            <Link href={m('logowanie')} className={T.akcjaDruga}>Zaloguj się</Link>
          </nav>
        </header>
        <div className="relative mx-auto grid max-w-6xl gap-10 px-5 pb-14 pt-6 md:grid-cols-[1fr_480px] md:items-center md:gap-16 md:px-12 md:pb-24 md:pt-16">
          <div className="flex flex-col gap-5 md:gap-7">
            <h1 className="font-display text-[56px] font-extrabold leading-[0.95] tracking-[-0.03em] md:text-[88px]">Skład<br />zbiera się<br />sam.</h1>
            <p className={`max-w-md text-[17px] leading-relaxed md:text-[19px] ${T.jasny}`}>Wysyłasz ekipie jeden link. Bojo liczy miejsca, prowadzi rezerwę i dzieli koszt boiska. Ty przychodzisz grać.</p>
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:gap-6">
              <Link href={m('kreator-sport')} className={T.akcja}>Zorganizuj mecz <Ikona nazwa="dalej" rozmiar={18} /></Link>
              <Link href={m('znajdz-gre')} className="text-center font-semibold underline underline-offset-4">Zobacz otwarte gry</Link>
            </div>
            <div className={`flex flex-wrap gap-x-4 gap-y-1 text-sm ${T.przygaszony}`}>
              <span>Za darmo</span><span aria-hidden="true">·</span><span>Gracze bez zakładania konta</span><span aria-hidden="true">·</span><span>Działa w przeglądarce</span>
            </div>
          </div>
          <TablicaMeczu />
        </div>
      </div>

      <section className="bg-[#0a2418] py-16 md:py-24">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 md:grid-cols-2 md:items-center md:gap-16 md:px-12">
          <div className="flex flex-col gap-4">
            <h2 className="font-display text-[40px] font-extrabold leading-none tracking-[-0.02em] md:text-[56px]">Koniec liczenia w wątku.</h2>
            <p className={`text-[17px] leading-relaxed ${T.jasny}`}>„Kto w czwartek?”, „+1”, „a Kuba?”. Zamiast tego jeden link: każdy zapisuje się sam, widzi skład i wie, ile płaci.</p>
          </div>
          <div className="grid grid-cols-2 gap-3 md:gap-5">
            <div className="flex flex-col gap-2">
              <Nadtytul>Przed</Nadtytul>
              <div className="flex flex-col gap-2 rounded-[20px] bg-white/5 p-3 opacity-80">
                {WATEK.map(([t, ja], i) => (
                  <span key={i} className={`max-w-[90%] rounded-2xl px-3 py-2 text-[13px] leading-snug ${ja ? 'self-end bg-white/15' : 'self-start bg-white/10'} ${T.jasny}`}>{t}</span>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Nadtytul className="text-accent-500">W Bojo</Nadtytul>
              <div className={`${T.karta} flex flex-col gap-3 p-4`}>
                <div className="flex items-center justify-between"><span className="font-display text-lg font-extrabold">Czw 20:00</span><Stan rodzaj="komplet">Komplet</Stan></div>
                <Licznik ile={10} z={10} rozmiar="maly" kolor="text-blue-300" />
                {['Kamil M.', 'Ania W.', 'Piotrek B.', 'Tomek Z.'].map((n) => (
                  <div key={n} className="flex items-center justify-between text-[13px]"><span>{n}</span><span className="font-semibold text-primary-300">Zapłacone</span></div>
                ))}
                <div className={`rounded-lg bg-white/5 px-2.5 py-2 text-xs ${T.jasny}`}>Rezerwa: 1. Kuba</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-16 md:py-24">
        <Kolumna szeroka>
          <h2 className="font-display text-[40px] font-extrabold leading-none tracking-[-0.02em] md:text-[56px]">Trzy ruchy do składu</h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-10">
            {[
              ['Załóż mecz', 'Sport, boisko z mapy, termin i liczba miejsc. Dwie minuty.', 'kreator-sport'],
              ['Wyślij jeden link', 'Na Messengera, WhatsAppa, gdziekolwiek ekipa rozmawia. Gracze dołączają bez konta.', 'mecz-gotowy'],
              ['Patrz, jak licznik rośnie', 'Bojo prowadzi rezerwę, przypomina dzień przed meczem i pilnuje, kto zapłacił.', 'mecz-organizator'],
            ].map(([t, o, h], i) => (
              <li key={t} className={`flex flex-col gap-3 border-t-2 ${T.ramka} pt-5`}>
                <span className="font-display text-[72px] font-extrabold leading-[0.8] text-accent-500">{i + 1}</span>
                <span className="text-xl font-bold">{t}</span>
                <span className={`leading-relaxed ${T.jasny}`}>{o}</span>
                <Link href={m(h)} className="text-sm font-semibold text-accent-500">Zobacz ekran <span aria-hidden="true">→</span></Link>
              </li>
            ))}
          </ol>
        </Kolumna>
      </section>

      <section className="bg-[#0a2418] py-16 md:py-24">
        <Kolumna szeroka className="grid gap-8 md:grid-cols-[1fr_1fr] md:items-center">
          <figure className="flex flex-col gap-4">
            <blockquote className="font-display text-[28px] font-semibold leading-tight md:text-[36px]">„[Cytat prawdziwego organizatora: co przestał robić odkąd używa Bojo]”</blockquote>
            <figcaption className={`flex items-center gap-3 ${T.przygaszony}`}><Awatar ini="?" />[Imię], organizuje gierki w [mieście]</figcaption>
          </figure>
          <div className={`flex flex-col gap-2 ${T.karta} p-6`}>
            <Nadtytul>W ostatnim miesiącu</Nadtytul>
            <span className="font-display text-[64px] font-extrabold leading-none text-accent-500">[X]</span>
            <span className={T.jasny}>meczów zorganizowanych w Bojo. Liczba z bazy, aktualizowana codziennie.</span>
          </div>
        </Kolumna>
      </section>

      <section className="py-16 text-center md:py-24">
        <Kolumna className="flex flex-col items-center gap-6">
          <h2 className="font-display text-[40px] font-extrabold leading-none tracking-[-0.02em] md:text-[56px]">Czwartek, 20:00. Gramy?</h2>
          <Link href={m('kreator-sport')} className={`${T.akcja} w-full md:w-auto`}>Zorganizuj mecz</Link>
        </Kolumna>
      </section>

      <footer className={`border-t ${T.ramka} py-8`}>
        <Kolumna szeroka className={`flex flex-col gap-4 text-sm md:flex-row md:items-center md:justify-between ${T.przygaszony}`}>
          <Logo className="text-white" />
          <nav className="flex flex-wrap gap-x-5 gap-y-2">
            <span>Znajdź mecz</span><span>Mapa boisk</span><span>O Bojo</span><span>FAQ</span><span>Prywatność</span><span>Regulamin</span>
          </nav>
        </Kolumna>
      </footer>
    </Ekran>
  );
}

export function Logowanie() {
  return (
    <Ekran className="flex flex-col">
      <LinieBoiska />
      <Kolumna className="relative flex flex-1 flex-col justify-center gap-8 py-10">
        <Link href={m('strona-glowna')}><Logo /></Link>
        <div className="flex flex-col gap-3">
          <h1 className="font-display text-[44px] font-extrabold leading-[0.98] tracking-[-0.03em]">Wejdź na boisko.</h1>
          <p className={T.jasny}>Zaloguj się, żeby organizować mecze i widzieć swoje gry w jednym miejscu.</p>
        </div>
        <div className="flex flex-col gap-3">
          <button className="flex min-h-[56px] items-center justify-center gap-3 rounded-[14px] bg-white text-[16px] font-semibold text-[#0f1a14]">
            <span aria-hidden="true" className="font-display text-lg font-extrabold">G</span>Kontynuuj z Google
          </button>
          <div className={`flex items-center gap-3 text-xs ${T.przygaszony}`}><span className="h-px flex-1 bg-[#1d4a32]" />albo e-mailem<span className="h-px flex-1 bg-[#1d4a32]" /></div>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">E-mail
            <input type="email" placeholder="ty@przyklad.pl" className="h-12 rounded-[14px] border border-[#1d4a32] bg-[#0b2a1a] px-4 text-[15px] font-normal text-white placeholder:text-[#6f9381]" />
          </label>
          <Link href={m('moje-gry')} className={T.akcja}>Wyślij link do logowania</Link>
          <p className={`text-center text-sm ${T.przygaszony}`}>Bez hasła: dostaniesz mail z przyciskiem.</p>
        </div>
      </Kolumna>
    </Ekran>
  );
}

export function DolaczZLinku() {
  return (
    <Ekran zDolem>
      <header className="flex items-center justify-between px-5 py-4">
        <Logo />
        <span className={`text-sm ${T.przygaszony}`}>Zaproszenie od Kamila</span>
      </header>
      <Kolumna className="flex flex-col gap-6 pt-4">
        <div className="flex flex-col gap-2">
          <Nadtytul className="text-accent-500">Czwartek 10 grudnia · 20:00</Nadtytul>
          <h1 className="font-display text-[40px] font-extrabold leading-none tracking-[-0.02em]">Kamil zbiera skład. Grasz?</h1>
          <p className={T.przygaszony}>Czwartkowa piątka · Orlik przy Szkolnej, Poznań</p>
        </div>
        <div className={`${T.karta} flex flex-col gap-4 p-5`}>
          <div className="flex items-center gap-3"><Licznik ile={7} z={10} rozmiar="sredni" /><span className="ml-auto text-right"><span className="block font-bold">15 zł</span><span className={`text-xs ${T.przygaszony}`}>za osobę</span></span></div>
          <Sloty inicjaly={SKLAD.slice(0, 7)} wszystkich={10} />
          <p className={`text-sm ${T.przygaszony}`}>Ania, Piotrek, Tomek i 4 innych już grają</p>
        </div>
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-sm font-semibold">Jak masz na imię?
            <input placeholder="Imię i pierwsza litera nazwiska" className="h-12 rounded-[14px] border border-[#1d4a32] bg-[#0b2a1a] px-4 text-[15px] font-normal text-white placeholder:text-[#6f9381]" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">E-mail, na przypomnienie
            <input type="email" placeholder="ty@przyklad.pl" className="h-12 rounded-[14px] border border-[#1d4a32] bg-[#0b2a1a] px-4 text-[15px] font-normal text-white placeholder:text-[#6f9381]" />
          </label>
          <p className={`text-sm ${T.przygaszony}`}>Bez zakładania konta. Wypiszesz się jednym kliknięciem z maila.</p>
        </div>
      </Kolumna>
      <div className={`fixed inset-x-0 bottom-0 border-t ${T.ramka} bg-[#04150d] px-5 pb-6 pt-3.5`}>
        <div className="mx-auto flex max-w-xl flex-col gap-2">
          <Link href={m('mecz-gram')} className={T.akcja}>Gram, zapisz mnie</Link>
          <Link href={m('logowanie')} className={`text-center text-sm font-semibold ${T.jasny}`}>Mam konto, zaloguj</Link>
        </div>
      </div>
    </Ekran>
  );
}

export function NieMaStrony() {
  return (
    <Ekran className="flex flex-col">
      <LinieBoiska />
      <Kolumna className="relative flex flex-1 flex-col items-start justify-center gap-6 py-10">
        <Logo />
        <span className="font-display text-[120px] font-extrabold leading-[0.8] tracking-[-0.05em] text-accent-500 md:text-[180px]">404</span>
        <h1 className="font-display text-[36px] font-extrabold leading-none">Spalony.</h1>
        <p className={`max-w-sm ${T.jasny}`}>Tej strony nie ma albo mecz został usunięty. Wróć do gry od środka boiska.</p>
        <div className="flex w-full flex-col gap-3 md:w-auto md:flex-row">
          <Link href={m('znajdz-gre')} className={T.akcja}>Znajdź grę</Link>
          <Link href={m('strona-glowna')} className={T.akcjaDruga}>Strona główna</Link>
        </div>
      </Kolumna>
    </Ekran>
  );
}
