// Says on the list tile that a tournament is not public (owner, 2027-01-02).
// Neutral grey with a lock, like "Tylko z linku" on a friendly: a state, not
// a warning. Renders nothing for a public one.
import { Lock } from 'lucide-react';
import type { TurniejWidocznosc } from '@/types';

const TEKST: Record<Exclude<TurniejWidocznosc, 'publiczny'>, string> = {
  na_link: 'Ukryty, tylko z linku',
  // `ukryty` (235): the link does not work either, so it must not say it does.
  ukryty: 'Ukryty, widzi tylko admin',
};

export default function PlakietkaWidocznosci({ widocznosc }: { widocznosc: TurniejWidocznosc }) {
  if (widocznosc === 'publiczny') return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-slate-500 px-2.5 py-0.5 text-xs font-semibold text-slate-200">
      <Lock className="h-3 w-3 shrink-0" aria-hidden />
      {TEKST[widocznosc]}
    </span>
  );
}
