'use client';

import ToggleRow from '@/components/ui/ToggleRow';
import type { UstawieniaObiektu } from '@/lib/rezerwacjeObiektu';

/** What the venue asks a booker for. Keeps the two database rules true at
 *  every click: some contact is always required, and automatic confirmation
 *  needs an account. */
export default function PrzelacznikiWymagan({ u, onZmien }: { u: UstawieniaObiektu; onZmien: (u: UstawieniaObiektu) => void }) {
  const ustaw = (z: Partial<UstawieniaObiektu>) => {
    const n = { ...u, ...z };
    if (!n.wymagaKonta) n.autoPotwierdzanie = false;
    if (!n.wymagaTelefonu && !n.wymagaEmail && !n.wymagaKonta) {
      if ('wymagaTelefonu' in z) n.wymagaEmail = true; else n.wymagaTelefonu = true;
    }
    onZmien(n);
  };
  return (
    <div>
      <div className="divide-y divide-[#1d4a32]">
        <ToggleRow label="Wymagaj telefonu" desc="Obiekt ma do kogo zadzwonić." checked={u.wymagaTelefonu} onChange={(v) => ustaw({ wymagaTelefonu: v })} />
        <ToggleRow label="Wymagaj e-maila" desc="Na e-mail pójdzie potwierdzenie i link do odwołania." checked={u.wymagaEmail} onChange={(v) => ustaw({ wymagaEmail: v })} />
        <ToggleRow label="Wymagaj konta w Bojo" desc="Mniej fałszywych rezerwacji, ale trudniejszy start." checked={u.wymagaKonta} onChange={(v) => ustaw({ wymagaKonta: v })} />
        {u.wymagaKonta && <ToggleRow label="Potwierdzaj od razu" desc="Bez czekania na decyzję obiektu." checked={u.autoPotwierdzanie} onChange={(v) => ustaw({ autoPotwierdzanie: v })} />}
      </div>
      {!u.wymagaEmail && !u.wymagaKonta && <p className="mt-2 text-sm text-[#cfe3d7]">Bez e-maila i konta potwierdzenie nie dojdzie samo. Obiekt będzie musiał oddzwonić.</p>}
    </div>
  );
}
