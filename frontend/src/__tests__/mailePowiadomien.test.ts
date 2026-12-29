import { describe, it, expect } from 'vitest';
import {
  type Dane, type Powod, doHtml, doTekstu, tresc,
} from '../../../supabase/functions/powiadom-goscia/tresc';

// Maile Bojo wychodzą w DWÓCH wersjach z jednego opisu treści (`tresc.ts`).
// Ten plik pilnuje trzech rzeczy, których nie widać po wysyłce testowej na
// jeden adres: że żaden powód nie zgubił wersji graficznej, że cudzy tytuł
// meczu nie wstrzyknie się do HTML-a i że obie wersje niosą tę samą treść.

const cfg = { strona: 'https://bojo.pl' };

const POWODY: Powod[] = [
  'zapis', 'zaakceptowano', 'odrzucono', 'oferta', 'odwolanie', 'zmiana',
  'jutro_grasz', 'zaloz_konto', 'powitanie',
  'mecz_odwolany', 'zmiana_terminu', 'zmiana_warunkow_meczu', 'mecz_przywrocony',
  // Migracja 169 (Z-1): poczta jako zapas dla kont bez pusha.
  'przypomnienie_o_meczu', 'reserve_claim_offered', 'zaproszenie_na_mecz',
  'po_meczu_do_domkniecia',
  // Migracja 192: zaproszenie do turnieju (pola turnieju dokłada `dane()`).
  'zaproszenie_do_turnieju',
  // Migracja 228: rezerwacja obiektu.
  'rezerwacja_prosba', 'rezerwacja_potwierdzona', 'rezerwacja_odmowa',
  'rezerwacja_wygasla', 'rezerwacja_odwolana', 'rezerwacja_zmieniona',
  // Migracja 230: niestandardowe zasady turnieju.
  'turniej_prosba_o_zasady', 'turniej_zasady_gotowe',
  // Migracja 244: skład na sparing bez konta.
  'sparing',
];

function dane(powod: Powod, nadpisz: Partial<Dane> = {}): Dane {
  return {
    powod,
    email: 'gracz@example.com',
    imie: 'Jan',
    event_id: 'aaaaaaaa-0000-4000-8000-00000000000a',
    tytul: 'Czwartkowa ligówka 7v7',
    data: '11.09.2026',
    godzina: '20:00',
    miejsce: 'Orlik Sołacz, ul. Niestachowska 8',
    koszt_grosz: 1500,
    na_rezerwie: false,
    token: '00000000-0000-4000-8000-0000000000ff',
    ...(powod === 'zaproszenie_do_turnieju'
      ? { turniej_nazwa: 'Gramy dla Marysi!', zapraszajacy: 'Franek', rola: 'prowadzacy', kod: 'ABCD1234' }
      : {}),
    ...(powod.includes('_zasady') ? { turniej_nazwa: 'Gramy dla Marysi!', turniej_id: 't1', zapraszajacy: 'Franek', tresc: 'Za wygraną po karnych dwa punkty.' } : {}),
    ...(powod === 'sparing' ? { sparing_id: 's1', druzyna: 'FC Winogrady', termin: '04.01 o 19:00, Orlik', kod: 'abc', tresc: 'Przypomnimy dzień przed.' } : {}),
    ...nadpisz,
  };
}

describe('maile — każdy powód ma obie wersje', () => {
  it.each(POWODY)('%s: temat, tekst i HTML nie są puste', (powod) => {
    const mail = tresc(dane(powod), cfg);
    expect(mail, `brak treści dla powodu ${powod}`).not.toBeNull();
    expect(mail!.temat.length).toBeGreaterThan(5);
    expect(doTekstu(mail!).length).toBeGreaterThan(80);
    expect(doHtml(mail!, cfg)).toContain('<!doctype html>');
  });

  it.each(POWODY)('%s: HTML niesie każdą linijkę tekstu', (powod) => {
    const mail = tresc(dane(powod), cfg)!;
    const html = doHtml(mail, cfg);
    // Zdania z wersji tekstowej muszą być w HTML-u — inaczej jedna wersja
    // mówi coś, czego druga nie mówi, a odbiorca dostaje losowo jedną z nich.
    for (const b of mail.bloki) {
      if (b.typ === 'akapit' || b.typ === 'drobne') expect(html).toContain(b.tekst.slice(0, 40));
      if (b.typ === 'przycisk' || b.typ === 'link') expect(html).toContain(b.url.replace(/&/g, '&amp;'));
    }
  });

  it('nieznany powód zwraca null, a nie pusty mail', () => {
    expect(tresc(dane('cos_nowego' as Powod), cfg)).toBeNull();
  });
});

describe('maile — bezpieczeństwo i domena', () => {
  it('tytuł meczu od użytkownika nie wstrzykuje HTML-a', () => {
    const mail = tresc(dane('zapis', { tytul: '<script>alert(1)</script> & "ligówka"' }), cfg)!;
    const html = doHtml(mail, cfg);
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('miejsce od użytkownika też przechodzi przez escape', () => {
    const mail = tresc(dane('zapis', { miejsce: 'Orlik <b>Sołacz</b>' }), cfg)!;
    expect(doHtml(mail, cfg)).not.toContain('<b>Sołacz</b>');
  });

  it('stopka prowadzi na domenę kanoniczną, nigdy na vercel.app', () => {
    const html = doHtml(tresc(dane('powitanie'), cfg)!, cfg);
    expect(html).toContain('bojo.pl');
    expect(html).not.toContain('vercel.app');
  });

  it('rok w stopce jest bieżący — nie zapisany na sztywno', () => {
    const html = doHtml(tresc(dane('powitanie'), cfg)!, cfg);
    expect(html).toContain(`© ${new Date().getFullYear()} Bojo`);
  });
});

describe('maile — treść mówi prawdę o stanie zapisu', () => {
  it('zapis czekający na akceptację NIE mówi „masz miejsce w składzie”', () => {
    const t = doTekstu(tresc(dane('zapis', { czeka_na_akceptacje: true }), cfg)!);
    expect(t).toContain('czeka na akceptację');
    expect(t).not.toContain('Masz miejsce w składzie');
  });

  it('zapis na rezerwę mówi o rezerwie, nie o składzie', () => {
    const mail = tresc(dane('zapis', { na_rezerwie: true }), cfg)!;
    expect(mail.temat).toContain('rezerw');
    expect(doTekstu(mail)).not.toContain('Masz miejsce w składzie');
  });

  it('mecz bez kosztu nie pokazuje ceny', () => {
    const t = doTekstu(tresc(dane('zapis', { koszt_grosz: null }), cfg)!);
    expect(t).not.toContain('zł od osoby');
  });

  it('konto bez imienia dostaje „Cześć!”, nigdy „Cześć null!”', () => {
    expect(doTekstu(tresc(dane('powitanie', { imie: null }), cfg)!)).toContain('Cześć!');
  });

  it('oferta bez okna czasowego nie obiecuje terminu, którego nie zna', () => {
    const t = doTekstu(tresc(dane('oferta', { oferta_do: null }), cfg)!);
    expect(t).toContain('jak najszybciej');
    expect(t).not.toContain('Masz czas do');
  });
});

describe('maile — droga wyjścia zależy od tego, czy odbiorca ma konto', () => {
  it('odbiorca z kontem dostaje link do meczu i sposób wyłączenia maili', () => {
    const t = doTekstu(tresc(dane('mecz_odwolany', { ma_konto: true }), cfg)!);
    expect(t).toContain('/wydarzenia/aaaaaaaa-0000-4000-8000-00000000000a');
    expect(t).toContain('/profil');
  });

  it('gość bez konta dostaje link do swojego wpisu, bez ustawień', () => {
    const t = doTekstu(tresc(dane('odwolanie'), cfg)!);
    expect(t).toContain('/gracz/przejmij/00000000-0000-4000-8000-0000000000ff');
    expect(t).not.toContain('/profil');
  });

  it('gość bez tokenu wraca na stronę meczu, a nie na pusty adres', () => {
    const t = doTekstu(tresc(dane('odwolanie', { token: null }), cfg)!);
    expect(t).toContain('/wydarzenia/aaaaaaaa-0000-4000-8000-00000000000a');
    expect(t).not.toContain('/gracz/przejmij/');
  });
});

// Notatka organizatora (migracja 142) — dopisek istnieje WYŁĄCZNIE przy
// odwołaniu i wyłącznie wtedy, gdy organizator faktycznie coś wpisał. Reszta
// powodów (`zapis`, `zmiana`, `jutro_grasz`…) nie ma z tym polem nic wspólnego
// — `Dane.notatka` nie jest tam nawet ustawiane w bazie (patrz `142`).
describe('maile — notatka organizatora przy odwołaniu', () => {
  it('pojawia się w obu wersjach, gdy organizator ją wpisał', () => {
    const mail = tresc(dane('mecz_odwolany', { notatka: 'Boisko zalane, szukamy zastępczego terminu.' }), cfg)!;
    expect(doTekstu(mail)).toContain('Boisko zalane, szukamy zastępczego terminu.');
    expect(doHtml(mail, cfg)).toContain('Boisko zalane, szukamy zastępczego terminu.');
  });

  it('działa też dla gościa bez konta (powód "odwolanie")', () => {
    const t = doTekstu(tresc(dane('odwolanie', { notatka: 'Gramy w innym terminie, damy znać.' }), cfg)!);
    expect(t).toContain('Gramy w innym terminie, damy znać.');
  });

  it('bez notatki mail nie dostaje pustego akapitu', () => {
    const bezPola = doTekstu(tresc(dane('mecz_odwolany'), cfg)!);
    const zPustym = doTekstu(tresc(dane('mecz_odwolany', { notatka: '' }), cfg)!);
    const zSamaSpacja = doTekstu(tresc(dane('mecz_odwolany', { notatka: '   ' }), cfg)!);
    expect(bezPola).not.toContain('Wiadomość od organizatora');
    expect(zPustym).not.toContain('Wiadomość od organizatora');
    expect(zSamaSpacja).not.toContain('Wiadomość od organizatora');
  });

  it('nie zaśmieca maili o innych powodach', () => {
    // `notatka` w danych innego powodu nie powinno się zdarzyć w praniu, ale
    // gdyby się zdarzyło (np. przez pomyłkę w payloadzie), treść dla `zapis`
    // i `jutro_grasz` w ogóle nie czyta tego pola.
    const t = doTekstu(tresc(dane('zapis', { notatka: 'coś tam' } as Partial<Dane>), cfg)!);
    expect(t).not.toContain('Wiadomość od organizatora');
  });
});

// Poczta jako ZAPAS dla kont bez pusha (migracja 169, Z-1,
// docs/faza1-runda10-plan.md) — cztery istniejące powody dostają teraz
// mailowy odpowiednik dzwonka/pusha.
describe('maile — poczta jako zapas bez pusha (Z-1)', () => {
  it('przypomnienie_o_meczu: gracz dostaje treść o graniu, nie o organizowaniu', () => {
    const t = doTekstu(tresc(dane('przypomnienie_o_meczu'), cfg)!);
    expect(t).toContain('Jutro masz mecz');
    expect(t).toContain('Wypisz się w Bojo');
  });

  it('przypomnienie_o_meczu: organizator dostaje inny temat i treść dzwonka, gdy jest', () => {
    const mail = tresc(dane('przypomnienie_o_meczu', {
      organizator: true, tresc: 'Brakuje 2 (12/14).',
    }), cfg)!;
    expect(mail.temat).toContain('Jutro Twój mecz');
    const t = doTekstu(mail);
    expect(t).toContain('Jutro organizujesz mecz');
    expect(t).toContain('Brakuje 2 (12/14).');
  });

  it('przypomnienie_o_meczu: organizator bez treści z dzwonka nie dostaje pustego akapitu', () => {
    const t = doTekstu(tresc(dane('przypomnienie_o_meczu', { organizator: true }), cfg)!);
    expect(t).not.toMatch(/\n\n\n/);
  });

  it('reserve_claim_offered: przycisk inny niż dla gościa („oferta”), link wraca do meczu bez tokenu', () => {
    const mail = tresc(dane('reserve_claim_offered', { token: null }), cfg)!;
    expect(doHtml(mail, cfg)).toContain('Wchodzę? Potwierdź w Bojo');
    expect(doTekstu(mail)).toContain('/wydarzenia/aaaaaaaa-0000-4000-8000-00000000000a');
  });

  it('zaproszenie_na_mecz: niesie zdanie z dzwonka (kto zaprasza)', () => {
    const t = doTekstu(tresc(dane('zaproszenie_na_mecz', {
      tresc: 'Jan Kowalski zaprosił Cię na kolejny mecz.',
    }), cfg)!);
    expect(t).toContain('Jan Kowalski zaprosił Cię na kolejny mecz.');
  });

  it('po_meczu_do_domkniecia: ma przycisk do meczu i zdanie z dzwonka', () => {
    const mail = tresc(dane('po_meczu_do_domkniecia', {
      tresc: 'Mecz rozegrany. Odhacz wpłaty w rozliczeniu.',
    }), cfg)!;
    expect(doTekstu(mail)).toContain('Mecz rozegrany. Odhacz wpłaty w rozliczeniu.');
    expect(doHtml(mail, cfg)).toContain('Otwórz mecz');
  });
});

describe('zaproszenie do turnieju (192)', () => {
  it('tylko wyniki: przycisk „Dołącz do wpisywania wyników” z linkiem zaproszenia', () => {
    const m = tresc(dane('zaproszenie_do_turnieju'), cfg)!;
    expect(m.temat).toBe('Franek zaprasza Cię do wpisywania wyników: Gramy dla Marysi!');
    expect(doHtml(m, cfg)).toContain('Dołącz do wpisywania wyników');
    expect(doTekstu(m)).toContain('https://bojo.pl/o/ABCD1234');
    expect(doHtml(m, cfg)).toContain('https://bojo.pl/o/ABCD1234');
  });
  it('współorganizator: inna rola w temacie i na przycisku', () => {
    const m = tresc(dane('zaproszenie_do_turnieju', { rola: 'wspolorganizator' }), cfg)!;
    expect(m.temat).toContain('współorganizowania');
    expect(doHtml(m, cfg)).toContain('Dołącz jako współorganizator');
  });
  it('bez linku nie ma maila', () => {
    expect(tresc(dane('zaproszenie_do_turnieju', { kod: undefined }), cfg)).toBeNull();
  });
});
