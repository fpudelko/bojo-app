import { describe, it, expect } from 'vitest';
import { LIMIT, doAscii, trescSms, wynikSmsapi, type DaneSms, type Powod } from '../../../supabase/functions/wyslij-sms/tresc';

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

describe('odpowiedź SMSAPI', () => {
  it('sukces niesie identyfikator i liczbę części', () => {
    expect(wynikSmsapi({ count: 1, parts: 1, list: [{ id: 'ABC', status: 'QUEUE', error: null }] }))
      .toEqual({ ok: true, id: 'ABC', czesci: 1 });
  });
  it('błąd rozpoznaje po treści, nie po kodzie HTTP', () => {
    expect(wynikSmsapi({ error: 101, message: 'Authorization failed' }).ok).toBe(false);
    expect(wynikSmsapi({ list: [{ error: 13 }] }).ok).toBe(false);
    expect(wynikSmsapi(null).ok).toBe(false);
  });
});
