'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { X } from 'lucide-react';
import { useAuth, displayName } from '@/lib/auth';
import { ostatniZamierzonyCel } from '@/lib/powrotPoLogowaniu';
import { WARSTWA } from '@/lib/warstwy';
import { useJestWidget } from '@/lib/widget';
import { maJuzAktywnosc } from '@/lib/aktywnoscKonta';

/**
 * Modal wyboru roli, pokazywany raz — od razu po organicznej rejestracji
 * (bez konkretnego celu, np. dołączenia do meczu albo przejęcia wpisu
 * gościa). Cel dołączania trzymamy jako ALLOWLISTĘ neutralnych miejsc,
 * zamiast listy "kontekstów dołączania": bezpieczniejszy domyślny wynik —
 * nieznany cel NIE pokazuje modala, więc nowe ścieżki dołączania (grupa,
 * turniej, przejęcie wpisu gościa) nie muszą tu być osobno wymieniane, żeby
 * modal się nie wepchnął w środek ich flow.
 *
 * Ograniczenie do świeżych kont (utworzonych w ciągu ostatnich 10 minut)
 * chroni istniejących użytkowników przed niespodziewanym onboardingiem przy
 * pierwszym logowaniu po wdrożeniu tej funkcji.
 */
const CELE_NEUTRALNE = new Set(['/', '/wydarzenia', '/moje-gry', '/mapa', '/mapa?gry=1']);
const SWIEZOSC_MS = 10 * 60 * 1000;

/**
 * Czy pokazać okno wyboru roli. Czysta funkcja, żeby reguła miała test
 * (`__tests__/wyborRoli.test.ts`).
 *
 * NEUTRALNA MUSI BYĆ TAKŻE STRONA, NA KTÓREJ CZŁOWIEK STOI — nie tylko
 * zapamiętany cel. Cel siedzi w `sessionStorage`, a ten jest osobny dla każdej
 * karty. Gdy logowanie kończy się w INNEJ karcie (link logowania z maila,
 * aplikacja pocztowa otwierająca przeglądarkę), cel jest `null`, czyli
 * „neutralny” — i okno wyskakiwało nad kreatorem u organizatora, który
 * przyszedł z „Zorganizuj mecz”, oraz nad otwartym oknem zapisu u gracza
 * (`?dolacz=1`), z zielonym „Jestem organizatorem” wyprowadzającym go z meczu
 * (W-2, docs/faza1-przejscie-e2e-plan.md). Strona, na której się stoi, jest
 * pewniejszym sygnałem intencji niż pamięć jednej karty.
 */
export function czyPokazacWyborRoli(o: {
  sciezka: string;
  cel: string | null;
  wiekKontaMs: number;
  widziano: boolean;
  widget: boolean;
}): boolean {
  if (o.widget || o.widziano || o.wiekKontaMs >= SWIEZOSC_MS) return false;
  const celNeutralny = o.cel === null || CELE_NEUTRALNE.has(o.cel);
  return celNeutralny && CELE_NEUTRALNE.has(o.sciezka);
}

function kluczWidziano(uid: string) {
  return `bojo:onboarding-rola:${uid}`;
}

export default function PostSignupRoleModal() {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const jestWidget = useJestWidget();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    // Powody NIEPOKAZANIA okna są czytelne z samej reguły
    // (`czyPokazacWyborRoli`), więc nie logujemy ich. Do 2026-09-09 stało tu
    // sześć `console.debug`, w tym jeden wypisujący nazwę zalogowanego do
    // konsoli przeglądarki: ta sama klasa, którą runda `P-11` zdjęła
    // z `lib/powrotPoLogowaniu.ts`.
    const checkAndShow = async () => {
      if (!user) return;
      if (typeof localStorage === 'undefined') return;

      // Sprawdź czy modalna już widziana — jeśli tak, nic nie rób
      if (localStorage.getItem(kluczWidziano(user.id))) return;

      // NAJPIERW TANIA REGUŁA, POTEM BAZA (2026-12-07). Odwrotna kolejność
      // znaczyła trzy zapytania przy KAŻDEJ zmianie adresu u każdego, kto
      // okna nigdy nie zamknął, czyli u prawie wszystkich starszych kont:
      // reguła i tak odrzuca konto starsze niż kilka minut, ale dopiero PO
      // zapytaniach. Na ekranie meczu turnieju były to 9 z ~60 zapytań.
      if (!czyPokazacWyborRoli({
        sciezka: pathname ?? '',
        cel: ostatniZamierzonyCel(),
        wiekKontaMs: Date.now() - new Date(user.created_at).getTime(),
        widziano: false, // Już wiemy że nie widziano (sprawdziliśmy wyżej)
        widget: jestWidget,
      })) return;

      // Jeśli użytkownik ma już aktywność (zorganizowany mecz, udział w meczu,
      // członkostwo w grupie), nie pokazuj modalki — już wie, jaką ma rolę.
      // Zapamiętane jak zamknięcie okna: drugi raz nie ma o co pytać.
      try {
        const aktywny = await maJuzAktywnosc(user.id);
        if (aktywny) { localStorage.setItem(kluczWidziano(user.id), '1'); return; }
      } catch {
        // Jeśli nie da się sprawdzić aktywności, stosujemy regułę bez tej części
      }
      setOpen(true);
    };
    checkAndShow();
  }, [user, jestWidget, pathname]);

  const zamknij = useCallback(() => {
    if (user) localStorage.setItem(kluczWidziano(user.id), '1');
    setOpen(false);
  }, [user]);

  // Escape zamyka — tak jak w każdym innym oknie w tej aplikacji. Zgłoszone
  // wprost z audytu UX: „ESC nie zamyka okna", w zestawie ze skargą na brak
  // wyjścia. Wyjście było (X w rogu i dotknięcie tła), ale użytkownik, który
  // odruchowo naciska Escape i nic się nie dzieje, ma prawo uznać, że jest
  // uwięziony — i przestaje szukać dalej.
  useEffect(() => {
    if (!open) return;
    const naKlawisz = (e: KeyboardEvent) => { if (e.key === 'Escape') zamknij(); };
    window.addEventListener('keydown', naKlawisz);
    return () => window.removeEventListener('keydown', naKlawisz);
  }, [open, zamknij]);

  const wybierz = (cel: string) => {
    zamknij();
    router.push(cel);
  };

  if (!open || !user) return null;

  return (
    <div
      className={`fixed inset-0 ${WARSTWA.modal} flex items-end justify-center bg-black/40 p-0 pb-[env(safe-area-inset-bottom)] sm:items-center sm:p-4 sm:pb-4`}
      onClick={zamknij}
    >
      <div
        className="flex w-full max-w-sm flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="font-semibold text-ink">Witaj w Bojo, {displayName(user)}!</h2>
          <button onClick={zamknij} className="text-slate-400 hover:text-slate-600" aria-label="Zamknij">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4">
          <p className="text-sm text-slate-600">Zanim zaczniesz, kim jesteś?</p>

          {/* Prowadzi do /wydarzenia/nowe, NIE do /grupy/nowe — aktywacja
              to pierwszy wystawiony mecz, grupa jest retencją. Kto trafia na
              kreator grupy przed pierwszym meczem, zakłada obiekt, którego
              jeszcze nie rozumie (ustalenie 2026-09-18, po audycie komunikacji
              z organizatorem — docs/outreach-organizatorzy.md). */}
          <button
            type="button"
            onClick={() => wybierz('/wydarzenia/nowe')}
            className="w-full rounded-xl border-2 border-primary-600 bg-primary-50 p-4 text-left"
          >
            <span className="block text-sm font-semibold text-primary-800">🏆 Jestem organizatorem</span>
            <span className="mt-0.5 block text-xs text-primary-700">
              Wystaw pierwszy mecz i wyślij ekipie link, dwie minuty
            </span>
          </button>

          {/* Wejście dla kogoś, kto od razu wie, że chce stałą ekipę, nie
              pojedynczy mecz — tekstowe, drugorzędne, żeby nie konkurowało
              z główną ofertą wyżej. */}
          <p className="text-center text-xs text-slate-500">
            Gracie stałym składem?{' '}
            <button
              type="button"
              onClick={() => wybierz('/grupy/nowe')}
              className="font-semibold text-primary-700 underline underline-offset-2 hover:text-primary-800"
            >
              Załóż ekipę
            </button>
          </p>

          <div className="rounded-xl border border-slate-200 p-4">
            <span className="block text-sm font-semibold text-ink">⚽ Jestem graczem</span>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => wybierz('/grupy')}
                className="flex-1 rounded-lg border border-slate-300 py-2 text-xs font-medium text-slate-700"
              >
                Dołącz do swojej ekipy
              </button>
              <button
                type="button"
                onClick={() => wybierz('/mapa?gry=1')}
                className="flex-1 rounded-lg border border-slate-300 py-2 text-xs font-medium text-slate-700"
              >
                Przeglądaj aktywne mecze
              </button>
            </div>
          </div>

          {/* Jawne wyjście SŁOWEM, nie tylko szarym X w rogu. To okno wypada
              na świeżym koncie, czasem nad stroną meczu, do którego ktoś
              właśnie szedł — i wtedy każda z trzech ofert jest nie na temat.
              Audyt UX opisał to jako „uwięziony w onboardingu, którego nie
              rozumie": X był, ale nie czytał się jako oferta pominięcia.
              Nic nie wybieram = zostaję tam, gdzie byłem. */}
          <button
            type="button"
            onClick={zamknij}
            className="w-full py-1 text-center text-sm font-medium text-slate-500 hover:text-slate-700"
          >
            Pomiń, zdecyduję później
          </button>
        </div>
      </div>
    </div>
  );
}
