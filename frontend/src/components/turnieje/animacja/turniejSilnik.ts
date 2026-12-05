/**
 * Silnik animacji turnieju: trzy perspektywy (organizator, kapitan,
 * zawodnik), po trzy rozdziały, jedna pętla przez wszystkie dziewięć.
 *
 * Wzorem `home/landing/hero/heroSilnik.ts`, z tymi samymi pomocnikami (czas
 * pauzowalny przez rAF, palec, wpisywanie, przewijanie). Animacji meczu NIE
 * przerabiamy na wspólny silnik: działa i jest sprawdzona testem
 * `hero-animacja.klikalnosc.spec.ts`, a wspólna abstrakcja dla dwóch
 * użyć byłaby ryzykiem bez zysku. Pomocniki są tu skopiowane świadomie.
 *
 * Napisy poza telefonem idą z `TURNIEJ_ANIMACJA` (`content/turniejAnimacja.ts`).
 * `prefers-reduced-motion` świadomie pomijane, z tego samego powodu co
 * w animacji meczu (decyzja właściciela 2026-12-03, patrz AGENTS.md).
 */
import { ROZDZIALY_TURNIEJU, TURNIEJ_ANIMACJA } from '@/content/turniejAnimacja';
import type { DatyHero } from '@/lib/datyHero';
import { FORMAT_OPIS } from '@/lib/turniejEtykiety';
import { wierszTabeli } from './turniejEkrany';

const R = ROZDZIALY_TURNIEJU;
const P = TURNIEJ_ANIMACJA.podpisy;

export interface InterfejsTurnieju {
  podpis(tekst: string): void;
  /** Zaczął się rozdział `i` (indeks w całej pętli). */
  rozdzial(i: number): void;
  /** Postęp rozdziału `aktualny` w procentach. */
  paski(aktualny: number, procent: number): void;
}

export interface SilnikTurnieju {
  /** Skok na początek rozdziału `i` (indeks w całej pętli) i dalej samoczynnie. */
  przejdzDo(i: number): void;
  zatrzymaj(): void;
}

interface Opcje { root: HTMLElement; daty: DatyHero; ui: InterfejsTurnieju }

const KOLORY = ['#7C5B3E', '#4E6A8A', '#8A4E5E', '#5B7A4E', '#6A5B8A', '#3E7C78', '#8A6E3E'];
const inicjaly = (n: string) => n.split(' ').map((s) => s[0]).join('').slice(0, 2).toUpperCase();

const DRUZYNY: [string, string][] = [
  ['Wilda United', 'Kapitan: Paweł Dąbrowski'], ['Górczyn Squad', 'Kapitan: Adam Krawczyk'],
  ['Łazarz FC', 'Kapitan: Michał Kamiński'], ['Jeżyce Team', 'Kapitan: Oskar Pawlak'],
  ['Winogrady Boys', 'Kapitan: Dawid Baran'],
];
const NOWE: [string, string][] = [['Naramowice 04', 'Kapitan: Kamil Nowicki'], ['Piątkowo Old Boys', 'Kapitan: Łukasz Dudek']];
const SKLAD = ['Tomek Zieliński', 'Olek Wróbel', 'Kuba Lis', 'Szymon Mazur', 'Bartek Kurek', 'Igor Pietrzak', 'Filip Jankowski'];
const MECZE: [string, string, string, string][] = [
  ['10:00', 'Rataje Ballers', 'Wilda United', 'Boisko 1'], ['10:00', 'Górczyn Squad', 'Łazarz FC', 'Boisko 2'],
  ['10:12', 'Jeżyce Team', 'Naramowice 04', 'Boisko 1'], ['10:12', 'Winogrady Boys', 'Piątkowo Old Boys', 'Boisko 2'],
];
/** Squads shown in the scorer sheet (organizer, chapter 3). */
const SKLADY: Record<string, [string, string][]> = {
  'Rataje Ballers': [['1', 'Tomek Zieliński'], ['4', 'Olek Wróbel'], ['7', 'Kuba Lis'], ['8', 'Szymon Mazur'], ['9', 'Filip Jankowski'], ['11', 'Igor Pietrzak']],
  'Wilda United': [['1', 'Marcin Wolski'], ['3', 'Paweł Dąbrowski'], ['6', 'Robert Sowa'], ['10', 'Daniel Kos'], ['14', 'Jan Wilk'], ['17', 'Emil Gajda']],
};
const TERMINARZ_GRACZA: [string, string, string][] = [
  ['10:00', 'Wilda United', '2:1'], ['10:24', 'Górczyn Squad', 'Boisko 2'], ['10:48', 'Łazarz FC', 'Boisko 1'],
];

export function uruchomTurniej({ root, daty: d, ui }: Opcje): SilnikTurnieju {
  let runId = 0;
  let paused = true;
  let started = false;
  let visible = false;
  let cur = 0;
  let chElapsed = 0;

  /* ---------- pomocniki (jak w heroSilnik.ts) ---------- */
  function el(id: string): HTMLElement {
    const e = root.querySelector<HTMLElement>('#' + id);
    if (!e) throw new Error('turniej: brak elementu #' + id);
    return e;
  }
  const ekranTelefonu = root.querySelector<HTMLElement>('.screen');
  if (!ekranTelefonu) throw new Error('turniej: brak ekranu telefonu (.screen)');
  const screen: HTMLElement = ekranTelefonu;
  const finger = el('finger');
  const skala = () => parseFloat(root.style.getPropertyValue('--s')) || 0.66;

  function paintBars() { ui.paski(cur, Math.min(100, (chElapsed / R[cur].czasMs) * 100)); }
  function wait(ms: number): Promise<void> {
    const my = runId;
    return new Promise((res, rej) => {
      let left = ms;
      let last = performance.now();
      (function f(now: number) {
        if (my !== runId) { rej(new Error('abort')); return; }
        const dt = paused ? 0 : Math.min(100, now - last);
        left -= dt; chElapsed += dt; last = now;
        paintBars();
        if (left <= 0) res(); else requestAnimationFrame(f);
      })(last);
    });
  }
  async function padTo(ms: number) { while (chElapsed < ms) await wait(Math.min(200, ms - chElapsed + 1)); }
  const cap = (t: string) => ui.podpis(t);
  function show(id: string) { root.querySelectorAll('.scr').forEach((s) => s.classList.toggle('on', s.id === id)); }
  function rel(e: HTMLElement) {
    const r = e.getBoundingClientRect();
    const sr = screen.getBoundingClientRect();
    const S = skala();
    return { x: (r.left + r.width / 2 - sr.left) / S, y: (r.top + r.height / 2 - sr.top) / S };
  }
  async function tap(e: HTMLElement, hold?: number) {
    const p = rel(e);
    finger.style.left = p.x + 'px'; finger.style.top = p.y + 'px'; finger.classList.add('on');
    await wait(360);
    finger.classList.remove('press'); void finger.offsetWidth; finger.classList.add('press');
    e.classList.remove('hit'); void e.offsetWidth; e.classList.add('hit');
    await wait(hold || 220);
  }
  const lift = () => finger.classList.remove('on');
  function vOf(box: HTMLElement): HTMLElement {
    const v = box.querySelector<HTMLElement>('.v');
    if (!v) throw new Error('turniej: pole bez .v');
    return v;
  }
  function setV(box: HTMLElement, text: string, ph?: boolean) { const v = vOf(box); v.textContent = text; v.classList.toggle('ph', !!ph); }
  async function type(box: HTMLElement, text: string, speed?: number) {
    const v = vOf(box);
    box.classList.add('focus', 'caret'); v.classList.remove('ph'); v.textContent = '';
    for (const ch of text) { v.textContent += ch; await wait(speed || 55); }
    await wait(120); box.classList.remove('caret', 'focus');
  }
  function scrollBy(innerId: string, e: HTMLElement, pad?: number) {
    const inner = el(innerId);
    const vp = inner.parentElement;
    if (!vp) return;
    const ir = inner.getBoundingClientRect();
    const er = e.getBoundingClientRect();
    const y = Math.max(0, (er.bottom - ir.top) / skala() - vp.clientHeight + (pad || 16));
    inner.style.transform = 'translateY(' + (-y) + 'px)';
  }
  function scrollTop(innerId: string) { el(innerId).style.transform = ''; }
  const on = (id: string, v?: boolean) => el(id).classList.toggle('on', v !== false);
  function dopisz(rodzic: string, klasa: string, html: string, nowy = true): HTMLElement {
    const div = document.createElement('div');
    div.className = klasa + (nowy ? ' tt-new' : '');
    div.innerHTML = html;
    el(rodzic).appendChild(div);
    return div;
  }
  function bum(id: string, tekst: string) {
    const e = el(id); e.textContent = tekst;
    e.classList.add('bum'); window.setTimeout(() => e.classList.remove('bum'), 350);
  }

  /* ---------- kawałki ekranów ---------- */
  const awatar = (n: string, k: number) => `<span class="ai" style="background:${KOLORY[k % KOLORY.length]}">${inicjaly(n)}</span>`;
  const wierszDruzyny = (n: string, opis: string, k: number) =>
    `${awatar(n, k)}<div class="tt-c"><b>${n}</b><small>${opis}</small></div>`;
  function licznik(pref: string, ile: number, max: number, rzecz: (n: number) => string) {
    el(pref + '-big').textContent = `${ile} / ${max}`;
    el(pref + '-bar').style.width = (ile / max * 100) + '%';
    el(pref + '-barw').classList.toggle('full', ile >= max);
    const left = max - ile;
    el(pref + '-left').textContent = left ? `Zostało ${rzecz(left)}` : 'Komplet';
    el(pref + '-left').classList.toggle('full', !left);
  }
  const miejscDruzyn = (n: number) => `${n} ${n === 1 ? 'miejsce' : n < 5 ? 'miejsca' : 'miejsc'} dla drużyn`;
  const miejscZawodnikow = (n: number) => `${n} ${n === 1 ? 'miejsce' : n < 5 ? 'miejsca' : 'miejsc'} w składzie`;
  function tabela(rodzic: string, wiersze: [string, string, string, string][], ja?: string) {
    el(rodzic).innerHTML = wiersze.map((w, k) =>
      wierszTabeli(k + 1, w[0], w[1], w[2], w[3], (k < 2 ? 'up ' : '') + (w[0] === ja ? 'me' : ''))).join('');
  }
  function czat(kto: string | null, html: string, kolor: string | null, wychodzaca?: boolean) {
    const m = document.createElement('div');
    m.className = 'msg' + (wychodzaca ? ' out' : '');
    m.innerHTML = (kto && !wychodzaca ? `<span class="who" style="color:${kolor}">${kto}</span>` : '') + html +
      `<span class="tm">${wychodzaca ? '20:12 ✓✓' : '20:13'}</span>`;
    el('t-chat').appendChild(m);
    return m;
  }
  const kartaLinku = (tytul: string, opis: string, adres: string) =>
    `<div class="lcard"><div class="th"><span>bojo</span></div><div class="mt"><div class="t">${tytul}</div><div class="d">${opis}</div><div class="u">bojo.pl</div></div></div>${adres}`;

  /* ---------- stan na początku rozdziału ---------- */
  const SETUP: (() => void)[] = [
    // Organizator
    () => {
      scrollTop('to1-in'); setV(el('to-nazwa'), 'np. Puchar Lata', true); setV(el('to-data'), d.start);
      ['to-f1', 'to-f2', 'to-f3'].forEach((id) => el(id).classList.remove('on'));
      el('to-fopis').innerHTML = '&nbsp;'; el('to-max').textContent = '4';
      el('to-pub').classList.remove('load'); el('to-pub').textContent = 'Opublikuj turniej'; on('to-toast', false);
      show('t-o1');
    },
    () => {
      scrollTop('to2-in'); el('to2-lista').innerHTML = '';
      DRUZYNY.forEach(([n, o], k) => dopisz('to2-lista', 'tt-r', wierszDruzyny(n, o, k + 2), false));
      licznik('to2', 5, 8, miejscDruzyn); el('to2-prosba').classList.remove('zniknij');
      el('to2-bell').style.display = ''; on('to2-toast', false);
      show('t-o2');
    },
    () => {
      scrollTop('to3-in'); el('to3-mecze').innerHTML = ''; el('to3-uloz').style.display = '';
      el('to3-live').style.display = 'none'; el('to3-ev').innerHTML = ''; el('to3-wynik').textContent = '0:0';
      el('to3-tab').style.display = 'none'; on('to3-dim', false); on('to3-sheet', false);
      show('t-o3');
    },
    // Kapitan
    () => {
      el('tk1-ile').textContent = '6/8 drużyn'; el('tk1-bar').style.width = '75%';
      setV(el('tk1-nazwa'), 'np. Orły Rataje', true); on('tk1-dim', false); on('tk1-dlg', false); on('tk1-toast', false);
      el('tk1-zglos').textContent = 'Zgłoś drużynę';
      show('t-k1');
    },
    () => {
      scrollTop('tk2-in'); el('tk2-sklad').innerHTML = '';
      dopisz('tk2-sklad', 'tt-r', wierszDruzyny(SKLAD[0], 'Kapitan', 1), false);
      licznik('tk2', 1, 10, miejscZawodnikow); el('t-chat').innerHTML = '';
      show('t-k2');
    },
    () => {
      el('tk3-lh').textContent = 'TWÓJ NAJBLIŻSZY MECZ · ZA 15 MIN'; el('tk3-wynik').textContent = '10:24';
      el('tk3-awans').style.opacity = '0';
      tabela('tk3-rows', [['Wilda United', '1', '3:1', '3'], ['Rataje Ballers', '1', '2:1', '3'], ['Łazarz FC', '1', '1:2', '0'], ['Górczyn Squad', '1', '1:3', '0']], 'Rataje Ballers');
      show('t-k3');
    },
    // Zawodnik
    () => {
      el('t-chat').innerHTML = ''; el('tz1-sklad').innerHTML = '';
      SKLAD.slice(0, 6).forEach((n, k) => dopisz('tz1-sklad', 'tt-r', wierszDruzyny(n, k ? 'Zawodnik' : 'Kapitan', k + 1), false));
      setV(el('tz1-imie'), 'Imię i nazwisko', true); setV(el('tz1-nr'), 'np. 10', true);
      on('tz1-dim', false); on('tz1-dlg', false); on('tz1-toast', false);
      show('t-wa');
    },
    () => {
      el('tz2-lista').innerHTML = TERMINARZ_GRACZA.map(([g, rywal, info], k) =>
        `<div class="tt-r${k === 1 ? ' me' : ''}" id="tz2-m${k}"><span class="tm2">${g}</span><div class="tt-c"><b>vs ${rywal}</b><small>${k === 0 ? 'Wygrana' : 'Grupa A'}</small></div><span class="tg ${k === 0 ? 'po' : 'gs'}">${info}</span></div>`).join('');
      el('tz2-m1').classList.remove('me'); el('tz2-bell').style.display = 'none'; on('tz2-toast', false);
      show('t-z2');
    },
    () => {
      scrollTop('tz3-in'); el('tz3-wynik').textContent = '1:1'; el('tz3-min').textContent = "11'";
      el('tz3-ev').innerHTML = '';
      dopisz('tz3-ev', 'tt-ev', '<span class="mn">4\'</span>⚽ Kuba Lis', false);
      dopisz('tz3-ev', 'tt-ev', '<span class="mn">9\'</span>⚽ Górczyn Squad', false);
      el('tz3-rows').innerHTML = '';
      [['Kuba Lis', 'Rataje Ballers', '3'], ['Adam Krawczyk', 'Górczyn Squad', '2'], ['Filip Jankowski', 'Rataje Ballers', '1']].forEach(([n, dr, g], k) =>
        dopisz('tz3-rows', 'tt-r', `${awatar(n, k + 1)}<div class="tt-c"><b>${n}</b><small>${dr}</small></div><b id="tz3-g${k}">${g}</b>`, false));
      show('t-z3');
    },
  ];

  /* ---------- rozdziały ---------- */
  const PLAY: (() => Promise<void>)[] = [
    async () => { // Organizator 1 · Zakładasz turniej
      cap(P.nazwa);
      await wait(400);
      await tap(el('to-nazwa')); lift(); await type(el('to-nazwa'), 'Puchar Rataj', 70);
      await tap(el('to-data')); setV(el('to-data'), d.celDlugaWielka); lift();
      await tap(el('to-f1')); el('to-f1').classList.add('on');
      el('to-fopis').textContent = FORMAT_OPIS.grupy_puchar;
      lift(); scrollBy('to1-in', el('to-plus'), 20); await wait(350);
      await tap(el('to-plus'), 80);
      for (let v = 5; v <= 8; v++) {
        el('to-max').textContent = String(v);
        finger.classList.remove('press'); void finger.offsetWidth; finger.classList.add('press');
        await wait(190);
      }
      lift();
      cap(P.publikacja);
      await wait(300);
      await tap(el('to-pub')); el('to-pub').classList.add('load'); el('to-pub').textContent = 'Publikuję…'; lift();
      await wait(700); on('to-toast');
    },
    async () => { // Organizator 2 · Drużyny się zgłaszają
      cap(P.zgloszenia);
      await wait(700);
      for (const [n, o] of NOWE) {
        await wait(500);
        dopisz('to2-lista', 'tt-r', wierszDruzyny(n, o, 0));
        const ile = el('to2-lista').children.length; licznik('to2', ile, 8, miejscDruzyn);
      }
      await wait(600);
      cap(P.akceptacja);
      await tap(el('to2-przyjmij')); lift();
      el('to2-prosba').classList.add('zniknij'); el('to2-bell').style.display = 'none';
      await wait(350);
      dopisz('to2-lista', 'tt-r', wierszDruzyny('Rataje Ballers', 'Kapitan: Tomek Zieliński', 1));
      licznik('to2', 8, 8, miejscDruzyn); on('to2-toast');
      await wait(1400); on('to2-toast', false);
    },
    async () => { // Organizator 3 · Terminarz i wyniki
      cap(P.terminarz);
      await wait(500);
      await tap(el('to3-uloz')); lift(); el('to3-uloz').style.display = 'none';
      for (const [g, a, b, boisko] of MECZE) {
        dopisz('to3-mecze', 'tt-r', `<span class="tm2">${g}</span><div class="tt-c"><b>${a} vs ${b}</b><small>${boisko} · Grupa ${a === 'Rataje Ballers' || a === 'Jeżyce Team' ? 'A' : 'B'}</small></div>`);
        await wait(280);
      }
      await wait(900);
      cap(P.naZywo);
      el('to3-plan').style.display = 'none'; el('to3-live').style.display = '';
      el('to3-tab').style.display = '';
      tabela('to3-rows', [['Rataje Ballers', '0', '0:0', '0'], ['Wilda United', '0', '0:0', '0'], ['Jeżyce Team', '0', '0:0', '0'], ['Naramowice 04', '0', '0:0', '0']]);
      await wait(500);
      const gole: [string, string, string, string][] = [['to3-gA', '1:0', "6'", 'Kuba Lis'], ['to3-gB', '1:1', "9'", 'Paweł Dąbrowski'], ['to3-gA', '2:1', "13'", 'Filip Jankowski']];
      for (const [przycisk, wynik, minuta, kto] of gole) {
        // Like the real console: the goal counts at once, then the sheet asks
        // who scored (`ArkuszSkladu`, „Gol zapisany. Kto strzelił?”).
        await tap(el(przycisk)); lift(); bum('to3-wynik', wynik);
        const druzyna = przycisk === 'to3-gA' ? 'Rataje Ballers' : 'Wilda United';
        el('to3-shd').textContent = druzyna;
        el('to3-shl').innerHTML = SKLADY[druzyna].map(([nr, imie]) =>
          `<div data-imie="${imie}"><small>${nr}</small><b>${imie}</b></div>`).join('');
        on('to3-dim'); on('to3-sheet');
        await wait(550);
        const wybor = el('to3-shl').querySelector<HTMLElement>(`[data-imie="${kto}"]`);
        if (wybor) { await tap(wybor); wybor.classList.add('on'); lift(); }
        await wait(200);
        on('to3-sheet', false); on('to3-dim', false);
        dopisz('to3-ev', 'tt-ev', `<span class="mn">${minuta}</span>⚽ ${kto}`);
        await wait(450);
      }
      tabela('to3-rows', [['Rataje Ballers', '1', '2:1', '3'], ['Jeżyce Team', '0', '0:0', '0'], ['Naramowice 04', '0', '0:0', '0'], ['Wilda United', '1', '1:2', '0']]);
      scrollBy('to3-in', el('to3-tab'), 16);
    },
    async () => { // Kapitan 1 · Zgłaszasz drużynę
      cap(P.zglos);
      await wait(700);
      await tap(el('tk1-zglos')); lift(); on('tk1-dim'); on('tk1-dlg');
      await wait(500);
      await tap(el('tk1-nazwa')); lift(); await type(el('tk1-nazwa'), 'Rataje Ballers', 65);
      await wait(250);
      await tap(el('tk1-wyslij')); lift(); on('tk1-dlg', false); on('tk1-dim', false);
      await wait(250); on('tk1-toast');
      el('tk1-ile').textContent = '7/8 drużyn'; el('tk1-bar').style.width = '87.5%';
      el('tk1-zglos').textContent = 'Twoja drużyna →';
    },
    async () => { // Kapitan 2 · Zbierasz skład
      cap(P.link);
      await wait(600);
      await tap(el('tk2-link')); lift();
      show('t-wa'); await wait(350);
      czat(null, kartaLinku('🏆 Rataje Ballers · Puchar Rataj', `${d.celDlugaWielka}, 10:00. Orlik Rataje.`, 'Wpisujcie się do składu 👇<br><span class="link">bojo.pl/turnieje/puchar-rataj</span>'), null, true);
      await wait(900); czat('Olek', 'jestem', '#b0417a');
      await wait(500); czat('Kuba', 'wpisany 👍', '#3f5fbf');
      await wait(700);
      cap(P.sklad);
      show('t-k2'); await wait(300);
      for (let k = 1; k < SKLAD.length; k++) {
        dopisz('tk2-sklad', 'tt-r', wierszDruzyny(SKLAD[k], 'Zawodnik', k + 1));
        licznik('tk2', k + 1, 10, miejscZawodnikow);
        scrollBy('tk2-in', el('tk2-sklad'), 16);
        await wait(380);
      }
    },
    async () => { // Kapitan 3 · Dzień turnieju
      cap(P.najblizszy);
      await wait(3000);
      cap(P.awans);
      el('tk3-lh').textContent = 'KONIEC MECZU · WYGRANA'; bum('tk3-wynik', '3:1');
      await wait(700);
      tabela('tk3-rows', [['Rataje Ballers', '2', '5:2', '6'], ['Wilda United', '2', '4:3', '3'], ['Łazarz FC', '2', '3:3', '3'], ['Górczyn Squad', '2', '2:6', '0']], 'Rataje Ballers');
      await wait(700);
      el('tk3-awans').style.opacity = '1';
    },
    async () => { // Zawodnik 1 · Dołączasz z linku
      cap(P.zLinku);
      await wait(300);
      czat('Tomek', 'gramy w Pucharze Rataj, wbijasz? 🏆', '#b86a00');
      await wait(700);
      const wiad = czat('Tomek', kartaLinku('🏆 Rataje Ballers · Puchar Rataj', `${d.celDlugaWielka}, 10:00. Orlik Rataje.`, 'Wpisz się do składu 👇<br><span class="link" id="tz-link">bojo.pl/turnieje/puchar-rataj</span>'), '#b86a00');
      await wait(1200);
      await tap(wiad.querySelector<HTMLElement>('#tz-link') ?? wiad); lift();
      show('t-z1'); await wait(500);
      cap(P.dolacz);
      await tap(el('tz1-dolacz')); lift(); on('tz1-dim'); on('tz1-dlg');
      await wait(400);
      await type(el('tz1-imie'), 'Filip Jankowski', 50);
      await type(el('tz1-nr'), '9', 80);
      await tap(el('tz1-ok')); lift(); on('tz1-dlg', false); on('tz1-dim', false);
      dopisz('tz1-sklad', 'tt-r me', wierszDruzyny('Filip Jankowski', 'Ty · nr 9', 0));
      await wait(250); on('tz1-toast');
    },
    async () => { // Zawodnik 2 · Twój terminarz
      cap(P.terminarzGracza);
      await wait(1600);
      cap(P.przypomnienie);
      el('tz2-bell').style.display = ''; on('tz2-toast');
      el('tz2-m1').classList.add('me');
      await wait(2000); on('tz2-toast', false);
    },
    async () => { // Zawodnik 3 · Wyniki na żywo
      cap(P.gol);
      await wait(900);
      el('tz3-min').textContent = "12'";
      bum('tz3-wynik', '2:1');
      dopisz('tz3-ev', 'tt-ev ja', '<span class="mn">12\'</span>⚽ Filip Jankowski (Ty)');
      await wait(1400);
      cap(P.strzelcy);
      bum('tz3-g2', '2');
      scrollBy('tz3-in', el('tz3-strz'), 16);
    },
  ];

  /* ---------- pętla ---------- */
  function setChapter(i: number) { cur = i; chElapsed = 0; paintBars(); ui.rozdzial(i); }
  async function playFrom(i: number) {
    const my = ++runId; lift();
    try {
      for (let c = i; ; c = (c + 1) % R.length) {
        setChapter(c); SETUP[c]();
        await PLAY[c]();
        await padTo(R[c].czasMs);
        if (my !== runId) return;
      }
    } catch { /* wyparta przez nowsze odtwarzanie albo zatrzymana */ }
  }
  function updatePause() {
    paused = !(visible && !document.hidden);
    root.classList.toggle('paused', paused);
  }
  function przejdzDo(i: number) { started = true; updatePause(); void playFrom(i); }

  const naZmianeWidocznosci = () => updatePause();
  setChapter(0); SETUP[0](); cap(P.nazwa);
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      visible = e.intersectionRatio >= 0.5;
      if (visible && !started) { started = true; updatePause(); void playFrom(0); } else updatePause();
    });
  }, { threshold: [0, 0.5, 1] });
  io.observe(root);
  document.addEventListener('visibilitychange', naZmianeWidocznosci);

  return {
    przejdzDo,
    zatrzymaj() {
      runId++;
      io.disconnect();
      document.removeEventListener('visibilitychange', naZmianeWidocznosci);
      lift();
    },
  };
}
