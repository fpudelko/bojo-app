import { ImageResponse } from 'next/og';
import { createClient } from '@supabase/supabase-js';
import { sportEmoji } from '@/lib/sports';
import { isUuid, slugBoiska, zakresIdSluga } from '@/lib/utils';
import { polskieCudzyslowy } from '@/lib/cudzyslowy';

// Link do boiska wysłany na WhatsAppie czy Messengerze nie miał żadnego
// obrazka: `generateMetadata` strony ustawia własne `openGraph`, a pliku
// obrazka w tej trasie nie było (przegląd 2026-12-18). Ten sam wzorzec co
// `turnieje/[id]/opengraph-image.tsx`: nazwa, sport i miejscowość, a pod spodem
// zdjęcie satelitarne obiektu, bo po nim gracz poznaje, o które boisko chodzi.
// Bez tokenu Mapbox albo bez współrzędnych zostaje samo zielone tło.

export const runtime = 'edge';
export const alt = 'Bojo: boisko na mapie';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const supabasePublic = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
);

type Wiersz = { id: string; name: string | null; sport: string[] | null; city: string | null; lat: number | null; lng: number | null; is_indoor: boolean | null };
const KOLUMNY = 'id, name, sport, city, lat, lng, is_indoor';

// The route takes a slug ("orlik-...-6929d1866597") or a raw id, like the page.
async function znajdz(idLubSlug: string): Promise<Wiersz | null> {
  if (isUuid(idLubSlug)) {
    const { data } = await supabasePublic.from('fields').select(KOLUMNY).eq('id', idLubSlug).maybeSingle();
    return (data as Wiersz | null) ?? null;
  }
  const zakres = zakresIdSluga(idLubSlug);
  if (!zakres) return null;
  const { data } = await supabasePublic.from('fields').select(KOLUMNY)
    .gte('id', zakres.od).lte('id', zakres.do).limit(50);
  const wiersze = (data ?? []) as Wiersz[];
  return wiersze.find((r) => slugBoiska(r.name ?? '', r.id) === idLubSlug) ?? (wiersze.length === 1 ? wiersze[0] : null);
}

export default async function Image({ params }: { params: { id: string } }) {
  const f = await znajdz(params.id).catch(() => null);
  const nazwa = polskieCudzyslowy(f?.name) || 'Boisko w Bojo';
  const sporty = f?.sport ?? [];
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  const satelita = token && f?.lat != null && f?.lng != null
    ? `https://api.mapbox.com/styles/v1/mapbox/satellite-streets-v12/static/${f.lng},${f.lat},16,0/1200x630?access_token=${token}`
    : null;
  const podpis = [sporty.join(', '), f ? (f.is_indoor ? 'obiekt kryty' : 'na wolnym powietrzu') : ''].filter(Boolean).join(' · ');

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%', height: '100%', display: 'flex', position: 'relative',
          background: 'linear-gradient(145deg, #15663E 0%, #0c4227 60%, #08311e 100%)',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        {satelita && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={satelita} width={1200} height={630} alt="" style={{ position: 'absolute', top: 0, left: 0, width: '1200px', height: '630px', objectFit: 'cover' }} />
        )}
        <div
          style={{
            // Satori ignores `inset`; without explicit box the overlay shrank to its content.
            position: 'absolute', top: 0, left: 0, width: '1200px', height: '630px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
            padding: '72px 80px',
            background: satelita
              ? 'linear-gradient(180deg, rgba(8,49,30,0.55) 0%, rgba(8,49,30,0.35) 40%, rgba(8,49,30,0.92) 100%)'
              : 'transparent',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
            <div
              style={{
                background: '#fff', borderRadius: '18px', width: '64px', height: '64px', display: 'flex',
                alignItems: 'center', justifyContent: 'center', fontSize: '40px', fontWeight: 800, color: '#15663E',
              }}
            >
              B
            </div>
            <span style={{ fontSize: '40px', fontWeight: 800, color: '#fff', letterSpacing: '-1px' }}>bojo</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <p style={{ fontSize: '60px', fontWeight: 800, color: '#fff', margin: 0, lineHeight: 1.1, letterSpacing: '-1.5px', maxWidth: '1040px' }}>
              {sporty[0] ? `${sportEmoji(sporty[0])} ` : ''}{nazwa}
            </p>
            {(f?.city || podpis) && (
              <p style={{ fontSize: '30px', color: 'rgba(255,255,255,0.9)', margin: 0, fontWeight: 600 }}>
                {[f?.city ? `📍 ${f.city}` : '', podpis].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
