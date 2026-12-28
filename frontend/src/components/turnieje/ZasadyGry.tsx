// Zasady gry turnieju — wspólne pola kreatora i panelu organizatora.
//
// Do 2026-11-08 kreator wpisywał czas meczu (15) i przerwę (5) na sztywno,
// a punktacja, mecz o 3. miejsce i liczba awansujących z grupy szły
// z domyślnych wartości bazy. Ani kreator, ani panel nie miał na nie pola,
// a strona turnieju i tak pokazywała je w „Zasadach" jak decyzję organizatora.
// Komponent jest „głupi": trzyma wyłącznie pola, zapis robi wywołujący
// (kreator przy „Utwórz turniej", panel z potwierdzeniem „Zapisano").
import type { TurniejFormat, TurniejTrybMeczow } from '@/types';
import { mozliweMiejsca } from '@/lib/turniejFormat';
import { jestSportemSetowym, opisZasadSetow } from '@/lib/turniejWynik';

export interface WartosciZasad {
  /** W turnieju „grupy + puchar” to czas meczu w GRUPACH. */
  czasMeczuMin: number;
  /** Czas meczu w fazie pucharowej (221), tylko „grupy + puchar”.
   *  `null` = jak w grupach, czyli puchar idzie za `czasMeczuMin`. */
  czasMeczuPucharMin: number | null;
  przerwaMin: number;
  punktyZaWygrana: number;
  punktyZaRemis: number;
  awansujeZGrupy: number;
  meczO3Miejsce: boolean;
  /** Drużyny bez awansu grają o dalsze miejsca (227), tylko dwie grupy. */
  meczeOMiejsca: boolean;
  /** O które miejsca (230); `null` = o wszystkie. */
  miejscaDoGry: number[] | null;
  /** Zegar meczu w dwóch połowach (197). Domyślnie wyłączone: mecz turnieju
   *  halowego to 10–15 minut bez przerwy w połowie. */
  meczWPolowach: boolean;
  /** Wyniki ukryte przed kibicami (201), np. turniej dzieci. Organizator
   *  wpisuje je normalnie; strona, tablica i plakat pokazują terminarz. */
  bezWynikow: boolean;
  /** Kapitanowie zgłaszają wyniki do zatwierdzenia (219), np. liga grana
   *  w różnych terminach. Domyślnie wyłączone. */
  wynikiOdKapitanow: boolean;
  skladUkryty: boolean;
  /** Kto startuje i kończy mecze (201). */
  trybMeczow: TurniejTrybMeczow;
  /** Siatkówka (200): ile setów najwyżej, albo dokładnie przy `wszystkieSety`. */
  liczbaSetow: number;
  /** Siatkówka (200): grane zawsze wszystkie sety, remis możliwy. */
  wszystkieSety: boolean;
  /** Siatkówka (200): do ilu punktów set. */
  setDoPunktow: number;
}

export const DOMYSLNE_ZASADY: WartosciZasad = {
  czasMeczuMin: 15,
  czasMeczuPucharMin: null,
  przerwaMin: 5,
  punktyZaWygrana: 3,
  punktyZaRemis: 1,
  awansujeZGrupy: 2,
  meczO3Miejsce: false,
  meczeOMiejsca: false,
  miejscaDoGry: null,
  meczWPolowach: false,
  bezWynikow: false,
  wynikiOdKapitanow: false,
  skladUkryty: false,
  trybMeczow: 'reczny',
  liczbaSetow: 3,
  wszystkieSety: false,
  setDoPunktow: 25,
};

/** Granice z CHECK-ów w migracji `145` — pole nie ma prawa wysłać czegoś, co baza odrzuci. */
export const GRANICE_ZASAD: Record<Exclude<keyof WartosciZasad, 'czasMeczuPucharMin' | 'meczO3Miejsce' | 'meczeOMiejsca' | 'miejscaDoGry' | 'meczWPolowach' | 'wszystkieSety' | 'bezWynikow' | 'wynikiOdKapitanow' | 'skladUkryty' | 'trybMeczow'>, [number, number]> = {
  czasMeczuMin: [5, 120],
  przerwaMin: [0, 60],
  punktyZaWygrana: [1, 5],
  punktyZaRemis: [0, 3],
  awansujeZGrupy: [1, 8],
  liczbaSetow: [1, 7],
  setDoPunktow: [5, 50],
};

/** Czy pole zasad ma tę samą wartość; lista miejsc porównywana po treści. */
export function taSamaZasada(a: WartosciZasad[keyof WartosciZasad], b: WartosciZasad[keyof WartosciZasad]): boolean {
  return a === b || (Array.isArray(a) && Array.isArray(b) && a.join() === b.join());
}

export function przytnijZasade(pole: keyof typeof GRANICE_ZASAD, wartosc: number): number {
  const [min, max] = GRANICE_ZASAD[pole];
  if (!Number.isFinite(wartosc)) return min;
  return Math.min(max, Math.max(min, Math.round(wartosc)));
}

const inputCls =
  'w-full border border-slate-300 dark:border-slate-600 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent dark:bg-slate-700 dark:text-slate-100';
const labelCls = 'block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5';

export interface ZasadyGryProps {
  format: TurniejFormat;
  /** Siatkówka pokazuje zasady setów zamiast zegara w połowach (200). */
  sport?: string;
  wartosci: WartosciZasad;
  /** Ile drużyn zagra: z tego wynika, o które miejsca da się grać. */
  liczbaDruzyn: number;
  onChange: (zmiana: Partial<WartosciZasad>) => void;
  /** Wołane po zakończeniu edycji pola (blur, przełącznik) — panel zapisuje tu. */
  onZatwierdz?: (zmiana: Partial<WartosciZasad>) => void;
  disabled?: boolean;
}

export default function ZasadyGry({ format, sport, wartosci, liczbaDruzyn, onChange, onZatwierdz, disabled }: ZasadyGryProps) {
  const setowy = !!sport && jestSportemSetowym(sport);
  const czasPucharu = wartosci.czasMeczuPucharMin;
  const maGrupy = format === 'grupy_puchar' || format === 'grupy_finalowa';
  const maTabele = format === 'liga' || maGrupy;
  const maDrabinke = format === 'puchar' || format === 'grupy_puchar';
  // Osobny czas pucharu ma sens tylko, gdy w turnieju są obie fazy (221).
  // W samym pucharze „Czas meczu” jest czasem pucharu.
  const dwieFazy = format === 'grupy_puchar';

  const miejsca = mozliweMiejsca(liczbaDruzyn, wartosci.awansujeZGrupy);
  const wybraneMiejsca = wartosci.miejscaDoGry ? miejsca.filter((m) => wartosci.miejscaDoGry!.includes(m)) : miejsca;
  const przelaczMiejsce = (m: number) => {
    const nowe = miejsca.filter((x) => (x === m) !== wybraneMiejsca.includes(x));
    // Ostatnie odznaczone = nie gramy o miejsca wcale; wszystkie = bez listy.
    const zmiana: Partial<WartosciZasad> = nowe.length === 0
      ? { meczeOMiejsca: false, miejscaDoGry: null }
      : { miejscaDoGry: nowe.length === miejsca.length ? null : nowe };
    onChange(zmiana);
    onZatwierdz?.(zmiana);
  };

  // Kolumna z polem na dole: gdy podpis obok zawinie się na dwie linie
  // („Przerwa między meczami”), oba pola i tak stoją w jednej linii.
  const pole = (klucz: keyof typeof GRANICE_ZASAD, etykieta: string, jednostka?: string) => (
    <div className="flex flex-col justify-between">
      <label className={labelCls} htmlFor={`zasada-${klucz}`}>{etykieta}</label>
      <div className="relative">
        <input
          id={`zasada-${klucz}`}
          type="number"
          inputMode="numeric"
          min={GRANICE_ZASAD[klucz][0]}
          max={GRANICE_ZASAD[klucz][1]}
          value={Number.isFinite(wartosci[klucz]) ? wartosci[klucz] : ''}
          disabled={disabled}
          onChange={(e) => onChange({ [klucz]: e.target.value === '' ? NaN : Number(e.target.value) })}
          onBlur={() => {
            const przyciete = przytnijZasade(klucz, wartosci[klucz]);
            onChange({ [klucz]: przyciete });
            onZatwierdz?.({ [klucz]: przyciete });
          }}
          className={`${inputCls} ${jednostka ? 'pr-12' : ''}`}
        />
        {jednostka && (
          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">{jednostka}</span>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      {dwieFazy ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            {pole('czasMeczuMin', 'Czas meczu w grupach', 'min')}
            <div className="flex flex-col justify-between">
              <label className={labelCls} htmlFor="zasada-czasMeczuPucharMin">Czas meczu w pucharze</label>
              <div className="relative">
                <input
                  id="zasada-czasMeczuPucharMin"
                  type="number"
                  inputMode="numeric"
                  min={GRANICE_ZASAD.czasMeczuMin[0]}
                  max={GRANICE_ZASAD.czasMeczuMin[1]}
                  // Bez własnej wartości puchar gra jak grupy, więc pole to pokazuje.
                  value={czasPucharu === null ? wartosci.czasMeczuMin : Number.isFinite(czasPucharu) ? czasPucharu : ''}
                  disabled={disabled}
                  onChange={(e) => onChange({ czasMeczuPucharMin: e.target.value === '' ? NaN : Number(e.target.value) })}
                  onBlur={() => {
                    if (czasPucharu === null) return;
                    const przyciete = przytnijZasade('czasMeczuMin', czasPucharu);
                    onChange({ czasMeczuPucharMin: przyciete });
                    onZatwierdz?.({ czasMeczuPucharMin: przyciete });
                  }}
                  className={`${inputCls} pr-12`}
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">min</span>
              </div>
            </div>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Puchar to wszystkie mecze po grupach: ćwierćfinały, półfinały, mecz o 3. miejsce i finał.
          </p>
          <div className="grid grid-cols-2 gap-3">
            {pole('przerwaMin', 'Przerwa między meczami', 'min')}
          </div>
        </>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {pole('czasMeczuMin', 'Czas meczu', 'min')}
          {pole('przerwaMin', 'Przerwa między meczami', 'min')}
        </div>
      )}
      {setowy && (
        <>
          <div className="grid grid-cols-2 gap-3">
            {pole('liczbaSetow', wartosci.wszystkieSety ? 'Liczba setów' : 'Najwięcej setów')}
            {pole('setDoPunktow', 'Set do', 'pkt')}
          </div>
          <label className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={wartosci.wszystkieSety}
              disabled={disabled}
              onChange={(e) => {
                onChange({ wszystkieSety: e.target.checked });
                onZatwierdz?.({ wszystkieSety: e.target.checked });
              }}
              className="mt-0.5 h-4 w-4 rounded border-slate-300"
            />
            <span>
              Grane zawsze wszystkie sety
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                Np. „2 sety do 15”: mecz może skończyć się remisem 1:1. Wyłączone: gra się do wygrania większości setów.
              </span>
            </span>
          </label>
          {Number.isFinite(wartosci.liczbaSetow) && Number.isFinite(wartosci.setDoPunktow) && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Mecz: {opisZasadSetow(wartosci)}, wygrana seta z przewagą dwóch punktów.
            </p>
          )}
        </>
      )}
      {!setowy && (
      <label className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
        <input
          type="checkbox"
          checked={wartosci.meczWPolowach}
          disabled={disabled}
          onChange={(e) => {
            onChange({ meczWPolowach: e.target.checked });
            onZatwierdz?.({ meczWPolowach: e.target.checked });
          }}
          className="mt-0.5 h-4 w-4 rounded border-slate-300"
        />
        <span>
          Mecz w dwóch połowach
          <span className="block text-xs text-slate-500 dark:text-slate-400">
            Wyłączone: zegar liczy cały mecz bez przerwy. Włączone: prowadzący kończy 1. połowę i startuje 2.
          </span>
        </span>
      </label>
      )}
      <label className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
        <input
          type="checkbox"
          checked={wartosci.bezWynikow}
          disabled={disabled}
          onChange={(e) => {
            onChange({ bezWynikow: e.target.checked });
            onZatwierdz?.({ bezWynikow: e.target.checked });
          }}
          className="mt-0.5 h-4 w-4 rounded border-slate-300"
        />
        <span>
          Ukryj wyniki przed kibicami
          <span className="block text-xs text-slate-500 dark:text-slate-400">
            Np. turniej dzieci. Wyniki i strzelców wpisujesz normalnie, ale strona turnieju, tablica i plakat pokazują sam terminarz, bez wyników, tabel, strzelców i podium. Wyłączysz to w każdej chwili, a wszystko od razu się pokaże.
          </span>
        </span>
      </label>
      <label className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
        <input
          type="checkbox"
          checked={wartosci.skladUkryty}
          disabled={disabled}
          onChange={(e) => {
            onChange({ skladUkryty: e.target.checked });
            onZatwierdz?.({ skladUkryty: e.target.checked });
          }}
          className="mt-0.5 h-4 w-4 rounded border-slate-300"
        />
        <span>
          Ukryj składy drużyn
          <span className="block text-xs text-slate-500 dark:text-slate-400">
            Np. turniej dzieci. Imiona i nazwiska zawodników widzą tylko kapitan drużyny, organizator i osoby wpisujące wyniki. Kibice nie zobaczą też nazwisk strzelców. Nazwy drużyn, terminarz i wyniki zostają publiczne.
          </span>
        </span>
      </label>
      <label className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
        <input
          type="checkbox"
          checked={wartosci.wynikiOdKapitanow}
          disabled={disabled}
          onChange={(e) => {
            onChange({ wynikiOdKapitanow: e.target.checked });
            onZatwierdz?.({ wynikiOdKapitanow: e.target.checked });
          }}
          className="mt-0.5 h-4 w-4 rounded border-slate-300"
        />
        <span>
          Kapitanowie zgłaszają wyniki
          <span className="block text-xs text-slate-500 dark:text-slate-400">
            Kapitan wpisuje wynik i strzelców swojego meczu na stronie meczu. Wynik trafia do tabeli dopiero, gdy go zatwierdzisz. Przydaje się w lidze, gdy drużyny grają w różnych terminach.
          </span>
        </span>
      </label>
      <fieldset>
        <legend className={labelCls}>Start i koniec meczów</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {([
            ['reczny', 'Prowadzący klika', 'Mecz zaczyna się i kończy, gdy prowadzący kliknie Start i Koniec.'],
            ['automatyczny', 'Automatycznie wg godzin', 'Mecz rusza o swojej godzinie i kończy się po czasie gry. Nikt nie musi klikać.'],
          ] as const).map(([wartosc, tytul, opis]) => (
            <label
              key={wartosc}
              className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-sm ${
                wartosci.trybMeczow === wartosc
                  ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                  : 'border-slate-200 dark:border-slate-600'
              }`}
            >
              <input
                type="radio"
                name="tryb-meczow"
                value={wartosc}
                checked={wartosci.trybMeczow === wartosc}
                disabled={disabled}
                onChange={() => {
                  onChange({ trybMeczow: wartosc });
                  onZatwierdz?.({ trybMeczow: wartosc });
                }}
                className="mt-0.5 h-4 w-4"
              />
              <span className="text-slate-700 dark:text-slate-300">
                {tytul}
                <span className="block text-xs text-slate-500 dark:text-slate-400">{opis}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {maTabele && (
        <div className="grid grid-cols-2 gap-3">
          {pole('punktyZaWygrana', 'Punkty za wygraną')}
          {pole('punktyZaRemis', 'Punkty za remis')}
        </div>
      )}
      {maGrupy && pole('awansujeZGrupy', format === 'grupy_finalowa' ? 'Ile drużyn z grupy gra w grupie finałowej' : 'Ile drużyn wychodzi z grupy')}
      {maDrabinke && (
        <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={wartosci.meczO3Miejsce}
            disabled={disabled}
            onChange={(e) => {
              onChange({ meczO3Miejsce: e.target.checked });
              onZatwierdz?.({ meczO3Miejsce: e.target.checked });
            }}
            className="h-4 w-4 rounded border-slate-300"
          />
          Mecz o 3. miejsce
        </label>
      )}
      {format === 'grupy_puchar' && (
        <div>
        <label className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={wartosci.meczeOMiejsca}
            disabled={disabled}
            onChange={(e) => {
              onChange({ meczeOMiejsca: e.target.checked });
              onZatwierdz?.({ meczeOMiejsca: e.target.checked });
            }}
            className="mt-0.5 h-4 w-4 rounded border-slate-300"
          />
          <span>
            Mecze o dalsze miejsca
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              Trzecia drużyna grupy A gra z trzecią grupy B o 5. miejsce, czwarta z czwartą o 7. i tak dalej. Działa przy dwóch grupach.
            </span>
          </span>
        </label>
        {wartosci.meczeOMiejsca && (
          <div className="mt-2 pl-[26px]" role="group" aria-label="O które miejsca gracie" data-miejsca-do-gry>
            {miejsca.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">Przy tylu drużynach wszystkie grają w pucharze, więc nie ma o co grać dalej.</p>
            ) : (<>
              <p className="mb-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">O które miejsca gracie</p>
              <div className="flex flex-wrap gap-2">
                {miejsca.map((m) => {
                  const jest = wybraneMiejsca.includes(m);
                  return (
                    <button
                      key={m} type="button" disabled={disabled} aria-pressed={jest} onClick={() => przelaczMiejsce(m)}
                      className={`min-h-[44px] rounded-full border px-4 text-sm font-semibold tabular-nums transition-colors ${jest
                        ? 'border-primary-700 bg-primary-700 text-white'
                        : 'border-slate-300 text-slate-500 dark:border-slate-600 dark:text-slate-300'}`}
                    >
                      {jest && '✓ '}o {m}.
                    </button>
                  );
                })}
              </div>
              {wybraneMiejsca.length === 0 && (
                <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-300">Przy tej liczbie drużyn nie ma już zaznaczonych miejsc. Wybierz inne.</p>
              )}
            </>)}
          </div>
        )}
        </div>
      )}
    </div>
  );
}
