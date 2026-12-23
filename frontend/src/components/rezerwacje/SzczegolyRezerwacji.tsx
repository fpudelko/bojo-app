'use client';

import { useState } from 'react';
import { CalendarDays, Check, Clock, Mail, MapPin, Phone, Repeat, StickyNote } from 'lucide-react';
import { clsx } from 'clsx';
import Button from '@/components/ui/Button';
import { chwilaWPolsce } from '@/lib/czasPolski';
import { linkTelefonu } from '@/lib/telefon';
import { OPIS_KAFLA, formatDnia, rodzajKafla, zlKrotko, type BoiskoObiektu, type RezerwacjaObiektu, type ZmianaRezerwacji } from '@/lib/rezerwacjeObiektu';
import { FOKUS, KAFEL } from './styl';

export const nazwaCzesci = (b: BoiskoObiektu | undefined, czesc: number | null) =>
  !b ? '' : czesc === null ? b.nazwa : `${b.nazwa}, ${b.czesci === 2 ? `połowa ${'AB'[czesc - 1]}` : `część ${czesc}`}`;

const terminOdpowiedzi = (iso: string) => {
  const { data, godzina } = chwilaWPolsce(iso);
  return `do ${formatDnia(data, { day: 'numeric', month: 'long' })}, ${godzina}`;
};

export default function SzczegolyRezerwacji({ r, boisko, onZmien, onEdytuj, onOdwolaj }: {
  r: RezerwacjaObiektu; boisko: BoiskoObiektu | undefined;
  onZmien: (z: ZmianaRezerwacji, komunikat: string) => Promise<void>; onEdytuj: () => void; onOdwolaj: () => void;
}) {
  const [wTrakcie, setWTrakcie] = useState(false);
  const rodzaj = rodzajKafla(r);
  const prosba = rodzaj === 'prosba';
  const zrob = async (z: ZmianaRezerwacji, k: string) => { setWTrakcie(true); try { await onZmien(z, k); } finally { setWTrakcie(false); } };
  const wiersz = 'flex items-start gap-3 text-[15px] text-[#e2eee7]';
  const ik = 'mt-0.5 h-[18px] w-[18px] shrink-0 text-[#7fa18e]';

  return (
    <div className="space-y-5">
      <div>
        <span className={clsx('inline-block rounded-md px-2 py-0.5 text-xs font-semibold', KAFEL[rodzaj])}>{OPIS_KAFLA[rodzaj]}</span>
        <h2 className="mt-2 break-words text-2xl font-bold text-white">{r.nazwa}</h2>
      </div>
      <div className="space-y-2.5">
        <p className={wiersz}><CalendarDays className={ik} aria-hidden="true" />{formatDnia(r.data, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <p className={wiersz}><Clock className={ik} aria-hidden="true" /><span className="tabular-nums">{r.od}–{r.do}</span></p>
        <p className={wiersz}><MapPin className={ik} aria-hidden="true" />{nazwaCzesci(boisko, r.czesc)}</p>
        {r.seriaId && <p className={wiersz}><Repeat className={ik} aria-hidden="true" />Powtarza się</p>}
        {r.telefon && <p className={wiersz}><Phone className={ik} aria-hidden="true" /><a href={linkTelefonu(r.telefon)} className="tabular-nums underline decoration-[#2a5f43] underline-offset-4 hover:decoration-white">{r.telefon}</a></p>}
        {r.email && <p className={wiersz}><Mail className={ik} aria-hidden="true" /><a href={`mailto:${r.email}`} className="min-w-0 break-all underline decoration-[#2a5f43] underline-offset-4 hover:decoration-white">{r.email}</a></p>}
        {r.notatka && <p className={wiersz}><StickyNote className={ik} aria-hidden="true" /><span className="min-w-0 whitespace-pre-line break-words">{r.notatka}</span></p>}
      </div>

      {r.rodzaj !== 'blokada' && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#04150d] p-4">
          <div>
            <p className="font-display text-2xl font-bold tabular-nums text-white">{zlKrotko(r.cenaGrosze)}</p>
            <p className="text-[13px] text-[#9dbfab]">Na miejscu</p>
          </div>
          {!prosba && (
            <button type="button" disabled={wTrakcie} aria-pressed={r.oplacona}
              onClick={() => void zrob({ oplacona: !r.oplacona }, r.oplacona ? 'Oznaczono jako nieopłacone' : 'Oznaczono jako opłacone')}
              className={clsx('inline-flex h-10 shrink-0 items-center whitespace-nowrap gap-1.5 rounded-xl border px-3 text-sm font-semibold transition-colors', FOKUS,
                r.oplacona ? 'border-transparent bg-[#1a7a4b] text-white' : 'border-[#2a5f43] text-[#cfe3d7] hover:bg-white/[0.06]')}>
              {r.oplacona && <Check className="h-4 w-4" aria-hidden="true" />}{r.oplacona ? 'Opłacone' : 'Oznacz opłacone'}
            </button>
          )}
        </div>
      )}

      {prosba && r.waznaDo && <p className="text-[15px] text-[#cfe3d7]">Odpowiedz {terminOdpowiedzi(r.waznaDo)}. Potem prośba wygaśnie i termin się zwolni.</p>}

      {prosba ? (
        <div className="flex gap-2">
          <Button variant="outline" className="h-11 flex-1" disabled={wTrakcie} onClick={() => void zrob({ status: 'odmowiona' }, 'Prośba odrzucona')}>Odmów</Button>
          <Button variant="akceptacja" className="h-11 flex-1" isLoading={wTrakcie} onClick={() => void zrob({ status: 'potwierdzona' }, 'Rezerwacja potwierdzona')}>Potwierdź</Button>
        </div>
      ) : (
        <div className="flex gap-2">
          <Button variant="outline" className="h-11 flex-1" onClick={onEdytuj}>Zmień</Button>
          <Button variant="outline" className="h-11 flex-1" onClick={onOdwolaj}>{r.rodzaj === 'blokada' ? 'Zdejmij blokadę' : 'Odwołaj'}</Button>
        </div>
      )}
    </div>
  );
}
