'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { withCount } from '@/lib/plural';
import { pobierzMojeSparingi, type MojSparing } from '@/lib/sparingi';
import KartaSparingu from './KartaSparingu';

/** "Twoje sparingi" on /moje-gry: the ones I organise, applied to or play in.
 *  Nothing at all when there are none. */
export default function MojeSparingi() {
  const { user } = useAuth();
  const [moje, setMoje] = useState<MojSparing[]>([]);
  useEffect(() => {
    if (!user) { setMoje([]); return; }
    let aktualne = true;
    pobierzMojeSparingi().then((l) => { if (aktualne) setMoje(l); }).catch(() => undefined);
    return () => { aktualne = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  if (moje.length === 0) return null;
  return (
    <section className="space-y-2.5" aria-label="Twoje sparingi">
      <h2 className="font-display text-base font-bold text-ink">Twoje sparingi</h2>
      {moje.map((s) => <KartaSparingu key={s.id} s={s} href={`/sparingi/${s.id}`} rywal={s.rywal} stopka={<Stopka s={s} />} />)}
    </section>
  );
}

function Stopka({ s }: { s: MojSparing }) {
  const niebieska = 'mt-1 rounded-full bg-blue-500/15 px-2.5 py-1 text-xs font-semibold text-blue-200';
  if (s.ileCzeka > 0) return <span className={niebieska}>{withCount(s.ileCzeka, 'zgłoszenie czeka', 'zgłoszenia czekają', 'zgłoszeń czeka')} na akceptację</span>;
  if (s.mojeZgloszenie === 'czeka') return <span className={niebieska}>Czeka na akceptację</span>;
  if (!s.rywal) return <span className="mt-1 text-[13px] font-bold text-accent-500">Brakuje rywala</span>;
  if (s.ileBrakuje) return <span className="mt-1 text-[13px] font-bold text-accent-500">Brakuje {s.ileBrakuje} w składzie</span>;
  return s.gram ? <span className="mt-1 text-[13px] font-bold text-primary-300">Grasz</span> : null;
}
