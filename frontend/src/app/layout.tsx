import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import { ThemeProvider } from 'next-themes';
import './globals.css';
import { AuthProvider } from '@/lib/auth';
import { ToastProvider } from '@/lib/toast';
import AsystentGate from '@/components/asystent/AsystentGate';
import CookieBanner from '@/components/CookieBanner';
import LicznikOdslon from '@/components/LicznikOdslon';
import BottomNavGate from '@/components/layout/BottomNavGate';
import PostSignupRoleModal from '@/components/onboarding/PostSignupRoleModal';
import RejestracjaSW from '@/components/RejestracjaSW';
import PrzechwytywanieBledow from '@/components/PrzechwytywanieBledow';
import ZachetaInstalacji from '@/components/ZachetaInstalacji';
import { BottomNavVisibilityProvider } from '@/lib/bottomNavVisibility';
import { SledzenieHistorii } from '@/lib/historia';
import { siteJsonLd } from '@/lib/structuredData';
import { WERSJA_IKON } from './manifest';
import {
  TYTUL_DOMYSLNY, OPIS_DOMYSLNY, HASLO_PODGLADU,
} from '@/content/metaWyszukiwarki';

// FONTY Z REPO, NIE Z GOOGLE (2026-11-25). `next/font/google` pobiera je przy
// KAŻDYM buildzie, a ten pobór wywracał build w CI („An error occurred in
// `next/font`: Cannot read properties of null (reading '1')”) cztery razy
// w jednym tygodniu, za każdym razem na zupełnie innej zmianie. Pliki woff2
// (Inter 100..900, Bricolage Grotesque 600..800, oba krojami zmiennymi) leżą
// w `public/fonts/`, a `@font-face` z `unicode-range` w `globals.css`: polskie
// znaki w osobnym pliku latin-ext, jak serwował Google. Wagi Bricolage: patrz
// historia tego pliku, 600 zostaje, bo krój jest zmienny i nic nie kosztuje.

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#061d12',
  // BEZ TEGO `env(safe-area-inset-*)` ZWRACA ZERO — a repo liczy na te wartości
  // w kilku miejscach (dolna nawigacja, `--bottom-nav-h`, karty na mapie).
  // W karcie przeglądarki nie było tego widać, bo miejsce na pasek gestów
  // rezerwował sam Safari. Po instalacji jako apka paska przeglądarki nie ma
  // i nikt tego miejsca nie pilnuje: pasek „Znajdź grę / Mapa / Nowy…" wjeżdżał
  // pod kreskę gestów iOS, a podpis „Nowy" był przez nią przecięty.
  viewportFit: 'cover',
  // KLAWIATURA MA ZAKRYWAĆ STRONĘ, NIE PRZESTAWIAĆ JEJ. `resizes-visual`
  // kurczy wyłącznie WIDOCZNE okno; layout zostaje taki, jaki był, więc
  // `position: fixed` (dolna nawigacja) siedzi dalej przy dole ekranu, czyli
  // POD klawiaturą — i klawiatura go zasłania, zamiast wypychać do góry.
  //
  // Stało tu `resizes-content`, czyli odwrotność: kurczyło LAYOUT. Po pierwsze
  // wypychało pasek nawigacji nad klawiaturę (zgłoszone ze zrzutem). Po drugie
  // zabierało możliwość PISANIA w całej aplikacji: przeliczenie `svh`/`dvh`
  // przestawia stronę pod palcem, pole ze skupieniem wyjeżdża z widoku,
  // przeglądarka chowa klawiaturę, layout wraca do pełnej wysokości i cykl
  // startuje od nowa („nie wyświetla klawiatury ani przy pisaniu, ani przy
  // wyszukiwaniu").
  //
  // WARTOŚĆ JEST PODANA JAWNIE, mimo że tak brzmi kierunek standardu: Chrome
  // na Androidzie nadal domyślnie kurczy layout, co widać było na zrzucie po
  // samym usunięciu tego klucza. iOS zachowuje się jak `resizes-visual` bez
  // względu na ten klucz, więc jawna wartość ustawia oba systemy na jedną,
  // sprawdzoną ścieżkę: wysokość ekranu czatu mierzy `useOknoCzatu`
  // (`lib/oknoCzatu.ts`) z `visualViewport`.
  interactiveWidget: 'resizes-visual',
};

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://bojo.pl';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // NOTE: no `alternates.canonical` here on purpose — the layout's metadata is
  // inherited by every page that doesn't define its own, so a canonical set
  // here would stamp "/" onto /logowanie, /gracz/[id] and every other page,
  // telling crawlers they are duplicates of the home page. Canonicals live on
  // the individual public pages instead.
  // Tytuł i opis żyją w `content/metaWyszukiwarki.ts` — tam też stoi pomiar
  // z Search Console, z którego wynika, dlaczego brzmią tak, a nie jak hasło.
  title: {
    default: TYTUL_DOMYSLNY,
    template: '%s | Bojo',
  },
  description: OPIS_DOMYSLNY,
  // `keywords` USUNIĘTE 2026-09-01. Google ignoruje ten znacznik od 2009 roku,
  // więc nie kosztował pozycji — ale był w tym repo dosłowną listą słów
  // kluczowych w <head> KAŻDEJ strony, czyli dokładnie tym, czego zakazuje
  // własna zasada projektu (AGENTS.md, „Nie dopisuj list słów kluczowych";
  // docs/seo-geo-strategia.md 5e — keyword stuffing wypada najsłabiej ze
  // wszystkich metod GEO, Aggarwal i in., KDD 2024). Reguła, od której trzyma
  // się wyjątek „bo to już było", przestaje być regułą.
  authors: [{ name: 'Bojo' }],
  // Bez `images` w obu blokach niżej — DŁUG D17 (docs/seo-geo-strategia.md):
  // konwencja plikowa `app/opengraph-image.tsx` generuje obrazek per trasa
  // (i podpina go pod `og:image` ORAZ `twitter:image` automatycznie) i ma
  // pierwszeństwo przed tym polem na tym samym segmencie, więc jawny obrazek
  // tutaj był martwy — nigdy nie trafiał do znaczników żadnej strony, które
  // nie mają WŁASNEGO `opengraph-image.tsx` (a te, co mają — `/wydarzenia/[id]`
  // — i tak by go nadpisały). Jeden generator obrazka zamiast dwóch źródeł,
  // z których jedno nigdy się nie renderuje.
  // Podgląd linku (czat, media) i nazwa pod ikoną PWA (app/manifest.ts) ZOSTAJĄ przy
  // haśle „zbierz ekipę, zagraj dziś" — świadomie, nie przez przeoczenie. Te trzy
  // powierzchnie odpowiadają na różne pytania: w wyniku wyszukiwania odbiorca pyta
  // „co to w ogóle jest", przy podglądzie linku i przy ikonie na ekranie telefonu
  // już to wie, bo dostał link od organizatora albo sam zainstalował aplikację.
  // Rozdzielenie jest celem; nie ujednolicaj ich „dla spójności".
  openGraph: {
    title: HASLO_PODGLADU,
    description: 'Znajdź boisko, zbierz skład i zagraj, w całej Polsce. Bez szukania po grupach na Facebooku.',
    locale: 'pl_PL',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: HASLO_PODGLADU,
    description: 'Znajdź boisko, zbierz skład i zagraj, w całej Polsce. Bez szukania po grupach na Facebooku.',
  },
  // Favicon SVG jest wklejony jako data-URI w <head> niżej. Tutaj dokładamy
  // wyłącznie `apple-touch-icon`, bo iOS IGNORUJE ikony z manifestu i czyta
  // tylko ten odnośnik — bez niego na ekranie głównym iPhone'a ląduje zrzut
  // strony zamiast logo. Wygenerowany z tego samego SVG przez
  // `scripts/generuj-ikony.mjs`.
  icons: {
    apple: [{ url: `/ikony/apple-touch-icon.png?v=${WERSJA_IKON}`, sizes: '180x180', type: 'image/png' }],
  },
  // Pasek stanu na iOS w trybie standalone. `default` daje ciemny tekst na
  // jasnym tle — czytelne przy naszym jasnym interfejsie.
  appleWebApp: {
    capable: true,
    title: 'Bojo',
    statusBarStyle: 'black',
  },
};

// Site identity as structured data, emitted once so crawlers and language
// models don't have to infer it from page copy.
const SITE_JSON_LD = siteJsonLd(SITE_URL);

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pl" className="dark" suppressHydrationWarning>
      <head>
        {/* Podzbiór latin od razu: bez niego tekst renderował się systemowym
            krojem i przeskakiwał, gdy font dojechał. latin-ext (ą, ę, ł…)
            dociąga przeglądarka sama, gdy trafi na polski znak. */}
        <link rel="preload" href="/fonts/inter-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/bricolage-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(SITE_JSON_LD) }}
        />
        {/* SVG favicon — inlined so it works without a file server */}
        <link
          rel="icon"
          type="image/svg+xml"
          href="data:image/svg+xml,%3Csvg viewBox='0 0 110 110' xmlns='http://www.w3.org/2000/svg'%3E%3Crect width='110' height='110' rx='26' fill='%2315663E'/%3E%3Cg stroke='%231E7A4B' stroke-width='3' fill='none'%3E%3Cline x1='0' y1='55' x2='110' y2='55'/%3E%3Ccircle cx='57' cy='55' r='31'/%3E%3C/g%3E%3Cpath d='M40 33 L40 77 L62 77 Q74 77 74 65.5 Q74 56 64 54.5 Q72 52.5 72 43.5 Q72 33 60 33 Z' fill='%23ffffff'/%3E%3Ccircle cx='57' cy='46.5' r='4.5' fill='%2315663E'/%3E%3Ccircle cx='58' cy='63.5' r='4.5' fill='%2315663E'/%3E%3C/svg%3E"
        />
      </head>
      <body className="min-h-screen bg-canvas font-sans antialiased text-ink">
        <ThemeProvider attribute="class" forcedTheme="dark" defaultTheme="dark" enableSystem={false} disableTransitionOnChange>
          <AuthProvider>
            <ToastProvider>
              <BottomNavVisibilityProvider>
                {/* Liczy przejścia między ekranami, żeby „wstecz" na ekranach
                    szczegółowych mogło wrócić do POPRZEDNIEGO ekranu zamiast na
                    sztywno wpisanego rodzica (patrz lib/historia.tsx). */}
                <SledzenieHistorii />
                {children}
                <BottomNavGate />
                <CookieBanner />
                <AsystentGate />
                <PostSignupRoleModal />
                <RejestracjaSW />
                <ZachetaInstalacji />
                <PrzechwytywanieBledow />
                {/* Liczy wejścia na strony (migracja 214). Suspense, bo czyta
                    `?tab=` przez useSearchParams(), a bez niego build produkcyjny
                    wywraca się na trasach prerenderowanych. */}
                <Suspense fallback={null}>
                  <LicznikOdslon />
                </Suspense>
              </BottomNavVisibilityProvider>
            </ToastProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
