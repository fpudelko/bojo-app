'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, LogIn } from 'lucide-react';
import Header from '@/components/layout/Header';
import Button from '@/components/ui/Button';
import TytulEkranu from '@/components/layout/TytulEkranu';
import { EventBrowseCard } from '@/components/EventBrowseCard';
import { useAuth } from '@/lib/auth';
import { getMyParticipatedEvents, type MyEventRelation } from '@/lib/events';
import { terazWPolsce } from '@/lib/czasPolski';
import { splitMyEvents } from '@/lib/myEvents';
import { useWstecz } from '@/lib/historia';
import type { EventItem } from '@/types';

/**
 * Match history (owner's decision 2026-12-05): moved from the "Historia" tab
 * of "Moje mecze" to the profile, so "Moje mecze" is one list of what is
 * coming. Played and cancelled matches, newest first (`splitMyEvents`).
 *
 * „Powtórz ten mecz" tu się nie powtarza: kto chce powtórzyć mecz, otwiera
 * go i używa „Powtórz mecz” (`EventDetailClient.tsx`) albo karty „Po meczu”
 * (`PoMeczuCard.tsx`), tak jak na dawnej zakładce.
 */
export default function HistoriaMeczowPage() {
  const { user, loading: authLoading } = useAuth();
  const wstecz = useWstecz('/profil');
  const [items, setItems] = useState<{ event: EventItem; relation: MyEventRelation }[] | null>(null);
  const [blad, setBlad] = useState(false);

  useEffect(() => {
    if (!user) return;
    let aktualne = true;
    // Only up to today: upcoming matches are on "Moje mecze".
    getMyParticipatedEvents(user.id, { doDnia: terazWPolsce().data })
      .then((v) => { if (aktualne) setItems(v); })
      .catch(() => { if (aktualne) setBlad(true); });
    return () => { aktualne = false; };
  }, [user]);

  if (!authLoading && !user) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 flex items-center justify-center px-4">
          <div className="text-center max-w-sm">
            <h1 className="font-display text-2xl font-bold text-ink mb-2">Historia meczów</h1>
            <p className="text-slate-400 text-sm mb-6">Zaloguj się, aby zobaczyć rozegrane mecze.</p>
            <Button onClick={() => { window.location.href = `/logowanie?next=${encodeURIComponent(window.location.pathname)}`; }} className="inline-flex items-center gap-2">
              <LogIn className="w-4 h-4" /> Zaloguj się
            </Button>
          </div>
        </main>
      </div>
    );
  }

  const historia = items ? splitMyEvents(items).history : [];

  return (
    <div className="min-h-screen flex flex-col bg-canvas">
      <Header />
      <main className="flex-1 max-w-2xl mx-auto w-full px-4 py-8 space-y-6">
        <button onClick={wstecz} className="-mt-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-ink transition-colors">
          <ArrowLeft className="w-4 h-4" /> Wróć
        </button>
        <TytulEkranu tytul="Historia meczów" className="-mt-4" />
        {blad ? (
          <p className="py-12 text-center text-sm text-slate-400">Nie udało się załadować historii. Odśwież stronę.</p>
        ) : items === null ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-[76px] rounded-2xl border border-slate-700/80 bg-slate-800 animate-pulse" />
            ))}
          </div>
        ) : historia.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-4xl">🗓️</p>
            <p className="mt-3 text-sm text-slate-400">Brak historii meczów</p>
            <p className="mt-1 text-xs text-slate-400">Rozegrane mecze pojawią się tutaj.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {historia.map(({ event, relation }) => (
              <EventBrowseCard key={event.id} event={event} relation={relation} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
