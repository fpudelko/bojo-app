'use client';

import EkranLadowania from '@/components/ui/EkranLadowania';
import FormularzSparingu from '@/components/sparingi/FormularzSparingu';
import { BrakSparingu } from '@/components/sparingi/czesci';
import { useSparingi } from '@/lib/sparingi';

export default function NowySparingClient() {
  const widzi = useSparingi();
  if (widzi === undefined) return <EkranLadowania className="min-h-screen" />;
  return widzi ? <FormularzSparingu /> : <BrakSparingu />;
}
