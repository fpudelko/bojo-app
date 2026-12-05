import LandingHero from './LandingHero';
import LandingWatek from './LandingWatek';
import LandingPokaz from './LandingPokaz';
import LandingDirectAnswer from './LandingDirectAnswer';
import LandingStats from './LandingStats';
import LandingHowItWorks from './LandingHowItWorks';
import LandingMisja from './LandingMisja';
import LandingOpenGames from './LandingOpenGames';
import LandingValues from './LandingValues';
import LandingVenues from './LandingVenues';
import LandingFaq from './LandingFaq';
import LandingZaproszenie from './LandingZaproszenie';
import StickyCta from './StickyCta';

/** The logged-out landing page. Server-rendered so the marketing copy ships
 *  in the first response — no client JS required to read it.
 *
 * Kolejność sekcji po „Jak to działa" jest celowa: człowiek najpierw
 * rozumie CO Bojo robi (trzy kroki), potem KTO i PO CO (misja), potem
 * DOWÓD (otwarte gry, wartości, boiska), a na końcu, po odpowiedzi na
 * zastrzeżenia (FAQ), dostaje powtórzenie małej prośby z rozmowy
 * z organizatorem (zaproszenie) — patrz docs/outreach-organizatorzy.md. */
export default function Landing() {
  return (
    <>
      {/* ONE background for the whole page (2026-12-05): every section sits
          on `bg-slate-950`; they are told apart by spacing, rules and cards,
          not by bands of different greens. */}
      <div className="bg-slate-950">
        <LandingHero />
        <LandingWatek />
        <LandingDirectAnswer />
        <LandingPokaz />
        <LandingStats />
        <LandingHowItWorks />
        <LandingMisja />
        <LandingOpenGames />
        <LandingValues />
        <LandingVenues />
        <LandingFaq />
        {/* Bufor pod pływający `StickyCta` na mobile żyje w dolnym paddingu
            ostatniej sekcji (LandingZaproszenie), nie na tym `<div>`. */}
        <LandingZaproszenie />
      </div>
      <StickyCta />
    </>
  );
}
