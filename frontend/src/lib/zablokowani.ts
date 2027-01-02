// People I blocked, kept once per tab. A block has to hide their messages at
// once and on every screen (App Store 1.2), so the lists read it from here
// instead of asking the database one by one.
import { useEffect, useSyncExternalStore } from 'react';
import { supabase } from './supabase';
import { useAuth } from './auth';
import { odblokuj, zablokuj } from './dm';

export interface Zablokowany { id: string; nazwa: string }

const PUSTO: ReadonlySet<string> = new Set();
let zbior: ReadonlySet<string> = PUSTO;
let czyj: string | null = null;
const sluchacze = new Set<() => void>();

function ustaw(nowy: ReadonlySet<string>) {
  zbior = nowy;
  sluchacze.forEach((f) => f());
}

async function wczytaj(mojId: string) {
  czyj = mojId;
  ustaw(PUSTO);
  const { data, error } = await supabase.from('user_blocks').select('blocked_id').eq('blocker_id', mojId);
  if (error) { czyj = null; console.warn('[zablokowani]', error.message); return; }
  if (czyj === mojId) ustaw(new Set((data ?? []).map((r) => r.blocked_id as string)));
}

export function useZablokowani(): ReadonlySet<string> {
  const { user } = useAuth();
  const mojId = user?.id ?? null;
  useEffect(() => {
    if (mojId === czyj) return;
    if (mojId) void wczytaj(mojId);
    else { czyj = null; ustaw(PUSTO); }
  }, [mojId]);
  return useSyncExternalStore(
    (f) => { sluchacze.add(f); return () => { sluchacze.delete(f); }; },
    () => zbior,
    () => PUSTO,
  );
}

export async function ustawBlokade(mojId: string, drugiId: string, blokuj: boolean): Promise<void> {
  await (blokuj ? zablokuj : odblokuj)(mojId, drugiId);
  const nowy = new Set(zbior);
  if (blokuj) nowy.add(drugiId); else nowy.delete(drugiId);
  ustaw(nowy);
}

/** Names for the list in the profile. */
export async function nazwyZablokowanych(ids: string[]): Promise<Zablokowany[]> {
  if (!ids.length) return [];
  const { data, error } = await supabase.from('profiles').select('id, display_name').in('id', ids);
  if (error) throw new Error(error.message);
  const nazwy = new Map((data ?? []).map((r) => [r.id as string, r.display_name as string | null]));
  return ids.map((id) => ({ id, nazwa: nazwy.get(id) || 'Gracz' }));
}
