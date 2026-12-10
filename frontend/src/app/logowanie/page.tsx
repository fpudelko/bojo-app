'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronLeft, Loader2 } from 'lucide-react';
import AuthForm from '@/components/auth/AuthForm';
import { LogoIcon } from '@/components/Logo';
import LinieBoiska from '@/components/home/landing/LinieBoiska';
import { useAuth } from '@/lib/auth';
import { useWstecz } from '@/lib/historia';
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
  // ?powod=… mówi, po co ktoś tu trafił — patrz `POWODY` w `AuthForm`.
  const powod = params.get('powod') ?? undefined;
  // Someone creating a tournament usually has no account yet: open signup.
  const initialMode = params.get('mode') === 'rejestracja' || powod === 'turniej' ? 'signup' : 'signin';
  const { user, loading } = useAuth();
  // A way back (2026-12-10): someone sent here from "Zgłoś drużynę" had only
  // the logo, which leads to the home page, not to the tournament. Without
  // in-app history, a team entry falls back to its tournament.
  const zapasowyPowrot = next?.match(/^\/turnieje\/[^/?#]+/)?.[0] ?? '/';
  const wstecz = useWstecz(zapasowyPowrot);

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
    // and no list behind it. The "b" mark (same as next to signed-in screen
    // titles, owner's decision 2026-12-04) leads back to the start page.
    <main className="relative z-10 flex flex-1 flex-col justify-center px-5 py-10">
      <div className="mx-auto w-full max-w-md">
        {next && (
          <button
            type="button"
            onClick={wstecz}
            className="-ml-2 mb-4 flex min-h-[44px] items-center gap-1 rounded-full px-2 text-sm font-semibold text-slate-300 hover:text-white"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden /> Wróć
          </button>
        )}
        <Link href="/" aria-label="Bojo, strona główna" className="mb-8 inline-block"><LogoIcon size={64} className="rounded-[16px]" /></Link>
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
      <LinieBoiska />
      <Suspense fallback={<div className="relative z-10 flex-1" />}>
        <LoginInner />
      </Suspense>
    </div>
  );
}
