import { ImageResponse } from 'next/og';
import { createClient } from '@supabase/supabase-js';

// Podgląd linku do cyklu turniejów (223), wzorem `turnieje/[id]/opengraph-image.tsx`.
export const runtime = 'edge';
export const alt = 'Bojo: zapisy na turniej';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const supabasePublic = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
);

export default async function Image({ params }: { params: { slug: string } }) {
  const { data: c } = await supabasePublic
    .from('turniej_cykle').select('nazwa, miejsce_nazwa, miasto').eq('slug', params.slug).maybeSingle();
  const miejsce = [c?.miejsce_nazwa, c?.miasto].filter(Boolean).join(', ');
  return new ImageResponse(
    (
      <div
        style={{
          background: 'linear-gradient(145deg, #15663E 0%, #0c4227 60%, #08311e 100%)',
          width: '100%', height: '100%', display: 'flex', flexDirection: 'column',
          justifyContent: 'space-between', padding: '72px 80px', fontFamily: 'system-ui, sans-serif',
        }}
      >
        <span style={{ fontSize: '40px', fontWeight: 800, color: '#fff' }}>bojo</span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <span style={{ fontSize: '72px', fontWeight: 800, color: '#fff', lineHeight: 1.1 }}>{c?.nazwa ?? 'Turniej'}</span>
          {miejsce ? <span style={{ fontSize: '30px', color: 'rgba(255,255,255,0.75)' }}>{miejsce}</span> : null}
        </div>
        <div style={{ display: 'flex' }}>
          <span style={{ background: '#DCF3E6', borderRadius: '100px', padding: '14px 32px', fontSize: '26px', fontWeight: 700, color: '#15663E' }}>
            Wybierz kategorię i zgłoś drużynę
          </span>
        </div>
      </div>
    ),
    { ...size },
  );
}
