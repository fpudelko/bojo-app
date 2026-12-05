import Link from 'next/link';
import { clsx } from 'clsx';
import { Zap, ListChecks, UsersRound, Wallet, MapPin, CalendarCheck, ArrowRight, type LucideIcon } from 'lucide-react';
import { LANDING_CTA, LANDING_VALUES } from './content';
import WczesnyEtapBadge from './WczesnyEtapBadge';
import NaglowekSekcji, { KARTA, KONTENER, SEKCJA } from './NaglowekSekcji';

const ICONS: Record<string, LucideIcon> = { Zap, ListChecks, UsersRound, Wallet, MapPin, CalendarCheck };

export default function LandingValues() {
  return (
    <section className={SEKCJA}>
      <div className={KONTENER}>
        <NaglowekSekcji nadtytul="Co dostajesz" tytul="Wszystko, czego trzeba do zorganizowania meczu" />

        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {LANDING_VALUES.map((v) => {
            const Icon = ICONS[v.icon];
            // Wyciszenie zamiast wyszarzenia do nieczytelności: kafelek ma dalej
            // sprzedawać funkcję, tylko bez obietnicy pełnej gotowości.
            const wczesny = 'wczesnyEtap' in v && v.wczesnyEtap;
            return (
              <div key={v.title} className={clsx(KARTA, 'p-6', wczesny && 'opacity-80')}>
                <div className={clsx(
                  'flex h-11 w-11 items-center justify-center rounded-xl',
                  wczesny ? 'bg-white/5 text-slate-400' : 'bg-primary-700 text-white',
                )}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-4 font-display text-xl font-bold tracking-tight text-white">{v.title}</h3>
                {wczesny && <WczesnyEtapBadge />}
                <p className="mt-2 text-[15px] leading-relaxed text-slate-200">{v.body}</p>
              </div>
            );
          })}

          {/* The closing tile speaks with the one action colour of the page
              (amber), on the same card, not on a third shade of green. */}
          <div className={clsx(KARTA, 'flex flex-col justify-between border-accent-500/40 p-6')}>
            <p className="font-display text-xl font-bold tracking-tight text-white">
              Wrzuć swój pierwszy mecz
            </p>
            <Link
              href={LANDING_CTA.primary.href}
              className="mt-4 flex min-h-[48px] items-center justify-center gap-2 rounded-[12px] bg-accent-500 px-4 text-[15px] font-bold text-[#1a1205] transition-colors hover:bg-accent-400"
            >
              {LANDING_CTA.primary.label} <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
