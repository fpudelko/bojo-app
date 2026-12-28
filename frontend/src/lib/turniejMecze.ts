// Terminarz turnieju: grupy, areny, mecze. Wzorem `lib/turnieje.ts` —
// komponenty nie omijają tego pliku. Generowanie planu (kto z kim, kiedy)
// jest czystymi funkcjami w `lib/turniejFormat.ts`; tu tylko baza.
import { supabase } from './supabase';
import { zaktualizujJedenWiersz } from './zapytania';
import { kluczTurnieju as K, zapamietaj } from './turniejPamiec';
import { track } from './analytics';
import type { NowyMecz } from './turniejFormat';
import type { TurniejArena, TurniejGrupa, TurniejMecz, TurniejPrzerwa, TurniejZdarzenie, ZdarzenieTyp } from '@/types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toGrupa(row: any): TurniejGrupa {
  return {
    id: row.id, turniejId: row.turniej_id, nazwa: row.nazwa, finalowa: row.finalowa === true,
    komentarz: (row.komentarz as string | null | undefined)?.trim() || undefined,
    kolejnoscReczna: Array.isArray(row.kolejnosc_reczna) && row.kolejnosc_reczna.length > 0 ? (row.kolejnosc_reczna as string[]) : undefined,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toArena(row: any): TurniejArena {
  return {
    id: row.id,
    turniejId: row.turniej_id,
    nazwa: row.nazwa,
    fieldId: row.field_id ?? undefined,
    kolejnosc: row.kolejnosc,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toMecz(row: any): TurniejMecz {
  return {
    id: row.id,
    turniejId: row.turniej_id,
    numer: row.numer,
    faza: row.faza,
    grupaId: row.grupa_id ?? undefined,
    kolejka: row.kolejka ?? undefined,
    pozycjaWDrabince: row.pozycja_w_drabince ?? undefined,
    druzynaAId: row.druzyna_a_id ?? undefined,
    druzynaBId: row.druzyna_b_id ?? undefined,
    zrodloAMeczId: row.zrodlo_a_mecz_id ?? undefined,
    zrodloBMeczId: row.zrodlo_b_mecz_id ?? undefined,
    zrodloATyp: row.zrodlo_a_typ ?? undefined,
    zrodloBTyp: row.zrodlo_b_typ ?? undefined,
    zrodloAGrupaId: row.zrodlo_a_grupa_id ?? undefined,
    zrodloAMiejsce: row.zrodlo_a_miejsce ?? undefined,
    zrodloBGrupaId: row.zrodlo_b_grupa_id ?? undefined,
    zrodloBMiejsce: row.zrodlo_b_miejsce ?? undefined,
    arenaId: row.arena_id ?? undefined,
    zaplanowanyAt: row.zaplanowany_at ?? undefined,
    prowadzacyId: row.prowadzacy_id ?? undefined,
    status: row.status,
    rozpoczetyAt: row.rozpoczety_at ?? undefined,
    zegarOd: row.zegar_od ?? undefined,
    zegarSekundy: row.zegar_sekundy ?? 0,
    polowa: row.polowa === 2 ? 2 : 1,
    zakonczonyAt: row.zakonczony_at ?? undefined,
    czasGryMin: row.czas_gry_min ?? undefined,
    wynikA: row.wynik_a,
    wynikB: row.wynik_b,
    sety: row.sety ?? undefined,
    karneA: row.karne_a ?? undefined,
    karneB: row.karne_b ?? undefined,
    wynikRecznie: row.wynik_recznie,
    walkowerDla: row.walkower_dla ?? undefined,
    zwyciezcaId: row.zwyciezca_id ?? undefined,
    mvpZawodnikId: row.mvp_zawodnik_id ?? undefined,
    notatka: row.notatka ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function getGrupy(turniejId: string): Promise<TurniejGrupa[]> {
  const { data, error } = await supabase
    .from('turniej_grupy')
    .select('*')
    .eq('turniej_id', turniejId)
    .order('nazwa');
  if (error) throw new Error(error.message);
  return zapamietaj(K.grupy(turniejId), (data ?? []).map(toGrupa));
}

/** Komentarz pod tabelą grupy (179). Pusty tekst czyści komentarz. */
export async function ustawKomentarzGrupy(grupaId: string, komentarz: string): Promise<void> {
  const { error } = await supabase.from('turniej_grupy')
    .update({ komentarz: komentarz.trim() || null }).eq('id', grupaId);
  if (error) {
    if (/komentarz/.test(error.message)) throw new Error('Komentarz zadziała po migracji 179.');
    throw new Error(error.message);
  }
}

/** Kolejność drużyn w grupie ustalona przez organizatora (179); `null`
 *  wraca do kolejności liczonej. Baza od razu przelicza miejsca z grupy. */
export async function ustawKolejnoscGrupy(grupaId: string, kolejnosc: string[] | null): Promise<void> {
  const { error } = await supabase.from('turniej_grupy')
    .update({ kolejnosc_reczna: kolejnosc && kolejnosc.length > 0 ? kolejnosc : null }).eq('id', grupaId);
  if (error) {
    if (/kolejnosc_reczna/.test(error.message)) throw new Error('Kolejność zadziała po migracji 179.');
    throw new Error(error.message);
  }
}

export async function dodajGrupe(turniejId: string, nazwa: string, finalowa = false): Promise<TurniejGrupa> {
  const { data, error } = await supabase
    .from('turniej_grupy')
    .insert({ turniej_id: turniejId, nazwa, ...(finalowa ? { finalowa: true } : {}) })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return toGrupa(data);
}

export async function usunGrupe(id: string): Promise<void> {
  const { error } = await supabase.from('turniej_grupy').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function getAreny(turniejId: string): Promise<TurniejArena[]> {
  const { data, error } = await supabase
    .from('turniej_areny')
    .select('*')
    .eq('turniej_id', turniejId)
    .order('kolejnosc');
  if (error) throw new Error(error.message);
  return zapamietaj(K.areny(turniejId), (data ?? []).map(toArena));
}

export async function dodajArene(turniejId: string, nazwa: string, kolejnosc: number): Promise<TurniejArena> {
  const { data, error } = await supabase
    .from('turniej_areny')
    .insert({ turniej_id: turniejId, nazwa, kolejnosc })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return toArena(data);
}

export async function zmienNazweAreny(id: string, nazwa: string): Promise<void> {
  await zaktualizujJedenWiersz('turniej_areny', id, { nazwa }, 'Nie udało się zmienić nazwy areny');
}

export async function usunArene(id: string): Promise<void> {
  const { error } = await supabase.from('turniej_areny').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function getMecze(turniejId: string): Promise<TurniejMecz[]> {
  const { data, error } = await supabase
    .from('turniej_mecze')
    .select('*')
    .eq('turniej_id', turniejId)
    .order('numer');
  if (error) throw new Error(error.message);
  return zapamietaj(K.mecze(turniejId), (data ?? []).map(toMecz));
}

export async function getMecz(id: string): Promise<TurniejMecz | null> {
  const { data, error } = await supabase.from('turniej_mecze').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return zapamietaj(K.mecz(id), data ? toMecz(data) : null);
}

/** Jedno źródło prawdy o tym, kto prowadzi mecz (organizator/współorganizator,
 *  `prowadzacy_id` na TYM meczu, albo ogólne `moze_prowadzic`) — ta sama funkcja
 *  `czy_prowadzi_mecz()` (146), którą sprawdza RLS. Woła się ją wprost zamiast
 *  odtwarzać te trzy warunki w komponencie, żeby UI i baza nigdy się nie rozjechały. */
export async function czyProwadziMecz(meczId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('czy_prowadzi_mecz', { p_mecz: meczId });
  if (error) throw new Error(error.message);
  return zapamietaj(K.prowadziMecz(meczId), !!data);
}

/** Klucze camelCase → payload dla RPC `zapisz_terminarz` (migracja 146). */
function doPayloadu(m: NowyMecz): Record<string, unknown> {
  return {
    id: m.id,
    numer: m.numer,
    faza: m.faza,
    grupaId: m.grupaId ?? null,
    kolejka: m.kolejka ?? null,
    pozycjaWDrabince: m.pozycjaWDrabince ?? null,
    druzynaAId: m.druzynaAId ?? null,
    druzynaBId: m.druzynaBId ?? null,
    zrodloAMeczId: m.zrodloAMeczId ?? null,
    zrodloBMeczId: m.zrodloBMeczId ?? null,
    zrodloATyp: m.zrodloATyp ?? null,
    zrodloBTyp: m.zrodloBTyp ?? null,
    zrodloAGrupaId: m.zrodloAGrupaId ?? null,
    zrodloAMiejsce: m.zrodloAMiejsce ?? null,
    zrodloBGrupaId: m.zrodloBGrupaId ?? null,
    zrodloBMiejsce: m.zrodloBMiejsce ?? null,
    arenaId: m.arenaId ?? null,
    zaplanowanyAt: m.zaplanowanyAt ?? null,
    status: m.status ?? 'zaplanowany',
    zwyciezcaId: m.zwyciezcaId ?? null,
    walkowerDla: m.walkowerDla ?? null,
  };
}

/**
 * Zapisuje cały wygenerowany terminarz naraz (nadpisuje poprzedni). Baza
 * odmawia (rzuca wyjątkiem), gdy jakikolwiek mecz turnieju jest już poza
 * statusem `zaplanowany` — patrz `zapisz_terminarz()` w migracji 146.
 */
export async function zapiszTerminarz(turniejId: string, mecze: NowyMecz[]): Promise<number> {
  const { data, error } = await supabase.rpc('zapisz_terminarz', {
    p_turniej: turniejId,
    p_mecze: mecze.map(doPayloadu),
  });
  if (error) throw new Error(error.message);
  return data as number;
}

/** Przesuwa `odMeczu` i wszystkie kolejne wciąż-zaplanowane mecze o `minuty`. */
export async function przesunTerminarz(turniejId: string, odMeczu: string, minuty: number): Promise<number> {
  const { data, error } = await supabase.rpc('przesun_terminarz', {
    p_turniej: turniejId,
    p_od_meczu: odMeczu,
    p_minuty: minuty,
  });
  if (error) throw new Error(error.message);
  return data as number;
}

export interface ZmianaMeczu {
  arenaId?: string | null;
  zaplanowanyAt?: string | null;
  prowadzacyId?: string | null;
  status?: TurniejMecz['status'];
  rozpoczetyAt?: string | null;
  /** Zegar meczu (182), patrz `lib/zegarMeczu.ts`. */
  zegarOd?: string | null;
  zegarSekundy?: number;
  polowa?: 1 | 2;
  /** Wynik siatkówki/plażówki (liczba wygranych setów) — jedyny sport, który
   *  NIE korzysta z `turniej_zdarzenia` (patrz nagłówek migracji 147). Ustawia
   *  `wynik_recznie = true` automatycznie. */
  wynikA?: number;
  wynikB?: number;
  sety?: { a: number; b: number; trwa?: boolean }[] | null;
}

/** Punktowa zmiana JEDNEGO meczu (przełożenie na inną arenę/godzinę, wyznaczenie
 *  sędziego, rozpoczęcie, wynik siatkówki) — bez przechodzenia przez
 *  `zapisz_terminarz()`, więc działa też po starcie turnieju. RLS
 *  (`czy_prowadzi_mecz`) i tak pilnuje, kto to robi. */
export async function updateMecz(id: string, zmiany: ZmianaMeczu): Promise<void> {
  const payload: Record<string, unknown> = {};
  if ('arenaId' in zmiany) payload.arena_id = zmiany.arenaId;
  if ('zaplanowanyAt' in zmiany) payload.zaplanowany_at = zmiany.zaplanowanyAt;
  if ('prowadzacyId' in zmiany) payload.prowadzacy_id = zmiany.prowadzacyId;
  if ('status' in zmiany) payload.status = zmiany.status;
  if ('rozpoczetyAt' in zmiany) payload.rozpoczety_at = zmiany.rozpoczetyAt;
  if ('zegarOd' in zmiany) payload.zegar_od = zmiany.zegarOd;
  if (zmiany.zegarSekundy !== undefined) payload.zegar_sekundy = zmiany.zegarSekundy;
  if (zmiany.polowa !== undefined) payload.polowa = zmiany.polowa;
  if ('sety' in zmiany) payload.sety = zmiany.sety;
  if (zmiany.wynikA !== undefined || zmiany.wynikB !== undefined) {
    if (zmiany.wynikA !== undefined) payload.wynik_a = zmiany.wynikA;
    if (zmiany.wynikB !== undefined) payload.wynik_b = zmiany.wynikB;
    payload.wynik_recznie = true;
  }
  await zaktualizujJedenWiersz('turniej_mecze', id, payload, 'Nie udało się zapisać zmiany meczu');
}

/** Rozpoczyna mecz na boisku — `status: 'zaplanowany' → 'trwa'`, znacznik czasu. */
export async function rozpocznijMecz(id: string): Promise<void> {
  await updateMecz(id, { status: 'trwa', rozpoczetyAt: new Date().toISOString() });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toZdarzenie(row: any): TurniejZdarzenie {
  return {
    id: row.id,
    meczId: row.mecz_id,
    turniejId: row.turniej_id,
    druzynaId: row.druzyna_id,
    zawodnikId: row.zawodnik_id ?? undefined,
    asystaZawodnikId: row.asysta_zawodnik_id ?? undefined,
    typ: row.typ,
    wartosc: row.wartosc,
    minuta: row.minuta ?? undefined,
    createdAt: row.created_at,
  };
}

export async function getZdarzenia(meczId: string): Promise<TurniejZdarzenie[]> {
  const { data, error } = await supabase
    .from('turniej_zdarzenia')
    .select('*')
    .eq('mecz_id', meczId)
    .order('created_at');
  if (error) throw new Error(error.message);
  return zapamietaj(K.zdarzeniaMeczu(meczId), (data ?? []).map(toZdarzenie));
}

/** Wszystkie zdarzenia turnieju naraz — do klasyfikacji strzelców/asyst/MVP
 *  (zakładka Wyniki), żeby nie odpytywać osobno o każdy mecz. `turniej_id`
 *  jest denormalizowane wyzwalaczem (147) właśnie pod takie zapytania. */
export async function getZdarzeniaTurnieju(turniejId: string): Promise<TurniejZdarzenie[]> {
  const { data, error } = await supabase
    .from('turniej_zdarzenia')
    .select('*')
    .eq('turniej_id', turniejId)
    .order('created_at');
  if (error) throw new Error(error.message);
  return zapamietaj(K.zdarzenia(turniejId), (data ?? []).map(toZdarzenie));
}

export interface NoweZdarzenie {
  druzynaId: string;
  typ: ZdarzenieTyp;
  wartosc?: number;
  zawodnikId?: string;
  asystaZawodnikId?: string;
  minuta?: number;
}

/** Dopisuje zdarzenie (gol/samobójczy/kartka/punkty) — `przelicz_wynik_meczu()`
 *  (147) przelicza wynik meczu automatycznie wyzwalaczem. Baza odmawia, gdy
 *  mecz jest już rozstrzygnięty, patrz nagłówek migracji. */
/** Strzelec dopisany albo zmieniony po golu (194). Zmienia tylko zawodnika,
 *  nie drużynę ani wynik, więc działa też po meczu. `null` = bez strzelca. */
export async function ustawStrzelca(zdarzenieId: string, zawodnikId: string | null): Promise<void> {
  const { error } = await supabase.rpc('ustaw_strzelca_zdarzenia', { p_zdarzenie: zdarzenieId, p_zawodnik: zawodnikId });
  if (error) {
    if (error.code === 'PGRST202') throw new Error('Zmiana strzelca zadziała po migracji 194.');
    throw new Error(error.message);
  }
}

/** Gol ↔ samobój (195): zdarzenie przechodzi na drugą drużynę, wynik zostaje.
 *  `zawodnikId` z nowej drużyny zdarzenia albo `null`. */
export async function zamienGolSamoboj(zdarzenieId: string, zawodnikId: string | null): Promise<void> {
  const { error } = await supabase.rpc('zamien_gol_samoboj', { p_zdarzenie: zdarzenieId, p_zawodnik: zawodnikId });
  if (error) {
    if (error.code === 'PGRST202') throw new Error('Zamiana na samobój zadziała po migracji 195.');
    throw new Error(error.message);
  }
}

/** Zawodnik dopisany do składu przez prowadzącego w trakcie wpisywania (194). */
export async function dopiszZawodnikaWMeczu(meczId: string, druzynaId: string, imie: string): Promise<string> {
  const { data, error } = await supabase.rpc('dopisz_zawodnika_w_meczu', { p_mecz: meczId, p_druzyna: druzynaId, p_imie: imie.trim() });
  if (error) {
    if (error.code === 'PGRST202') throw new Error('Dopisywanie zawodnika zadziała po migracji 194.');
    throw new Error(error.message);
  }
  return data as string;
}

export async function dodajZdarzenie(meczId: string, zdarzenie: NoweZdarzenie): Promise<TurniejZdarzenie> {
  const { data, error } = await supabase
    .from('turniej_zdarzenia')
    .insert({
      mecz_id: meczId,
      druzyna_id: zdarzenie.druzynaId,
      typ: zdarzenie.typ,
      wartosc: zdarzenie.wartosc ?? 1,
      zawodnik_id: zdarzenie.zawodnikId ?? null,
      asysta_zawodnik_id: zdarzenie.asystaZawodnikId ?? null,
      minuta: zdarzenie.minuta ?? null,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return toZdarzenie(data);
}

/** Walkower wpisany przez prowadzącego — RPC `walkower_meczu` (155).
 *
 *  Istnieje, bo `status = 'walkower'` wpisywał dotąd WYŁĄCZNIE generator
 *  terminarza przy wolnych losach, a prowadzący, któremu drużyna nie
 *  dojechała — przypadek z każdego turnieju amatorskiego — nie miał jak go
 *  zapisać. Wynik zostaje 0:0, zwycięzcę niesie `zwyciezca_id`; tabela
 *  (`obliczTabele()`) i drabinka czytają to tak samo jak wolny los. */
export async function walkowerMeczu(meczId: string, zwyciezcaDruzynaId: string): Promise<void> {
  const { error } = await supabase.rpc('walkower_meczu', {
    p_mecz: meczId,
    p_zwyciezca: zwyciezcaDruzynaId,
  });
  if (error) throw new Error(error.message);
}

/** „Cofnij ostatnie" w konsoli prowadzącego — kasuje NAJNOWSZE zdarzenie tego
 *  meczu, nie wybrane przez id, bo to jest jedyna rzecz, o którą pyta UI
 *  (pomyłka przy ostatnim kliknięciu). Zwraca `null`, gdy nie było czego cofać. */
export async function cofnijOstatnieZdarzenie(meczId: string): Promise<TurniejZdarzenie | null> {
  const { data: ostatnie, error: bladOdczytu } = await supabase
    .from('turniej_zdarzenia')
    .select('*')
    .eq('mecz_id', meczId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (bladOdczytu) throw new Error(bladOdczytu.message);
  if (!ostatnie) return null;

  const { error } = await supabase.from('turniej_zdarzenia').delete().eq('id', ostatnie.id);
  if (error) throw new Error(error.message);
  return toZdarzenie(ostatnie);
}

/** Kasuje JEDNO zdarzenie po id. Gol zapisany od pierwszego dotknięcia
 *  (2026-11-28) znika tak, gdy prowadzący zamknie okno wyboru strzelca:
 *  dotknął „GOL” nie tej drużyny. Wynik przelicza wyzwalacz z 147. */
export async function usunZdarzenie(zdarzenieId: string): Promise<void> {
  const { error } = await supabase.from('turniej_zdarzenia').delete().eq('id', zdarzenieId);
  if (error) throw new Error(error.message);
}

/** Kończy mecz: wyznacza zwycięzcę (albo `null` przy remisie w grupie/lidze),
 *  zapisuje karne i MVP. Rzuca wyjątkiem przy remisie w fazie pucharowej bez
 *  rozstrzygających karnych (`zakoncz_mecz()`, 147) — UI pyta o karne
 *  WCZEŚNIEJ (patrz `wymaganeKarne()` w `lib/turniejWynik.ts`), więc w praktyce
 *  ten wyjątek jest siecią bezpieczeństwa, nie ścieżką główną. */
export async function zakonczMecz(
  meczId: string,
  opcje: { karneA?: number; karneB?: number; mvpZawodnikId?: string } = {},
): Promise<void> {
  const { error } = await supabase.rpc('zakoncz_mecz', {
    p_mecz: meczId,
    p_karne_a: opcje.karneA ?? null,
    p_karne_b: opcje.karneB ?? null,
    p_mvp_zawodnik_id: opcje.mvpZawodnikId ?? null,
  });
  if (error) throw new Error(error.message);
  track('turniej_mecz_poprowadzony', { meczId });
}

/**
 * Szybka ścieżka: sam wynik końcowy, bez prowadzenia meczu na żywo.
 *
 * Organizator amatorskiego turnieju w praktyce NIE stoi z telefonem przy
 * każdym golu. Po gwizdku podchodzi ktoś z drużyny i mówi „3:1". Dotąd
 * jedyną drogą do wyniku było „Rozpocznij mecz” i stukanie GOL przy każdej
 * bramce, czyli dokładnie to, czego nikt na boisku nie robi.
 *
 * Dwa zapisy zamiast jednego RPC: najpierw wynik (`wynik_recznie = true`),
 * potem `zakoncz_mecz()` (147), który wyznacza zwycięzcę z tych kolumn
 * i przenosi go do drabinki. Gdy drugi zapis padnie, mecz zostaje
 * `zaplanowany` z wpisanym wynikiem, więc ponowne „Zapisz wynik” kończy
 * sprawę bez żadnej szkody. Ta sama funkcja służy siatkówce: wynikiem są
 * wtedy wygrane sety.
 */
export async function wpiszWynikMeczu(
  meczId: string,
  wynik: {
    wynikA: number; wynikB: number; karneA?: number; karneB?: number;
    /** Siatkówka (200): punkty w każdym secie, żeby tabela znała małe punkty.
     *  Wynik meczu musi być wtedy liczbą wygranych setów (`wynikZSetow()`). */
    sety?: { a: number; b: number }[];
  },
): Promise<void> {
  if (!Number.isInteger(wynik.wynikA) || !Number.isInteger(wynik.wynikB) || wynik.wynikA < 0 || wynik.wynikB < 0) {
    throw new Error('Wynik musi być liczbą całkowitą, nie mniejszą niż zero.');
  }
  await updateMecz(meczId, {
    wynikA: wynik.wynikA,
    wynikB: wynik.wynikB,
    ...(wynik.sety ? { sety: wynik.sety } : {}),
  });
  await zakonczMecz(meczId, { karneA: wynik.karneA, karneB: wynik.karneB });
}

/** Strzelcy wskazani przy szybkim wpisie wyniku: id zawodników, po jednym na gola. */
export interface StrzelcyWyniku {
  a: readonly string[];
  b: readonly string[];
}

/**
 * Gole do zapisania przy szybkim wyniku ze strzelcami: najpierw wskazani
 * strzelcy, resztę do wyniku uzupełniają gole BEZ strzelca. Czysta funkcja,
 * żeby regułę „wynik zawsze równa się sumie goli" dało się sprawdzić testem.
 * Strzelców ponad wynik obcina: wynik wpisany liczbą jest nadrzędny.
 */
export function goleZWyniku(
  druzynaAId: string,
  druzynaBId: string,
  wynik: { wynikA: number; wynikB: number },
  strzelcy: StrzelcyWyniku,
): NoweZdarzenie[] {
  const druzyna = (druzynaId: string, ile: number, wskazani: readonly string[]): NoweZdarzenie[] =>
    Array.from({ length: Math.max(0, ile) }, (_, i) => ({
      druzynaId,
      typ: 'gol' as const,
      wartosc: 1,
      zawodnikId: wskazani[i],
    }));
  return [
    ...druzyna(druzynaAId, wynik.wynikA, strzelcy.a),
    ...druzyna(druzynaBId, wynik.wynikB, strzelcy.b),
  ];
}

/**
 * Szybki wynik ZE STRZELCAMI (2026-11-08). Wynik powstaje z goli w historii
 * meczu, tak jak przy prowadzeniu na żywo (`przelicz_wynik_meczu()`, 147),
 * więc tabela, klasyfikacja strzelców i podium nigdy się nie rozjadą.
 * Dotychczasowe gole tego meczu są najpierw kasowane, a nowe wchodzą jednym
 * INSERT-em: ponowne „Zapisz wynik" po błędzie sieci niczego nie zdubluje.
 * Bez wskazanych strzelców wystarcza `wpiszWynikMeczu()`.
 */
export async function wpiszWynikZeStrzelcami(
  meczId: string,
  druzyny: { a: string; b: string },
  wynik: { wynikA: number; wynikB: number; karneA?: number; karneB?: number },
  strzelcy: StrzelcyWyniku,
): Promise<void> {
  const { error: bladKasowania } = await supabase.from('turniej_zdarzenia').delete().eq('mecz_id', meczId);
  if (bladKasowania) throw new Error(bladKasowania.message);
  const gole = goleZWyniku(druzyny.a, druzyny.b, wynik, strzelcy);
  if (gole.length > 0) {
    const { error } = await supabase.from('turniej_zdarzenia').insert(gole.map((g) => ({
      mecz_id: meczId,
      druzyna_id: g.druzynaId,
      typ: g.typ,
      wartosc: g.wartosc ?? 1,
      zawodnik_id: g.zawodnikId ?? null,
    })));
    if (error) throw new Error(error.message);
  }
  await zakonczMecz(meczId, { karneA: wynik.karneA, karneB: wynik.karneB });
}

/**
 * „Popraw wynik" (175): otwiera rozstrzygnięty mecz do ponownego wpisania.
 * Baza odmawia, gdy mecz zależny (kolejna runda, grupa finałowa) już ruszył.
 * Wynik wpisuje się potem tą samą drogą co za pierwszym razem, więc
 * propagacja do drabinki i grupy finałowej idzie tymi samymi wyzwalaczami.
 */
export async function cofnijWynikMeczu(meczId: string): Promise<void> {
  const { error } = await supabase.rpc('cofnij_wynik_meczu', { p_mecz: meczId });
  if (error) throw new Error(error.message);
  track('turniej_wynik_poprawiony', { meczId });
}

/** „Resetuj mecz” (193): mecz w trakcie albo po wraca do „zaplanowany”, 0:0,
 *  bez goli i kartek, do odpalenia od nowa. */
export async function resetujMecz(meczId: string): Promise<void> {
  const { error } = await supabase.rpc('resetuj_mecz', { p_mecz: meczId });
  if (error) {
    throw new Error(error.code === 'PGRST202' ? 'Reset meczu jeszcze nie działa na tej bazie (brak migracji 193).' : error.message);
  }
}

// ── Przerwy z nazwą (migracja 176) ──────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toPrzerwa(row: any): TurniejPrzerwa {
  return {
    id: row.id,
    turniejId: row.turniej_id,
    odAt: row.od_at,
    doAt: row.do_at,
    nazwa: row.nazwa,
    opis: row.opis ?? undefined,
  };
}

export async function getPrzerwy(turniejId: string): Promise<TurniejPrzerwa[]> {
  const { data, error } = await supabase
    .from('turniej_przerwy')
    .select('*')
    .eq('turniej_id', turniejId)
    .order('od_at');
  if (error) throw new Error(error.message);
  return zapamietaj(K.przerwy(turniejId), (data ?? []).map(toPrzerwa));
}

export interface PrzerwaDoZapisu {
  odAt: string;
  doAt: string;
  nazwa: string;
  opis?: string;
}

function przerwaPayload(p: PrzerwaDoZapisu): Record<string, unknown> {
  return { od_at: p.odAt, do_at: p.doAt, nazwa: p.nazwa.trim(), opis: p.opis?.trim() || null };
}

export async function dodajPrzerwe(turniejId: string, p: PrzerwaDoZapisu): Promise<void> {
  const { error } = await supabase
    .from('turniej_przerwy')
    .insert({ turniej_id: turniejId, ...przerwaPayload(p) });
  if (error) throw new Error(error.message);
}

export async function zmienPrzerwe(id: string, p: PrzerwaDoZapisu): Promise<void> {
  await zaktualizujJedenWiersz('turniej_przerwy', id, przerwaPayload(p), 'Nie udało się zapisać przerwy');
}

export async function usunPrzerwe(id: string): Promise<void> {
  const { error } = await supabase.from('turniej_przerwy').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

/**
 * Zapis przesunięcia terminarza (`lib/przesuniecieTerminarza.ts`, 2026-12-04):
 * po 8 zapisów naraz, bo przy 60 meczach jeden po drugim to kilka sekund
 * czekania przy stoliku. Wspólne dla panelu („Prowadź”, Terminarz) i zakładki
 * Mecze na stronie turnieju.
 */
export async function zapiszPrzesuniecieTerminarza(p: {
  mecze: { id: string; zaplanowanyAt: string }[];
  przerwy: { id: string; odAt: string; doAt: string; nazwa: string; opis?: string }[];
}): Promise<void> {
  const zadania: (() => Promise<void>)[] = [
    ...p.mecze.map((m) => () => updateMecz(m.id, { zaplanowanyAt: m.zaplanowanyAt })),
    ...p.przerwy.map((x) => () => zmienPrzerwe(x.id, { odAt: x.odAt, doAt: x.doAt, nazwa: x.nazwa, opis: x.opis })),
  ];
  for (let i = 0; i < zadania.length; i += 8) {
    await Promise.all(zadania.slice(i, i + 8).map((z) => z()));
  }
}

/**
 * Zapis przestawionych meczów i przerw (232): jedna transakcja, wszystko albo
 * nic. Wysyłamy tylko to, co się zmieniło (`zmianyUkladu()`).
 */
export async function zapiszKolejnoscMeczow(turniejId: string, p: {
  mecze: readonly { id: string; numer: number; arenaId?: string; zaplanowanyAt: string }[];
  przerwy: readonly { id: string; odAt: string; doAt: string }[];
  powiadom?: boolean;
}): Promise<void> {
  const { error } = await supabase.rpc('zapisz_kolejnosc_meczow', {
    p_turniej: turniejId,
    p_mecze: p.mecze.map((m) => ({ id: m.id, numer: m.numer, arenaId: m.arenaId ?? null, zaplanowanyAt: m.zaplanowanyAt })),
    p_przerwy: p.przerwy.map((x) => ({ id: x.id, odAt: x.odAt, doAt: x.doAt })),
    p_powiadom: !!p.powiadom,
  });
  if (error) {
    throw new Error(error.code === 'PGRST202' ? 'Przestawianie meczów jeszcze nie działa na tej bazie (brak migracji 232).' : error.message);
  }
}
