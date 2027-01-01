import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogoIcon } from '@/components/Logo';
import { useAuth } from '@/lib/auth';
import { odbierzPowrot } from '@/lib/powrotPoLogowaniu';
import { Ladowanie } from './stany';

/** First screen: the website's landing page explains what Bojo is, here the
 *  person already has it. Browsing matches works without an account. */
export default function Start() {
  const { user, loading } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (!loading && user) router.replace(odbierzPowrot() || '/moje-gry');
  }, [loading, user, router]);

  if (loading || user) return <Ladowanie />;
  const przycisk = 'flex min-h-[56px] w-full items-center justify-center rounded-[14px] text-base font-semibold';
  return (
    <main
      className="flex min-h-screen flex-col bg-canvas px-6"
      style={{ paddingTop: 'calc(env(safe-area-inset-top) + 2rem)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 1.5rem)' }}
    >
      <div className="flex flex-1 flex-col justify-center">
        <LogoIcon size={72} />
        <h1 className="mt-6 font-display text-[40px] font-extrabold leading-[1.02] tracking-[-0.03em] text-white">
          Zbierz ekipę na mecz
        </h1>
        <p className="mt-3 text-base leading-relaxed text-slate-300">
          Termin, skład i rozliczenie w jednym miejscu. Ekipa dołącza z linku.
        </p>
      </div>
      <div className="space-y-3">
        <Link href="/logowanie?mode=rejestracja" className={`${przycisk} bg-accent-500 text-[#1a1205]`}>Załóż konto</Link>
        <Link href="/logowanie" className={`${przycisk} border border-slate-600 text-white`}>Mam już konto</Link>
        <Link href="/mapa?gry=1" className={`${przycisk} text-primary-300`}>Zobacz mecze bez konta</Link>
      </div>
    </main>
  );
}
