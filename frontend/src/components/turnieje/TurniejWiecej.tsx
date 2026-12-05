import Link from 'next/link';
import HeroTelefon from '@/components/home/landing/hero/HeroTelefon';
import { TURNIEJ_WIECEJ } from '@/content/turniejWiecej';

/**
 * Zakładka „Więcej” na stronie turnieju (dla gościa i gracza; zarządzający
 * mają w tym miejscu „Prowadź” i „Ustawienia”).
 *
 * 2026-12-03, druga wersja (uwaga właściciela: „za bardzo jak strona
 * główna”): jasna karta jak reszta strony turnieju, dwa zdania, dwa małe
 * przyciski i pod nimi ta sama animacja tworzenia meczu co na stronie
 * głównej, w jasnym wariancie (`HeroTelefon jasny`).
 *
 * Telefon stoi poza `.ha-kolumna` strony głównej, więc `--ha-h` ustawiamy
 * sami: bez tej zmiennej `.ha-slot` od 768 px nie ma szerokości.
 */
export default function TurniejWiecej() {
  return (
    <section className="rounded-2xl border border-slate-100 bg-white px-5 py-6 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:px-8">
      <h2 className="font-display text-xl font-bold leading-tight text-ink sm:text-2xl">
        {TURNIEJ_WIECEJ.naglowek}
      </h2>
      <p className="mt-2 text-base text-slate-600 dark:text-slate-300">{TURNIEJ_WIECEJ.opis}</p>

      {/* Dwa przyciski zawsze w jednym wierszu: przy `flex-wrap` drugi spadał
          pod pierwszy na telefonie, zostawiając pustą dziurę obok. */}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:flex">
        <Link
          href={TURNIEJ_WIECEJ.zorganizuj.href}
          className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-primary-600 px-3 text-center leading-tight sm:px-4 text-sm font-semibold text-white hover:bg-primary-700"
        >
          {TURNIEJ_WIECEJ.zorganizuj.label}
        </Link>
        <Link
          href={TURNIEJ_WIECEJ.dolacz.href}
          className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 px-3 text-center leading-tight sm:px-4 text-sm font-semibold text-ink hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-700"
        >
          {TURNIEJ_WIECEJ.dolacz.label}
        </Link>
      </div>

      <div className="mt-6" style={{ ['--ha-h' as string]: '520px' }}>
        <HeroTelefon jasny className="mx-auto w-full" />
      </div>
    </section>
  );
}
