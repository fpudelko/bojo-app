import { Suspense } from 'react';
import LadowanieTurnieju from '@/components/turnieje/LadowanieTurnieju';
import DruzynaClient from './DruzynaClient';

// RUNDA DO SERWERA RAZ, NIE PRZY KAŻDYM PRZEJŚCIU (2026-12-07). Strona jest
// samym komponentem klienckim: serwer nie ma tu czego liczyć per użytkownik,
// a mimo to trasa była dynamiczna (`ƒ`), więc każde przejście między
// zakładkami turnieju czekało na wywołanie funkcji na Vercelu. Pusta lista
// + domyślne `dynamicParams` = strona powstaje przy pierwszym wejściu
// i dalej idzie z pamięci podręcznej, tak jak `/boisko/[id]`.
export function generateStaticParams() {
  return [];
}

export default function TurniejDruzynaPage() {
  return (
    <Suspense fallback={<LadowanieTurnieju />}>
      <DruzynaClient />
    </Suspense>
  );
}
