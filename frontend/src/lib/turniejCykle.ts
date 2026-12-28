// Cykl turniejów (migracja 223): jedna impreza z plakatu, a w środku kilka
// turniejów, np. kategorie wiekowe. Strona `/cykl/<slug>` daje im wspólny link
// do zapisów; rozgrywki, limit i tabela zostają przy każdym turnieju osobno.
import { supabase } from './supabase';
import { zaktualizujJedenWiersz } from './zapytania';
import { toTurniej, przyjmujeZgloszenia } from './turnieje';
import { pelnaLista, stanTurnieju, stanZapisowTurnieju, terminMinal } from './turniejEtykiety';
import { kanonicznyOrigin } from './powrotPoLogowaniu';
import type { Turniej, TurniejCykl } from '@/types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toCykl(row: any): TurniejCykl {
  return {
    id: row.id,
    slug: row.slug,
    organizatorId: row.organizator_id,
    organizatorWidoczny: row.organizator_widoczny ?? undefined,
    nazwa: row.nazwa,
    opis: row.opis ?? undefined,
    miejsceNazwa: row.miejsce_nazwa ?? undefined,
    miejsceAdres: row.miejsce_adres ?? undefined,
    miasto: row.miasto ?? undefined,
    telefonZgloszen: row.telefon_zgloszen ?? undefined,
    okladkaUrl: row.okladka_url ?? undefined,
  };
}

export async function getCyklPoSlugu(slug: string): Promise<TurniejCykl | null> {
  const { data, error } = await supabase.from('turniej_cykle').select('*').eq('slug', slug).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toCykl(data) : null;
}

/** Cykle po id. Puste i powtórzone id odpadają; bez żadnego nie ma zapytania,
 *  więc lista bez cykli nie zależy od tego, czy migracja 223 już poszła. */
export async function getCykle(ids: readonly (string | undefined)[]): Promise<TurniejCykl[]> {
  const unikalne = Array.from(new Set(ids.filter((x): x is string => !!x)));
  if (unikalne.length === 0) return [];
  const { data, error } = await supabase.from('turniej_cykle').select('*').in('id', unikalne);
  if (error) throw new Error(error.message);
  return (data ?? []).map(toCykl);
}

/** Turnieje cyklu bez szkiców (organizator jeszcze ich nie pokazał). */
export async function getTurniejeCyklu(cyklId: string): Promise<Turniej[]> {
  const { data, error } = await supabase
    .from('turnieje')
    .select('*, turniej_druzyny(id, status)')
    .eq('cykl_id', cyklId)
    .neq('status', 'szkic')
    .order('data_startu', { ascending: true })
    .order('godzina_startu', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map(toTurniej);
}

/** Zdjęcie na stronie cyklu i jego kaflu; `null` zdejmuje. Organizator cyklu albo admin (RLS z 223). */
export async function setOkladkaCyklu(cyklId: string, url: string | null): Promise<void> {
  await zaktualizujJedenWiersz('turniej_cykle', cyklId, { okladka_url: url }, 'Nie udało się zapisać zdjęcia');
}

/** Pola formularza na stronie cyklu; puste = brak. */
export interface DaneCyklu {
  nazwa: string;
  opis: string;
  miejsceNazwa: string;
  miejsceAdres: string;
  miasto: string;
  telefonZgloszen: string;
}

/** Co poprawić przed zapisem; `null`, gdy wszystko w porządku. Granice jak w CHECK z migracji 223. */
export function bladDanychCyklu(d: DaneCyklu): string | null {
  const nazwa = d.nazwa.trim();
  if (nazwa.length < 3 || nazwa.length > 80) return 'Nazwa ma mieć od 3 do 80 znaków.';
  if (d.opis.trim().length > 4000) return 'Opis może mieć najwyżej 4000 znaków.';
  const telefon = d.telefonZgloszen.trim();
  if (telefon && (telefon.length > 30 || !/^\+?[\d\s()-]+$/.test(telefon) || telefon.replace(/\D/g, '').length < 9)) {
    return 'Podaj pełny numer telefonu, np. 600 100 200, albo zostaw puste pole.';
  }
  return null;
}

/** Zapis danych strony cyklu; oddaje pola do podmiany na ekranie. Slug (link z plakatu) zostaje. */
export async function zapiszDaneCyklu(
  cyklId: string, d: DaneCyklu,
): Promise<Pick<TurniejCykl, 'nazwa' | 'opis' | 'miejsceNazwa' | 'miejsceAdres' | 'miasto' | 'telefonZgloszen'>> {
  const wiersz = {
    nazwa: d.nazwa.trim(),
    opis: d.opis.trim() || null,
    miejsce_nazwa: d.miejsceNazwa.trim() || null,
    miejsce_adres: d.miejsceAdres.trim() || null,
    miasto: d.miasto.trim() || null,
    telefon_zgloszen: d.telefonZgloszen.trim() || null,
  };
  await zaktualizujJedenWiersz('turniej_cykle', cyklId, wiersz, 'Nie udało się zapisać zmian');
  return {
    nazwa: wiersz.nazwa,
    opis: wiersz.opis ?? undefined,
    miejsceNazwa: wiersz.miejsce_nazwa ?? undefined,
    miejsceAdres: wiersz.miejsce_adres ?? undefined,
    miasto: wiersz.miasto ?? undefined,
    telefonZgloszen: wiersz.telefon_zgloszen ?? undefined,
  };
}

const BRAK_231 = 'Ta funkcja jeszcze nie działa na tej bazie (brak migracji 231).';

export interface ZmianaCyklu {
  /** Konto, które zostaje organizatorem każdego turnieju cyklu. */
  email?: string;
  organizatorWidoczny?: boolean;
  widocznosc?: 'publiczny' | 'na_link';
}

/** Admin: ustawienia wszystkich turniejów cyklu naraz (231). Bez pola nic się nie zmienia. */
export async function ustawCykl(cyklId: string, zmiana: ZmianaCyklu): Promise<void> {
  const { error } = await supabase.rpc('ustaw_cykl', {
    p_cykl: cyklId,
    p_email: zmiana.email?.trim() || null,
    p_organizator_widoczny: zmiana.organizatorWidoczny ?? null,
    p_widocznosc: zmiana.widocznosc ?? null,
  });
  if (error) {
    throw new Error(error.code === 'PGRST202' ? BRAK_231 : error.message);
  }
}

export interface ZaproszenieCyklu { slug: string; nazwa: string; zapraszajacy: string; liczbaTurniejow: number }

/** Kod do linku `/o/<kod>`, który oddaje cały cykl; poprzedni kod przestaje działać. Tylko admin. */
export async function utworzZaproszenieCyklu(cyklId: string): Promise<string> {
  const { data, error } = await supabase.rpc('utworz_zaproszenie_cyklu', { p_cykl: cyklId });
  if (error) throw new Error(error.code === 'PGRST202' ? BRAK_231 : error.message);
  return data as string;
}

/** Co jest za linkiem; null, gdy kod nie działa. */
export async function getZaproszenieCyklu(kod: string): Promise<ZaproszenieCyklu | null> {
  const { data, error } = await supabase.rpc('zaproszenie_cyklu_info', { p_kod: kod });
  if (error) throw new Error(error.code === 'PGRST202' ? BRAK_231 : error.message);
  const w = (Array.isArray(data) ? data[0] : data) as
    { slug: string; nazwa: string; zapraszajacy: string; liczba_turniejow: number } | undefined;
  return w ? { slug: w.slug, nazwa: w.nazwa, zapraszajacy: w.zapraszajacy, liczbaTurniejow: w.liczba_turniejow } : null;
}

/** Przejęcie cyklu z linku; zwraca slug. */
export async function przyjmijZaproszenieCyklu(kod: string): Promise<string> {
  const { data, error } = await supabase.rpc('przyjmij_zaproszenie_cyklu', { p_kod: kod });
  if (error) throw new Error(error.code === 'PGRST202' ? BRAK_231 : error.message);
  return data as string;
}

/** Wiadomość dla przyszłego organizatora, do wysłania własnym kanałem. */
export function tekstZaproszeniaCyklu(nazwa: string, link: string): string {
  return [
    `Cześć! *${nazwa}* jest już przygotowany w Bojo i czeka, aż go przejmiesz jako organizator.`,
    '',
    'Otwórz link, załóż konto albo się zaloguj i kliknij „Przejmij turniej”:',
    link,
    '',
    'Link działa raz, nie przesyłaj go dalej.',
  ].join('\n');
}

/** Turnieje pogrupowane po dniu, dni i godziny rosnąco. */
export function dniCyklu(turnieje: readonly Turniej[]): { data: string; turnieje: Turniej[] }[] {
  const dni = new Map<string, Turniej[]>();
  const poTerminie = [...turnieje].sort((a, b) =>
    `${a.dataStartu} ${a.godzinaStartu}`.localeCompare(`${b.dataStartu} ${b.godzinaStartu}`));
  for (const t of poTerminie) dni.set(t.dataStartu, [...(dni.get(t.dataStartu) ?? []), t]);
  return Array.from(dni, ([data, lista]) => ({ data, turnieje: lista }));
}

/** Co powiedzieć o kategorii i czy da się do niej zgłosić drużynę. */
export function stanKategorii(t: Turniej, teraz: Date = new Date()): { opis: string; przyjmuje: boolean } {
  const druzyn = t.liczbaDruzyn ?? 0;
  if (t.status === 'zapisy' && !terminMinal(t, teraz)) {
    return { opis: stanZapisowTurnieju(t, druzyn, teraz).miejscaLabel, przyjmuje: przyjmujeZgloszenia(t, druzyn, teraz) };
  }
  return { opis: stanTurnieju(t, []).label, przyjmuje: false };
}

/** Nazwa kategorii; bez niej pełna nazwa turnieju. */
export function nazwaKategorii(t: Pick<Turniej, 'kategoria' | 'nazwa'>): string {
  return t.kategoria ?? t.nazwa;
}

/** Stan całej imprezy na kaflu: choć jedna kategoria gra, choć jedna przyjmuje, wszystkie skończone. */
export function stanCyklu(turnieje: readonly Turniej[], teraz: Date = new Date()): 'Trwa' | 'Trwają zapisy' | 'Zakończony' | 'Komplet' | 'Zapisy zamknięte' {
  if (turnieje.some((t) => t.status === 'trwa')) return 'Trwa';
  if (turnieje.some((t) => stanKategorii(t, teraz).przyjmuje)) return 'Trwają zapisy';
  const przedNami = turnieje.filter((t) => t.status !== 'zakonczony' && t.status !== 'odwolany' && !terminMinal(t, teraz));
  if (przedNami.length === 0) return 'Zakończony';
  return przedNami.every(pelnaLista) ? 'Komplet' : 'Zapisy zamknięte';
}

export type PozycjaListy =
  | { typ: 'turniej'; turniej: Turniej }
  | { typ: 'cykl'; cykl: TurniejCykl; turnieje: Turniej[] };

/**
 * Lista z kategoriami jednej imprezy zwiniętymi do jednej pozycji, w miejscu
 * pierwszej z nich. Pojedynczy turniej z cyklu zostaje zwykłą kartą: „1
 * kategoria” ukryłaby jego nazwę i termin. Nieznany cykl też niczego nie zwija.
 */
export function zwinCykle(lista: readonly Turniej[], cykle: readonly TurniejCykl[]): PozycjaListy[] {
  const poId = new Map(cykle.map((c) => [c.id, c]));
  const wynik: PozycjaListy[] = [];
  const zrobione = new Set<string>();
  for (const turniej of lista) {
    const cykl = turniej.cyklId ? poId.get(turniej.cyklId) : undefined;
    const razem = cykl ? lista.filter((t) => t.cyklId === cykl.id) : [];
    if (!cykl || razem.length < 2) {
      wynik.push({ typ: 'turniej', turniej });
    } else if (!zrobione.has(cykl.id)) {
      zrobione.add(cykl.id);
      wynik.push({ typ: 'cykl', cykl, turnieje: razem });
    }
  }
  return wynik;
}

export function sciezkaCyklu(slug: string): string {
  return `/cykl/${slug}`;
}

export function linkDoCyklu(slug: string): string {
  const baza = typeof window !== 'undefined'
    ? kanonicznyOrigin(window.location.origin)
    : (process.env.NEXT_PUBLIC_SITE_URL || 'https://bojo.pl');
  return `${baza}${sciezkaCyklu(slug)}`;
}

/** „20-28 lutego”, jeden dzień bez zakresu. Czysta data z bazy, bez strefy. */
export function zakresCyklu(turnieje: readonly Pick<Turniej, 'dataStartu' | 'dataKonca'>[]): string {
  const daty = turnieje.flatMap((t) => [t.dataStartu, t.dataKonca ?? t.dataStartu]).sort();
  if (daty.length === 0) return '';
  const miesiace = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca',
    'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
  const [r1, m1, d1] = daty[0].split('-').map(Number);
  const [r2, m2, d2] = daty[daty.length - 1].split('-').map(Number);
  const koniec = `${d2} ${miesiace[m2 - 1]}`;
  if (daty[0] === daty[daty.length - 1]) return koniec;
  return r1 === r2 && m1 === m2 ? `${d1}-${koniec}` : `${d1} ${miesiace[m1 - 1]} - ${koniec}`;
}
