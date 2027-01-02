// Turns the freshly built project into "Bojo Test": a second app next to the
// real one that fetches the newest screens at every start, so changes in the
// code show up without installing anything again. CI only, edits files in place.
//   BOJO_WARIANT=test npm run build && npx cap sync && node scripts/wariant-test.mjs
//
// The page itself stays local (`capacitor://localhost`), only its scripts and
// styles come from the net. That keeps addresses, the session, the native
// plugins and `/api` working exactly as in the real app.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const EKRANY = 'https://fpudelko.github.io/bojo-app/';
const TU = fileURLToPath(new URL('..', import.meta.url));

/** `index.html` that starts the newest build, or the packaged one when offline. */
export function zLadowaczem(html) {
  const ZNACZNIK = /\s*<(?:script type="module"[^>]*><\/script>|link rel="(?:stylesheet|modulepreload)"[^>]*>)/g;
  const lokalne = (html.match(ZNACZNIK) ?? []).join('').trim();
  if (!lokalne) throw new Error('index.html bez skryptu aplikacji');
  const kod = `
      addEventListener('vite:preloadError', () => location.reload());
      (async () => {
        const skad = ${JSON.stringify(EKRANY)};
        let html = ${JSON.stringify(lokalne).replaceAll('</', '<\\/')};
        try {
          const r = await fetch(skad + 'index.html?' + Date.now(), { cache: 'no-store', signal: AbortSignal.timeout(6000) });
          const nowy = r.ok ? await r.text() : '';
          if (nowy.includes('src="' + skad)) html = nowy;
        } catch {}
        for (const e of new DOMParser().parseFromString(html, 'text/html').querySelectorAll('script[type=module], link[rel=stylesheet], link[rel=modulepreload]')) {
          const n = document.createElement(e.tagName);
          for (const a of e.attributes) n.setAttribute(a.name, a.value);
          document.head.append(n);
        }
      })();
    `;
  return html.replace(ZNACZNIK, '').replace('</body>', () => `<script>${kod}</script>\n  </body>`);
}

function popraw(plik, ...pary) {
  if (!existsSync(TU + plik)) return;
  let s = readFileSync(TU + plik, 'utf8');
  for (const [z, na] of pary) {
    if (!s.includes(z)) throw new Error(`${plik}: nie ma „${z}”`);
    s = s.replaceAll(z, na);
  }
  writeFileSync(TU + plik, s);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const p of ['ios/App/App/public/index.html', 'android/app/src/main/assets/public/index.html']) {
    if (existsSync(TU + p)) writeFileSync(TU + p, zLadowaczem(readFileSync(TU + p, 'utf8')));
  }
  popraw('ios/App/App/Info.plist', ['<string>Bojo</string>', '<string>Bojo Test</string>']);
  popraw('ios/App/App.xcodeproj/project.pbxproj', ['PRODUCT_BUNDLE_IDENTIFIER = pl.bojo.app;', 'PRODUCT_BUNDLE_IDENTIFIER = pl.bojo.test;']);
  popraw('android/app/build.gradle', ['applicationId "pl.bojo.app"', 'applicationId "pl.bojo.test"']);
  popraw('android/app/src/main/AndroidManifest.xml', ['android:scheme="pl.bojo.app"', 'android:scheme="pl.bojo.test"']);
  popraw('android/app/src/main/res/values/strings.xml', ['>Bojo<', '>Bojo Test<'], ['>pl.bojo.app<', '>pl.bojo.test<']);
  console.log('✓ Bojo Test: ekrany z', EKRANY);
}
