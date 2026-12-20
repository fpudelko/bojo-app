import { describe, expect, it } from 'vitest';
import {
  liczbyGlowne, rozlozNaStrony, sekcjaOgladalnosci, sekcjeRaportu, sekcjeWiecej, wysokoscSekcji,
  type AktywnoscTurnieju, type SekcjaRaportu, type WiecejOTurnieju, type Zaangazowanie,
} from '@/lib/raportTurnieju';

const zero: AktywnoscTurnieju = {
  druzyny: { zgloszone: 0, przyjete: 0, czekaja: 0, rezerwa: 0, odrzucone: 0, wycofane: 0, dodane_przez_organizatora: 0, zgloszone_przez_kapitana: 0, z_kapitanem: 0, regulamin: 0, wpisowe_oplacone: 0, linki_kapitana: 0, kapitan_przejal_linkiem: 0 },
  zawodnicy: { na_listach: 0, z_kontem: 0, bez_konta: 0, kapitanowie: 0, dolaczyli_linkiem: 0, to_ja_przyjete: 0 },
  konta: { zwiazane: 0, nowe: 0, nowe_zawodnicy: 0, nowe_google: 0 },
  prosby: {},
  spolecznosc: { obserwujacy: 0, zaproszenia_do_druzyn: 0, obsluga: 0, udostepnienia: 0, zaproszenia_wyslane: 0 },
  mecze: { wszystkie: 0, rozegrane: 0, prowadzone_na_zywo: 0, walkowery: 0, prowadzacy: 0, pierwszy: null, ostatni: null },
  zdarzenia: { gole: 0, punkty: 0, zolte: 0, czerwone: 0, strzelcy: 0 },
  tresci: { zdjecia: 0, sponsorzy: 0, ogloszenia: 0 },
  kody: { plakat: 0, ekran: 0, ekran_dni: 0, instrukcja: 0, pokazane: {}, skany: {}, linki_druzyn: 0, linki_kapitana: 0 },
};

describe('raport turnieju', () => {
  it('pusty turniej nie ma sekcji z samymi zerami', () => {
    expect(sekcjeRaportu(zero)).toEqual([]);
    expect(sekcjeRaportu(zero, true)).toEqual([]);
  });

  it('liczy procent kont i kapitanów, pokazuje kody i prośby', () => {
    const a: AktywnoscTurnieju = {
      ...zero,
      druzyny: { ...zero.druzyny, przyjete: 8, z_kapitanem: 6, zgloszone_przez_kapitana: 5, dodane_przez_organizatora: 3 },
      zawodnicy: { ...zero.zawodnicy, na_listach: 60, z_kontem: 45, bez_konta: 15 },
      prosby: { to_ja: { wszystkie: 4, przyjete: 3, czekaja: 1, odrzucone: 0 } },
      kody: { ...zero.kody, skany: { 'qr-plakat': 12 }, pokazane: { kapitan: 5 } },
    };
    const sekcje = sekcjeRaportu(a, true);
    const wiersz = (tytul: string, etykieta: string) =>
      sekcje.find((s) => s.tytul === tytul)?.wiersze.find((w) => w.etykieta === etykieta);
    expect(wiersz('Drużyny i kapitanowie', 'Drużyny z kapitanem w Bojo')).toMatchObject({ wartosc: 6, dopisek: '75%' });
    expect(wiersz('Zawodnicy i konta', 'Z kontem w Bojo')).toMatchObject({ wartosc: 45, dopisek: '75%' });
    expect(wiersz('Prośby', '„To ja” (przejęcie wpisu)')).toMatchObject({ wartosc: 4, dopisek: '3 przyjęte, 1 czeka' });
    expect(wiersz('Kody QR i materiały', 'Skany kodu z plakatu')?.wartosc).toBe(12);
    expect(wiersz('Kody QR i materiały', 'Kod kapitana pokazany')?.wartosc).toBe(5);
    expect(liczbyGlowne(a, null, true)[2]).toMatchObject({ wartosc: 45, dopisek: '75%' });
  });

  it('organizator widzi statystyki turnieju, analityka Bojo zostaje dla nas', () => {
    const a: AktywnoscTurnieju = {
      ...zero,
      druzyny: { ...zero.druzyny, przyjete: 8, z_kapitanem: 6, regulamin: 8, linki_kapitana: 7 },
      zawodnicy: { ...zero.zawodnicy, na_listach: 93, z_kontem: 8, bez_konta: 85, dolaczyli_linkiem: 2 },
      konta: { zwiazane: 8, nowe: 8, nowe_zawodnicy: 8, nowe_google: 6 },
      prosby: { dolaczenie: { wszystkie: 2, przyjete: 1, czekaja: 0, odrzucone: 1 } },
      mecze: { ...zero.mecze, wszystkie: 20, rozegrane: 20, prowadzone_na_zywo: 18 },
      zdarzenia: { ...zero.zdarzenia, gole: 64 },
      kody: { ...zero.kody, skany: { 'qr-plakat': 12 }, pokazane: { kapitan: 5 } },
    };
    const sekcje = sekcjeRaportu(a);
    const tytuly = sekcje.map((s) => s.tytul);
    expect(tytuly).not.toContain('Zawodnicy i konta');
    expect(tytuly).not.toContain('Prośby');
    const etykiety = sekcje.flatMap((s) => s.wiersze.map((w) => w.etykieta));
    expect(etykiety).toEqual(expect.arrayContaining(['Drużyny w turnieju', 'Zawodnicy na listach', 'Regulamin zaakceptowany', 'Skany kodu z plakatu', 'Gole']));
    for (const wewn of ['Drużyny z kapitanem w Bojo', 'Linki kapitana przygotowane', 'Kod kapitana pokazany', 'Prowadzone na żywo w Bojo']) {
      expect(etykiety).not.toContain(wewn);
    }
    const glowne = liczbyGlowne(a, 120).map((g) => g.etykieta);
    expect(glowne).toEqual(['Drużyny', 'Zawodnicy na listach', 'Mecze rozegrane', 'Gole', 'Odwiedzający stronę']);

    const wiecej: WiecejOTurnieju = {
      sponsorzy: [{ id: 's', nazwa: 'Sponsor', link: true, klikniecia: 3 }],
      info_goscie: 40, linki_wyslane: 5, pwa: 1,
      lejek: { zglos_goscie: 9, zgloszone_przez_kapitana: 4, link_druzyny_goscie: 10, dolaczyli_linkiem: 2, link_kapitana_goscie: 7, kapitan_przejal: 6 },
      po_turnieju: { od: '2026-12-14', trwa: false, ludzie: 8, nowe: 8, wrocili: 3, nowe_wrocili: 2, mecz_zalozyl: 1, zagral: 2, ekipa: 1, inny_turniej: 0 },
    };
    expect(sekcjeWiecej(wiecej).map((s) => s.tytul)).toEqual(['Sponsorzy']);
    expect(sekcjeWiecej(wiecej, true).map((s) => s.tytul)).toEqual(['Sponsorzy', 'Droga do drużyny', 'Po turnieju']);

    const ogl = { suma: { odslony: 50, goscie: 20, zalogowani: 5, z_zewnatrz: 12, nowe_konta: 2 }, dni: [], godziny: [], zrodla: [], urzadzenia: [], miasta: [], mecze: [] };
    expect(sekcjaOgladalnosci(ogl, (d) => d)?.wiersze.map((w) => w.etykieta)).not.toContain('Zalogowani');
    expect(sekcjaOgladalnosci(ogl, (d) => d, null, true)?.wiersze.map((w) => w.etykieta)).toContain('Zalogowani');
    const z = { wizyty: 136, z_pomiarem: 120, mediana_s: 60, mediana_wizyty_s: 103, czas_laczny_s: 9000, srednio_stron: 3, jedna_strona: 10, ponad_minute: 75, pwa: 1, strony: [] } as unknown as Zaangazowanie;
    const zCzasem = (pelny: boolean) => sekcjaOgladalnosci(ogl, (d) => d, z, pelny)?.wiersze.map((w) => w.etykieta);
    expect(zCzasem(false)).not.toContain('Typowa wizyta');
    expect(zCzasem(false)).toContain('Łączny czas oglądania');
    expect(zCzasem(true)).toContain('Typowa wizyta');
  });

  it('oglądalność: nic nie zmierzono, to nie ma sekcji', () => {
    expect(sekcjaOgladalnosci(null, (d) => d)).toBeNull();
    const pusta = { suma: { odslony: 0, goscie: 0, zalogowani: 0, z_zewnatrz: 0, nowe_konta: 0 }, dni: [], godziny: [], zrodla: [], urzadzenia: [], miasta: [], mecze: [] };
    expect(sekcjaOgladalnosci(pusta, (d) => d)).toBeNull();
  });

  it('oglądalność: najmocniejszy dzień i godzina', () => {
    const s = sekcjaOgladalnosci({
      suma: { odslony: 50, goscie: 20, zalogowani: 5, z_zewnatrz: 12, nowe_konta: 2 },
      dni: [{ dzien: '2026-12-13', goscie: 15 }, { dzien: '2026-12-12', goscie: 5 }],
      godziny: [{ dzien: '2026-12-13', godzina: 9, goscie: 8 }],
      zrodla: [], urzadzenia: [], miasta: [], mecze: [],
    }, (d) => d.slice(5));
    expect(s?.wiersze.find((w) => w.etykieta === 'Najmocniejszy dzień')).toMatchObject({ wartosc: 15, dopisek: '12-13' });
    expect(s?.wiersze.find((w) => w.etykieta === 'Najmocniejsza godzina')?.dopisek).toBe('12-13, 09:00-09:59');
  });

  it('rozkład na strony nie przekracza pojemności kolumny i zachowuje każdy wiersz', () => {
    const sekcje: SekcjaRaportu[] = Array.from({ length: 6 }, (_, i) => ({
      tytul: `S${i}`,
      wiersze: Array.from({ length: 12 }, (_, j) => ({ etykieta: `w${i}-${j}`, wartosc: j + 1, dopisek: j % 2 ? 'x' : undefined })),
    }));
    const strony = rozlozNaStrony(sekcje, 14, 26);
    strony.forEach((strona, i) => strona.forEach((kolumna) => {
      const wys = kolumna.reduce((s, sek) => s + wysokoscSekcji(sek), 0);
      expect(wys).toBeLessThanOrEqual(i === 0 ? 14 : 26);
    }));
    const wszystkie = strony.flat(2).flatMap((s) => s.wiersze.map((w) => w.etykieta));
    expect(wszystkie).toEqual(sekcje.flatMap((s) => s.wiersze.map((w) => w.etykieta)));
    expect(strony.flat(2).some((s) => s.tytul.endsWith('(ciąg dalszy)'))).toBe(true);
  });
});
