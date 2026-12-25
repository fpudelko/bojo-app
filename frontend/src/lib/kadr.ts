// KADROWANIE OKŁADEK (2026-12-25, uwaga właściciela: plakat turnieju ucinał
// się w pół napisu). Do storage idą DWA pliki: kadr pod `sciezka` i całe
// zdjęcie pod `sciezka-oryginal`. W bazie zostaje jeden adres kadru,
// z proporcją w parametrze `kadr`, więc listy i miniatury nie wiedzą
// o niczym, a podgląd sam znajduje oryginał. Adres bez `kadr` to okładka
// sprzed tej zmiany: plik jest wtedy całym zdjęciem.
export const DOPISEK_ORYGINALU = '-oryginal';

const MIN_PROPORCJA = 0.4;
const MAKS_PROPORCJA = 5;
export const MAKS_ZOOM = 5;

export interface Rozmiar { w: number; h: number }
export interface Kadr {
  /** 1 = największy wycinek o danej proporcji, jaki mieści się w zdjęciu. */
  zoom: number;
  /** Środek wycinka w pikselach zdjęcia. */
  cx: number;
  cy: number;
}
export interface Prostokat { x: number; y: number; w: number; h: number }

const ogranicz = (n: number, min: number, maks: number) => Math.min(maks, Math.max(min, n));

/** Proporcja „całego zdjęcia”; skrajnie wąskie i szerokie są przycinane. */
export function proporcjaZdjecia({ w, h }: Rozmiar): number {
  return ogranicz(w / h, MIN_PROPORCJA, MAKS_PROPORCJA);
}

/** Wycinek zdjęcia odpowiadający kadrowi; nigdy nie wychodzi poza zdjęcie. */
export function prostokatKadru(img: Rozmiar, proporcja: number, kadr: Kadr): Prostokat {
  const zoom = ogranicz(kadr.zoom, 1, MAKS_ZOOM);
  const szer = Math.min(img.w, img.h * proporcja) / zoom;
  const wys = szer / proporcja;
  return {
    x: ogranicz(kadr.cx - szer / 2, 0, Math.max(0, img.w - szer)),
    y: ogranicz(kadr.cy - wys / 2, 0, Math.max(0, img.h - wys)),
    w: szer,
    h: wys,
  };
}

/** Sprowadza kadr w granice zdjęcia: bez tego przeciąganie „za krawędź”
 *  zbierałoby się w stanie i ruch z powrotem przez chwilę nic nie robił. */
export function wGranicach(img: Rozmiar, proporcja: number, kadr: Kadr): Kadr {
  const p = prostokatKadru(img, proporcja, kadr);
  return { zoom: ogranicz(kadr.zoom, 1, MAKS_ZOOM), cx: p.x + p.w / 2, cy: p.y + p.h / 2 };
}

export function adresKadru(publicznyUrl: string, proporcja: number, wersja: number): string {
  return `${publicznyUrl}?t=${wersja}&kadr=${proporcja.toFixed(3)}`;
}

/** Proporcja zapisana w adresie okładki; `null` dla okładek bez kadru. */
export function proporcjaZAdresu(url: string): number | null {
  const n = Number(/[?&]kadr=([\d.]+)/.exec(url)?.[1]);
  return n >= MIN_PROPORCJA && n <= MAKS_PROPORCJA ? n : null;
}

/** Adres całego, nieprzyciętego zdjęcia. */
export function adresOryginalu(url: string): string {
  if (proporcjaZAdresu(url) === null) return url;
  const [sciezka, parametry] = url.split('?');
  return `${sciezka}${DOPISEK_ORYGINALU}?${parametry}`;
}
