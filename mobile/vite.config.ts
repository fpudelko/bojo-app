import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { ADRES_STRONY } from './src/stale';

const TU = fileURLToPath(new URL('.', import.meta.url));
const FRONT = resolve(TU, '../frontend');
const ZRODLA = resolve(FRONT, 'src');
const zFrontu = createRequire(resolve(FRONT, 'package.json'));

/** Website modules that have a native counterpart. The screens keep importing
 *  the original path and never learn they run inside the app. */
const PODMIANY: Record<string, string> = {
  'lib/supabase.ts': 'src/podmiany/supabase.ts',
  'lib/push.ts': 'src/podmiany/push.ts',
  'components/RejestracjaSW.tsx': 'src/podmiany/RejestracjaSW.tsx',
  'components/ZachetaInstalacji.tsx': 'src/podmiany/ZachetaInstalacji.tsx',
};

function ekranyZeStrony(): Plugin {
  const mapa = new Map(Object.entries(PODMIANY).map(([z, na]) => [resolve(ZRODLA, z), resolve(TU, na)]));
  return {
    name: 'bojo-ekrany-ze-strony',
    enforce: 'pre',
    async resolveId(zrodlo, skad, opcje) {
      if (!skad) return null;
      const r = await this.resolve(zrodlo, skad, { ...opcje, skipSelf: true });
      const na = r && mapa.get(r.id.split('?')[0]);
      // A substitute may still import the original it stands for.
      return na && na !== skad.split('?')[0] ? na : r;
    },
    transform(kod, id) {
      if (!id.startsWith(ZRODLA)) return null;
      // Share links are built from the current origin. In the app that is
      // `https://localhost`, so a link sent on WhatsApp would be dead.
      const nowy = kod
        .replaceAll('window.location.origin', JSON.stringify(ADRES_STRONY))
        // `cache()` exists only in React Server Components.
        .replace("import { cache } from 'react';", 'const cache = (f) => f;');
      return nowy === kod ? null : { code: nowy, map: null };
    },
  };
}

export default defineConfig(({ mode, command }) => {
  // An unset repository variable reaches CI as an empty string; it must not
  // override the value from `.env`.
  for (const n of Object.keys(process.env)) if (n.startsWith('NEXT_PUBLIC_') && !process.env[n]) delete process.env[n];
  const env = { ...loadEnv(mode, TU, 'NEXT_PUBLIC_'), ...process.env } as Record<string, string | undefined>;
  if (command === 'build' && !env.NEXT_PUBLIC_SUPABASE_URL) {
    throw new Error('Brak NEXT_PUBLIC_SUPABASE_URL. Skopiuj mobile/.env.example do mobile/.env.');
  }
  const publiczne = [
    'SUPABASE_URL', 'SUPABASE_ANON_KEY', 'MAPBOX_TOKEN', 'R2_PUBLIC_URL', 'FEATURE_RESERVATIONS',
    'VAPID_PUBLIC_KEY', 'VERCEL_GIT_COMMIT_SHA', 'WERSJA', 'PUSH_NATYWNY', 'APPLE_LOGOWANIE',
  ].map((n) => `NEXT_PUBLIC_${n}`);
  const define: Record<string, string> = {
    'process.env.NEXT_PUBLIC_SITE_URL': JSON.stringify(ADRES_STRONY),
    'process.env.BOJO_WARIANT': JSON.stringify(env.BOJO_WARIANT ?? ''),
    'process.env.VERCEL_ENV': JSON.stringify('production'),
  };
  for (const n of publiczne) define[`process.env.${n}`] = env[n] === undefined ? 'undefined' : JSON.stringify(env[n]);

  const nast = (p: string) => resolve(TU, 'src/next', p);
  return {
    root: TU,
    publicDir: resolve(TU, '.zasoby'),
    define,
    plugins: [ekranyZeStrony(), react()],
    resolve: {
      alias: [
        { find: /^@\//, replacement: `${ZRODLA}/` },
        { find: 'next/link', replacement: nast('link.tsx') },
        { find: 'next/navigation', replacement: nast('navigation.ts') },
        { find: 'next/dynamic', replacement: nast('dynamic.tsx') },
        { find: 'next/server', replacement: nast('server.ts') },
        // One copy of React and Supabase: the website's.
        ...['react', 'react-dom', '@supabase/supabase-js', 'next-themes', 'leaflet'].map((p) => ({
          find: new RegExp(`^${p}(?=$|/)`), replacement: resolve(FRONT, 'node_modules', p),
        })),
      ],
    },
    css: {
      postcss: {
        plugins: [zFrontu('tailwindcss')({ config: resolve(TU, 'tailwind.config.ts') }), zFrontu('autoprefixer')()],
      },
    },
    server: { fs: { allow: [resolve(TU, '..')] } },
    build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 1500 },
    test: { environment: 'jsdom', include: ['src/**/*.test.ts'] },
  };
});
