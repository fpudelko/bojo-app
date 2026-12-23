'use client';

import { useState } from 'react';
import PanelObiektu from '@/components/rezerwacje/PanelObiektu';
import { terazWPolsce } from '@/lib/czasPolski';
import { dzienPokazu, zrodloPokazowe } from '@/lib/rezerwacjeObiektuPokaz';

/** Demo panel for talks with venues: made-up data, nothing is saved. */
export default function PokazPage() {
  const [dzis] = useState(() => terazWPolsce().data);
  const [zrodlo] = useState(() => zrodloPokazowe(dzis));
  return <PanelObiektu zrodlo={zrodlo} poczatkowyDzien={dzienPokazu(dzis)} pokaz />;
}
