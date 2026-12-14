/**
 * Podium turnieju — kto wygrał, kto był drugi, kto trzeci.
 *
 * DLACZEGO OSOBNO. Turniej nie miał dotąd końca, tylko wygasanie: po ostatnim
 * meczu status zmieniał się na `zakonczony` i strona pokazywała tabelę. A to
 * jest moment o największym zasięgu w całym module — wszyscy uczestnicy patrzą
 * w telefon w tej samej minucie, i to jedyny moment, w którym wynik sam prosi
 * się o udostępnienie.
 *
 * MIEJSCE JEST LICZONE, NIE ZAPISYWANE. Kusi, żeby dopisać kolumnę
 * `turniej_druzyny.miejsce` — i byłoby to drugą prawdą o tym, kto wygrał.
 * Przy pierwszej korekcie wyniku (a te się zdarzają: `wynik_recznie`
 * istnieje właśnie dlatego) tabela mówiłaby jedno, a podium drugie.
 */

import type { MeczFaza, TurniejGrupa, TurniejMecz, WierszTabeli } from '@/types';
import { miejscaWTabeli } from './turniejTabela';
import { miejscaGrupy } from './turniejEtykiety';

export interface MiejsceNaPodium {
  miejsce: 1 | 2 | 3;
  druzynaId: string;
  nazwa: string;
  /** Miejsce dzielone z inną drużyną (remis w tabeli, 2026-11-21). */
  exAequo?: boolean;
}

const MEDALE: Record<1 | 2 | 3, string> = { 1: '🥇', 2: '🥈', 3: '🥉' };

/** Awaryjna nazwa, gdy mapa nie zna drużyny z meczu. W praktyce nie powinna się
 *  pokazać (nazwy i mecze pochodzą z tego samego pobrania), ale puste miejsce
 *  na podium czyta się jak błąd renderowania. */
const BEZ_NAZWY = 'Drużyna';

export function medal(miejsce: 1 | 2 | 3): string {
  return MEDALE[miejsce];
}

/**
 * Podium z fazy pucharowej: finał daje pierwsze i drugie miejsce, mecz o 3.
 * miejsce — trzecie.
 *
 * Gdy meczu o 3. miejsce nie było (domyślnie go nie ma), TRZECIEGO MIEJSCA NIE
 * WYMYŚLAMY. Dwaj przegrani półfinaliści są formalnie równi, a wskazanie
 * jednego z nich „bo miał lepszy bilans" byłoby rozstrzygnięciem, którego
 * organizator nie podjął.
 */
function podiumZDrabinki(
  mecze: readonly TurniejMecz[],
  nazwy: ReadonlyMap<string, string>,
): MiejsceNaPodium[] {
  const rozstrzygniety = (m: TurniejMecz) => m.status === 'zakonczony' || m.status === 'walkower';
  const znajdz = (faza: MeczFaza) => mecze.find((m) => m.faza === faza && rozstrzygniety(m));

  const final = znajdz('final');
  if (!final?.zwyciezcaId) return [];

  const przegranyFinalu = final.druzynaAId === final.zwyciezcaId ? final.druzynaBId : final.druzynaAId;
  const podium: MiejsceNaPodium[] = [
    { miejsce: 1, druzynaId: final.zwyciezcaId, nazwa: nazwy.get(final.zwyciezcaId) ?? BEZ_NAZWY },
  ];
  if (przegranyFinalu) {
    podium.push({ miejsce: 2, druzynaId: przegranyFinalu, nazwa: nazwy.get(przegranyFinalu) ?? BEZ_NAZWY });
  }

  const oTrzecie = znajdz('o_3_miejsce');
  if (oTrzecie?.zwyciezcaId) {
    podium.push({ miejsce: 3, druzynaId: oTrzecie.zwyciezcaId, nazwa: nazwy.get(oTrzecie.zwyciezcaId) ?? BEZ_NAZWY });
  }
  return podium;
}

/** Podium z tabeli — dla ligi i dla turnieju, który nie doszedł do drabinki.
 *  Remis w tabeli daje miejsce ex aequo (`miejscaWTabeli()`): trzy drużyny
 *  z tym samym bilansem to trzy złote medale, nie złoto dla pierwszej
 *  alfabetycznie. Organizator rozstrzyga ręczną pozycją w panelu. */
function podiumZTabeli(tabela: readonly WierszTabeli[]): MiejsceNaPodium[] {
  const miejsca = miejscaWTabeli(tabela);
  return tabela
    .map((w, i) => ({
      miejsce: miejsca[i] as 1 | 2 | 3,
      druzynaId: w.druzynaId,
      nazwa: w.nazwa,
      exAequo: miejsca.filter((m) => m === miejsca[i]).length > 1,
    }))
    .filter((m) => m.miejsce <= 3);
}

/**
 * Podium turnieju. Drabinka bije tabelę: gdy finał został rozegrany, to on
 * rozstrzyga, choćby tabela grupowa mówiła co innego (a mówi — mistrz potrafi
 * wyjść z grupy z drugiego miejsca).
 *
 * `tabelaLigi` ma sens wyłącznie dla turnieju bez fazy pucharowej: tabela
 * GRUPY nie jest klasyfikacją całego turnieju i nie wolno jej tak użyć.
 */
export function podiumTurnieju(
  mecze: readonly TurniejMecz[],
  nazwy: ReadonlyMap<string, string>,
  tabelaLigi?: readonly WierszTabeli[],
): MiejsceNaPodium[] {
  const zDrabinki = podiumZDrabinki(mecze, nazwy);
  if (zDrabinki.length > 0) return zDrabinki;
  if (tabelaLigi && tabelaLigi.length > 0) return podiumZTabeli(tabelaLigi);
  return [];
}

/**
 * Tabela, z której turniej `grupy_finalowa` bierze podium: grupa „o miejsca
 * 1-…” (`miejscaGrupy()`), a bez niej pierwsza grupa finałowa w kolejności
 * nazw. NIE pierwsza na liście strony: ta stawia grupę MOJEJ drużyny na górze,
 * więc kibic drużyny z grupy „5-8” dostałby podium z tabeli o miejsca 5-8.
 */
export function tabelaPodiumGrupFinalowych(
  tabele: readonly { grupa?: Pick<TurniejGrupa, 'nazwa' | 'finalowa'>; wiersze: WierszTabeli[] }[],
): WierszTabeli[] | undefined {
  const finalowe = tabele
    .filter((t) => t.grupa?.finalowa)
    .sort((a, b) => a.grupa!.nazwa.localeCompare(b.grupa!.nazwa, 'pl'));
  const oMiejsca = finalowe.find((t) => miejscaGrupy(t.grupa!.nazwa)?.od === 1);
  return (oMiejsca ?? finalowe[0])?.wiersze;
}

/** Zawodnik wyróżniony w podsumowaniu: imię i drużyna. */
export interface Wyroznienie {
  imie: string;
  druzyna?: string;
}

/** „Michał Jaśkowiak (Emar Instalacje)”: drużyna w nawiasie, gdy jest znana
 *  (prośba z 2026-11-30: samo imię nie mówiło, z której drużyny jest król
 *  strzelców). */
export function imieZDruzyna(w: Wyroznienie): string {
  return w.druzyna ? `${w.imie} (${w.druzyna})` : w.imie;
}

/** Król strzelców w podsumowaniu (213): jeden zawodnik (jedyny lider albo
 *  wskazany przez organizatora przy remisie, z opcjonalnym dopiskiem) albo
 *  kilku ex aequo, gdy remisu nikt nie rozstrzygnął. */
export interface KrolStrzelcowPodium {
  krolowie: Wyroznienie[];
  gole: number;
  uzasadnienie?: string;
}

/** „👟 Król strzelców: …” — ta sama linijka na podium i w tekście do udostępnienia. */
export function liniaKrolaStrzelcow(k: KrolStrzelcowPodium): string | undefined {
  if (k.gole <= 0 || k.krolowie.length === 0) return undefined;
  const imiona = k.krolowie.map(imieZDruzyna).join(', ');
  return k.krolowie.length > 1
    ? `👟 Królowie strzelców (ex aequo): ${imiona} · ${k.gole}`
    : `👟 Król strzelców: ${imiona} · ${k.gole}`;
}

/** Tekst do udostępnienia wyniku — czysta funkcja, testowalna bez renderowania,
 *  wzorem `tekstUdostepnieniaTurnieju()`. */
export function tekstPodium(
  nazwaTurnieju: string,
  podium: readonly MiejsceNaPodium[],
  link: string,
  krolStrzelcow?: KrolStrzelcowPodium,
  wyroznienia: { najlepszyGracz?: Wyroznienie; najlepszyBramkarz?: Wyroznienie } = {},
): string {
  const linie = [`🏆 Wyniki: ${nazwaTurnieju}`, ''];
  for (const m of podium) linie.push(`${medal(m.miejsce)} ${m.nazwa}${m.exAequo ? ' (ex aequo)' : ''}`);
  const nagrody: string[] = [];
  const krol = krolStrzelcow && liniaKrolaStrzelcow(krolStrzelcow);
  if (krol) nagrody.push(krolStrzelcow?.uzasadnienie ? `${krol} (${krolStrzelcow.uzasadnienie})` : krol);
  if (wyroznienia.najlepszyGracz) nagrody.push(`⭐ Najlepszy gracz: ${imieZDruzyna(wyroznienia.najlepszyGracz)}`);
  if (wyroznienia.najlepszyBramkarz) nagrody.push(`🧤 Najlepszy bramkarz: ${imieZDruzyna(wyroznienia.najlepszyBramkarz)}`);
  if (nagrody.length > 0) linie.push('', ...nagrody);
  linie.push('', link);
  return linie.join('\n');
}
