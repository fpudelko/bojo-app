// Shared building blocks for the design mockups under /makiety (direction "A",
// scoreboard look). Static on purpose: no data, no Supabase, no hooks. The
// mockups are a place to judge the look, so every number here is made up.
import Link from 'next/link';
import type { ReactNode } from 'react';

// Tailwind needs literal class strings, so the palette lives here as classes.
export const T = {
  tlo: 'bg-[#061d12]',
  karta: 'rounded-[20px] border border-[#1d4a32] bg-[#0b2a1a]',
  ramka: 'border-[#1d4a32]',
  przygaszony: 'text-[#9dbfab]',
  jasny: 'text-[#cfe3d7]',
  ciemnyNumer: 'text-[#4f7a62]',
  nadtytul: 'text-xs font-bold uppercase tracking-[0.1em] text-[#9dbfab]',
  akcja:
    'flex min-h-[56px] items-center justify-center gap-2 rounded-[14px] bg-accent-500 px-6 text-[17px] font-bold text-[#1a1205] transition hover:bg-accent-400',
  akcjaDruga:
    'flex min-h-[48px] items-center justify-center gap-2 rounded-[12px] bg-white/10 px-5 text-[15px] font-semibold text-white transition hover:bg-white/15',
  akcjaZielona:
    'flex min-h-[44px] items-center justify-center gap-2 rounded-[12px] bg-primary-700 px-4 text-sm font-bold text-white transition hover:bg-primary-600',
  pole:
    'flex h-12 w-full items-center gap-2.5 rounded-[14px] border border-[#1d4a32] bg-[#0b2a1a] px-3.5 text-[15px] text-[#9dbfab]',
};

export const m = (ekran: string) => `/makiety/${ekran}`;

/** Full-height dark screen. `zDolem` leaves room for a fixed bottom bar. */
export function Ekran({ children, zDolem = false, className = '' }: { children: ReactNode; zDolem?: boolean; className?: string }) {
  return (
    <div className={`relative min-h-screen ${T.tlo} font-sans text-white ${zDolem ? 'pb-28' : ''} ${className}`}>
      {children}
    </div>
  );
}

/** Width container: phone first, wider from md. */
export function Kolumna({ children, szeroka = false, className = '' }: { children: ReactNode; szeroka?: boolean; className?: string }) {
  return <div className={`mx-auto w-full px-5 ${szeroka ? 'md:max-w-6xl md:px-12' : 'md:max-w-xl'} ${className}`}>{children}</div>;
}

export function Logo({ className = '' }: { className?: string }) {
  return <span className={`font-display text-[26px] font-extrabold tracking-[-0.02em] ${className}`}>bojo</span>;
}

/** Big scoreboard counter: "9 / 10". */
export function Licznik({ ile, z, rozmiar = 'duzy', kolor = 'text-accent-500' }: { ile: number | string; z: number | string; rozmiar?: 'maly' | 'sredni' | 'duzy' | 'ogromny'; kolor?: string }) {
  const r = {
    maly: ['text-[40px] tracking-[-0.03em]', 'text-xl'],
    sredni: ['text-[64px] tracking-[-0.04em]', 'text-[28px]'],
    duzy: ['text-[84px] tracking-[-0.045em]', 'text-4xl'],
    ogromny: ['text-[96px] md:text-[148px] tracking-[-0.05em]', 'text-4xl md:text-[64px]'],
  }[rozmiar];
  return (
    <span className="flex items-baseline gap-2 font-display tabular-nums">
      <span className={`font-extrabold leading-[0.85] ${r[0]} ${kolor}`}>{ile}</span>
      <span className={`font-semibold leading-none ${r[1]} ${T.ciemnyNumer}`}>/ {z}</span>
    </span>
  );
}

/** Row of squad slots: filled circles with initials, empty ones dashed. */
export function Sloty({ inicjaly, wszystkich, wolneAkcent = true }: { inicjaly: string[]; wszystkich: number; wolneAkcent?: boolean }) {
  const kolumny = Math.min(wszystkich, 10);
  return (
    <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${kolumny}, minmax(0, 1fr))` }}>
      {Array.from({ length: wszystkich }, (_, i) =>
        i < inicjaly.length ? (
          <span key={i} className="flex aspect-square items-center justify-center rounded-full bg-primary-700 text-[10px] font-bold text-white">
            {inicjaly[i]}
          </span>
        ) : (
          <span key={i} className={`aspect-square rounded-full border-2 border-dashed ${wolneAkcent ? 'border-accent-500' : 'border-[#4f7a62]'}`} />
        ),
      )}
    </div>
  );
}

export function Awatar({ ini, rozmiar = 36, jasny = false }: { ini: string; rozmiar?: number; jasny?: boolean }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full text-xs font-bold ${jasny ? 'bg-primary-100 text-primary-700' : 'bg-primary-700 text-white'}`}
      style={{ width: rozmiar, height: rozmiar }}
    >
      {ini}
    </span>
  );
}

/** Count badge. `rodzaj` follows the colour rules in AGENTS.md. */
export function Plakietka({ children, rodzaj }: { children: ReactNode; rodzaj: 'wiadomosci' | 'mecze' }) {
  const kolor = rodzaj === 'wiadomosci' ? 'bg-pink-500' : 'bg-primary-500';
  return (
    <span className={`inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1.5 text-[11px] font-bold text-white ${kolor}`}>
      {children}
    </span>
  );
}

/** Small status pill on cards. Colours follow AGENTS.md. */
export function Stan({ rodzaj, children }: { rodzaj: 'komplet' | 'zamkniete' | 'ostatnie' | 'wolne' | 'akceptacja' | 'odwolany' | 'grasz'; children: ReactNode }) {
  const kolor = {
    komplet: 'bg-blue-900 text-blue-100',
    akceptacja: 'bg-blue-900 text-blue-100',
    zamkniete: 'bg-slate-700 text-slate-200',
    ostatnie: 'bg-accent-500 text-[#1a1205]',
    wolne: 'border border-[#1d4a32] text-[#9dbfab]',
    odwolany: 'bg-red-900 text-red-100',
    grasz: 'bg-primary-700 text-white',
  }[rodzaj];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold ${kolor}`}>{children}</span>;
}

export function Pasek({ procent, kolor = 'bg-primary-500' }: { procent: number; kolor?: string }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-[#1d4a32]">
      <div className={`h-full ${kolor}`} style={{ width: `${procent}%` }} />
    </div>
  );
}

/** Faint pitch markings behind hero sections. */
export function LinieBoiska({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} viewBox="0 0 400 800" preserveAspectRatio="none" fill="none" stroke="white" strokeOpacity="0.06" strokeWidth="2">
      <rect x="16" y="16" width="368" height="768" vectorEffect="non-scaling-stroke" />
      <line x1="16" y1="400" x2="384" y2="400" vectorEffect="non-scaling-stroke" />
      <ellipse cx="200" cy="400" rx="70" ry="70" vectorEffect="non-scaling-stroke" />
      <rect x="110" y="16" width="180" height="90" vectorEffect="non-scaling-stroke" />
      <path d="M160 106 A50 50 0 0 0 240 106" vectorEffect="non-scaling-stroke" />
      <rect x="110" y="694" width="180" height="90" vectorEffect="non-scaling-stroke" />
      <path d="M160 694 A50 50 0 0 1 240 694" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Top bar for app screens on the phone; the desktop nav replaces it from md. */
export function Naglowek({ tytul, wstecz, prawo }: { tytul?: string; wstecz?: string; prawo?: ReactNode }) {
  return (
    <header className="flex min-h-[64px] items-center gap-2 px-3 pt-2">
      {wstecz ? (
        <Link href={wstecz} aria-label="Wstecz" className="flex h-11 w-11 items-center justify-center text-white">
          <Ikona nazwa="wstecz" />
        </Link>
      ) : (
        <span className="w-2" />
      )}
      {tytul && <h1 className="flex-1 font-display text-[28px] font-extrabold tracking-[-0.02em]">{tytul}</h1>}
      {!tytul && <span className="flex-1" />}
      {prawo}
    </header>
  );
}

const POZYCJE_NAWIGACJI = [
  { id: 'mecze', etykieta: 'Mecze', ikona: 'kalendarz', href: m('moje-gry') },
  { id: 'szukaj', etykieta: 'Szukaj', ikona: 'szukaj', href: m('znajdz-gre') },
  { id: 'rozmowy', etykieta: 'Rozmowy', ikona: 'czat', href: m('rozmowy') },
  { id: 'ekipy', etykieta: 'Ekipy', ikona: 'ludzie', href: m('ekipy') },
] as const;

/** Phone bottom navigation with the amber "new match" button in the middle. */
export function DolnaNawigacja({ aktywna }: { aktywna?: (typeof POZYCJE_NAWIGACJI)[number]['id'] }) {
  const pozycja = (p: (typeof POZYCJE_NAWIGACJI)[number]) => {
    const akt = p.id === aktywna;
    return (
      <Link key={p.id} href={p.href} className={`relative flex min-w-[60px] flex-col items-center gap-1 text-[11px] ${akt ? 'font-bold text-accent-500' : 'text-[#9dbfab]'}`}>
        <Ikona nazwa={p.ikona} />
        {p.etykieta}
        {p.id === 'mecze' && <span className="absolute -top-1.5 right-2.5"><Plakietka rodzaj="mecze">3</Plakietka></span>}
        {p.id === 'rozmowy' && <span className="absolute -top-1.5 right-2"><Plakietka rodzaj="wiadomosci">2</Plakietka></span>}
      </Link>
    );
  };
  return (
    <nav aria-label="Nawigacja" className="fixed inset-x-0 bottom-0 z-40 border-t border-[#1d4a32] bg-[#04150d] pb-[max(env(safe-area-inset-bottom),8px)] md:hidden">
      <div className="mx-auto flex h-[68px] max-w-xl items-center justify-around">
        {pozycja(POZYCJE_NAWIGACJI[0])}
        {pozycja(POZYCJE_NAWIGACJI[1])}
        <Link href={m('kreator-sport')} aria-label="Nowy mecz" className="-mt-6 flex h-[54px] w-[54px] items-center justify-center rounded-full bg-accent-500 text-[#1a1205] shadow-[0_8px_24px_rgba(245,166,35,0.35)]">
          <Ikona nazwa="plus" rozmiar={24} />
        </Link>
        {pozycja(POZYCJE_NAWIGACJI[2])}
        {pozycja(POZYCJE_NAWIGACJI[3])}
      </div>
    </nav>
  );
}

/** Desktop top navigation (hidden on the phone). */
export function GornaNawigacja({ aktywna, zalogowany = true }: { aktywna?: string; zalogowany?: boolean }) {
  const link = (id: string, etykieta: string, href: string) => (
    <Link href={href} className={`text-[15px] ${aktywna === id ? 'font-bold text-accent-500' : 'text-[#cfe3d7] hover:text-white'}`}>
      {etykieta}
    </Link>
  );
  return (
    <header className="hidden border-b border-[#1d4a32] md:block">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-12 py-5">
        <div className="flex items-center gap-10">
          <Link href={m('strona-glowna')}><Logo /></Link>
          <nav className="flex gap-7">
            {link('szukaj', 'Znajdź grę', m('znajdz-gre'))}
            {link('mecze', 'Moje gry', m('moje-gry'))}
            {link('ekipy', 'Ekipy', m('ekipy'))}
            {link('rozmowy', 'Rozmowy', m('rozmowy'))}
            {link('turnieje', 'Turnieje', m('turnieje'))}
          </nav>
        </div>
        <div className="flex items-center gap-4">
          <Link href={m('kreator-sport')} className="flex min-h-[44px] items-center rounded-[12px] bg-accent-500 px-5 text-[15px] font-bold text-[#1a1205]">Zorganizuj mecz</Link>
          {zalogowany ? (
            <Link href={m('profil')} aria-label="Twój profil"><Awatar ini="KM" rozmiar={40} /></Link>
          ) : (
            <Link href={m('logowanie')} className={T.akcjaDruga}>Zaloguj się</Link>
          )}
        </div>
      </div>
    </header>
  );
}

const SCIEZKI: Record<string, ReactNode> = {
  wstecz: <path d="M15 5l-7 7 7 7" />,
  dalej: <path d="M5 12h14M13 6l6 6-6 6" />,
  zamknij: <path d="M6 6l12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  szukaj: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  kalendarz: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  czat: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />,
  ludzie: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6" /></>,
  mapa: <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14" />,
  pinezka: <><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>,
  udostepnij: <path d="M12 3v13M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />,
  dzwonek: <path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4l2-2zM10 21h4" />,
  ok: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  filtr: <path d="M4 6h16M7 12h10M10 18h4" />,
  zegar: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  portfel: <><rect x="3" y="6" width="18" height="14" rx="2" /><path d="M3 10h18M16 15h2" /></>,
  kopiuj: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>,
  wyslij: <path d="M21 3 3 10l7 3 3 7 8-17zM10 13l4-4" />,
  puchar: <path d="M8 4h8v5a4 4 0 0 1-8 0V4zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8" />,
  wykres: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  wyloguj: <path d="M10 5H5v14h5M14 8l4 4-4 4M18 12H9" />,
  klodka: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  pilka: <><circle cx="12" cy="12" r="9" /><path d="m12 7 4 3-1.5 4.5h-5L8 10z" /></>,
  siatka: <><circle cx="12" cy="12" r="9" /><path d="M12 3c3 4 3 14 0 18M3.5 9c5 1 12 1 17 0M4 15.5c5-1 11-1 16 0" /></>,
  kosz: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3v18M5.6 5.6c3 3 3 9.8 0 12.8M18.4 5.6c-3 3-3 9.8 0 12.8" /></>,
  plaza: <><circle cx="12" cy="9" r="5" /><path d="M3 20c3-2 6-2 9 0s6 2 9 0" /></>,
  oko: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  ustawienia: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
};

export function Ikona({ nazwa, rozmiar = 22, className = '' }: { nazwa: keyof typeof SCIEZKI | string; rozmiar?: number; className?: string }) {
  return (
    <svg aria-hidden="true" width={rozmiar} height={rozmiar} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      {SCIEZKI[nazwa]}
    </svg>
  );
}

/** Section label used across screens. */
export function Nadtytul({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`${T.nadtytul} ${className}`}>{children}</div>;
}
