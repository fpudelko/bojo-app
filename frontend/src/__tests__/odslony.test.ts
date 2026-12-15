import { describe, expect, it } from 'vitest';
import {
  adresBezZrodla, czyAutomat, czyDalejZnak, hostOdsylajacy, ipZNaglowka, kampaniaZAdresu, numerOdslony,
  urzadzenieZ, zDopiskiemZrodla,
} from '@/lib/odslony';
import {
  czasCzytelnie, dodajDni, godzinyDnia, krotkaData, najlepszyDzien, nazwaHosta, nazwaPodstrony, procent, zakresDni, zbijHosty,
} from '@/lib/analitykaRaporty';

describe('dopisek źródła w kodzie QR', () => {
  it('dokłada ?z= i zachowuje resztę adresu', () => {
    expect(zDopiskiemZrodla('https://bojo.pl/turnieje/x-13-12-2026', 'qr-plakat'))
      .toBe('https://bojo.pl/turnieje/x-13-12-2026?z=qr-plakat');
    expect(zDopiskiemZrodla('https://bojo.pl/turnieje/x?tab=mecze#m3', 'qr-ekran'))
      .toBe('https://bojo.pl/turnieje/x?tab=mecze&z=qr-ekran#m3');
  });
  it('nie psuje tekstu, który nie jest adresem', () => {
    expect(zDopiskiemZrodla('nie adres', 'qr-plakat')).toBe('nie adres');
  });
});

describe('kampania z adresu', () => {
  it('najpierw nasze ?z=, potem utm', () => {
    expect(kampaniaZAdresu('?z=qr-plakat&utm_source=fb')).toBe('qr-plakat');
    expect(kampaniaZAdresu('?utm_source=Facebook&utm_campaign=Lubon')).toBe('facebook/lubon');
    expect(kampaniaZAdresu('?utm_source=newsletter')).toBe('newsletter');
    expect(kampaniaZAdresu('?tab=mecze')).toBeNull();
  });
  it('odrzuca śmieci w ?z=', () => {
    expect(kampaniaZAdresu('?z=<script>')).toBeNull();
  });
  it('po odczycie ?z= znika z adresu, reszta zostaje', () => {
    expect(adresBezZrodla('?z=qr-plakat')).toBe('');
    expect(adresBezZrodla('?tab=tabela&z=qr-ekran')).toBe('?tab=tabela');
    expect(adresBezZrodla('?tab=tabela')).toBe('?tab=tabela');
  });
});

describe('nagłówki', () => {
  it('host bez www, null przy pustym referrerze', () => {
    expect(hostOdsylajacy('https://www.google.com/search?q=bojo')).toBe('google.com');
    expect(hostOdsylajacy('https://l.facebook.com/l.php?u=x')).toBe('l.facebook.com');
    expect(hostOdsylajacy('')).toBeNull();
    expect(hostOdsylajacy('zepsuty')).toBeNull();
  });
  it('pierwsze IP z x-forwarded-for to klient', () => {
    expect(ipZNaglowka('203.0.113.7, 10.0.0.1')).toBe('203.0.113.7');
    expect(ipZNaglowka(null, '198.51.100.2')).toBe('198.51.100.2');
    expect(ipZNaglowka('', null)).toBeNull();
  });
  it('urządzenie z przeglądarki', () => {
    expect(urzadzenieZ('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148')).toBe('telefon');
    expect(urzadzenieZ('Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari/537.36')).toBe('telefon');
    expect(urzadzenieZ('Mozilla/5.0 (Linux; Android 13; SM-X200) Safari/537.36')).toBe('tablet');
    expect(urzadzenieZ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120')).toBe('komputer');
    expect(urzadzenieZ('', 390)).toBe('telefon');
  });
  it('automaty i podglądy linków nie są liczone', () => {
    expect(czyAutomat('Mozilla/5.0 (compatible; Googlebot/2.1)')).toBe(true);
    expect(czyAutomat('facebookexternalhit/1.1')).toBe(true);
    expect(czyAutomat('Mozilla/5.0 HeadlessChrome/120')).toBe(true);
    expect(czyAutomat('')).toBe(true);
    expect(czyAutomat('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Mobile Safari')).toBe(false);
  });
});

describe('raporty', () => {
  it('zakres dni kończy się dziś, przez granicę miesiąca', () => {
    expect(zakresDni(1, '2026-12-15')).toEqual({ od: '2026-12-15', do: '2026-12-15' });
    expect(zakresDni(7, '2026-12-03')).toEqual({ od: '2026-11-27', do: '2026-12-03' });
    expect(dodajDni('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('Facebook i jego przekierowania to jedna pozycja', () => {
    expect(nazwaHosta('l.facebook.com')).toBe('Facebook');
    expect(nazwaHosta('m.facebook.com')).toBe('Facebook');
    expect(nazwaHosta('google.pl')).toBe('Google');
    expect(zbijHosty([
      { host: 'l.facebook.com', goscie: 5 }, { host: 'm.facebook.com', goscie: 3 }, { host: 'poma-gramy.pl', goscie: 4 },
    ])).toEqual([{ nazwa: 'Facebook', goscie: 8 }, { nazwa: 'poma-gramy.pl', goscie: 4 }]);
  });
  it('godziny dnia mają 24 pozycje z zerami', () => {
    const g = godzinyDnia([
      { dzien: '2026-12-13', godzina: 9, goscie: 40, odslony: 90 },
      { dzien: '2026-12-12', godzina: 9, goscie: 2, odslony: 2 },
    ], '2026-12-13');
    expect(g).toHaveLength(24);
    expect(g[9].goscie).toBe(40);
    expect(g[10].goscie).toBe(0);
  });
  it('najlepszy dzień, procent bez dzielenia przez zero', () => {
    expect(najlepszyDzien([{ dzien: 'a', goscie: 3 }, { dzien: 'b', goscie: 9 }, { dzien: 'c', goscie: 9 }])).toBe('b');
    expect(najlepszyDzien([])).toBeNull();
    expect(procent(1, 3)).toBe(33);
    expect(procent(1, 0)).toBeNull();
  });
  it('nazwy podstron po polsku', () => {
    expect(nazwaPodstrony('info', 'tabela')).toBe('Strona turnieju · Tabela');
    expect(nazwaPodstrony('info', null)).toBe('Strona turnieju');
    expect(nazwaPodstrony('panel', 'prowadz')).toBe('Panel organizatora · Prowadź');
    expect(nazwaPodstrony('panel', 'statystyki')).toBe('Panel organizatora · Statystyki');
    expect(krotkaData('2026-12-13')).toBe('nd 13.12');
    expect(krotkaData('2026-12-13T00:00:00')).toBe('nd 13.12');
  });
});

describe('czas na stronie (217)', () => {
  it('zwykła strona: znak życia przez pierwsze 30 minut', () => {
    expect(czyDalejZnak('/turnieje/x', 60)).toBe(true);
    expect(czyDalejZnak('/turnieje/x', 30 * 60)).toBe(false);
  });

  it('ekran turniejowy na telewizorze: do 12 godzin', () => {
    expect(czyDalejZnak('/turnieje/x/ekran', 5 * 3600)).toBe(true);
    expect(czyDalejZnak('/turnieje/x/ekran', 12 * 3600)).toBe(false);
    expect(czyDalejZnak('/turnieje/ekranowy-puchar', 31 * 60)).toBe(false);
  });

  it('numer wejścia tylko jako dodatnia liczba całkowita', () => {
    expect(numerOdslony({ id: 42 })).toBe(42);
    expect(numerOdslony({ id: '42' })).toBe(42);
    expect(numerOdslony({ id: null })).toBeNull();
    expect(numerOdslony({ id: -1 })).toBeNull();
    expect(numerOdslony({ id: 1.5 })).toBeNull();
    expect(numerOdslony(null)).toBeNull();
  });

  it('wysłany link ma własny dopisek', () => {
    expect(zDopiskiemZrodla('https://bojo.pl/d/ABC', 'link')).toBe('https://bojo.pl/d/ABC?z=link');
    expect(kampaniaZAdresu('?z=link')).toBe('link');
  });

  it('czas po ludzku', () => {
    expect(czasCzytelnie(45)).toBe('45 s');
    expect(czasCzytelnie(190)).toBe('3 min 10 s');
    expect(czasCzytelnie(120)).toBe('2 min');
    expect(czasCzytelnie(7500)).toBe('2 h 5 min');
    expect(czasCzytelnie(null)).toBe('brak');
  });
});
