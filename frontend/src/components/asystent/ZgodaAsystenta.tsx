import Link from 'next/link';
import Button from '@/components/ui/Button';

// Asked once per account on a device, before the first message leaves for an
// outside AI provider (App Store 5.1.2). Bump the version when the provider or
// the data it gets changes.
const klucz = (userId: string) => `bojo_zgoda_asystent_v1:${userId}`;

export function maZgodeAsystenta(userId: string): boolean {
  try { return window.localStorage.getItem(klucz(userId)) === '1'; } catch { return false; }
}

export function zapiszZgodeAsystenta(userId: string) {
  // Private window: it will ask again next time.
  try { window.localStorage.setItem(klucz(userId), '1'); } catch { /* as above */ }
}

export default function ZgodaAsystenta({ onZgoda, onNie }: { onZgoda: () => void; onNie: () => void }) {
  return (
    <div data-zgoda-asystenta className="space-y-4">
      <p className="text-lg font-semibold leading-snug text-white">Odpowiada zewnętrzna sztuczna inteligencja</p>
      <p className="text-[15px] leading-relaxed text-slate-300">
        To, co tu napiszesz, Bojo wyśle do modelu Claude firmy Anthropic w USA. Nie wysyła Twojego
        imienia, adresu e-mail ani konta. Rozmów nie zapisujemy.
      </p>
      <p className="text-[15px] leading-relaxed text-slate-300">
        Nie wpisuj danych, których nie chcesz przekazać.{' '}
        <Link href="/prywatnosc#asystent" onClick={onNie} className="inline-block py-2 font-semibold text-accent-500">Więcej o danych</Link>
      </p>
      <div className="space-y-2">
        <Button onClick={onZgoda} className="min-h-[48px] w-full">Zgadzam się</Button>
        <Button variant="ghost" onClick={onNie} className="min-h-[48px] w-full">Nie teraz</Button>
      </div>
    </div>
  );
}
