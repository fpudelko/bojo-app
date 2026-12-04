import Link from 'next/link';
import { MAKIETY } from '@/components/makiety/rejestr';
import { Ekran, Kolumna, Logo, Nadtytul, T } from '@/components/makiety/wspolne';

export default function MakietyPage() {
  const grupy = Array.from(new Set(MAKIETY.map((x) => x.grupa)));
  return (
    <Ekran>
      <Kolumna className="flex flex-col gap-8 py-10 md:max-w-3xl">
        <div className="flex flex-col gap-3">
          <Logo />
          <h1 className="font-display text-[44px] font-extrabold leading-none tracking-[-0.02em]">Makiety: kierunek A</h1>
          <p className={T.jasny}>
            Nowy wygląd Bojo, ekran po ekranie. Wszystko jest statyczne i zmyślone: żadnych danych z bazy.
            Ekrany linkują do siebie jak prototyp, a strzałki z prawej strony przełączają po kolei.
            Na telefonie widać wersję na telefon, na komputerze wersję na komputer.
          </p>
        </div>
        {grupy.map((g) => (
          <section key={g} className="flex flex-col gap-2.5">
            <Nadtytul>{g}</Nadtytul>
            {MAKIETY.filter((x) => x.grupa === g).map((x) => (
              <Link key={x.slug} href={`/makiety/${x.slug}`} className={`${T.karta} flex items-center gap-4 rounded-[16px] px-4 py-3.5 transition hover:border-[#2c6a49]`}>
                <span className="w-8 font-display text-xl font-extrabold text-accent-500">{MAKIETY.indexOf(x) + 1}</span>
                <span className="flex-1"><span className="block font-semibold">{x.tytul}</span><span className={`block text-[13px] ${T.przygaszony}`}>{x.opis}</span></span>
                <span aria-hidden="true" className={T.przygaszony}>›</span>
              </Link>
            ))}
          </section>
        ))}
      </Kolumna>
    </Ekran>
  );
}
