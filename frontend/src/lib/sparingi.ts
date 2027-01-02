import { format, parseISO } from 'date-fns';
import { pl } from 'date-fns/locale';
import { supabase } from './supabase';
import { isUuid } from './utils';
import { sportLabel } from './sports';
import { distanceKm } from './geo';
import { foldText, foldedIncludes } from './searchText';
import { matchesDateFilter, type DateFilter } from './eventFilters';
import { kanonicznyOrigin } from './powrotPoLogowaniu';
import { zDopiskiemZrodla } from './odslony';
import type { MeczDoKalendarza } from './kalendarz';
import { kluczRozmowyWidziano, nieprzeczytaneKomentarze, type RozmowaNaLiscie } from './comments';
import type { EventComment } from '@/types';

/**
 * Sparingi: drużyna szuka rywala (migracja `241`) i zbiera skład (`242`), docs/domena.md.
 *
 * Zapisy i dane kontaktowe idą wyłącznie przez funkcje bazy; ona decyduje, kto
 * widzi numer, zgłoszenia i nazwę rywala.
 */

export type Poziom = 'zabawa' | 'regularnie' | 'liga';
export type Kiedy = 'weekendy' | 'wieczory' | 'obojetnie';
export type StatusZgloszenia = 'czeka' | 'przyjete' | 'odrzucone' | 'wycofane' | 'zajety';

export const POZIOMY: { id: Poziom; nazwa: string; opis: string }[] = [
  { id: 'zabawa', nazwa: 'Dla zabawy', opis: 'Wynik jest na drugim planie' },
  { id: 'regularnie', nazwa: 'Gramy regularnie', opis: 'Znamy się z boiska, gramy co tydzień' },
  { id: 'liga', nazwa: 'Gramy w lidze', opis: 'Mamy stały skład i doświadczenie w rozgrywkach' },
];

export const KIEDY: { id: Kiedy; nazwa: string }[] = [
  { id: 'weekendy', nazwa: 'Weekendy' },
  { id: 'wieczory', nazwa: 'Wieczory' },
  { id: 'obojetnie', nazwa: 'Obojętnie' },
];

/** Ilu na stronę: podpowiedzi dla sportu, pierwsza jest domyślna. */
export const FORMATY: Record<string, number[]> = {
  'piłka nożna': [7, 5, 11],
  'siatkówka': [6, 4],
  'koszykówka': [5, 3],
  'siatkówka plażowa': [2, 3, 4],
};

/** Treść ogłoszenia, tak jak ją zapisuje formularz. */
export interface DaneSparingu {
  druzyna: string;
  sport: string;
  naStrone: number | null;
  /** `null` = termin do ustalenia z rywalem. */
  data: string | null;
  godzina: string | null;
  czasMin: number;
  kiedy: Kiedy | null;
  fieldId: string | null;
  miejsce: string;
  adres: string | null;
  miasto: string | null;
  promienKm: number | null;
  lat: number;
  lng: number;
  kosztGrosze: number;
  poziom: Poziom;
  opis: string | null;
  publiczny: boolean;
  wymagaTelefonu: boolean;
}

export interface Sparing extends DaneSparingu {
  id: string;
  organizatorId: string;
  zamkniety: boolean;
  status: 'otwarty' | 'dogadany' | 'odwolany';
}

export interface MojSparing extends Sparing {
  mojeZgloszenie: StatusZgloszenia | null;
  rywal: string | null;
  ileCzeka: number;
  /** Czy jestem w składzie którejś z drużyn. */
  gram: boolean;
  /** Ile brakuje w składzie mojej drużyny; tylko dla kapitana ze składem z limitem. */
  ileBrakuje: number | null;
}

export interface ZawodnikSparingu {
  id: string;
  /** `null` = osoba bez konta, dopisana przez kapitana. */
  userId: string | null;
  imie: string;
  avatar: string | null;
  kapitan: boolean;
}

/** Skład MOJEJ drużyny (albo tej, do której prowadzi link). O drugiej baza nie mówi nic. */
export interface SkladSparingu {
  nazwa: string;
  kod: string;
  /** `null` = bez limitu. */
  miejsc: number | null;
  /** Czy to drużyna, która się zgłosiła, a nie ta z ogłoszenia. */
  rywal: boolean;
  kapitan: string;
  jestemKapitanem: boolean;
  mojaOdpowiedz: 'gra' | 'nie' | null;
  zawodnicy: ZawodnikSparingu[];
  /** Imiona tych, którzy odmówili; widzi je tylko kapitan. */
  nieGraja: string[];
}

export interface ZgloszenieDruzyny {
  id: string;
  userId: string;
  druzyna: string;
  wiadomosc: string | null;
  status: 'czeka' | 'przyjete';
  kapitan: string;
  telefon: string | null;
  potwierdzony: boolean;
}

export interface StronaSparingu {
  sparing: Sparing;
  minal: boolean;
  rywal: string | null;
  organizator: { id: string; nazwa: string; avatar: string | null; telefon: string | null; potwierdzony: boolean } | null;
  moje: { status: StatusZgloszenia; druzyna: string } | null;
  zgloszenia: ZgloszenieDruzyny[];
}

export function toSparing(w: any): Sparing {
  return {
    id: w.id,
    organizatorId: w.organizator_id,
    druzyna: w.druzyna,
    sport: w.sport,
    naStrone: w.na_strone ?? null,
    data: w.data ?? null,
    godzina: w.godzina ? String(w.godzina).slice(0, 5) : null,
    czasMin: w.czas_min,
    kiedy: w.kiedy ?? null,
    fieldId: w.field_id ?? null,
    miejsce: w.miejsce,
    adres: w.adres ?? null,
    miasto: w.miasto ?? null,
    promienKm: w.promien_km ?? null,
    lat: w.lat,
    lng: w.lng,
    kosztGrosze: w.koszt_grosze,
    poziom: w.poziom,
    opis: w.opis ?? null,
    publiczny: w.publiczny,
    wymagaTelefonu: w.wymaga_telefonu,
    zamkniety: w.zamkniety,
    status: w.status,
  };
}

/** Zdania z `RAISE EXCEPTION` są pisane dla człowieka; reszta to awaria. */
async function rpc<T>(nazwa: string, parametry?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(nazwa, parametry);
  if (error) throw new Error(error.code === 'P0001' ? error.message : 'Coś poszło nie tak. Spróbuj jeszcze raz.');
  return data as T;
}

export async function pobierzSparingi(): Promise<Sparing[]> {
  return (await rpc<any[]>('sparingi_lista') ?? []).map(toSparing);
}

export async function pobierzMojeSparingi(): Promise<MojSparing[]> {
  return (await rpc<any[]>('moje_sparingi') ?? []).map((w) => ({
    ...toSparing(w), mojeZgloszenie: w.moje_zgloszenie ?? null, rywal: w.rywal ?? null, ileCzeka: w.ile_czeka ?? 0,
    gram: !!w.gram, ileBrakuje: w.ile_brakuje ?? null,
  }));
}

export async function pobierzSparing(id: string): Promise<StronaSparingu | null> {
  const w = await rpc<any>('sparing_strona', { p_id: id });
  if (!w) return null;
  return {
    sparing: toSparing(w.sparing), minal: w.minal, rywal: w.rywal, organizator: w.organizator, moje: w.moje,
    zgloszenia: (w.zgloszenia as any[]).map(({ user_id, ...z }) => ({ ...z, userId: user_id })),
  };
}

export function zapiszSparing(id: string | null, d: DaneSparingu): Promise<string> {
  return rpc('zapisz_sparing', { p_id: id, p: {
    druzyna: d.druzyna, sport: d.sport, na_strone: d.naStrone, data: d.data, godzina: d.godzina, czas_min: d.czasMin,
    kiedy: d.kiedy, field_id: d.fieldId, miejsce: d.miejsce, adres: d.adres, miasto: d.miasto, promien_km: d.promienKm,
    lat: d.lat, lng: d.lng, koszt_grosze: d.kosztGrosze, poziom: d.poziom, opis: d.opis,
    publiczny: d.publiczny, wymaga_telefonu: d.wymagaTelefonu,
  } });
}

export function ustawSparing(id: string, u: { publiczny?: boolean; wymagaTelefonu?: boolean; zamkniety?: boolean }): Promise<void> {
  return rpc('ustaw_sparing', {
    p_id: id, p_publiczny: u.publiczny ?? null, p_wymaga_telefonu: u.wymagaTelefonu ?? null, p_zamkniety: u.zamkniety ?? null,
  });
}

export const odwolajSparing = (id: string) => rpc<void>('odwolaj_sparing', { p_id: id });
/** Kasuje ogłoszenie na dobre; kapitan dostaje powiadomienie z powodem. */
export const usunSparingJakoAdmin = (id: string, powod: string) => rpc<void>('usun_sparing_jako_admin', { p_id: id, p_powod: powod || null });
export const zglosDruzyne = (id: string, druzyna: string, wiadomosc: string) =>
  rpc<void>('zglos_druzyne_do_sparingu', { p_id: id, p_druzyna: druzyna, p_wiadomosc: wiadomosc });
export const rozpatrzZgloszenie = (zgloszenieId: string, przyjmij: boolean) =>
  rpc<void>('rozpatrz_zgloszenie_sparingu', { p_zgloszenie: zgloszenieId, p_przyjmij: przyjmij });
export const wycofajZgloszenie = (id: string) => rpc<void>('wycofaj_zgloszenie_sparingu', { p_id: id });

// ------------------------------------------------------------------- skład

export async function pobierzSklad(id: string, kod: string | null): Promise<SkladSparingu | null> {
  const w = await rpc<any>('sparing_sklad', { p_sparing: id, p_kod: kod });
  if (!w) return null;
  return {
    nazwa: w.nazwa, kod: w.kod, miejsc: w.miejsc ?? null, rywal: w.rywal, kapitan: w.kapitan,
    jestemKapitanem: w.jestem_kapitanem, mojaOdpowiedz: w.moja_odpowiedz ?? null, nieGraja: w.nie_graja,
    zawodnicy: (w.zawodnicy as any[]).map(({ user_id, ...z }) => ({ ...z, userId: user_id })),
  };
}

/** Ile osób brakuje do pełnego składu; 0 także bez limitu. */
export const ileBrakuje = (k: Pick<SkladSparingu, 'miejsc' | 'zawodnicy'>): number =>
  k.miejsc === null ? 0 : Math.max(0, k.miejsc - k.zawodnicy.length);

export const odpowiedzNaSklad = (id: string, gra: boolean, kod: string | null) =>
  rpc<void>('odpowiedz_na_sklad', { p_sparing: id, p_gra: gra, p_kod: kod });
/** Wpis osoby bez konta. Jedynym dowodem, że to ona, jest token na jej telefonie. */
export interface WpisBezKonta { imie: string; maEmail: boolean; kod: string; token: string }
const kluczWpisu = (id: string) => `bojo:sparing-wpis:${id}`;
function zapamietajWpis(id: string, token: string | null): void {
  try { if (token) localStorage.setItem(kluczWpisu(id), token); else localStorage.removeItem(kluczWpisu(id)); } catch { /* tryb prywatny */ }
}

/** `zAdresu`: token z linku w mailu, działa także na innym telefonie. */
export async function pobierzWpisBezKonta(id: string, zAdresu: string | null): Promise<WpisBezKonta | null> {
  let zapisany: string | null = null;
  try { zapisany = localStorage.getItem(kluczWpisu(id)); } catch { /* tryb prywatny */ }
  // Token z adresu może być już po wypisaniu się, a ten z telefonu nowszy.
  for (const token of [zAdresu, zapisany]) {
    if (!isUuid(token ?? '')) continue;
    const w = await rpc<any>('wpis_w_skladzie', { p_sparing: id, p_token: token });
    if (w) { zapamietajWpis(id, token); return { imie: w.imie, maEmail: w.ma_email, kod: w.kod, token: token! }; }
  }
  if (zapisany) zapamietajWpis(id, null);
  return null;
}
export async function dolaczBezKonta(id: string, kod: string | null, imie: string, email: string): Promise<void> {
  zapamietajWpis(id, await rpc<string>('dolacz_do_skladu_bez_konta', { p_sparing: id, p_kod: kod, p_imie: imie, p_email: email || null }));
}
export const wypiszBezKonta = (id: string, token: string) => rpc<void>('wypisz_ze_skladu_bez_konta', { p_sparing: id, p_token: token });
export const przeniesWpisNaKonto = (id: string, token: string) => rpc<void>('przenies_wpis_na_konto', { p_sparing: id, p_token: token });

export const dopiszDoSkladu = (id: string, imie: string) => rpc<void>('dopisz_do_skladu', { p_sparing: id, p_imie: imie });
export const usunZeSkladu = (id: string, zawodnikId: string) =>
  rpc<void>('usun_ze_skladu', { p_sparing: id, p_zawodnik: zawodnikId });
export const ustawMiejscaSkladu = (id: string, miejsc: number) =>
  rpc<void>('ustaw_miejsca_skladu', { p_sparing: id, p_miejsc: miejsc });

/** Rozmowa składu w kształcie, którego oczekuje `RozmowaWydarzenia`. */
export function rozmowaSkladu(id: string) {
  const wiadomosc = (w: any): EventComment =>
    ({ id: w.id, eventId: id, userId: w.user_id, userName: w.user_name, body: w.body, createdAt: w.created_at });
  return {
    pobierz: async () => (await rpc<any[]>('rozmowa_skladu', { p_sparing: id })).map(wiadomosc),
    dodaj: async (tresc: string) => wiadomosc(await rpc('napisz_w_skladzie', { p_sparing: id, p_tresc: tresc })),
    typ: 'wiadomosc_sparingu' as const,
    usun: (wiadomoscId: string) => rpc<void>('usun_wiadomosc_skladu', { p_id: wiadomoscId }),
  };
}

/** Rozmowy moich składów na `/rozmowy`. Brak dostępu albo awaria to pusta lista:
 *  nie może zabrać rozmów meczów i ekip. */
export async function wszystkieRozmowySkladow(userId: string): Promise<RozmowaNaLiscie[]> {
  const { data } = await supabase.rpc('rozmowy_skladow');
  const poSparingu = new Map<string, any[]>();
  for (const w of (Array.isArray(data) ? data : [])) {
    poSparingu.set(w.sparing_id, [...(poSparingu.get(w.sparing_id) ?? []), w]);
  }
  return Array.from(poSparingu.entries()).map(([id, w]) => ({
    id, tytul: w[0].tytul, najnowsza: w[0].created_at, ostatnia: w[0].body, autor: w[0].user_name, moja: w[0].user_id === userId,
    ile: nieprzeczytaneKomentarze(
      w.map((x) => ({ userId: x.user_id, createdAt: x.created_at })),
      typeof window === 'undefined' ? null : window.localStorage.getItem(kluczRozmowyWidziano(id)), userId),
  }));
}

export function oznaczRozmoweSkladu(id: string): void {
  try { window.localStorage.setItem(kluczRozmowyWidziano(id), new Date().toISOString()); } catch { /* private mode */ }
}

// ------------------------------------------------------------------ teksty

export const formatTekst = (naStrone: number | null): string => (naStrone ? `${naStrone} na ${naStrone}` : 'Inny skład');

export const poziomTekst = (p: Poziom): string => POZIOMY.find((x) => x.id === p)!.nazwa;

export function kosztTekst(s: Pick<Sparing, 'kosztGrosze' | 'data'>): string {
  if (!s.data) return 'koszt na pół';
  if (s.kosztGrosze === 0) return 'za darmo';
  return `${(s.kosztGrosze / 100).toLocaleString('pl-PL', { maximumFractionDigits: 2 })} zł / drużyna`;
}

export function miejsceTekst(s: Pick<Sparing, 'miejsce' | 'miasto' | 'data'>): string {
  if (!s.data || !s.miasto || s.miejsce.toLowerCase().includes(s.miasto.toLowerCase())) return s.miejsce;
  return `${s.miasto} · ${s.miejsce}`;
}

export const kiedyTekst = (k: Kiedy | null): string => (k === 'obojetnie' ? 'Termin' : KIEDY.find((x) => x.id === k)?.nazwa ?? 'Termin');

/** „Sob. 9 sty”: bez słów „Dzisiaj”, żeby nie zależeć od strefy serwera. */
export function dzienTekst(data: string): string {
  return format(parseISO(data), 'EEE d MMM', { locale: pl }).replace(/^(\S+?)\.? /, '$1. ').replace(/^./, (z) => z.toUpperCase());
}

export function tytulSparingu(s: Pick<Sparing, 'druzyna'>, rywal: string | null): string {
  return rywal ? `${s.druzyna} kontra ${rywal}` : `${s.druzyna} szuka rywala`;
}

export function koniecSparingu(s: Pick<Sparing, 'godzina' | 'czasMin'>): string {
  const [h, m] = (s.godzina ?? '00:00').split(':').map(Number);
  const razem = (h * 60 + m + s.czasMin) % 1440;
  return `${String(Math.floor(razem / 60)).padStart(2, '0')}:${String(razem % 60).padStart(2, '0')}`;
}

/** Z `kod` to link dla swoich: kto z niego wejdzie, trafia do składu tej drużyny. */
export function linkSparingu(id: string, kod?: string): string {
  return zDopiskiemZrodla(`${kanonicznyOrigin(window.location.origin)}/sparingi/${id}${kod ? `?sklad=${kod}` : ''}`, 'link');
}

/** Arkusz telefonu albo schowek. Zamknięty arkusz to nie błąd, stąd `failed` bez wyjątku. */
export async function udostepnijSparing(
  s: Pick<Sparing, 'id' | 'druzyna'>, sklad?: Pick<SkladSparingu, 'kod' | 'nazwa'>,
): Promise<'shared' | 'copied' | 'failed'> {
  const url = linkSparingu(s.id, sklad?.kod);
  try {
    if (typeof navigator.share === 'function') {
      await navigator.share({ title: sklad ? `Grasz z nami? Skład ${sklad.nazwa} na sparing` : `${s.druzyna} szuka rywala: sparing w Bojo`, url });
      return 'shared';
    }
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch { return 'failed'; }
}

export function sparingDoKalendarza(s: Sparing, rywal: string | null): MeczDoKalendarza | null {
  if (!s.data || !s.godzina) return null;
  return {
    id: s.id, tytul: tytulSparingu(s, rywal), data: s.data, godzina: s.godzina, godzinaKonca: koniecSparingu(s),
    miejsce: [s.miejsce, s.adres].filter(Boolean).join(', '), url: `${kanonicznyOrigin(window.location.origin)}/sparingi/${s.id}`,
  };
}

// -------------------------------------------------------------- lista w Szukaj

export interface FiltrySparingow {
  sporty: string[];
  kiedy: DateFilter;
  szukaj: string;
  srodek: { lat: number; lng: number } | null;
  promienKm: number | null;
}

/** Te same filtry co mecze. Ogłoszenie bez terminu wypada, gdy ktoś wybrał
 *  dzień, a do promienia szukającego dochodzi promień drużyny. */
export function filtrujSparingi(lista: Sparing[], f: FiltrySparingow): Sparing[] {
  const fraza = foldText(f.szukaj.trim());
  return lista.filter((s) => {
    if (f.sporty.length > 0 && !f.sporty.includes(s.sport)) return false;
    if (f.kiedy !== 'wszystkie' && (!s.data || !matchesDateFilter(s.data, f.kiedy))) return false;
    if (fraza && ![s.druzyna, s.miejsce, s.miasto, s.adres, sportLabel(s.sport)].some((t) => foldedIncludes(t, fraza))) return false;
    if (f.srodek && f.promienKm != null
        && distanceKm(f.srodek.lat, f.srodek.lng, s.lat, s.lng) > f.promienKm + (s.promienKm ?? 0)) return false;
    return true;
  });
}

export type WierszListy<M> = { mecz: M } | { sparing: Sparing };

/** Sparingi z terminem wpadają między mecze według godziny startu; bez terminu
 *  zostają osobno, na koniec listy. `mecze` muszą być już posortowane. */
export function wplecSparingi<M>(mecze: M[], sparingi: Sparing[], start: (m: M) => string): { lista: WierszListy<M>[]; bezTerminu: Sparing[] } {
  const zTerminem = sparingi.filter((s) => s.data)
    .map((s) => ({ s, k: `${s.data}T${s.godzina}` })).sort((a, b) => (a.k < b.k ? -1 : 1));
  const lista: WierszListy<M>[] = [];
  let i = 0;
  for (const m of mecze) {
    while (i < zTerminem.length && zTerminem[i].k < start(m)) lista.push({ sparing: zTerminem[i++].s });
    lista.push({ mecz: m });
  }
  while (i < zTerminem.length) lista.push({ sparing: zTerminem[i++].s });
  return { lista, bezTerminu: sparingi.filter((s) => !s.data) };
}
