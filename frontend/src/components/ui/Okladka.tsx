'use client';

// Okładka na stronie turnieju, cyklu i ekipy: miniatura, a po dotknięciu całe
// zdjęcie. Układ w turnieju i cyklu: `turnieje/GrafikaTurnieju.tsx`.
import { useState, type CSSProperties, type ReactNode } from 'react';
import PodgladZdjecia from './PodgladZdjecia';
import { adresOryginalu } from '@/lib/kadr';

interface Props {
  url: string;
  opis: string;
  className: string;
  style?: CSSProperties;
  /** Own rendering of the thumbnail; by default the photo fills the frame. */
  children?: ReactNode;
}

export default function Okladka({ url, opis, className, style, children }: Props) {
  const [otwarta, setOtwarta] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOtwarta(true)} aria-label="Powiększ okładkę" className={className} style={style}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {children ?? <img src={url} alt="" className="h-full w-full object-cover" />}
      </button>
      <PodgladZdjecia src={otwarta ? adresOryginalu(url) : null} opis={opis} onZamknij={() => setOtwarta(false)} />
    </>
  );
}
