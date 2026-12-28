'use client';

import { useMemo } from 'react';
import PanelRozgrywek from '@/components/rozgrywki/PanelRozgrywek';
import { terazWPolsce } from '@/lib/czasPolski';
import { przykladoweRozgrywki } from '@/lib/rozgrywkiPokaz';
import type { ZrodloRozgrywek } from '@/lib/rozgrywkiApi';

export default function RozgrywkiPokazPage() {
  const zrodlo = useMemo<ZrodloRozgrywek>(() => ({
    wczytaj: async () => ({ nazwa: 'Przykładowe rozgrywki', dane: przykladoweRozgrywki(terazWPolsce().data), wersja: 1 }),
    zapisz: async (_dane, wersja) => wersja + 1,
  }), []);
  return <PanelRozgrywek zrodlo={zrodlo} />;
}
