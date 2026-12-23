// Supabase side of venue bookings (migration 226). Every table here is
// admin-only by RLS; a non-admin gets empty lists and refused writes.
import { supabase } from './supabase';
import { zaktualizujJedenWiersz, pobierzWszystkie } from './zapytania';
import { foldText } from './searchText';
import {
  KOMUNIKAT_ZAJETE,
  type NowaRezerwacja, type PanelObiektuDane, type PozycjaCennika, type RezerwacjaObiektu,
  type UstawieniaObiektu, type WynikDodania, type ZmianaRezerwacji, type ZrodloGrafiku,
} from './rezerwacjeObiektu';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** 23P01 = the EXCLUDE constraint: someone took the slot first. */
function blad(e: { code?: string; message: string }): Error {
  if (e.code === '23P01' || e.message.includes('obiekt_rezerwacje_bez_nakladania')) return new Error(KOMUNIKAT_ZAJETE);
  return new Error(e.message);
}

const godz = (t: string) => t.slice(0, 5);

const naRezerwacje = (r: any): RezerwacjaObiektu => ({
  id: r.id, boiskoId: r.boisko_id, data: r.data, od: godz(r.godz_od), do: godz(r.godz_do), czesc: r.czesc,
  rodzaj: r.rodzaj, status: r.status, seriaId: r.seria_id, nazwa: r.nazwa, telefon: r.telefon, email: r.email,
  notatka: r.notatka, eventId: r.event_id, cenaGrosze: r.cena_grosze, oplacona: r.platnosc_stan === 'oplacona', waznaDo: r.wazna_do,
});

const naWiersz = (u: UstawieniaObiektu) => ({
  wymaga_telefonu: u.wymagaTelefonu, wymaga_email: u.wymagaEmail,
  wymaga_konta: u.wymagaKonta, auto_potwierdzanie: u.autoPotwierdzanie,
});

const naPozycje = (p: Omit<PozycjaCennika, 'boiskoId'>[]) =>
  p.map((x) => ({ dzien: x.dzien, godz_od: x.od, godz_do: x.do, cena_grosze: x.cenaGrosze }));

export function zrodloSupabase(fieldId: string): ZrodloGrafiku {
  let boiska: string[] = [];
  return {
    async wczytaj(): Promise<PanelObiektuDane | null> {
      const { data, error } = await supabase
        .from('obiekt_ustawienia')
        .select('*, fields(name, address), obiekt_boiska(id, nazwa, czesci, kolejnosc, obiekt_cennik(dzien, godz_od, godz_do, cena_grosze))')
        .eq('field_id', fieldId)
        .maybeSingle();
      if (error) throw blad(error);
      if (!data) return null;
      const w = data as any;
      const lista = [...w.obiekt_boiska].sort((a: any, b: any) => a.kolejnosc - b.kolejnosc || a.nazwa.localeCompare(b.nazwa, 'pl'));
      boiska = lista.map((b: any) => b.id);
      return {
        id: fieldId, nazwa: w.fields?.name ?? 'Obiekt', adres: w.fields?.address ?? '',
        ustawienia: {
          wymagaTelefonu: w.wymaga_telefonu, wymagaEmail: w.wymaga_email,
          wymagaKonta: w.wymaga_konta, autoPotwierdzanie: w.auto_potwierdzanie,
        },
        boiska: lista.map((b: any) => ({ id: b.id, nazwa: b.nazwa, czesci: b.czesci })),
        cennik: lista.flatMap((b: any) => b.obiekt_cennik.map((c: any) => ({
          boiskoId: b.id, dzien: c.dzien, od: godz(c.godz_od), do: godz(c.godz_do), cenaGrosze: c.cena_grosze,
        }))),
      };
    },
    async rezerwacje(od, doDnia) {
      if (boiska.length === 0) return [];
      const wiersze = await pobierzWszystkie<any>((a, b) => supabase
        .from('obiekt_rezerwacje').select('*')
        .in('boisko_id', boiska).gte('data', od).lte('data', doDnia).in('status', ['prosba', 'potwierdzona'])
        .order('data').order('godz_od').order('id').range(a, b));
      return wiersze.map(naRezerwacje);
    },
    async dodaj(n: NowaRezerwacja, pominZajete): Promise<WynikDodania> {
      const { data, error } = await supabase.rpc('dodaj_rezerwacje_obiektu', {
        p_boisko: n.boiskoId, p_data: n.data, p_od: n.od, p_do: n.do, p_nazwa: n.nazwa, p_rodzaj: n.rodzaj,
        p_czesc: n.czesc, p_telefon: n.telefon, p_email: n.email, p_notatka: n.notatka,
        p_cena_grosze: n.cenaGrosze, p_co_ile_dni: n.coIleDni, p_do_dnia: n.doDnia, p_pomin_zajete: pominZajete,
      });
      if (error) throw blad(error);
      return { dodane: data.dodane, zajete: data.zajete };
    },
    async zmien(id, z: ZmianaRezerwacji) {
      const mapa: Record<string, unknown> = {
        boisko_id: z.boiskoId, data: z.data, godz_od: z.od, godz_do: z.do, czesc: z.czesc, nazwa: z.nazwa,
        telefon: z.telefon, email: z.email, notatka: z.notatka, cena_grosze: z.cenaGrosze, status: z.status,
        platnosc_stan: z.oplacona === undefined ? undefined : z.oplacona ? 'oplacona' : 'nieoplacona',
      };
      const zmiany = Object.fromEntries(Object.entries(mapa).filter(([, v]) => v !== undefined));
      try {
        await zaktualizujJedenWiersz('obiekt_rezerwacje', id, zmiany);
      } catch (e) {
        throw blad(e as Error);
      }
    },
    async odwolajNastepne(r) {
      const { data, error } = await supabase.from('obiekt_rezerwacje').update({ status: 'odwolana' })
        .eq('seria_id', r.seriaId!).gte('data', r.data).in('status', ['prosba', 'potwierdzona']).select('id');
      if (error) throw blad(error);
      if (!data?.length) throw new Error('Nie udało się odwołać rezerwacji.');
    },
    async zapiszCennik(ids, pozycje) {
      const { error } = await supabase.rpc('zapisz_cennik_obiektu', { p_boiska: ids, p_pozycje: naPozycje(pozycje) });
      if (error) throw blad(error);
    },
    async zapiszUstawienia(u) {
      const { data, error } = await supabase.from('obiekt_ustawienia').update(naWiersz(u)).eq('field_id', fieldId).select('field_id');
      if (error) throw blad(error);
      if (!data?.length) throw new Error('Nie udało się zapisać ustawień.');
    },
    async dodajBoisko(nazwa, czesci, kolejnosc) {
      const { error } = await supabase.from('obiekt_boiska').insert({ field_id: fieldId, nazwa, czesci, kolejnosc });
      if (error) throw blad(error);
    },
    zmienBoisko: (id, z) => zaktualizujJedenWiersz('obiekt_boiska', id, z),
    async usunBoisko(id) {
      // Deleting cascades to bookings, so a court with any history stays.
      const { count, error: e1 } = await supabase.from('obiekt_rezerwacje').select('id', { count: 'exact', head: true }).eq('boisko_id', id);
      if (e1) throw blad(e1);
      if (count) throw new Error('To boisko ma rezerwacje w historii, więc nie można go usunąć.');
      const { error } = await supabase.from('obiekt_boiska').delete().eq('id', id);
      if (error) throw blad(error);
    },
  };
}

export interface ObiektNaLiscie { id: string; nazwa: string; adres: string; boiska: number }

/** Venues with the module switched on. */
export async function obiektyZRezerwacjami(): Promise<ObiektNaLiscie[]> {
  const { data, error } = await supabase.from('obiekt_ustawienia')
    .select('field_id, fields(name, address), obiekt_boiska(id)').order('created_at', { ascending: false });
  if (error) throw blad(error);
  return (data as any[]).map((w) => ({
    id: w.field_id, nazwa: w.fields?.name ?? 'Obiekt', adres: w.fields?.address ?? '', boiska: w.obiekt_boiska.length,
  }));
}

export interface ObiektZKatalogu { id: string; nazwa: string; adres: string }

export async function szukajObiektuWKatalogu(fraza: string): Promise<ObiektZKatalogu[]> {
  let q = supabase.from('fields').select('id, name, address');
  for (const slowo of foldText(fraza).split(/\s+/).filter(Boolean)) q = q.ilike('szukaj_norm', `%${slowo.replace(/[%_\\]/g, '')}%`);
  const { data, error } = await q.order('name').limit(8);
  if (error) throw blad(error);
  return (data ?? []).map((f: any) => ({ id: f.id, nazwa: f.name, adres: f.address ?? '' }));
}

export async function uruchomRezerwacje(
  fieldId: string, boiska: { nazwa: string; czesci: number }[],
  cennik: Omit<PozycjaCennika, 'boiskoId'>[], u: UstawieniaObiektu,
): Promise<void> {
  const { error } = await supabase.rpc('uruchom_rezerwacje_obiektu', {
    p_field: fieldId, p_boiska: boiska, p_pozycje: naPozycje(cennik),
    p_telefon: u.wymagaTelefonu, p_email: u.wymagaEmail, p_konto: u.wymagaKonta, p_auto: u.autoPotwierdzanie,
  });
  if (error?.code === '23505') throw new Error('Ten obiekt ma już włączone rezerwacje.');
  if (error) throw blad(error);
}
