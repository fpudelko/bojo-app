'use client';

// Grafika turnieju, cyklu i ligi (2026-12-28, wybór właściciela z makiet):
// plakat, logo i zdjęcie mają różne proporcje, więc nigdy ich nie przycinamy.
// Zawsze widać całość, a puste boki wypełnia rozmyta kopia tej samej grafiki.
import type { ReactNode } from 'react';
import Okladka from '@/components/ui/Okladka';
import { proporcjaZAdresu } from '@/lib/kadr';

/** Od tej proporcji grafika obok daty byłaby paskiem nie do odczytania. */
const PROPORCJA_PASKA = 1.5;

/** Wypełnia rodzica (`relative overflow-hidden`), bez przycinania. */
export function GrafikaCala({ url }: { url: string }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" loading="lazy" className="absolute inset-0 h-full w-full scale-125 object-cover blur-lg brightness-50" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-contain" />
    </>
  );
}

/** Kafel listy: plakat na całą wysokość z lewej, treść obok. Bez grafiki sama treść. */
export function KafelZGrafika({ url, children }: { url?: string; children: ReactNode }) {
  return (
    <div className="flex flex-1">
      {url && (
        <div className="relative w-[104px] shrink-0 overflow-hidden bg-slate-900" data-grafika-kafla>
          <GrafikaCala url={url} />
        </div>
      )}
      <div className={`flex min-w-0 flex-1 flex-col py-3.5 ${url ? 'px-4' : 'px-[18px]'}`}>{children}</div>
    </div>
  );
}

/** Karta „bilet” na stronie: plakat obok daty, szeroka grafika (logo, baner) nad nią. */
export function BiletZGrafika({ url, opis, children }: { url?: string; opis: string; children: ReactNode }) {
  if (!url) return <>{children}</>;
  const proporcja = proporcjaZAdresu(url);
  if (proporcja && proporcja >= PROPORCJA_PASKA) {
    return (
      <>
        <Okladka url={url} opis={opis} style={{ aspectRatio: proporcja }} className="relative mb-3 mt-3 block w-full overflow-hidden rounded-xl">
          <GrafikaCala url={url} />
        </Okladka>
        {children}
      </>
    );
  }
  return (
    <div className="flex items-start gap-3.5">
      <div className="min-w-0 flex-1">{children}</div>
      {/* Bez zapisanej proporcji (okładki sprzed kadrowania) ramka plakatu. */}
      <Okladka
        url={url}
        opis={opis}
        style={{ aspectRatio: Math.max(proporcja ?? 0.8, 0.65) }}
        className="relative mt-2 block w-[124px] shrink-0 overflow-hidden rounded-xl sm:w-44"
      >
        <GrafikaCala url={url} />
      </Okladka>
    </div>
  );
}
