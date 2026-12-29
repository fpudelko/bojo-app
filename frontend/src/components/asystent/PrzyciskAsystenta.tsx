'use client';

import { HelpCircle } from 'lucide-react';
import { useAdmin } from '@/lib/admin';
import { ustawOknoAsystenta } from '@/lib/asystent/okno';

/** Question mark next to the bell: for somebody who does not know how to do
 *  something. Opens with questions to pick from; the plus ("Nowy") opens the same
 *  window with an example of creating. Deliberately not a chat bubble (that is "Rozmowy",
 *  i.e. people). Admins only for now; the server checks it too. */
export default function PrzyciskAsystenta() {
  const admin = useAdmin();
  if (!admin) return null;
  return (
    <button
      type="button"
      onClick={() => ustawOknoAsystenta(true, 'pytanie')}
      aria-label="Zapytaj o Bojo"
      data-asystent-otworz
      className="inline-flex items-center rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
    >
      <HelpCircle className="h-5 w-5" />
    </button>
  );
}
