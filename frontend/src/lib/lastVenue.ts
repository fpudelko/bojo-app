// Ostatnio użyte boisko — propozycja przy tworzeniu kolejnego meczu.
//
// Organizator gra zwykle wciąż w tym samym miejscu, a szkic kreatora
// (`lib/eventDraft.ts`) tego nie pokrywa: żyje 12 h i jest kasowany zaraz po
// publikacji, czyli dokładnie wtedy, gdy „to samo boisko co ostatnio" zaczyna
// mieć sens.
//
// Świadomie PROPOZYCJA, nie automatyczne wstawienie. Miejsce meczu wybrane po
// cichu za organizatora to najgorsza pomyłka do przeoczenia — widać ją dopiero
// wtedy, gdy ekipa stoi pod złym boiskiem.

const KLUCZ = 'bojo_ostatnie_boisko_v1';
/** Lista kilku ostatnich (przegląd Lovable 21.12, P4): krok „Gdzie gracie?”
 *  zaczyna od listy, a ekipa grywa czasem na dwóch, trzech boiskach. */
const KLUCZ_LISTY = 'bojo_ostatnie_boiska_v2';
/** Trzy mieszczą się nad listą „w pobliżu” bez przewijania na telefonie. */
export const MAKS_OSTATNICH = 3;

/** 60 dni. Boisko sprzed kwartału to już nie „ostatnio", tylko zgadywanie. */
const TTL_MS = 60 * 24 * 60 * 60 * 1000;

export interface OstatnieBoisko {
  id: string;
  name: string;
  lat: number;
  lng: number;
  address: string;
  ts: number;
}

/** Zapis po udanej publikacji. Tylko dla boisk z katalogu — pinezka postawiona
 *  ręcznie nie ma `id`, więc nie da się jej później rzetelnie odtworzyć. */
export function zapiszOstatnieBoisko(v: Omit<OstatnieBoisko, 'ts'>): void {
  try {
    const wpis = { ...v, ts: Date.now() };
    localStorage.setItem(KLUCZ, JSON.stringify(wpis));
    const lista = [wpis, ...wczytajOstatnieBoiska().filter((b) => b.id !== v.id)].slice(0, MAKS_OSTATNICH);
    localStorage.setItem(KLUCZ_LISTY, JSON.stringify(lista));
  } catch {
    /* tryb prywatny potrafi rzucić — brak propozycji nikomu nie szkodzi */
  }
}

export function wczytajOstatnieBoisko(): OstatnieBoisko | null {
  try {
    const raw = localStorage.getItem(KLUCZ);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OstatnieBoisko>;
    if (!parsed.id || !parsed.name || parsed.lat == null || parsed.lng == null || !parsed.ts) return null;
    if (Date.now() - parsed.ts > TTL_MS) return null;
    return parsed as OstatnieBoisko;
  } catch {
    return null;
  }
}

function poprawne(b: Partial<OstatnieBoisko> | null | undefined): b is OstatnieBoisko {
  return !!b && !!b.id && !!b.name && b.lat != null && b.lng != null && !!b.ts && Date.now() - b.ts <= TTL_MS;
}

/** Kilka ostatnich boisk, od najświeższego. Gdy listy jeszcze nie ma (zapis
 *  sprzed 2026-12-21), wraca pojedyncze boisko z klucza v1. */
export function wczytajOstatnieBoiska(): OstatnieBoisko[] {
  try {
    const raw = localStorage.getItem(KLUCZ_LISTY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<OstatnieBoisko>[];
      if (Array.isArray(parsed)) return parsed.filter(poprawne).slice(0, MAKS_OSTATNICH);
    }
  } catch {
    /* uszkodzony wpis: jak brak listy */
  }
  const jedno = wczytajOstatnieBoisko();
  return jedno ? [jedno] : [];
}
