import { plural, withCount } from '@/lib/plural';

// Akapity bezpośredniej odpowiedzi dla hubów katalogu boisk — `/boiska/[sport]`
// i `/boiska/woj/[wojewodztwo]`. Wzorem `content/miasta.ts#zdanieOKatalogu()`:
// generowane z danych, nie z JSX, żeby dało się testować bez renderowania
// i żeby liczba w tekście była zawsze tą, którą strona faktycznie policzyła
// (zapytaniem `count: 'exact'` w page.tsx), nie osobnym literałem.
//
// Do 2026-08-24 obie strony miały pod H1 wyłącznie jedną linijkę
// „Znalezionych obiektów: N" — dla wyszukiwarki to strona listingowa bez
// treści, dokładnie ten typ, który przegrywa z serwisem opisującym, co jest
// na liście. Ten sam akapit mówi też wprost, czym Bojo NIE jest (patrz
// content/miasta.ts#CZYM_BOJO_NIE_JEST) — bez tego zdania model generatywny
// myli hub katalogu z systemem rezerwacji obiektów.

/** „jest 1 obiekt” / „są 3 obiekty” / „jest 12 obiektów” (audyt Lovable, E3:
 *  małe miejscowości dawały „jest 1 obiektów”). Orzeczenie idzie za liczbą:
 *  forma „few” (2-4, 22-24…) bierze „są”, pozostałe „jest”. */
function jestObiektow(ile: number, one: string, few: string, many: string): string {
  const forma = plural(ile, one, few, many);
  return `${forma === few && ile !== 1 ? 'są' : 'jest'} ${withCount(ile, one, few, many)}`;
}

export function wstepHubuSportu(ile: number, dopelniaczSportu: string): string {
  return (
    `W katalogu Bojo ${jestObiektow(ile, 'obiekt', 'obiekty', 'obiektów')} do gry w ${dopelniaczSportu}: od orlików ` +
    'i boisk osiedlowych po hale. Dane pochodzą z OpenStreetMap, a szczegóły takie ' +
    'jak nawierzchnia i oświetlenie potwierdzają gracze przy poszczególnych obiektach. ' +
    'Bojo nie wynajmuje tych obiektów: służy do zebrania składu na termin, który już masz.'
  );
}

export function wstepHubuWojewodztwa(ile: number, wojewodztwoLabel: string): string {
  return (
    `W katalogu Bojo ${jestObiektow(ile, 'obiekt sportowy', 'obiekty sportowe', 'obiektów sportowych')} w województwie ${wojewodztwoLabel}: ` +
    'od orlików i boisk osiedlowych po hale. Dane pochodzą z OpenStreetMap, ' +
    'a szczegóły takie jak nawierzchnia i oświetlenie potwierdzają gracze przy ' +
    'poszczególnych obiektach. Bojo nie wynajmuje tych obiektów: służy do zebrania ' +
    'składu na termin, który już masz.'
  );
}

/** `/boiska/[sport]/[miasto]` (roadmapa poz. 20) — warstwa między hubem
 *  krajowym a wojewódzkim. "w miejscowości X", nie "w X": miejscownik wymaga
 *  odmiany, której nie da się wyprowadzić regułą dla stu miast priorytetowych
 *  bez słownika odmian. Tu X to zawsze prawdziwe miasto z listy; strona
 *  obiektu bierze `city` z importu OSM (bywa dzielnicą), więc daje je
 *  w nawiasie (content/opisObiektu.ts). */
export function wstepHubuSportuMiasta(ile: number, dopelniaczSportu: string, miasto: string): string {
  return (
    `W katalogu Bojo ${jestObiektow(ile, 'obiekt', 'obiekty', 'obiektów')} do gry w ${dopelniaczSportu} w miejscowości ${miasto}: ` +
    'od orlików i boisk osiedlowych po hale. Dane pochodzą z OpenStreetMap, ' +
    'a szczegóły takie jak nawierzchnia i oświetlenie potwierdzają gracze przy ' +
    'poszczególnych obiektach. Bojo nie wynajmuje tych obiektów: służy do zebrania ' +
    'składu na termin, który już masz.'
  );
}
