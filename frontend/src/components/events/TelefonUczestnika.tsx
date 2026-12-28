import { Phone } from 'lucide-react';
import { linkTelefonu } from '@/lib/telefon';

/**
 * Numer gracza w składzie, widoczny dla organizatora meczu z włączonym
 * „Wymagaj numeru telefonu” (migracja `198`). Dotknięcie dzwoni.
 *
 * „Bez numeru” zamiast pustki: przy włączonym wymogu brak numeru coś znaczy
 * (gracz był w składzie przed włączeniem, organizator dopisał gościa ręcznie
 * albo gracz skasował numer z profilu), a pusty wiersz czytałby się jak błąd
 * ładowania.
 */
export default function TelefonUczestnika({ telefon, potwierdzony, className = '' }: {
  telefon?: string;
  /** Kod z SMS-a (migracja `236`). `undefined` = mecz kodów nie używa. */
  potwierdzony?: boolean;
  className?: string;
}) {
  if (!telefon) {
    return (
      <span className={`mt-0.5 flex items-center gap-1 text-[11px] text-slate-400 ${className}`}>
        <Phone className="h-3 w-3 shrink-0" /> bez numeru
      </span>
    );
  }
  return (
    <span className={`mt-0.5 inline-flex flex-wrap items-center gap-x-1.5 text-[11px] ${className}`}>
      <a href={linkTelefonu(telefon)} className="inline-flex items-center gap-1 font-medium text-primary-700 hover:underline">
        <Phone className="h-3 w-3 shrink-0" /> {telefon}
      </a>
      {potwierdzony !== undefined && (
        <span className="text-slate-500">{potwierdzony ? 'nr potwierdzony' : 'nr niepotwierdzony'}</span>
      )}
    </span>
  );
}
