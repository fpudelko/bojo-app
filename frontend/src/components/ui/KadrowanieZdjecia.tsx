'use client';

// Okno kadrowania: stała ramka, pod nią zdjęcie przesuwane palcem i skalowane
// szczypaniem, kółkiem myszy albo suwakiem. Bez biblioteki: matematyka siedzi
// w `lib/kadr.ts` i jest testowana osobno.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ZoomIn } from 'lucide-react';
import Button from './Button';
import { WARSTWA } from '@/lib/warstwy';
import { useBlokadaPrzewijania } from '@/lib/blokadaPrzewijania';
import { MAKS_ZOOM, proporcjaZdjecia, prostokatKadru, wGranicach, type Kadr, type Rozmiar } from '@/lib/kadr';

/** `null` = proporcja samego zdjęcia. */
export interface KsztaltKadru { nazwa: string; proporcja: number | null }

const MAKS_SZEROKOSC = 1600;

interface Props {
  plik: File;
  ksztalty: readonly KsztaltKadru[];
  onZapisz: (kadr: Blob, proporcja: number) => Promise<void>;
  onZamknij: () => void;
}

export default function KadrowanieZdjecia({ plik, ksztalty, onZapisz, onZamknij }: Props) {
  const ramka = useRef<HTMLDivElement>(null);
  const zdjecie = useRef<HTMLImageElement>(null);
  const palce = useRef(new Map<number, { x: number; y: number }>());
  const [src, setSrc] = useState<string>();
  const [rozmiar, setRozmiar] = useState<Rozmiar | null>(null);
  const [ksztalt, setKsztalt] = useState(0);
  const [kadr, setKadr] = useState<Kadr>({ zoom: 1, cx: 0, cy: 0 });
  const [zapisuje, setZapisuje] = useState(false);
  const [blad, setBlad] = useState('');
  useBlokadaPrzewijania(true);

  useEffect(() => {
    const url = URL.createObjectURL(plik);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [plik]);

  useEffect(() => {
    const klawisz = (e: KeyboardEvent) => { if (e.key === 'Escape' && !zapisuje) onZamknij(); };
    window.addEventListener('keydown', klawisz);
    return () => window.removeEventListener('keydown', klawisz);
  }, [zapisuje, onZamknij]);

  const proporcja = useMemo(
    () => ksztalty[ksztalt].proporcja ?? (rozmiar ? proporcjaZdjecia(rozmiar) : 1),
    [ksztalty, ksztalt, rozmiar],
  );
  const wycinek = rozmiar && prostokatKadru(rozmiar, proporcja, kadr);

  const zmien = (f: (k: Kadr) => Kadr) => {
    if (rozmiar && !zapisuje) setKadr((k) => wGranicach(rozmiar, proporcja, f(k)));
  };
  const przesun = (dx: number, dy: number) => {
    const szer = ramka.current?.clientWidth;
    if (!rozmiar || !szer) return;
    zmien((k) => {
      const skala = prostokatKadru(rozmiar, proporcja, k).w / szer;
      return { ...k, cx: k.cx - dx * skala, cy: k.cy - dy * skala };
    });
  };

  const ruch = (e: React.PointerEvent) => {
    const przed = palce.current.get(e.pointerId);
    if (!przed) return;
    const po = { x: e.clientX, y: e.clientY };
    const drugi = Array.from(palce.current.entries()).find(([id]) => id !== e.pointerId)?.[1];
    palce.current.set(e.pointerId, po);
    if (drugi) {
      const odleglosc = (p: { x: number; y: number }) => Math.max(1, Math.hypot(p.x - drugi.x, p.y - drugi.y));
      const krotnosc = odleglosc(po) / odleglosc(przed);
      zmien((k) => ({ ...k, zoom: k.zoom * krotnosc }));
      przesun((po.x - przed.x) / 2, (po.y - przed.y) / 2);
    } else {
      przesun(po.x - przed.x, po.y - przed.y);
    }
  };
  const pusc = (e: React.PointerEvent) => { palce.current.delete(e.pointerId); };

  const zapisz = async () => {
    if (!wycinek || !zdjecie.current) return;
    setZapisuje(true);
    setBlad('');
    try {
      const plotno = document.createElement('canvas');
      plotno.width = Math.max(1, Math.round(Math.min(MAKS_SZEROKOSC, wycinek.w)));
      plotno.height = Math.max(1, Math.round(plotno.width / proporcja));
      const ctx = plotno.getContext('2d');
      if (!ctx) throw new Error('Nie udało się przygotować zdjęcia');
      // JPEG nie zna przezroczystości: bez tła przezroczysty PNG wyszedłby czarny.
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, plotno.width, plotno.height);
      ctx.drawImage(zdjecie.current, wycinek.x, wycinek.y, wycinek.w, wycinek.h, 0, 0, plotno.width, plotno.height);
      const blob = await new Promise<Blob | null>((ok) => plotno.toBlob(ok, 'image/jpeg', 0.88));
      if (!blob) throw new Error('Nie udało się przygotować zdjęcia');
      await onZapisz(blob, proporcja);
    } catch (e) {
      setBlad(e instanceof Error ? e.message : 'Nie udało się zapisać zdjęcia');
      setZapisuje(false);
    }
  };

  return createPortal(
    <div
      className={`fixed inset-0 ${WARSTWA.modal} flex items-center justify-center overflow-y-auto bg-black/85 p-4`}
      role="dialog"
      aria-modal="true"
      aria-label="Ustaw kadr"
    >
      <div className="my-auto w-full max-w-lg space-y-4 rounded-2xl bg-white p-4 dark:bg-slate-800">
        <div>
          <h3 className="font-semibold text-ink">Ustaw kadr</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Przesuń i przybliż zdjęcie. Po dotknięciu okładki każdy zobaczy je w całości.
          </p>
        </div>

        {ksztalty.length > 1 && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Kształt">
            {ksztalty.map((k, i) => (
              <button
                key={k.nazwa}
                type="button"
                aria-pressed={i === ksztalt}
                disabled={zapisuje}
                onClick={() => {
                  setKsztalt(i);
                  if (rozmiar) setKadr({ zoom: 1, cx: rozmiar.w / 2, cy: rozmiar.h / 2 });
                }}
                className={`min-h-[44px] rounded-xl border px-2 text-sm font-medium transition ${
                  i === ksztalt
                    ? 'border-primary-600 bg-primary-700 text-white'
                    : 'border-slate-200 text-slate-600 dark:border-slate-600 dark:text-slate-300'
                }`}
              >
                {k.nazwa}
              </button>
            ))}
          </div>
        )}

        <div
          ref={ramka}
          data-kadr
          className="relative mx-auto cursor-move touch-none select-none overflow-hidden rounded-xl bg-slate-900"
          style={{ aspectRatio: proporcja, width: `min(100%, calc(45vh * ${proporcja}))` }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            palce.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          }}
          onPointerMove={ruch}
          onPointerUp={pusc}
          onPointerCancel={pusc}
          onWheel={(e) => { const w = Math.exp(-e.deltaY / 500); zmien((k) => ({ ...k, zoom: k.zoom * w })); }}
        >
          {src && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              ref={zdjecie}
              src={src}
              alt=""
              draggable={false}
              onLoad={(e) => {
                const r = { w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight };
                setRozmiar(r);
                setKadr({ zoom: 1, cx: r.w / 2, cy: r.h / 2 });
              }}
              onError={() => setBlad('Tego zdjęcia nie da się otworzyć. Spróbuj z plikiem JPG albo PNG.')}
              className="pointer-events-none absolute max-w-none"
              style={wycinek && rozmiar ? {
                width: `${(rozmiar.w / wycinek.w) * 100}%`,
                height: `${(rozmiar.h / wycinek.h) * 100}%`,
                left: `${(-wycinek.x / wycinek.w) * 100}%`,
                top: `${(-wycinek.y / wycinek.h) * 100}%`,
              } : { visibility: 'hidden' }}
            />
          )}
        </div>

        <label className="flex items-center gap-3 text-slate-500 dark:text-slate-400">
          <ZoomIn className="h-5 w-5 shrink-0" aria-hidden />
          <input
            type="range"
            min={1}
            max={MAKS_ZOOM}
            step={0.01}
            value={kadr.zoom}
            disabled={!rozmiar || zapisuje}
            onChange={(e) => { const zoom = Number(e.target.value); zmien((k) => ({ ...k, zoom })); }}
            aria-label="Przybliżenie"
            className="h-11 w-full accent-primary-600"
          />
        </label>

        {blad && <p role="alert" className="text-sm text-red-500">{blad}</p>}

        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={onZamknij} disabled={zapisuje}>Anuluj</Button>
          <Button onClick={zapisz} isLoading={zapisuje} disabled={!rozmiar}>Zapisz zdjęcie</Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
