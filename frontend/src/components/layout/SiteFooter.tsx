import Link from 'next/link';
import { HUBY_KATALOGU_SPORTOWYCH } from '@/lib/sports';
import { BOJO_W_JEDNYM_ZDANIU } from '@/content/oBojo';
import { SHOW_TURNIEJE } from '@/lib/features';

// Po co ta grupa w stopce: do 2026-08-23 do żadnego huba w HUBY_KATALOGU_SPORTOWYCH
// NIE PROWADZIŁ ani jeden link w HTML — ze strony głównej, z nagłówka ani ze
// stopki. Crawler znajdował je wyłącznie przez mapę strony, a strony osierocone
// dostają najniższy priorytet skanowania, bo nic w serwisie za nimi nie ręczy.
// Stopka jest jedynym miejscem obecnym na każdej stronie treści.

/** Mobile-first: kolumna grup na telefonie, wiersz od `lg:` w górę (na
 *  768 px opis Bojo dostawał wąski pasek po lewej, 2026-12-21). Dwie
 *  grupy linków zamiast jednej płaskiej listy — "Produkt" (co da się zrobić
 *  w aplikacji) i "Bojo" (strony treści dodane pod SEO/GEO/AEO + prawne). */
function GrupaLinkow({ tytul, children }: { tytul: string; children: React.ReactNode }) {
  return (
    <div>
      {/* slate-500 na tym tle (slate-900) dawał 3.75:1 — poniżej progu WCAG AA
          4.5:1. slate-400 (6.96:1) jest bezpieczny; hierarchia wobec linków
          niżej trzyma się przez pogrubienie i wersaliki, nie kolor. */}
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{tytul}</p>
      <div className="mt-2.5 flex flex-col gap-2 text-sm sm:flex-row sm:flex-wrap sm:gap-x-5 sm:gap-y-2">
        {children}
      </div>
    </div>
  );
}

export default function SiteFooter() {
  return (
    // id is a hook for the landing's sticky CTA, which hides itself once the
    // footer is on screen so it never covers these links.
    <footer id="site-footer" className="bg-slate-900 px-4 py-10 text-slate-400">
      <div className="mx-auto flex max-w-5xl flex-col gap-8 lg:flex-row lg:justify-between">
        <div className="flex flex-col gap-3">
          <p className="text-sm font-semibold text-white">Bojo · mecze i boiska w całej Polsce</p>
          <p className="max-w-xs text-xs leading-relaxed text-slate-400">{BOJO_W_JEDNYM_ZDANIU}</p>
          {/* Link na profil launchu Bojo, nie na stronę główną PH, żeby
              liczył się jako cytacja konkretnego wpisu, nie ogólna wzmianka. */}
          <a
            href="https://www.producthunt.com/products/bojo-bojo-pl?launch=bojo-bojo-pl"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-fit items-center gap-1.5 text-xs text-slate-400 transition-colors hover:text-white"
          >
            Bojo na Product Hunt →
          </a>
        </div>

        <div className="flex flex-col gap-6 sm:flex-row sm:gap-10">
          <GrupaLinkow tytul="Produkt">
            <Link href="/mapa?gry=1" className="transition-colors hover:text-white">Mecze</Link>
            <Link href="/wydarzenia/nowe" className="transition-colors hover:text-white">Zorganizuj mecz</Link>
            {/* Tournaments (2026-12-10): most of what lives in Bojo today is
                tournaments, and the footer did not mention them at all. */}
            {SHOW_TURNIEJE && <Link href="/turnieje" className="transition-colors hover:text-white">Turnieje</Link>}
            {SHOW_TURNIEJE && <Link href="/organizuj-turniej" className="transition-colors hover:text-white">Zorganizuj turniej</Link>}
            <Link href="/mapa?gry=0" className="transition-colors hover:text-white">Boiska</Link>
            <Link href="/grupy" className="transition-colors hover:text-white">Ekipy</Link>
          </GrupaLinkow>

          <GrupaLinkow tytul="Boiska">
            {HUBY_KATALOGU_SPORTOWYCH.map((h) => (
              <Link key={h.slug} href={`/boiska/${h.slug}`} className="transition-colors hover:text-white">
                {h.etykieta}
              </Link>
            ))}
          </GrupaLinkow>

          <GrupaLinkow tytul="Bojo">
            <Link href="/o-bojo" className="transition-colors hover:text-white">O Bojo</Link>
            {/* One "Jak działa" (audit 2026-12-10, 8.1): four pages repeated the
                same sentences. /dlaczego-bojo and /faq stay for search and old
                links, the footer sends a newcomer to the one with steps. */}
            <Link href="/jak-dziala-bojo" className="transition-colors hover:text-white">Jak działa</Link>
            <Link href="/kalkulator-kosztow-boiska" className="transition-colors hover:text-white">Kalkulator kosztów</Link>
            <Link href="/prywatnosc" className="transition-colors hover:text-white">Prywatność</Link>
            <Link href="/regulamin" className="transition-colors hover:text-white">Regulamin</Link>
            <Link href="/bezpieczenstwo" className="transition-colors hover:text-white">Bezpieczeństwo</Link>
            {/* Zgłoszenie błędu musi być osiągalne z KAŻDEJ strony — awaria
                rzadko zdarza się tam, gdzie akurat wisi przycisk. Stopka jest
                jedynym miejscem, które jest wszędzie. */}
            <Link href="/zglos-blad" className="transition-colors hover:text-white">Zgłoś błąd</Link>
          </GrupaLinkow>
        </div>
      </div>
    </footer>
  );
}
