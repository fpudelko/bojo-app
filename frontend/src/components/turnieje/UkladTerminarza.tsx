'use client';

// TERMINARZ DO UKŁADANIA (2026-12-28, prośba właściciela): godziny stoją po
// lewej, mecze przeciąga się za uchwyt. Upuszczenie NA mecz zamienia oba
// miejscami, upuszczenie MIĘDZY mecze wstawia i przesuwa resztę. W trakcie
// ciągnięcia widać, która z tych dwóch rzeczy się stanie i o której zagrają.
//
// Bez przeciągania działa to samo: dotknięcie meczu wybiera go, dotknięcie
// drugiego zamienia. Na telefonie przy dwudziestu meczach to szybsze niż
// ciągnięcie przez trzy ekrany, a dla klawiatury i czytnika jedyna droga.
//
// Komponent nie zapisuje niczego: oddaje nowy układ przez `onZmiana`. Tak samo
// działa podgląd generatora i zapisany terminarz.
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext, DragOverlay, PointerSensor, useDraggable, useDroppable, useSensor, useSensors,
  type CollisionDetection, type DragMoveEvent,
} from '@dnd-kit/core';
import { AlertTriangle, ArrowDown, ArrowLeftRight, ArrowUp, Coffee, GripVertical, Lock, X } from 'lucide-react';
import WierszDnia from './WierszDnia';
import { terminarzZPrzerwami, kolejkaDnia, etykietaFazyMeczu } from '@/lib/turniejEtykiety';
import { chwilaWPolsce } from '@/lib/czasPolski';
import {
  czyRuchomy, porownajMiejsca, zamienMecze, wstawMecz, przeniesMecz, przesunPrzerwe, problemyUkladu, noweBlokady, zmianyUkladu,
  type MeczUkladu, type StronaCelu, type CzasyUkladu,
} from '@/lib/ukladMeczow';
import type { TurniejArena, TurniejGrupa, TurniejPrzerwa } from '@/types';

type Strefa = StronaCelu | 'zamien' | 'puste';
interface Cel { id: string; strefa: Strefa }
export type StronaDruzyny = 'a' | 'b';

export interface UkladTerminarzaProps<M extends MeczUkladu> {
  mecze: readonly M[];
  przerwy: readonly TurniejPrzerwa[];
  areny: readonly TurniejArena[];
  grupyPoId: ReadonlyMap<string, TurniejGrupa>;
  czasy: CzasyUkladu;
  /** `poId` niesie bieżące numery: „Zwycięzca meczu M5” zmienia się z układem. */
  nazwaStrony: (m: M, strona: StronaDruzyny, poId: ReadonlyMap<string, M>) => string;
  nazwaDruzyny: (id: string) => string;
  onZmiana: (mecze: M[], przerwy: TurniejPrzerwa[]) => void;
  /** Zmiana odrzucona, z powodem do pokazania. */
  onOdmowa: (powod: string) => void;
  /** „Edytuj” przy przerwie z nazwą, „Nazwij” przy wyliczonej z odstępu. */
  onPrzerwa?: (p: { klucz: string; od: string; do: string; przerwaId?: string }) => void;
  /** Formularz przerwy w miejscu jej wiersza (bez przewijania). */
  formularzPrzerwy?: { klucz: string; wezel: React.ReactNode } | null;
  onOtworzMecz?: (m: M) => void;
  /** Pierwsza runda drabinki w podglądzie: drużynę można zamienić z inną. */
  druzynaDoZamiany?: (m: M, strona: StronaDruzyny) => { zaznaczona: boolean; onClick: () => void } | null;
  /** Drużyna podświetlona w terminarzu (z tabeli przerw). */
  wyrozniona?: string | null;
}

const godzina = (iso: string) => chwilaWPolsce(iso).godzina.slice(0, 5);
const PRZERWA = 'przerwa:';
const PUSTE = 'puste:';

/** Najbliższy cel pod palcem i strefa: górna i dolna ćwiartka to „między”,
 *  środek to „na mecz”. Prostokąty podaje dnd-kit, więc działa też przy
 *  samoczynnym przewijaniu. */
const wykryjCel: CollisionDetection = ({ pointerCoordinates, droppableRects, droppableContainers, active }) => {
  if (!pointerCoordinates) return [];
  const { x, y } = pointerCoordinates;
  const przerwa = String(active.id).startsWith(PRZERWA);
  let najlepszy: { id: string | number; strefa: Strefa; odleglosc: number } | null = null;
  for (const c of droppableContainers) {
    const r = droppableRects.get(c.id);
    if (!r || c.disabled || c.id === active.id) continue;
    const puste = String(c.id).startsWith(PUSTE);
    if (puste && przerwa) continue;
    const dx = Math.max(r.left - x, 0, x - r.right);
    const dy = Math.max(r.top - y, 0, y - r.bottom);
    const odleglosc = dx * 4 + dy;
    if (dy > 80 || (najlepszy && odleglosc >= najlepszy.odleglosc)) continue;
    const czesc = (y - r.top) / r.height;
    const strefa: Strefa = puste ? 'puste'
      : przerwa ? (czesc < 0.5 ? 'przed' : 'po')
        : czesc < 0.28 ? 'przed' : czesc > 0.72 ? 'po' : 'zamien';
    najlepszy = { id: c.id, strefa, odleglosc };
  }
  return najlepszy ? [{ id: najlepszy.id, data: { strefa: najlepszy.strefa } }] : [];
};

/** Siatka z boiskami w kolumnach dopiero od `lg` i przy kilku boiskach.
 *  Hook, nie dwie kopie w CSS: każdy mecz może być celem tylko raz. */
export function useSzeroko(): boolean {
  const [szeroko, setSzeroko] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia?.('(min-width: 1024px)');
    if (!mq) return;
    const sync = () => setSzeroko(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  return szeroko;
}

export default function UkladTerminarza<M extends MeczUkladu>(p: UkladTerminarzaProps<M>) {
  const { mecze, przerwy, areny, czasy, nazwaDruzyny } = p;
  const szeroko = useSzeroko();
  const siatka = szeroko && areny.length > 1;
  const arenyId = useMemo(() => areny.map((a) => a.id), [areny]);
  const [ciagniety, setCiagniety] = useState<string | null>(null);
  const [cel, setCel] = useState<Cel | null>(null);
  const [wybrany, setWybrany] = useState<string | null>(null);
  const sensory = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const kontener = useRef<HTMLDivElement>(null);

  const posortowane = useMemo(() => [...mecze].sort(porownajMiejsca(arenyId)), [mecze, arenyId]);
  const poId = useMemo(() => new Map(mecze.map((m) => [m.id, m])), [mecze]);
  const problemy = useMemo(() => problemyUkladu(mecze, czasy, nazwaDruzyny, przerwy), [mecze, czasy, nazwaDruzyny, przerwy]);
  const uwagiMeczu = useMemo(() => {
    const mapa = new Map<string, string[]>();
    // Uwaga stoi przy PÓŹNIEJSZYM meczu: to jego się przestawia.
    for (const x of problemy) {
      const id = x.meczIds[x.meczIds.length - 1];
      mapa.set(id, [...(mapa.get(id) ?? []), x.tekst]);
    }
    return mapa;
  }, [problemy]);

  const wyjscie = (id: string, c: Cel): { mecze: M[]; przerwy: TurniejPrzerwa[] } | null => {
    if (id.startsWith(PRZERWA)) {
      return c.strefa === 'przed' || c.strefa === 'po'
        ? przesunPrzerwe(mecze, przerwy, id.slice(PRZERWA.length), c.id, c.strefa, czasy) : null;
    }
    const nowe = c.strefa === 'zamien' ? zamienMecze(mecze, id, c.id, arenyId)
      : c.strefa === 'puste' ? (() => {
        const [arenaId, zaplanowanyAt] = c.id.slice(PUSTE.length).split('|');
        return przeniesMecz(mecze, id, { arenaId, zaplanowanyAt }, arenyId);
      })()
        : wstawMecz(mecze, id, c.id, c.strefa, { areny: arenyId, kolumny: siatka });
    return { mecze: nowe, przerwy: [...przerwy] };
  };

  const zastosuj = (id: string, c: Cel) => {
    const w = wyjscie(id, c);
    if (!w) { p.onOdmowa('Tu nie da się przenieść przerwy: po drodze jest mecz, który już się zaczął.'); return; }
    if (zmianyUkladu(mecze, w.mecze).length === 0) return;
    const blokady = noweBlokady(problemy, problemyUkladu(
      // Numery sprzed zmiany: takie organizator ma przed oczami.
      w.mecze.map((m) => ({ ...m, numer: poId.get(m.id)?.numer ?? m.numer })), czasy, nazwaDruzyny, w.przerwy));
    if (blokady.length > 0) { p.onOdmowa(`Tak się nie da: ${blokady[0].tekst}.`); return; }
    p.onZmiana(w.mecze, w.przerwy);
  };

  // Podpis przy celu: liczony tylko, gdy cel się zmienił.
  const podpisCelu = useMemo(() => {
    if (!ciagniety || !cel) return null;
    const w = wyjscie(ciagniety, cel);
    if (!w || zmianyUkladu(mecze, w.mecze).length === 0) return null;
    if (ciagniety.startsWith(PRZERWA)) {
      const x = w.przerwy.find((q) => q.id === ciagniety.slice(PRZERWA.length));
      return x ? `Przerwa o ${godzina(x.odAt)}` : null;
    }
    const nowy = w.mecze.find((m) => m.id === ciagniety)?.zaplanowanyAt;
    if (!nowy) return null;
    return cel.strefa === 'zamien' ? `Zamień · ${godzina(nowy)}` : cel.strefa === 'puste' ? `Przenieś na ${godzina(nowy)}` : `Wstaw o ${godzina(nowy)}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ciagniety, cel, mecze, przerwy, siatka]);

  const naRuch = (e: DragMoveEvent) => {
    const k = e.collisions?.[0];
    const nowy = k ? { id: String(k.id), strefa: (k.data as { strefa: Strefa }).strefa } : null;
    setCel((c) => (c?.id === nowy?.id && c?.strefa === nowy?.strefa ? c : nowy));
  };

  const dotknij = (m: M) => {
    if (!czyRuchomy(m)) { p.onOtworzMecz?.(m); return; }
    if (!wybrany) { setWybrany(m.id); return; }
    if (wybrany !== m.id) zastosuj(wybrany, { id: m.id, strefa: 'zamien' });
    setWybrany(null);
  };
  // Escape zwalnia wybór.
  useEffect(() => {
    if (!wybrany) return;
    const klawisz = (e: KeyboardEvent) => { if (e.key === 'Escape') setWybrany(null); };
    window.addEventListener('keydown', klawisz);
    return () => window.removeEventListener('keydown', klawisz);
  }, [wybrany]);

  const wybranyMecz = wybrany ? poId.get(wybrany) : undefined;
  const oJeden = (kierunek: -1 | 1) => {
    if (!wybranyMecz) return;
    const kolejka = posortowane.filter((m) => czyRuchomy(m) && (!siatka || m.arenaId === wybranyMecz.arenaId));
    const sasiad = kolejka[kolejka.indexOf(wybranyMecz) + kierunek];
    if (sasiad) zastosuj(wybranyMecz.id, { id: sasiad.id, strefa: kierunek < 0 ? 'przed' : 'po' });
  };

  const wiersze = terminarzZPrzerwami(posortowane, przerwy, czasy);
  // Mecze o tej samej godzinie to jeden wiersz: godzina raz, boiska obok albo pod spodem.
  type Grupa = { typ: 'mecze'; at?: string; mecze: M[] } | Exclude<(typeof wiersze)[number], { typ: 'mecz' }>;
  const pogrupowane: Grupa[] = [];
  for (const w of wiersze) {
    if (w.typ !== 'mecz') { pogrupowane.push(w); continue; }
    const ostatni = pogrupowane[pogrupowane.length - 1];
    if (ostatni?.typ === 'mecze' && ostatni.at && w.mecz.zaplanowanyAt && new Date(ostatni.at).getTime() === new Date(w.mecz.zaplanowanyAt).getTime()) ostatni.mecze.push(w.mecz);
    else pogrupowane.push({ typ: 'mecze', at: w.mecz.zaplanowanyAt, mecze: [w.mecz] });
  }
  const jedenDzien = !wiersze.some((w) => w.typ === 'dzien');
  const pierwszy = posortowane.find((m) => m.zaplanowanyAt)?.zaplanowanyAt;
  const kolumny = siatka ? { gridTemplateColumns: `repeat(${areny.length}, minmax(0, 1fr))` } : undefined;

  const kafel = (m: M) => (
    <KafelMeczu
      key={m.id}
      mecz={m}
      faza={etykietaFazyMeczu(m, p.grupyPoId)}
      boisko={!siatka && areny.length > 1 ? areny.find((a) => a.id === m.arenaId)?.nazwa : undefined}
      nazwy={[p.nazwaStrony(m, 'a', poId), p.nazwaStrony(m, 'b', poId)]}
      zamianaDruzyn={p.druzynaDoZamiany ? [p.druzynaDoZamiany(m, 'a'), p.druzynaDoZamiany(m, 'b')] : undefined}
      uwagi={uwagiMeczu.get(m.id)}
      strefa={cel?.id === m.id && podpisCelu ? cel.strefa : null}
      podpis={podpisCelu}
      wybrany={wybrany === m.id}
      doWyboru={!!wybrany && wybrany !== m.id && czyRuchomy(m)}
      wyrozniony={!!p.wyrozniona && (m.druzynaAId === p.wyrozniona || m.druzynaBId === p.wyrozniona)}
      przygaszony={!!p.wyrozniona && m.druzynaAId !== p.wyrozniona && m.druzynaBId !== p.wyrozniona}
      onClick={() => dotknij(m)}
    />
  );
  const ciagnionyMecz = ciagniety ? poId.get(ciagniety) : undefined;
  const ciagnionaPrzerwa = ciagniety?.startsWith(PRZERWA) ? przerwy.find((x) => x.id === ciagniety.slice(PRZERWA.length)) : undefined;

  return (
    <DndContext
      sensors={sensory}
      collisionDetection={wykryjCel}
      onDragStart={(e) => { setWybrany(null); setCiagniety(String(e.active.id)); }}
      onDragMove={naRuch}
      onDragCancel={() => { setCiagniety(null); setCel(null); }}
      onDragEnd={() => {
        const [id, c] = [ciagniety, cel];
        setCiagniety(null);
        setCel(null);
        if (id && c) zastosuj(id, c);
      }}
    >
      <div ref={kontener} data-uklad-terminarza data-bez-swipe>
        {jedenDzien && pierwszy && <WierszDnia data={chwilaWPolsce(pierwszy).data} />}
        {siatka && (
          <div className="flex gap-3 pt-2">
            <span className="w-12 shrink-0" />
            <div className="grid flex-1 gap-2" style={kolumny}>
              {areny.map((a) => <p key={a.id} className="truncate px-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{a.nazwa}</p>)}
            </div>
          </div>
        )}
        <div className="space-y-2 pt-2">
          {pogrupowane.map((w, i) => {
            if (w.typ === 'dzien') return <WierszDnia key={`d-${w.data}-${i}`} data={w.data} kolejka={kolejkaDnia(mecze, w.data)} />;
            if (w.typ === 'przerwa') {
              const klucz = w.przerwaId ?? `p-${w.od}`;
              if (p.formularzPrzerwy?.klucz === klucz) return <div key={`${klucz}-${i}`}>{p.formularzPrzerwy.wezel}</div>;
              return (
                <WierszPrzerwyUkladu
                  key={`${klucz}-${i}`} id={w.przerwaId} od={w.od} do={w.do} nazwa={w.nazwa} opis={w.opis}
                  onEdytuj={p.onPrzerwa ? () => p.onPrzerwa!({ klucz, od: w.od, do: w.do, przerwaId: w.przerwaId }) : undefined}
                />
              );
            }
            return (
              <div key={w.mecze[0].id} className="flex gap-3">
                <span className="w-12 shrink-0 pt-3 text-right text-[15px] font-bold tabular-nums text-ink">{w.at ? godzina(w.at) : '–'}</span>
                <div className={siatka ? 'grid min-w-0 flex-1 gap-2' : 'min-w-0 flex-1 space-y-1.5'} style={kolumny}>
                  {siatka && w.at
                    ? [
                      ...areny.map((a) => {
                        const tu = w.mecze.filter((m) => m.arenaId === a.id);
                        return tu.length > 0
                          ? <div key={a.id} className="min-w-0 space-y-1.5">{tu.map(kafel)}</div>
                          : <PustePole key={a.id} id={`${PUSTE}${a.id}|${w.at}`} aktywne={!!ciagnionyMecz} podpis={cel?.id === `${PUSTE}${a.id}|${w.at}` ? podpisCelu : null} />;
                      }),
                      ...w.mecze.filter((m) => !arenyId.includes(m.arenaId ?? '')).map(kafel),
                    ]
                    : w.mecze.map(kafel)}
                </div>
              </div>
            );
          })}
        </div>

        {/* PASEK WYBRANEGO MECZU: przyklejony do dołu ekranu, bo drugi mecz
            bywa trzy ekrany niżej. */}
        {wybranyMecz && (
          <div className="fixed inset-x-0 z-[1215] px-3 pb-2" style={{ bottom: 'calc(var(--bottom-nav-h) + var(--pasek-terminarza, 0px))' }}>
            <div role="status" className="mx-auto flex max-w-2xl items-center gap-1.5 rounded-2xl bg-slate-900 py-1.5 pl-4 pr-1.5 text-white shadow-xl dark:bg-slate-700">
              <p className="min-w-0 flex-1 text-sm leading-snug">
                <span className="font-semibold">M{wybranyMecz.numer}</span> zamień z: dotknij meczu
              </p>
              <PrzyciskPaska etykieta="Wcześniej o jeden mecz" onClick={() => oJeden(-1)}><ArrowUp className="h-4 w-4" aria-hidden /></PrzyciskPaska>
              <PrzyciskPaska etykieta="Później o jeden mecz" onClick={() => oJeden(1)}><ArrowDown className="h-4 w-4" aria-hidden /></PrzyciskPaska>
              {p.onOtworzMecz && (
                <button type="button" onClick={() => p.onOtworzMecz!(wybranyMecz)} className="h-11 rounded-xl px-2.5 text-sm font-medium hover:bg-white/10">Otwórz</button>
              )}
              <PrzyciskPaska etykieta="Zamknij wybór" onClick={() => setWybrany(null)}><X className="h-4 w-4" aria-hidden /></PrzyciskPaska>
            </div>
          </div>
        )}
      </div>
      {/* Karta jedzie NAD palcem, nie pod nim: inaczej zasłaniałaby kreskę
          i podpis, czyli jedyną odpowiedź na „co się stanie, jak puszczę”. */}
      <DragOverlay dropAnimation={null} zIndex={1300} className="pointer-events-none">
        {ciagnionyMecz ? (
          <div className="absolute inset-x-0 bottom-full flex items-center gap-2 rounded-xl border-2 border-primary-600 bg-white/95 px-3 py-2 text-sm font-semibold text-ink shadow-2xl dark:bg-slate-800/95">
            <span className="min-w-0 flex-1 truncate">{p.nazwaStrony(ciagnionyMecz, 'a', poId)} – {p.nazwaStrony(ciagnionyMecz, 'b', poId)}</span>
            <GripVertical className="h-5 w-5 shrink-0 text-slate-400" aria-hidden />
          </div>
        ) : ciagnionaPrzerwa ? (
          <div className="absolute inset-x-0 bottom-full flex items-center gap-2 rounded-xl border-2 border-slate-400 bg-white/95 px-3 py-2 text-sm font-semibold text-ink shadow-2xl dark:bg-slate-800/95">
            <Coffee className="h-4 w-4 text-slate-400" aria-hidden /> <span className="min-w-0 truncate">{ciagnionaPrzerwa.nazwa}</span>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function PrzyciskPaska({ etykieta, onClick, children }: { etykieta: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={etykieta} title={etykieta} onClick={onClick} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-white/10">
      {children}
    </button>
  );
}

function KafelMeczu({ mecz, faza, boisko, nazwy, zamianaDruzyn, uwagi, strefa, podpis, wybrany, doWyboru, wyrozniony, przygaszony, onClick }: {
  mecz: MeczUkladu & { wynikA?: number; wynikB?: number };
  faza: string;
  boisko?: string;
  nazwy: [string, string];
  zamianaDruzyn?: ({ zaznaczona: boolean; onClick: () => void } | null)[];
  uwagi?: string[];
  strefa: Strefa | null;
  podpis: string | null;
  wybrany: boolean;
  doWyboru: boolean;
  wyrozniony: boolean;
  przygaszony: boolean;
  onClick: () => void;
}) {
  const ruchomy = czyRuchomy(mecz);
  const { setNodeRef: celRef } = useDroppable({ id: mecz.id, disabled: !ruchomy });
  const { setNodeRef: kafelRef, setActivatorNodeRef: uchwytRef, listeners, isDragging } = useDraggable({ id: mecz.id, disabled: !ruchomy });
  const wolnyLos = mecz.status === 'walkower' && !mecz.zaplanowanyAt;
  const zWynikiem = mecz.status === 'trwa' || mecz.status === 'zakonczony' || (mecz.status === 'walkower' && !wolnyLos);
  const nazwa = (i: 0 | 1) => {
    const z = zamianaDruzyn?.[i];
    if (!z) return <span className="block break-words">{nazwy[i]}</span>;
    return (
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); z.onClick(); }}
        className={`relative z-10 -mx-1.5 block rounded-md px-1.5 py-1 text-left ${z.zaznaczona ? 'bg-primary-600 text-white' : 'underline decoration-dotted underline-offset-4'}`}
      >
        {nazwy[i]}
      </button>
    );
  };
  return (
    <div
      ref={(el) => { celRef(el); kafelRef(el); }}
      data-mecz={mecz.numer}
      className={[
        'relative flex min-h-[60px] items-stretch rounded-xl border bg-white transition-[opacity,box-shadow,border-color] dark:bg-slate-800',
        strefa === 'zamien' || wybrany ? 'border-primary-600 ring-2 ring-primary-600' : wyrozniony ? 'border-primary-600' : 'border-slate-200 dark:border-slate-700',
        isDragging ? 'opacity-40' : przygaszony ? 'opacity-50' : '',
        ruchomy ? '' : 'bg-slate-50 dark:bg-slate-900',
      ].join(' ')}
    >
      {/* Cały kafel jest przyciskiem wyboru, ale jako warstwa POD treścią:
          przyciski drużyn w pierwszej rundzie nie mogą siedzieć w przycisku. */}
      <button
        type="button"
        onClick={onClick}
        aria-pressed={wybrany}
        aria-label={`M${mecz.numer} ${nazwy[0]} – ${nazwy[1]}${doWyboru ? ', zamień z wybranym' : ruchomy ? ', wybierz do zamiany' : ''}`}
        className="absolute inset-0 rounded-xl focus-visible:ring-2 focus-visible:ring-primary-600"
      />
      <div className="pointer-events-none min-w-0 flex-1 py-2 pl-3 [&_button]:pointer-events-auto">
        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
          M{mecz.numer} · {wolnyLos ? 'Wolny los' : faza}{boisko ? ` · ${boisko}` : ''}
          {mecz.status === 'trwa' && <span className="font-semibold text-primary-700 dark:text-primary-300"> · na żywo</span>}
        </p>
        <div className="mt-0.5 text-[15px] font-medium leading-snug text-ink">
          {nazwa(0)}
          {nazwa(1)}
        </div>
        {uwagi?.map((u) => (
          <p key={u} className="mt-1 flex items-start gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden /> {u}
          </p>
        ))}
      </div>
      {zWynikiem && <span className="self-center px-1 font-mono text-base font-semibold text-ink">{mecz.wynikA}:{mecz.wynikB}</span>}
      {ruchomy ? (
        // `touch-none` tylko na uchwycie: reszta kafla dalej przewija stronę.
        <button
          type="button"
          ref={uchwytRef}
          {...listeners}
          tabIndex={-1}
          aria-hidden
          data-uchwyt
          className="relative z-10 flex w-12 shrink-0 cursor-grab touch-none select-none items-center justify-center text-slate-400 hover:text-ink active:cursor-grabbing"
        >
          {doWyboru ? <ArrowLeftRight className="h-5 w-5 text-primary-600" /> : <GripVertical className="h-5 w-5" />}
        </button>
      ) : (
        <span className="flex w-12 shrink-0 items-center justify-center text-slate-300 dark:text-slate-600"><Lock className="h-4 w-4" aria-label="Tego meczu nie da się przestawić" /></span>
      )}
      {strefa === 'zamien' && podpis && (
        <span className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-xl bg-primary-50/80 dark:bg-primary-950/80">
          <Plakietka><ArrowLeftRight className="h-4 w-4" aria-hidden /> {podpis}</Plakietka>
        </span>
      )}
      {(strefa === 'przed' || strefa === 'po') && podpis && (
        <span className={`pointer-events-none absolute inset-x-0 z-20 flex h-0 items-center ${strefa === 'przed' ? '-top-1' : '-bottom-1'}`}>
          <span className="h-1 flex-1 rounded-full bg-primary-600" />
          <Plakietka>{podpis}</Plakietka>
          <span className="h-1 flex-1 rounded-full bg-primary-600" />
        </span>
      )}
    </div>
  );
}

function Plakietka({ children }: { children: React.ReactNode }) {
  return <span data-podpis-celu className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-primary-700 px-3 py-1 text-xs font-semibold text-white shadow-lg">{children}</span>;
}

function PustePole({ id, aktywne, podpis }: { id: string; aktywne: boolean; podpis: string | null }) {
  const { setNodeRef } = useDroppable({ id });
  return (
    <div ref={setNodeRef} className={`flex min-h-[60px] items-center justify-center rounded-xl border border-dashed ${podpis ? 'border-primary-600 bg-primary-50 dark:bg-primary-950/50' : aktywne ? 'border-slate-300 dark:border-slate-600' : 'border-slate-200 dark:border-slate-800'}`}>
      {podpis ? <Plakietka>{podpis}</Plakietka> : <span className="text-xs text-slate-400">wolne</span>}
    </div>
  );
}

function WierszPrzerwyUkladu({ id, od, do: doGodz, nazwa, opis, onEdytuj }: { id?: string; od: string; do: string; nazwa?: string; opis?: string; onEdytuj?: () => void }) {
  const { setNodeRef, setActivatorNodeRef, listeners, isDragging } = useDraggable({ id: `${PRZERWA}${id ?? od}`, disabled: !id });
  return (
    <div ref={setNodeRef} className={`flex gap-3 ${isDragging ? 'opacity-40' : ''}`}>
      <span className="w-12 shrink-0 pt-2.5 text-right text-sm font-semibold tabular-nums text-slate-500 dark:text-slate-400">{od}</span>
      <div className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 pl-3 text-sm dark:border-slate-700 dark:bg-slate-900">
        <Coffee className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
        <span className="min-w-0 flex-1 break-words py-1.5 font-medium text-slate-600 dark:text-slate-300">{nazwa ?? 'Przerwa'} <span className="whitespace-nowrap font-normal text-slate-500 dark:text-slate-400">do {doGodz}</span>
          {opis && <span className="block whitespace-pre-line text-xs font-normal">{opis}</span>}
        </span>
        {onEdytuj && <button type="button" onClick={onEdytuj} className="min-h-[44px] px-1 text-xs font-medium text-primary-600">{id ? 'Edytuj' : 'Nazwij'}</button>}
        {id && (
          <button type="button" ref={setActivatorNodeRef} {...listeners} tabIndex={-1} aria-hidden data-uchwyt className="flex h-11 w-12 shrink-0 cursor-grab touch-none items-center justify-center text-slate-400 hover:text-ink active:cursor-grabbing">
            <GripVertical className="h-5 w-5" />
          </button>
        )}
      </div>
    </div>
  );
}
