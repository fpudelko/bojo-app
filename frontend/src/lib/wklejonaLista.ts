/**
 * „WKLEJ LISTĘ” (2026-12-23): organizator ma drużyny w wiadomości, notatniku
 * albo Excelu, a kapitan skład na WhatsAppie. Wpisywanie po jednej nazwie było
 * najdłuższą czynnością przy przygotowaniu turnieju.
 *
 * Jeden wpis na linię. Numeracja i punktory z przodu („1. ”, „2) ”, „- ”)
 * odpadają, bo tak wyglądają listy z czatu. Liczba bez kropki zostaje:
 * „1 FC Katowice” i „11 Muszkieterów” to nazwy, nie numery.
 */
export interface WynikListy {
  /** Do dodania, w kolejności z listy. */
  nowe: string[];
  /** Pominięte: są już na liście w aplikacji albo powtórzyły się we wklejonym tekście. */
  powtorzone: string[];
  zaKrotkie: string[];
  zaDlugie: string[];
  /** Ponad limit miejsc. */
  ponadLimit: string[];
}

const klucz = (s: string) => s.trim().toLocaleLowerCase('pl').replace(/\s+/g, ' ');

export function rozbijListe(
  tekst: string,
  o: { istniejace: readonly string[]; maxZnakow: number; minZnakow?: number; wolnychMiejsc?: number },
): WynikListy {
  const w: WynikListy = { nowe: [], powtorzone: [], zaKrotkie: [], zaDlugie: [], ponadLimit: [] };
  const zajete = new Set(o.istniejace.map(klucz));
  for (const linia of tekst.split(/\r?\n/)) {
    const nazwa = linia
      .replace(/^\s*(?:\d{1,3}\s*[.)]\s+|\d{1,3}[.)](?=[^\s\d])|[-–•*]\s*)/, '')
      .replace(/[\t ]+/g, ' ')
      .replace(/[,;]+$/, '')
      .trim();
    if (!nazwa) continue;
    if (nazwa.length < (o.minZnakow ?? 2)) w.zaKrotkie.push(nazwa);
    else if (nazwa.length > o.maxZnakow) w.zaDlugie.push(nazwa);
    else if (zajete.has(klucz(nazwa))) w.powtorzone.push(nazwa);
    else if (o.wolnychMiejsc !== undefined && w.nowe.length >= o.wolnychMiejsc) w.ponadLimit.push(nazwa);
    else { w.nowe.push(nazwa); zajete.add(klucz(nazwa)); }
  }
  return w;
}
