'use client';

import { useRef, useState } from 'react';
import { Check, Repeat } from 'lucide-react';
import { clsx } from 'clsx';
import {
  cenaTerminu, naMinuty, rodzajKafla, zMinut, zajmujeTermin, zlKrotko,
  type BoiskoObiektu, type PozycjaCennika, type RezerwacjaObiektu,
} from '@/lib/rezerwacjeObiektu';
import { FOKUS, KAFEL, KRESKI } from './styl';

export interface Termin { boiskoId: string; data: string; od: string; do: string; czesc: number | null }
export interface KolumnaGrafiku { klucz: string; boisko: BoiskoObiektu; data: string; naglowek: React.ReactNode; dzis?: boolean }

const KROK = 30;

/**
 * The time grid: columns are courts (day view) or days (week view).
 *
 * Everything is placed in percent of the visible hour range, so the grid fills
 * the whole monitor when the day is short and scrolls when it is long. With a
 * mouse the owner DRAGS over free hours to book them; a tap on a phone takes
 * one hour, because a drag there must keep scrolling the page.
 */
export default function SiatkaGrafiku({ kolumny, rezerwacje, cennik, zakres, teraz, wybrana, szkic, onSzkic, onWybierz }: {
  kolumny: KolumnaGrafiku[]; rezerwacje: RezerwacjaObiektu[]; cennik: PozycjaCennika[]; zakres: [number, number];
  /** Minutes since midnight in Poland; `null` before mount. */
  teraz: number | null; wybrana: string | null; szkic: Termin | null;
  onSzkic: (t: Termin) => void; onWybierz: (r: RezerwacjaObiektu) => void;
}) {
  const [od, doG] = zakres;
  const godziny = Array.from({ length: doG - od }, (_, i) => od + i);
  const poz = (a: number, b: number) => ({ top: `${((a / 60 - od) / (doG - od)) * 100}%`, height: `${((b - a) / 60 / (doG - od)) * 100}%` });

  return (
    <div className="flex min-h-full flex-col" style={{ minWidth: 48 + kolumny.length * 104 }}>
      <div className="sticky top-0 z-20 flex border-b border-[#1d4a32] bg-[#061d12]">
        <div className="w-12 shrink-0 lg:w-14" />
        {kolumny.map((k) => <div key={k.klucz} className="min-w-0 flex-1 border-l border-[#123322] px-2 py-2.5 lg:px-3">{k.naglowek}</div>)}
      </div>
      <div className="relative flex flex-1" style={{ minHeight: godziny.length * 54 }}>
        <div className="relative w-12 shrink-0 lg:w-14" aria-hidden="true">
          {godziny.map((h) => (
            <span key={h} className="absolute right-2 pt-1 text-xs tabular-nums text-[#7fa18e]" style={{ top: `${((h - od) / (doG - od)) * 100}%` }}>{h}:00</span>
          ))}
        </div>
        {kolumny.map((k) => (
          <Kolumna
            key={k.klucz} k={k} zwarty={kolumny.length > 4} od={od} doG={doG} poz={poz} cennik={cennik} wybrana={wybrana} onSzkic={onSzkic} onWybierz={onWybierz}
            szkic={szkic?.boiskoId === k.boisko.id && szkic.data === k.data ? szkic : null}
            rezerwacje={rezerwacje.filter((r) => r.boiskoId === k.boisko.id && r.data === k.data && zajmujeTermin(r))}
            teraz={k.dzis && teraz !== null && teraz >= od * 60 && teraz <= doG * 60 ? teraz : null}
          />
        ))}
      </div>
    </div>
  );
}

function Kolumna({ k, zwarty, od, doG, poz, rezerwacje, cennik, wybrana, szkic, teraz, onSzkic, onWybierz }: {
  k: KolumnaGrafiku; zwarty: boolean; od: number; doG: number; poz: (a: number, b: number) => { top: string; height: string };
  rezerwacje: RezerwacjaObiektu[]; cennik: PozycjaCennika[]; wybrana: string | null; szkic: Termin | null; teraz: number | null;
  onSzkic: (t: Termin) => void; onWybierz: (r: RezerwacjaObiektu) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const ciag = useRef<{ start: number; dol: number; gora: number; czesc: number | null; ruszyl: boolean } | null>(null);
  const [podglad, setPodglad] = useState<Termin | null>(null);
  const { czesci } = k.boisko;

  const minutaZ = (y: number) => {
    const p = el.current!.getBoundingClientRect();
    return od * 60 + Math.max(0, Math.min(0.9999, (y - p.top) / p.height)) * (doG - od) * 60;
  };

  /** Free stretch around the pointer. On a divisible court, next to a taken
   *  half, it is the stretch of the half that was clicked. */
  const zacznij = (x: number, y: number) => {
    const start = Math.floor(minutaZ(y) / KROK) * KROK;
    const obok = (a: number, b: number) => rezerwacje.filter((r) => naMinuty(r.od) < b && naMinuty(r.do) > a);
    let czesc: number | null = null;
    if (czesci > 1 && obok(start, start + KROK).length > 0) {
      const p = el.current!.getBoundingClientRect();
      czesc = Math.min(czesci, Math.floor(((x - p.left) / p.width) * czesci) + 1);
    }
    const moje = rezerwacje.filter((r) => czesc === null || r.czesc === null || r.czesc === czesc);
    if (moje.some((r) => naMinuty(r.od) < start + KROK && naMinuty(r.do) > start)) return null;
    const dol = Math.max(0, ...moje.map((r) => naMinuty(r.do)).filter((m) => m <= start));
    const gora = Math.min(1440, ...moje.map((r) => naMinuty(r.od)).filter((m) => m > start));
    return { start, dol, gora, czesc, ruszyl: false };
  };
  const termin = (c: NonNullable<typeof ciag.current>, a: number, b: number): Termin =>
    ({ boiskoId: k.boisko.id, data: k.data, od: zMinut(Math.max(c.dol, a)), do: zMinut(Math.min(c.gora, b)), czesc: c.czesc });

  const naKafelku = (e: React.SyntheticEvent) => (e.target as HTMLElement).closest('[data-kafel]') !== null;

  const otwarte = cennik.filter((p) => p.boiskoId === k.boisko.id && p.dzien === (new Date(`${k.data}T00:00:00Z`).getUTCDay() || 7));
  const rysowany = podglad ?? szkic;

  return (
    <div
      ref={el}
      data-kolumna={k.klucz}
      className="relative min-w-0 flex-1 cursor-cell touch-pan-y select-none border-l border-[#123322]"
      style={KRESKI}
      onPointerDown={(e) => {
        if (e.pointerType !== 'mouse' || e.button !== 0 || naKafelku(e)) return;
        const c = zacznij(e.clientX, e.clientY);
        if (!c) return;
        ciag.current = c;
        el.current!.setPointerCapture(e.pointerId);
        setPodglad(termin(c, c.start, c.start + 60));
      }}
      onPointerMove={(e) => {
        const c = ciag.current;
        if (!c) return;
        const m = minutaZ(e.clientY);
        const kon = Math.floor(m / KROK) * KROK;
        if (kon !== c.start) c.ruszyl = true;
        if (c.ruszyl) setPodglad(termin(c, Math.min(c.start, kon), Math.max(c.start, kon) + KROK));
      }}
      onPointerUp={() => { if (ciag.current && podglad) onSzkic(podglad); ciag.current = null; setPodglad(null); }}
      onPointerCancel={() => { ciag.current = null; setPodglad(null); }}
      onClick={(e) => {
        // Mouse already handled above; this is the tap on a phone.
        if ((e.nativeEvent as PointerEvent).pointerType === 'mouse' || naKafelku(e)) return;
        const c = zacznij(e.clientX, e.clientY);
        if (c) onSzkic(termin(c, c.start, c.start + 60));
      }}
    >
      {/* Open hours: solid ground over the hatch, with the price of a free hour. */}
      {otwarte.map((p) => {
        const a = Math.max(naMinuty(p.od), od * 60), b = Math.min(naMinuty(p.do), doG * 60);
        return b > a ? <div key={p.od} className="pointer-events-none absolute inset-x-0 bg-[#0a2618]" style={poz(a, b)} /> : null;
      })}
      {Array.from({ length: doG - od }, (_, i) => (od + i) * 60).map((m) => {
        const zajete = rezerwacje.some((r) => naMinuty(r.od) < m + 60 && naMinuty(r.do) > m);
        const cena = cenaTerminu(cennik, k.boisko.id, k.data, zMinut(m), zMinut(m + 60));
        return (
          <div key={m} className="pointer-events-none absolute inset-x-0 border-t border-[#1d4a32]/70" style={poz(m, m + 60)}>
            <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-[#1d4a32]/40" />
            {!zajete && cena !== null && <span className="absolute left-2 top-1 text-xs tabular-nums text-[#6f9381] lg:left-3">{zlKrotko(cena)}</span>}
          </div>
        );
      })}

      {rezerwacje.map((r) => <Kafel key={r.id} r={r} czesci={czesci} poz={poz} zwarty={zwarty} wybrany={wybrana === r.id} onClick={() => onWybierz(r)} />)}

      {rysowany && naMinuty(rysowany.do) > naMinuty(rysowany.od) && (
        <div className="pointer-events-none absolute z-10 p-[2px]" style={{ ...poz(naMinuty(rysowany.od), naMinuty(rysowany.do)), ...szerokosc(rysowany.czesc, czesci) }}>
          <div data-szkic className="h-full overflow-hidden rounded-[10px] border-2 border-accent-500 bg-[#3a2b08]/90 px-2 py-1 text-[13px] font-bold tabular-nums text-accent-300">
            {rysowany.od}–{rysowany.do}
          </div>
        </div>
      )}
      {teraz !== null && (
        <div className="pointer-events-none absolute inset-x-0 z-10" style={{ top: poz(teraz, teraz).top }} aria-hidden="true">
          <div className="absolute -left-1 -top-1 h-2 w-2 rounded-full bg-white" /><div className="border-t-2 border-white/80" />
        </div>
      )}
    </div>
  );
}

const szerokosc = (czesc: number | null, czesci: number) =>
  czesc === null ? { left: 0, right: 0 } : { left: `${((czesc - 1) / czesci) * 100}%`, width: `${100 / czesci}%` };

/** `zwarty` = week view: a narrow column has room for the name and the start
 *  hour; the end shows in the tile's height and in the details. */
function Kafel({ r, czesci, poz, zwarty, wybrany, onClick }: {
  r: RezerwacjaObiektu; czesci: number; poz: (a: number, b: number) => { top: string; height: string }; zwarty: boolean; wybrany: boolean; onClick: () => void;
}) {
  const rodzaj = rodzajKafla(r);
  const minut = naMinuty(r.do) - naMinuty(r.od);
  return (
    <div data-kafel className="absolute p-[2px]" style={{ ...poz(naMinuty(r.od), naMinuty(r.do)), ...szerokosc(r.czesc, czesci) }}>
      <button
        type="button" onClick={onClick} title={`${r.nazwa}, ${r.od}–${r.do}`}
        style={rodzaj === 'blokada' ? KRESKI : undefined}
        className={clsx(
          'relative flex h-full w-full flex-col items-start overflow-hidden rounded-[10px] px-2 text-left transition-colors lg:px-2.5', FOKUS,
          minut >= 60 ? 'py-1.5' : 'justify-center py-0', KAFEL[rodzaj], wybrany && 'ring-2 ring-accent-500',
        )}
      >
        <span className={clsx('w-full font-semibold leading-tight', zwarty && minut >= 90 && r.czesc === null ? 'line-clamp-2' : 'truncate', minut >= 60 ? 'text-[13px] lg:text-sm' : 'text-xs')}>{r.nazwa}</span>
        {minut >= 60 && (
          <span className="mt-0.5 flex w-full items-center gap-1 text-xs tabular-nums opacity-80">
            <span className="truncate">{zwarty ? r.od : `${r.od}–${r.do}`}</span>
            {r.seriaId && !(zwarty && r.czesc) && <Repeat className="h-3 w-3 shrink-0" aria-label="Powtarza się" />}
          </span>
        )}
        {minut >= (zwarty ? 120 : 90) && r.rodzaj !== 'blokada' && (
          <span className="mt-auto flex items-center whitespace-nowrap gap-1 text-xs tabular-nums opacity-80">
            {zlKrotko(r.cenaGrosze)}{r.oplacona && <><Check className="h-3.5 w-3.5" aria-label="Opłacone" />{!zwarty && <span className="hidden lg:inline">opłacone</span>}</>}
          </span>
        )}
      </button>
    </div>
  );
}
