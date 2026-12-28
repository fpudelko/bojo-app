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

/** Kod potwierdzający numer (migracja `236`). Bez linku: wiadomość z kodem
 *  i linkiem wygląda jak próba wyłudzenia. */
export function trescKodu(kod: string): string | null {
  return /^[0-9]{6}$/.test(kod)
    ? `Twoj kod Bojo: ${kod}. Wazny 10 minut. Jesli to nie Ty, zignoruj te wiadomosc.`
    : null;
}

/** Treść żądania `POST /messages/sms`.
 *  `cid` = identyfikator wiersza `sms_kolejka`, żeby dało się go znaleźć w panelu
 *  bramki. Bramka przyjmuje najwyżej 32 znaki, a UUID ma 36, więc bez myślników. */
export function zadanieSms(id: string, numer: string, tresc: string, nadawca: string) {
  return {
    recipients: { nr: `+${numer}`, cid: id.replace(/-/g, '').slice(0, 32) },
    message: tresc,
    ...(nadawca !== '-' ? { sender: nadawca } : {}),
    type: 1, // SMS PRO: jedyny typ z własną nazwą nadawcy
    unicode: false,
  };
}

/** Odpowiedź SzybkiSMS (`POST /messages/sms`) → wynik do dziennika.
 *  HTTP 200 nie znaczy „przyjęte": odrzuconą wiadomość oddaje z kodem 200
 *  i `status_code: "REJECTED"`. Błędy żądania to RFC 9457 (`title`, `detail`). */
export function wynikSzybkiSms(http: number, json: unknown): { ok: boolean; id?: string; czesci: number; blad?: string } {
  const w = ((Array.isArray(json) ? json[0] : json) ?? {}) as Record<string, unknown>;
  const opis = [w.status_code, w.status_description, w.title, w.detail]
    .filter((x) => typeof x === 'string' && x).join(': ');
  const odrzucona = /REJECT|ERROR|FAIL/i.test(String(w.status_code ?? ''));
  if (http < 200 || http > 299 || w.id == null || odrzucona) {
    return { ok: false, czesci: 1, blad: `SzybkiSMS ${http} ${opis || 'nieoczekiwana odpowiedź'}`.slice(0, 300) };
  }
  return { ok: true, id: String(w.id), czesci: Math.max(1, Number(w.parts ?? 1) || 1) };
}

/** Odpowiedź `GET /account` → zdanie dla administratora. Bez loginu i nazwiska. */
export function opisKonta(http: number, json: unknown, nadawca: string): { opis?: string; blad?: string } {
  const k = (json ?? {}) as Record<string, unknown>;
  if (http === 401 || http === 403) return { blad: `SzybkiSMS odrzuca token GSMSERVICE_TOKEN (${http}).` };
  if (http !== 200) return { blad: `SzybkiSMS odpowiada błędem ${http}.` };
  const saldo = typeof k.credit === 'number' ? `${k.credit} ${typeof k.currency === 'string' ? k.currency : ''}`.trim() : null;
  return {
    opis: `Połączenie działa.${saldo ? ` Saldo: ${saldo}.` : ''} Nadawca: ${nadawca === '-' ? 'domyślny bramki' : nadawca}.`,
  };
}
