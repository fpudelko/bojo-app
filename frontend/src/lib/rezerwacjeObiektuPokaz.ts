// Demo venue for sales talks: the same panel on made-up data kept in memory.
// Nothing is saved; a reload brings the starting state back.
import {
  KOMUNIKAT_ZAJETE, cenaTerminu, dodajDni, dzienTygodnia, koliduje, poczatekTygodnia, zajmujeTermin,
  type NowaRezerwacja, type PanelObiektuDane, type PozycjaCennika, type RezerwacjaObiektu, type ZrodloGrafiku,
} from './rezerwacjeObiektu';
import type { ZrodloRezerwacji } from './rezerwacjaGracza';

const HALA = 'hala', B1 = 'b1', B2 = 'b2';
const STAWKI: [number[], string, string, number][] = [
  [[1, 2, 3, 4, 5], '14:00', '17:00', 16000],
  [[1, 2, 3, 4, 5], '17:00', '23:00', 24000],
  [[6, 7], '10:00', '20:00', 20000],
];
const cennikBoiska = (boiskoId: string, mnoznik: number): PozycjaCennika[] =>
  STAWKI.flatMap(([dni, od, d, cena]) => dni.map((dzien) => ({ boiskoId, dzien, od, do: d, cenaGrosze: cena * mnoznik })));

type Wzor = [dzien: number, boisko: string, od: string, d: string, nazwa: string, typ?: 'mecz' | 'prosba' | 'blokada' | 'raz', dodatki?: Partial<RezerwacjaObiektu>];
// Without a type = a weekly regular.
const TYDZIEN: Wzor[] = [
  [1, HALA, '16:00', '17:30', 'Akademia U10'], [1, HALA, '18:00', '19:00', 'Siatkówka firmowa'], [1, HALA, '20:00', '21:30', 'Marcin W.', 'mecz'],
  [1, B1, '18:00', '19:30', 'Oldboje Łąkowa'], [1, B1, '20:00', '21:00', 'Kuba R.', 'mecz'], [1, B2, '19:00', '20:00', 'Pan Tomek', 'raz'],
  [2, HALA, '17:00', '18:00', 'Badminton', undefined, { czesc: 1 }], [2, HALA, '17:00', '18:00', 'Tenis stołowy', undefined, { czesc: 2 }],
  [2, HALA, '19:00', '20:30', 'Futsal Liga', undefined], [2, B1, '17:00', '18:30', 'Akademia U12'], [2, B1, '20:00', '21:30', 'Monika S.', 'mecz'], [2, B2, '18:00', '19:00', 'Ekipa z biura', 'raz'],
  [3, HALA, '16:00', '17:30', 'Akademia U10'], [3, HALA, '18:00', '20:00', 'Koszykówka amatorska'], [3, HALA, '20:30', '22:00', 'Piotr Z.', 'mecz'],
  [3, B1, '18:00', '19:00', 'Pani Ania', 'raz'], [3, B1, '19:30', '21:00', 'Oldboje Łąkowa'], [3, B2, '14:00', '17:00', 'Naprawa oświetlenia', 'blokada'], [3, B2, '20:00', '21:00', 'Darek P.', 'prosba'],
  [4, HALA, '16:00', '17:30', 'Akademia U10'], [4, HALA, '18:00', '19:00', 'Siatkówka firmowa'], [4, HALA, '20:00', '21:00', 'Ola K.', 'prosba'], [4, HALA, '21:00', '22:30', 'Marcin W.', 'mecz'],
  [4, B1, '17:00', '18:00', 'Pan Tomek', 'raz'], [4, B1, '18:00', '19:30', 'Kuba R.', 'mecz'], [4, B1, '20:00', '21:00', 'Monika S.', 'mecz'],
  [4, B2, '16:00', '17:00', 'Szkoła nr 12'], [4, B2, '18:00', '19:00', 'Oldboje Łąkowa'], [4, B2, '19:00', '20:30', 'Bartek L.', 'prosba'],
  [5, HALA, '17:00', '19:00', 'Turniej firmowy', 'raz'], [5, HALA, '19:30', '21:00', 'Piątkowa ekipa'], [5, B1, '18:00', '19:30', 'Piątkowi', 'mecz'], [5, B1, '20:00', '21:30', 'Adam N.', 'raz'], [5, B2, '18:00', '19:00', 'Akademia U12'],
  [6, HALA, '10:00', '12:00', 'Akademia, mecze'], [6, HALA, '13:00', '16:00', 'Urodziny Zosi', 'raz'], [6, B1, '10:00', '11:30', 'Sobotnia gierka', 'mecz'], [6, B1, '16:00', '17:30', 'Paweł D.', 'raz'], [6, B2, '11:00', '12:00', 'Kasia M.', 'mecz'],
  [7, HALA, '10:00', '12:00', 'Joga', undefined, { czesc: 1 }], [7, B1, '17:00', '18:30', 'Niedzielni', undefined], [7, B1, '19:00', '20:00', 'Ewa T.', 'mecz'],
];

export function zrodloPokazowe(dzis: string): ZrodloGrafiku & { gracz: ZrodloRezerwacji } {
  let dane: PanelObiektuDane = {
    id: 'pokaz', nazwa: 'Hala Łąkowa', adres: 'ul. Łąkowa 5, obiekt pokazowy',
    ustawienia: { wymagaTelefonu: true, wymagaEmail: true, wymagaKonta: false, autoPotwierdzanie: false },
    boiska: [{ id: HALA, nazwa: 'Hala', czesci: 2 }, { id: B1, nazwa: 'Boisko 1', czesci: 1 }, { id: B2, nazwa: 'Boisko 2', czesci: 1 }],
    cennik: [...cennikBoiska(HALA, 1), ...cennikBoiska(B1, 0.75), ...cennikBoiska(B2, 0.75)],
  };
  let nr = 0;
  let lista: RezerwacjaObiektu[] = [];
  const pusta = { czesc: null, seriaId: null, telefon: null, email: null, notatka: null, eventId: null, oplacona: false, waznaDo: null };
  for (let t = -4; t <= 8; t++) {
    const pon = dodajDni(poczatekTygodnia(dzis), t * 7);
    TYDZIEN.forEach(([dzien, boiskoId, od, d, nazwa, typ, dodatki], i) => {
      const data = dodajDni(pon, dzien - 1);
      // Further weeks hold mostly regulars, and requests only wait in the
      // future: an old unanswered request would look like neglect.
      if (typ === 'prosba' ? (data < dzis || data > dodajDni(dzis, 6)) : typ && t !== 0 && (i + t + 40) % 3 === 0) return;
      const cena = typ === 'blokada' ? 0 : (cenaTerminu(dane.cennik, boiskoId, data, od, d) ?? 0) / (dodatki?.czesc ? 2 : 1);
      lista.push({
        ...pusta, id: `p${nr++}`, boiskoId, data, od, do: d, nazwa,
        rodzaj: typ === 'blokada' ? 'blokada' : 'rezerwacja', status: typ === 'prosba' ? 'prosba' : 'potwierdzona',
        seriaId: typ ? null : `s-${nazwa}-${i}`, eventId: typ === 'mecz' ? `m${nr}` : null, cenaGrosze: cena,
        telefon: typ === 'blokada' ? null : `600 555 ${String(100 + i)}`,
        email: typ === 'prosba' || typ === 'mecz' ? 'ekipa@example.com' : null,
        notatka: typ === 'prosba' ? 'Gramy w 12 osób, pierwszy raz u Państwa.' : null,
        oplacona: typ !== 'blokada' && typ !== 'prosba' && (data < dzis || i % 3 === 0),
        ...dodatki,
      });
    });
  }
  const wolne = (n: Parameters<typeof koliduje>[0], bez?: string) =>
    !lista.some((r) => r.id !== bez && zajmujeTermin(r) && koliduje(r, n));

  return {
    gracz: {
      wczytaj: async () => ({
        ...dane, telefon: '600 555 000',
        zajete: lista.filter(zajmujeTermin).map(({ boiskoId, data, od, do: d, czesc }) => ({ boiskoId, data, od, do: d, czesc })),
      }),
      async popros(p) {
        if (!wolne(p)) throw new Error('Ten termin ktoś właśnie zajął. Wybierz inny.');
        const boisko = dane.boiska.find((b) => b.id === p.boiskoId);
        const status = dane.ustawienia.autoPotwierdzanie ? 'potwierdzona' as const : 'prosba' as const;
        lista = lista.concat({
          ...pusta, id: `p${nr++}`, boiskoId: p.boiskoId, data: p.data, od: p.od, do: p.do, czesc: p.czesc, rodzaj: 'rezerwacja', status,
          nazwa: p.nazwa.trim(), telefon: p.telefon || null, email: p.email || null, notatka: p.notatka || null,
          cenaGrosze: cenaTerminu(dane.cennik, p.boiskoId, p.data, p.od, p.do, p.czesc ? boisko?.czesci : 1) ?? 0,
          waznaDo: status === 'prosba' ? new Date(Date.now() + 48 * 3600_000).toISOString() : null,
        });
        return { status };
      },
    },
    wczytaj: async () => dane,
    rezerwacje: async (od, d) => lista.filter((r) => zajmujeTermin(r) && r.data >= od && r.data <= d)
      .sort((a, b) => (a.data + a.od).localeCompare(b.data + b.od)),
    async dodaj(n: NowaRezerwacja, pomin) {
      const dni = [n.data];
      if (n.coIleDni && n.doDnia) for (let x = dodajDni(n.data, n.coIleDni); x <= n.doDnia; x = dodajDni(x, n.coIleDni)) dni.push(x);
      const zajete = dni.filter((data) => !wolne({ ...n, data }));
      if (zajete.length && !pomin) return { dodane: 0, zajete };
      const nowe = dni.filter((x) => !zajete.includes(x));
      const seria = n.coIleDni ? `s${nr++}` : null;
      lista = lista.concat(nowe.map((data) => ({
        ...pusta, id: `p${nr++}`, boiskoId: n.boiskoId, data, od: n.od, do: n.do, czesc: n.czesc, rodzaj: n.rodzaj, status: 'potwierdzona' as const,
        seriaId: seria, nazwa: n.nazwa.trim(), telefon: n.telefon || null, email: n.email || null, notatka: n.notatka || null,
        cenaGrosze: n.rodzaj === 'blokada' ? 0 : n.cenaGrosze ?? cenaTerminu(dane.cennik, n.boiskoId, data, n.od, n.do) ?? 0,
      })));
      return { dodane: nowe.length, zajete };
    },
    async zmien(id, z) {
      const stara = lista.find((r) => r.id === id);
      if (!stara) throw new Error('Nie ma takiej rezerwacji.');
      const nowa = { ...stara, ...z };
      if (zajmujeTermin(nowa) && !wolne(nowa, id)) throw new Error(KOMUNIKAT_ZAJETE);
      lista = lista.map((r) => (r.id === id ? nowa : r));
    },
    async odwolajNastepne(r) {
      lista = lista.map((x) => (x.seriaId === r.seriaId && x.data >= r.data ? { ...x, status: 'odwolana' as const } : x));
    },
    async zapiszCennik(ids, pozycje) {
      dane = { ...dane, cennik: [...dane.cennik.filter((p) => !ids.includes(p.boiskoId)), ...ids.flatMap((boiskoId) => pozycje.map((p) => ({ ...p, boiskoId })))] };
    },
    async zapiszUstawienia(u) { dane = { ...dane, ustawienia: u }; },
    async dodajBoisko(nazwa, czesci) { dane = { ...dane, boiska: [...dane.boiska, { id: `b${nr++}`, nazwa, czesci }] }; },
    async zmienBoisko(id, z) { dane = { ...dane, boiska: dane.boiska.map((b) => (b.id === id ? { ...b, ...z } : b)) }; },
    async usunBoisko(id) {
      if (lista.some((r) => r.boiskoId === id)) throw new Error('To boisko ma rezerwacje w historii, więc nie można go usunąć.');
      dane = { ...dane, boiska: dane.boiska.filter((b) => b.id !== id), cennik: dane.cennik.filter((p) => p.boiskoId !== id) };
    },
  };
}

// One demo venue per visit: a request sent on the client's screen shows up in
// the owner's schedule, which is the whole point of showing the two together.
let wspolne: ReturnType<typeof zrodloPokazowe> | null = null;
export const wspolnePokazowe = (dzis: string) => (wspolne ??= zrodloPokazowe(dzis));

/** Which day to open the demo on: today, unless today is Sunday-quiet. */
export const dzienPokazu = (dzis: string): string => (dzienTygodnia(dzis) > 5 ? dodajDni(poczatekTygodnia(dzis), 10) : dzis);
