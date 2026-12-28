// Made-up season stopped in the middle of round two, kept in memory only.
import { dodajDni, dodajGodziny, dzienTygodnia, losuj, noweRozgrywki, oknoRundy, wolneGodziny, zmienMecz, type Rozgrywki } from './rozgrywki';

const NAZWY = ['Orły Północy', 'Szybcy i Senni', 'Czwartkowa Ekipa', 'Zielona Fala', 'Ostatni Gwizdek', 'Boczna Trybuna', 'Klub Kontuzjowanych', 'Rakieta',
  'Druga Zmiana', 'Górka', 'Strefa Spadkowa', 'Bez Rozgrzewki', 'Lampart', 'Dziki Aut', 'Poprzeczka', 'Nocna Zmiana', 'Kometa', 'Stara Gwardia', 'Zderzak',
  'Trzecia Połowa', 'Huragan', 'Lewa Noga', 'Spalony', 'Iskra', 'Kapcie', 'Wolny Elektron', 'Tornado', 'Sami Swoi', 'Pod Prąd', 'Granit', 'Kontra', 'Fala'];

export function przykladoweRozgrywki(dzis: string): Rozgrywki {
  // Monday three weeks back = the second week of round two.
  const start = dodajDni(dzis, 1 - dzienTygodnia(dzis) - 21);
  let ziarno = 7;
  const los = () => { ziarno = (ziarno * 16807) % 2147483647; return ziarno / 2147483647; };
  let r = noweRozgrywki(start);
  r.zadania = r.zadania.map((z) => ({ ...z, zrobione: z.termin < dzis }));
  r.druzyny = [...NAZWY, 'Rezerwowi', 'Ławka'].map((nazwa, i) => ({
    id: `d${i}`, nazwa, kapitan: `Kapitan ${i + 1}`, kontakt: '', osoby: i === 5 ? 7 : 8 + Math.floor(los() * 5), status: i < 32 ? 'potwierdzona' : 'rezerwowa', uwagi: '',
  }));
  r.strzelcy = [{ id: 's1', imie: 'Marek', kontakt: '', uwagi: 'Bramkarz, wolne wtorki' }, { id: 's2', imie: 'Ola', kontakt: '', uwagi: 'Pomoc' }];
  r.obiekty = [['Orlik przy szkole', 'tak'], ['Hala osiedlowa', 'tak'], ['Boisko nad rzeką', 'tak'], ['Centrum sportu', 'rozmowa']]
    .map(([nazwa, status], i) => ({ id: `o${i}`, nazwa, status: status as 'tak' | 'rozmowa', kontakt: '', cenaZl: i === 1 ? 180 : 0, uwagi: '' }));
  const doDnia = dodajDni(start, 69);
  for (const [o, dzien, od] of [['o0', 2, '19:00'], ['o0', 4, '19:00'], ['o1', 3, '20:00'], ['o1', 7, '18:00'], ['o2', 6, '10:00']] as const) {
    r = dodajGodziny(r, { obiektId: o, dzien, od, ile: o === 'o2' ? 3 : 2, odDnia: start, doDnia });
  }
  r = losuj(r, los);
  for (const m of r.mecze.filter((x) => x.runda === 'G1' || x.runda === 'G2')) {
    const okno = oknoRundy(r.ustawienia, m.runda);
    if (m.runda === 'G2' && ['D', 'H'].includes(m.grupa!)) continue; // captains who never picked a slot
    const g = wolneGodziny(r, okno.od, okno.do)[0];
    if (g) r = zmienMecz(r, m.id, { godzinaId: g.id });
    if (m.runda === 'G1' && m.id === 'E1') r = zmienMecz(r, m.id, { walkowerDla: 'a' });
    else if (m.runda === 'G1' || (g && g.data < dodajDni(dzis, -1))) r = zmienMecz(r, m.id, { wynik: { a: Math.floor(los() * 7), b: Math.floor(los() * 6) } });
  }
  return r;
}
