'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, Mail, Lock, User as UserIcon, ArrowLeft, CheckCircle2, Copy, Check } from 'lucide-react';
import { useAuth, BLAD_ZLE_DANE, BLAD_KONTO_ISTNIEJE } from '@/lib/auth';
import { isPelneImie } from '@/lib/profileName';
import { odbierzPowrot } from '@/lib/powrotPoLogowaniu';
import { APPLE_LOGOWANIE } from '@/lib/apple';
import { LEGAL } from '@/lib/legal';
import TurniejZgloszenia, { turniejZNext } from './TurniejZgloszenia';

function GoogleIcon() {
  return (
    <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.66-2.26 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" />
      <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38Z" />
    </svg>
  );
}

/** The same size and weight as Google: Apple's rule is "no less prominent". */
function PrzyciskApple({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-3 flex min-h-[56px] w-full items-center justify-center gap-3 rounded-[14px] bg-[#ffffff] text-base font-semibold text-[#000000] transition-colors hover:bg-[#e8f0eb]"
    >
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M16.37 12.64c-.02-2.3 1.88-3.4 1.96-3.46-1.07-1.56-2.73-1.77-3.32-1.8-1.41-.14-2.76.83-3.48.83-.72 0-1.82-.81-3-.79-1.54.02-2.97.9-3.76 2.28-1.6 2.78-.41 6.9 1.15 9.16.77 1.1 1.68 2.35 2.87 2.3 1.15-.04 1.59-.74 2.98-.74s1.78.74 3 .72c1.24-.02 2.03-1.12 2.79-2.23.88-1.28 1.24-2.52 1.26-2.58-.03-.01-2.42-.93-2.45-3.69ZM14.08 5.9c.63-.77 1.06-1.84.94-2.9-.91.04-2.01.61-2.67 1.37-.58.67-1.1 1.76-.96 2.8 1.02.07 2.05-.52 2.69-1.27Z" />
      </svg>
      Kontynuuj z Apple
    </button>
  );
}

/** Under every way in, so nobody makes an account without the rules in sight. */
function Zgoda() {
  return (
    <p className="mt-6 text-center text-xs leading-relaxed text-slate-400">
      Logując się, akceptujesz <Link href="/regulamin" className="underline hover:text-white">Regulamin</Link> i{' '}
      <Link href="/prywatnosc" className="underline hover:text-white">Politykę prywatności</Link>. Masz co najmniej {LEGAL.minWiek} lat.
    </p>
  );
}

/* ── In-app browser detection ─────────────────────────────────────────────── */
function isInAppBrowser(): boolean {
  const ua = navigator.userAgent || '';
  return /FBAN|FBAV|FB_IAB|MessengerLite|Instagram|musical_ly|BytedanceWebview|Snapchat|TwitterAndroid|Twitter for iPhone|LinkedInApp/i.test(ua);
}

/* ── Locked Google button with inline hint ────────────────────────────────── */
/**
 * Wcześniej próbował wymusić skok do Safari/Chrome przez `window.location.href
 * = 'x-safari-https://…'` (iOS) albo intent URI (Android). Zgłoszone wprost
 * z sesji QA: w przeglądarce Instagrama/Facebooka przycisk nic nie robił —
 * te aplikacje celowo blokują nawigację do niestandardowych schematów URL
 * z własnej wbudowanej przeglądarki (nie chcą tracić użytkownika), więc próba
 * ciszy się kończy sukcesem tylko pozornie: kod się wykonuje, nawigacja ginie.
 * Nie ma niezawodnego sposobu w JS, żeby to wymusić z tych konkretnych
 * przeglądarek. Jedyna droga, która faktycznie działa: własne menu „⋯"
 * hosta (Instagram/Facebook/TikTok/Twitter mają wbudowaną opcję „Otwórz
 * w przeglądarce"), więc mówimy o niej wprost zamiast obiecywać przycisk,
 * który nie zadziała. „Skopiuj link" zostaje — to jedyna akcja z tej karty,
 * która realnie działa wszędzie.
 */
function GoogleBlockedSection() {
  const [copied, setCopied] = useState(false);
  const url = typeof window !== 'undefined' ? window.location.href : 'https://bojo.pl/logowanie';

  const copyLink = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2500); }
    catch { /* clipboard blocked in WebView */ }
  };

  return (
    <div className="mt-5">
      <div className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 py-3 text-sm font-semibold text-slate-400 cursor-not-allowed select-none">
        <GoogleIcon />
        <span>Kontynuuj z Google</span>
        <span className="text-base leading-none">🔒</span>
      </div>
      <div className="mt-2.5 rounded-xl border border-amber-100 bg-amber-50 px-3.5 py-3">
        <p className="text-xs font-semibold text-amber-800 mb-1">Google jest zablokowane w tej przeglądarce</p>
        <p className="text-xs text-amber-700 mb-2.5 leading-relaxed">
          Ta aplikacja nie pozwala dokończyć logowania Google. Dotknij „⋯" (więcej opcji)
          u góry ekranu i wybierz „Otwórz w przeglądarce", albo skopiuj link i wklej go
          w Safari/Chrome. Możesz też zalogować się e-mailem poniżej.
        </p>
        <button
          onClick={copyLink}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-800 active:scale-95"
        >
          {copied ? <><Check className="h-3 w-3" /> Skopiowano</> : <><Copy className="h-3 w-3" /> Skopiuj link</>}
        </button>
      </div>
    </div>
  );
}

type Mode = 'start' | 'signin' | 'signup' | 'magic' | 'reset';



const TITLES: Record<Mode, string> = {
  start: 'Zaloguj się',
  signin: 'Zaloguj się',
  signup: 'Załóż konto',
  magic: 'Logowanie linkiem',
  reset: 'Reset hasła',
};

interface Props {
  next?: string;
  /** Full-screen login (`/logowanie`, direction A): big display title
   *  "Wbijaj na bojo!" instead of the card heading. */
  duzyTytul?: boolean;
  onSuccess?: () => void;
  /** Ekran otwierany na starcie. Przycisk „Dołącz" w nagłówku obiecuje
   *  rejestrację, więc musi pokazać formularz zakładania konta, a nie
   *  logowania. Bez tego obietnica z paska rozjeżdża się z tym, co widać. */
  initialMode?: Mode;
  /**
   * PO CO KTOŚ TU TRAFIŁ — 2026-09-15, zgłoszone w przeglądzie powiadomień:
   * „ekran logowania nie mówi, po co tam trafiłem". Wylogowany klikał
   * „Powiadom mnie o takich meczach" i dostawał ogólne „wejdź na swoje konto,
   * żeby grać i organizować mecze" — odpowiedź na pytanie, którego nie zadał.
   *
   * Świadomie JEDNO pole, nie słownik wszystkich możliwych powodów: dopisuje
   * się je wtedy, gdy przekierowanie naprawdę powstaje w konkretnym miejscu
   * i da się powiedzieć coś konkretnego. Nieznana wartość wraca do zdania
   * ogólnego, więc literówka w adresie niczego nie psuje.
   */
  powod?: string;
  /**
   * Choice screen shown BEFORE any form (Lovable review 21.12, P5). The
   * creator's gate opened straight on "Zaloguj się", so a first-time
   * organiser, who is most people pressing "Zorganizuj mecz", met a screen
   * for returning users with sign-up as a small link at the bottom. With
   * `start` the form opens on: why an account, the benefits, Google, "Załóż
   * konto e-mailem", and signing in as a link for those who have one.
   */
  start?: { tytul: string; opis: string; korzysci: string[] };
}

/** Zdanie pod nagłówkiem logowania, zależne od tego, skąd ktoś przyszedł. */
const POWODY: Record<string, string> = {
  alert: 'Zaloguj się, żeby dostawać powiadomienia o nowych meczach, alert przypiszemy do Twojego konta.',
  // Brama kreatora: organizator z outreachu zwykle konta jeszcze NIE MA, a ten
  // ekran otwiera się w trybie logowania (W-7, docs/faza1-przejscie-e2e-plan.md).
  kreator: 'Pierwszy raz? Najszybciej przez Google. E-mailem: „Załóż je” pod formularzem. Po zalogowaniu od razu zakładasz mecz.',
  dolacz: 'Po zalogowaniu wrócisz do meczu z otwartym oknem zapisu.',
  kapitan: 'Po zalogowaniu wrócisz do przejęcia drużyny.',
  druzyna: 'Po zalogowaniu wrócisz do dołączenia do drużyny.',
  organizacja: 'Po zalogowaniu wrócisz do zaproszenia do turnieju.',
  zgloszenie: 'Drużynę zgłasza kapitan z kontem, żeby potem móc zmieniać skład. Po zalogowaniu wrócisz do formularza zgłoszenia.',
};

/**
 * Zdanie pod nagłówkiem ZAKŁADANIA konta, zależne od tego, skąd ktoś przyszedł.
 *
 * Linki turniejowe (`/k/…` kapitana, `/t/…` drużyny) otwierają formularz od
 * razu w trybie zakładania konta (2026-11-28, zgłoszenie właściciela: „pole
 * logowania, które nie działa jako rejestracja”). Kapitan z kodu QR na hali
 * zwykle konta nie ma, a formularz logowania przyjmował jego e-mail i nowe
 * hasło i odpowiadał „Nieprawidłowy e-mail lub hasło”.
 */
const POWODY_REJESTRACJI: Record<string, string> = {
  kapitan: 'Pierwszy raz w Bojo? Załóż konto, a wrócisz prosto do przejęcia drużyny.',
  druzyna: 'Pierwszy raz w Bojo? Załóż konto, a wrócisz prosto do dołączenia do drużyny.',
  organizacja: 'Pierwszy raz w Bojo? Załóż konto, a wrócisz prosto do zaproszenia do turnieju.',
  zgloszenie: 'Drużynę zgłasza kapitan z kontem, żeby potem móc zmieniać skład. Załóż je, a wrócisz prosto do formularza zgłoszenia.',
};

export default function AuthForm({ next, onSuccess, initialMode, powod, duzyTytul = false, start }: Props) {
  const router = useRouter();
  const { signInWithGoogle, signInWithApple, signInWithEmail, signUpWithEmail, sendMagicLink, sendPasswordReset } = useAuth();

  const [mode, setMode] = useState<Mode>(initialMode ?? (start ? 'start' : 'signin'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [inApp, setInApp] = useState<boolean | null>(null);
  // Złe dane w trybie logowania: najczęściej nowy organizator, który wpisał
  // e-mail i NOWE hasło, zamiast założyć konto (W-7).
  const [podpowiedzRejestracji, setPodpowiedzRejestracji] = useState(false);
  // I odwrotnie: rejestracja na adres, który już ma konto.
  const [podpowiedzLogowania, setPodpowiedzLogowania] = useState(false);

  useEffect(() => { setInApp(isInAppBrowser()); }, []);

  const dest = next || '/moje-gry';

  const switchMode = (m: Mode) => { setMode(m); setError(null); setInfo(null); setPassword(''); setPodpowiedzRejestracji(false); setPodpowiedzLogowania(false); };

  const handleGoogle = async () => {
    setError(null);
    try { await signInWithGoogle(next); }
    catch (e) { setError(e instanceof Error ? e.message : 'Nie udało się rozpocząć logowania Google.'); }
  };

  const handleApple = async () => {
    setError(null);
    try { await signInWithApple(next); }
    catch (e) { setError(e instanceof Error ? e.message : 'Nie udało się rozpocząć logowania przez Apple.'); }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setPodpowiedzRejestracji(false);
    setPodpowiedzLogowania(false);
    if (!email.trim()) { setError('Podaj adres e-mail.'); return; }
    // Imię i nazwisko sprawdzamy PRZED `setBusy`, żeby nie trzeba było go
    // odkręcać przy wyjściu. Wymóg jest tu, a nie tylko w atrybucie `required`,
    // bo przeglądarka przepuściłaby jednoczłonowe „Jan" — a nazwa idzie na
    // publiczną stronę meczu i ma mówić, kto go organizuje.
    if (mode === 'signup' && !isPelneImie(name)) {
      setError('Podaj imię i nazwisko, nazwisko może być samym inicjałem, np. „Krzysiek W”.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password);
        // Cel już znany (`next`), zapasowy wpis zdejmujemy, żeby nie
        // przerzucił człowieka drugi raz przy wejściu na stronę główną.
        odbierzPowrot();
        onSuccess?.();
        router.push(dest);
        router.refresh();
      } else if (mode === 'signup') {
        if (password.length < 6) { setError('Hasło musi mieć co najmniej 6 znaków.'); return; }
        const { needsConfirmation } = await signUpWithEmail(email, password, name, next);
        if (needsConfirmation) {
          setInfo('Konto utworzone! Wysłaliśmy link potwierdzający na Twój e-mail, kliknij go, aby się zalogować.');
        } else { odbierzPowrot(); onSuccess?.(); router.push(dest); router.refresh(); }
      } else if (mode === 'magic') {
        await sendMagicLink(email, next);
        setInfo('Sprawdź skrzynkę, wysłaliśmy link do logowania. Kliknij go na tym urządzeniu.');
      } else if (mode === 'reset') {
        await sendPasswordReset(email);
        setInfo('Jeśli konto istnieje, wysłaliśmy link do ustawienia nowego hasła.');
      }
    } catch (err) {
      const komunikat = err instanceof Error ? err.message : 'Coś poszło nie tak. Spróbuj ponownie.';
      setError(komunikat);
      if (mode === 'signin' && komunikat === BLAD_ZLE_DANE) setPodpowiedzRejestracji(true);
      if (mode === 'signup' && komunikat === BLAD_KONTO_ISTNIEJE) setPodpowiedzLogowania(true);
    } finally { setBusy(false); }
  };

  const inputCls = 'h-12 w-full rounded-[14px] border border-slate-700 bg-slate-800 pl-10 pr-3 text-[15px] text-white placeholder:text-[#6f9381] focus:border-primary-500 focus:outline-none';
  const showPassword = mode === 'signin' || mode === 'signup';
  const submitLabel = mode === 'signin' ? 'Zaloguj się' : mode === 'signup' ? 'Załóż konto' : mode === 'magic' ? 'Wyślij link logowania' : 'Wyślij link resetu';

  if (info && (mode === 'magic' || mode === 'reset' || mode === 'signup')) {
    return (
      <div className="text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-green-50">
          <CheckCircle2 className="h-6 w-6 text-green-600" />
        </div>
        <h2 className="font-display text-xl font-bold text-ink">Sprawdź pocztę</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{info}</p>
        <button onClick={() => switchMode('signin')} className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-primary-700 hover:text-primary-800">
          <ArrowLeft className="h-4 w-4" /> Wróć do logowania
        </button>
      </div>
    );
  }

  if (mode === 'start' && start) {
    return (
      <div data-ekran-startowy>
        <h2 className="font-display text-2xl font-bold tracking-tight text-ink">{start.tytul}</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">{start.opis}</p>
        <ul className="mt-4 space-y-2 text-[15px] text-slate-200">
          {start.korzysci.map((k) => (
            <li key={k} className="flex items-start gap-2">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary-300" aria-hidden /> {k}
            </li>
          ))}
        </ul>
        <div className="mt-6 space-y-3">
          {inApp ? (
            <GoogleBlockedSection />
          ) : (
            <button
              type="button"
              onClick={handleGoogle}
              className="flex min-h-[56px] w-full items-center justify-center gap-3 rounded-[14px] bg-[#ffffff] text-base font-semibold text-[#0f1a14] transition-colors hover:bg-[#e8f0eb]"
            >
              <GoogleIcon /> Kontynuuj z Google
            </button>
          )}
          {APPLE_LOGOWANIE && !inApp && <PrzyciskApple onClick={handleApple} />}
          <button
            type="button"
            onClick={() => switchMode('signup')}
            className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-[14px] border border-slate-600 text-base font-semibold text-white transition-colors hover:bg-white/5"
          >
            <Mail className="h-4 w-4" aria-hidden /> Załóż konto e-mailem
          </button>
        </div>
        {error && <p className="mt-3 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{error}</p>}
        <p className="mt-5 text-center text-sm">
          <button type="button" onClick={() => switchMode('signin')} className="font-semibold text-primary-300 hover:text-white">
            Mam już konto. Zaloguj się
          </button>
        </p>
        <Zgoda />
      </div>
    );
  }

  const turniejZgloszenia = powod === 'zgloszenie' ? turniejZNext(next) : null;
  return (
    <div>
      {turniejZgloszenia && <TurniejZgloszenia turniejId={turniejZgloszenia} />}
      {duzyTytul ? (
        <h1 className="font-display text-[44px] font-extrabold leading-[0.98] tracking-[-0.03em] text-white">{mode === 'signin' && !(powod && POWODY[powod]) ? 'Wbijaj na bojo!' : TITLES[mode]}</h1>
      ) : (
        <h2 className="font-display text-2xl font-bold tracking-tight text-ink">{TITLES[mode]}</h2>
      )}
      <p className={duzyTytul ? 'mt-3 text-base leading-relaxed text-slate-200' : 'mt-1 text-sm text-slate-500'}>
        {mode === 'signin' && ((powod && POWODY[powod]) || (duzyTytul ? 'Zaloguj się, żeby organizować mecze i widzieć swoje mecze w jednym miejscu.' : 'Wejdź na swoje konto, żeby grać i organizować mecze.'))}
        {mode === 'signup' && ((powod && POWODY_REJESTRACJI[powod]) || 'Załóż konto w kilka sekund, wystarczy e-mail.')}
        {mode === 'magic' && 'Wyślemy Ci jednorazowy link, bez hasła.'}
        {mode === 'reset' && 'Podaj e-mail, a wyślemy link do zmiany hasła.'}
      </p>
      {/* Right under the reason, not only below the form (owner, 2026-12-10):
          a captain who already has an account must not have to scroll past
          the whole sign-up form to find the way in. */}
      {mode === 'signup' && (
        <p className={duzyTytul ? 'mt-3 text-base text-slate-300' : 'mt-2 text-sm text-slate-500'}>
          Masz już konto?{' '}
          <button onClick={() => switchMode('signin')} className={duzyTytul ? 'font-semibold text-primary-300 underline underline-offset-4 hover:text-white' : 'font-semibold text-primary-700 hover:underline'}>
            Zaloguj się
          </button>
        </p>
      )}

      {mode !== 'reset' && (
        <div className={duzyTytul ? 'mt-8 mb-4' : 'mt-5 mb-5'}>
          {inApp ? (
            <GoogleBlockedSection />
          ) : (
            <button
              type="button"
              onClick={handleGoogle}
              className="flex min-h-[56px] w-full items-center justify-center gap-3 rounded-[14px] bg-[#ffffff] text-base font-semibold text-[#0f1a14] transition-colors hover:bg-[#e8f0eb]"
            >
              <GoogleIcon /> Kontynuuj z Google
            </button>
          )}
          {APPLE_LOGOWANIE && !inApp && <PrzyciskApple onClick={handleApple} />}
          <div className="mt-4 flex items-center gap-3 text-xs text-slate-400">
            <span className="h-px flex-1 bg-slate-700" />albo e-mailem<span className="h-px flex-1 bg-slate-700" />
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        {mode === 'signup' && (
          <div>
            <div className="relative">
              <UserIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Imię i nazwisko" autoComplete="name" required maxLength={40} className={inputCls} />
            </div>
            {/* Podpowiedź mówi WPROST, że inicjał wystarczy. Bez tego pole
                wyglądało na wymagające pełnego nazwiska i człowiek wpisujący
                „Krzysiek W" dostawał odmowę bez wskazówki, co poprawić. */}
            <p className="mt-1 pl-1 text-xs text-slate-500">
              Widoczne dla graczy na Twoich meczach. Nazwisko może być samym inicjałem: „Krzysiek W”.
            </p>
          </div>
        )}
        <div className="relative">
          <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="twoj@email.pl" autoComplete="email" required className={inputCls} />
        </div>
        {showPassword && (
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={mode === 'signup' ? 'Hasło (min. 6 znaków)' : 'Hasło'} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required minLength={6} className={inputCls} />
          </div>
        )}
        {mode === 'signin' && (
          <div className="text-right">
            <button type="button" onClick={() => switchMode('reset')} className="text-xs font-medium text-slate-500 hover:text-primary-700">Nie pamiętasz hasła?</button>
          </div>
        )}
        {error && <p className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{error}</p>}
        {/* Samo „Nieprawidłowy e-mail lub hasło” zostawiało nowego
            organizatora bez drogi dalej: konta jeszcze nie ma, a „Załóż je”
            stoi pod formularzem. Adres zostaje w polu (switchMode czyści
            wyłącznie hasło). */}
        {podpowiedzRejestracji && (
          <button
            type="button"
            onClick={() => switchMode('signup')}
            className="w-full rounded-lg border border-primary-200 bg-primary-50 px-3 py-2 text-left text-sm font-semibold text-primary-800 hover:bg-primary-100"
          >
            Pierwszy raz tutaj? Załóż konto na ten adres
          </button>
        )}
        {podpowiedzLogowania && (
          <button
            type="button"
            onClick={() => switchMode('signin')}
            className="w-full rounded-lg border border-primary-200 bg-primary-50 px-3 py-2 text-left text-sm font-semibold text-primary-800 hover:bg-primary-100"
          >
            Masz już konto? Zaloguj się na ten adres
          </button>
        )}
        {info && <p className="rounded-lg bg-green-50 border border-green-200 px-3 py-2 text-sm text-green-700">{info}</p>}
        <button type="submit" disabled={busy} className="flex w-full items-center justify-center gap-2 min-h-[56px] rounded-[14px] bg-accent-500 py-3 text-[17px] font-bold text-[#1a1205] transition-all hover:bg-accent-400 active:scale-[0.98] disabled:opacity-60">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitLabel}
        </button>
      </form>

      <div className="mt-5 space-y-2 text-center text-sm">
        {mode === 'signin' && (
          <>
            {/* Nad "Nie masz konta?" — najniższa realna bariera logowania
                (nie trzeba pamiętać hasła), wcześniej ukryta jako mały, szary
                link pod spodem. Świadomie tylko w trybie logowania: magic link
                tworzy konto bez zbierania imienia i nazwiska
                (`sendMagicLink()` nie ustawia `shouldCreateUser: false`),
                a rejestracja hasłem wymaga pełnego imienia — patrz walidacja
                wyżej.

                Etykieta NIE zaczyna się od „Zaloguj się" — od 2026-08-30.
                Zaczynała się tak samo jak przycisk submit tuż nad nią (też
                „Zaloguj się…"), więc ktoś skanujący ekran wzrokiem w
                poszukiwaniu „Zaloguj się" trafiał losowo w jeden z dwóch.
                Zgłoszone wprost z sesji QA. „Wyślij link logowania" to ta sama
                fraza, której używa `submitLabel` po przełączeniu na tryb
                `magic` — nazwa nie zaskakuje, gdy przycisk już to zrobi. */}
            <button onClick={() => switchMode('magic')} className="font-semibold text-primary-300 hover:text-white">
              Wyślij link logowania, bez hasła
            </button>
            <p className="text-slate-500">Nie masz konta?{' '}<button onClick={() => switchMode('signup')} className="font-semibold text-primary-300 hover:text-white">Załóż je</button></p>
          </>
        )}
        {mode === 'signup' && (
          <p className="text-slate-500">Masz już konto?{' '}<button onClick={() => switchMode('signin')} className="font-semibold text-primary-300 hover:text-white">Zaloguj się</button></p>
        )}
        {(mode === 'magic' || mode === 'reset') && (
          <button onClick={() => switchMode('signin')} className="inline-flex items-center gap-1.5 font-medium text-slate-500 hover:text-primary-700">
            <ArrowLeft className="h-4 w-4" /> Wróć do logowania
          </button>
        )}
      </div>
      {mode !== 'reset' && <Zgoda />}
    </div>
  );
}
