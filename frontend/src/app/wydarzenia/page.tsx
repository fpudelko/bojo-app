import { redirect } from 'next/navigation';
import { adresSzukajZListy } from '@/lib/filtryListy';

// Jeden ekran szukania (przegląd Lovable 21.12, 1.2). Do 2026-12-21 ten sam
// mecz dało się szukać w dwóch układach: `/mapa?gry=1` („Szukaj” w menu)
// i tutaj („Znajdź mecz”), z innym polem i innym tekstem pod spodem. Kto trafił
// na oba, nie wiedział, który jest właściwy. Lista zostaje jako komponent
// (`EventsListView` rysuje tło ekranu logowania, `LoginBackdrop`), a adres
// przenosi na „Szukaj” filtr sportu i zamiar alertu (`?alert=1`), które mają
// tam to samo znaczenie. Przekierowanie TYMCZASOWE (307): decyzja jest świeża
// i ma dać się cofnąć bez czekania, aż przeglądarki zapomną 308.
export default function EventsPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  redirect(adresSzukajZListy(searchParams));
}
