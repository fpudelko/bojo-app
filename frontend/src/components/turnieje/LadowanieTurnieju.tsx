import Header from '@/components/layout/Header';

/**
 * Zasłona ekranów turnieju na czas, gdy klient jeszcze nie wystartował.
 * Trasy turnieju są od 2026-12-07 statyczne na żądanie (`generateStaticParams`
 * zwraca `[]`), więc HTML z serwera kończy się na granicy `<Suspense>` wokół
 * komponentu czytającego `useSearchParams`. Bez tej zasłony pierwszy kadr po
 * przeładowaniu byłby pustą stroną; z nią jest taki sam jak dotąd.
 */
export default function LadowanieTurnieju() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Header showMobileWordmark />
      <div className="flex-1 py-24 text-center text-sm text-slate-400">Ładuję…</div>
    </div>
  );
}
