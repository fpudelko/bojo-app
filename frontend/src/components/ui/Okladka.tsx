'use client';

// Okładka na stronie turnieju, cyklu i ekipy: pokazuje kadr wybrany przez
// organizatora, a po dotknięciu całe zdjęcie. Okładki sprzed kadrowania
// (bez proporcji w adresie) zostają niskim paskiem.
import { useState } from 'react';
import PodgladZdjecia from './PodgladZdjecia';
import { adresOryginalu, proporcjaZAdresu } from '@/lib/kadr';

interface Props {
  url: string;
  opis: string;
  /** Rozmiar miniatury (kafelek ekipy) zamiast układu banera. */
  className?: string;
}

export default function Okladka({ url, opis, className }: Props) {
  const [otwarta, setOtwarta] = useState(false);
  const proporcja = proporcjaZAdresu(url);
  return (
    <>
      <button
        type="button"
        onClick={() => setOtwarta(true)}
        aria-label="Powiększ okładkę"
        className={className ?? `mx-auto block overflow-hidden rounded-2xl ${proporcja ? '' : 'h-36 w-full sm:h-48'}`}
        // Pionowy plakat na szerokim ekranie nie może zająć go całego.
        style={proporcja && !className ? { aspectRatio: proporcja, width: `min(100%, calc(70vh * ${proporcja}))` } : undefined}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="" className="h-full w-full object-cover" />
      </button>
      <PodgladZdjecia src={otwarta ? adresOryginalu(url) : null} opis={opis} onZamknij={() => setOtwarta(false)} />
    </>
  );
}
