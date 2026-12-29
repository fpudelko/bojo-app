'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useEffect, useRef, useCallback } from 'react';
import { Plus, LogOut, User, Settings } from 'lucide-react';
import { clsx } from 'clsx';
import { useAuth, displayName, avatarUrl } from '@/lib/auth';
import { useAdmin } from '@/lib/admin';
import { ustawOknoAsystenta } from '@/lib/asystent/okno';
import { hasManagedVenue } from '@/lib/api';
import { ADMIN_LINKS } from '@/lib/adminLinks';
import { LogoIcon } from '@/components/Logo';
import NotificationBell from './NotificationBell';
import PrzyciskRozmow from './PrzyciskRozmow';
import PrzyciskAsystenta from '@/components/asystent/PrzyciskAsystenta';
import { SHOW_TURNIEJE } from '@/lib/features';
import BanerTurniejuNaZywo from '@/components/turnieje/BanerTurniejuNaZywo';

// ONE MENU, THE SAME AS THE PHONE'S BOTTOM BAR (owner's call, 2026-12-08).
// The desktop bar used to split into "Znajdź mecz / Mapa boisk" on the left
// and "Mecze / Turnieje / Ekipy" on the right: two names for the same
// places, and a player switching devices had to learn a second map.
// This list is for a signed-in player; a visitor gets MENU_GOSCIA on both
// devices (Mecze / Turnieje / Boiska).
type PozycjaMenu = { href: string; label: string; aktywne: readonly string[]; dlaZalogowanych?: boolean };
const NAV_LINKS: readonly PozycjaMenu[] = [
  { href: '/moje-gry', label: 'Mecze', aktywne: ['/moje-gry'], dlaZalogowanych: true },
  { href: '/mapa?gry=1', label: 'Szukaj', aktywne: ['/mapa', '/wydarzenia', '/szukaj'] },
  ...(SHOW_TURNIEJE ? [{ href: '/turnieje', label: 'Turnieje', aktywne: ['/turnieje'] }] : []),
  { href: '/grupy', label: 'Ekipy', aktywne: ['/grupy'], dlaZalogowanych: true },
];

// Guest phone bar (audit 2026-12-10): one word per place. "Szukaj" and
// "Boiska" are the two modes of the same search screen. Until 2026-12-21 the
// first one said "Mecze", which for a signed-in player is "my matches"
// (`/moje-gry`): the same word meant two places depending on login
// (Lovable review 21.12, desktop). Now both menus say "Szukaj" for search.
const MENU_GOSCIA: readonly PozycjaMenu[] = [
  { href: '/mapa?gry=1', label: 'Szukaj', aktywne: ['/wydarzenia', '/szukaj'] },
  ...(SHOW_TURNIEJE ? [{ href: '/turnieje', label: 'Turnieje', aktywne: ['/turnieje'] }] : []),
  { href: '/mapa?gry=0', label: 'Boiska', aktywne: ['/boiska', '/boisko'] },
];

function czyAktywne(pathname: string, pozycja: PozycjaMenu): boolean {
  if (pathname === '/wydarzenia/nowe') return false;
  return pozycja.aktywne.some((p) => pathname === p || pathname.startsWith(p + '/'));
}

interface HeaderProps {
  /** Przezroczysty pasek nad hero landingu, dopóki nie zescrollujesz i nikt nie jest zalogowany.
   *  Domyślnie false — bez tego propa zachowanie identyczne jak dziś na wszystkich stronach. */
  transparentOverHero?: boolean;
  /** Zalogowany na telefonie widzi zamiast tego własny wiersz strony
   *  (MobileIdentityRow) — patrz /, /wydarzenia, /mapa. Wylogowanych i desktop
   *  nie dotyczy nigdy: pasek chowa się wyłącznie na mobile i wyłącznie dla
   *  zalogowanych, żeby nie dublować dzwonka/awatara, które strona już
   *  pokazuje we własnej treści. */
  hideMobileBarForUser?: boolean;
  /** Baner „Turnieje dziś” (2026-11-28): strona główna i „Mecze”. Od
   *  2026-12-05 stoi NAD nagłówkiem, w przepływie strony, i odjeżdża przy
   *  przewijaniu; przyklejony był za wysoki (ćwierć ekranu telefonu). */
  banerTurnieju?: boolean;
}

const KLASA_NOWEGO = 'inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-2 rounded-xl text-sm font-bold bg-accent-500 text-[#1a1205] shadow-sm hover:bg-accent-400 active:scale-[0.97] transition-all';

/** Czy konto zarządza obiektem — wspólne dla kolejnych montaży nagłówka. */
let obiektKonta: { userId: string; ma: boolean } | null = null;

export default function Header({
  transparentOverHero = false, hideMobileBarForUser = false, banerTurnieju = false,
}: HeaderProps = {}) {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const { user, loading, signOut } = useAuth();
  const isAdmin = useAdmin();
  const userAvatar = avatarUrl(user);
  const [hasVenue, setHasVenue] = useState(() => !!user && obiektKonta?.userId === user.id && obiektKonta.ma);

  // Send users back to where they were after logging in.
  const loginHref = pathname && pathname !== '/'
    ? `/logowanie?next=${encodeURIComponent(pathname)}`
    : '/logowanie';


  // Transparent-over-hero look: no background/border/shadow, white logo and
  // icons, until the visitor scrolls or turns out to be logged in. Position
  // stays `fixed` for the whole time transparentOverHero is on (not just
  // during the overlay phase) — switching to `sticky` on scroll would make
  // the header start occupying flow height again and shove hero content down
  // by another 64px on top of the pt-16 it already reserves, causing a jump
  // right at the scroll threshold. Staying fixed keeps that offset constant.
  const overlay = transparentOverHero && !scrolled && !user;

  // DIRECTION A, 1:1 WITH THE MOCKUPS (owner's call, 2026-12-04): a signed-in
  // player on a phone sees no site bar at all; each screen opens with its own
  // big title (`TytulEkranu`) or a back row. The logo stays on the landing,
  // login and the desktop top nav. `hideMobileBarForUser` is now implied for
  // every page and kept only for call-site compatibility.
  void hideMobileBarForUser;
  const suppressMobileBar = !loading && !!user;

  useEffect(() => {
    if (!user) { setHasVenue(false); return; }
    // Raz na konto, nie przy każdym ekranie: nagłówek montuje się na nowo
    // przy każdym przejściu, a zarządzanie obiektem nie zmienia się w trakcie
    // wizyty (2026-12-07).
    if (obiektKonta?.userId === user.id) { setHasVenue(obiektKonta.ma); return; }
    hasManagedVenue(user.id).then((ma) => { obiektKonta = { userId: user.id, ma }; setHasVenue(ma); }).catch(() => {});
  }, [user]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Baner turniejów stoi nad nagłówkiem w przepływie strony. Nagłówek
  // `sticky` sam przykleja się pod nim; nagłówek `fixed` (nad hero landingu)
  // trzeba odsunąć o tę część banera, która jest jeszcze na ekranie.
  const [wysBanera, setWysBanera] = useState(0);
  const zglosWysBanera = useCallback((px: number) => setWysBanera(px), []);
  const [odsuniecie, setOdsuniecie] = useState(0);
  useEffect(() => {
    if (!transparentOverHero || !wysBanera) { setOdsuniecie(0); return; }
    const licz = () => setOdsuniecie(Math.max(0, wysBanera - window.scrollY));
    licz();
    window.addEventListener('scroll', licz, { passive: true });
    return () => window.removeEventListener('scroll', licz);
  }, [transparentOverHero, wysBanera]);

  return (
    <>
      {banerTurnieju && <BanerTurniejuNaZywo onWysokosc={zglosWysBanera} />}
      {/* ── Header bar — fixed+transparent over hero on the landing page, sticky+solid everywhere else ── */}
      <header className={clsx(
        'top-0 z-[1010] transition-[background-color,box-shadow,border-color] duration-200',
        transparentOverHero ? 'fixed w-full' : 'sticky',
        overlay
          ? 'bg-transparent border-b border-transparent'
          : 'bg-white/90 dark:bg-[#061d12]/95 backdrop-blur-md supports-[backdrop-filter]:bg-white/80 dark:supports-[backdrop-filter]:bg-[#061d12]/88 border-b border-slate-200/70 dark:border-white/[0.07]',
        scrolled && !overlay && 'shadow-[0_2px_16px_0_rgba(0,0,0,0.08)]',
        suppressMobileBar && 'hidden md:block',
      )} style={odsuniecie ? { top: odsuniecie } : undefined}>
        <div className="max-w-6xl mx-auto px-4">
          {/* Zalogowany na mobile dostaje niższy pasek (h-12) bez logo — dolna
              nawigacja pokrywa te same skróty, a logo + hamburger tylko
              dublowały to, co już jest w BottomNav. Desktop bez zmian. */}
          <div className={clsx('flex items-center justify-between', !loading && user ? 'h-12 md:h-16' : 'h-16')}>
            <Link
              href="/"
              aria-label="Strona główna Bojo"
              className={clsx('hover:opacity-90 transition-opacity', !loading && user && 'hidden md:block')}
            >
              {/* The "b" mark everywhere (phone screen titles, desktop, icon):
                  one sign to recognise, decided 2026-12-05. */}
              {/* The guest caption (1B, 2026-12-06) took two lines on a phone;
                  since the audit of 2026-12-10 the guest gets a menu instead. */}
              <LogoIcon size={40} className="rounded-[10px]" />
            </Link>
            {/* Kompaktowy wordmark dla stron, które zostawiają pasek Header na
                mobile (nie ma tam MobileIdentityRow) — ten sam pusty slot, zero
                dodatkowej wysokości. */}
            {!loading && user && (
              <Link
                href="/"
                className="md:hidden"
                aria-label="Strona główna Bojo"
              >
                <LogoIcon size={32} className="rounded-[8px]" />
              </Link>
            )}

            <nav className="hidden md:flex items-center gap-1" aria-label="Nawigacja główna">
              {/* A guest gets the same three words as on the phone (owner's call,
                  2026-12-18): the desktop bar used to say "Szukaj / Turnieje"
                  and had no way to the venue catalogue at all. */}
              {(!loading && user ? NAV_LINKS : MENU_GOSCIA).map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className={clsx(
                    'inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors',
                    overlay
                      ? 'text-white/85 hover:text-white hover:bg-white/10'
                      : (czyAktywne(pathname, link)
                        ? 'bg-primary-50 dark:bg-primary-950/50 text-primary-700 dark:text-primary-400'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.06]'),
                  )}
                >
                  {link.label}
                </Link>
              ))}
            </nav>

            <div className="hidden md:flex items-center gap-3">
              {!loading && user && (
                <>
                  {isAdmin && hasVenue && (
                    <Link
                      href="/obiekt"
                      className={clsx(
                        'px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors',
                        pathname === '/obiekt' || pathname.startsWith('/obiekt/')
                          ? 'bg-primary-50 text-primary-700'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100',
                      )}
                    >
                      Moje obiekty
                    </Link>
                  )}
                  {isAdmin && <AdminMenu pathname={pathname} />}
                  <PrzyciskAsystenta />
                  <NotificationBell />
                  {SHOW_TURNIEJE && <PrzyciskRozmow />}
                  {isAdmin ? (
                    <button type="button" onClick={() => ustawOknoAsystenta(true, 'nowy')} aria-label="Nowy mecz albo turniej" data-nowy-z-asystentem className={KLASA_NOWEGO}>
                      <Plus className="w-4 h-4" /> Nowy
                    </button>
                  ) : (
                    <Link href="/wydarzenia/nowe" className={KLASA_NOWEGO}>
                      <Plus className="w-4 h-4" /> Nowy mecz
                    </Link>
                  )}
                  <Link
                    href="/profil"
                    className="text-sm text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 max-w-[140px] truncate flex items-center gap-1.5 transition-colors"
                    title="Edytuj profil"
                  >
                    {userAvatar
                      ? <img src={userAvatar} alt="" className="w-5 h-5 rounded-full object-cover shrink-0" />
                      : <User className="w-3.5 h-3.5 shrink-0 text-slate-400" />}
                    {displayName(user)}
                  </Link>
                  <button
                    onClick={() => signOut()}
                    className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                    aria-label="Wyloguj"
                    title="Wyloguj"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </>
              )}
              {!loading && !user && (
                <>
                  {/* One entry, as on the mockup: "Zaloguj się". Creating an
                      account is one tap away on that screen ("Załóż je"). */}
                  <Link
                    href={loginHref}
                    className="inline-flex min-h-[44px] items-center rounded-[12px] bg-white/10 px-5 text-[15px] font-semibold text-white transition-colors hover:bg-white/15"
                  >
                    Zaloguj się
                  </Link>
                </>
              )}
            </div>

            {/* Klaster mobilny — bez hamburgera w obu stanach.

                Zalogowany: dzwonek + awatar. Wszystko, co było w arkuszu
                (Moje mecze, Grupy, profil, motyw, admin, Wyloguj), jest już
                w dolnej nawigacji albo na /profil.

                Dzwonek siedzi tu, a nie w dolnej nawigacji, bo tam wszystkie
                pięć miejsc jest zajętych, a powiadomienia mają być widoczne na
                KAŻDYM ekranie — nagłówek jest jedynym elementem obecnym wszędzie.

                Wylogowany: menu + „Zaloguj” (od 2026-12-04, wcześniej „Dołącz” i ikona). Pasek jest tu
                marketingowy, nie nawigacyjny — do /wydarzenia i /wydarzenia/nowe
                prowadzą CTA w treści landingu, klikalny krok „Stwórz mecz”,
                pływający przycisk + oraz linki w stopce. */}
            <div className="ml-auto flex items-center gap-1 md:hidden">
              {!loading && !user && (
                <>
                  {/* Audit 2026-12-10: a guest on a phone had no way to the
                      tournaments or matches except the footer. Three plain
                      words, the same places as the desktop bar. */}
                  <nav aria-label="Menu" className="mr-1 flex items-center">
                    {MENU_GOSCIA.map((m) => (
                      <Link
                        key={m.href}
                        href={m.href}
                        className={clsx(
                          // Audit E7: at 360 px the bar overflowed and cut off "Zaloguj się";
                          // tighter spacing below 400 px keeps it on screen.
                          'px-1.5 py-2 text-[13px] font-semibold transition-colors min-[400px]:px-2 min-[400px]:text-[14px]',
                          overlay
                            ? 'text-white/85 hover:text-white'
                            : czyAktywne(pathname, m)
                              ? 'text-primary-700 dark:text-primary-400'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white',
                        )}
                      >
                        {m.label}
                      </Link>
                    ))}
                  </nav>
                  <Link
                    href={loginHref}
                    className="inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap rounded-[12px] bg-white/10 px-3 text-sm min-[400px]:px-4 font-semibold text-white transition-colors hover:bg-white/15"
                  >
                    {/* Short form on phones only: "Zaloguj się" ran off a 320 px
                        screen (owner, 2026-12-28). */}
                    Zaloguj
                  </Link>
                </>
              )}
              {!loading && user && !suppressMobileBar && (
                <>
                  <PrzyciskAsystenta />
                  <NotificationBell />
                  {SHOW_TURNIEJE && <PrzyciskRozmow />}
                  <Link href="/profil" aria-label="Twój profil" className="shrink-0">
                    {userAvatar ? (
                      <img src={userAvatar} alt="" className="h-8 w-8 rounded-full object-cover" />
                    ) : (
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-50 text-xs font-bold text-primary-700">
                        {displayName(user).charAt(0).toUpperCase()}
                      </span>
                    )}
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </header>
    </>
  );
}

/** Admin tools tucked behind a small gear menu so they don't clutter the
 *  main nav (and admins see the same bar a normal user does). */
function AdminMenu({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const active = pathname.startsWith('/admin');

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className={clsx(
          'flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-sm font-medium transition-colors',
          active ? 'bg-primary-50 dark:bg-primary-950/50 text-primary-700 dark:text-primary-400' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.06]',
        )}
        aria-label="Narzędzia administratora"
        aria-expanded={open}
        title="Admin"
      >
        <Settings className="w-4 h-4" />
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0b2a1a] py-1.5 shadow-card-hover dark:shadow-[0_12px_40px_-8px_rgba(0,0,0,0.6)] z-[1020]">
          <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Admin</p>
          {ADMIN_LINKS.map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setOpen(false)}
              className={clsx(
                'flex items-center gap-2.5 px-3 py-2 text-sm transition-colors',
                pathname.startsWith(href) ? 'text-primary-700 dark:text-primary-400 bg-primary-50 dark:bg-primary-950/40' : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.05]',
              )}
            >
              <Icon className="w-4 h-4 text-slate-400" /> {label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
