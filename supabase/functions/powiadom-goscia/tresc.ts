/**
 * Treść maili Bojo — JEDNO źródło dla wersji tekstowej i graficznej.
 *
 * DLACZEGO OSOBNY PLIK. Do 2026-09-11 funkcja wysyłała wyłącznie `text:`.
 * Wyglądało to jak notatka z notatnika: gołe adresy URL, brak nagłówka, a Gmail
 * podkreślał na niebiesko przypadkowe fragmenty (nazwę ulicy!), bo sam zgadywał,
 * co jest odnośnikiem. Pierwsza wiadomość, jaką Bojo wysyła człowiekowi, jest
 * jednocześnie pierwszym dowodem, że to działające narzędzie, a nie skrypt.
 *
 * DLACZEGO MODEL BLOKÓW, a nie dwa szablony obok siebie. Dwie równoległe
 * wersje tej samej treści rozjeżdżają się przy pierwszej poprawce — ktoś zmieni
 * zdanie w HTML-u i zapomni o tekście, a wersję tekstową widzą czytniki,
 * zegarki i filtry antyspamowe. Tutaj `tresc()` opisuje, CO jest w mailu,
 * a `doTekstu()` i `doHtml()` decydują JAK to pokazać. Rozjazd jest niemożliwy.
 *
 * WERSJA TEKSTOWA ZOSTAJE. Mail bez `text:` jest przez filtry traktowany gorzej,
 * a dla odbiorcy blokującego obrazki i style bywa jedyną czytelną wersją.
 *
 * Plik jest CZYSTY — bez `Deno`, bez sieci — więc testuje go Vitest
 * (`frontend/src/__tests__/mailePowiadomien.test.ts`) razem z resztą repo.
 */

/** Zieleń marki (`primary-700`), tło i tekst — te same wartości co w aplikacji
 *  (`tailwind.config.ts`, `globals.css`). W mailu nie ma zmiennych CSS ani
 *  klas: każdy styl musi być wpisany w atrybut `style`, bo klienci pocztowe
 *  wycinają `<style>` i arkusze zewnętrzne. */
const ZIELEN = '#15663E';
const ZIELEN_CIEMNA = '#104d2e';
const ATRAMENT = '#1A1D21';
const PLOTNO = '#FAF9F6';
const SZARY = '#5b6470';
const OBWODKA = '#e3e6e3';

export interface Konfiguracja {
  /** Adres strony bez ukośnika na końcu, np. `https://bojo.pl`. */
  strona: string;
}

export type Blok =
  /** Zwykły akapit. Zakończony dwukropkiem wprowadza blok `mecz`. */
  | { typ: 'akapit'; tekst: string }
  /** Karta meczu: tytuł i jedna linia szczegółów (data · miejsce · koszt). */
  | { typ: 'mecz'; tytul: string; szczegoly: string }
  /** Wyliczenie — w tekście z półpauzą, w HTML-u z kropką. */
  | { typ: 'lista'; punkty: string[] }
  /** Główna akcja. `opis` prowadzi do niej w wersji tekstowej („Zacznij tutaj:"),
   *  `etykieta` jest napisem na przycisku („Utwórz mecz"). */
  | { typ: 'przycisk'; etykieta: string; opis: string; url: string }
  /** Akcja drugorzędna — w HTML-u odnośnik z nazwą, w tekście opis + adres.
   *  Goły adres w HTML-u łamie się w pół na telefonie i wygląda jak wklejka. */
  | { typ: 'link'; etykieta: string; opis: string; url: string }
  /** Zdanie pomocnicze: mniejsze i wyszarzone w HTML-u. */
  | { typ: 'drobne'; tekst: string };

export interface Mail {
  temat: string;
  /** „Cześć Jan!" albo „Cześć!" */
  naglowek: string;
  bloki: Blok[];
}

// ── Wersja tekstowa ────────────────────────────────────────────────────────

export function doTekstu(mail: Mail): string {
  const kawalki: string[] = [mail.naglowek];
  for (const b of mail.bloki) {
    switch (b.typ) {
      case 'akapit':
      case 'drobne':
        kawalki.push(b.tekst);
        break;
      case 'mecz':
        kawalki.push(`${b.tytul}\n${b.szczegoly}`);
        break;
      case 'lista':
        kawalki.push(b.punkty.map((p) => `— ${p}`).join('\n'));
        break;
      case 'przycisk':
      case 'link':
        kawalki.push(`${b.opis}\n${b.url}`);
        break;
    }
  }
  return kawalki.join('\n\n') + '\n';
}

// ── Wersja graficzna ───────────────────────────────────────────────────────

/** Bez tego cudzy tytuł meczu („Ligówka <b>7v7</b>") rozjechałby układ maila,
 *  a w skrajnym przypadku wstrzyknął do niego cudzy odnośnik. Tytuł i miejsce
 *  pisze człowiek, więc nigdy nie trafiają do HTML-a surowe. */
function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function blokHtml(b: Blok): string {
  switch (b.typ) {
    case 'akapit':
      return `<p style="margin:0 0 16px;font-size:16px;line-height:1.55;color:${ATRAMENT};">${esc(b.tekst)}</p>`;
    case 'drobne':
      return `<p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:${SZARY};">${esc(b.tekst)}</p>`;
    case 'mecz':
      // Karta, a nie dwie linijki tekstu: to jest ta część maila, do której
      // człowiek wraca („o której to było?"), więc ma się rzucać w oczy.
      return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
        style="margin:0 0 16px;border-collapse:separate;"><tr><td
        style="background:${PLOTNO};border:1px solid ${OBWODKA};border-left:4px solid ${ZIELEN};
        border-radius:10px;padding:14px 16px;">
        <div style="font-size:17px;font-weight:700;color:${ATRAMENT};line-height:1.35;">${esc(b.tytul)}</div>
        <div style="margin-top:5px;font-size:15px;color:${SZARY};line-height:1.45;">${esc(b.szczegoly)}</div>
        </td></tr></table>`;
    case 'lista':
      return `<ul style="margin:0 0 16px;padding-left:20px;font-size:16px;line-height:1.55;color:${ATRAMENT};">`
        + b.punkty.map((p) => `<li style="margin-bottom:6px;">${esc(p)}</li>`).join('')
        + `</ul>`;
    case 'przycisk':
      // Pełna szerokość na telefonie — mail czyta się prawie wyłącznie tam,
      // a przycisk węższy niż kciuk jest przyciskiem tylko z nazwy.
      return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
        style="margin:4px 0 20px;"><tr><td align="center"
        style="background:${ZIELEN};border-radius:10px;">
        <a href="${esc(b.url)}" style="display:block;padding:14px 20px;font-size:16px;
        font-weight:700;color:#ffffff;text-decoration:none;">${esc(b.etykieta)}</a>
        </td></tr></table>`;
    case 'link':
      return `<p style="margin:0 0 16px;font-size:16px;line-height:1.55;color:${ATRAMENT};">`
        + `${esc(b.opis)}<br><a href="${esc(b.url)}" style="color:${ZIELEN};font-weight:600;">${esc(b.etykieta)} →</a></p>`;
  }
}

export function doHtml(mail: Mail, cfg: Konfiguracja): string {
  const rok = new Date().getFullYear();
  const domena = cfg.strona.replace(/^https?:\/\//, '');
  return `<!doctype html><html lang="pl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(mail.temat)}</title></head>
<body style="margin:0;padding:0;background:${PLOTNO};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(mail.temat)}</div>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
  style="background:${PLOTNO};padding:20px 12px;"><tr><td align="center">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
  style="max-width:560px;background:#ffffff;border:1px solid ${OBWODKA};border-radius:14px;overflow:hidden;
  font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
<tr><td style="background:${ZIELEN};padding:18px 24px;">
  <a href="${esc(cfg.strona)}" style="font-size:20px;font-weight:700;color:#ffffff;text-decoration:none;">⚽ Bojo</a>
</td></tr>
<tr><td style="padding:24px;">
  <p style="margin:0 0 16px;font-size:16px;line-height:1.55;color:${ATRAMENT};">${esc(mail.naglowek)}</p>
  ${mail.bloki.map(blokHtml).join('\n  ')}
</td></tr>
<tr><td style="background:${PLOTNO};border-top:1px solid ${OBWODKA};padding:16px 24px;">
  <p style="margin:0;font-size:13px;line-height:1.5;color:${SZARY};">
    © ${rok} Bojo · <a href="${esc(cfg.strona)}" style="color:${ZIELEN};text-decoration:none;">${esc(domena)}</a><br>
    Odpisz na tę wiadomość, jeśli coś nie gra — czytamy każdą odpowiedź.
  </p>
</td></tr>
</table></td></tr></table></body></html>`;
}

// ── Treść ──────────────────────────────────────────────────────────────────

export type Powod = 'zapis' | 'zaakceptowano' | 'odrzucono' | 'odwolanie' | 'zmiana'
  | 'jutro_grasz' | 'zaloz_konto' | 'powitanie' | 'oferta'
  | 'mecz_odwolany' | 'zmiana_terminu' | 'zmiana_warunkow_meczu' | 'mecz_przywrocony'
  // Cztery nowe od migracji 169 (Z-1) — poczta jako ZAPAS dla kont bez pusha,
  // te same typy co `notifications.type` (129/062/067/160).
  | 'przypomnienie_o_meczu' | 'reserve_claim_offered' | 'zaproszenie_na_mecz'
  | 'po_meczu_do_domkniecia'
  // Migracja 192: zaproszenie do współorganizowania albo prowadzenia meczów
  // turnieju, wysłane przez organizatora na podany adres.
  | 'zaproszenie_do_turnieju'
  // Migracja 228: rezerwacja obiektu, do osoby, która prosiła o termin.
  | 'rezerwacja_prosba' | 'rezerwacja_potwierdzona' | 'rezerwacja_odmowa'
  | 'rezerwacja_wygasla' | 'rezerwacja_odwolana' | 'rezerwacja_zmieniona'
  // Migracja 230: niestandardowe zasady, prośba do administratora i odpowiedź.
  | 'turniej_prosba_o_zasady' | 'turniej_zasady_gotowe'
  // Migracja 244: osoba bez konta w składzie na sparing. `tytul` to temat maila.
  | 'sparing';

export interface Dane {
  powod: Powod;
  email: string;
  imie: string | null;
  event_id: string;
  tytul: string;
  data: string;
  godzina: string;
  miejsce: string | null;
  koszt_grosz: number | null;
  na_rezerwie: boolean;
  czeka_na_akceptacje?: boolean;
  oferta_do?: string | null;
  ma_konto?: boolean;
  /** Notatka organizatora dołączona wyłącznie do odwołania (migracja 142).
   *  `null`/nieobecna = organizator nic nie wpisał, blok w mailu się nie pojawia. */
  notatka?: string | null;
  token: string | null;
  /** Odbiorca jest organizatorem tego meczu (migracja 169) — wyłącznie dla
   *  `przypomnienie_o_meczu`, gdzie treść dla organizatora różni się od treści
   *  dla gracza. */
  organizator?: boolean;
  /** Gotowe zdanie z dzwonka (`notifications.body`) — jedno źródło zamiast
   *  drugiej wersji tego samego zdania w mailu (migracja 169). `null`/nieobecne
   *  = akapit się nie pojawia. */
  tresc?: string | null;
  /** Rezerwacja obiektu (migracja 228): `tytul` to nazwa obiektu. */
  boisko?: string | null;
  godzina_do?: string | null;
  telefon_obiektu?: string | null;
  /** `zaproszenie_do_turnieju` (192): nazwa turnieju, kto zaprasza, rola
   *  ('wspolorganizator' | 'prowadzacy') i kod jednorazowego linku `/o/<kod>`
   *  (adres strony dokłada `cfg.strona`, jak w pozostałych mailach). */
  turniej_nazwa?: string;
  /** Powody z 230: turniej, którego dotyczą zasady; opis siedzi w `tresc`. */
  turniej_id?: string;
  /** `sparing` (244): `druzyna`, `termin` gotowym tekstem, `kod` to link dla swoich. */
  sparing_id?: string;
  druzyna?: string;
  termin?: string;
  zapraszajacy?: string;
  rola?: string;
  kod?: string;
}

function przywitaj(imie: string | null): string {
  return imie ? `Cześć ${imie}!` : 'Cześć!';
}

function zl(grosze: number | null): string | null {
  if (!grosze || grosze <= 0) return null;
  return `${(grosze / 100).toFixed(2).replace('.', ',')} zł od osoby`;
}

function szczegoly(d: Dane): string {
  const czesci = [`${d.data}, godz. ${d.godzina}`];
  if (d.miejsce) czesci.push(d.miejsce);
  const cena = zl(d.koszt_grosz);
  if (cena) czesci.push(cena);
  return czesci.join(' · ');
}

function kartaMeczu(d: Dane): Blok {
  return { typ: 'mecz', tytul: d.tytul, szczegoly: szczegoly(d) };
}

/** Zamknięcie maila o konkretnym meczu. Gość dostaje link do swojego wpisu,
 *  odbiorca z kontem — link do meczu plus droga wyjścia z tych maili. Bez niej
 *  jedyną reakcją na niechcianą wiadomość jest „Zgłoś spam", a to psuje
 *  doręczalność WSZYSTKICH maili z domeny, łącznie z tymi o odwołanym meczu. */
function zamkniecie(d: Dane, cfg: Konfiguracja): Blok[] {
  if (d.ma_konto) {
    return [
      { typ: 'przycisk', etykieta: 'Zobacz mecz', opis: 'Szczegóły meczu:',
        url: `${cfg.strona}/wydarzenia/${d.event_id}` },
      { typ: 'drobne', tekst: 'Nie chcesz takich maili? Wyłączysz je w ustawieniach powiadomień: '
        + `${cfg.strona}/profil` },
    ];
  }
  return [{
    typ: 'przycisk',
    etykieta: 'Sprawdź skład',
    opis: 'Tym linkiem sprawdzisz skład i wypiszesz się, gdyby coś wypadło:',
    url: wpis(d, cfg),
  }];
}

function wpis(d: Dane, cfg: Konfiguracja): string {
  return d.token ? `${cfg.strona}/gracz/przejmij/${d.token}` : `${cfg.strona}/wydarzenia/${d.event_id}`;
}

/** Wspólny kształt maili o rezerwacji obiektu: co się stało, karta terminu,
 *  co dalej i telefon do obiektu, bo tylko on może coś w niej zmienić. */
function rezerwacja(d: Dane, temat: string, wstep: string, dalej: string): Mail {
  const szczegoly = [
    `${d.data}, ${d.godzina}–${d.godzina_do}`, d.boisko, d.miejsce,
    d.koszt_grosz ? `${(d.koszt_grosz / 100).toFixed(2).replace('.', ',')} zł` : null,
  ].filter(Boolean).join(' · ');
  return {
    temat,
    naglowek: d.imie ? `Cześć ${d.imie}!` : 'Cześć!',
    bloki: [
      { typ: 'akapit', tekst: wstep },
      { typ: 'mecz', tytul: d.tytul, szczegoly },
      { typ: 'akapit', tekst: dalej },
      ...(d.telefon_obiektu ? [{ typ: 'drobne' as const, tekst: `Telefon do obiektu: ${d.telefon_obiektu}` }] : []),
    ],
  };
}

export function tresc(d: Dane, cfg: Konfiguracja): Mail | null {
  const naglowek = przywitaj(d.imie);

  switch (d.powod) {
    case 'sparing':
      return { temat: d.tytul, naglowek, bloki: [
        { typ: 'akapit', tekst: `${d.tytul}.` },
        { typ: 'mecz', tytul: d.druzyna ?? '', szczegoly: d.termin ?? '' },
        ...(d.tresc ? [{ typ: 'akapit', tekst: d.tresc } as Blok] : []),
        { typ: 'przycisk', etykieta: 'Zobacz sparing', opis: 'Tym linkiem zobaczysz sparing i wypiszesz się, gdyby coś wypadło:',
          url: `${cfg.strona}/sparingi/${d.sparing_id}?sklad=${d.kod}&wpis=${d.token}` },
      ] };

    case 'zapis':
      if (d.czeka_na_akceptacje) {
        return { temat: `Prośba wysłana: ${d.tytul}`, naglowek, bloki: [
          { typ: 'akapit', tekst: 'Twoja prośba o dołączenie czeka na akceptację organizatora:' },
          kartaMeczu(d),
          { typ: 'akapit', tekst: 'Damy znać mailem, gdy organizator ją rozpatrzy. Do tego czasu nie masz jeszcze miejsca w składzie.' },
          ...zamkniecie(d, cfg),
        ] };
      }
      if (d.na_rezerwie) {
        return { temat: `Jesteś na rezerwie: ${d.tytul}`, naglowek, bloki: [
          { typ: 'akapit', tekst: 'Jesteś na liście rezerwowej meczu:' },
          kartaMeczu(d),
          { typ: 'akapit', tekst: 'Damy znać, gdy zwolni się miejsce.' },
          ...zamkniecie(d, cfg),
        ] };
      }
      return { temat: `Jesteś zapisany: ${d.tytul}`, naglowek, bloki: [
        { typ: 'akapit', tekst: 'Masz miejsce w składzie:' },
        kartaMeczu(d),
        { typ: 'akapit', tekst: 'Dzień przed meczem przypomnimy Ci o nim mailem.' },
        ...zamkniecie(d, cfg),
      ] };

    case 'zaakceptowano':
      return { temat: `Jesteś w składzie: ${d.tytul}`, naglowek, bloki: [
        { typ: 'akapit', tekst: 'Organizator przyjął Twoją prośbę — masz miejsce w składzie:' },
        kartaMeczu(d),
        { typ: 'akapit', tekst: 'Dzień przed meczem przypomnimy Ci o nim mailem.' },
        ...zamkniecie(d, cfg),
      ] };

    case 'odrzucono':
      return { temat: `Nie tym razem: ${d.tytul}`, naglowek, bloki: [
        { typ: 'akapit', tekst: 'Organizator nie przyjął Twojej prośby o dołączenie do meczu:' },
        kartaMeczu(d),
        { typ: 'akapit', tekst: 'Nie przyjeżdżaj na boisko.' },
        { typ: 'przycisk', etykieta: 'Otwarte mecze w okolicy',
          opis: 'Otwarte mecze w okolicy znajdziesz tutaj:', url: `${cfg.strona}/wydarzenia` },
      ] };

    case 'oferta':
      return { temat: `Zwolniło się miejsce: ${d.tytul}`, naglowek, bloki: [
        { typ: 'akapit', tekst: 'Ktoś się wypisał i miejsce jest Twoje, jeśli je potwierdzisz:' },
        kartaMeczu(d),
        { typ: 'akapit', tekst: d.oferta_do
          ? `Masz czas do ${d.oferta_do}. Później miejsce przejdzie do kolejnej osoby, a Ty wrócisz na koniec kolejki.`
          : 'Potwierdź jak najszybciej — miejsce czeka tylko przez chwilę.' },
        { typ: 'przycisk', etykieta: 'Potwierdzam, gram', opis: 'Potwierdzasz tym linkiem:', url: wpis(d, cfg) },
      ] };

    case 'odwolanie':
    case 'mecz_odwolany':
      return { temat: `Mecz odwołany: ${d.tytul}`, naglowek, bloki: [
        { typ: 'akapit', tekst: 'Organizator odwołał ten mecz:' },
        kartaMeczu(d),
        // Notatka organizatora — WYŁĄCZNIE gdy coś wpisał. Osobny akapit,
        // nie dopisek do „Nie przyjeżdżaj na boisko": to zdanie ma zostać
        // ostatnią, jednoznaczną rzeczą w mailu niezależnie od tego, jak
        // długa jest notatka.
        ...(d.notatka && d.notatka.trim()
          ? [{ typ: 'akapit', tekst: `Wiadomość od organizatora: ${d.notatka.trim()}` } as Blok]
          : []),
        { typ: 'akapit', tekst: 'Nie przyjeżdżaj na boisko.' },
        ...zamkniecie(d, cfg),
      ] };

    case 'zmiana':
      return { temat: `Zmiana w meczu: ${d.tytul}`, naglowek, bloki: [
        { typ: 'akapit', tekst: 'Coś się zmieniło w meczu, na który jesteś zapisany. Aktualne dane:' },
        kartaMeczu(d),
        ...zamkniecie(d, cfg),
      ] };

    case 'zmiana_terminu':
      return { temat: `Nowy termin: ${d.tytul}`, naglowek, bloki: [
        { typ: 'akapit', tekst: 'Organizator zmienił termin meczu, na który jesteś zapisany. Nowy termin:' },
        kartaMeczu(d),
        { typ: 'akapit', tekst: 'Jeśli nowy termin Ci nie pasuje — wypisz się, żeby ktoś zdążył wejść na Twoje miejsce.' },
        ...zamkniecie(d, cfg),
      ] };

    case 'zmiana_warunkow_meczu':
      return { temat: `Zmiana w meczu: ${d.tytul}`, naglowek, bloki: [
        { typ: 'akapit', tekst: 'Zmieniło się miejsce albo koszt meczu, na który jesteś zapisany. Aktualne dane:' },
        kartaMeczu(d),
        ...zamkniecie(d, cfg),
      ] };

    case 'mecz_przywrocony':
      return { temat: `Jednak gramy: ${d.tytul}`, naglowek, bloki: [
        { typ: 'akapit', tekst: 'Dostałeś wcześniej wiadomość, że ten mecz jest odwołany. Organizator cofnął odwołanie — mecz się odbędzie:' },
        kartaMeczu(d),
        { typ: 'akapit', tekst: 'Twoje miejsce w składzie zostało nietknięte. Jeśli zdążyłeś zaplanować coś innego — wypisz się, żeby ktoś mógł wejść na Twoje miejsce.' },
        ...zamkniecie(d, cfg),
      ] };

    case 'jutro_grasz':
      return { temat: `Jutro grasz: ${d.tytul}`, naglowek, bloki: [
        { typ: 'akapit', tekst: 'Jutro masz mecz:' },
        kartaMeczu(d),
        { typ: 'akapit', tekst: 'Jeśli nie dasz rady — daj znać jak najszybciej, żeby ktoś zdążył wejść na Twoje miejsce.' },
        ...zamkniecie(d, cfg),
      ] };

    // Migracja 169 (Z-1): to samo przypomnienie co dzwonek/push, mailem —
    // WYŁĄCZNIE gdy konto nie ma żadnej subskrypcji push (patrz
    // `wyslij_mail_po_powiadomieniu()`). Push ma 3 z 33 graczy na produkcji.
    case 'przypomnienie_o_meczu':
      if (d.organizator) {
        return { temat: `Jutro Twój mecz: ${d.tytul}`, naglowek, bloki: [
          { typ: 'akapit', tekst: 'Jutro organizujesz mecz:' },
          kartaMeczu(d),
          ...(d.tresc ? [{ typ: 'akapit', tekst: d.tresc } as Blok] : []),
          ...zamkniecie(d, cfg),
        ] };
      }
      return { temat: `Jutro grasz: ${d.tytul}`, naglowek, bloki: [
        { typ: 'akapit', tekst: 'Jutro masz mecz:' },
        kartaMeczu(d),
        { typ: 'akapit', tekst: 'Nie dasz rady? Wypisz się w Bojo jak najszybciej, żeby ktoś zdążył wejść na Twoje miejsce.' },
        ...zamkniecie(d, cfg),
      ] };

    // Lustro `oferta` (gość) dla konta bez pusha — inny przycisk, bo konto ma
    // dokąd wrócić bez tokenu (`wpis()` spada na `/wydarzenia/{id}`, gdy
    // `token` jest `null`).
    case 'reserve_claim_offered':
      return { temat: `Zwolniło się miejsce: ${d.tytul}`, naglowek, bloki: [
        { typ: 'akapit', tekst: 'Ktoś się wypisał i miejsce jest Twoje, jeśli je potwierdzisz:' },
        kartaMeczu(d),
        { typ: 'akapit', tekst: d.oferta_do
          ? `Masz czas do ${d.oferta_do}. Później miejsce przejdzie do kolejnej osoby, a Ty wrócisz na koniec kolejki.`
          : 'Potwierdź jak najszybciej — miejsce czeka tylko przez chwilę.' },
        { typ: 'przycisk', etykieta: 'Wchodzę? Potwierdź w Bojo', opis: 'Potwierdzasz tym linkiem:', url: wpis(d, cfg) },
      ] };

    case 'zaproszenie_na_mecz':
      return { temat: `Zaproszenie na mecz: ${d.tytul}`, naglowek, bloki: [
        ...(d.tresc ? [{ typ: 'akapit', tekst: d.tresc } as Blok] : []),
        kartaMeczu(d),
        ...zamkniecie(d, cfg),
      ] };

    case 'po_meczu_do_domkniecia':
      return { temat: `Po meczu: ${d.tytul}`, naglowek, bloki: [
        ...(d.tresc ? [{ typ: 'akapit', tekst: d.tresc } as Blok] : []),
        kartaMeczu(d),
        { typ: 'przycisk', etykieta: 'Otwórz mecz', opis: 'Rozliczenie i wynik znajdziesz tutaj:',
          url: `${cfg.strona}/wydarzenia/${d.event_id}` },
      ] };

    case 'zaloz_konto':
      // ŚWIADOMIE CZWARTY W KOLEJNOŚCI, nie pierwszy: to jedyny mail, który
      // czegoś CHCE, a nie o czymś informuje. Wysłany jako pierwszy kontakt od
      // nieznanego nadawcy czytałby się jak spam niezależnie od treści.
      return { temat: 'Zagrałeś wczoraj — zapisz sobie to miejsce', naglowek, bloki: [
        { typ: 'akapit', tekst: 'Wczoraj grałeś w meczu:' },
        kartaMeczu(d),
        { typ: 'akapit', tekst: 'Zapisałeś się bez konta, więc za każdym razem podajesz imię i mail od nowa, a organizator nie ma jak Cię dopisać na kolejny termin jednym kliknięciem.' },
        { typ: 'akapit', tekst: 'Konto w Bojo zajmuje chwilę i daje trzy rzeczy:' },
        // Ta sama lista, dosłownie, co `KORZYSCI_KONTA` w
        // `frontend/src/content/kontoGoscia.ts` (F-6,
        // docs/faza1-organizator-plan.md) — dwa okna na stronie meczu i ten
        // mail dotąd obiecywały trzy różne rzeczy. Funkcja brzegowa (Deno)
        // nie importuje z frontendu, więc to jest RĘCZNA kopia; pilnuje jej
        // `frontend/src/__tests__/kontoGoscia.test.ts`, czytający ten plik
        // jako tekst. Dopisując/zmieniając pozycję tutaj, zmień ją też tam.
        { typ: 'lista', punkty: [
          'Na kolejny mecz zapisujesz się jednym kliknięciem, bez wpisywania danych',
          'Organizator zaprosi Cię na następny termin, a Ty dostaniesz powiadomienie',
          'Widzisz wszystkie swoje mecze w jednym miejscu',
        ] },
        { typ: 'przycisk', etykieta: 'Załóż konto',
          opis: 'Zakładasz je tutaj, a Twój wczorajszy zapis przypisze się do niego:', url: wpis(d, cfg) },
      ] };

    case 'powitanie':
      // JEDYNY mail, który NIE dotyczy konkretnego meczu — stąd brak karty
      // meczu i brak zamknięcia z linkiem do wpisu.
      //
      // Kolejność jest wyborem: NAJPIERW stworzenie meczu, bo to jedyna droga,
      // która działa w dniu zero, bez żadnego innego użytkownika po drugiej
      // stronie. Grupa jest druga, bo wciąga więcej ludzi naraz, ale wymaga
      // ekipy, którą trzeba już mieć. Szukanie gry jest trzecie i jest
      // uczciwie oznaczone jako to, na co dziś nie ma co liczyć.
      return { temat: 'Konto w Bojo gotowe — pierwszy mecz zajmie dwie minuty', naglowek, bloki: [
        { typ: 'akapit', tekst: 'Konto założone. Bojo służy do jednego: organizujesz mecz i wysyłasz ekipie jeden link. Kto go dostanie, zapisuje się sam — bez zakładania konta.' },
        { typ: 'akapit', tekst: 'Co Bojo liczy za Ciebie:' },
        { typ: 'lista', punkty: [
          'skład i limit miejsc',
          'listę rezerwową z widoczną kolejnością',
          'koszt wynajmu podzielony na graczy i to, kto jeszcze nie oddał',
          'przypomnienie o meczu dzień wcześniej',
        ] },
        { typ: 'przycisk', etykieta: 'Utwórz pierwszy mecz', opis: 'Zacznij tutaj:',
          url: `${cfg.strona}/wydarzenia/nowe` },
        { typ: 'link', etykieta: 'Załóż grupę',
          opis: 'Grasz stałą ekipą? Załóż grupę — wchodzi się do niej jednym linkiem, a każdy nowy mecz widzą wszyscy:',
          url: `${cfg.strona}/grupy/nowe` },
        { typ: 'link', etykieta: 'Zobacz otwarte mecze',
          opis: 'Szukasz gry, a nie ekipy? Otwarte mecze są tutaj:',
          url: `${cfg.strona}/wydarzenia` },
        // Prośbę o odpowiedź niesie stopka KAŻDEGO maila, więc drugi raz w treści
        // była powtórzeniem — widać to dopiero na złożonej wiadomości, nie w kodzie.
        { typ: 'drobne', tekst: 'Bojo dopiero się rozkręca, więc otwartych meczów bywa mało — najszybciej zagrasz, tworząc mecz i wysyłając link znajomym.' },
      ] };

    case 'zaproszenie_do_turnieju': {
      // Odbiorca może nie mieć konta w Bojo i nie zna nadawcy, więc mail mówi
      // wprost: kto zaprasza, do czego, co ta rola może, i ma JEDEN przycisk.
      if (!d.kod || !d.turniej_nazwa) return null;
      const link = `${cfg.strona}/o/${encodeURIComponent(d.kod)}`;
      const wspol = d.rola === 'wspolorganizator';
      const kto = d.zapraszajacy || 'Organizator';
      return {
        temat: `${kto} zaprasza Cię do ${wspol ? 'współorganizowania' : 'wpisywania wyników'}: ${d.turniej_nazwa}`,
        naglowek,
        bloki: [
          { typ: 'akapit', tekst: `${kto} zaprasza Cię do turnieju „${d.turniej_nazwa}” w Bojo ${wspol ? 'jako współorganizatora' : 'do wpisywania wyników'}.` },
          { typ: 'akapit', tekst: wspol
            ? 'Współorganizator może wszystko co organizator: drużyny, terminarz, wyniki i ustawienia turnieju, poza jego usunięciem.'
            : 'Startujesz mecze, prowadzisz zegar i wpisujesz gole, kartki i wynik.' },
          { typ: 'przycisk', etykieta: wspol ? 'Dołącz jako współorganizator' : 'Dołącz do wpisywania wyników',
            opis: 'Otwórz zaproszenie, zaloguj się albo załóż konto i przyjmij rolę:', url: link },
          { typ: 'drobne', tekst: 'Link działa raz. Jeśli nie spodziewasz się tego zaproszenia, po prostu zignoruj tę wiadomość.' },
        ],
      };
    }

    case 'rezerwacja_prosba':
      return rezerwacja(d, `Prośba wysłana: ${d.tytul}, ${d.data}`,
        'Twoja prośba o termin trafiła do obiektu:',
        'To jeszcze nie jest rezerwacja. Odpowiedź przyjdzie na ten adres, zwykle w ciągu 48 godzin. Do tego czasu termin czeka na Ciebie.');
    case 'rezerwacja_potwierdzona':
      return rezerwacja(d, `Rezerwacja potwierdzona: ${d.tytul}, ${d.data}`,
        'Masz to. Obiekt potwierdził rezerwację:', 'Płacisz na miejscu.');
    case 'rezerwacja_odmowa':
      return rezerwacja(d, `Termin odrzucony: ${d.tytul}, ${d.data}`,
        'Obiekt nie może przyjąć tej rezerwacji:', 'Za ten termin nic nie płacisz. Wybierz inną godzinę albo zadzwoń do obiektu.');
    case 'rezerwacja_wygasla':
      return rezerwacja(d, `Brak odpowiedzi z obiektu: ${d.tytul}, ${d.data}`,
        'Obiekt nie odpowiedział na czas na Twoją prośbę:', 'Prośba wygasła i termin jest znowu wolny. Najszybciej ustalisz to telefonicznie.');
    case 'rezerwacja_odwolana':
      return rezerwacja(d, `Rezerwacja odwołana: ${d.tytul}, ${d.data}`,
        'Obiekt odwołał rezerwację:', 'Jeśli to niespodzianka, zadzwoń do obiektu.');
    case 'rezerwacja_zmieniona':
      return rezerwacja(d, `Zmiana rezerwacji: ${d.tytul}, ${d.data}`,
        'Obiekt zmienił Twoją rezerwację. Aktualny termin:', 'Jeśli nowy termin Ci nie pasuje, zadzwoń do obiektu.');

    case 'turniej_prosba_o_zasady':
      if (!d.turniej_nazwa || !d.tresc) return null;
      return { temat: `Prośba o zasady: ${d.turniej_nazwa}`, naglowek, bloki: [
        { typ: 'akapit', tekst: `${d.zapraszajacy || 'Organizator'} prosi o zasady, których Bojo nie ma w ustawieniach. Turniej: „${d.turniej_nazwa}”.` },
        { typ: 'akapit', tekst: d.tresc },
        { typ: 'przycisk', etykieta: 'Odpowiedz organizatorowi', opis: 'Obiecaliśmy, że damy znać. Odpowiedź wyślesz stąd:', url: `${cfg.strona}/admin/bledy` },
      ] };

    case 'turniej_zasady_gotowe':
      if (!d.turniej_nazwa || !d.tresc || !d.turniej_id) return null;
      return { temat: `Odpowiedź w sprawie zasad: ${d.turniej_nazwa}`, naglowek, bloki: [
        { typ: 'akapit', tekst: `Odpowiadamy na Twoją prośbę o niestandardowe zasady w turnieju „${d.turniej_nazwa}”:` },
        { typ: 'akapit', tekst: d.tresc },
        { typ: 'przycisk', etykieta: 'Otwórz zasady turnieju', opis: 'Zasady ustawisz w panelu turnieju:', url: `${cfg.strona}/turnieje/${d.turniej_id}/panel?tab=ustawienia` },
      ] };

    default:
      return null;
  }
}
