'use client';

import { useState } from 'react';
import RezerwujTermin from '@/components/rezerwacje/RezerwujTermin';
import { terazWPolsce } from '@/lib/czasPolski';
import { wspolnePokazowe } from '@/lib/rezerwacjeObiektuPokaz';

/** The client's side of the demo venue; a request sent here lands in the demo schedule. */
export default function PokazRezerwujPage() {
  const [zrodlo] = useState(() => wspolnePokazowe(terazWPolsce().data).gracz);
  return <RezerwujTermin zrodlo={zrodlo} powrot="/admin/rezerwacje/pokaz" pokaz />;
}
