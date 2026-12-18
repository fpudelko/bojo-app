// Organizer access to a tournament's visit statistics (migration 215).
//
// The report itself (`analityka_turnieju()`) is admin-only until an admin
// shares it for one tournament. Sharing is a row in its own table rather than
// a column on `turnieje`, because organizers may update their own tournament
// row and would switch a column on themselves. RLS: admins write, admins and
// tournament managers read.
import { supabase } from './supabase';

/** Has an admin shared the statistics of this tournament with its organizers? */
export async function czyStatystykiUdostepnione(turniejId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('turniej_statystyki_udostepnione')
    .select('turniej_id')
    .eq('turniej_id', turniejId)
    .maybeSingle();
  // Without migration 215 the table does not exist: nothing is shared.
  if (error) return false;
  return !!data;
}

/** Admin only: share (or stop sharing) the statistics with the organizers. */
export async function ustawUdostepnienieStatystyk(turniejId: string, udostepnij: boolean): Promise<void> {
  if (udostepnij) {
    const { error } = await supabase
      .from('turniej_statystyki_udostepnione')
      .upsert({ turniej_id: turniejId }, { onConflict: 'turniej_id', ignoreDuplicates: true });
    if (error) throw error;
    return;
  }
  // DELETE under RLS silently removes 0 rows for a non-admin, so confirm it is gone.
  const { error } = await supabase.from('turniej_statystyki_udostepnione').delete().eq('turniej_id', turniejId);
  if (error) throw error;
  if (await czyStatystykiUdostepnione(turniejId)) throw new Error('Nie udało się wyłączyć udostępnienia.');
}
