'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import { Flag, X } from 'lucide-react';
import { clsx } from 'clsx';
import Button from '@/components/ui/Button';
import { useAuth } from '@/lib/auth';
import { useToast } from '@/lib/toast';
import { WARSTWA } from '@/lib/warstwy';
import { useBlokadaPrzewijania } from '@/lib/blokadaPrzewijania';
import { POWODY_ZGLOSZENIA, zglosTresc, type PowodZgloszenia, type TypTresci } from '@/lib/moderacja';
import { ustawBlokade, useZablokowani } from '@/lib/zablokowani';

interface Props {
  typ: TypTresci;
  celId: string;
  autorId?: string | null;
  autorNazwa?: string | null;
  onZamknij: () => void;
}

/** One window for both ways out: report the content, block the person. */
export function OknoZgloszeniaTresci({ typ, celId, autorId, autorNazwa, onZamknij }: Props) {
  const { user } = useAuth();
  const { toast } = useToast();
  const zablokowani = useZablokowani();
  const [powod, setPowod] = useState<PowodZgloszenia | null>(null);
  const [opis, setOpis] = useState('');
  const [blokuj, setBlokuj] = useState(false);
  const [busy, setBusy] = useState(false);
  useBlokadaPrzewijania(true);
  useEffect(() => {
    const naKlawisz = (e: KeyboardEvent) => { if (e.key === 'Escape') onZamknij(); };
    window.addEventListener('keydown', naKlawisz);
    return () => window.removeEventListener('keydown', naKlawisz);
  }, [onZamknij]);

  const mozeBlokowac = !!user && !!autorId && autorId !== user.id && !zablokowani.has(autorId);
  const kto = autorNazwa || 'tę osobę';

  const wyslij = async (tylkoBlokada: boolean) => {
    if (!user || busy || (!tylkoBlokada && !powod)) return;
    setBusy(true);
    try {
      if (!tylkoBlokada && powod) await zglosTresc(typ, celId, powod, opis);
      if (tylkoBlokada || blokuj) await ustawBlokade(user.id, autorId!, true);
      toast(tylkoBlokada ? 'Zablokowano. Nie zobaczysz jej wiadomości.' : 'Dziękujemy. Sprawdzimy to w ciągu 24 godzin.');
      onZamknij();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się wysłać zgłoszenia.', 'error');
      setBusy(false);
    }
  };

  // A portal: chats and sticky tabs make their own stacking contexts.
  return createPortal(
    <div
      className={`fixed inset-0 flex items-end justify-center bg-black/50 p-4 sm:items-center ${WARSTWA.modal}`}
      style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
      onClick={(e) => { e.stopPropagation(); onZamknij(); }}
      role="dialog"
      aria-modal="true"
      aria-label="Zgłoś treść"
      data-bez-swipe
    >
      <div className="relative max-h-[85dvh] w-full max-w-sm overflow-y-auto rounded-2xl bg-slate-800 p-6 text-white" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={onZamknij} aria-label="Zamknij" className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 hover:text-white">
          <X className="h-5 w-5" />
        </button>
        <h3 className="pr-8 font-display text-xl font-bold">Co jest nie tak?</h3>
        <p className="mt-1 text-sm text-slate-400">Zgłoszenie widzą tylko administratorzy Bojo.</p>
        <fieldset className="mt-3" disabled={busy}>
          <legend className="sr-only">Powód</legend>
          {(Object.entries(POWODY_ZGLOSZENIA) as [PowodZgloszenia, string][]).map(([wartosc, etykieta]) => (
            <label key={wartosc} className="flex min-h-[44px] cursor-pointer items-center gap-3 text-[15px]">
              <input type="radio" name="powod-zgloszenia" checked={powod === wartosc} onChange={() => setPowod(wartosc)} className="h-5 w-5 shrink-0 accent-primary-500" />
              {etykieta}
            </label>
          ))}
        </fieldset>
        {powod && (
          <textarea
            value={opis}
            onChange={(e) => setOpis(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder="Dodaj szczegóły (opcjonalnie)"
            aria-label="Szczegóły zgłoszenia"
            className="mt-2 w-full resize-none rounded-xl border border-slate-600 bg-slate-900 px-3 py-2 text-base text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
        )}
        {mozeBlokowac && powod && (
          <label className="mt-2 flex min-h-[44px] cursor-pointer items-center gap-3 text-[15px]">
            <input type="checkbox" checked={blokuj} onChange={(e) => setBlokuj(e.target.checked)} className="h-5 w-5 shrink-0 accent-primary-500" />
            <span className="min-w-0 break-words">Zablokuj też: {kto}</span>
          </label>
        )}
        <div className="mt-4 space-y-2">
          <Button onClick={() => void wyslij(false)} disabled={!powod} isLoading={busy} className="w-full">Wyślij zgłoszenie</Button>
          {mozeBlokowac && !powod && (
            <Button variant="outline" onClick={() => void wyslij(true)} disabled={busy} className="w-full">
              <span className="truncate">Tylko zablokuj: {kto}</span>
            </Button>
          )}
        </div>
        <p className="mt-3 text-center text-xs text-slate-400">
          <Link href="/bezpieczenstwo" className="inline-block py-2 underline">Zasady i kontakt</Link>
        </p>
      </div>
    </div>,
    document.body,
  );
}

/** Opens the window. Nothing for the author and for someone signed out. */
export default function ZglosTresc({ napis, className, styl, children, ...okno }: Omit<Props, 'onZamknij'> & {
  /** With text it is a quiet line at the bottom of a screen, without it a flag next to the content. */
  napis?: string;
  className?: string;
  styl?: React.CSSProperties;
  children?: React.ReactNode;
}) {
  const { user } = useAuth();
  const [otwarte, setOtwarte] = useState(false);
  if (!user || okno.autorId === user.id) return null;
  return (
    <>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setOtwarte(true); }}
        style={styl}
        aria-label={napis ? undefined : `Zgłoś: ${okno.autorNazwa ?? 'treść'}`}
        className={clsx(napis ? 'mx-auto flex min-h-[44px] items-center justify-center gap-1.5 px-3 text-xs text-slate-500 underline-offset-2 hover:text-slate-300 hover:underline' : 'text-slate-400 opacity-70 hover:text-red-400 hover:opacity-100', className)}
      >
        {children ?? <Flag className="h-3.5 w-3.5" aria-hidden />}
        {napis}
      </button>
      {otwarte && <OknoZgloszeniaTresci {...okno} onZamknij={() => setOtwarte(false)} />}
    </>
  );
}
