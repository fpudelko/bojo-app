'use client';

import { useMemo } from 'react';
import { useParams } from 'next/navigation';
import PanelRozgrywek from '@/components/rozgrywki/PanelRozgrywek';
import { zrodloZBazy } from '@/lib/rozgrywkiApi';

export default function RozgrywkiPanelPage() {
  const { id } = useParams<{ id: string }>();
  const zrodlo = useMemo(() => zrodloZBazy(id), [id]);
  return <PanelRozgrywek zrodlo={zrodlo} id={id} />;
}
