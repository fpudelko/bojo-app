// @vitest-environment node
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain script without types
import { EKRANY, zLadowaczem } from '../scripts/wariant-test.mjs';

const HTML = `<html><head><meta charset="UTF-8">
    <script type="module" crossorigin src="/assets/index-stary.js"></script>
    <link rel="stylesheet" crossorigin href="/assets/index-stary.css">
  </head><body><div id="root"></div></body></html>`;

/** Runs the loader against a fake network and lists what it put in the page. */
async function uruchom(siec: () => Promise<Response>): Promise<string[]> {
  // @ts-expect-error jsdom has no types here
  const { JSDOM } = await import('jsdom');
  const okno = new JSDOM(zLadowaczem(HTML), { runScripts: 'outside-only', url: 'https://localhost/' }).window;
  Object.assign(okno, { fetch: siec, AbortSignal });
  const [, kod] = okno.document.body.innerHTML.match(/<script>([\s\S]*)<\/script>/)!;
  okno.eval(kod);
  await new Promise((r) => { setTimeout(r, 20); });
  return [...okno.document.head.querySelectorAll('script, link')].map((e) => e.getAttribute('src') ?? e.getAttribute('href')!);
}

describe('Bojo Test: ekrany z sieci', () => {
  it('bierze najnowszą wersję', async () => {
    const nowy = HTML.replaceAll('/assets/index-stary', `${EKRANY}assets/index-nowy`);
    expect(await uruchom(async () => new Response(nowy))).toEqual([`${EKRANY}assets/index-nowy.js`, `${EKRANY}assets/index-nowy.css`]);
  });

  it('bez sieci albo przy cudzej stronie błędu zostaje przy wersji z paczki', async () => {
    const zPaczki = ['/assets/index-stary.js', '/assets/index-stary.css'];
    expect(await uruchom(async () => { throw new TypeError('offline'); })).toEqual(zPaczki);
    expect(await uruchom(async () => new Response('<h1>404</h1>', { status: 404 }))).toEqual(zPaczki);
    expect(await uruchom(async () => new Response('<h1>Site not found</h1>'))).toEqual(zPaczki);
  });
});
