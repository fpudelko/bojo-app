import type { Metadata } from 'next';
import { createClient } from '@supabase/supabase-js';
import SiteFooter from '@/components/layout/SiteFooter';
import CyklClient from './CyklClient';

// Jak `/turnieje/[id]`: pusta lista zamiast wiersza na cykl, strona powstaje
// przy pierwszym wejściu. Serwer liczy tylko podgląd linku.
export const revalidate = 300;
export function generateStaticParams() {
  return [];
}

const supabasePublic = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
);

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const brak: Metadata = { title: 'Turniej: Bojo', robots: { index: false, follow: true } };
  try {
    const { data } = await supabasePublic
      .from('turniej_cykle').select('nazwa, miejsce_nazwa, miasto, turnieje(widocznosc)').eq('slug', params.slug).maybeSingle();
    if (!data) return brak;
    // Impreza tylko z linku nie trafia do Google, dopóki choć jedna kategoria
    // nie jest na liście publicznej.
    const publiczny = ((data.turnieje ?? []) as { widocznosc: string }[]).some((t) => t.widocznosc === 'publiczny');
    const title = `${data.nazwa} · zapisy drużyn w Bojo`;
    const miejsce = [data.miejsce_nazwa, data.miasto].filter(Boolean).join(', ');
    const description = `Wybierz kategorię i zgłoś drużynę.${miejsce ? ` ${miejsce}.` : ''} Terminy, wolne miejsca i wyniki w jednym miejscu.`;
    const adres = `/cykl/${params.slug}`;
    return {
      title,
      description,
      alternates: { canonical: adres },
      ...(publiczny ? {} : { robots: { index: false, follow: false } }),
      openGraph: { title, description, url: adres, type: 'website', locale: 'pl_PL', siteName: 'Bojo' },
      twitter: { card: 'summary_large_image', title, description },
    };
  } catch {
    return brak;
  }
}

export default function CyklPage({ params }: { params: { slug: string } }) {
  return (
    <>
      <CyklClient slug={params.slug} />
      <SiteFooter />
    </>
  );
}
