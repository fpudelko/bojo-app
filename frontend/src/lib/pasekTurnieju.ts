import { supabase } from './supabase';
import { chwilaWPolsce, terazWPolsce } from './czasPolski';

/**
 * Pasek „trwa turniej” w nagłówku `/` i `/moje-gry` (`BanerTurniejuNaZywo`, migracja `199`).
 *
 * Decyzje właściciela (2026-11-28): pokazywany WSZYSTKIM, także niezalogowanym
 * i mimo wyłączonej flagi `SHOW_TURNIEJE`; wszystkie publiczne trwające
 * turnieje (jest ich mało, filtr po okolicy przyjdzie później); przy kilku
 * naraz jeden na pasku i dopisek „+N inne”. Od 2026-12-05 przy kilku naraz
 * baner przesuwa się poziomo między turniejami (kropki pod przyciskami).
 *
 * Które turnieje i w jakiej kolejności, liczy baza (`pasek_turniejow()`):
 * mój pierwszy, potem trwające, potem te, które startują dziś, na końcu
 * rozegrane dziś. Rozegrany turniej (komplet wyników, nawet gdy organizator
 * nie kliknął końca) przychodzi ze statusem 'zakonczony' i znika następnego
 * dnia (migracja `212`).
 */

export interface TurniejNaPasku {
  id: string;
  nazwa: string;
  miasto: string | null;
  status: string;
  dataStartu: string;
  godzinaStartu: string | null;
  mojaDruzynaId: string | null;
  mojaDruzynaNazwa: string | null;
  /** „Orły 2:1 Sokoły” — mecz w toku, jeśli jest. */
  naZywo: string | null;
  /** Najbliższy mecz MOJEJ drużyny (ISO). */
  nastepnyAt: string | null;
  nastepnyBoisko: string | null;
  nastepnyRywal: string | null;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function zWiersza(r: any): TurniejNaPasku {
  return {
    id: r.turniej_id,
    nazwa: r.nazwa,
    miasto: r.miasto ?? null,
    status: r.status,
    dataStartu: r.data_startu,
    godzinaStartu: r.godzina_startu ? String(r.godzina_startu).slice(0, 5) : null,
    mojaDruzynaId: r.moja_druzyna_id ?? null,
    mojaDruzynaNazwa: r.moja_druzyna_nazwa ?? null,
    naZywo: r.na_zywo ?? null,
    nastepnyAt: r.nastepny_at ?? null,
    nastepnyBoisko: r.nastepny_boisko ?? null,
    nastepnyRywal: r.nastepny_rywal ?? null,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Cicha porażka: pasek jest dodatkiem, brak migracji albo sieci nie może
 *  wywrócić strony głównej. */
export async function pobierzTurniejeNaPasek(): Promise<TurniejNaPasku[]> {
  const { data, error } = await supabase.rpc('pasek_turniejow');
  if (error) return [];
  return ((data ?? []) as unknown[]).map(zWiersza);
}

/** Jedna karta banera (jeden turniej). Przy kilku turniejach baner przesuwa
 *  się poziomo między kartami (`BanerTurniejuNaZywo`). */
export interface KartaPaska {
  id: string;
  /** Pełna nazwa; baner łamie ją na dwie linie, dopiero potem „…”. */
  nazwa: string;
  /** Turniej w toku: zielona kropka „na żywo”. Inaczej startuje dziś
   *  albo już się dziś skończył (`zakonczony`). */
  trwa: boolean;
  /** Rozegrany dziś: zostaje do końca dnia z wynikami (migracja `212`),
   *  następnego dnia baza go już nie zwraca. */
  zakonczony: boolean;
  /** Górny rząd: „Dziś · na żywo”, „Twój mecz 14:20 · Boisko 2”,
   *  „Na żywo · Orły 2:1 Sokoły”, „Dziś · start 10:00”, a przy kilku
   *  turniejach „Dziś · 1 z 3”. */
  meta: string;
  linkWyniki: string;
  /** Własna drużyna albo wybór drużyny i siebie ze składu (`/jestem`). */
  linkDruzyna: string;
  /** Zawodnik z drużyną: „Twoja drużyna” staje się przyciskiem głównym. */
  mojaDruzyna: boolean;
}

function godzinaMeczu(iso: string): string {
  return chwilaWPolsce(iso).godzina;
}

function metaJednego(t: TurniejNaPasku): string {
  if (t.status === 'zakonczony') return 'Zakończony · wyniki i podium';
  if (t.mojaDruzynaId && t.nastepnyAt) {
    return `Twój mecz ${godzinaMeczu(t.nastepnyAt)}${t.nastepnyBoisko ? ` · ${t.nastepnyBoisko}` : ''}`;
  }
  if (t.status === 'trwa') return t.naZywo ? `Na żywo · ${t.naZywo}` : 'Dziś · na żywo';
  return t.godzinaStartu ? `Dziś · start ${t.godzinaStartu}` : 'Dziś';
}

/** Karty banera z listy z bazy, bez ukrytych krzyżykiem. Pusta = nie ma banera. */
export function kartyPaska(lista: readonly TurniejNaPasku[], ukryte: ReadonlySet<string> = new Set()): KartaPaska[] {
  const widoczne = lista.filter((t) => !ukryte.has(t.id));
  return widoczne.map((t, i) => ({
    id: t.id,
    nazwa: t.nazwa,
    trwa: t.status === 'trwa',
    zakonczony: t.status === 'zakonczony',
    meta: widoczne.length > 1 ? `Dziś · ${i + 1} z ${widoczne.length}` : metaJednego(t),
    linkWyniki: `/turnieje/${t.id}`,
    linkDruzyna: t.mojaDruzynaId ? `/turnieje/${t.id}/druzyna/${t.mojaDruzynaId}` : `/turnieje/${t.id}/jestem`,
    mojaDruzyna: !!t.mojaDruzynaId,
  }));
}

// Zamknięcie krzyżykiem — na ten dzień, per turniej. Krzyżyk chowa CAŁY baner,
// czyli wszystkie pokazane turnieje naraz; turniej, którego jeszcze nie było
// na banerze (inne ID), pokaże go znowu. Wygoda jednego widza,
// więc `localStorage` (każdy dostęp w try/catch: tryb prywatny, zablokowane dane).
const PREFIKS = 'bojo:pasek-turnieju-ukryty:';

export function kluczUkrycia(turniejId: string, dzien: string = terazWPolsce().data): string {
  return `${PREFIKS}${dzien}:${turniejId}`;
}

export function ukryteDzis(lista: readonly TurniejNaPasku[]): Set<string> {
  const wynik = new Set<string>();
  try {
    for (const t of lista) if (localStorage.getItem(kluczUkrycia(t.id))) wynik.add(t.id);
  } catch { /* brak dostępu do pamięci — pasek po prostu się pokaże */ }
  return wynik;
}

export function ukryjDzis(turniejeId: readonly string[]): void {
  try {
    for (const id of turniejeId) localStorage.setItem(kluczUkrycia(id), '1');
  } catch { /* jak wyżej */ }
}
