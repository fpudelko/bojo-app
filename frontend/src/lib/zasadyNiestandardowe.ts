// Niestandardowe zasady turnieju (migracja 230): organizator opisuje, czego
// Bojo nie umie, administratorzy dostają powiadomienie i mail, a ich odpowiedź
// wraca do organizatora.
import { supabase } from './supabase';

export interface ProsbaOZasady {
  id: string;
  opis: string;
  status: 'nowe' | 'w_toku' | 'zamkniete';
  odpowiedz: string | null;
  wyslanaAt: string;
}

export async function zglosZasadyTurnieju(turniejId: string, opis: string): Promise<void> {
  const tresc = opis.trim();
  if (!tresc) throw new Error('Opisz zasady, których brakuje');
  const { error } = await supabase.rpc('zglos_zasady_turnieju', { p_turniej: turniejId, p_opis: tresc });
  if (error) throw new Error(error.message);
}

export async function getProsbyOZasady(turniejId: string): Promise<ProsbaOZasady[]> {
  const { data, error } = await supabase.rpc('prosby_o_zasady', { p_turniej: turniejId });
  if (error) throw new Error(error.message);
  return ((data ?? []) as { id: string; opis: string; status: ProsbaOZasady['status']; odpowiedz: string | null; wyslana_at: string }[])
    .map((w) => ({ id: w.id, opis: w.opis, status: w.status, odpowiedz: w.odpowiedz, wyslanaAt: w.wyslana_at }));
}
