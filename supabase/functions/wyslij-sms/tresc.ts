/**
 * Treść SMS-ów Bojo. Plik CZYSTY (bez `Deno`, bez sieci), więc testuje go
 * Vitest: `frontend/src/__tests__/trescSms.test.ts`.
 *
 * DWIE TWARDE REGUŁY, obie o pieniądzach:
 *   1. wyłącznie ASCII — jedna litera „ł" przełącza SMS na kodowanie, w którym
 *      część ma 70 znaków zamiast 160, czyli podwaja koszt,
 *   2. zawsze JEDNA część. Gdy się nie mieści, skracamy miejsce, potem tytuł;
 *      linku nigdy, bo na nazwę „Bojo" nie da się odpisać i link jest jedyną
 *      drogą do reakcji.
 *
 * Tytuł i miejsce pisze użytkownik, a wiadomość idzie na numer, który mógł
 * wpisać obcy. Dlatego wycinamy z nich adresy stron.
 */

export const LIMIT = 160;

export type Powod = 'odwolanie' | 'przywrocenie' | 'zmiana' | 'oferta';

export interface DaneSms {
  id: string;
  numer: string;
  powod: Powod;
  tytul: string;
  data: string;
  godzina: string;
  miejsce?: string | null;
  oferta_do?: string | null;
  /** Pierwszy SMS do osoby, której numer wpisał organizator. */
  od_organizatora?: boolean;
  token: string;
}

export function doAscii(tekst: string): string {
  return tekst
    .replace(/ł/g, 'l').replace(/Ł/g, 'L')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[„”“"]/g, '').replace(/[’‘`]/g, "'").replace(/[–—]/g, '-')
    // Zostają znaki, które w alfabecie SMS liczą się pojedynczo.
    .replace(/[^A-Za-z0-9 .,:;/()!?+&'%-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function odUzytkownika(tekst: string | null | undefined, maks: number): string {
  const bez = doAscii(
    (tekst ?? '')
      .replace(/https?:\/\/\S+/gi, ' ')
      .replace(/[^\s.,;()]+(?:\.[^\s.,;()]+)*\.[a-z]{2,}(?:\/\S*)?/gi, ' '),
  );
  return bez.length <= maks ? bez : bez.slice(0, maks).trim();
}

export function trescSms(d: DaneSms, strona = 'bojo.pl'): string | null {
  const link = `${strona}/gracz/przejmij/${d.token}`;
  const kiedy = `${d.data} ${d.godzina}`;

  const zloz = (tytul: string, miejsce: string, zrodlo: string): string | null => {
    const gdzie = miejsce ? `, ${miejsce}` : '';
    const mecz = tytul || 'Mecz';
    const koniec = `${zrodlo}${link}`;
    switch (d.powod) {
      case 'odwolanie': return `Bojo: mecz ODWOLANY. ${mecz}, ${kiedy}. ${koniec}`;
      case 'przywrocenie': return `Bojo: mecz jednak SIE ODBEDZIE. ${mecz}, ${kiedy}${gdzie}. ${koniec}`;
      case 'zmiana': return `Bojo: ZMIANA. ${mecz}: teraz ${kiedy}${gdzie}. ${koniec}`;
      case 'oferta': return `Bojo: zwolnilo sie miejsce, ${mecz} ${kiedy}. ${zrodlo}${d.oferta_do ? `Potwierdz do ${d.oferta_do}:` : 'Potwierdz:'} ${link}`;
      default: return null;
    }
  };

  const zrodlo = d.od_organizatora ? 'Numer od organizatora. ' : '';
  // Od najpełniejszej wersji do najkrótszej; pierwsza, która się mieści, wygrywa.
  for (const [t, m] of [[30, 30], [30, 18], [20, 18], [20, 0], [12, 0], [0, 0]]) {
    const sms = zloz(odUzytkownika(d.tytul, t), odUzytkownika(d.miejsce, m), zrodlo);
    if (sms === null) return null;
    if (sms.length <= LIMIT) return sms;
  }
  return null;
}

/** Odpowiedź SMSAPI (`format=json`, `details=1`) → wynik do dziennika.
 *  Błąd potrafi przyjść z kodem HTTP 200, więc o wyniku decyduje treść. */
export function wynikSmsapi(json: unknown): { ok: boolean; id?: string; czesci: number; blad?: string } {
  const j = (json ?? {}) as Record<string, unknown>;
  if (j.error) return { ok: false, czesci: 1, blad: `SMSAPI ${j.error}: ${j.message ?? ''}`.trim() };
  const w = (Array.isArray(j.list) ? j.list[0] : undefined) as Record<string, unknown> | undefined;
  if (!w) return { ok: false, czesci: 1, blad: 'SMSAPI: nieoczekiwana odpowiedź' };
  if (w.error) return { ok: false, czesci: 1, blad: `SMSAPI ${w.error}` };
  return { ok: true, id: w.id == null ? undefined : String(w.id), czesci: Math.max(1, Number(j.parts ?? w.parts ?? 1) || 1) };
}
