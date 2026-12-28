// Draft tournament of one admin (migration 232): a single jsonb document per
// row. RLS shows a row to its author only, other admins included in the "no".
import { supabase } from './supabase';

export interface RozgrywkiNaLiscie { id: string; nazwa: string; zmieniono: string }
export interface ZrodloRozgrywek {
  wczytaj: () => Promise<{ nazwa: string; dane: unknown; wersja: number }>;
  /** Resolves to the new version. */
  zapisz: (dane: unknown, wersja: number) => Promise<number>;
}

const TABELA = 'rozgrywki_robocze';

export async function listaRozgrywek(): Promise<RozgrywkiNaLiscie[]> {
  const { data, error } = await supabase.from(TABELA).select('id, nazwa, updated_at').order('created_at');
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ id: r.id, nazwa: r.nazwa, zmieniono: r.updated_at }));
}
export async function zalozRozgrywki(nazwa: string, dane: unknown): Promise<string> {
  const { data, error } = await supabase.from(TABELA).insert({ nazwa: nazwa.trim(), dane }).select('id').single();
  if (error) throw new Error(error.message);
  return data.id;
}
export async function usunRozgrywki(id: string): Promise<void> {
  const { data, error } = await supabase.from(TABELA).delete().eq('id', id).select('id');
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error('Nie usunięto: brak uprawnień albo wpis już nie istnieje.');
}
export function zrodloZBazy(id: string): ZrodloRozgrywek {
  return {
    async wczytaj() {
      const { data, error } = await supabase.from(TABELA).select('nazwa, dane, wersja').eq('id', id).maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw new Error('Nie ma takich rozgrywek.');
      return data;
    },
    // The version in the filter turns "another device saved first" into zero
    // updated rows, instead of silently overwriting that work.
    async zapisz(dane, wersja) {
      const { data, error } = await supabase.from(TABELA).update({ dane, wersja: wersja + 1 }).eq('id', id).eq('wersja', wersja).select('id');
      if (error) throw new Error(error.message);
      if (!data?.length) throw new KonfliktZapisu();
      return wersja + 1;
    },
  };
}
export class KonfliktZapisu extends Error {
  constructor() { super('Te rozgrywki zmieniono w innym oknie albo na innym urządzeniu. Odśwież stronę; ostatnia zmiana stąd nie została zapisana.'); this.name = 'KonfliktZapisu'; }
}
