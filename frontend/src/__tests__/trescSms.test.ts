import { describe, it, expect } from 'vitest';
import { LIMIT, doAscii, opisKonta, trescKodu, trescSms, wynikSzybkiSms, zadanieSms, type DaneSms, type Powod } from '../../../supabase/functions/wyslij-sms/tresc';

const TOKEN = '5a5a5a5a-0000-4000-8000-000000000001';
const dane = (z: Partial<DaneSms> = {}): DaneSms => ({
  id: 'x', numer: '48501234567', powod: 'odwolanie', tytul: 'Gierka czwartkowa',
  data: '14.01', godzina: '18:00', miejsce: 'Orlik Winogrady', token: TOKEN, ...z,
});
const POWODY: Powod[] = ['odwolanie', 'przywrocenie', 'zmiana', 'oferta'];

describe('treść SMS', () => {
  it.each(POWODY)('„%s”: jedna część, czyste ASCII i cały link, nawet przy najdłuższych danych', (powod) => {
    const sms = trescSms(dane({
      powod, od_organizatora: true, oferta_do: '14.01 16:40',
      tytul: 'Żółta łódź i źdźbło „na wieczór” 🏐 '.repeat(5),
      miejsce: 'Ośrodek Sportu i Rekreacji Łęczyca '.repeat(5),
    }))!;
    expect(sms.length).toBeLessThanOrEqual(LIMIT);
    expect(sms).toMatch(/^[\x20-\x7e]+$/);
    expect(sms).toContain(`bojo.pl/gracz/przejmij/${TOKEN}`);
  });

  it('typowe odwołanie i zmiana mówią, co i kiedy', () => {
    expect(trescSms(dane())).toBe(`Bojo: mecz ODWOLANY. Gierka czwartkowa, 14.01 18:00. bojo.pl/gracz/przejmij/${TOKEN}`);
    expect(trescSms(dane({ powod: 'zmiana' })))
      .toBe(`Bojo: ZMIANA. Gierka czwartkowa: teraz 14.01 18:00, Orlik Winogrady. bojo.pl/gracz/przejmij/${TOKEN}`);
  });

  it('pierwszy SMS do osoby dopisanej mówi, skąd mamy numer', () => {
    expect(trescSms(dane({ od_organizatora: true }))).toContain('Numer od organizatora.');
  });

  it('adresy stron z tytułu i miejsca nie przechodzą', () => {
    const sms = trescSms(dane({ powod: 'zmiana', tytul: 'Wygraj https://zle.pl/x teraz', miejsce: 'wejdź na oszust.com' }))!;
    expect(sms).not.toMatch(/zle\.pl|oszust\.com|https/);
  });

  it('polskie znaki zamienia, nie gubi', () => {
    expect(doAscii('Zażółć gęślą jaźń ŁÓDŹ')).toBe('Zazolc gesla jazn LODZ');
  });

  it('nieznany powód nic nie wysyła', () => {
    expect(trescSms(dane({ powod: 'reklama' as Powod }))).toBeNull();
  });
});

describe('kod potwierdzający numer', () => {
  it('jedna część, ASCII, sześć cyfr i żadnego linku', () => {
    const sms = trescKodu('012345')!;
    expect(sms).toContain('012345');
    expect(sms.length).toBeLessThanOrEqual(LIMIT);
    expect(sms).toMatch(/^[\x20-\x7e]+$/);
    expect(sms).not.toMatch(/bojo\.pl|http/);
  });
  it('nic poza sześcioma cyframi nie wychodzi', () => {
    expect(trescKodu('12345')).toBeNull();
    expect(trescKodu('wejdz na x.pl')).toBeNull();
  });
});

describe('sprawdzenie połączenia', () => {
  it('saldo i nadawca, bez danych właściciela konta', () => {
    const w = opisKonta(200, { credit: 12.5, currency: 'PLN', name: 'Jan Kowalski', login: 'jan' }, '-');
    expect(w.opis).toBe('Połączenie działa. Saldo: 12.5 PLN. Nadawca: domyślny bramki.');
  });
  it('zły token mówi, który sekret poprawić', () => {
    expect(opisKonta(401, null, 'bojo.pl').blad).toContain('GSMSERVICE_TOKEN');
  });
});

describe('żądanie do SzybkiSMS', () => {
  const id = 'b184c537-15ac-4b3f-86e1-a1aa3185ab88';

  it('identyfikator mieści się w 32 znakach, bo dłuższy bramka odrzuca z kodem 400', () => {
    const { cid, nr } = zadanieSms(id, '48500100200', 'x', 'bojo.pl').recipients;
    expect(cid).toBe('b184c53715ac4b3f86e1a1aa3185ab88');
    expect(cid.length).toBeLessThanOrEqual(32);
    expect(nr).toBe('+48500100200');
  });

  it('nadawca „-” znaczy nazwę domyślną bramki, czyli brak pola', () => {
    expect(zadanieSms(id, '48500100200', 'x', '-')).not.toHaveProperty('sender');
    expect(zadanieSms(id, '48500100200', 'x', 'bojo.pl')).toHaveProperty('sender', 'bojo.pl');
  });
});

describe('odpowiedź SzybkiSMS', () => {
  it('sukces niesie identyfikator i liczbę części', () => {
    expect(wynikSzybkiSms(200, [{ id: 43456, parts: 1, status_code: 'QUEUED' }])).toEqual({ ok: true, id: '43456', czesci: 1 });
  });
  it('odrzucenie z kodem HTTP 200 to błąd', () => {
    const w = wynikSzybkiSms(200, [{ id: 1, status_code: 'REJECTED', status_description: 'Brak środków' }]);
    expect(w.ok).toBe(false);
    expect(w.blad).toContain('Brak środków');
  });
  it('błąd żądania i śmieć zamiast odpowiedzi', () => {
    expect(wynikSzybkiSms(401, { title: 'Unauthorized' }).blad).toContain('401 Unauthorized');
    expect(wynikSzybkiSms(502, null).ok).toBe(false);
    expect(wynikSzybkiSms(200, []).ok).toBe(false);
  });
});
