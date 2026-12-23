'use client';

import { useMemo } from 'react';
import { useParams } from 'next/navigation';
import PanelObiektu from '@/components/rezerwacje/PanelObiektu';
import { zrodloSupabase } from '@/lib/rezerwacjeObiektuApi';

export default function PanelObiektuPage() {
  const { id } = useParams<{ id: string }>();
  const zrodlo = useMemo(() => zrodloSupabase(id), [id]);
  return <PanelObiektu zrodlo={zrodlo} widokGracza={`/boisko/${id}/rezerwuj`} />;
}
