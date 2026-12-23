'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import { clsx } from 'clsx';
import Button from '@/components/ui/Button';
import { useToast } from '@/lib/toast';
import { usePotwierdzenie } from '@/lib/usePotwierdzenie';
import { terazWPolsce } from '@/lib/czasPolski';
import { WARSTWA } from '@/lib/warstwy';
import { plural } from '@/lib/plural';
import {
  DNI, cenaTerminu, dodajDni, dzienTygodnia, formatDnia, naMinuty, oblozenie, poczatekTygodnia, podsumuj, zMinut, zakresGodzin, zlKrotko, koliduje,
  type NowaRezerwacja, type PanelObiektuDane, type RezerwacjaObiektu, type ZmianaRezerwacji, type ZrodloGrafiku,
} from '@/lib/rezerwacjeObiektu';
import FormularzRezerwacji from './FormularzRezerwacji';
import SiatkaGrafiku, { type KolumnaGrafiku, type Termin } from './SiatkaGrafiku';
import SzczegolyRezerwacji, { nazwaCzesci } from './SzczegolyRezerwacji';
import { FOKUS } from './styl';

type Okno = { typ: 'nowa'; termin: Termin } | { typ: 'szczegoly'; r: RezerwacjaObiektu } | { typ: 'edycja'; r: RezerwacjaObiektu; termin: Termin };

export default function GrafikObiektu({ dane, zrodlo, dzis, data, onData, widok, onWidok }: {
  dane: PanelObiektuDane; zrodlo: ZrodloGrafiku; dzis: string; data: string; onData: (d: string) => void;
  widok: 'dzien' | 'tydzien'; onWidok: (w: 'dzien' | 'tydzien') => void;
}) {
  const { toast } = useToast();
  const { potwierdz, oknoPotwierdzenia } = usePotwierdzenie();
  const [boiskoTyg, setBoiskoTyg] = useState(dane.boiska[0]?.id ?? '');
  const [rezerwacje, setRezerwacje] = useState<RezerwacjaObiektu[]>([]);
  const [prosby, setProsby] = useState<RezerwacjaObiektu[]>([]);
  const [okno, setOkno] = useState<Okno | null>(null);
  const [teraz, setTeraz] = useState<number | null>(null);

  useEffect(() => {
    const tyknij = () => setTeraz(naMinuty(terazWPolsce().godzina));
    tyknij();
    const t = setInterval(tyknij, 60_000);
    return () => clearInterval(t);
  }, []);

  // The whole week at once, so switching day ↔ week and hopping between days
  // is instant. A slower answer for an older week must not overwrite a newer.
  const tydzien = poczatekTygodnia(data);
  const proba = useRef(0);
  const odswiez = useCallback(async () => {
    const nr = ++proba.current;
    try {
      const [tyg, przyszle] = await Promise.all([zrodlo.rezerwacje(tydzien, dodajDni(tydzien, 6)), zrodlo.rezerwacje(dzis, dodajDni(dzis, 60))]);
      if (nr !== proba.current) return;
      setRezerwacje(tyg);
      setProsby(przyszle.filter((r) => r.status === 'prosba'));
    } catch (e) {
      if (nr === proba.current) toast(e instanceof Error ? e.message : 'Nie udało się wczytać grafiku', 'error');
    }
  }, [zrodlo, tydzien, dzis, toast]);
  useEffect(() => { void odswiez(); }, [odswiez]);
  // The panel stays open all day at the reception desk, so requests must
  // arrive without a reload.
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) void odswiez(); }, 60_000);
    return () => clearInterval(t);
  }, [odswiez]);

  useEffect(() => {
    if (!okno) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) setOkno(null); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [okno]);

  const dni = useMemo(() => (widok === 'dzien' ? [data] : Array.from({ length: 7 }, (_, i) => dodajDni(tydzien, i))), [widok, data, tydzien]);
  const boisko = dane.boiska.find((b) => b.id === boiskoTyg) ?? dane.boiska[0];
  const boiskaId = useMemo(() => (widok === 'dzien' ? dane.boiska.map((b) => b.id) : boisko ? [boisko.id] : []), [widok, dane.boiska, boisko]);
  const suma = podsumuj(dane, boiskaId, dni, rezerwacje);
  const zakres = zakresGodzin(dane.cennik, boiskaId, dni, rezerwacje);

  const pasek = (procent: number, jasny = false) => (
    <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[#1d4a32]"><div className={clsx('h-full rounded-full', jasny ? 'bg-white' : 'bg-[#44be80]')} style={{ width: `${procent}%` }} /></div>
  );
  const kolumny: KolumnaGrafiku[] = widok === 'dzien'
    ? dane.boiska.map((b) => {
      const p = oblozenie(podsumuj(dane, [b.id], [data], rezerwacje));
      return { klucz: b.id, boisko: b, data, dzis: data === dzis, naglowek: (
        <><p className="flex items-baseline justify-between gap-2"><span className="truncate text-sm font-semibold text-white lg:text-[15px]">{b.nazwa}</span><span className="text-xs tabular-nums text-[#9dbfab]">{p}%</span></p>{pasek(p)}</>
      ) };
    })
    : boisko ? dni.map((d) => {
      const p = oblozenie(podsumuj(dane, [boisko.id], [d], rezerwacje));
      return { klucz: d, boisko, data: d, dzis: d === dzis, naglowek: (
        <button type="button" onClick={() => { onData(d); onWidok('dzien'); }} className={clsx('block w-full rounded-md text-left', FOKUS)} aria-label={`Pokaż dzień: ${formatDnia(d, { weekday: 'long', day: 'numeric', month: 'long' })}`}>
          <span className="flex items-baseline justify-between gap-1">
            <span className={clsx('truncate text-sm lg:text-[15px]', d === dzis ? 'font-bold text-accent-500' : 'font-semibold text-white')}>{DNI[dzienTygodnia(d) - 1]} {Number(d.slice(8))}</span>
            <span className="text-xs tabular-nums text-[#9dbfab]">{p}%</span>
          </span>{pasek(p)}
        </button>
      ) };
    }) : [];

  /** "Nowa rezerwacja": first free hour of the shown day that is still ahead. */
  const nowa = () => {
    for (const b of widok === 'dzien' ? dane.boiska : boisko ? [boisko] : []) {
      for (let m = zakres[0] * 60; m < zakres[1] * 60; m += 60) {
        const t: Termin = { boiskoId: b.id, data, od: zMinut(m), do: zMinut(m + 60), czesc: null };
        if (data === dzis && teraz !== null && m < teraz) continue;
        if (cenaTerminu(dane.cennik, b.id, data, t.od, t.do) !== null && !rezerwacje.some((r) => koliduje(r, t))) { setOkno({ typ: 'nowa', termin: t }); return; }
      }
    }
    setOkno({ typ: 'nowa', termin: { boiskoId: boiskaId[0], data, od: '18:00', do: '19:00', czesc: null } });
  };

  const zmien = async (id: string, z: ZmianaRezerwacji, komunikat: string) => {
    await zrodlo.zmien(id, z);
    toast(komunikat);
    if (z.oplacona !== undefined) setOkno((o) => (o?.typ === 'szczegoly' ? { ...o, r: { ...o.r, ...z } } : o));
    else setOkno(null);
    await odswiez();
  };
  const dodaj = async (n: NowaRezerwacja, pomin: boolean) => {
    const w = await zrodlo.dodaj(n, pomin);
    if (w.dodane > 0) {
      toast(w.dodane === 1 ? (n.rodzaj === 'blokada' ? 'Termin zablokowany' : 'Rezerwacja zapisana') : `Zapisano ${w.dodane} ${plural(w.dodane, 'termin', 'terminy', 'terminów')}`);
      setOkno(null);
      await odswiez();
    }
    return w;
  };
  const odwolaj = async (r: RezerwacjaObiektu) => {
    const blokada = r.rodzaj === 'blokada';
    const wynik = await potwierdz({
      tytul: blokada ? 'Zdjąć blokadę?' : 'Odwołać rezerwację?',
      opis: `${r.nazwa}, ${formatDnia(r.data, { weekday: 'long', day: 'numeric', month: 'long' })}, ${r.od}–${r.do}.`,
      konsekwencje: blokada ? undefined : ['Termin od razu wróci do wolnych.', 'Bojo nie wysyła jeszcze wiadomości, więc rezerwującemu trzeba dać znać samemu.'],
      potwierdzLabel: r.seriaId ? 'Tylko ten termin' : blokada ? 'Zdejmij' : 'Odwołaj',
      akcjaDodatkowaLabel: r.seriaId ? 'Ten i wszystkie następne' : undefined, wariant: 'destrukcyjny',
    });
    if (wynik === 'nie') return;
    try {
      if (wynik === 'dodatkowa') await zrodlo.odwolajNastepne(r); else await zrodlo.zmien(r.id, { status: 'odwolana' });
      toast(blokada ? 'Blokada zdjęta' : 'Rezerwacja odwołana');
      setOkno(null);
      await odswiez();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się odwołać', 'error');
    }
  };

  const krok = widok === 'dzien' ? 1 : 7;
  const tytul = widok === 'dzien'
    ? formatDnia(data, { weekday: 'long', day: 'numeric', month: 'long' })
    : `${formatDnia(tydzien, { day: 'numeric', ...(tydzien.slice(0, 7) !== dni[6].slice(0, 7) && { month: 'short' }) })} – ${formatDnia(dni[6], { day: 'numeric', month: 'long' })}`;
  const godzin = (m: number) => String(Math.round(m / 6) / 10).replace('.', ',');
  const strzalka = clsx('flex h-10 w-10 items-center justify-center text-[#cfe3d7] hover:bg-white/[0.06]', FOKUS);

  const zawartosc = okno && (
    okno.typ === 'szczegoly'
      ? <SzczegolyRezerwacji key={okno.r.id} r={okno.r} boisko={dane.boiska.find((b) => b.id === okno.r.boiskoId)}
          onZmien={(z, k) => zmien(okno.r.id, z, k).catch((e) => toast(e instanceof Error ? e.message : 'Nie udało się zapisać', 'error'))}
          onOdwolaj={() => void odwolaj(okno.r)}
          onEdytuj={() => setOkno({ typ: 'edycja', r: okno.r, termin: { boiskoId: okno.r.boiskoId, data: okno.r.data, od: okno.r.od, do: okno.r.do, czesc: okno.r.czesc } })} />
      : <FormularzRezerwacji key={okno.typ === 'edycja' ? okno.r.id : 'nowa'} dane={dane} termin={okno.termin}
          onTermin={(termin) => { setOkno({ ...okno, termin }); setBoiskoTyg(termin.boiskoId); if (termin.data !== data) onData(termin.data); }}
          edytowana={okno.typ === 'edycja' ? okno.r : undefined}
          onDodaj={dodaj} onZmien={(id, z) => zmien(id, z, 'Zmiany zapisane')} onAnuluj={() => setOkno(null)} />
  );

  const listaProsb = (
    <div className="scrollbar-hide flex gap-2 overflow-x-auto lg:block lg:space-y-2">
      {prosby.map((r) => (
        <button key={r.id} type="button" onClick={() => { onData(r.data); setBoiskoTyg(r.boiskoId); setOkno({ typ: 'szczegoly', r }); }}
          className={clsx('block w-60 shrink-0 rounded-xl bg-blue-600 lg:w-full px-3.5 py-2.5 text-left text-white transition-colors hover:bg-blue-500', FOKUS)}>
          <span className="flex justify-between gap-2 text-[15px] font-semibold"><span className="truncate">{r.nazwa}</span><span className="tabular-nums">{r.od}</span></span>
          <span className="block truncate text-[13px] text-blue-100">{formatDnia(r.data, { weekday: 'short', day: 'numeric', month: 'short' })}, {nazwaCzesci(dane.boiska.find((b) => b.id === r.boiskoId), r.czesc)}</span>
        </button>
      ))}
    </div>
  );
  const kolejne = rezerwacje.filter((r) => r.data === dzis && r.status === 'potwierdzona' && r.rodzaj === 'rezerwacja' && teraz !== null && naMinuty(r.do) > teraz).slice(0, 6);

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <section className="flex min-w-0 flex-1 flex-col" aria-label="Grafik">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-3 px-4 pb-3 pt-4 lg:px-6 lg:pt-5">
          <h1 className="w-full text-2xl font-bold text-white first-letter:uppercase xl:w-auto xl:flex-1 lg:text-[28px]">{tytul}</h1>
          <div className="flex overflow-hidden rounded-xl border border-[#2a5f43]">
            <button type="button" className={strzalka} aria-label={widok === 'dzien' ? 'Poprzedni dzień' : 'Poprzedni tydzień'} onClick={() => onData(dodajDni(data, -krok))}><ChevronLeft className="h-5 w-5" /></button>
            <button type="button" className={clsx(strzalka, 'w-auto border-x border-[#2a5f43] px-3 text-sm font-semibold')} onClick={() => onData(dzis)}>Dziś</button>
            <button type="button" className={strzalka} aria-label={widok === 'dzien' ? 'Następny dzień' : 'Następny tydzień'} onClick={() => onData(dodajDni(data, krok))}><ChevronRight className="h-5 w-5" /></button>
          </div>
          <div role="radiogroup" aria-label="Widok" className="flex rounded-xl bg-[#0b2a1a] p-1">
            {([['dzien', 'Dzień'], ['tydzien', 'Tydzień']] as const).map(([w, n]) => (
              <button key={w} type="button" role="radio" aria-checked={widok === w} onClick={() => onWidok(w)}
                className={clsx('h-8 rounded-lg px-3 text-sm font-semibold', FOKUS, widok === w ? 'bg-[#2a5f43] text-white' : 'text-[#9dbfab] hover:text-white')}>{n}</button>
            ))}
          </div>
          <Button variant="accent" className="ml-auto h-10 xl:ml-0" onClick={nowa} disabled={dane.boiska.length === 0}><Plus className="h-4 w-4" aria-hidden="true" /><span>Nowa<span className="hidden sm:inline"> rezerwacja</span></span></Button>
        </div>

        {widok === 'tydzien' && dane.boiska.length > 1 && (
          <div role="tablist" aria-label="Boisko" className="scrollbar-hide flex gap-1 overflow-x-auto px-4 pb-3 lg:px-6">
            {dane.boiska.map((b) => (
              <button key={b.id} type="button" role="tab" aria-selected={b.id === boisko?.id} onClick={() => setBoiskoTyg(b.id)}
                className={clsx('h-9 shrink-0 rounded-lg px-3 text-sm font-semibold', FOKUS, b.id === boisko?.id ? 'bg-[#f2f7f4] text-[#061d12]' : 'text-[#9dbfab] hover:bg-white/[0.06]')}>{b.nazwa}</button>
            ))}
          </div>
        )}
        <dl className="grid grid-cols-3 gap-px border-y border-[#1d4a32] bg-[#1d4a32]">
          {[
            ['Obłożenie', `${oblozenie(suma)}%`, `${godzin(suma.zajeteMin)} z ${godzin(suma.otwarteMin)} godz.`],
            ['Przychód', zlKrotko(suma.przychodGrosze), 'z potwierdzonych'],
            ['Do zapłaty', zlKrotko(suma.doZaplatyGrosze), 'na miejscu'],
          ].map(([n, w, o]) => (
            <div key={n} className="bg-[#061d12] px-4 py-3 lg:px-6">
              <dt className="text-[13px] text-[#9dbfab]">{n}</dt>
              <dd className="flex flex-wrap items-baseline gap-x-2"><span className="font-display text-xl font-bold tabular-nums text-white lg:text-2xl">{w}</span><span className="hidden text-[13px] text-[#7fa18e] sm:inline">{o}</span></dd>
            </div>
          ))}
        </dl>

        {prosby.length > 0 && <div className="px-4 pt-3 lg:hidden">{listaProsb}</div>}

        <div className="min-h-0 flex-1 overflow-auto">
          {kolumny.length > 0
            ? <SiatkaGrafiku kolumny={kolumny} rezerwacje={rezerwacje} cennik={dane.cennik} zakres={zakres} teraz={teraz}
                wybrana={okno && okno.typ !== 'nowa' ? okno.r.id : null} szkic={okno && okno.typ !== 'szczegoly' ? okno.termin : null}
                onSzkic={(termin) => { setBoiskoTyg(termin.boiskoId); setOkno((o) => (o?.typ === 'edycja' || o?.typ === 'nowa' ? { ...o, termin } : { typ: 'nowa', termin })); }}
                onWybierz={(r) => { setBoiskoTyg(r.boiskoId); setOkno({ typ: 'szczegoly', r }); }} />
            : <p className="px-6 py-16 text-center text-[#9dbfab]">Dodaj pierwsze boisko w ustawieniach.</p>}
        </div>
      </section>

      {/* Desktop: a permanent column, so opening a booking never moves the
          grid. Phone: the same content as a bottom sheet. */}
      <aside className="hidden w-[336px] shrink-0 overflow-y-auto border-l border-[#1d4a32] bg-[#0b2a1a] p-5 lg:block" aria-label="Szczegóły">
        {zawartosc ? <div className="relative">
          <button type="button" aria-label="Zamknij" onClick={() => setOkno(null)} className={clsx('absolute -right-1.5 -top-1 z-10 rounded-lg p-1.5 text-[#9dbfab] hover:bg-white/[0.08] hover:text-white', FOKUS)}><X className="h-5 w-5" /></button>
          {zawartosc}
        </div> : (
          <div className="space-y-7">
            <div><h2 className="mb-3 text-lg font-bold text-white">Prośby do decyzji</h2>{prosby.length > 0 ? listaProsb : <p className="text-[15px] text-[#9dbfab]">Wszystko rozpatrzone.</p>}</div>
            {kolejne.length > 0 && (
              <div><h2 className="mb-1 text-lg font-bold text-white">Dziś jeszcze</h2>
                <ul className="divide-y divide-[#1d4a32]">{kolejne.map((r) => (
                  <li key={r.id}><button type="button" onClick={() => { onData(dzis); setOkno({ typ: 'szczegoly', r }); }} className={clsx('flex w-full items-baseline gap-3 rounded-lg py-2.5 text-left hover:text-white', FOKUS)}>
                    <span className="w-11 shrink-0 text-sm font-semibold tabular-nums text-white">{r.od}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-[15px] text-[#e2eee7]">{r.nazwa}</span><span className="block truncate text-[13px] text-[#7fa18e]">{nazwaCzesci(dane.boiska.find((b) => b.id === r.boiskoId), r.czesc)}</span></span>
                    <span className={clsx('text-sm tabular-nums', r.oplacona ? 'text-[#7fa18e]' : 'text-white')}>{r.oplacona ? 'opłacone' : zlKrotko(r.cenaGrosze)}</span>
                  </button></li>
                ))}</ul>
              </div>
            )}
            <p className="text-[15px] leading-relaxed text-[#9dbfab]">Przeciągnij myszą po wolnych godzinach, żeby wpisać rezerwację albo blokadę. Kliknij kafelek, żeby zobaczyć szczegóły.</p>
          </div>
        )}
      </aside>
      {zawartosc && (
        <div className={clsx('fixed inset-0 flex items-end bg-black/60 lg:hidden', WARSTWA.modal)} onClick={(e) => { if (e.target === e.currentTarget) setOkno(null); }}>
          <div role="dialog" aria-modal="true" aria-label="Rezerwacja" className="relative max-h-[88svh] w-full overflow-y-auto rounded-t-3xl bg-[#0b2a1a] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
            <button type="button" aria-label="Zamknij" onClick={() => setOkno(null)} className={clsx('absolute right-3 top-3 z-10 rounded-lg p-2.5 text-[#9dbfab]', FOKUS)}><X className="h-5 w-5" /></button>
            {zawartosc}
          </div>
        </div>
      )}
      {oknoPotwierdzenia}
    </div>
  );
}
