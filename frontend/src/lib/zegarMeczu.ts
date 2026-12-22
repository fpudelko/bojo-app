// Zegar meczu turnieju sterowany przez prowadzącego (migracja 182):
// start, pauza, koniec 1. połowy, start 2. połowy, koniec meczu.
// Czyste funkcje: „teraz” z zewnątrz, zapis robi `updateMecz()`.
//
// Do 2026-11-22 zegar liczył od `rozpoczetyAt`, więc ruszał w chwili
// wejścia w tryb na żywo i nie dawał się zatrzymać (zgłoszenie właściciela).
import type { MeczFaza, TurniejMecz } from '@/types';

export type FazaZegara = 'czeka' | 'gra' | 'pauza' | 'przerwa';

type MeczZegar = { zegarOd?: string | null; zegarSekundy?: number; polowa?: TurniejMecz['polowa'] };

/**
 * czeka   — przed pierwszym gwizdkiem (0:00, 1. połowa),
 * gra     — zegar biegnie,
 * pauza   — zatrzymany w trakcie połowy,
 * przerwa — po końcu 1. połowy, przed startem 2.
 */
export function fazaZegara(m: MeczZegar): FazaZegara {
  if (m.zegarOd) return 'gra';
  const sek = m.zegarSekundy ?? 0;
  if ((m.polowa ?? 1) === 2 && sek === 0) return 'przerwa';
  return sek > 0 ? 'pauza' : 'czeka';
}

/** Sekundy gry w bieżącej połowie. */
export function sekundyPolowy(m: MeczZegar, teraz: Date): number {
  const zebrane = m.zegarSekundy ?? 0;
  if (!m.zegarOd) return zebrane;
  const od = new Date(m.zegarOd).getTime();
  return Number.isNaN(od) ? zebrane : zebrane + Math.max(0, Math.floor((teraz.getTime() - od) / 1000));
}

export function formatZegara(sekundy: number): string {
  return `${String(Math.floor(sekundy / 60)).padStart(2, '0')}:${String(sekundy % 60).padStart(2, '0')}`;
}

/** Mecz drabinki (ćwierćfinał, finał…), nie grupy ani ligi. Grupa finałowa
 *  gra jako `grupa`, więc liczy się do fazy grupowej. */
export function czyFazaPucharowa(faza: MeczFaza | undefined): boolean {
  return !!faza && faza !== 'grupa' && faza !== 'liga';
}

/**
 * Czas gry KONKRETNEGO meczu w minutach. Kolejność:
 *  1. własny czas meczu (`czas_gry_min`, migracja 201), np. tury po 11 i 12 min,
 *  2. czas fazy pucharowej z ustawień (`czas_meczu_puchar_min`, migracja 221),
 *     gdy mecz jest w drabince, np. grupy 11 min, puchar 12 min,
 *  3. czas meczu z turnieju.
 * Ta sama kolejność w automacie bazy (`czas_gry_meczu_min()`, 221). Każde
 * miejsce, które ma w ręku mecz, czyta czas stąd, a nie wprost z turnieju.
 */
export function czasGryMeczu(
  m: { czasGryMin?: number; faza?: MeczFaza },
  turniej: { czasMeczuMin: number; czasMeczuPucharMin?: number },
): number {
  if (m.czasGryMin && m.czasGryMin > 0) return m.czasGryMin;
  if (czyFazaPucharowa(m.faza) && turniej.czasMeczuPucharMin && turniej.czasMeczuPucharMin > 0) {
    return turniej.czasMeczuPucharMin;
  }
  return turniej.czasMeczuMin;
}

/** Minuta meczu do zdarzenia (gol, kartka): w 2. połowie dolicza długość 1. */
export function minutaMeczu(m: MeczZegar, teraz: Date, czasMeczuMin: number): number | undefined {
  if (fazaZegara(m) === 'czeka') return undefined;
  const minutaPolowy = Math.floor(sekundyPolowy(m, teraz) / 60);
  return (m.polowa ?? 1) === 2 ? Math.round(czasMeczuMin / 2) + minutaPolowy : minutaPolowy;
}

/**
 * MECZ BEZ POŁÓW (migracja 197, 2026-11-28, uwaga właściciela z turnieju:
 * „bez podziału na połowy i bardziej wyraźny zegar”). Na turnieju halowym
 * mecz trwa 10–15 minut i nikt nie robi przerwy w połowie, a „Koniec połowy”
 * był dodatkowym przyciskiem, który trzeba było pamiętać nacisnąć. Domyślnie
 * zegar liczy CAŁY mecz w jednym ciągu; podział włącza ustawienie turnieju
 * `meczWPolowach`.
 *
 * Mecz, który już ma 2. połowę w bazie (zaczęty przy włączonych połowach),
 * dalej pokazuje się z połowami: wyłączenie ustawienia w trakcie nie może
 * udawać, że druga połowa nie istnieje.
 */
export function zPolowami(m: MeczZegar, meczWPolowach: boolean): boolean {
  return meczWPolowach || (m.polowa ?? 1) === 2;
}

/** Ile sekund ma odcinek, który właśnie liczy zegar: połowa albo cały mecz. */
export function sekundyOdcinka(czasMeczuMin: number, polowy: boolean): number {
  return polowy ? (czasMeczuMin * 60) / 2 : czasMeczuMin * 60;
}

/** Czy minął regulaminowy czas połowy (połowa = czas meczu / 2), a w meczu
 *  bez połów: czas całego meczu. */
export function poCzasiePolowy(m: MeczZegar, teraz: Date, czasMeczuMin: number, meczWPolowach = true): boolean {
  return czasMeczuMin > 0 && sekundyPolowy(m, teraz) >= sekundyOdcinka(czasMeczuMin, zPolowami(m, meczWPolowach));
}

/** Podpis zegara do ekranów: „1. poł. 05:12”, „Przerwa”, „Pauza 05:12”,
 *  a w meczu bez połów samo „05:12”. */
export function opisZegara(m: MeczZegar, teraz: Date, meczWPolowach = true): string {
  const faza = fazaZegara(m);
  if (faza === 'przerwa') return 'Przerwa';
  if (faza === 'czeka') return 'Za chwilę start';
  const czas = formatZegara(sekundyPolowy(m, teraz));
  if (faza === 'pauza') return `Pauza ${czas}`;
  return zPolowami(m, meczWPolowach) ? `${m.polowa ?? 1}. poł. ${czas}` : czas;
}

// ── Zmiany stanu (to, co zapisuje `updateMecz`) ─────────────────────────────

export type ZmianaZegara = { zegarOd: string | null; zegarSekundy: number; polowa: 1 | 2 };

export function startZegara(m: MeczZegar, teraz: Date): ZmianaZegara {
  return { zegarOd: teraz.toISOString(), zegarSekundy: m.zegarSekundy ?? 0, polowa: (m.polowa ?? 1) as 1 | 2 };
}

export function pauzaZegara(m: MeczZegar, teraz: Date): ZmianaZegara {
  return { zegarOd: null, zegarSekundy: sekundyPolowy(m, teraz), polowa: (m.polowa ?? 1) as 1 | 2 };
}

/** Koniec 1. połowy: zegar staje i zeruje się na 2. połowę. */
export function koniecPolowy(): ZmianaZegara {
  return { zegarOd: null, zegarSekundy: 0, polowa: 2 };
}
