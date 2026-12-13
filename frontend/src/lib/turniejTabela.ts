// Tabela ligowa/grupowa — WYŁĄCZNIE czyste funkcje, zero widoku SQL. Liczona
// w przeglądarce z już pobranych meczów i drużyn, żeby nie omijać RLS drugą
// drogą do tych samych danych (widok SQL czytałby tabele wprost, z pominięciem
// polityk nałożonych na `turniej_mecze`/`turniej_druzyny`).
import { plural } from './plural';
import type { Turniej, TurniejDruzyna, TurniejGrupa, TurniejMecz, WierszTabeli } from '@/types';

export interface OpcjeTabeli {
  punktyZaWygrana: number;
  punktyZaRemis: number;
}

/**
 * Liczy tabelę z już rozegranych meczów. Wywołujący filtruje `mecze`/`druzyny`
 * do JEDNEJ grupy przed wywołaniem — funkcja sama nie zna pojęcia grupy, tylko
 * przetwarza to, co dostała (ten sam wzorzec co `meczeKazdyZKazdym()`
 * w `lib/turniejFormat.ts`, które też nie losuje, tylko układa przekazane dane).
 *
 * Remis liczy się wprost z `zwyciezca_id IS NULL` — nie z porównania wyniku —
 * bo tak samo liczy go `zakoncz_mecz()` (147): remis w fazie innej niż
 * grupa/liga jest niedozwolony (wymaga karnych), więc w tabeli grupowej/ligowej
 * ta rozbieżność nie ma prawa wystąpić, ale sprawdzenie po `zwyciezca_id`
 * zostaje poprawne także dla walkowerów (0:0, a mimo to jest zwycięzca).
 */
export function obliczTabele(
  mecze: readonly (Pick<TurniejMecz, 'status' | 'druzynaAId' | 'druzynaBId' | 'wynikA' | 'wynikB' | 'zwyciezcaId'>
    & Partial<Pick<TurniejMecz, 'sety'>>)[],
  druzyny: readonly { id: string; nazwa: string; grupaId?: string }[],
  opcje: OpcjeTabeli,
): WierszTabeli[] {
  const wiersze = new Map<string, WierszTabeli>();
  for (const d of druzyny) {
    wiersze.set(d.id, {
      druzynaId: d.id,
      nazwa: d.nazwa,
      grupaId: d.grupaId,
      mecze: 0, wygrane: 0, remisy: 0, przegrane: 0,
      bramkiZdobyte: 0, bramkiStracone: 0, roznica: 0,
      malePunktyZdobyte: 0, malePunktyStracone: 0, punkty: 0,
      rozstrzygnietyRecznie: false,
    });
  }

  const rozegrane = mecze.filter((m) => m.status === 'zakonczony' || m.status === 'walkower');
  for (const m of rozegrane) {
    if (!m.druzynaAId || !m.druzynaBId) continue;
    const a = wiersze.get(m.druzynaAId);
    const b = wiersze.get(m.druzynaBId);
    if (!a || !b) continue; // drużyna spoza przekazanej listy (np. inna grupa)

    a.mecze += 1;
    b.mecze += 1;
    a.bramkiZdobyte += m.wynikA;
    a.bramkiStracone += m.wynikB;
    b.bramkiZdobyte += m.wynikB;
    b.bramkiStracone += m.wynikA;
    // Małe punkty (siatkówka, 200): suma punktów w setach. Bez setów zero.
    const male = malePunkty(m.sety);
    a.malePunktyZdobyte += male.a;
    a.malePunktyStracone += male.b;
    b.malePunktyZdobyte += male.b;
    b.malePunktyStracone += male.a;

    if (m.zwyciezcaId === m.druzynaAId) {
      a.wygrane += 1;
      a.punkty += opcje.punktyZaWygrana;
      b.przegrane += 1;
    } else if (m.zwyciezcaId === m.druzynaBId) {
      b.wygrane += 1;
      b.punkty += opcje.punktyZaWygrana;
      a.przegrane += 1;
    } else {
      a.remisy += 1;
      b.remisy += 1;
      a.punkty += opcje.punktyZaRemis;
      b.punkty += opcje.punktyZaRemis;
    }
  }

  for (const w of Array.from(wiersze.values())) w.roznica = w.bramkiZdobyte - w.bramkiStracone;
  return Array.from(wiersze.values());
}

/** Suma punktów w setach każdej strony. `undefined`/pusta tablica → zera. */
export function malePunkty(sety: readonly { a: number; b: number; trwa?: boolean }[] | undefined | null): { a: number; b: number } {
  // Set w toku (`trwa`) nie liczy się do wyniku, więc i do małych punktów.
  return (sety ?? []).filter((s) => !s.trwa).reduce((acc, s) => ({ a: acc.a + (s.a || 0), b: acc.b + (s.b || 0) }), { a: 0, b: 0 });
}

const bilansMalych = (w: WierszTabeli) => w.malePunktyZdobyte - w.malePunktyStracone;

/**
 * Porządkuje tabelę: punkty → różnica bramek (w siatkówce: setów) → bramki
 * zdobyte → bilans małych punktów → nazwa
 * (deterministyczny tie-break, żeby kolejność nie skakała między odświeżeniami).
 *
 * `pozycjeReczne` to ucieczka organizatora od kryteriów, których ta funkcja
 * świadomie NIE liczy (mecze bezpośrednie, kartki) — `turniej_druzyny.pozycja_recznie`
 * wstawia drużynę na WSKAZANE miejsce, reszta układa się wokół niej w kolejności
 * liczonej. Bez tego jedyną drogą rozstrzygnięcia dogrywkowego byłoby ręczne
 * dopisanie punktów, co zafałszowałoby "bramki zdobyte"/"różnica" na resztę sezonu.
 */
export function posortujTabele(
  wiersze: readonly WierszTabeli[],
  pozycjeReczne: ReadonlyMap<string, number> = new Map(),
): WierszTabeli[] {
  const policzone = [...wiersze]
    .sort((a, b) => {
      if (b.punkty !== a.punkty) return b.punkty - a.punkty;
      if (b.roznica !== a.roznica) return b.roznica - a.roznica;
      if (b.bramkiZdobyte !== a.bramkiZdobyte) return b.bramkiZdobyte - a.bramkiZdobyte;
      // Małe punkty (200): przy dwóch setach mecz kończy się 2:0, 1:1 albo
      // 0:2, więc sety rzadko rozstrzygają, a dotąd decydował wtedy alfabet.
      // W sportach bez setów wszędzie zero, czyli bez zmian. Ta sama
      // kolejność co `kolejnosc_w_grupie()` w bazie.
      if (bilansMalych(b) !== bilansMalych(a)) return bilansMalych(b) - bilansMalych(a);
      return a.nazwa.localeCompare(b.nazwa, 'pl');
    })
    .map((w) => ({ ...w, rozstrzygnietyRecznie: false }));

  if (pozycjeReczne.size === 0) return policzone;

  const wynik: (WierszTabeli | undefined)[] = new Array(policzone.length).fill(undefined);
  const bezRecznej: WierszTabeli[] = [];
  for (const w of policzone) {
    const pozycja = pozycjeReczne.get(w.druzynaId);
    if (pozycja !== undefined && pozycja >= 1 && pozycja <= policzone.length && !wynik[pozycja - 1]) {
      wynik[pozycja - 1] = { ...w, rozstrzygnietyRecznie: true };
    } else {
      bezRecznej.push(w);
    }
  }
  let i = 0;
  return wynik.map((slot) => slot ?? bezRecznej[i++]);
}

/**
 * Podpis pod KOMPLETEM tabel grup — jeden na turniej, nie jeden na grupę.
 * Reguła awansu jest wspólna dla całego turnieju; powtórzona przy każdej
 * grupie czyta się jak osobna informacja właśnie o tej grupie.
 *
 * `null`, gdy podpis nie niósłby nic: nie ma grup (liga — jedna tabela, nie ma
 * dokąd awansować) albo z żadnej grupy nikt nie odpada, bo awansuje tylu, ilu
 * gra. `rozmiaryGrup` to liczba drużyn w kolejnych grupach.
 */
export function opisAwansu(
  rozmiaryGrup: readonly number[],
  awansujeZGrupy: number,
  dokad: 'puchar' | 'grupa_finalowa' = 'puchar',
): string | null {
  if (awansujeZGrupy < 1) return null;
  if (!rozmiaryGrup.some((n) => n > awansujeZGrupy)) return null;
  const miejsca = plural(awansujeZGrupy, 'miejsce', 'miejsca', 'miejsc');
  const awansuja = plural(awansujeZGrupy, 'awansuje', 'awansują', 'awansuje');
  const liczba = awansujeZGrupy === 1 ? 'Pierwsze' : `Pierwsze ${awansujeZGrupy}`;
  const cel = dokad === 'grupa_finalowa' ? 'do grupy finałowej' : 'do fazy pucharowej';
  return `${liczba} ${miejsca} w grupie ${awansuja} ${cel}`;
}

/**
 * Miejsca w posortowanej tabeli z remisami (2026-11-21). Drużyny z tą samą
 * liczbą punktów, różnicą i bramkami zdobytymi zajmują TO SAMO miejsce (ex
 * aequo): sortowanie po nazwie rozstrzygało je dotąd alfabetem, a podium
 * ogłaszało zwycięzcę, którego nikt nie wybrał. Wiersz z ręczną pozycją
 * (`rozstrzygnietyRecznie`) nigdy nie dzieli miejsca: organizator już wybrał.
 */
export function miejscaWTabeli(wiersze: readonly WierszTabeli[]): number[] {
  const miejsca: number[] = [];
  wiersze.forEach((w, i) => {
    const p = wiersze[i - 1];
    const remis = !!p && !w.rozstrzygnietyRecznie && !p.rozstrzygnietyRecznie
      && p.punkty === w.punkty && p.roznica === w.roznica && p.bramkiZdobyte === w.bramkiZdobyte
      && bilansMalych(p) === bilansMalych(w);
    miejsca.push(remis ? miejsca[i - 1] : i + 1);
  });
  return miejsca;
}

/** Czy w tabeli jest choć jedno miejsce dzielone. */
export function maRemisWTabeli(wiersze: readonly WierszTabeli[]): boolean {
  const m = miejscaWTabeli(wiersze);
  return m.some((x, i) => i > 0 && x === m[i - 1]);
}

/** Kolejność ustalona przez organizatora (179) na wierzchu kolejności
 *  liczonej: drużyny z listy pierwsze, w jej kolejności, oznaczone jako
 *  rozstrzygnięte ręcznie; reszta za nimi. Lustro `kolejnosc_w_grupie()`. */
export function zastosujKolejnoscReczna(
  wiersze: readonly WierszTabeli[],
  kolejnosc: readonly string[] | undefined,
): WierszTabeli[] {
  if (!kolejnosc || kolejnosc.length === 0) return [...wiersze];
  const poId = new Map(wiersze.map((w) => [w.druzynaId, w]));
  const reczne = kolejnosc.filter((id) => poId.has(id)).map((id) => ({ ...poId.get(id)!, rozstrzygnietyRecznie: true }));
  const wybrane = new Set(reczne.map((w) => w.druzynaId));
  return [...reczne, ...wiersze.filter((w) => !wybrane.has(w.druzynaId))];
}

/** Tabele wszystkich grup turnieju, posortowane jak na stronie turnieju:
 *  liczone, potem `pozycja_recznie` (tylko pierwotna grupa drużyny), na końcu
 *  kolejność organizatora (179). Jedno miejsce dla strony i panelu. */
export function tabeleGrupTurnieju(
  grupy: readonly TurniejGrupa[],
  druzyny: readonly TurniejDruzyna[],
  mecze: readonly TurniejMecz[],
  opcje: { punktyZaWygrana: number; punktyZaRemis: number },
): { grupa: TurniejGrupa; wiersze: WierszTabeli[] }[] {
  const meczeGrupowe = mecze.filter((m) => m.faza === 'grupa' || m.faza === 'liga');
  const pozycjeReczne = new Map(
    druzyny.filter((d) => d.pozycjaRecznie !== undefined).map((d) => [d.id, d.pozycjaRecznie!]),
  );
  return grupy.map((g) => ({
    grupa: g,
    wiersze: zastosujKolejnoscReczna(posortujTabele(
      obliczTabele(
        meczeGrupowe.filter((m) => m.grupaId === g.id),
        g.finalowa
          ? druzyny.filter((d) => meczeGrupowe.some(
              (m) => m.grupaId === g.id && (m.druzynaAId === d.id || m.druzynaBId === d.id)))
          : druzyny.filter((d) => d.grupaId === g.id),
        opcje,
      ),
      g.finalowa ? new Map() : pozycjeReczne,
    ), g.kolejnoscReczna),
  }));
}

/**
 * Tabele turnieju do pokazania: tabele grup (`tabeleGrupTurnieju()`) albo,
 * bez grup, jedna tabela ligi. Wspólne dla strony turnieju, panelu
 * organizatora na komputerze i ekranu na halę (2026-11-21): trzy kopie tego
 * liczenia rozjechałyby się przy pierwszej zmianie reguł (remisy, kolejność
 * organizatora z 179).
 */
export function tabeleTurnieju(
  turniej: Pick<Turniej, 'format' | 'punktyZaWygrana' | 'punktyZaRemis'>,
  grupy: readonly TurniejGrupa[],
  mecze: readonly TurniejMecz[],
  druzyny: readonly TurniejDruzyna[],
): { grupa?: TurniejGrupa; wiersze: WierszTabeli[] }[] {
  const opcje = { punktyZaWygrana: turniej.punktyZaWygrana, punktyZaRemis: turniej.punktyZaRemis };
  if (grupy.length > 0) return tabeleGrupTurnieju(grupy, druzyny, mecze, opcje);
  const meczeGrupowe = mecze.filter((m) => m.faza === 'grupa' || m.faza === 'liga');
  if (meczeGrupowe.length === 0 && turniej.format !== 'liga') return [];
  const pozycjeReczne = new Map(
    druzyny.filter((d) => d.pozycjaRecznie !== undefined).map((d) => [d.id, d.pozycjaRecznie!]),
  );
  return [{ grupa: undefined, wiersze: posortujTabele(obliczTabele(meczeGrupowe, druzyny, opcje), pozycjeReczne) }];
}

/**
 * CZYSTA. Stabilnie przesuwa na początek to, co dotyczy mnie (2026-11-28,
 * prośba właściciela): moja drużyna pierwsza w swojej grupie na liście
 * drużyn, moja grupa pierwsza wśród grup. Reszta zostaje w swojej kolejności.
 * W tabelach przesuwamy wyłącznie GRUPY, nigdy wiersze: kolejność wierszy to
 * miejsca w tabeli.
 */
export function najpierwMoje<T>(lista: readonly T[], czyMoje: (x: T) => boolean): T[] {
  return [...lista.filter(czyMoje), ...lista.filter((x) => !czyMoje(x))];
}

/** Wynik jednego meczu z perspektywy drużyny: wygrana, remis, porażka. */
export type WynikFormy = 'W' | 'R' | 'P';

/**
 * FORMA DRUŻYNY — ostatnie mecze jako W/R/P, jak na Flashscore (prośba
 * właściciela 2026-12-13: „żeby łatwo widzieć formę").
 *
 * Liczy wyłącznie rozegrane (`zakonczony`, `walkower`), z CAŁEGO turnieju —
 * także drabinki, bo forma to forma, nie tabela grupy. Rozstrzyga ta sama
 * kolumna co tabela (`zwyciezcaId`; brak = remis), więc mecz pucharowy
 * wygrany w karnych jest wygraną, a walkower 0:0 ma zwycięzcę.
 *
 * Kolejność od NAJSTARSZEGO do najnowszego (najnowszy po prawej, jak w
 * serwisach wynikowych). Czas: `zakonczonyAt`, potem `zaplanowanyAt`,
 * na końcu `numer`, żeby mecze bez godzin nie skakały między odświeżeniami.
 */
export function formaDruzyn(
  mecze: readonly Pick<TurniejMecz, 'status' | 'druzynaAId' | 'druzynaBId' | 'zwyciezcaId' | 'numer' | 'zakonczonyAt' | 'zaplanowanyAt'>[],
  ileOstatnich = 5,
): Map<string, WynikFormy[]> {
  const klucz = (m: (typeof mecze)[number]) => m.zakonczonyAt ?? m.zaplanowanyAt ?? '';
  const rozegrane = mecze
    .filter((m) => (m.status === 'zakonczony' || m.status === 'walkower') && m.druzynaAId && m.druzynaBId)
    .sort((a, b) => klucz(a).localeCompare(klucz(b)) || a.numer - b.numer);
  const forma = new Map<string, WynikFormy[]>();
  const dopisz = (id: string, w: WynikFormy) => {
    const lista = forma.get(id) ?? [];
    lista.push(w);
    forma.set(id, lista);
  };
  for (const m of rozegrane) {
    const a = m.druzynaAId!;
    const b = m.druzynaBId!;
    if (m.zwyciezcaId === a) { dopisz(a, 'W'); dopisz(b, 'P'); }
    else if (m.zwyciezcaId === b) { dopisz(a, 'P'); dopisz(b, 'W'); }
    else { dopisz(a, 'R'); dopisz(b, 'R'); }
  }
  forma.forEach((lista, id) => forma.set(id, lista.slice(-ileOstatnich)));
  return forma;
}
