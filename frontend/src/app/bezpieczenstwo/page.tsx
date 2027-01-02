import type { Metadata } from 'next';
import StronaZasad from '@/components/legal/StronaZasad';
import { BEZPIECZENSTWO, BEZPIECZENSTWO_LEAD } from '@/content/bezpieczenstwo';

export const metadata: Metadata = {
  title: 'Bezpieczeństwo i zgłaszanie treści',
  description: 'Czego nie wolno w Bojo, jak zgłosić treść lub zablokować osobę i jak chronimy dzieci.',
  alternates: { canonical: '/bezpieczenstwo' },
};

export default function BezpieczenstwoPage() {
  return <StronaZasad tytul="Bezpieczeństwo w Bojo" lead={BEZPIECZENSTWO_LEAD} sekcje={BEZPIECZENSTWO} />;
}
