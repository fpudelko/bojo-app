'use client';

import { useMemo } from 'react';
import { useParams } from 'next/navigation';
import RezerwujTermin from '@/components/rezerwacje/RezerwujTermin';
import { rezerwacjaSupabase } from '@/lib/rezerwacjaGraczaApi';

/** `id` is the venue's UUID here: links come from the venue page, not from Google. */
export default function RezerwujPage() {
  const { id } = useParams<{ id: string }>();
  const zrodlo = useMemo(() => rezerwacjaSupabase(id), [id]);
  return <RezerwujTermin zrodlo={zrodlo} powrot={`/boisko/${id}`} />;
}
