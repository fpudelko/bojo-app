/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Wersja aplikacji wstrzykiwana do paczki przy buildzie.
  //
  // PO CO: każde automatyczne zgłoszenie awarii (`lib/bledy.ts` → `/admin/bledy`)
  // niesie kolumnę `wersja`. Vercel wystawia skrót commita jako
  // `VERCEL_GIT_COMMIT_SHA`, ale BEZ przedrostka `NEXT_PUBLIC_`, więc do
  // przeglądarki nie trafiał i każdy błąd z produkcji był podpisany „dev".
  // W tygodniu, w którym wdrożeń jest kilka dziennie, to różnica między
  // „wiem, który deploy to zepsuł" a zgadywaniem.
  env: {
    NEXT_PUBLIC_WERSJA:
      process.env.NEXT_PUBLIC_WERSJA
      ?? process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7)
      ?? 'dev',
  },
  // Landingi lokalne mieszkały pod /graj/[sport]/[miasto] i siedzą w sitemapie
  // od 2026-08-19, więc przeprowadzka na krótszy adres musi zostawić po sobie
  // trwały ślad, nie 404.
  async redirects() {
    return [
      { source: '/graj/:sport/:miasto', destination: '/:sport/:miasto', permanent: true },
      // `/rejestracja` nigdy nie było trasą — zakładanie konta mieszka pod
      // `/logowanie?mode=rejestracja` (tam prowadzi „Dołącz" w nagłówku).
      // Ale to jest adres, który człowiek wpisuje z głowy i pod który linkuje
      // się z zewnątrz; audyt UX opisywał go jak istniejący ekran. Twarde 404
      // na najbardziej oczywistej nazwie dla rejestracji to strata użytkownika
      // na wejściu. `permanent: false` — gdyby rejestracja kiedyś dostała
      // własną stronę, przeglądarki nie mają tego zapamiętać na zawsze.
      { source: '/rejestracja', destination: '/logowanie?mode=rejestracja', permanent: false },
    ];
  },
  // Aplikacja mobilna (`mobile/`) ma ekrany w paczce, więc woła `/api/*` z innego
  // originu niż bojo.pl: Android z `https://localhost`, iPhone z `capacitor://localhost`.
  // Bez ciasteczek: tożsamość jedzie w nagłówku Authorization, jak na stronie.
  async headers() {
    return ['https://localhost', 'capacitor://localhost'].map((origin) => ({
      source: '/api/:path*',
      has: [{ type: 'header', key: 'origin', value: origin }],
      headers: [
        { key: 'Access-Control-Allow-Origin', value: origin },
        { key: 'Access-Control-Allow-Methods', value: 'GET, POST, OPTIONS' },
        { key: 'Access-Control-Allow-Headers', value: 'Authorization, Content-Type' },
        { key: 'Access-Control-Max-Age', value: '86400' },
        { key: 'Vary', value: 'Origin' },
      ],
    })).concat({
      // Minimum version of the app (`mobile/src/wersja.ts`), public and the same for everyone.
      source: '/aplikacja.json',
      headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }],
    });
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
      },
    ],
  },
};

export default nextConfig;
