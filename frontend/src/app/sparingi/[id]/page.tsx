import type { Metadata } from 'next';
import SparingClient from './SparingClient';
import { metadataSparingu, nazwaSkladu, stronaDoPodgladu } from './sparingMeta';

// The preview has to follow the sparing (rival found, called off), so no caching.
export const dynamic = 'force-dynamic';

type Props = { params: { id: string }; searchParams: { sklad?: string | string[] } };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const kod = typeof searchParams.sklad === 'string' ? searchParams.sklad : undefined;
  const [strona, sklad] = await Promise.all([stronaDoPodgladu(params.id), nazwaSkladu(params.id, kod)]);
  return metadataSparingu(strona, sklad);
}

export default function SparingPage({ params }: Props) {
  return <SparingClient id={params.id} />;
}
