import { supabase } from '@/lib/supabase';

/**
 * Czy użytkownik ma już jakąś aktywność: zorganizowany mecz, udział w meczu,
 * lub członkostwo w grupie. Potrzebne do PostSignupRoleModal — jeśli ma
 * aktywność, modalna nie pojawia się, użytkownik od razu widzi swoją rolę
 * z historii, a nie jest proszony żeby ją wybrać.
 */
export async function maJuzAktywnosc(userId: string | undefined): Promise<boolean> {
  if (!userId) return false;

  try {
    const timeoutMs = 3000;

    // `events` nie ma `user_id`: organizatora trzyma `organizer_id`. Do
    // 2026-12-07 pierwsze z trzech zapytań kończyło się zawsze błędem 400
    // i po cichu liczyło jako „brak meczów”.
    const checkActivity = async (table: string, kolumna = 'user_id'): Promise<boolean> => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const { count } = await supabase
          .from(table)
          .select('*', { count: 'exact', head: true })
          .eq(kolumna, userId);
        return (count ?? 0) > 0;
      } finally {
        clearTimeout(timeout);
      }
    };

    const [hasEvents, hasParticipations, hasGroupMemberships] = await Promise.all([
      checkActivity('events', 'organizer_id').catch(() => false),
      checkActivity('event_participants').catch(() => false),
      checkActivity('group_members').catch(() => false),
    ]);

    return hasEvents || hasParticipations || hasGroupMemberships;
  } catch {
    return false;
  }
}
