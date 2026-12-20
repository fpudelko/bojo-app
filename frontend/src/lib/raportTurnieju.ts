// Tournament report built from the tournament's own data (migration 216):
// teams, captains, players with accounts, requests, matches, codes shown.
// One description of the sections feeds both the stats tab and the PDF report,
// so the two cannot drift. Pure functions, tested without a browser.
//
// Two audiences (owner's decision 2026-12-19): the organizer gets the
// tournament's statistics (teams, matches, audience, sponsors), while the
// analytics of Bojo itself (accounts, requests, the road into a team, codes
// shown, what people did after the tournament) is for the Bojo team only.
// Rows and sections marked `wewnetrzne` are dropped unless `pelny` (admin).
import { plural } from './plural';
import { czasCzytelnie } from './analitykaRaporty';

export interface AktywnoscTurnieju {
  druzyny: {
    zgloszone: number; przyjete: number; czekaja: number; rezerwa: number; odrzucone: number; wycofane: number;
    dodane_przez_organizatora: number; zgloszone_przez_kapitana: number; z_kapitanem: number;
    regulamin: number; wpisowe_oplacone: number; linki_kapitana: number; kapitan_przejal_linkiem: number;
  };
  zawodnicy: {
    na_listach: number; z_kontem: number; bez_konta: number; kapitanowie: number;
    dolaczyli_linkiem: number; to_ja_przyjete: number;
  };
  konta: { zwiazane: number; nowe: number; nowe_zawodnicy: number; nowe_google: number };
  prosby: Partial<Record<'dolaczenie' | 'to_ja' | 'kapitan' | 'wycofanie', { wszystkie: number; przyjete: number; czekaja: number; odrzucone: number }>>;
  spolecznosc: { obserwujacy: number; zaproszenia_do_druzyn: number; obsluga: number; udostepnienia: number; zaproszenia_wyslane: number };
  mecze: { wszystkie: number; rozegrane: number; prowadzone_na_zywo: number; walkowery: number; prowadzacy: number; pierwszy: string | null; ostatni: string | null };
  zdarzenia: { gole: number; punkty: number; zolte: number; czerwone: number; strzelcy: number };
  tresci: { zdjecia: number; sponsorzy: number; ogloszenia: number };
  kody: {
    plakat: number; ekran: number; ekran_dni: number; instrukcja: number;
    pokazane: Record<string, number>; skany: Record<string, number>;
    linki_druzyn: number; linki_kapitana: number;
  };
}

export interface WierszRaportu {
  etykieta: string;
  wartosc: number | string;
  /** Small print under or next to the value. */
  dopisek?: string;
  /** Bojo's own analytics: shown to admins only. */
  wewnetrzne?: boolean;
}

export interface SekcjaRaportu {
  tytul: string;
  wiersze: WierszRaportu[];
  /** The whole section is Bojo's own analytics: admins only. */
  wewnetrzne?: boolean;
}

/** Drops what is meant for the Bojo team only, unless `pelny`. */
function dlaOdbiorcy(sekcje: SekcjaRaportu[], pelny: boolean): SekcjaRaportu[] {
  if (pelny) return sekcje;
  return sekcje
    .filter((s) => !s.wewnetrzne)
    .map((s) => ({ ...s, wiersze: s.wiersze.filter((w) => !w.wewnetrzne) }));
}

function proc(czesc: number, calosc: number): string | undefined {
  return calosc > 0 ? `${Math.round((czesc / calosc) * 100)}%` : undefined;
}

/** The few numbers that go on top of the report. The organizer gets the
 *  tournament's own numbers; account numbers are for the Bojo team. */
export function liczbyGlowne(a: AktywnoscTurnieju, odwiedzajacy: number | null, pelny = false): WierszRaportu[] {
  if (!pelny) {
    const punkty = a.zdarzenia.punkty > a.zdarzenia.gole;
    const wynik: WierszRaportu[] = [
      { etykieta: 'Drużyny', wartosc: a.druzyny.przyjete },
      { etykieta: 'Zawodnicy na listach', wartosc: a.zawodnicy.na_listach },
      { etykieta: 'Mecze rozegrane', wartosc: `${a.mecze.rozegrane}/${a.mecze.wszystkie}` },
      punkty ? { etykieta: 'Punkty', wartosc: a.zdarzenia.punkty } : { etykieta: 'Gole', wartosc: a.zdarzenia.gole },
    ];
    wynik.push(odwiedzajacy !== null
      ? { etykieta: 'Odwiedzający stronę', wartosc: odwiedzajacy, dopisek: 'osoby w kolejnych dniach' }
      : { etykieta: 'Obserwujący turniej', wartosc: a.spolecznosc.obserwujacy });
    return wynik;
  }
  const wynik: WierszRaportu[] = [
    { etykieta: 'Drużyny', wartosc: a.druzyny.przyjete },
    { etykieta: 'Zawodnicy na listach', wartosc: a.zawodnicy.na_listach },
    {
      etykieta: 'Zawodnicy z kontem Bojo',
      wartosc: a.zawodnicy.z_kontem,
      dopisek: proc(a.zawodnicy.z_kontem, a.zawodnicy.na_listach),
    },
    { etykieta: 'Nowe konta w Bojo', wartosc: a.konta.nowe, dopisek: 'założone po ogłoszeniu turnieju' },
  ];
  if (odwiedzajacy !== null) {
    wynik.push({ etykieta: 'Odwiedzający stronę', wartosc: odwiedzajacy, dopisek: 'osoby w kolejnych dniach' });
  } else {
    wynik.push({ etykieta: 'Mecze rozegrane', wartosc: `${a.mecze.rozegrane}/${a.mecze.wszystkie}` });
  }
  return wynik;
}

/** Report sections, in reading order. Rows with nothing to say are dropped. */
export function sekcjeRaportu(a: AktywnoscTurnieju, pelny = false): SekcjaRaportu[] {
  const d = a.druzyny;
  const z = a.zawodnicy;
  const k = a.kody;
  const p = a.prosby;
  const pokazane = (karta: string) => k.pokazane[karta] ?? 0;
  const skany = (kampania: string) => k.skany[kampania] ?? 0;

  const sekcje: SekcjaRaportu[] = [
    {
      tytul: 'Drużyny i kapitanowie',
      wiersze: [
        { etykieta: 'Drużyny w turnieju', wartosc: d.przyjete },
        { etykieta: 'Zawodnicy na listach', wartosc: z.na_listach },
        { etykieta: 'Zgłoszone przez kapitanów', wartosc: d.zgloszone_przez_kapitana },
        { etykieta: 'Dodane przez organizatora', wartosc: d.dodane_przez_organizatora },
        { etykieta: 'Czekają na decyzję', wartosc: d.czekaja },
        { etykieta: 'Na liście rezerwowej', wartosc: d.rezerwa },
        { etykieta: 'Odrzucone albo wycofane', wartosc: d.odrzucone + d.wycofane },
        { etykieta: 'Drużyny z kapitanem w Bojo', wartosc: d.z_kapitanem, dopisek: proc(d.z_kapitanem, d.przyjete), wewnetrzne: true },
        { etykieta: 'Linki kapitana przygotowane', wartosc: d.linki_kapitana, wewnetrzne: true },
        { etykieta: 'Kapitan przejął drużynę z linku', wartosc: d.kapitan_przejal_linkiem, wewnetrzne: true },
        { etykieta: 'Regulamin zaakceptowany', wartosc: d.regulamin, dopisek: proc(d.regulamin, d.przyjete) },
        { etykieta: 'Wpisowe opłacone', wartosc: d.wpisowe_oplacone, dopisek: proc(d.wpisowe_oplacone, d.przyjete) },
      ],
    },
    {
      tytul: 'Zawodnicy i konta',
      wewnetrzne: true,
      wiersze: [
        { etykieta: 'Z kontem w Bojo', wartosc: z.z_kontem, dopisek: proc(z.z_kontem, z.na_listach) },
        { etykieta: 'Dopisani bez konta', wartosc: z.bez_konta, dopisek: 'imię wpisane przez kapitana albo organizatora' },
        { etykieta: 'Dołączyli sami z linku drużyny', wartosc: z.dolaczyli_linkiem },
        { etykieta: 'Przejęli swój wpis („To ja”)', wartosc: z.to_ja_przyjete },
        { etykieta: 'Kapitanowie na listach', wartosc: z.kapitanowie },
        { etykieta: 'Konta związane z turniejem', wartosc: a.konta.zwiazane, dopisek: 'zawodnicy, kapitanowie, obserwujący' },
        { etykieta: 'Nowe konta po ogłoszeniu turnieju', wartosc: a.konta.nowe },
        { etykieta: 'w tym zawodnicy', wartosc: a.konta.nowe_zawodnicy },
        { etykieta: 'w tym przez Google', wartosc: a.konta.nowe_google },
      ],
    },
    {
      tytul: 'Prośby',
      wewnetrzne: true,
      wiersze: [
        { etykieta: 'O dołączenie do drużyny', wartosc: p.dolaczenie?.wszystkie ?? 0, dopisek: opisProsb(p.dolaczenie) },
        { etykieta: '„To ja” (przejęcie wpisu)', wartosc: p.to_ja?.wszystkie ?? 0, dopisek: opisProsb(p.to_ja) },
        { etykieta: 'O rolę kapitana', wartosc: p.kapitan?.wszystkie ?? 0, dopisek: opisProsb(p.kapitan) },
        { etykieta: 'O wycofanie', wartosc: p.wycofanie?.wszystkie ?? 0, dopisek: opisProsb(p.wycofanie) },
      ],
    },
    {
      tytul: 'Kody QR i materiały',
      wiersze: [
        { etykieta: 'Skany kodu z plakatu', wartosc: skany('qr-plakat') },
        { etykieta: 'Skany kodu z ekranu na hali', wartosc: skany('qr-ekran') },
        { etykieta: 'Skany kodu z instrukcji', wartosc: skany('qr-instrukcja') },
        { etykieta: 'Skany kodu z telefonu', wartosc: skany('qr-telefon') },
        { etykieta: 'Kod turnieju pokazany na telefonie', wartosc: pokazane('turniej'), wewnetrzne: true },
        { etykieta: 'Kod kapitana pokazany', wartosc: pokazane('kapitan'), wewnetrzne: true },
        { etykieta: 'Kod drużyny pokazany', wartosc: pokazane('gracze'), wewnetrzne: true },
        { etykieta: 'Kod zbiórki pokazany', wartosc: pokazane('zbiorka'), wewnetrzne: true },
        { etykieta: 'Wejścia z linku drużyny', wartosc: k.linki_druzyn, wewnetrzne: true },
        { etykieta: 'Wejścia z linku kapitana', wartosc: k.linki_kapitana, wewnetrzne: true },
        { etykieta: 'Plakat otwarty', wartosc: k.plakat, wewnetrzne: true },
        { etykieta: 'Instrukcja dla drużyn otwarta', wartosc: k.instrukcja, wewnetrzne: true },
        {
          etykieta: 'Ekran na hali włączony',
          wartosc: k.ekran,
          dopisek: k.ekran_dni ? `w ${k.ekran_dni} ${plural(k.ekran_dni, 'dzień', 'dni', 'dni')}` : undefined,
          wewnetrzne: true,
        },
      ],
    },
    {
      tytul: 'Mecze',
      wiersze: [
        { etykieta: 'Rozegrane', wartosc: `${a.mecze.rozegrane}/${a.mecze.wszystkie}` },
        { etykieta: 'Prowadzone na żywo w Bojo', wartosc: a.mecze.prowadzone_na_zywo, wewnetrzne: true },
        { etykieta: 'Walkowery', wartosc: a.mecze.walkowery },
        { etykieta: 'Osoby prowadzące mecze', wartosc: a.mecze.prowadzacy, wewnetrzne: true },
        { etykieta: 'Gole', wartosc: a.zdarzenia.gole },
        { etykieta: 'Punkty', wartosc: a.zdarzenia.punkty },
        { etykieta: 'Strzelcy', wartosc: a.zdarzenia.strzelcy },
        { etykieta: 'Żółte kartki', wartosc: a.zdarzenia.zolte },
        { etykieta: 'Czerwone kartki', wartosc: a.zdarzenia.czerwone },
      ],
    },
    {
      tytul: 'Społeczność',
      wiersze: [
        { etykieta: 'Obserwujący turniej', wartosc: a.spolecznosc.obserwujacy },
        { etykieta: 'Udostępnienia turnieju', wartosc: a.spolecznosc.udostepnienia },
        { etykieta: 'Zaproszenia do drużyn', wartosc: a.spolecznosc.zaproszenia_do_druzyn, wewnetrzne: true },
        { etykieta: 'Osoby w obsłudze turnieju', wartosc: a.spolecznosc.obsluga },
        { etykieta: 'Zdjęcia w galerii', wartosc: a.tresci.zdjecia },
        { etykieta: 'Sponsorzy', wartosc: a.tresci.sponsorzy },
        { etykieta: 'Ogłoszenia', wartosc: a.tresci.ogloszenia },
      ],
    },
  ];

  return dlaOdbiorcy(sekcje, pelny)
    .map((s) => ({ ...s, wiersze: s.wiersze.filter((w) => w.wartosc !== 0 && w.wartosc !== '0/0') }))
    .filter((s) => s.wiersze.length > 0);
}

function opisProsb(x: { przyjete: number; czekaja: number; odrzucone: number } | undefined): string | undefined {
  if (!x) return undefined;
  const czesci = [
    x.przyjete ? `${x.przyjete} przyjęte` : '',
    x.czekaja ? `${x.czekaja} czeka` : '',
    x.odrzucone ? `${x.odrzucone} odrzucone` : '',
  ].filter(Boolean);
  return czesci.length ? czesci.join(', ') : undefined;
}

/** The part of the visit report (migration 214) the PDF needs. */
export interface OgladalnoscDoRaportu {
  suma: { odslony: number; goscie: number; zalogowani: number; z_zewnatrz: number; nowe_konta: number };
  dni: { dzien: string; goscie: number }[];
  godziny: { dzien: string; godzina: number; goscie: number }[];
  zrodla: { zrodlo: string; goscie: number }[];
  urzadzenia: { urzadzenie: string; goscie: number }[];
  miasta: { miasto: string; goscie: number }[];
  mecze: { numer: string; para: string | null; goscie: number }[];
}

const ZRODLA: Record<string, string> = {
  bezposrednie: 'Bezpośrednio (adres, aplikacja, QR)',
  zewnetrzne: 'Link z innej strony',
  wyszukiwarka: 'Wyszukiwarka',
  model: 'Asystent AI',
};
const URZADZENIA: Record<string, string> = { telefon: 'Telefon', komputer: 'Komputer', tablet: 'Tablet' };

/** Time on page (migration 217, `analityka_zaangazowanie`). */
export interface Zaangazowanie {
  wizyty: number;
  z_pomiarem: number;
  mediana_s: number | null;
  mediana_wizyty_s: number | null;
  czas_laczny_s: number;
  srednio_stron: number | null;
  jedna_strona: number;
  ponad_minute: number;
  pwa: number;
  /** `strona` (kind of page) for the whole site; `podstrona`/`zakladka` for one tournament. */
  strony: {
    strona: string | null; podstrona: string | null; zakladka: string | null;
    goscie: number; mediana_s: number | null; czas_laczny_s: number;
  }[];
}

/** Sponsors, shared links, the road into a team and what came after (migration 217). */
export interface WiecejOTurnieju {
  sponsorzy: { id: string; nazwa: string; link: boolean; klikniecia: number }[];
  info_goscie: number;
  linki_wyslane: number;
  pwa: number;
  lejek: {
    zglos_goscie: number; zgloszone_przez_kapitana: number;
    link_druzyny_goscie: number; dolaczyli_linkiem: number;
    link_kapitana_goscie: number; kapitan_przejal: number;
  };
  po_turnieju: {
    od: string; trwa: boolean; ludzie: number; nowe: number; wrocili: number; nowe_wrocili: number;
    mecz_zalozyl: number; zagral: number; ekipa: number; inny_turniej: number;
  };
}

/** Sections from `analityka_turnieju_wiecej`, dropped when empty. */
export function sekcjeWiecej(w: WiecejOTurnieju | null, pelny = false): SekcjaRaportu[] {
  if (!w) return [];
  const l = w.lejek;
  const p = w.po_turnieju;
  const zLinkiem = w.sponsorzy.filter((s) => s.link);
  const klikniecia = zLinkiem.reduce((suma, s) => suma + s.klikniecia, 0);
  const sekcje: SekcjaRaportu[] = [];

  if (w.sponsorzy.length > 0) {
    sekcje.push({
      tytul: 'Sponsorzy',
      wiersze: [
        { etykieta: 'Widzieli sponsorów', wartosc: w.info_goscie, dopisek: 'osoby na stronie turnieju (zakładka Info)' },
        { etykieta: 'Kliknięcia w sponsorów', wartosc: klikniecia, dopisek: 'przejścia na stronę sponsora' },
        ...zLinkiem
          .filter((s) => s.klikniecia > 0)
          .sort((a, b) => b.klikniecia - a.klikniecia)
          .map((s) => ({ etykieta: s.nazwa, wartosc: s.klikniecia, dopisek: plural(s.klikniecia, 'kliknięcie', 'kliknięcia', 'kliknięć') })),
      ],
    });
  }

  sekcje.push({
    tytul: 'Droga do drużyny',
    wewnetrzne: true,
    wiersze: [
      { etykieta: 'Weszli na formularz zgłoszenia', wartosc: l.zglos_goscie },
      { etykieta: 'Drużyny zgłoszone przez kapitanów', wartosc: l.zgloszone_przez_kapitana },
      { etykieta: 'Otworzyli link drużyny', wartosc: l.link_druzyny_goscie },
      { etykieta: 'Dołączyli do składu z linku', wartosc: l.dolaczyli_linkiem, dopisek: proc(l.dolaczyli_linkiem, l.link_druzyny_goscie) },
      { etykieta: 'Otworzyli link kapitana', wartosc: l.link_kapitana_goscie },
      { etykieta: 'Kapitanowie przejęli drużynę', wartosc: l.kapitan_przejal },
      { etykieta: 'Weszli z wysłanego linku', wartosc: w.linki_wyslane, dopisek: 'przycisk Udostępnij' },
      { etykieta: 'Weszli z aplikacji na telefonie', wartosc: w.pwa, dopisek: 'zainstalowane Bojo' },
    ],
  });

  // Only once the tournament is over: earlier every number is zero by definition.
  if (!p.trwa) {
    sekcje.push({
      tytul: 'Po turnieju',
      wewnetrzne: true,
      wiersze: [
        { etykieta: 'Uczestnicy z kontem', wartosc: p.ludzie, dopisek: 'zawodnicy, kapitanowie, obserwujący' },
        { etykieta: 'Wrócili do Bojo', wartosc: p.wrocili, dopisek: proc(p.wrocili, p.ludzie) },
        { etykieta: 'Nowe konta, które wróciły', wartosc: p.nowe_wrocili, dopisek: p.nowe ? `z ${p.nowe} nowych` : undefined },
        { etykieta: 'Zorganizowali mecz', wartosc: p.mecz_zalozyl },
        { etykieta: 'Zagrali w meczu', wartosc: p.zagral },
        { etykieta: 'Dołączyli do ekipy', wartosc: p.ekipa },
        { etykieta: 'Zagrali w innym turnieju', wartosc: p.inny_turniej },
      ],
    });
  }

  return dlaOdbiorcy(sekcje, pelny)
    .map((s) => ({ ...s, wiersze: s.wiersze.filter((x) => x.wartosc !== 0) }))
    .filter((s) => s.wiersze.length > 0);
}

/** Visits as one report section; `null` when nothing was measured yet. */
export function sekcjaOgladalnosci(
  o: OgladalnoscDoRaportu | null,
  krotkaData: (d: string) => string,
  z?: Zaangazowanie | null,
  pelny = false,
): SekcjaRaportu | null {
  if (!o || o.suma.goscie === 0) return null;
  const wiersze: WierszRaportu[] = [
    { etykieta: 'Odwiedzający stronę turnieju', wartosc: o.suma.goscie, dopisek: 'osoby w kolejnych dniach, bez obsługi turnieju' },
    { etykieta: 'Przyszli spoza Bojo', wartosc: o.suma.z_zewnatrz, dopisek: 'link, kod QR, wyszukiwarka' },
    { etykieta: 'Wyświetlenia stron', wartosc: o.suma.odslony },
    { etykieta: 'Zalogowani', wartosc: o.suma.zalogowani, wewnetrzne: true },
    { etykieta: 'Konta założone po wejściu', wartosc: o.suma.nowe_konta, wewnetrzne: true },
  ];
  // Time on page exists only for visits after migration 217.
  if (z && z.z_pomiarem > 0) {
    if (z.mediana_wizyty_s) wiersze.push({ etykieta: 'Typowa wizyta', wartosc: czasCzytelnie(z.mediana_wizyty_s), dopisek: 'mediana czasu na stronach turnieju', wewnetrzne: true });
    if (z.czas_laczny_s >= 60) wiersze.push({ etykieta: 'Łączny czas oglądania', wartosc: czasCzytelnie(z.czas_laczny_s) });
  }
  const dzien = [...o.dni].sort((a, b) => b.goscie - a.goscie)[0];
  if (dzien) wiersze.push({ etykieta: 'Najmocniejszy dzień', wartosc: dzien.goscie, dopisek: krotkaData(dzien.dzien) });
  const godzina = [...o.godziny].sort((a, b) => b.goscie - a.goscie)[0];
  if (godzina) {
    const g = String(godzina.godzina).padStart(2, '0');
    wiersze.push({ etykieta: 'Najmocniejsza godzina', wartosc: godzina.goscie, dopisek: `${krotkaData(godzina.dzien)}, ${g}:00-${g}:59` });
  }
  for (const z of o.zrodla.slice(0, 3)) wiersze.push({ etykieta: ZRODLA[z.zrodlo] ?? z.zrodlo, wartosc: z.goscie, dopisek: 'źródło wejścia' });
  for (const u of o.urzadzenia.slice(0, 2)) wiersze.push({ etykieta: URZADZENIA[u.urzadzenie] ?? u.urzadzenie, wartosc: u.goscie, dopisek: 'urządzenie' });
  for (const m of o.miasta.slice(0, 3)) wiersze.push({ etykieta: m.miasto, wartosc: m.goscie, dopisek: 'miasto (przybliżone)' });
  for (const m of o.mecze.slice(0, 3)) wiersze.push({ etykieta: `Mecz ${m.numer}${m.para ? `: ${m.para}` : ''}`, wartosc: m.goscie, dopisek: 'najczęściej oglądany' });
  return { tytul: 'Oglądalność', wiersze: wiersze.filter((w) => w.wartosc !== 0 && (pelny || !w.wewnetrzne)) };
}

/** Height of a section in row units: the title counts as two rows, a row
 *  with small print as one and a half. */
export function wysokoscSekcji(s: SekcjaRaportu): number {
  return 2 + s.wiersze.reduce((suma, w) => suma + (w.dopisek ? 1.5 : 1), 0);
}

/**
 * Lays sections out on A4 sheets with two columns each, in reading order,
 * so a long report never runs off the bottom of a sheet. A section taller
 * than a column is split into parts („ciąg dalszy”).
 */
export function rozlozNaStrony(
  sekcje: SekcjaRaportu[],
  pojemnoscPierwszej: number,
  pojemnosc: number,
): SekcjaRaportu[][][] {
  const strony: SekcjaRaportu[][][] = [[[], []]];
  let kolumna = 0;
  let zajete = 0;
  const limit = () => (strony.length === 1 ? pojemnoscPierwszej : pojemnosc);
  const nastepnaKolumna = () => {
    kolumna += 1;
    zajete = 0;
    if (kolumna > 1) {
      strony.push([[], []]);
      kolumna = 0;
    }
  };

  for (const calosc of sekcje) {
    let reszta = calosc.wiersze;
    let pierwsza = true;
    while (reszta.length > 0) {
      const tytul = pierwsza ? calosc.tytul : `${calosc.tytul} (ciąg dalszy)`;
      const wolne = limit() - zajete - 2;
      // Fewer than three rows fit: start the section in the next column.
      if (wolne < Math.min(3, reszta.length)) {
        nastepnaKolumna();
        continue;
      }
      const czesc: WierszRaportu[] = [];
      let wys = 0;
      for (const w of reszta) {
        const h = w.dopisek ? 1.5 : 1;
        if (wys + h > wolne) break;
        czesc.push(w);
        wys += h;
      }
      strony[strony.length - 1][kolumna].push({ tytul, wiersze: czesc });
      zajete += 2 + wys + 1; // +1: gap between sections
      reszta = reszta.slice(czesc.length);
      pierwsza = false;
      if (reszta.length > 0) nastepnaKolumna();
    }
  }
  return strony;
}
