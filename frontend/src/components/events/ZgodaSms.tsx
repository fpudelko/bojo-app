'use client';

/**
 * Zgoda na SMS i numer (migracja `224`). Domyślnie odznaczone: zgoda ma być
 * czynnością, a numer pojawia się dopiero po zaznaczeniu, żeby formularz
 * zapisu nie wyglądał, jakby Bojo zbierało telefony.
 */
export default function ZgodaSms({
  etykieta,
  opis,
  zgoda,
  onZgoda,
  numer,
  onNumer,
  bezPola = false,
  disabled = false,
}: {
  etykieta: string;
  opis: string;
  zgoda: boolean;
  onZgoda: (v: boolean) => void;
  numer: string;
  onNumer: (v: string) => void;
  /** Numer jest już zbierany wyżej (mecz z „Wymagaj numeru telefonu"). */
  bezPola?: boolean;
  disabled?: boolean;
}) {
  return (
    <div data-zgoda-sms>
      <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200">
        <input
          type="checkbox"
          checked={zgoda}
          onChange={(e) => onZgoda(e.target.checked)}
          disabled={disabled}
          className="mt-0.5 h-4 w-4 shrink-0 accent-primary-700"
        />
        <span className="min-w-0">
          {etykieta}
          <span className="mt-0.5 block text-[11px] text-slate-400">{opis}</span>
        </span>
      </label>
      {zgoda && !bezPola && (
        <input
          type="tel"
          inputMode="tel"
          autoComplete="off"
          aria-label="Numer telefonu do SMS-ów"
          value={numer}
          onChange={(e) => onNumer(e.target.value)}
          placeholder="Numer telefonu, np. 501234567"
          maxLength={16}
          disabled={disabled}
          className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-700"
        />
      )}
    </div>
  );
}
