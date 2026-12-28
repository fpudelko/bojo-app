// Tournament graphics: a pitch from above with the logo's B in the centre
// circle and the text inside the penalty boxes. Drawn, not image files: the
// place and dates come from the database and must not land in a public repo.
const B = 'M40 33V77H62Q74 77 74 65.5 74 56 64 54.5 72 52.5 72 43.5 72 33 60 33Z';
const ZIELEN = '#15663E';
const PAS = '#0f5231';

function LiteraB({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 31}) translate(-57 -55)`}>
      <path d={B} fill="#fff" /><circle cx="57" cy="46.5" r="4.5" fill={ZIELEN} /><circle cx="58" cy="63.5" r="4.5" fill={ZIELEN} />
    </g>
  );
}

export function Baner({ className }: { className?: string }) {
  const [w, h, m, r] = [1640, 720, 36, 250];
  const pas = (w - 2 * m) / 12;
  const polowa = (
    <>
      <path d="M36 145H286V575H36M36 260H128V460H36M286 265Q354 360 286 455M94 36A58 58 0 0 1 36 94M36 626A58 58 0 0 1 94 684" />
      <circle cx="204" cy="360" r="9" fill="#fff" stroke="none" />
    </>
  );
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid slice" className={className} role="img" aria-label="Boisko z góry, w kole środkowym litera B z logo Bojo">
      <rect width={w} height={h} fill={ZIELEN} />
      {[-1, 1, 3, 5, 7, 9, 11].map((i) => <rect key={i} x={m + i * pas} width={pas} height={h} fill={PAS} opacity=".42" />)}
      <g fill="none" stroke="#fff" strokeWidth="9">
        <rect x={m} y={m} width={w - 2 * m} height={h - 2 * m} /><path d={`M820 ${m}V${360 - r}M820 ${360 + r}V${h - m}`} /><circle cx="820" cy="360" r={r} />
        {polowa}<g transform={`translate(${w} 0) scale(-1 1)`}>{polowa}</g>
      </g>
      <LiteraB x={820} y={360} r={r} />
    </svg>
  );
}

const WYMIARY = {
  plakat: { w: 1240, h: 1754, m: 56, gora: 56, dol: 1698, r: 300, pw: 960, ph: 400, g: 9, tytul: 146, tekst: 50, akcent: 62 },
  relacja: { w: 1080, h: 1920, m: 48, gora: 210, dol: 1670, r: 280, pw: 860, ph: 380, g: 8, tytul: 126, tekst: 46, akcent: 50 },
  post: { w: 1080, h: 1080, m: 40, gora: 40, dol: 1040, r: 196, pw: 850, ph: 266, g: 7, tytul: 104, tekst: 44, akcent: 44 },
};

export function Grafika({ rodzaj, tytul, podtytul, haslo }: { rodzaj: keyof typeof WYMIARY; tytul: string; podtytul: string; haslo: string }) {
  const f = WYMIARY[rodzaj];
  const [c, sy] = [f.w / 2, (f.gora + f.dol) / 2];
  const [pas, luk, rog] = [(f.dol - f.gora) / 10, f.r * 0.62, f.g * 4.5];
  const [g, d, l, p] = [f.gora + f.ph, f.dol - f.ph, c - f.pw / 2, c + f.pw / 2];
  const prawa = f.w - f.m;
  const linieTytulu = [tytul, podtytul].filter(Boolean);
  const naDole = [{ t: 'Trzy drużyny, jeden wieczór', z: f.tekst, k: '#fff' }, ...(haslo ? [{ t: haslo, z: f.akcent, k: '#F5A623' }] : []), { t: 'bojo.pl', z: f.tekst * 0.92, k: '#fff' }];
  return (
    <svg viewBox={`0 0 ${f.w} ${f.h}`} className="block w-full rounded-xl" role="img" aria-label={`Grafika turnieju: ${linieTytulu.join(' ')}`}>
      <rect width={f.w} height={f.h} fill={ZIELEN} />
      {Array.from({ length: 9 }, (_, i) => <rect key={i} y={f.gora + (i * 2 - 2) * pas} width={f.w} height={pas} fill={PAS} opacity=".42" />)}
      <g fill="none" stroke="#fff" strokeWidth={f.g}>
        <rect x={f.m} y={f.gora} width={f.w - 2 * f.m} height={f.dol - f.gora} />
        <path d={`M${f.m} ${sy}H${c - f.r}M${c + f.r} ${sy}H${prawa}`} /><circle cx={c} cy={sy} r={f.r} />
        <path d={`M${l} ${f.gora}V${g}H${p}V${f.gora}M${l} ${f.dol}V${d}H${p}V${f.dol}`} />
        <path d={`M${c - luk} ${g}Q${c} ${g + luk * 0.62} ${c + luk} ${g}M${c - luk} ${d}Q${c} ${d - luk * 0.62} ${c + luk} ${d}`} />
        <path d={`M${f.m + rog} ${f.gora}A${rog} ${rog} 0 0 1 ${f.m} ${f.gora + rog}M${prawa - rog} ${f.gora}A${rog} ${rog} 0 0 0 ${prawa} ${f.gora + rog}M${f.m + rog} ${f.dol}A${rog} ${rog} 0 0 0 ${f.m} ${f.dol - rog}M${prawa - rog} ${f.dol}A${rog} ${rog} 0 0 1 ${prawa} ${f.dol - rog}`} />
      </g>
      <LiteraB x={c} y={sy} r={f.r} />
      <g textAnchor="middle" className="font-display" fontWeight="800" letterSpacing="-0.02em">
        {linieTytulu.map((t, i) => <text key={t} x={c} y={f.gora + f.ph / 2 + f.tytul * (0.35 + (i - (linieTytulu.length - 1) / 2) * 1.06)} fontSize={f.tytul} fill="#fff">{t}</text>)}
        {naDole.map((n, i) => <text key={n.t} x={c} y={d + (f.ph * (i + 0.75)) / (naDole.length + 0.25) + n.z * 0.2} fontSize={n.z} fill={n.k}>{n.t}</text>)}
      </g>
    </svg>
  );
}
