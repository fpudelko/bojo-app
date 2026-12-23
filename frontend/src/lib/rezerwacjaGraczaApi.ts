// Supabase side of booking by a player (migration 228). Both functions answer
// only an admin until `rezerwacje_dla_graczy()` is opened in the database.
import { supabase } from './supabase';
import { normalizePhone } from './validation';
import type { OfertaObiektu, ZrodloRezerwacji } from './rezerwacjaGracza';

/* eslint-disable @typescript-eslint/no-explicit-any */
const godz = (t: string) => t.slice(0, 5);

export function rezerwacjaSupabase(fieldId: string): ZrodloRezerwacji {
  return {
    async wczytaj(): Promise<OfertaObiektu | null> {
      const { data, error } = await supabase.rpc('wolne_terminy_obiektu', { p_field: fieldId });
      if (error) throw new Error(error.message);
      if (!data) return null;
      const w = data as any;
      return {
        nazwa: w.nazwa, adres: w.adres ?? '', telefon: w.telefon,
        ustawienia: {
          wymagaTelefonu: w.wymaga_telefonu, wymagaEmail: w.wymaga_email,
          wymagaKonta: w.wymaga_konta, autoPotwierdzanie: w.auto_potwierdzanie,
        },
        boiska: w.boiska,
        cennik: w.cennik.map((c: any) => ({ boiskoId: c.boisko_id, dzien: c.dzien, od: godz(c.godz_od), do: godz(c.godz_do), cenaGrosze: c.cena_grosze })),
        zajete: w.zajete.map((z: any) => ({ boiskoId: z.boisko_id, data: z.data, od: godz(z.godz_od), do: godz(z.godz_do), czesc: z.czesc })),
      };
    },
    async popros(p) {
      const { data, error } = await supabase.rpc('popros_o_termin', {
        p_boisko: p.boiskoId, p_data: p.data, p_od: p.od, p_do: p.do, p_czesc: p.czesc,
        p_nazwa: p.nazwa, p_telefon: p.telefon ? normalizePhone(p.telefon) : null, p_email: p.email, p_notatka: p.notatka,
      });
      if (error) throw new Error(error.message);
      return { status: data.status };
    },
  };
}

/** Does this venue have the module on? Asked only for an admin. */
export async function maRezerwacje(fieldId: string): Promise<boolean> {
  const { count } = await supabase.from('obiekt_ustawienia').select('field_id', { count: 'exact', head: true }).eq('field_id', fieldId);
  return !!count;
}
