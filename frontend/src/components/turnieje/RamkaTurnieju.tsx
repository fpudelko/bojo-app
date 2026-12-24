'use client';

// STAŁA RAMKA TURNIEJU (2026-11-25, uwaga właściciela: „różne zakładki mają
// różną szerokość, a po wejściu w ustawienia zmienia się cały widok, gubię
// się, gdzie jestem i jak wrócić”). Jeden nagłówek na KAŻDYM ekranie
// turnieju: strona publiczna, panel, mecz i drużyna. Nazwa turnieju i jeden
// rząd zakładek zawsze w tym samym miejscu i tej samej szerokości; zarządzający
// dostaje w tym samym rzędzie „Prowadź” (dzień turnieju) i „Ustawienia”
// (do 2026-12-04 „Edytuj”)
// (przygotowanie), prowadzący mecze samo „Prowadź”.
//
// Uprawnienia ramka liczy sama (organizator, admin, `turniej_osoby`), żeby
// ekran meczu i drużyny nie musiały ich znać.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createPortal } from 'react-dom';
import { ChevronLeft } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useAdmin } from '@/lib/admin';
import { getMojaOsobe, uprawnieniaTurnieju } from '@/lib/turnieje';
import { ZAKLADKI_TURNIEJU, etykietaZakladkiTurnieju, type ZakladkaTurnieju } from '@/lib/turniejEtykiety';
import { TURNIEJ_WIECEJ } from '@/content/turniejWiecej';
import { useLinkPubliczny } from '@/lib/useLinkPubliczny';
import { sciezkaTurnieju, slowoTurnieju } from '@/lib/rodzajTurnieju';
import { usePoMontazu } from '@/lib/usePoMontazu';
import KodQr from '@/components/ui/KodQr';
import OknoKodowTurnieju from '@/components/turnieje/OknoKodowTurnieju';
import { kluczTurnieju, zPamieci } from '@/lib/turniejPamiec';
import type { Turniej, TurniejOsoba } from '@/types';

export type ZakladkaRamki = ZakladkaTurnieju | 'wiecej' | 'prowadz' | 'edytuj';

/** Szerokość ramki i treści na każdym ekranie turnieju: ta sama wszędzie. */
export const SZEROKOSC_TURNIEJU = 'max-w-2xl lg:max-w-6xl lg:px-6';
// „Prowadź” od `xl` szerzej (uwaga z próby Lubonia, 2026-12-04): przy trzech
// boiskach trzy mecze w toku stoją obok siebie, a przy 1440 px kolumna
// 1152 px zostawiała po bokach puste pasy. Reszta turnieju zostaje w węższej
// kolumnie, bo tekst w niej czyta się wygodniej.
export const SZEROKOSC_PROWADZENIA = 'max-w-2xl lg:max-w-6xl lg:px-6 xl:max-w-[100rem] xl:px-10';

export default function RamkaTurnieju({
  turniej, adres, aktywna, liczbaDruzyn, akcje, powrot, children, naglowek = false, przyklejona = true, szeroka = false,
}: {
  turniej: Turniej;
  /** Adres turnieju z nazwą albo uuid (linki publiczne). */
  adres: string;
  /** Zaznaczona zakładka; ekran meczu i drużyny zaznacza tę, z której się do nich wchodzi. */
  aktywna: ZakladkaRamki | null;
  liczbaDruzyn?: number;
  /** Przyciski po prawej od nazwy (udostępnij, tablica wyników…). */
  akcje?: ReactNode;
  /** Ścieżka powrotu nad treścią ekranu pod turniejem: „‹ Mecze”. */
  powrot?: { etykieta: string; href: string };
  /** Nazwa turnieju jako <h1>: strona turnieju i panel. Mecz i drużyna mają własny nagłówek. */
  naglowek?: boolean;
  /** Czy nagłówek jedzie za ekranem (sticky). Na meczu nie: miejsce na przyciski. */
  przyklejona?: boolean;
  /** Pasek pod zakładkami (np. podzakładki „Edytuj”). */
  children?: ReactNode;
  /** Szerzej od `xl`, razem z treścią „Prowadź” (`SZEROKOSC_PROWADZENIA`). */
  szeroka?: boolean;
}) {
  const szerokosc = szeroka ? SZEROKOSC_PROWADZENIA : SZEROKOSC_TURNIEJU;
  const { user } = useAuth();
  const jestAdmin = useAdmin();
  // Z pamięci (`lib/turniejPamiec.ts`): bez tego „Prowadź” i „Ustawienia”
  // doskakiwały do paska dopiero po zapytaniu, na każdym ekranie turnieju.
  const [osoba, setOsoba] = useState<TurniejOsoba | null>(
    () => (user ? zPamieci<TurniejOsoba | null>(kluczTurnieju.mojaOsoba(turniej.id, user.id)) ?? null : null),
  );
  useEffect(() => {
    if (!user) { setOsoba(null); return; }
    let aktualne = true;
    getMojaOsobe(turniej.id, user.id).then((o) => { if (aktualne) setOsoba(o); }, () => undefined);
    return () => { aktualne = false; };
  }, [turniej.id, user]);
  const u = uprawnieniaTurnieju(turniej, osoba, user?.id, jestAdmin);
  // KOD QR PRZY NAZWIE (2026-12-03, prośba właściciela): każdy, kto ma stronę
  // turnieju na ekranie, może ją pokazać komuś obok do zeskanowania. Link
  // liczy origin przeglądarki, więc miniatura powstaje dopiero po montażu
  // (inaczej HTML z serwera różniłby się od pierwszego renderu).
  const poMontazu = usePoMontazu();
  const [qrOtwarty, setQrOtwarty] = useState(false);
  // Since the audit of 2026-12-10 only for those running the tournament: a
  // guest from a link has nobody to show it to, and the code took a third of
  // the header. Everyone else finds it under "Udostępnij" (UdostepnijTurniej).
  const qrPrzyNazwie = u.mozeEdytowac || u.mozeProwadzic || u.mozeZarzadzacDruzynami;
  const publiczny = useLinkPubliczny(turniej, adres);
  const linkQr = poMontazu && qrPrzyNazwie && publiczny.gotowy ? publiczny.link : null;
  // Na telefonie rząd zakładek jest szerszy niż ekran: „Prowadź” i „Edytuj”
  // stoją za krawędzią. Aktywna zakładka zawsze wjeżdża w widok.
  const pasek = useRef<HTMLElement>(null);
  // „Więcej” (Bojo poza turniejem) tylko dla gościa i gracza: zarządzający
  // mają w tym miejscu „Prowadź” i „Edytuj”.
  const wiecej = !u.mozeProwadzic && !u.mozeEdytowac;
  const zakladekRazem = (turniej.bezWynikow ? 3 : 4) + (wiecej ? 1 : 0) + (u.mozeProwadzic ? 1 : 0) + (u.mozeEdytowac ? 1 : 0);
  useEffect(() => {
    const el = pasek.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (el && pasek.current) {
      pasek.current.scrollLeft = Math.max(0, el.offsetLeft - (pasek.current.clientWidth - el.offsetWidth) / 2);
    }
  }, [aktywna, zakladekRazem]);

  // ZAKŁADKI BEZ ROUNDTRIPU DO SERWERA (audyt 2026-12-05: 0,5–1 s na każde
  // kliknięcie). `Link` na ten sam adres z innym `?tab=` robił miękką
  // nawigację, a ta na trasie dynamicznej czeka na serwer (render
  // i `generateMetadata` z zapytaniem do bazy), choć wszystkie dane są już
  // w przeglądarce. Na samej stronie turnieju zmieniamy więc tylko adres:
  // Next od 14.1 słucha `history.pushState` i `useSearchParams` oddaje nową
  // zakładkę od razu. Z ekranu meczu, drużyny i panelu zakładka dalej jest
  // zwykłym linkiem, bo prowadzi na inną stronę.
  //
  // To samo w panelu (2026-12-07): „Prowadź” i „Ustawienia” to jedna strona
  // (`/panel`) z innym `?tab=`, więc przełączenie między nimi też nie potrzebuje
  // serwera. Między stroną turnieju a panelem zostaje zwykły link; ekran
  // wchodzi wtedy od razu z pamięci danych turnieju (`lib/turniejPamiec.ts`).
  const sciezka = usePathname();
  const naStronieTurnieju = /^\/(turnieje|ligi)\/[^/]+\/?$/.test(sciezka ?? '');
  const wPanelu = /^\/(turnieje|ligi)\/[^/]+\/panel\/?$/.test(sciezka ?? '');
  const przelaczBezSerwera = (e: React.MouseEvent<HTMLAnchorElement>, klucz: ZakladkaRamki, zarzad: boolean) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (zarzad ? !wPanelu : !naStronieTurnieju) return;
    e.preventDefault();
    const tab = klucz === 'edytuj' ? 'ustawienia' : klucz;
    window.history.pushState(null, '', `${window.location.pathname}?tab=${tab}`);
    if (zarzad) window.scrollTo({ top: 0 });
  };

  const panel = `${sciezkaTurnieju(turniej.id, turniej.format)}/panel`;
  const zakladki: { klucz: ZakladkaRamki; etykieta: string; href: string; zarzad?: boolean; panel?: boolean }[] = [
    // Turniej bez wyników (201) nie ma tabel, więc nie ma też ich zakładki.
    ...ZAKLADKI_TURNIEJU.filter((z) => !(turniej.bezWynikow && z === 'tabela')).map((z) => ({
      klucz: z as ZakladkaRamki,
      etykieta: etykietaZakladkiTurnieju(z, turniej.format, liczbaDruzyn),
      // „Drużyny” są jedne (2026-12-23): kto nimi zarządza, dostaje narzędzia.
      ...(z === 'druzyny' && u.mozeZarzadzacDruzynami
        ? { href: `${panel}?tab=druzyny`, panel: true }
        : { href: `${sciezkaTurnieju(adres, turniej.format)}?tab=${z}` }),
    })),
    ...(wiecej ? [{ klucz: 'wiecej' as const, etykieta: TURNIEJ_WIECEJ.etykietaZakladki, href: `${sciezkaTurnieju(adres, turniej.format)}?tab=wiecej` }] : []),
    ...(u.mozeProwadzic ? [{ klucz: 'prowadz' as const, etykieta: 'Prowadź', href: `${panel}?tab=prowadz`, zarzad: true }] : []),
    ...(u.mozeEdytowac ? [{ klucz: 'edytuj' as const, etykieta: 'Ustawienia', href: `${panel}?tab=ustawienia`, zarzad: true }] : []),
  ];

  return (
    <div className={`${przyklejona ? 'sticky top-0' : 'relative'} z-20 border-b border-slate-100 bg-canvas dark:border-slate-700`}>
      <div className={`mx-auto flex items-start gap-3 px-4 pb-1 pt-2.5 ${szerokosc}`}>
        {/* Up to three lines, never cut (audit 2026-12-10): the name is the
            one thing a guest knows from the invitation, and "XIV Mikołajkowy
            Turniej o Puchar…" was cut at two. A size smaller on the phone,
            so the whole header stays low. */}
        {(() => {
          const Tytul = naglowek ? 'h1' : 'p';
          return (
            <Tytul className="line-clamp-3 min-w-0 flex-1 font-display text-[23px] font-extrabold leading-[1.08] tracking-[-0.02em] text-white sm:text-3xl">
              <Link href={`${sciezkaTurnieju(adres, turniej.format)}?tab=info`}>{turniej.nazwa}</Link>
            </Tytul>
          );
        })()}
        {(akcje || linkQr) && (
          <div className="flex shrink-0 items-center gap-2">
            {akcje}
            {linkQr && (
              <button
                type="button"
                onClick={() => setQrOtwarty(true)}
                aria-label={`Pokaż kody QR ${slowoTurnieju(turniej.format).dopelniacz}`}
                className="flex shrink-0 flex-col items-center rounded-[12px] bg-[#ffffff] p-1 hover:opacity-90"
              >
                <KodQr tekst={linkQr} etykieta={`Kod QR do ${slowoTurnieju(turniej.format).dopelniacz}`} className="block h-11 w-11" />
                {/* Sam obrazek nie mówił, że da się go dotknąć ani po co. */}
                <span className="text-[10px] font-semibold leading-tight text-[#0f172a]" aria-hidden>Pokaż kod</span>
              </button>
            )}
          </div>
        )}
      </div>
      {/* Portal: the frame is sticky and was blurred until 2026-12-10 (the
          amber button showed through as a smear); keep the portal anyway,
          so a modal never ends up positioned against the frame. */}
      {qrOtwarty && linkQr && createPortal(
        <OknoKodowTurnieju
          turniej={turniej}
          adres={adres}
          userId={user?.id}
          zarzadzaDruzynami={u.mozeZarzadzacDruzynami}
          onZamknij={() => setQrOtwarty(false)}
        />,
        document.body,
      )}
      <div className="relative">
      {/* Cień przy prawej krawędzi: mówi, że za nią są jeszcze zakładki. */}
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-canvas to-transparent md:hidden" />
      <nav ref={pasek} aria-label={`Zakładki ${slowoTurnieju(turniej.format).dopelniacz}`} className={`relative mx-auto flex gap-1 overflow-x-auto px-4 pb-2 scrollbar-hide ${szerokosc}`}>
        {zakladki.map((z, i) => (
          <span key={z.klucz} className="flex shrink-0">
          {/* Zakładki zarządzania oddziela kreska: to inna rola, nie kolejna strona turnieju. */}
          {z.zarzad && !zakladki[i - 1]?.zarzad && <span aria-hidden className="mx-1.5 my-2.5 w-px bg-slate-200 dark:bg-slate-700" />}
          <Link
            href={z.href}
            onClick={(e) => przelaczBezSerwera(e, z.klucz, !!(z.zarzad || z.panel))}
            aria-current={aktywna === z.klucz ? 'page' : undefined}
            className={[
              'inline-flex min-h-[44px] shrink-0 items-center rounded-[12px] px-3.5 text-sm transition-colors',
              aktywna === z.klucz
                ? 'bg-primary-700 font-bold text-white'
                : 'font-semibold text-slate-200 hover:bg-slate-800',
            ].join(' ')}
          >
            {z.etykieta}
          </Link>
          </span>
        ))}
      </nav>
      </div>
      {children}
      {powrot && (
        <div className={`mx-auto px-4 pb-2 ${szerokosc}`}>
          <Link href={powrot.href} className="inline-flex min-h-[36px] items-center gap-0.5 text-sm font-medium text-slate-500 hover:text-ink">
            <ChevronLeft className="h-4 w-4" aria-hidden /> {powrot.etykieta}
          </Link>
        </div>
      )}
    </div>
  );
}
