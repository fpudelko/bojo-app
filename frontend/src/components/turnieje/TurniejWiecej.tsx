import Link from 'next/link';
import TurniejTelefon from '@/components/turnieje/animacja/TurniejTelefon';
import { TURNIEJ_WIECEJ } from '@/content/turniejWiecej';

/**
 * Zakładka „Więcej” na stronie turnieju (dla gościa i gracza; zarządzający
 * mają w tym miejscu „Prowadź” i „Ustawienia”).
 *
 * Dwa zdania, dwa przyciski i pod nimi animacja turnieju z trzech perspektyw
 * (organizator, kapitan, zawodnik; od 2026-12-05, wcześniej animacja
 * tworzenia meczu ze strony głównej).
 *
 * Telefon stoi poza `.ha-kolumna` strony głównej, więc `--ha-h` ustawiamy
 * sami: bez tej zmiennej `.ha-slot` od 768 px nie ma szerokości.
 */
export default function TurniejWiecej() {
  return (
    <section className="rounded-[20px] border border-slate-700 bg-slate-800 px-5 py-6 sm:px-8">
      <h2 className="font-display text-xl font-bold leading-tight text-ink sm:text-2xl">
        {TURNIEJ_WIECEJ.naglowek}
      </h2>
      <p className="mt-2 text-base text-slate-200">{TURNIEJ_WIECEJ.opis}</p>

      <div className="mt-4 flex flex-wrap gap-2">
        <Link
          href={TURNIEJ_WIECEJ.zorganizuj.href}
          className="inline-flex min-h-[44px] items-center rounded-xl bg-accent-500 px-4 text-sm font-bold text-[#1a1205] hover:brightness-105"
        >
          {TURNIEJ_WIECEJ.zorganizuj.label}
        </Link>
        <Link
          href={TURNIEJ_WIECEJ.mecz.href}
          className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-600 px-4 text-sm font-semibold text-ink hover:bg-slate-700"
        >
          {TURNIEJ_WIECEJ.mecz.label}
        </Link>
      </div>

      <div className="mt-6" style={{ ['--ha-h' as string]: '520px' }}>
        <TurniejTelefon className="mx-auto w-full" />
      </div>
    </section>
  );
}
