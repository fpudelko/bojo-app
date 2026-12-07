import { Suspense } from 'react';
import LadowanieTurnieju from '@/components/turnieje/LadowanieTurnieju';
import type { Metadata } from 'next';
import TurniejClient from './TurniejClient';
import { generateTurniejMetadata } from './turniejMeta';

// Pusta lista, nie lista turniejów: prerenderowanie per turniej powtórzyłoby
// błąd `/boisko/[id]` opisany w AGENTS.md (build liniowy względem liczby
// wierszy). Strona powstaje przy pierwszym wejściu i przez 5 minut idzie
// z pamięci podręcznej (2026-12-07). Do tej pory była dynamiczna (`ƒ`): każde
// wejście, także z ekranu meczu albo panelu, czekało na funkcję na Vercelu
// i na `generateMetadata` z dwoma zapytaniami do bazy, choć jedyne, co serwer
// tu liczy, to tytuł i opis do podglądu linku. Treść strony i tak pobiera
// klient, na świeżo.
export const revalidate = 300;

export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  return generateTurniejMetadata(params.id);
}

export default function TurniejPage() {
  // TurniejClient czyta ?tab= przez useSearchParams — wymaga <Suspense>,
  // tak jak GroupDetailClient na /grupy/[id].
  return (
    <Suspense fallback={<LadowanieTurnieju />}>
      <TurniejClient />
    </Suspense>
  );
}
