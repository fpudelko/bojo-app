'use client';

import { useState } from 'react';
import PanelObiektu from '@/components/rezerwacje/PanelObiektu';
import { terazWPolsce } from '@/lib/czasPolski';
import { dzienPokazu, wspolnePokazowe } from '@/lib/rezerwacjeObiektuPokaz';

/** Demo panel for talks with venues: made-up data, nothing is saved. */
export default function PokazPage() {
  const [dzis] = useState(() => terazWPolsce().data);
  const [zrodlo] = useState(() => wspolnePokazowe(dzis));
  return <PanelObiektu zrodlo={zrodlo} poczatkowyDzien={dzienPokazu(dzis)} widokGracza="/admin/rezerwacje/pokaz/rezerwuj" pokaz />;
}
