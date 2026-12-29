// From what the conversation established to a row in the database. Whatever
// the person did not decide gets the same default as in the ordinary form and
// can be changed after the match or the tournament exists.
import type { EventCreate, PaymentMethod, TurniejCreate } from '@/types';
import { addMinutes } from '@/components/events/EventDateTimeField';
import { DOMYSLNE_ZASADY } from '@/components/turnieje/ZasadyGry';
import { validatePayments } from '@/lib/eventWizard';
import type { DaneSparingu } from '@/lib/sparingi';
import { miastoMeczu } from '@/lib/utils';
import type { MeczZRozmowy, SparingZRozmowy, TurniejZRozmowy } from './mecz';

/** A venue from the catalogue (a `Field` fits) or a pin put on the map, without `id`. */
export interface MiejsceZRozmowy {
  id?: string;
  name: string;
  address: string;
  city?: string;
  lat: number;
  lng: number;
}

/** What the conversation still has to establish, in the genitive. The venue
 *  and private/public are asked by the app itself. */
export function brakujeMeczowi(m: MeczZRozmowy): string[] {
  return [!m.sport && 'sportu', !m.data && 'dnia', !m.godzina && 'godziny', !m.miejsce && 'miejsca', !m.gracze && 'liczby osób']
    .filter((x): x is string => !!x);
}

export function brakujeTurniejowi(t: TurniejZRozmowy): string[] {
  return [!t.sport && 'sportu', !t.data && 'dnia', !t.godzina && 'godziny', !t.maxDruzyn && 'liczby drużyn', !t.miejsce && 'miejsca', (t.nazwa?.length ?? 0) < 3 && 'nazwy']
    .filter((x): x is string => !!x);
}

export function brakujeSparingowi(s: SparingZRozmowy): string[] {
  return [
    !s.sport && 'sportu', !s.naStrone && 'tego, ilu na ilu gracie',
    !s.doUstalenia && !s.data && 'dnia', !s.doUstalenia && !s.godzina && 'godziny',
    !s.miejsce && (s.doUstalenia ? 'miejscowości' : 'miejsca'), (s.druzyna?.length ?? 0) < 2 && 'nazwy drużyny',
  ].filter((x): x is string => !!x);
}

export function kosztOdDruzyny(s: SparingZRozmowy): number {
  return s.kosztOdDruzynyZl ?? (s.kosztObiektuZl ? Math.round(s.kosztObiektuZl * 50) / 100 : 0);
}

export function cenaOdOsoby(m: MeczZRozmowy): number {
  return m.cenaOdOsobyZl ?? (m.kosztObiektuZl && m.gracze ? Math.round((m.kosztObiektuZl / m.gracze) * 100) / 100 : 0);
}

/** Throws in Polish when something required is missing or makes no sense. */
export function meczDoZapisu(m: MeczZRozmowy, boisko: MiejsceZRozmowy, ekipaId?: string): EventCreate {
  const brakuje = brakujeMeczowi(m);
  if (brakuje.length || m.publiczny === undefined) throw new Error(`Brakuje jeszcze: ${brakuje.join(', ') || 'decyzji, czy mecz jest prywatny'}.`);
  const cena = cenaOdOsoby(m);
  // A price with no way to pay it leaves players stuck; cash always works.
  // BLIK without a number does not.
  const metody = new Set<PaymentMethod>(m.metody ?? []);
  if (m.blik) metody.add('blik'); else metody.delete('blik');
  if (!metody.size) metody.add('gotowka');
  const bledy = Object.values(validatePayments({
    costPln: String(cena), acceptedPaymentMethods: Array.from(metody), blikPhone: m.blik ?? '', cardDiscountEnabled: false, cardDiscountPln: '',
  }));
  if (bledy.length) throw new Error(bledy[0]);
  const platny = cena > 0;
  return {
    sport: m.sport!,
    fieldId: boisko.id,
    fieldName: boisko.name,
    lat: boisko.lat,
    lng: boisko.lng,
    customLocationName: boisko.id ? undefined : boisko.name,
    customAddress: boisko.id ? undefined : boisko.address || undefined,
    groupId: ekipaId,
    title: m.tytul,
    description: m.opis,
    date: m.data!,
    time: m.godzina!,
    endTime: addMinutes(m.godzina!, m.czasMin ?? 90) ?? undefined,
    maxPlayers: m.gracze!,
    visibility: m.publiczny ? 'public' : 'private',
    requireApproval: m.akceptacja ?? false,
    trackPayments: platny,
    showPaymentStatus: platny,
    trackResults: true,
    costGrosze: Math.round(cena * 100),
    acceptedPaymentMethods: platny ? Array.from(metody) : [],
    blikPhone: platny ? m.blik : undefined,
  };
}

/** `boisko` is null when the organiser keeps the place as they wrote it. */
export function turniejDoZapisu(t: TurniejZRozmowy, boisko: MiejsceZRozmowy | null): TurniejCreate {
  const brakuje = brakujeTurniejowi(t);
  if (brakuje.length || t.publiczny === undefined) throw new Error(`Brakuje jeszcze: ${brakuje.join(', ') || 'decyzji, czy turniej jest prywatny'}.`);
  return {
    nazwa: t.nazwa!,
    sport: t.sport!,
    format: t.format ?? 'grupy_puchar',
    widocznosc: t.publiczny ? 'publiczny' : 'na_link',
    fieldId: boisko?.id,
    miejsceNazwa: boisko?.name ?? t.miejsce!.slice(0, 80),
    miejsceAdres: boisko?.address,
    lat: boisko?.lat,
    lng: boisko?.lng,
    dataStartu: t.data!,
    zapisyDo: t.zapisyDo ? `${t.zapisyDo}T23:59:59` : undefined,
    godzinaStartu: t.godzina!,
    maxDruzyn: t.maxDruzyn!,
    minZawodnikow: 1,
    maxZawodnikow: t.maxZawodnikow ?? 12,
    ...DOMYSLNE_ZASADY,
    czasMeczuPucharMin: undefined,
    miejscaDoGry: undefined,
    czasMeczuMin: t.czasMeczuMin ?? DOMYSLNE_ZASADY.czasMeczuMin,
    przerwaMin: t.przerwaMin ?? DOMYSLNE_ZASADY.przerwaMin,
    wymagaAkceptacji: t.akceptacja ?? true,
    wpisoweGrosze: Math.round((t.wpisoweZl ?? 0) * 100),
    wpisoweBezKwoty: false,
    regulamin: t.regulamin,
    opis: t.opis,
  };
}

/** `gdzie` is a venue, or a town when the date is still to be agreed. */
export function sparingDoZapisu(s: SparingZRozmowy, gdzie: MiejsceZRozmowy): DaneSparingu {
  const brakuje = brakujeSparingowi(s);
  if (brakuje.length || s.publiczny === undefined) throw new Error(`Brakuje jeszcze: ${brakuje.join(', ') || 'decyzji, czy sparing jest prywatny'}.`);
  const wspolne = {
    druzyna: s.druzyna!, sport: s.sport!, naStrone: s.naStrone!, poziom: s.poziom ?? 'regularnie' as const, opis: s.opis ?? null,
    czasMin: s.czasMin ?? 90, lat: gdzie.lat, lng: gdzie.lng, publiczny: s.publiczny, wymagaTelefonu: true,
  };
  if (s.doUstalenia) {
    const promienKm = s.promienKm ?? 15;
    return {
      ...wspolne, data: null, godzina: null, kiedy: s.kiedy ?? 'obojetnie', promienKm, kosztGrosze: 0, fieldId: null, adres: null,
      miejsce: `${gdzie.name} i ${promienKm} km wokół`, miasto: gdzie.name.slice(0, 100),
    };
  }
  return {
    ...wspolne, data: s.data!, godzina: s.godzina!, kiedy: null, promienKm: null, kosztGrosze: Math.round(kosztOdDruzyny(s) * 100),
    fieldId: gdzie.id ?? null, miejsce: gdzie.name.slice(0, 200), adres: gdzie.address.slice(0, 300) || null,
    miasto: miastoMeczu({ fieldCity: gdzie.city, fieldAddress: gdzie.address })?.slice(0, 100) ?? null,
  };
}
