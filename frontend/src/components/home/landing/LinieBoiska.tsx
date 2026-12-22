/**
 * Faint pitch markings behind a section, as on the direction-A mockups:
 * touchlines, halfway line, centre circle, both penalty boxes with their
 * goal areas and the arcs ("D") in front of them.
 *
 * REAL PROPORTIONS (105 × 68 m, one unit = 10 cm), never stretched. Until
 * 2026-12-05 this was one portrait drawing with `preserveAspectRatio="none"`:
 * on a wide screen the pitch became a flat strip with an oval centre circle
 * (reported by the owner). Now:
 *  - phone: the pitch stands upright and covers the section (`slice`, so the
 *    sides may be cut, the shapes stay true);
 *  - from `md`: the pitch lies sideways and is drawn whole (`meet`), centred,
 *    so a 1920 px screen gets the same pitch with more grass around it.
 * Strokes stay one pixel at any size (`non-scaling-stroke`).
 *
 * `szeroko` (landing hero, owner 2026-12-21): `meet` sized the pitch by the
 * section's HEIGHT, so on a computer it came out narrower than the content
 * column next to it and the goal lines cut through the text. The first fix
 * (`slice` by width) cut the touchlines off at the top and bottom, and the
 * lines just stopped at the section's edge (owner, same day: "rozjechały się
 * linie i brakuje dolnej"). Now `szeroko` from `md` is drawn in CSS: the
 * pitch fills the section (as wide as the content plus grass, at most
 * 1360 px, 40 px from the top and bottom), so all four lines are always
 * there. Only the WIDTH of the pitch follows the section (real pitches vary
 * in width too); boxes, arcs and the centre circle are sized from the
 * LENGTH, so the circles stay round.
 */
const DLUGOSC = 1050;
const SZEROKOSC = 680;
const MARGINES = 40;

/** One half's markings along the X axis (landscape), goal line at `x0`,
 *  `kierunek` = +1 for the left goal, -1 for the right one. */
function Polowa({ x0, kierunek }: { x0: number; kierunek: 1 | -1 }) {
  const srodekY = SZEROKOSC / 2;
  const pole = { gl: 165, szer: 403 };
  const bramkowe = { gl: 55, szer: 183 };
  const punkt = x0 + kierunek * 110;
  const r = 91.5;
  // Where the 9.15 m arc leaves the penalty box line.
  const xLinii = x0 + kierunek * pole.gl;
  const dy = Math.sqrt(r * r - (pole.gl - 110) ** 2);
  return (
    <>
      <rect
        x={kierunek === 1 ? x0 : x0 - pole.gl}
        y={srodekY - pole.szer / 2}
        width={pole.gl}
        height={pole.szer}
      />
      <rect
        x={kierunek === 1 ? x0 : x0 - bramkowe.gl}
        y={srodekY - bramkowe.szer / 2}
        width={bramkowe.gl}
        height={bramkowe.szer}
      />
      <path d={`M${xLinii} ${srodekY - dy} A${r} ${r} 0 0 ${kierunek === 1 ? 1 : 0} ${xLinii} ${srodekY + dy}`} />
      <circle cx={punkt} cy={srodekY} r={3} fill="white" fillOpacity={0.06} stroke="none" />
    </>
  );
}

function Rysunek() {
  return (
    <>
      <rect x={0} y={0} width={DLUGOSC} height={SZEROKOSC} />
      <line x1={DLUGOSC / 2} y1={0} x2={DLUGOSC / 2} y2={SZEROKOSC} />
      <circle cx={DLUGOSC / 2} cy={SZEROKOSC / 2} r={91.5} />
      <circle cx={DLUGOSC / 2} cy={SZEROKOSC / 2} r={3} fill="white" fillOpacity={0.06} stroke="none" />
      <Polowa x0={0} kierunek={1} />
      <Polowa x0={DLUGOSC} kierunek={-1} />
    </>
  );
}

const KRESKA = {
  fill: 'none',
  stroke: 'white',
  strokeOpacity: 0.07,
  strokeWidth: 1.5,
  vectorEffect: 'non-scaling-stroke' as const,
};

/** Percent of the pitch LENGTH (all `left`/`width` below are relative to it). */
const dl = (m: number) => `${(m / DLUGOSC) * 100}%`;
const LINIA = 'absolute border-[1.5px] border-white/[0.07]';

/** One half in CSS. `strona` = which goal line it hangs on. */
function PolowaCss({ strona }: { strona: 'left' | 'right' }) {
  const pole = { gl: 165, szer: 403 };
  const bramkowe = { gl: 55, szer: 183 };
  const r = 91.5;
  // The arc ("D") is the 9.15 m circle around the penalty spot (11 m from
  // the goal line), clipped to the part outside the penalty box.
  const odcieteDo = ((pole.gl - (110 - r)) / (2 * r)) * 100;
  return (
    <>
      <div className={`${LINIA} top-1/2 -translate-y-1/2`} style={{ [strona]: 0, width: dl(pole.gl), aspectRatio: `${pole.gl} / ${pole.szer}` }} />
      <div className={`${LINIA} top-1/2 -translate-y-1/2`} style={{ [strona]: 0, width: dl(bramkowe.gl), aspectRatio: `${bramkowe.gl} / ${bramkowe.szer}` }} />
      <div
        className={`${LINIA} top-1/2 aspect-square -translate-y-1/2 rounded-full`}
        style={{
          [strona]: dl(110 - r),
          width: dl(2 * r),
          clipPath: strona === 'left' ? `inset(0 0 0 ${odcieteDo}%)` : `inset(0 ${odcieteDo}% 0 0)`,
        }}
      />
    </>
  );
}

function BoiskoNaSzerokosc() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-10 left-1/2 hidden w-[calc(100%-80px)] max-w-[1360px] -translate-x-1/2 md:block"
    >
      <div className={`${LINIA} inset-0`} />
      <div className="absolute inset-y-0 left-1/2 w-[1.5px] -translate-x-1/2 bg-white/[0.07]" />
      <div className={`${LINIA} left-1/2 top-1/2 aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full`} style={{ width: dl(2 * 91.5) }} />
      <PolowaCss strona="left" />
      <PolowaCss strona="right" />
    </div>
  );
}

export default function LinieBoiska({ szeroko = false }: { szeroko?: boolean }) {
  return (
    <>
      {/* Phone: upright pitch (the landscape drawing turned by 90°). */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full md:hidden"
        viewBox={`${-MARGINES} ${-MARGINES} ${SZEROKOSC + 2 * MARGINES} ${DLUGOSC + 2 * MARGINES}`}
        preserveAspectRatio="xMidYMid slice"
      >
        <g transform={`translate(${SZEROKOSC} 0) rotate(90)`} {...KRESKA}>
          <Rysunek />
        </g>
      </svg>
      {/* From md: the pitch lies sideways, centred and whole; `szeroko`
          fills the section (see the note above). */}
      {szeroko ? <BoiskoNaSzerokosc /> : (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden h-full w-full md:block"
          viewBox={`${-MARGINES} ${-MARGINES} ${DLUGOSC + 2 * MARGINES} ${SZEROKOSC + 2 * MARGINES}`}
          preserveAspectRatio="xMidYMid meet"
        >
          <g {...KRESKA}>
            <Rysunek />
          </g>
        </svg>
      )}
    </>
  );
}
