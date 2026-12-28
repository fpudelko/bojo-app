'use client';

import { HelpCircle } from 'lucide-react';
import { useAdmin } from '@/lib/admin';
import { useOknoAsystenta, ustawOknoAsystenta } from '@/lib/asystent/okno';

/** Entry to the assistant window: a question mark next to the bell on a phone, with
 *  a label on desktop. Deliberately not a chat bubble (that is "Rozmowy",
 *  i.e. people). Admins only for now; the server checks it too. */
export default function PrzyciskAsystenta({ zPodpisem = false }: { zPodpisem?: boolean }) {
  const admin = useAdmin();
  const otwarte = useOknoAsystenta();
  if (!admin) return null;
  return (
    <button
      type="button"
      onClick={() => ustawOknoAsystenta(true)}
      aria-label="Napisz, co mam zrobić"
      data-asystent-otworz
      className="inline-flex items-center gap-1.5 rounded-lg p-2 text-sm font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
    >
      <HelpCircle className="h-5 w-5" />
      {/* The open panel takes 400 px from the header. */}
      {zPodpisem && !otwarte && <span className="hidden whitespace-nowrap xl:inline">Zrób za mnie</span>}
    </button>
  );
}
