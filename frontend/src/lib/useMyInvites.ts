'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from './auth';
import { getMyInvites, type InviteWithEvent } from './playerInvites';
import { getMyParticipationMap, type MyEventRelation, type MyEventStatus } from './events';
import { isEventJoinable } from './eventDates';
import { czytajPamiec, zapiszPamiec, usePrzedMalowaniem } from './pamiecEkranu';
import type { EventItem } from '@/types';

export interface UseMyInvitesResult {
  /** Invites still awaiting a reaction — same filter InvitesSection applies
   *  on the dashboard, so the badge on /wydarzenia and the tab count on
   *  /moje-gry agree with the home page on what counts as "open". */
  open: InviteWithEvent[];
  openCount: number;
  loading: boolean;
  statusFor: (event: EventItem) => MyEventRelation;
}

/**
 * Named match invites (event_player_invites, migracja 060) for the current
 * user. Self-contained (fetches its own participation map, same pattern as
 * useDashboardData) so it can be dropped into any page — /wydarzenia's badge
 * and /moje-gry's "Zaproszenia" tab both use it — without depending on the
 * home dashboard's hook.
 */
export function useMyInvites(): UseMyInvitesResult {
  const { user, loading: authLoading } = useAuth();
  const [invites, setInvites] = useState<InviteWithEvent[]>([]);
  const [participationMap, setParticipationMap] = useState<Record<string, MyEventStatus>>({});
  const [loading, setLoading] = useState(true);

  // Last answer first (`lib/pamiecEkranu.ts`, 2026-12-07): the cards on
  // "Szukaj" used to come up as "Wolne 13" and turn into "Grasz ✓" with a
  // frame a moment later. Screens wait on `loading` under their loading
  // screen; with a remembered answer there is nothing to wait for.
  usePrzedMalowaniem(() => {
    if (!user) return;
    const zapis = czytajPamiec<{ invites: InviteWithEvent[]; mapa: Record<string, MyEventStatus> }>(`zaproszenia:${user.id}`);
    if (!zapis) return;
    setInvites(zapis.invites);
    setParticipationMap(zapis.mapa);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    // Still loading while auth settles: "no user yet" is not "logged out".
    if (!user) { setInvites([]); setParticipationMap({}); setLoading(authLoading); return; }
    let cancelled = false;
    if (czytajPamiec(`zaproszenia:${user.id}`) === undefined) setLoading(true);
    Promise.allSettled([getMyInvites(user.id), getMyParticipationMap(user.id)]).then(([invitesR, mapR]) => {
      if (cancelled) return;
      // `isEventJoinable` porównuje datę I godzinę — `isUpcoming` zostawiało
      // w zaproszeniach mecze, które dziś już się odbyły.
      const noweInvites = invitesR.status === 'fulfilled' ? invitesR.value.filter(({ event }) => isEventJoinable(event)) : [];
      const nowaMapa = mapR.status === 'fulfilled' ? mapR.value : {};
      setInvites(noweInvites);
      setParticipationMap(nowaMapa);
      setLoading(false);
      if (invitesR.status === 'fulfilled' && mapR.status === 'fulfilled') {
        zapiszPamiec(`zaproszenia:${user.id}`, { invites: noweInvites, mapa: nowaMapa });
      }
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, authLoading]);

  const statusFor = useCallback((event: EventItem): MyEventRelation => ({
    isOrganizer: !!user && event.organizerId === user.id,
    status: participationMap[event.id] ?? 'none',
  }), [user, participationMap]);

  // Only 'invited' status counts as open — an invite the user already
  // answered (joined, observing, pending, reserve) no longer carries it, see
  // lib/events.ts#getMyParticipationMap.
  const open = useMemo(
    () => invites.filter(({ event }) => statusFor(event).status === 'invited'),
    [invites, statusFor],
  );

  return { open, openCount: open.length, loading, statusFor };
}
