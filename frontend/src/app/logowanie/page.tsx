'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import AuthForm from '@/components/auth/AuthForm';
import { LogoPill } from '@/components/Logo';
import { useAuth } from '@/lib/auth';
import { bezpiecznyCel, odbierzPowrot, ostatniZamierzonyCel } from '@/lib/powrotPoLogowaniu';

function LoginInner() {
  const router = useRouter();
  const params = useSearchParams();
  // CEL Z ADRESU, A BEZ NIEGO ZAPAMIĘTANY (2026-11-28, zgłoszenie właściciela:
  // „kapitan z kodu QR zalogował się i zamiast przejęcia drużyny zobaczył Moje
  // mecze”). Ktoś, kto otworzył link kapitana albo drużyny, a potem wszedł
  // w logowanie inną drogą (przycisk w nagłówku, nowa karta), trafiał tu bez
  // `?next=` i lądował na `/moje-gry`. Link zapamiętany przy wejściu na
  // `/k/…` i `/t/…` jest celem także wtedy. Odczyt raz, po montażu, żeby
  // formularz i przekierowanie zalogowanego szły w TO SAMO miejsce.
  const nextZAdresu = params.get('next');
  const [zapamietany, setZapamietany] = useState<string | null>(null);
  useEffect(() => { setZapamietany(ostatniZamierzonyCel()); }, []);
  const next = (bezpiecznyCel(nextZAdresu) ? nextZAdresu : null) ?? zapamietany ?? undefined;
  // ?mode=rejestracja przychodzi z przycisku „Dołącz" w nagłówku — otwiera
  // od razu zakładanie konta zamiast logowania.
  const initialMode = params.get('mode') === 'rejestracja' ? 'signup' : 'signin';
  // ?powod=… mówi, po co ktoś tu trafił — patrz `POWODY` w `AuthForm`.
  const powod = params.get('powod') ?? undefined;
  const { user, loading } = useAuth();

  useEffect(() => {
    // Już zalogowany: cel odbieramy (i kasujemy) tu, w efekcie, bo stan
    // `zapamietany` mógł się jeszcze nie wczytać.
    if (!loading && user) router.replace(next || odbierzPowrot() || '/moje-gry');
  }, [user, loading, next, router]);

  if (loading || user) {
    return (
      <div className="flex flex-1 items-center justify-center py-20 text-slate-400">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  return (
    // Direction A (2026-12-04): a standalone screen on the pitch, no card
    // and no list behind it. The logo leads back to the start page.
    <main className="relative z-10 flex flex-1 flex-col justify-center px-5 py-10">
      <div className="mx-auto w-full max-w-md">
        <Link href="/" aria-label="Bojo, strona główna" className="mb-8 inline-block"><LogoPill /></Link>
        <AuthForm next={next} initialMode={initialMode} powod={powod} duzyTytul />
        <p className="mt-8 text-center text-xs leading-relaxed text-slate-400">
          Logując się akceptujesz{' '}
          <Link href="/regulamin" className="underline hover:text-white">Regulamin</Link> i{' '}
          <Link href="/prywatnosc" className="underline hover:text-white">Politykę prywatności</Link>.
        </p>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-slate-950">
      {/* Pitch markings behind the form, the same drawing as on the mockups. */}
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 400 800" preserveAspectRatio="none" fill="none" stroke="white" strokeOpacity="0.06" strokeWidth="2">
        <rect x="16" y="16" width="368" height="768" vectorEffect="non-scaling-stroke" />
        <line x1="16" y1="400" x2="384" y2="400" vectorEffect="non-scaling-stroke" />
        <rect x="110" y="16" width="180" height="90" vectorEffect="non-scaling-stroke" />
        <rect x="110" y="694" width="180" height="90" vectorEffect="non-scaling-stroke" />
      </svg>
      <Suspense fallback={<div className="relative z-10 flex-1" />}>
        <LoginInner />
      </Suspense>
    </div>
  );
}
