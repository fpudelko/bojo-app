'use client';

// BANER „TURNIEJ NA ŻYWO” (zgłoszenie z turnieju 2026-11-28: „w trakcie
// turnieju wyświetlać go jako baner na górze strony głównej z CTA: grasz?
// dołącz do swojej drużyny”). Zawodnik, który wpisał w telefonie samo
// „bojo.pl” z plakatu na hali, lądował na stronie sprzedażowej bez śladu
// turnieju, który trwał dwa metry od niego.
//
// Stoi w nagłówku (`Header`, prop `banerTurnieju`) na `/` i `/moje-gry`,
// więc jest przyklejony u góry razem z nim. Dane i treść od migracji `199`
// (`pasek_turniejow()`, `lib/pasekTurnieju.ts`), połączone z równolegle
// zbudowanym paskiem z gałęzi „Znajdź swoją drużynę”:
//  - publiczne turnieje w toku ORAZ startujące dziś (ludzie szukają drużyny
//    na rozgrzewce, zanim organizator kliknie start); próby pomija baza;
//  - zalogowany zawodnik widzi swoją drużynę i najbliższy mecz, a dotknięcie
//    prowadzi prosto do drużyny; obcy widzi wynik na żywo i „Grasz?”, które
//    prowadzi na `/turnieje/[id]/jestem` (wybór drużyny i siebie ze składu);
//  - przy kilku naraz jeden i „+N inne”.
// Wczytanie po montażu, bez blokowania strony. Zamknięcie krzyżykiem pamięta
// się per turniej na ten dzień w `localStorage` (wygoda jednej przeglądarki).
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import {
  pobierzTurniejeNaPasek, trescPaska, ukryteDzis, ukryjDzis, type TurniejNaPasku,
} from '@/lib/pasekTurnieju';

export default function BanerTurniejuNaZywo() {
  const { user, loading } = useAuth();
  const [lista, setLista] = useState<TurniejNaPasku[] | null>(null);
  const [ukryte, setUkryte] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (loading) return;
    let aktualne = true;
    pobierzTurniejeNaPasek().then((l) => {
      if (!aktualne) return;
      setLista(l);
      setUkryte(ukryteDzis(l));
    });
    return () => { aktualne = false; };
    // Po zalogowaniu baza zna „moją drużynę”, więc pytamy jeszcze raz.
  }, [loading, user?.id]);

  const tresc = lista ? trescPaska(lista, ukryte) : null;
  if (!tresc || !lista) return null;
  const pierwszy = lista.find((t) => !ukryte.has(t.id))!;

  const zamknij = () => {
    ukryjDzis(pierwszy.id);
    setUkryte((u) => new Set(u).add(pierwszy.id));
  };

  const drugaLinia = [tresc.szczegol, tresc.ileInnych > 0
    ? `+${tresc.ileInnych} ${tresc.ileInnych === 1 ? 'inny turniej' : 'inne turnieje'}`
    : null].filter(Boolean).join(' · ');

  return (
    <div className="bg-primary-800 text-white" role="region" aria-label="Turniej">
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2 text-sm">
        {pierwszy.status === 'trwa' && (
          <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-white" aria-hidden />
        )}
        <Link prefetch={false} href={tresc.link} className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{tresc.naglowek}</span>
          <span className="block truncate text-xs text-primary-100">
            {drugaLinia || 'Wyniki i tabela na bieżąco'}
          </span>
        </Link>
        {tresc.linkZnajdz && (
          <Link
            prefetch={false}
            href={tresc.linkZnajdz}
            className="shrink-0 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-primary-800"
          >
            Grasz? Twoja drużyna
          </Link>
        )}
        <button type="button" onClick={zamknij} aria-label="Zamknij" className="-mr-1 shrink-0 rounded p-1 text-primary-100 hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
