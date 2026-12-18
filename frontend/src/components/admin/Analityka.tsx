'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Download, Lock, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import Header from '@/components/layout/Header';
import { useAdminStan } from '@/lib/admin';
import { ZAKRESY } from '@/lib/analitykaRaporty';
import { doCsv, nazwaPlikuCsv, pobierzCsv, type KolumnaCsv } from '@/lib/csv';
import { terazWPolsce } from '@/lib/czasPolski';

// Wspólne klocki stron `/admin/analityka/*`. Wygląd jak reszta panelu admina
// (jasne karty), wykresy jednoseryjne w jednym odcieniu: słupek to liczba osób,
// nie kategoria, więc kolor nie niesie żadnej tożsamości.

const ZAKLADKI = [
  { href: '/admin/analityka/teraz', etykieta: 'Teraz' },
  { href: '/admin/analityka/turnieje', etykieta: 'Turnieje' },
  { href: '/admin/analityka/wejscia', etykieta: 'Wejścia' },
  { href: '/admin/analityka/konta', etykieta: 'Nowe konta' },
  { href: '/admin/analityka/kohorty', etykieta: 'Czy wracają' },
  { href: '/admin/analityka', etykieta: 'Akcje (lejek)' },
] as const;

/** Przycisk „CSV”: pobiera tabelę do Excela/Arkuszy (`lib/csv.ts`). */
export function PrzyciskCsv<T>({ nazwa, kolumny, wiersze }: {
  nazwa: string;
  kolumny: readonly KolumnaCsv<T>[];
  wiersze: readonly T[];
}) {
  return (
    <button
      type="button"
      disabled={wiersze.length === 0}
      onClick={() => pobierzCsv(doCsv(kolumny, wiersze), nazwaPlikuCsv(nazwa, terazWPolsce().data))}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
    >
      <Download className="h-3.5 w-3.5" /> CSV
    </button>
  );
}

export function NawigacjaAnalityki() {
  const sciezka = usePathname();
  return (
    <nav className="mb-5 flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1 text-sm" aria-label="Analityka">
      {ZAKLADKI.map((z) => {
        const aktywna = z.href === '/admin/analityka' ? sciezka === z.href : sciezka?.startsWith(z.href);
        return (
          <Link
            key={z.href}
            href={z.href}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 font-medium ${aktywna ? 'bg-primary-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            aria-current={aktywna ? 'page' : undefined}
          >
            {z.etykieta}
          </Link>
        );
      })}
    </nav>
  );
}

/** Rama strony: kontrola admina, nagłówek, nawigacja, przycisk „Odśwież”. */
export function RamaAnalityki({ tytul, podtytul, laduje, odswiez, children, nad }: {
  tytul: ReactNode;
  podtytul?: ReactNode;
  laduje?: boolean;
  odswiez?: () => void;
  children: ReactNode;
  nad?: ReactNode;
}) {
  const admin = useAdminStan();

  if (admin === undefined) {
    return (
      <div className="flex min-h-screen flex-col bg-slate-50">
        <Header />
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
          <div className="h-40 animate-pulse rounded-2xl bg-slate-100" />
        </main>
      </div>
    );
  }
  if (!admin) {
    return (
      <div className="flex min-h-screen flex-col bg-slate-50">
        <Header />
        <main className="flex flex-1 items-center justify-center p-8 text-center">
          <div>
            <Lock className="mx-auto mb-3 h-10 w-10 text-slate-300" />
            <p className="font-medium text-slate-700">Brak dostępu</p>
            <p className="mt-1 max-w-sm text-sm text-slate-500">Analityka jest dostępna tylko dla administratorów.</p>
            <Link href="/" className="mt-4 inline-block text-sm text-primary-600 underline">Wróć na stronę główną</Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Header />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        <NawigacjaAnalityki />
        {nad}
        <div className="mb-5 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-slate-900">{tytul}</h1>
            {podtytul && <p className="mt-0.5 text-sm text-slate-500">{podtytul}</p>}
          </div>
          {odswiez && (
            <button
              type="button"
              onClick={odswiez}
              disabled={laduje}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${laduje ? 'animate-spin' : ''}`} /> Odśwież
            </button>
          )}
        </div>
        {children}
      </main>
    </div>
  );
}

export function WyborZakresu({ dni, onZmiana }: { dni: number; onZmiana: (dni: number) => void }) {
  return (
    <div className="mb-5 flex flex-wrap gap-1.5" role="group" aria-label="Zakres dat">
      {ZAKRESY.map((z) => (
        <button
          key={z.dni}
          type="button"
          onClick={() => onZmiana(z.dni)}
          aria-pressed={dni === z.dni}
          className={`rounded-full border px-3 py-1 text-sm font-medium ${dni === z.dni ? 'border-primary-700 bg-primary-700 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
        >
          {z.etykieta}
        </button>
      ))}
    </div>
  );
}

export function Liczba({ etykieta, wartosc, pod, wyroznij = false }: {
  etykieta: string;
  wartosc: ReactNode;
  pod?: ReactNode;
  wyroznij?: boolean;
}) {
  return (
    <div className={`rounded-2xl border bg-white p-4 ${wyroznij ? 'border-primary-300' : 'border-slate-200'}`}>
      <p className="text-xs font-medium text-slate-500">{etykieta}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{wartosc}</p>
      {pod && <p className="mt-0.5 text-xs text-slate-500">{pod}</p>}
    </div>
  );
}

export function Karta({ tytul, opis, children, className = '' }: {
  tytul: ReactNode;
  opis?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`min-w-0 rounded-2xl border border-slate-200 bg-white p-5 ${className}`}>
      <h2 className="font-semibold text-slate-900">{tytul}</h2>
      {opis && <p className="mt-1 text-xs text-slate-500">{opis}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export interface Slupek {
  klucz: string;
  /** Podpis pod osią (krótki). */
  podpis: string;
  wartosc: number;
  /** Treść podpowiedzi przy najechaniu / fokusie. */
  opis: string;
  /** Pokazać podpis pod tym słupkiem (przy gęstej osi co któryś). */
  pokazPodpis?: boolean;
  wyrozniony?: boolean;
}

/**
 * Słupki pionowe, jedna seria. Słupek startuje od zera, ma zaokrąglony tylko
 * wierzchołek i 2 px odstępu od sąsiada. Wartość czyta się z podpowiedzi
 * (najechanie albo fokus klawiaturą); liczba nad najwyższym słupkiem daje skalę.
 */
export function SlupkiPionowe({ dane, wysokosc = 140, jednostka = 'osób' }: {
  dane: readonly Slupek[];
  wysokosc?: number;
  jednostka?: string;
}) {
  const max = Math.max(1, ...dane.map((d) => d.wartosc));
  return (
    <div>
      <p className="mb-1 text-right text-[11px] tabular-nums text-slate-400">maks. {max} {jednostka}</p>
      <div className="relative flex items-end gap-0.5 border-b border-slate-300" style={{ height: wysokosc }}>
        {dane.map((d) => (
          <div key={d.klucz} className="group relative flex h-full min-w-0 flex-1 items-end" tabIndex={0} aria-label={d.opis}>
            {/* Strefa najechania na całą wysokość kolumny, nie tylko na słupek. */}
            <div
              className={`w-full rounded-t-[4px] transition-colors ${d.wyrozniony ? 'bg-primary-800' : 'bg-primary-600'} group-hover:bg-primary-800 group-focus:bg-primary-800`}
              style={{ height: `${(d.wartosc / max) * 100}%`, minHeight: d.wartosc > 0 ? 2 : 0 }}
            />
            <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs text-white shadow group-hover:block group-focus:block">
              {d.opis}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-0.5">
        {dane.map((d) => (
          <span key={d.klucz} className="min-w-0 flex-1 overflow-visible whitespace-nowrap text-center text-[10px] text-slate-500">
            {d.pokazPodpis === false ? '' : d.podpis}
          </span>
        ))}
      </div>
    </div>
  );
}

export interface PozycjaListy {
  klucz: string;
  nazwa: ReactNode;
  wartosc: number;
  /** Co pokazać zamiast liczby (np. „3 min 10 s”); pasek dalej liczy z `wartosc`. */
  pokaz?: ReactNode;
  dopisek?: ReactNode;
  href?: string;
}

/** Lista „nazwa — pasek — liczba”, malejąco. Pasek względem największej pozycji. */
export function ListaSlupkow({ pozycje, pusto = 'Brak danych w tym okresie.', limit }: {
  pozycje: readonly PozycjaListy[];
  pusto?: string;
  limit?: number;
}) {
  if (pozycje.length === 0) return <p className="text-sm text-slate-500">{pusto}</p>;
  const max = Math.max(1, ...pozycje.map((p) => p.wartosc));
  const widoczne = limit ? pozycje.slice(0, limit) : pozycje;
  return (
    <ul className="space-y-2">
      {widoczne.map((p) => {
        const nazwa = p.href
          ? <Link href={p.href} className="text-primary-700 underline-offset-2 hover:underline">{p.nazwa}</Link>
          : p.nazwa;
        return (
          <li key={p.klucz} className="text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-slate-700">{nazwa}</span>
              <span className="shrink-0 tabular-nums font-semibold text-slate-900">
                {p.pokaz ?? p.wartosc}
                {p.dopisek && <span className="ml-1.5 text-xs font-normal text-slate-500">{p.dopisek}</span>}
              </span>
            </div>
            <div className="mt-1 h-1.5 rounded-full bg-slate-100">
              <div className="h-1.5 rounded-full bg-primary-600" style={{ width: `${(p.wartosc / max) * 100}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Data i godzina po polsku, w polskiej strefie. */
export function kiedy(iso: string | null | undefined): string {
  if (!iso) return '–';
  return new Date(iso).toLocaleString('pl-PL', {
    timeZone: 'Europe/Warsaw', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  });
}
