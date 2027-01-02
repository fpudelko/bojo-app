import { test, expect, type Locator, type Page } from '@playwright/test';

// Scenariusze ZA LOGOWANIEM — przejścia, które robi realny gracz, na realnej
// bazie (lokalny stos Supabase z `scripts/stos-lokalny.sh`).
//
// To jest ta część, która faktycznie ogranicza ryzyko regresji: wszystkie
// błędy tej sesji — komunikat „Dołączyłeś do meczu!" dla kogoś na rezerwie,
// obserwujący pokazywany jako rezerwowy, przycisk pod paskiem nawigacji,
// trzynasty gracz odbijający się od zarezerwowanych miejsc — mieszkały
// dokładnie tutaj i żaden test jednostkowy nie miał jak ich zobaczyć.
//
// Dane pochodzą z `supabase/seed_wizualne.sql` i mają stałe ODSTĘPY od dnia
// uruchomienia (dziś + 3, + 4 …), więc etykiety względne wychodzą powtarzalnie.
//
// Zegara NIE zamrażamy. Pierwsza wersja robiła to przez `page.clock` przy
// datach na sztywno w 2030 roku — i wszystkie 17 scenariuszy padło, bo GoTrue
// wystawia token ważny godzinę od PRAWDZIWEGO „teraz", a przeglądarka z zegarem
// w 2030 uznawała go za wygasły i wylogowywała użytkownika.
//
// JEDEN WĄTEK, NIE DWA (`--workers=1` w `npm run scenariusze`). Baza jest
// jedna na cały przebieg, a te same scenariusze lecą w dwóch rozmiarach okna.
// Dwa wątki zapisujące się równolegle na ten sam mecz dawałyby licznik „4 / 10"
// tam, gdzie test spodziewa się „3 / 10" — i wyglądałoby to na regresję
// aplikacji. Z tego samego powodu każdy test, który coś zapisuje, sam po sobie
// sprząta (`wypiszSie()`).
//
// Skutek uboczny: same daty w interfejsie zmieniają się z dnia na dzień.
// Dlatego zrzuty obejmują FRAGMENTY bez daty (licznik, okno zapisu, kolejka),
// a nie całą stronę. Ochrona przed regresją siedzi w asercjach zachowania —
// zrzut dokłada do tego układ i kolory.
//
// WZORCE TYCH SCENARIUSZY leżą w `e2e/wzorce/scenariusze-*` i są **punktem
// odniesienia**, nie wzorem tego, jak powinno być. Zostały przyjęte hurtem
// jako stan zastany — od tej chwili raport pokazuje wyłącznie to, co się
// wobec nich ZMIENIŁO, zamiast za każdym razem wypisywać czterdzieści
// „nowych widoków". Jeśli któryś wygląda źle, to jest zwykły błąd do
// naprawienia, a nie powód, żeby podważać wzorzec.

// Drawn by the stack script (`stos-lokalny.sh`, `stos-bez-dockera.sh`).
const HASLO = process.env.HASLO_TESTOWE ?? '';
const KONTA = {
  organizator: { email: 'test1@example.com', haslo: HASLO },
  gracz:       { email: 'test6@example.com', haslo: HASLO },
  drugiGracz:  { email: 'test7@example.com', haslo: HASLO },
};

const MECZ = {
  wolneMiejsca:   '11111111-1111-4111-8111-111111111111',
  komplet:        '22222222-2222-4222-8222-222222222222',
  rezerwacjaBr:   '33333333-3333-4333-8333-333333333333',
  wspolnaPula:    '44444444-4444-4444-8444-444444444444',
  doAkceptacji:   '55555555-5555-4555-8555-555555555555',
  kolejka:        '66666666-6666-4666-8666-666666666666',
  platny:         '77777777-7777-4777-8777-777777777777',
  odwolany:       '88888888-8888-4888-8888-888888888888',
  prywatny:       '99999999-9999-4999-8999-999999999999',
  zagrany:        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  platnyZagrany:  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  zRozmowa:       'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
};

/** Treść strony, BEZ chmurki powiadomienia.
 *
 *  Aplikacja pokazuje ten sam komunikat w dwóch miejscach: na karcie w treści
 *  i w chmurce na dole ekranu. `getByText()` bez zawężenia trafia w oba i
 *  Playwright przerywa na „strict mode violation" — co wygląda jak błąd
 *  aplikacji, a jest tylko nieprecyzyjnym pytaniem. Chmurka renderuje się poza
 *  `<main>` (w `lib/toast.tsx`, przy samym providerze), więc to jest granica,
 *  której szukamy. */
function tresc(page: Page) {
  return page.locator('main');
}

/** Chmurka powiadomienia — osobno, bo jej treść też chcemy sprawdzać.
 *  `role="status"` nadaje jej `lib/toast.tsx`. */
function chmurka(page: Page) {
  return page.getByRole('status');
}

/**
 * Czeka, aż chmurka zejdzie z ekranu — do wołania PRZED zrzutem kafelka,
 * na który mogła nachodzić.
 *
 * PO CO. Chmurka żyje 4,5 sekundy (`lib/toast.tsx`) i pływa NAD treścią.
 * Zrzut zrobiony w tym czasie łapie ją w przypadkowej klatce: raz widać dwa
 * słowa, raz cztery, raz krzyżyk zamknięcia. `uspokoj()` tego nie ratuje —
 * wyłącza animacje, ale nie cofa czasu, który minął od kliknięcia.
 *
 * Skutek bez tego czekania: wzorzec zmienia się z przebiegu na przebieg,
 * raport melduje „zmieniony wygląd" i wzorzec przyjmuje się bez zastanowienia —
 * czyli dokładnie ten sam mechanizm, przez który `kreator-krok-1.png` gnił
 * przez trzy tygodnie, tylko napędzany zegarem sekundowym zamiast kalendarza.
 *
 * Asercja NA chmurkę zostaje tam, gdzie była: jej treść jest sednem tych
 * testów. Czekamy dopiero na jej zniknięcie, tuż przed zrzutem.
 */
async function bezChmurki(page: Page) {
  await expect(chmurka(page).first()).toBeHidden({ timeout: 15_000 });
}

/**
 * Chowa wszystko, co przykleja się do DOŁU ekranu — TYLKO na czas wykonania
 * `zrzut`, a zaraz potem PRZYWRACA. Do owijania jednego zrzutu kafelka
 * leżącego w treści strony: `await zaslonPaskamiDolnymi(page, () => expect(X)
 * .toHaveScreenshot('Y.png'))`.
 *
 * PO CO, SKORO JEST JUŻ `bezChmurki`. Chmurka była pierwszą pływającą nakładką
 * wchodzącą w zrzuty; po jej usunięciu wyszła druga, schowana dotąd za nią.
 * Zrzut ELEMENTU to w Playwrighcie wycinek strony w prostokącie tego elementu —
 * więc łapie też wszystko, co jest NA NIM narysowane. Pasek przyklejony do dołu
 * (dolna nawigacja, pasek stanu „Czekasz na akceptację", pasek „Dołącz") nachodzi
 * na kafelek tym bardziej, im niżej kafelek wypadł — a to zależy od pozycji
 * przewinięcia, czyli od rzeczy, której żaden test tutaj nie ustala.
 *
 * Objaw: `oczekuje-na-akceptacje.png` raz urywał się na „Gdy to zrobi,", raz
 * linijkę niżej. Treść kafelka IDENTYCZNA, różna tylko wysokość zasłonięcia —
 * a raport melduje to jako „zmienioną stronę" i wzorzec przyjmuje się bez
 * zastanowienia. Ten sam mechanizm co przy chmurce i przy dacie w kreatorze.
 *
 * DLACZEGO CHOWAMY, A NIE MASKUJEMY. Maska zamalowałaby prostokąt paska —
 * czyli także ten kawałek KAFELKA, który pasek zasłania. Schowanie paska
 * odsłania kafelek w całości, a pasek ma własne pokrycie tam, gdzie jest
 * tematem zrzutu.
 *
 * DLACZEGO SCHOWANIE JEST TYMCZASOWE, NIE NA RESZTĘ TESTU. Pierwsza wersja
 * (`ukryjPaskiDolne`) chowała pasek NA STAŁE i to był realny błąd, złapany
 * przez bramkę scenariuszy, nie teoria: pasek „Dołącz" (`joinBarVisible`) MA
 * `data-pasek-dolny`, bo tak samo pływa nad kafelkami — ale jest jednocześnie
 * przyciskiem, który test klika ZARAZ PO zrzucie licznika stojącego nad nim.
 * Trwałe schowanie zdejmowało ten przycisk z ekranu na resztę testu, więc
 * `page.getByRole('button', { name: /^Dołącz/ })` czekało 30 sekund na coś,
 * co samo sobie ukryło chwilę wcześniej — cztery scenariusze naraz, licząc
 * telefon i komputer osobno osiem, a bramka słusznie zapaliła się na czerwono
 * jako regresja ZACHOWANIA. Owinięcie zrzutu w to wywołanie przywraca pasek,
 * zanim test zdąży go potrzebować.
 *
 * `display: none` na elemencie `fixed` nie przesuwa treści strony, więc
 * kafelek nie drgnie — zmienia się wyłącznie to, co jest na nim narysowane.
 *
 * CZY ATRYBUT W OGÓLE JESZCZE ISTNIEJE — pilnuje `maskiZrzutow.test.ts`
 * (Vitest, bez przeglądarki): czyta każde `[data-…]` użyte w tym pliku
 * i sprawdza, że występuje w `frontend/src`. Reguła CSS dla selektora, którego
 * nikt nie pasuje, nie jest błędem — dokładnie tak przez wiele tygodni
 * „działała" maska `[data-zrzut-maskuj]`, której atrybutu nigdy nie było
 * w kodzie.
 *
 * Ta funkcja świadomie NIE wymaga, żeby pasek był na ekranie. Dolna nawigacja
 * znika z DOM-u u wylogowanego i w widgecie (`BottomNavGate`), a pasek stanu
 * bywa nieobecny z natury ekranu — twarde „musi być co najmniej jeden" robiłoby
 * z tego CZERWONĄ bramkę za brak czegoś, czego na tym ekranie po prostu nie ma.
 * Ochrona przed cichym rozjazdem siedzi piętro wyżej, w teście statycznym.
 */
async function zaslonPaskamiDolnymi<T>(page: Page, zrzut: () => Promise<T>): Promise<T> {
  const styl = await page.addStyleTag({ content: '[data-pasek-dolny] { display: none !important; }' });
  await expect(page.locator('[data-pasek-dolny]:visible')).toHaveCount(0);
  try {
    return await zrzut();
  } finally {
    // Zdejmujemy WYŁĄCZNIE ten jeden <style> — nie odświeżamy strony ani nie
    // ruszamy niczego innego, co zresetowałoby stan testu (np. otwarte okno).
    await styl.evaluate((el) => (el as Element).remove());
  }
}

/**
 * Sprząta po teście, który się zapisał na mecz.
 *
 * DLACZEGO TO MUSI BYĆ: baza jest JEDNA na cały przebieg, a te same testy
 * lecą w dwóch rozmiarach okna. Bez sprzątania drugi przebieg zastaje mecz
 * z dodatkowym uczestnikiem i asercja „2 / 10" pada — nie dlatego, że coś
 * się zepsuło, tylko dlatego, że poprzedni test zostawił po sobie ślad.
 * Ta sama pułapka dotyczy ponowienia po błędzie (`retries: 1`).
 *
 * Świadomie NIE jest to `afterEach`: wypisanie samo w sobie jest przejściem
 * użytkownika i chcemy, żeby padło głośno, gdy przestanie działać.
 */
/**
 * Uruchamia `sprzatanie` ZAWSZE — także wtedy, gdy `proba` padła.
 *
 * PO CO. Oba projekty (`scenariusze-telefon` i `scenariusze-komputer`) chodzą
 * po JEDNEJ bazie, równolegle (`fullyParallel`, 2 workery w CI). Test, który
 * dopisał się do meczu i padł PRZED swoim sprzątaniem, zostawia w bazie stan
 * widziany przez drugi projekt — i tam wywraca asercję, która z tą zmianą nie
 * ma nic wspólnego.
 *
 * Realny przebieg (PR #306): zmiana wyglądu przesunęła kafelek, `toHaveScreenshot`
 * padło, `Anuluj` się nie wykonało, prośba o dołączenie została w bazie — więc
 * `organizator` w drugim projekcie zobaczył 3 prośby zamiast 2, a ponowienie
 * tego samego testu nie znalazło już przycisku „Dołącz" (bo prośba wisiała).
 * Bramka (`.github/bramka-scenariuszy.mjs`) czyta błędy ze WSZYSTKICH ponowień,
 * więc czysta zmiana wyglądu została zaklasyfikowana jako zepsute ZACHOWANIE.
 *
 * Oryginalna przyczyna wygrywa: błąd sprzątania wychodzi tylko wtedy, gdy samo
 * ciało testu przeszło — inaczej przykryłby to, co naprawdę padło.
 */
async function zeSprzataniem(proba: () => Promise<void>, sprzatanie: () => Promise<void>) {
  let blad: unknown;
  try { await proba(); } catch (e) { blad = e; }
  try { await sprzatanie(); } catch (e) { if (!blad) blad = e; }
  if (blad) throw blad;
}

/** Napis na wyjściu ze składu. Od 2026-12-04 jest jedno miejsce: przycisk
 *  na dole zakładki Skład („Wypisz się z meczu/rezerwy"); przyklejony pasek
 *  z krótkim „Wypisz się" zniknął. Wzorzec łapie też krótki napis, żeby
 *  ewentualny powrót paska nie wywrócił sprzątania. */
const WYJSCIE_ZE_SKLADU = /^wypisz się( z (meczu|rezerwy))?$/i;

async function wypiszSie(page: Page) {
  await klik(page, WYJSCIE_ZE_SKLADU);
  await klik(page, 'Wypisz mnie', { exact: true });
  await expect(page.getByRole('button', { name: /^Dołącz|komplet: na rezerwę/i }).first())
    .toBeVisible({ timeout: 15_000 });
}

/**
 * Co REALNIE widać na stronie — nazwy widocznych przycisków i początek treści.
 *
 * PO CO. „Test timeout of 30000ms exceeded, waiting for getByRole('button',
 * { name: /komplet: na rezerwę/i })" nie niesie ani jednej informacji poza
 * tym, czego szukaliśmy. Żeby zobaczyć napis, który jest NAPRAWDĘ, trzeba było
 * osobnego przebiegu CI (~18 minut) — i to się zdarzyło kilka razy z rzędu,
 * bo teksty przycisków zmieniają się częściej niż testy. Od teraz padający
 * scenariusz mówi, co zastał.
 */
async function coWidac(page: Page): Promise<string> {
  const nazwy: string[] = [];
  for (const p of await page.getByRole('button').all()) {
    if (!(await p.isVisible().catch(() => false))) continue;
    const n = (await p.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
    if (n) nazwy.push(n);
  }
  const tekst = await page.evaluate(() => document.body.innerText.slice(0, 700)).catch(() => '');
  return `Widoczne przyciski: ${nazwy.join(' | ') || '(żadnego)'}\nTreść strony:\n---\n${tekst}\n---`;
}

/** Klika przycisk, a gdy go nie ma — mówi, jakie przyciski są. */
async function klik(page: Page, nazwa: RegExp | string, opcje: { exact?: boolean } = {}) {
  try {
    await page.getByRole('button', { name: nazwa, ...opcje }).first().click({ timeout: 15_000 });
  } catch {
    throw new Error(`Nie ma przycisku ${nazwa}.\n${await coWidac(page)}`);
  }
}

/** Czeka na element, a gdy go nie ma — mówi, co zamiast niego stoi na stronie. */
async function pokazSie(page: Page, cel: Locator, opis: string) {
  try {
    await expect(cel).toBeVisible({ timeout: 15_000 });
  } catch {
    throw new Error(`Nie widać: ${opis}.\n${await coWidac(page)}`);
  }
}

/**
 * Doprowadza otwarty mecz do stanu „nie jestem zapisany".
 *
 * PO CO. Baza jest jedna na cały przebieg, a każdy zapisujący się test sprząta
 * po sobie sam (`wypiszSie`) — dopóki nie padnie WCZEŚNIEJ. Wtedy zostaje
 * zapisany, a ponowienie i drugi rozmiar okna zastają stan, w którym paska
 * z „Dołącz" nie ma wcale, bo `joinBarVisible` chowa go uczestnikowi.
 *
 * Objawem jest wtedy „nie ma przycisku", a przyczyną — poprzednia porażka
 * tego samego testu. Realnie kosztowało to dwa przebiegi CI i wyglądało jak
 * zepsuty przycisk: dopiero zrzut treści strony pokazał „Jesteś na liście
 * rezerwowej". Ten helper odcina kaskadę — jedna zepsuta rzecz ma dawać jedną
 * czerwoną kropkę, nie trzy.
 */
async function niezapisany(page: Page) {
  const wyjscie = page.getByRole('button', { name: WYJSCIE_ZE_SKLADU });
  if (await wyjscie.isVisible().catch(() => false)) await wypiszSie(page);
}

async function uspokoj(page: Page) {
  await page.addStyleTag({
    content: `*, *::before, *::after {
      animation-duration: 0s !important; animation-delay: 0s !important;
      transition-duration: 0s !important; transition-delay: 0s !important;
    }
    * { caret-color: transparent !important; }`,
  });
  await page.evaluate(() => document.fonts?.ready);
}

/** Logowanie przez formularz, nie przez podłożenie tokenu — chodzi o to, żeby
 *  przejść tę samą drogą co człowiek. Gdyby logowanie się zepsuło, mamy to
 *  wiedzieć tutaj, a nie dowiadywać się z pominiętych testów. */
async function zaloguj(page: Page, konto: { email: string; haslo: string }) {
  if (!konto.haslo) throw new Error('Brak HASLO_TESTOWE: wczytaj zmienne wypisane przez skrypt stawiający stos.');
  await page.goto('/logowanie');
  await page.locator('input[type="email"]').first().fill(konto.email);
  await page.locator('input[type="password"]').first().fill(konto.haslo);
  await page.getByRole('button', { name: /zaloguj/i }).first().click();
  await page.waitForURL((url) => !url.pathname.startsWith('/logowanie'), { timeout: 20_000 });

  // Sama zmiana adresu nie dowodzi, że sesja żyje — dzwonek powiadomień
  // renderuje się WYŁĄCZNIE zalogowanemu. Bez tego sprawdzenia zepsute
  // logowanie objawiało się dopiero jako „nie ma przycisku Dołącz" kilka
  // linijek dalej, w zupełnie niewinnym teście.
  try {
    await expect(page.getByRole('button', { name: /powiadomienia/i }).first())
      .toBeVisible({ timeout: 15_000 });
  } catch (e) {
    const widok = await page.evaluate(() => document.body.innerText.slice(0, 400));
    throw new Error(
      `Logowanie nie dało sesji (brak dzwonka powiadomień).\n`
      + `Adres: ${page.url()}\nCo widać:\n---\n${widok}\n---`,
    );
  }

  // Okno „Zanim zaczniesz — kim jesteś?" (`PostSignupRoleModal`) wyskakuje
  // świeżo założonym kontom i przykrywa całą stronę. Konta testowe są w bazie
  // od chwili seeda, więc dla przeglądarki wyglądają na świeże. Odklikujemy je
  // znacznikiem, którego używa sam komponent — zamiast klikać w okno, bo klik
  // wybrałby rolę i zmienił stan, o którym test nic nie wie.
  await page.evaluate(() => {
    const raw = Object.keys(localStorage).find((k) => k.startsWith('sb-'));
    try {
      const uid = raw ? JSON.parse(localStorage.getItem(raw)!)?.user?.id : null;
      if (uid) localStorage.setItem(`bojo:onboarding-rola:${uid}`, '1');
    } catch { /* brak sesji w localStorage — okno i tak się nie pokaże */ }
  });
}

/**
 * Otwiera stronę meczu i UPEWNIA SIĘ, że dane doszły.
 *
 * Powód istnienia: przez pięć przebiegów w CI wszystkie scenariusze padały
 * na „nie ma przycisku Dołącz", co jest objawem, nie przyczyną. Log z Actions
 * widać tylko od końca, więc diagnostyka wypisana na początku zadania była
 * nieosiągalna. Ten helper wkleja to, co REALNIE widzi przeglądarka, wprost
 * w treść błędu — a błędy Playwright drukuje na końcu logu.
 */
// `zakladka`: someone outside the match lands on Info since 2026-12-08
// (owner: after an invite the questions are when and where), so tests that
// check the squad as an outsider ask for Skład explicitly.
async function otworzMecz(page: Page, id: string, zakladka?: 'sklad') {
  await page.goto(`/wydarzenia/${id}${zakladka ? `?tab=${zakladka}` : ''}`);
  const licznik = page.locator('text=/\\d+ \\/ \\d+/').first();
  try {
    await expect(licznik).toBeVisible({ timeout: 15_000 });
  } catch (e) {
    const widok = await page.evaluate(() => document.body.innerText.slice(0, 400));
    // Kluczowe rozróżnienie: czy meczu NIE MA w bazie, czy jest, ale
    // aplikacja go nie widzi. Pytamy API wprost, z tej samej przeglądarki.
    // `process.env` nie istnieje w przeglądarce — adres i klucz przekazujemy
    // z procesu testu (Node), gdzie zmienne z GITHUB_ENV są dostępne.
    const zApi = await page.evaluate(async ({ mecz, url, key }) => {
      if (!url || !key) return 'brak NEXT_PUBLIC_SUPABASE_* w procesie testu';
      try {
        const r = await fetch(
          `${url}/rest/v1/events?id=eq.${mecz}&select=id,title,visibility`,
          { headers: { apikey: key, Authorization: `Bearer ${key}` } },
        );
        return `${r.status} ${(await r.text()).slice(0, 200)}`;
      } catch (err) {
        return `fetch padł: ${(err as Error).message}`;
      }
    }, {
      mecz: id,
      url: process.env.NEXT_PUBLIC_SUPABASE_URL,
      key: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    });
    throw new Error(
      `Strona meczu nie pokazała licznika miejsc.\n`
      + `Adres: ${page.url()}\n`
      + `API dla tego meczu: ${zApi}\n`
      + `Co widać na stronie:\n---\n${widok}\n---`,
    );
  }
}

test.describe('dołączanie do meczu', () => {
  // W-1 (docs/faza1-przejscie-e2e-plan.md). JEDYNY test w repo, który wchodzi
  // jak człowiek z linku na WhatsAppie: bez konta i BEZ zgody na cookies —
  // każdy inny test ustawia ją przed wejściem albo klika szybciej niż w 6 s.
  // Baner (`z-50`) wyskakiwał po 6 sekundach nad paskiem „Dołącz bez konta”
  // (`z-30`) i przykrywał go w całości. Ten test ma takim zostać: nie
  // dopisuj tu `bojo_cookie_consent_v1`.
  test('pierwsza wizyta z linku: po 7 s „Dołącz bez konta” da się kliknąć', async ({ page }) => {
    await otworzMecz(page, MECZ.wolneMiejsca);
    await page.waitForTimeout(7_000);
    const dolacz = page.getByRole('button', { name: /dołącz bez konta/i });
    await expect(dolacz).toBeVisible();
    // `trial` sprawdza wszystko, co sprawdza prawdziwy klik (widoczny,
    // stabilny, NIC GO NIE PRZYKRYWA), ale niczego nie zapisuje — więc test
    // nie potrzebuje `zeSprzataniem()`.
    await dolacz.click({ trial: true, timeout: 5_000 });
    await expect(page.getByRole('dialog', { name: 'Informacja o cookies' })).toHaveCount(0);
  });

  test('wolne miejsca — wchodzi do składu i komunikat to potwierdza', async ({ page }) => {
    await zaloguj(page, KONTA.gracz);
    await otworzMecz(page, MECZ.wolneMiejsca);
    await niezapisany(page);
    await uspokoj(page);

    // Karta licznika ma od 2026-12-04 stały znacznik `data-licznik-meczu`:
    // szukanie jej po klasie `rounded-2xl` pękło przy zmianie wyglądu.
    const licznik = page.locator('[data-licznik-meczu]').filter({ hasText: '2 / 10' });
    await expect(licznik).toBeVisible();
    await zaslonPaskamiDolnymi(page, () => expect(licznik).toHaveScreenshot('licznik-przed-dolaczeniem.png'));

    await page.getByRole('button', { name: /^Dołącz/ }).first().click();
    await page.getByRole('button', { name: /zapisz mnie/i }).click();

    // Sedno: komunikat mówi o SKŁADZIE, nie o rezerwie. Od 2026-12-21
    // (przegląd Lovable, P2) to okno z terminem i kalendarzem, nie dymek.
    const okno = page.locator('[data-okno-po-zapisie]');
    await expect(okno.getByRole('heading', { name: 'Jesteś w składzie' })).toBeVisible();
    await okno.getByRole('button', { name: 'Gotowe, pokaż mecz' }).click();
    await expect(okno).toHaveCount(0);
    await expect(tresc(page).getByText('3 / 10')).toBeVisible();
    // Od 2026-12-04 status mówi karta „Grasz" na górze strony, a wyjście
    // stoi jako przycisk NA DOLE zakładki Skład, nie w pasku przyklejonym do
    // ekranu (decyzja właściciela, jak na makiecie). Sprawdzamy oba końce:
    // jest status i jest JEDNO wyjście.
    await expect(tresc(page).locator('[data-status-meczu]').filter({ hasText: /Grasz/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Wypisz się z meczu' })).toHaveCount(1);
    await bezChmurki(page);
    await uspokoj(page);
    const po = page.locator('[data-licznik-meczu]').filter({ hasText: '3 / 10' });
    await zaslonPaskamiDolnymi(page, () => expect(po).toHaveScreenshot('licznik-po-dolaczeniu.png'));

    await wypiszSie(page);
    await expect(tresc(page).getByText('2 / 10')).toBeVisible();
  });

  test('komplet — komunikat mówi WPROST o rezerwie', async ({ page }) => {
    await zaloguj(page, KONTA.gracz);
    await otworzMecz(page, MECZ.komplet);
    await niezapisany(page);
    await uspokoj(page);

    // Napis skrócony do „Komplet: na rezerwę", gdy obok stanął „Obserwuj"
    // (dwa przyciski w jednym pasku muszą się zmieścić na telefonie).
    await klik(page, /komplet: na rezerwę/i);
    await klik(page, /zapisz mnie/i);

    // Zapis do bazy jest już zrobiony — od tego miejsca sprzątanie MUSI się
    // wykonać niezależnie od wyniku asercji (patrz `zeSprzataniem`).
    await zeSprzataniem(async () => {
      // Regresja z tej sesji: mówiło „Dołączyłeś do meczu!" komuś na rezerwie.
      // Sprawdzamy OBA miejsca, w których to zdanie pada — chmurka i karta
      // rozjeżdżały się już wcześniej i każde z nich może się zepsuć osobno.
      await expect(chmurka(page).getByText(/liście rezerwowej/i)).toBeVisible();
      const karta = tresc(page).getByText(/jesteś na liście rezerwowej/i)
        .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
      await expect(karta).toBeVisible();
      await expect(tresc(page).getByText(/nie masz miejsca w składzie/i)).toBeVisible();
      await bezChmurki(page);
      await uspokoj(page);
      await zaslonPaskamiDolnymi(page, () => expect(karta).toHaveScreenshot('karta-rezerwy.png'));
    }, () => wypiszSie(page));
  });
});

test.describe('miejsca dla bramkarzy — dwa tryby obok siebie', () => {
  // Ta para to całe zgłoszenie o „trzynastym graczu": ten sam skład,
  // przeciwny wynik, różnica wyłącznie w trybie miejsc.
  test('rezerwacja — zawodnik z pola dostaje ostrzeżenie przed zapisem', async ({ page }) => {
    await zaloguj(page, KONTA.gracz);
    await otworzMecz(page, MECZ.rezerwacjaBr, 'sklad');
    await uspokoj(page);

    // Since the 2026-12-07 audit a full field reads as "Wolne tylko N miejsca
    // dla bramkarzy" instead of the old "pole: komplet · N dla bramkarzy".
    const licznik = page.locator('[data-licznik-meczu]').filter({ hasText: /Wolne tylko .*bramkarz/i });
    await expect(licznik).toBeVisible();
    await zaslonPaskamiDolnymi(page, () => expect(licznik).toHaveScreenshot('bramkarze-rezerwacja-licznik.png'));

    await page.getByRole('button', { name: /^Dołącz/ }).first().click();
    await expect(page.getByText(/w polu jest już komplet/i)).toBeVisible();
    await expect(page.getByText(/listę rezerwową/i)).toBeVisible();
    await uspokoj(page);
    // Maska na termin: ten zrzut łapie też kartę „Kiedy i gdzie" pod oknem,
    // a data w seedzie liczy się jako ODSTĘP od dnia uruchomienia. Bez maski
    // ten sam, niezmieniony widok meldował „zmianę wyglądu" codziennie —
    // dokładnie ta zgnilizna, o której mówi AGENTS.md.
    await zaslonPaskamiDolnymi(page, () => expect(page.getByRole('dialog').or(page.locator('.fixed.inset-0').last()))
      .toHaveScreenshot('bramkarze-rezerwacja-okno.png', {
        mask: [page.locator('[data-termin-meczu]')],
      }));
    // Zamykamy okno bez zapisu — ten test celowo NIC nie zmienia w bazie,
    // sprawdza wyłącznie ostrzeżenie przed zapisem.
    await page.keyboard.press('Escape');
  });

  test('wspólna pula — ten sam skład, zawodnik wchodzi bez ostrzeżenia', async ({ page }) => {
    await zaloguj(page, KONTA.gracz);
    await otworzMecz(page, MECZ.wspolnaPula);
    await uspokoj(page);

    const licznik = page.locator('[data-licznik-meczu]').filter({ hasText: /dla wszystkich ról/i });
    await expect(licznik).toBeVisible();
    await zaslonPaskamiDolnymi(page, () => expect(licznik).toHaveScreenshot('bramkarze-wspolna-licznik.png'));

    await page.getByRole('button', { name: /^Dołącz/ }).first().click();
    await expect(page.getByText(/w polu jest już komplet/i)).toHaveCount(0);
    // Tak samo jak wyżej: okno zamykamy bez zapisu, żeby skład został nietknięty.
    await page.keyboard.press('Escape');
  });
});

test.describe('organizator', () => {
  test('prośby o akceptację — plakietka na /moje-gry i decyzja na meczu', async ({ page }) => {
    await zaloguj(page, KONTA.organizator);

    await page.goto('/moje-gry');
    await uspokoj(page);
    // Sekcja „Czekają na Twoją decyzję" nie istnieje — po podziale wg relacji
    // (2026-08-27) prośby są plakietką NA KARCIE meczu, nie osobnym nagłówkiem.
    await expect(page.getByText(/2 prośby/i)).toBeVisible();

    await otworzMecz(page, MECZ.doAkceptacji);
    await uspokoj(page);
    // Sekcja próśb — bez dat, więc nadaje się na wzorzec.
    const prosby = page.getByText(/czeka na akceptację|prośby o dołączenie/i).first()
      .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
    await zaslonPaskamiDolnymi(page, () => expect(prosby).toHaveScreenshot('prosby-organizator.png'));
  });

  test('kolejka rezerwowa z przyciskiem „Do składu"', async ({ page }) => {
    await zaloguj(page, KONTA.organizator);
    await otworzMecz(page, MECZ.kolejka);
    await uspokoj(page);

    await expect(page.getByText(/rezerwa: kolejka/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /do składu/i }).first()).toBeVisible();
    const kolejka = page.getByText(/rezerwa: kolejka/i)
      .locator('xpath=ancestor::div[1]');
    await zaslonPaskamiDolnymi(page, () => expect(kolejka).toHaveScreenshot('kolejka-organizator.png'));
  });
});

test.describe('płatności', () => {
  test('bez wyboru metody nie da się zapisać', async ({ page }) => {
    await zaloguj(page, KONTA.gracz);
    await otworzMecz(page, MECZ.platny);
    await uspokoj(page);

    await page.getByRole('button', { name: /^Dołącz/ }).first().click();
    const zapisz = page.getByRole('button', { name: /zapisz mnie/i });
    await expect(zapisz).toBeDisabled();
    await expect(page.getByText(/wybierz sposób płatności/i)).toBeVisible();

    await page.getByRole('button', { name: /^BLIK$/i }).click();
    await expect(zapisz).toBeEnabled();
  });
});

test.describe('obserwowanie', () => {
  test('obserwujący nie trafia na listę rezerwową', async ({ page }) => {
    await zaloguj(page, KONTA.drugiGracz);
    await otworzMecz(page, MECZ.wolneMiejsca);
    await uspokoj(page);

    await page.getByRole('button', { name: /^Obserwuj$/i }).click();
    await expect(chmurka(page).getByText(/obserwujesz ten mecz/i)).toBeVisible();
    await expect(tresc(page).getByText('Obserwujesz ten mecz', { exact: true })).toBeVisible();

    // Regresja z tej sesji: obserwujący siedzi w bazie z `is_reserve = true`
    // i przez to pokazywał się w kolejce rezerwowej.
    await expect(tresc(page).getByText(/rezerwa: kolejka/i)).toHaveCount(0);

    // Dwa kliknięcia, nie jedno: karta ma krótkie „Przestań", a rezygnacja
    // przechodzi przez to samo okno potwierdzenia co wypisanie się ze składu
    // (tam przycisk nazywa się „Przestań obserwować").
    await page.getByRole('button', { name: /^Przestań$/i }).first().click();
    await page.getByRole('button', { name: /^Przestań obserwować$/i }).click();
    await expect(page.getByRole('button', { name: /^Obserwuj$/i })).toBeVisible({ timeout: 15_000 });
  });
});

test.describe('okna na telefonie', () => {
  test('okno wypisania jest nad paskiem nawigacji i da się kliknąć', async ({ page }, info) => {
    test.skip(!info.project.name.includes('telefon'), 'dotyczy tylko widoku telefonu');

    await zaloguj(page, KONTA.organizator);
    await otworzMecz(page, MECZ.wolneMiejsca);
    await uspokoj(page);

    await klik(page, WYJSCIE_ZE_SKLADU);
    // Gdyby okno siedziało pod paskiem, Playwright zgłosi „intercepts pointer
    // events" właśnie tutaj — to jest test na tę konkretną regresję.
    // `exact`, bo w oknie stoi teraz także „Wypisz mnie, ale obserwuj" —
    // wzorzec bez kotwicy trafiał w oba i Playwright przerywał na strict mode.
    const potwierdz = page.getByRole('button', { name: 'Wypisz mnie', exact: true });
    await pokazSie(page, potwierdz, 'potwierdzenie „Wypisz mnie" w oknie');
    // Klikalność potwierdzenia to sedno tej regresji: gdyby okno siedziało pod
    // paskiem nawigacji, Playwright zgłosiłby „intercepts pointer events".
    await expect(potwierdz).toBeEnabled();
    const okno = potwierdz.locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
    await expect(okno).toHaveScreenshot('okno-wypisania-telefon.png');
  });
});

/* ── Stany meczu, w których NIE DA SIĘ dołączyć ─────────────────────────── */

test.describe('mecz w stanie szczególnym', () => {
  // Wspólny mianownik: człowiek wchodzi z linku i musi od razu zrozumieć,
  // dlaczego nie widzi przycisku „Dołącz". Brak komunikatu w którymkolwiek
  // z tych trzech przypadków wygląda jak zepsuta strona.

  test('odwołany — baner zamiast zapisu', async ({ page }) => {
    await zaloguj(page, KONTA.gracz);
    await otworzMecz(page, MECZ.odwolany);
    await uspokoj(page);

    const baner = tresc(page).getByText('Mecz odwołany', { exact: true })
      .locator('xpath=ancestor::div[contains(@class,"rounded-xl")][1]');
    await expect(baner).toBeVisible();
    await expect(tresc(page).getByText(/został odwołany przez organizatora/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /^Dołącz/ })).toHaveCount(0);
    await zaslonPaskamiDolnymi(page, () => expect(baner).toHaveScreenshot('mecz-odwolany-baner.png'));
  });

  test('prywatny — plakietka mówi, że mecz nie jest na liście', async ({ page }) => {
    await zaloguj(page, KONTA.gracz);
    await otworzMecz(page, MECZ.prywatny);
    await uspokoj(page);

    // Match features are back on Skład since 2026-12-13 (Info tab folded in).
    await expect(tresc(page).getByText('Prywatny', { exact: true }).first()).toBeVisible();
  });

  test('zagrany — po meczu nie ma czego dołączać', async ({ page }) => {
    await zaloguj(page, KONTA.gracz);
    await otworzMecz(page, MECZ.zagrany);
    await uspokoj(page);

    await expect(page.getByRole('button', { name: /^Dołącz/ })).toHaveCount(0);
    // Skład zagranego meczu nadal ma być widoczny — to jest pamięć o meczu,
    // a nie martwa strona.
    await expect(tresc(page).getByText('3 / 10')).toBeVisible();
  });
});

/* ── Udostępnianie ──────────────────────────────────────────────────────── */

test.describe('udostępnianie meczu', () => {
  test('„Kopiuj tekst" w karcie „Brakuje N" potwierdza skopiowanie', async ({ page, context }) => {
    // Bez tego pozwolenia `navigator.clipboard.writeText()` rzuca wyjątkiem
    // i przycisk milczy — co wyglądałoby na regresję, a byłoby ustawieniem
    // przeglądarki testowej.
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    // ORGANIZATOR, nie gracz. Panel „Zaproś" renderuje się WYŁĄCZNIE
    // komuś, kto jest w środku (`myParticipation || isOwner || myDelegate`) —
    // dla kogoś z zewnątrz nie ma go wcale, więc poprzednia wersja tego testu
    // czekała 30 sekund na przycisk, którego nie mogło być.
    // Napisu „Kopiuj link" też już nie ma: taki stoi w karcie „Mecz gotowy",
    // widocznej tylko przez pierwszą minutę po utworzeniu meczu.
    await zaloguj(page, KONTA.organizator);
    await otworzMecz(page, MECZ.wolneMiejsca);
    await uspokoj(page);

    // Karta po atrybucie, nie po tytule i `ancestor::div[1]`. Tamten lokator
    // zakładał, że tytuł jest BEZPOŚREDNIM dzieckiem karty — założenie padło,
    // gdy przyciski („Udostępnij", „Kopiuj", „Zaproś z grupy", „Otwórz dla
    // okolicy") przestały mieścić się w jednej linii na telefonie i tytuł
    // dostał własny wiersz. Lokator łapał wtedy sam nagłówek i szukał
    // przycisku „Kopiuj" tam, gdzie go z definicji nie ma.
    // Since 2026-12-21 (Lovable review, P3) the organiser of a match with
    // free places sees the "Brakuje N" card instead of the "Zaproś" panel:
    // the same link, QR and invite, plus a ready message with the number.
    const panel = tresc(page).locator('[data-brakuje-do-kompletu]');
    await pokazSie(page, panel, 'karta „Brakuje N"');
    await expect(panel.locator('[data-tekst-brakujacych]')).toContainText('Brakuje nam');
    await panel.getByRole('button', { name: 'Kopiuj tekst', exact: true }).click();
    // Potwierdzenie siedzi w SAMYM przycisku („Skopiowano"), nie w chmurce.
    await pokazSie(page, panel.getByRole('button', { name: 'Skopiowano', exact: true }),
      'potwierdzenie „Skopiowano" na przycisku kopiowania');
  });
});

/* ── Moje gry: jedna lista, historia w profilu ─────────────────────────── */

test.describe('moje gry', () => {
  // Od 2026-12-05 „Moje mecze” nie mają zakładek (decyzja właściciela):
  // zaproszenia, mecze, obserwowane i mecze ekipy to sekcje jednej listy,
  // a historia przeszła do profilu (`/profil/historia`).
  test('jedna lista, bez paska zakładek', async ({ page }) => {
    await zaloguj(page, KONTA.organizator);
    await page.goto('/moje-gry');
    await expect(tresc(page).getByRole('heading', { name: 'Moje mecze' })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('button', { name: 'Najbliższe' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Historia' })).toHaveCount(0);
  });

  test('historia w profilu — stan pusty ma własny komunikat', async ({ page }) => {
    // `drugiGracz`, nie `gracz`. Konto `gracz` siedzi w składzie W11 — meczu
    // płatnego, KTÓRY JUŻ SIĘ ODBYŁ — więc jego historia nie jest pusta.
    // `drugiGracz` jest w tym pliku kontem „kogoś z zewnątrz" i seed nie
    // wpisuje go do żadnego meczu.
    await zaloguj(page, KONTA.drugiGracz);
    await page.goto('/profil');
    await tresc(page).getByRole('link', { name: 'Historia meczów' }).click();
    await expect(page).toHaveURL(/\/profil\/historia$/, { timeout: 20_000 });
    await expect(page.getByText('Brak historii meczów')).toBeVisible({ timeout: 20_000 });
    await uspokoj(page);
    await zaslonPaskamiDolnymi(page, () => expect(page.getByText('Brak historii meczów')
      .locator('xpath=ancestor::div[1]')).toHaveScreenshot('profil-historia-pusto.png'));
  });

  test('stare adresy zakładek prowadzą tam, gdzie dziś jest treść', async ({ page }) => {
    await zaloguj(page, KONTA.gracz);
    await page.goto('/moje-gry?tab=historia');
    await expect(page).toHaveURL(/\/profil\/historia$/, { timeout: 20_000 });
    await page.goto('/moje-gry?tab=zaproszenia');
    await expect(page).toHaveURL(/\/moje-gry$/, { timeout: 20_000 });
    await page.goto('/moje-gry?tab=obserwowane');
    await expect(page).toHaveURL(/\/moje-gry$/, { timeout: 20_000 });
  });
});

/* ── Grupy ──────────────────────────────────────────────────────────────── */

test.describe('grupy', () => {
  test('bez grup — zachęta zamiast pustki', async ({ page }) => {
    await zaloguj(page, KONTA.gracz);
    await page.goto('/grupy');
    // Produkt mówi „ekipa", nie „grupa" — trasa i kod zostały, treść nie.
    const pusto = page.getByText('Nie masz jeszcze ekipy');
    await expect(pusto).toBeVisible({ timeout: 20_000 });
    await uspokoj(page);
    await zaslonPaskamiDolnymi(page, () => expect(pusto.locator('xpath=ancestor::div[1]')).toHaveScreenshot('grupy-pusto.png'));
  });

  test('zły kod grupy — komunikat, nie cisza', async ({ page }) => {
    await zaloguj(page, KONTA.gracz);
    await page.goto('/grupy');
    // Pole na kod przeniosło się do arkusza na dole ekranu. Wejście zależy od
    // tego, czy masz już jakąś ekipę: bez ekip jest „Mam kod" w pustym stanie,
    // z ekipami — „Masz kod zaproszenia?" pod listą. To konto nie ma żadnej.
    await expect(page.getByText('Nie masz jeszcze ekipy')).toBeVisible({ timeout: 20_000 });
    await klik(page, /^Mam kod$/);
    await expect(page.getByText('Masz kod zaproszenia?')).toBeVisible();

    await page.getByPlaceholder('K7QP4B').fill('ZZZZZZ');
    await klik(page, /^Dołącz$/);
    // Cichy brak reakcji na zły kod to dokładnie ten rodzaj błędu, który
    // trudno zauważyć ręcznie — wygląda jak „przycisk nic nie robi".
    // Treść niesie WPROST baza: `dolacz_do_grupy_kodem` (migracja 094) rzuca
    // „Nie ma grupy o tym kodzie", a `KodGrupySheet` podaje `e.message` do
    // toasta bez przepisywania. Test zgadywał wcześniej inne brzmienie.
    await pokazSie(page, chmurka(page).getByText(/nie ma grupy o tym kodzie/i),
      'chmurka z komunikatem o nieznanym kodzie');
    await uspokoj(page);
    await expect(chmurka(page)).toHaveScreenshot('grupy-zly-kod.png');
  });
});

/* ── Powiadomienia ──────────────────────────────────────────────────────── */

test.describe('powiadomienia', () => {
  test('dzwonek otwiera panel', async ({ page }) => {
    await zaloguj(page, KONTA.drugiGracz);
    await page.goto('/mapa?gry=1');
    await page.getByRole('button', { name: /powiadomienia/i }).first().click();
    await expect(page.getByText('Powiadomienia', { exact: true })).toBeVisible();
    await uspokoj(page);
    const panel = page.getByText('Powiadomienia', { exact: true })
      .locator('xpath=ancestor::div[2]');
    await zaslonPaskamiDolnymi(page, () => expect(panel).toHaveScreenshot('panel-powiadomien.png'));
  });
});

/* ── Kreator meczu ──────────────────────────────────────────────────────── */

test.describe('kreator meczu', () => {
  test('krok pierwszy — wybór sportu', async ({ page }) => {
    await zaloguj(page, KONTA.organizator);
    await page.goto('/wydarzenia/nowe');
    await expect(page.getByRole('button', { name: /dalej/i }).first()).toBeVisible({ timeout: 20_000 });
    await uspokoj(page);
    // CAŁA STRONA, ale Z ZASŁONIĘTĄ DATĄ.
    //
    // Komentarz stał tu w brzmieniu „krok 1 nie ma w sobie żadnej daty ani
    // liczby z bazy, więc cała strona nadaje się na wzorzec" — i było to
    // prawdą do 2026-08-22, gdy krok pierwszy pytał o sport i miejsce.
    // Po zamianie kroków (termin przed lokalizacją) na tym ekranie stoi pole
    // daty z wartością domyślną JUTRO, a od 2026-09-09 także zdanie
    // „czwartek, 10 września · jutro". Obie wartości zmieniają się z dnia na
    // dzień, więc wzorzec przyjęty dowolnego dnia pada nazajutrz — i padał,
    // wyglądając za każdym razem na świeżą zmianę wyglądu.
    //
    // `mask` zamiast rezygnacji z `fullPage`: reszta kroku (przełączniki,
    // stepper, układ) dalej jest pod ochroną, a jedyne ruchome miejsce
    // zostaje zamalowane. To jest ta sama zasada, którą nagłówek tego pliku
    // formułuje jako „zrzuty obejmują FRAGMENTY bez daty".
    await expect(page).toHaveScreenshot('kreator-krok-1.png', {
      fullPage: true,
      mask: [page.locator('[data-pole-daty]')],
    });
  });
});

/* ── Płatności: całe okno, nie tylko przycisk ───────────────────────────── */

test.describe('okno płatności', () => {
  test('wybór metody — wzorzec okna', async ({ page }) => {
    await zaloguj(page, KONTA.gracz);
    await otworzMecz(page, MECZ.platny);
    await uspokoj(page);

    await page.getByRole('button', { name: /^Dołącz/ }).first().click();
    await expect(page.getByText(/wybierz sposób płatności/i)).toBeVisible();
    await uspokoj(page);
    const okno = page.getByText(/wybierz sposób płatności/i)
      .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
    await expect(okno).toHaveScreenshot('okno-platnosci.png');
    await page.keyboard.press('Escape');
  });
});

/* ── Prośba o dołączenie, od strony gracza ──────────────────────────────── */

test.describe('prośba o dołączenie', () => {
  test('gracz widzi, na co czeka i jak się o tym dowie', async ({ page }) => {
    await zaloguj(page, KONTA.gracz);
    await otworzMecz(page, MECZ.doAkceptacji);
    await uspokoj(page);

    await page.getByRole('button', { name: /^Dołącz|poproś/i }).first().click();
    const zapisz = page.getByRole('button', { name: /zapisz mnie|wyślij prośbę/i }).first();
    if (await zapisz.isVisible().catch(() => false)) await zapisz.click();

    // Prośba jest już w bazie — sprzątanie MUSI się wykonać niezależnie od
    // wyniku asercji, inaczej wisi na kolejny przebieg I na drugi projekt,
    // który chodzi po tej samej bazie równolegle (patrz `zeSprzataniem`).
    await zeSprzataniem(async () => {
      await expect(chmurka(page).getByText(/wysłano prośbę o dołączenie/i)).toBeVisible();
      const kafel = tresc(page).getByText('Oczekujesz na akceptację', { exact: true })
        .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
      await expect(kafel).toBeVisible();
      // „Skąd będę wiedział, że zaakceptował?" — to zdanie jest odpowiedzią
      // i ma zostać na ekranie.
      await expect(kafel.getByText(/dostaniesz\s+powiadomienie w Bojo/i)).toBeVisible();
      await bezChmurki(page);
      await uspokoj(page);
      await zaslonPaskamiDolnymi(page, () => expect(kafel).toHaveScreenshot('oczekuje-na-akceptacje.png'));
    }, async () => {
      await page.getByRole('button', { name: /^Anuluj$/ }).click();
      await expect(tresc(page).getByText('Oczekujesz na akceptację', { exact: true }))
        .toHaveCount(0, { timeout: 15_000 });
    });
  });
});

/* ── Skład: kto jest kim ────────────────────────────────────────────────── */

test.describe('skład', () => {
  test('zawodnik z pola ma własne oznaczenie, tak jak bramkarz', async ({ page }) => {
    // Zgłoszenie wprost: „gracz z pola ma mieć analogiczne oznaczenie jak
    // bramkarz ma BR". Bez tego lista wyglądała, jakby oznaczenie miały
    // wyłącznie bramkarze, a reszta była nieopisana.
    //
    // GRACZ, nie organizator — mimo że organizatorowi lista rozwija się sama.
    // Skład renderuje się w DWÓCH wariantach: właścicielowi i osobie od składu
    // (`isOwner || canManageSquad`) w wersji do zarządzania, gdzie wiersz to
    // `<li>` z kontrolkami i BEZ plakietki roli; wszystkim pozostałym —
    // przez `ParticipantsList`, i to tam mieszka „⚽ POLE". Testowanie tego
    // z konta organizatora sprawdzało widok, który tej plakietki nie ma.
    await zaloguj(page, KONTA.gracz);
    await otworzMecz(page, MECZ.rezerwacjaBr, 'sklad');
    await uspokoj(page);

    // Od 2026-12-04 skład jest zawsze rozwinięty (ponumerowana lista jak na
    // makiecie), więc nie ma już stosu awatarów do kliknięcia.

    // The row is the nearest ancestor that also holds the role badge, not a
    // CSS class: the 2026-12 redesign changed the row markup twice.
    const wiersz = tresc(page).getByText('Zawodnik 1', { exact: true })
      .locator('xpath=ancestor::*[.//*[@title="Zawodnik z pola"]][1]');
    await pokazSie(page, wiersz, 'wiersz składu z „Zawodnik 1"');
    await expect(wiersz.getByText(/POLE/)).toBeVisible();
    await zaslonPaskamiDolnymi(page, () => expect(wiersz).toHaveScreenshot('sklad-oznaczenie-pola.png'));
  });
});

/* ── Filtrowanie i sortowanie listy ─────────────────────────────────────── */

test.describe('lista gier — narzędzia', () => {
  // Od 2026-12-21 (przegląd Lovable, 1.2) mecze szuka się na jednym ekranie,
  // „Szukaj” (`/mapa?gry=1`); `/wydarzenia` tylko tam przekierowuje.
  test('okno filtrów', async ({ page }) => {
    await zaloguj(page, KONTA.gracz);
    await page.goto('/mapa?gry=1');
    await page.getByRole('button', { name: 'Filtry' }).click();
    const okno = page.getByRole('dialog');
    await expect(okno).toBeVisible();
    await uspokoj(page);
    await expect(okno).toHaveScreenshot('okno-filtrow.png');
  });

  test('dawna lista /wydarzenia prowadzi na „Szukaj” z tym samym sportem', async ({ page }) => {
    await page.goto('/wydarzenia?sport=koszyk%C3%B3wka&kiedy=dzisiaj');
    await page.waitForURL(/\/mapa\?/);
    const adres = new URL(page.url());
    expect(adres.searchParams.get('gry')).toBe('1');
    expect(adres.searchParams.getAll('sport')).toEqual(['koszykówka']);
    // `kiedy` na mapie nie istnieje, więc nie jedzie dalej.
    expect(adres.searchParams.has('kiedy')).toBe(false);
  });
});

/* ── Grupy: zakładanie ──────────────────────────────────────────────────── */

test.describe('nowa grupa', () => {
  test('formularz zakładania grupy', async ({ page }) => {
    await zaloguj(page, KONTA.gracz);
    await page.goto('/grupy/nowe');
    // Nie `form` ani „pierwszy input": strona nie ma elementu `form`, a
    // pierwszym `input` jest UKRYTE pole na plik (okładka ekipy) — asercja
    // widoczności padała na nim, nie na formularzu. Celujemy w pole, które
    // człowiek naprawdę wypełnia.
    await expect(page.getByPlaceholder('np. Czwartkowa gierka'))
      .toBeVisible({ timeout: 20_000 });
    await uspokoj(page);
    await expect(page).toHaveScreenshot('grupa-nowa-formularz.png', { fullPage: true });
  });
});

/* ── Profil ─────────────────────────────────────────────────────────────── */

test.describe('profil', () => {
  test('widok konta', async ({ page }) => {
    await zaloguj(page, KONTA.gracz);
    await page.goto('/profil');
    await expect(page.getByRole('button', { name: /wyloguj/i }).first())
      .toBeVisible({ timeout: 20_000 });
    await uspokoj(page);
    // Awatar i nazwa pochodzą z konta testowego, więc są stałe — cała strona
    // nadaje się na wzorzec.
    await expect(page).toHaveScreenshot('profil.png', { fullPage: true });
  });
});

/* ── Kreator meczu: dalsze kroki ────────────────────────────────────────── */

test.describe('kreator meczu — kolejne kroki', () => {
  test('bez miejsca kreator nie puszcza dalej i mówi dlaczego', async ({ page }) => {
    // KROKI ZAMIENIŁY SIĘ MIEJSCAMI: krok 1 to dziś „Kiedy" (termin ma wartości
    // domyślne — jutro, 18:00 — więc przechodzi bez dotykania), a lokalizacji
    // pilnuje dopiero krok 2 „Gdzie". Bramka jest ta sama, stoi krok dalej.
    //
    // Świadomie NIE wybieramy miejsca: wyszukiwarka boisk chodzi po sieci,
    // czyli dokładnie ten rodzaj zależności, przez który scenariusz robi się
    // kruchy. Sprawdzamy rzecz stabilną — że bramka działa i tłumaczy się.
    await zaloguj(page, KONTA.organizator);
    await page.goto('/wydarzenia/nowe');
    const dalej = page.getByRole('button', { name: /^Dalej/ });
    await expect(dalej).toBeVisible({ timeout: 20_000 });

    // Krok 1 → 2. Że naprawdę przeszliśmy, poznajemy po „Wróć": pojawia się
    // dopiero od kroku 2.
    await dalej.click();
    await expect(page.getByRole('button', { name: /wróć/i })).toBeVisible();

    // Krok 2 bez lokalizacji — nie puszcza i mówi dlaczego.
    await dalej.click();
    await expect(page.getByText(/wskaż lokalizację/i)).toBeVisible();
    // I dalej stoimy na kroku 2, nie na trzecim.
    await expect(page.getByRole('button', { name: /^Dalej/ })).toBeVisible();
  });
});

/* ── Numer BLIK: kto go widzi, a kto tylko wyjaśnienie ──────────────────── */

// Migracje `120`/`121` wyjęły numer z `events` do osobnej tabeli `event_blik`
// z własną polityką RLS, bo `events` czyta każdy — także niezalogowany. Te dwa
// scenariusze pilnują OBU stron tej zmiany przez interfejs: że numer dochodzi
// do kogoś ze składu (czyli osadzenie `event_blik(blik_phone)` działa) i że
// osoba spoza składu dostaje zdanie wyjaśniające zamiast pustki. Drugie jest
// łatwe do zepsucia: warunek renderowania nie może pytać o sam numer, bo
// wtedy wyjaśnienie znika dokładnie przed tym, komu jest potrzebne.
//
// OD 2026-09-13 OBA PATRZĄ W ZAKŁADKĘ ROZLICZENIA, nie w nagłówek meczu —
// tam zeszła karta „Jak zapłacić" razem z resztą informacji o płatności
// (nagłówek powtarzał to, co i tak widać niżej). Asercje są te same, zmieniło
// się wyłącznie miejsce; ta zmiana wyszła właśnie z tej bramki, bo usunięcie
// akapitu z nagłówka zabrało wyjaśnienie osobie spoza składu.

test.describe('numer BLIK', () => {
  test('uczestnik widzi numer', async ({ page }) => {
    await zaloguj(page, KONTA.gracz);
    await otworzMecz(page, MECZ.platnyZagrany);
    await klik(page, 'Rozliczenia', { exact: true });
    await uspokoj(page);

    // Mecz jest z wczoraj, więc reguła „dopiero na godzinę przed" (canSeeBlikPhone)
    // przepuszcza numer — patrz komentarz przy W11 w seed_wizualne.sql.
    await expect(tresc(page).getByText('555111222').first()).toBeVisible();
  });

  test('ktoś spoza składu nie widzi rozliczeń ani numeru', async ({ page }) => {
    // Since 2026-12-07 a stranger has no Rozliczenia tab at all (nothing to
    // settle), so the number can't leak through it either. The join dialog
    // still says when the number shows up (next test).
    await zaloguj(page, KONTA.drugiGracz);
    await otworzMecz(page, MECZ.platnyZagrany);
    await uspokoj(page);

    await expect(page.getByRole('button', { name: 'Rozliczenia', exact: true })).toHaveCount(0);
    await expect(tresc(page).getByText('555111222')).toHaveCount(0);
  });

  test('okno dołączania mówi, kiedy numer się pokaże', async ({ page }) => {
    await zaloguj(page, KONTA.drugiGracz);
    await otworzMecz(page, MECZ.platny);
    await uspokoj(page);

    await page.getByRole('button', { name: /^Dołącz/ }).first().click();
    await page.getByRole('button', { name: /^BLIK$/i }).click();
    // Dawniej w tym miejscu stał numer telefonu organizatora, pokazywany
    // każdemu, kto otworzył okno — łącznie z osobą, która się nie zapisze.
    // Y-3: numer widać dopiero godzinę przed meczem (migracja 163), nie od
    // razu po zapisaniu — tekst to mówi wprost.
    await expect(page.getByText(/numer do BLIKA zobaczysz na godzinę przed meczem/i)).toBeVisible();
  });
});

/* ── Rozmowa meczu ──────────────────────────────────────────────────────── */

// Rozmowa jest od migracji `120` domknięta REGUŁĄ W BAZIE, nie tylko warunkiem
// w komponencie. Tu sprawdzamy to od strony użytkownika: uczestnik czyta i
// pisze, ktoś spoza składu nie ma nawet zakładki. Asercji na treść cudzej
// wiadomości u obcego świadomie NIE ma — gdyby zakładka zniknęła, a dane
// dalej wychodziły, test i tak by tego nie zobaczył; od tego jest
// `supabase/test/rls.sql`, który pyta bazę wprost.

test.describe('rozmowa meczu', () => {
  test('uczestnik czyta i pisze', async ({ page }) => {
    await zaloguj(page, KONTA.gracz);
    await otworzMecz(page, MECZ.zRozmowa);
    await uspokoj(page);

    // Nie `/^Rozmowa$/`: przy nieprzeczytanych wiadomościach nazwa przycisku
    // to „Rozmowa 1" (plakietka jest w środku), więc kotwica na końcu
    // odpadałaby dokładnie wtedy, gdy jest co czytać.
    await page.getByRole('button', { name: /^Rozmowa/ }).click();
    await expect(page.getByText(/Parkujemy od strony szkoły/i)).toBeVisible();

    // Znacznik czasu w treści, bo baza żyje przez cały przebieg i te same
    // scenariusze lecą w dwóch rozmiarach okna — bez tego druga runda
    // szukałaby wiadomości, których jest już kilka.
    const tresc_ = `test ${Date.now()}`;
    await page.getByPlaceholder(/Napisz do uczestników/i).fill(tresc_);
    await page.getByRole('button', { name: /^Wyślij$/i }).click();
    await expect(page.getByText(tresc_)).toBeVisible({ timeout: 15_000 });
  });

  test('cudzą wiadomość da się zgłosić, a zablokowana osoba znika z rozmowy', async ({ page }) => {
    await zaloguj(page, KONTA.gracz);
    await otworzMecz(page, MECZ.zRozmowa);
    await uspokoj(page);
    await page.getByRole('button', { name: /^Rozmowa/ }).click();
    const cudza = page.getByText(/Parkujemy od strony szkoły/i);
    await expect(cudza).toBeVisible();

    const okno = page.getByRole('dialog', { name: 'Zgłoś treść' });
    await zeSprzataniem(async () => {
      await page.getByRole('button', { name: /^Zgłoś:/ }).first().click();
      await okno.getByText('Spam albo oszustwo').click();
      await okno.getByText(/^Zablokuj też/).click();
      await okno.getByRole('button', { name: 'Wyślij zgłoszenie' }).click();
      await expect(chmurka(page).getByText(/w ciągu 24 godzin/)).toBeVisible();
      await expect(cudza).toHaveCount(0);
    }, async () => {
      await page.goto('/profil');
      await page.getByRole('button', { name: 'Odblokuj' }).click();
      await expect(page.getByText('Zablokowane osoby')).toHaveCount(0);
    });
  });

  test('ktoś spoza składu widzi zakładkę, ale nie treść', async ({ page }) => {
    await zaloguj(page, KONTA.drugiGracz);
    await otworzMecz(page, MECZ.zRozmowa);
    await uspokoj(page);

    // Pierwsza wersja tego testu zakładała, że zakładki NIE MA. To była pomyłka
    // co do produktu, nie błąd aplikacji: `widoczneZakladkiObiekty` filtruje
    // Ustawienia, Wynik, Rozliczenia i Taktykę, ale Rozmowę pokazuje zawsze —
    // bramkowana jest TREŚĆ, zdaniem wyjaśniającym, kto ją widzi. Tak jest
    // lepiej: zakładka, która znika bez słowa, wygląda jak brak funkcji.
    await page.getByRole('button', { name: /^Rozmowa/ }).click();
    await expect(page.getByText(/Rozmowę widzą uczestnicy meczu/i)).toBeVisible();
    await expect(page.getByText(/Parkujemy od strony szkoły/i)).toHaveCount(0);
  });
});
