import { LANDING_DIRECT_ANSWER } from './content';

/** Bezpośrednia odpowiedź na "czym jest Bojo", zaraz pod hero. Osobna,
 *  minimalna sekcja zamiast dopisywania tekstu do LandingStats — hero jest
 *  celowo dostrojone do dokładnie jednego ekranu (patrz komentarz
 *  pierwszy ekran w LandingHero.tsx) i wepchnięcie tu akapitu zepsułoby
 *  tamten rytm; ta sekcja żyje poniżej, poza budżetem pierwszego ekranu.
 *
 *  Same background as the rest of the page (2026-12-05): a quiet paragraph,
 *  not a band of another green. */
export default function LandingDirectAnswer() {
  return (
    <section className="bg-slate-950">
      <p className="mx-auto max-w-2xl px-5 py-6 text-center text-[15px] leading-relaxed text-slate-400 md:text-base">
        {LANDING_DIRECT_ANSWER}
      </p>
    </section>
  );
}
