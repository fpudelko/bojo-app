import { ImageResponse } from 'next/og';
import { formatTekst, kosztTekst, miejsceTekst, tytulSparingu } from '@/lib/sparingi';
import { sportLabel } from '@/lib/sports';
import { zWielkiejLitery } from '@/lib/utils';
import { stanPodgladuSparingu, stronaDoPodgladu, terminPodgladu } from './sparingMeta';

// The same card as a match link (`wydarzenia/[id]/opengraph-image.tsx`).

export const dynamic = 'force-dynamic';
export const alt = 'Bojo: szczegóły sparingu';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const PIGULKA = { display: 'flex', borderRadius: '100px', padding: '14px 32px', fontSize: '26px', fontWeight: 700 } as const;

export default async function Image({ params }: { params: { id: string } }) {
  const strona = await stronaDoPodgladu(params.id);
  const s = strona?.sparing;
  const stan = strona && stanPodgladuSparingu(strona);
  const tytul = strona ? (stan!.tekst === 'Sparing odwołany' ? strona.sparing.druzyna : tytulSparingu(strona.sparing, strona.rywal)) : 'Sparing w Bojo';
  const szara = { ...PIGULKA, background: 'rgba(255,255,255,0.12)', border: '1.5px solid rgba(255,255,255,0.25)', color: '#fff' };

  const obrazek = new ImageResponse(
    (
      <div style={{ background: 'linear-gradient(145deg, #15663E 0%, #0c4227 60%, #08311e 100%)', width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '64px 80px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
          <div style={{ background: '#fff', borderRadius: '18px', width: '64px', height: '64px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '40px', fontWeight: 800, color: '#15663E' }}>B</div>
          <span style={{ fontSize: '40px', fontWeight: 800, color: '#fff', letterSpacing: '-1px' }}>bojo</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* No emoji on this card: next/og downloads each one from a CDN and
              returns no image at all when that fails. */}
          {s && <p style={{ fontSize: '28px', fontWeight: 700, color: '#F5A623', margin: 0 }}>{`Sparing · ${sportLabel(s.sport)}`}</p>}
          {/* Two team names can take 120 characters, hence the smaller steps. */}
          <p style={{ fontSize: tytul.length > 70 ? '40px' : tytul.length > 36 ? '50px' : '62px', fontWeight: 800, color: '#fff', margin: 0, lineHeight: 1.1, letterSpacing: '-1.5px', wordBreak: 'break-word' }}>{tytul}</p>
          {strona && s ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <p style={{ fontSize: '32px', color: 'rgba(255,255,255,0.9)', margin: 0, fontWeight: 600 }}>{terminPodgladu(strona)}</p>
              <p style={{ fontSize: '28px', color: 'rgba(255,255,255,0.7)', margin: 0 }}>{przytnij(miejsceTekst(s))}</p>
            </div>
          ) : <p style={{ fontSize: '32px', color: 'rgba(255,255,255,0.8)', margin: 0 }}>Otwórz link, żeby zobaczyć szczegóły</p>}
        </div>

        <div style={{ display: 'flex', gap: '14px' }}>
          {stan && <div style={stan.szuka ? { ...PIGULKA, background: '#F5A623', color: '#1A1D21' } : szara}>{stan.tekst}</div>}
          {s?.naStrone && <div style={szara}>{formatTekst(s.naStrone)}</div>}
          {s && <div style={szara}>{zWielkiejLitery(kosztTekst(s))}</div>}
        </div>
      </div>
    ),
    { ...size },
  );
  // `set`, because the constructor would append to its own "one year, immutable";
  // the card changes once a rival is found.
  obrazek.headers.set('Cache-Control', 'public, max-age=300');
  return obrazek;
}

const przytnij = (t: string) => (t.length > 70 ? `${t.slice(0, 69)}…` : t);
