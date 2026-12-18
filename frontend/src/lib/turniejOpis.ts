import { format, parseISO } from 'date-fns';
import { pl } from 'date-fns/locale';
import { withCount } from './plural';
import { etykietaWpisowego } from './turniejWpisowe';

/**
 * Czy opis od organizatora nadaje się na opis linku.
 *
 * POWÓD, DLA KTÓREGO TA FUNKCJA ISTNIEJE: do 2026-09-23 opis linku brał
 * `turnieje.opis` wprost. Na produkcji dało to podgląd na WhatsAppie o treści
 * „[TUR] SPRAWDŹ: plakietka „Na żywo" na karcie meczu…", czyli wewnętrzną
 * notatkę z seedu, pokazaną dwudziestu kapitanom jako pierwsza rzecz o
 * turnieju. Jedno zdanie, które załatwia wrażenie „projekt weekendowy".
 *
 * Odrzucamy treść zaczynającą się od znacznika w nawiasie kwadratowym (tak
 * wyglądają WSZYSTKIE markery seedowe: [TUR], [REG], [TEST]…) oraz notatki
 * zaczynające się od „SPRAWDŹ". Nie próbujemy być mądrzejsi: opis pisany przez
 * człowieka do ludzi nie zaczyna się w ten sposób.
 */
export function opisNadajeSie(opis: string | null | undefined): boolean {
  const t = opis?.trim();
  if (!t) return false;
  if (t.startsWith('[')) return false;
  if (/^SPRAWDŹ/i.test(t)) return false;
  return true;
}

/** Górna granica opisu: tyle mniej więcej pokazuje Google pod tytułem,
 *  a komunikatory i tak ucinają wcześniej. */
export const DLUGOSC_OPISU = 160;

const ZAKONCZENIE = 'Zapisy, terminarz i wyniki na żywo w Bojo.';

/**
 * Opis linku i wyniku w Google, budowany WYŁĄCZNIE z danych turnieju.
 *
 * Do 2026-12-18 na końcu doklejany był cały opis od organizatora: 800-1300
 * znaków z emoji, enterami i adresami e-mail, a zdania z danych zaczynały się
 * małą literą („…do 10 drużyn. bez wpisowego. start 6 stycznia…”; przegląd
 * bojo.pl). Dziś trzy krótkie zdania: kiedy i gdzie, skala i koszt, co
 * znajdziesz w Bojo. Pierwsze broni się samo, bo komunikatory ucinają opis
 * po kilkudziesięciu znakach. Wolny tekst organizatora zostaje na stronie.
 */
export function opisTurnieju(t: {
  sport: string;
  max_druzyn: number;
  wpisowe_grosz: number | null;
  wpisowe_bez_kwoty?: boolean | null;
  data_startu: string;
  data_konca?: string | null;
  godzina_startu: string | null;
  miejsce_nazwa: string | null;
  miasto: string | null;
  /** Accepted and deliberately ignored: the organiser's free text stays on the page. */
  opis?: string | null;
}): string {
  // Sport przychodzi z bazy małą literą; podnosimy tylko pierwszy znak.
  const sport = t.sport.charAt(0).toUpperCase() + t.sport.slice(1);

  const data = (iso: string, wzor: string) => {
    try { return format(parseISO(iso), wzor, { locale: pl }); } catch { return iso; }
  };
  // Liga albo turniej na kilka dni: zakres dat zamiast godziny startu.
  let kiedy: string;
  if (t.data_konca && t.data_konca > t.data_startu) {
    kiedy = `od ${data(t.data_startu, 'd MMMM')} do ${data(t.data_konca, 'd MMMM')}`;
  } else {
    // „9:00”, nie „09:00”: tak się mówi i tak pisze reszta Bojo w zdaniach.
    const godzina = t.godzina_startu ? String(t.godzina_startu).slice(0, 5).replace(/^0(?=\d:)/, '') : '';
    kiedy = `${data(t.data_startu, 'EEEE d MMMM')}${godzina ? ` o ${godzina}` : ''}`;
  }

  // Brak miejsca mówi o sobie, zamiast milczeć: to pierwsze, czego szuka
  // kapitan, a cisza czyta się jak turniej wymyślony na próbę.
  const miasto = t.miasto?.trim();
  const miejsce = t.miejsce_nazwa?.trim();
  // Miasto z przodu, bo po nim szuka się w Google; bez powtórzenia, gdy
  // nazwa obiektu już je zawiera („Hala MOSiR Poznań”).
  const gdzie = miasto && miejsce
    ? (miejsce.toLowerCase().includes(miasto.toLowerCase()) ? miejsce : `${miasto}, ${miejsce}`)
    : miejsce || miasto || 'miejsce jeszcze nieustalone';

  // „do {max} drużyn”, nie samo „{max} drużyn”: opis nie zna bieżącego
  // licznika, a sama liczba czytała się jak liczba JUŻ zapisanych (audyt 4).
  const skala = `Do ${withCount(t.max_druzyn, 'drużyny', 'drużyn', 'drużyn')}, ${etykietaWpisowego({
    wpisoweGrosze: t.wpisowe_grosz, wpisoweBezKwoty: t.wpisowe_bez_kwoty,
  }).toLowerCase()}.`;

  const zDanych = `${sport}, ${kiedy}, ${gdzie}. ${skala}`;
  return zDanych.length + 1 + ZAKONCZENIE.length <= DLUGOSC_OPISU ? `${zDanych} ${ZAKONCZENIE}` : zDanych;
}
