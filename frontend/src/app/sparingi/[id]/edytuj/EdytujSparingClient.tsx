'use client';

import EkranLadowania from '@/components/ui/EkranLadowania';
import FormularzSparingu from '@/components/sparingi/FormularzSparingu';
import { BrakSparingu } from '@/components/sparingi/czesci';
import { useStronaSparingu } from '@/components/sparingi/useStronaSparingu';
import { useAuth } from '@/lib/auth';

export default function EdytujSparingClient({ id }: { id: string }) {
  const { user } = useAuth();
  const { strona, blad } = useStronaSparingu(id);
  if (blad) return <p role="alert" className="p-8 text-center text-slate-300">{blad}</p>;
  if (strona === undefined) return <EkranLadowania className="min-h-screen" />;
  if (!strona || strona.sparing.organizatorId !== user?.id || strona.minal || strona.sparing.status === 'odwolany') return <BrakSparingu />;
  return <FormularzSparingu sparing={strona.sparing} />;
}
