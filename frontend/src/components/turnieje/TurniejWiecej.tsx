import Link from 'next/link';
import TurniejTelefon from '@/components/turnieje/animacja/TurniejTelefon';
import { TURNIEJ_WIECEJ, naglowekTurniejWiecej } from '@/content/turniejWiecej';
import type { OkresTurnieju } from '@/lib/rodzajTurnieju';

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
export default function TurniejWiecej({ okres }: { okres?: OkresTurnieju | null } = {}) {
  return (
    <section className="rounded-[20px] border border-slate-700 bg-slate-800 px-5 py-6 sm:px-8">
      <h2 className="font-display text-xl font-bold leading-tight text-ink sm:text-2xl">
        {naglowekTurniejWiecej(okres)}
      </h2>
      <p className="mt-2 text-base text-slate-200">{TURNIEJ_WIECEJ.opis}</p>

      {/* Dwa przyciski zawsze w jednym wierszu: przy `flex-wrap` drugi spadał
          pod pierwszy na telefonie, zostawiając pustą dziurę obok. */}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:flex">
        <Link
          href={TURNIEJ_WIECEJ.zorganizuj.href}
          className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-accent-500 px-3 text-center text-sm font-bold leading-tight text-[#1a1205] hover:brightness-105 sm:px-4"
        >
          {TURNIEJ_WIECEJ.zorganizuj.label}
        </Link>
        <Link
          href={TURNIEJ_WIECEJ.mecz.href}
          className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-600 px-3 text-center text-sm font-semibold leading-tight text-ink hover:bg-slate-700 sm:px-4"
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
