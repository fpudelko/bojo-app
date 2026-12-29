/** Questions people really ask, all covered by `docs/llm-context.md`. A tap
 *  sends one, so nobody has to know what the assistant can answer. */
const PYTANIA = [
  'Jak zaprosić ludzi na mecz?',
  'Ktoś się wypisał, co z rezerwą?',
  'Jak zbierać pieniądze za boisko?',
  'Czy można zapisać się bez konta?',
  'Mecz prywatny czy publiczny, co wybrać?',
  'Jak ułożyć terminarz turnieju?',
];

/** Opening screen behind the question mark. */
export default function PoczatekPytan({ onZapytaj }: { onZapytaj: (pytanie: string) => void }) {
  return (
    <div data-poczatek-pytan>
      <p className="text-lg font-semibold leading-snug text-white">Nie wiesz, jak coś zrobić w Bojo? Zapytaj.</p>
      <p className="mt-2.5 text-[15px] leading-relaxed text-slate-700">Wybierz pytanie albo napisz własne.</p>
      <div className="mt-5 flex flex-col items-start gap-2">
        {PYTANIA.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onZapytaj(p)}
            className="min-h-[44px] rounded-2xl border border-slate-600 px-4 py-2 text-left text-[15px] font-semibold text-white transition-colors hover:border-accent-500"
          >
            {p}
          </button>
        ))}
      </div>
    </div>
  );
}
