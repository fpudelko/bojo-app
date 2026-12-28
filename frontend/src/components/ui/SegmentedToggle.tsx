'use client';

import type { ReactNode } from 'react';
import { clsx } from 'clsx';

/**
 * Przełącznik z przesuwającą się ramką — dla wyborów, w których wszystkie
 * opcje mają być widoczne naraz („Mecze | Turnieje | Obiekty" w Szukaj). Tam, gdzie
 * chodzi o włącz/wyłącz jednej cechy, właściwy jest `TogglePill`.
 *
 * Siatka zamiast `flex`: wskaźnik ma stałą szerokość 1/n kontenera,
 * więc segmenty muszą być równe — przy `flex` szerszy tekst przesunąłby
 * podświetlenie obok przycisku, który podświetla.
 */
export default function SegmentedToggle<T extends string>({
  value, onChange, options, ariaLabel, size = 'md', podpisy = false,
}: {
  value: T;
  onChange: (v: T) => void;
  /** `icon` zamiast napisu — patrz komentarz przy `zIkonami` niżej. Podpis
   *  z `label` zostaje wtedy nazwą dostępną (`aria-label`) i podpowiedzią. */
  /** Two or more options (three since 2026-12-05: Mecze | Turnieje |
   *  Obiekty in "Szukaj"). Segments stay equal width, see `grid` below. */
  options: readonly [
    { value: T; label: string; icon?: ReactNode },
    { value: T; label: string; icon?: ReactNode },
    ...{ value: T; label: string; icon?: ReactNode }[],
  ];
  ariaLabel: string;
  /** `sm` — dla przełącznika drugorzędnego obok głównego wyboru (np. „Lista |
   *  Mapa" przy „Gry | Obiekty" w scalonej wyszukiwarce). Mniejsza plakietka
   *  odróżnia „JAK patrzę" od „NA CO patrzę", więc oba naraz nie konkurują
   *  o uwagę. */
  size?: 'md' | 'sm';
  /** Icon AND label side by side (2026-12-05, owner: "Lista | Mapa" with
   *  words next to the icons; there is room since filters moved down). Below
   *  380 px icons only: the row next to "Mecze | Obiekty" wrapped into two
   *  lines (owner, 2026-12-28); the label stays for screen readers. */
  podpisy?: boolean;
}) {
  const n = options.length;
  const indeksAktywnej = Math.max(0, options.findIndex((o) => o.value === value));
  const maly = size === 'sm';
  // WARIANT IKONOWY — 2026-09-14, zgłoszone wprost („Lista i Mapa zmienić na
  // ikonki, taki przełącznik jak jest, ale zamiast napisów ikonki"). Powód
  // jest mierzalny, nie estetyczny: pasek wyszukiwarki na telefonie łamał się
  // na dwa wiersze, a dwa napisy kosztują w nim więcej miejsca niż dwa
  // kwadraty 36×36. Kształt przełącznika zostaje ten sam, więc dalej widać
  // OBA stany naraz — a tylko to odróżniało go od guzika z ikoną.
  //
  // Ikony muszą być w OBU opcjach albo w żadnej: jedna ikona i jeden napis
  // rozjechałyby szerokości segmentów, czyli dokładnie to, przed czym broni
  // `grid-cols-2` wyżej.
  const zIkonami = !podpisy && options.every((o) => o.icon != null);
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="relative grid shrink-0 rounded-full border border-slate-200 bg-white p-0.5 shadow-md"
      style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0.5 left-0.5 rounded-full bg-primary-50 ring-2 ring-primary-700 transition-transform duration-200 ease-out"
        style={{ width: `calc((100% - 4px) / ${n})`, transform: `translateX(${indeksAktywnej * 100}%)` }}
      />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          // Nazwa dostępna z `label` także w wariancie ikonowym — inaczej
          // czytnik ekranu dostałby przycisk bez nazwy, a scenariusze
          // klikalności celują w `getByRole('radio', { name: 'Lista' })`.
          aria-label={zIkonami ? o.label : undefined}
          title={zIkonami ? o.label : undefined}
          onClick={() => onChange(o.value)}
          className={clsx(
            'relative z-10 flex items-center justify-center whitespace-nowrap rounded-full font-medium transition-colors',
            zIkonami
              ? 'h-9 w-9'
              : maly ? 'px-2.5 py-1 text-[12px]' : podpisy ? 'h-9 gap-1.5 px-3 text-[13px]' : 'px-3 py-1.5 text-[13px]',
            value === o.value ? 'text-primary-700' : 'text-slate-500 hover:text-slate-700',
          )}
        >
          {zIkonami ? o.icon : <>{podpisy && o.icon}{podpisy && o.icon ? <span className="sr-only min-[380px]:not-sr-only">{o.label}</span> : o.label}</>}
        </button>
      ))}
    </div>
  );
}
