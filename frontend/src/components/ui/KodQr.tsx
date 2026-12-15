import { czyLinkBojo, kodQrZLogo, macierzQr, sciezkaQr } from '@/lib/kodQr';
import { zDopiskiemZrodla, type ZrodloLinku } from '@/lib/odslony';

/**
 * Kod QR jako SVG: czarne moduły na białym tle z marginesem (strefa ciszy),
 * a w środku logo Bojo (`kodQrZLogo`). Logo domyślnie tylko przy linku do Bojo
 * (`czyLinkBojo`): kod do zbiórki czy fundacji zostaje bez niego.
 *
 * `zrodlo` dopisuje do linku Bojo `?z=…` (np. `qr-plakat`), żeby w raporcie
 * wejść było widać, ile osób zeskanowało plakat, a ile ekran na hali
 * (migracja 214). Cudzych linków (zbiórka) nie ruszamy.
 */
export default function KodQr({ tekst, className, etykieta, logo = czyLinkBojo(tekst), zrodlo }: {
  tekst: string;
  className?: string;
  etykieta: string;
  logo?: boolean;
  zrodlo?: ZrodloLinku;
}) {
  const adres = zrodlo && czyLinkBojo(tekst) ? zDopiskiemZrodla(tekst, zrodlo) : tekst;
  const { macierz, logo: okno } = logo ? kodQrZLogo(adres) : { macierz: macierzQr(adres), logo: null };
  const margines = 2;
  const rozmiar = macierz.length + margines * 2;
  return (
    <svg viewBox={`0 0 ${rozmiar} ${rozmiar}`} className={className} role="img" aria-label={etykieta} shapeRendering="crispEdges">
      <rect width={rozmiar} height={rozmiar} fill="#ffffff" />
      <path d={sciezkaQr(macierz)} transform={`translate(${margines} ${margines})`} fill="#0f172a" />
      {okno && (
        // Ikona jak `LogoIcon` (components/Logo.tsx), z pół modułu bieli wokół,
        // żeby nie zlewała się z modułami przy krawędzi okna.
        <svg
          x={margines + okno.od + 0.5}
          y={margines + okno.od + 0.5}
          width={okno.rozmiar - 1}
          height={okno.rozmiar - 1}
          viewBox="0 0 110 110"
          shapeRendering="geometricPrecision"
          aria-hidden="true"
        >
          <rect width="110" height="110" rx="26" fill="#15663E" />
          <g stroke="#1E7A4B" strokeWidth="3" fill="none">
            <line x1="0" y1="55" x2="110" y2="55" />
            <circle cx="57" cy="55" r="31" />
          </g>
          <path d="M40 33 L40 77 L62 77 Q74 77 74 65.5 Q74 56 64 54.5 Q72 52.5 72 43.5 Q72 33 60 33 Z" fill="#ffffff" />
          <circle cx="57" cy="46.5" r="4.5" fill="#15663E" />
          <circle cx="58" cy="63.5" r="4.5" fill="#15663E" />
        </svg>
      )}
    </svg>
  );
}
