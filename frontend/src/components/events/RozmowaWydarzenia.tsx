'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { format, parseISO } from 'date-fns';
import { ArrowDown, Loader2, Send, Trash2 } from 'lucide-react';
import { bezZabieraniaSkupienia, etykietaDniaCzatu, koniecGrupyWiadomosci, taSamaGrupaWiadomosci } from '@/lib/czat';
import { useAuth, displayName } from '@/lib/auth';
import { useToast } from '@/lib/toast';
import { getComments, addComment, deleteComment } from '@/lib/comments';
import ZglosTresc from '@/components/moderacja/ZglosTresc';
import { useZablokowani } from '@/lib/zablokowani';
import type { TypTresci } from '@/lib/moderacja';
import type { EventComment } from '@/types';

export interface ZrodloRozmowy {
  pobierz: () => Promise<EventComment[]>;
  dodaj: (tresc: string) => Promise<EventComment>;
  usun: (id: string) => Promise<void>;
  typ: TypTresci;
}

/**
 * Rozmowa meczu — ten sam mechanizm i wygląd co RozmowaGrupy (chronologia
 * rosnąco, grupowanie wiadomości tej samej osoby, separatory dni, własny
 * scroll z auto-przewijaniem na dół, composer jako pigułka pod listą).
 * Dane to dawne `event_comments` (lib/comments.ts) — bez przypinania i bez
 * moderacji: to nie jest funkcja ekipy, tylko rozmowa uczestników jednego
 * meczu, więc każdy usuwa wyłącznie swoją wiadomość, tak jak w dawnym
 * EventComments, który ten komponent zastępuje.
 *
 * `zrodlo` swaps the match thread for another one of the same shape (a sparing
 *  squad); it must be referentially stable. */
export default function RozmowaWydarzenia({ eventId, klawiatura = false, zrodlo, podpowiedz = 'Napisz do uczestników…' }: {
  eventId: string; klawiatura?: boolean; zrodlo?: ZrodloRozmowy; podpowiedz?: string;
}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [wszystkie, setComments] = useState<EventComment[]>([]);
  const zablokowani = useZablokowani();
  const comments = zablokowani.size ? wszystkie.filter((c) => !zablokowani.has(c.userId)) : wszystkie;
  const [loading, setLoading] = useState(true);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [atBottom, setAtBottom] = useState(true);

  const listRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pierwszyRender = useRef(true);

  const load = useCallback(() => {
    (zrodlo ? zrodlo.pobierz() : getComments(eventId)).then(setComments).catch((e) => console.warn('[RozmowaWydarzenia]', e)).finally(() => setLoading(false));
  }, [eventId, zrodlo]);

  useEffect(() => { load(); }, [load]);

  const scrollDoDolu = useCallback((behavior: ScrollBehavior = 'smooth') => {
    bottomRef.current?.scrollIntoView({ behavior, block: 'end' });
  }, []);

  // Ta sama pułapka co w RozmowaGrupy/EventDetailClient: requestAnimationFrame,
  // bo kontener musi się najpierw przerenderować z nową wysokością.
  useEffect(() => {
    if (loading || comments.length === 0) return;
    requestAnimationFrame(() => scrollDoDolu(pierwszyRender.current ? 'auto' : 'smooth'));
    pierwszyRender.current = false;
  }, [loading, comments.length, scrollDoDolu]);

  // Klawiatura zabiera pół ekranu: lista kurczy się od dołu, a `scrollTop`
  // zostaje ten sam, więc najnowsza wiadomość ucieka pod krawędź dokładnie
  // w chwili, gdy ktoś zaczyna na nią odpowiadać. Wracamy na dół, ale tylko
  // jeśli użytkownik tam był — kto czyta starsze wiadomości, ma zostać przy nich.
  useEffect(() => {
    if (!klawiatura || !atBottom) return;
    requestAnimationFrame(() => scrollDoDolu('auto'));
    // Zależność wyłącznie od klawiatury: `atBottom` czytamy w momencie jej
    // pojawienia się, a nie śledzimy — inaczej każdy powrót w okolice dołu
    // dociągałby listę na siłę w trakcie czytania.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [klawiatura]);

  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 80);
  };

  const autoGrow = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 110)}px`;
  };
  useEffect(() => { autoGrow(); }, [body]);

  const handleAdd = async () => {
    if (!user || !body.trim() || busy) return;
    setBusy(true);
    try {
      const comment = await (zrodlo ? zrodlo.dodaj(body) : addComment(eventId, user.id, displayName(user), body));
      setBody('');
      setComments((prev) => [...prev, comment]);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    try {
      await (zrodlo ? zrodlo.usun(commentId) : deleteComment(commentId));
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Błąd', 'error');
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-100 bg-slate-50/60 shadow-sm dark:border-slate-700 dark:bg-slate-900/40">
      <div ref={listRef} onScroll={handleScroll} className="relative flex-1 overflow-y-auto px-3 py-3">
        {loading ? (
          <div className="flex justify-center py-8 text-slate-300"><Loader2 className="h-5 w-5 animate-spin" /></div>
        ) : comments.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">Cisza przed meczem</p>
            <p className="mt-1 text-sm text-slate-400">
              Napisz coś, gdzie parkujemy, kto bierze piłki, o której się zbieramy.
            </p>
          </div>
        ) : (
          <div>
            {comments.map((c, i) => {
              const poprzedni = comments[i - 1];
              const nastepny = comments[i + 1];
              const nowyDzien = !poprzedni || etykietaDniaCzatu(c.createdAt) !== etykietaDniaCzatu(poprzedni.createdAt);
              // Grupowanie pyta teraz TAKŻE o czas (`lib/czat.ts`): dotąd
              // wystarczał ten sam autor, więc wiadomość z rana i odpowiedź
              // z wieczora zlewały się w jeden blok.
              const tenSamNadawca = !nowyDzien && taSamaGrupaWiadomosci(poprzedni, c);
              const koniecGrupy = koniecGrupyWiadomosci(c, nastepny);
              const wlasny = user?.id === c.userId;

              return (
                <div key={c.id}>
                  {nowyDzien && (
                    <div className="my-3 flex justify-center">
                      <span className="rounded-full bg-slate-200/70 px-2.5 py-0.5 text-[11px] font-medium text-slate-500 dark:bg-slate-700 dark:text-slate-400">
                        {etykietaDniaCzatu(c.createdAt)}
                      </span>
                    </div>
                  )}
                  <div className={`flex items-end ${wlasny ? 'justify-end' : 'justify-start'} ${tenSamNadawca ? 'mt-0.5' : 'mt-2.5'}`}>
                    {/* Awatar przy OSTATNIM bąbelku grupy, nie przy pierwszym —
                        tak robią komunikatory: inicjał ZAMYKA cudzą wypowiedź.
                        Gdy grupa trwa, w tym samym miejscu stoi pusty dystans
                        o tej samej szerokości, żeby lewy brzeg bąbelków został
                        równo w linii zamiast skakać. */}
                    {!wlasny && (koniecGrupy ? (
                      <span className="mr-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-100 text-[11px] font-bold text-primary-700 dark:bg-primary-950 dark:text-primary-300" aria-hidden="true">
                        {c.userName.charAt(0).toUpperCase()}
                      </span>
                    ) : (
                      <span className="mr-1.5 w-7 shrink-0" aria-hidden="true" />
                    ))}
                    <div className="group relative max-w-[78%]">
                      {!wlasny && !tenSamNadawca && (
                        <p className="mb-0.5 px-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">{c.userName}</p>
                      )}
                      <div
                        className={[
                          'relative rounded-2xl py-1.5 pl-3 pr-12 text-sm',
                          wlasny ? 'rounded-br-sm bg-primary-700 text-white' : 'rounded-bl-sm bg-white text-ink shadow-sm dark:bg-slate-800',
                        ].join(' ')}
                      >
                        <p className="whitespace-pre-line py-0.5">{c.body}</p>
                        <span className={`pointer-events-none absolute bottom-1 right-2.5 text-[10px] ${wlasny ? 'text-primary-200' : 'text-slate-400'}`}>
                          {format(parseISO(c.createdAt), 'HH:mm')}
                        </span>
                      </div>
                      {!wlasny && <ZglosTresc typ={zrodlo?.typ ?? 'komentarz_meczu'} celId={c.id} autorId={c.userId} autorNazwa={c.userName} className="absolute -right-8 top-0 p-1.5" />}
                      {wlasny && (
                        <button
                          onClick={() => handleDelete(c.id)}
                          aria-label="Usuń wiadomość"
                          className="absolute -left-6 top-0.5 rounded p-0.5 text-slate-300 opacity-60 hover:text-red-500 hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>
        )}

        {!atBottom && comments.length > 0 && (
          <div className="pointer-events-none sticky bottom-1 z-10 flex justify-end pr-1">
            <button
              onClick={() => scrollDoDolu()}
              aria-label="Przewiń do najnowszych"
              className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-600 shadow-md ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600"
            >
              <ArrowDown className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {user && (
        <div data-bez-swipe className="flex shrink-0 items-end gap-2 border-t border-slate-100 bg-white p-2 dark:border-slate-700 dark:bg-slate-800">
          <textarea
            ref={textareaRef}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleAdd(); } }}
            placeholder={podpowiedz}
            rows={1}
            maxLength={1000}
            className="max-h-[110px] flex-1 resize-none rounded-2xl border border-slate-200 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100"
          />
          <button
            {...bezZabieraniaSkupienia}
            onClick={handleAdd}
            disabled={busy || !body.trim()}
            aria-label="Wyślij"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-700 text-white transition hover:bg-primary-800 disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </button>
        </div>
      )}
    </div>
  );
}
