import Link from 'next/link';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { getFields } from '@/lib/api';
import { slugBoiska } from '@/lib/utils';
import { sportEmoji } from '@/lib/sports';
import NaglowekSekcji, { KARTA, KONTENER, LINK_SEKCJI, SEKCJA } from './NaglowekSekcji';

/**
 * "Boiska w okolicy" proof section. Wired to real fields from DB
 * (public map_visibility only), links to the real venue detail route
 * /boisko/[slug].
 *
 * Server component od 2026-08-24, nie kliencki ze `useEffect` — ta sekcja
 * była do tej pory jedynym miejscem w serwisie, gdzie strona główna
 * linkowała do stron obiektów, ale link istniał wyłącznie po hydratacji.
 * Robot bez JS dostawał zero linków w głąb katalogu z landingu
 * (docs/seo-geo-strategia.md, D18). Renderuje `null`, gdy zapytanie wraca
 * puste — ta sama zasada co w LandingOpenGames: żadnej pustej/szkieletowej
 * sekcji na zimnej bazie.
 */
export default async function LandingVenues() {
  const fields = await getFields({ mapVisibility: 'public', limit: 8, policz: false })
    .then(({ fields }) => {
      const picked = fields.filter((f) => f.district && f.sport.length > 0).slice(0, 4);
      return picked.length >= 4 ? picked : fields.slice(0, 4);
    })
    .catch(() => []);

  if (fields.length === 0) return null;

  return (
    <section className={SEKCJA}>
      <div className={KONTENER}>
        <NaglowekSekcji
          nadtytul="Boiska w okolicy"
          tytul="Boiska, na których się gra"
          prawo={(
            <Link href="/mapa?gry=0" className={LINK_SEKCJI}>
              Cała mapa boisk <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        />

        <ul className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {fields.map((f) => (
            <li key={f.id}>
              <Link
                href={`/boisko/${slugBoiska(f.name, f.id)}`}
                className={`${KARTA} flex items-center gap-3.5 p-3 transition-colors duration-200 hover:border-primary-500`}
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/5 text-xl">
                  {sportEmoji(f.sport[0] ?? 'inne')}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-white" title={f.name}>{f.name}</span>
                  {f.district && (
                    <span className="block truncate text-xs text-slate-400">{f.district}</span>
                  )}
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
