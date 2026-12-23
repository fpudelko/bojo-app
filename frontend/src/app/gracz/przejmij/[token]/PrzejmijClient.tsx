'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { format, parseISO } from 'date-fns';
import { pl } from 'date-fns/locale';
import { Calendar, Check, MapPin, UserCheck, Loader2, Ban, Users, Wallet, TicketCheck, Mail } from 'lucide-react';
import { pobierzIcs, linkGoogleKalendarz } from '@/lib/kalendarz';
import PrzyciskKalendarza from '@/components/events/PrzyciskKalendarza';
import Header from '@/components/layout/Header';
import Button from '@/components/ui/Button';
import { useAuth, displayName } from '@/lib/auth';
import { KORZYSCI_KONTA } from '@/content/kontoGoscia';
import SmsGoscia from '@/components/events/SmsGoscia';
import TwojaPlatnosc from '@/components/events/TwojaPlatnosc';
import { zl } from '@/lib/kwota';
import {
  podejrzyjWpisGoscia, przejmijWpisGoscia, wypiszWpisGoscia,
  przyjmijOferteGoscia, odpuscOferteGoscia, ustawEmailGoscia, type PodgladWpisuGoscia,
} from '@/lib/guestClaim';
import { zapomnijWpisGoscia } from '@/lib/mojWpisGoscia';
import { usePotwierdzenie } from '@/lib/usePotwierdzenie';
import { zWielkiejLitery } from '@/lib/utils';

/**
 * „Twój zapis" — strona wpisu gościa bez konta.
 *
 * BYŁA to strona jednej akcji („potwierdź, że to Ty"). Od migracji `128` jest
 * jedynym miejscem, w którym gość bez konta ma jakikolwiek WPŁYW na swój
 * zapis, więc pokazuje też stan meczu i pozwala się wypisać.
 *
 * Skąd ta zmiana. Zapis gościa był jedynym w Bojo, którego zapisany nie mógł
 * cofnąć — usunąć go mógł wyłącznie organizator. Do tego żaden wyzwalacz
 * powiadomień gościa nie widzi (`user_id IS NOT NULL` w `070`, `114`, `116`),
 * więc o odwołaniu meczu nie dowiadywał się w ogóle. Skutki brał na siebie
 * organizator: skład kłamał w tej części, którą sam przyprowadził.
 *
 * Uprawnieniem jest sam link — model jak `join_code`. Dlatego strona działa
 * bez logowania, a token od migracji `127` nie jest już czytelny z wiersza
 * składu, więc zna go wyłącznie ten, komu go wysłano.
 *
 * Podgląd ładuje się PRZED logowaniem, celowo: człowiek musi zobaczyć, o który
 * mecz i o czyje imię chodzi, zanim zdecyduje, czy zakładać konto. Odwrotna
 * kolejność (najpierw zaloguj się, potem zobacz) to prośba o zaufanie w ciemno.
 */
export default function PrzejmijClient({ token }: { token: string }) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [podglad, setPodglad] = useState<PodgladWpisuGoscia | null>(null);
  const [ladowanie, setLadowanie] = useState(true);
  const [blad, setBlad] = useState<string | null>(null);
  const [zajete, setZajete] = useState(false);
  const [wypisany, setWypisany] = useState(false);
  const { potwierdz, oknoPotwierdzenia } = usePotwierdzenie();

  const [emailInput, setEmailInput] = useState('');
  const [zapisujeEmail, setZapisujeEmail] = useState(false);
  const [emailBlad, setEmailBlad] = useState<string | null>(null);
  const [emailZapisany, setEmailZapisany] = useState(false);

  useEffect(() => {
    let anulowane = false;
    podejrzyjWpisGoscia(token)
      .then((p) => { if (!anulowane) setPodglad(p); })
      .catch((e) => { if (!anulowane) setBlad(e instanceof Error ? e.message : 'Błąd'); })
      .finally(() => { if (!anulowane) setLadowanie(false); });
    return () => { anulowane = true; };
  }, [token]);

  /** Przyjęcie zaproponowanego miejsca (migracja `137`).
   *
   *  Do `137` gość na rezerwie nie dostawał oferty NIGDY — kolejka pomijała go
   *  po cichu, bo oferta szła wyłącznie przez `notifications`, a te wymagają
   *  konta. Skoro oferta idzie teraz mailem, musi być gdzie ją przyjąć: bez
   *  tego przycisku mail byłby kolejną obietnicą bez pokrycia. */
  const przyjmijOferte = useCallback(async () => {
    setZajete(true);
    setBlad(null);
    try {
      const eventId = await przyjmijOferteGoscia(token);
      router.push(`/wydarzenia/${eventId}`);
    } catch (e) {
      setBlad(e instanceof Error ? e.message : 'Nie udało się przyjąć miejsca');
      setZajete(false);
    }
  }, [token, router]);

  const odpuscOferte = useCallback(async () => {
    if (await potwierdz({
      tytul: 'Odpuszczasz to miejsce?',
      konsekwencje: [
        'Miejsce dostanie kolejna osoba z listy rezerwowej.',
        // Ta sama reguła i ten sam tekst co dla konta (migracja `135`):
        // świadoma odmowa jest ostateczna, samo niezdążenie — nie.
        'Wypadasz z kolejki rezerwowej, kolejnej oferty nie będzie. Organizator nadal może dopisać Cię ręcznie.',
      ],
      potwierdzLabel: 'Odpuszczam',
      wariant: 'destrukcyjny',
    }) !== 'tak') return;
    setZajete(true);
    setBlad(null);
    try {
      await odpuscOferteGoscia(token);
      const swiezy = await podejrzyjWpisGoscia(token);
      setPodglad(swiezy);
    } catch (e) {
      setBlad(e instanceof Error ? e.message : 'Nie udało się odpuścić miejsca');
    } finally { setZajete(false); }
  }, [token, potwierdz]);

  const przejmij = useCallback(async () => {
    if (!user) return;
    setZajete(true);
    setBlad(null);
    try {
      const eventId = await przejmijWpisGoscia(token, displayName(user));
      router.push(`/wydarzenia/${eventId}`);
    } catch (e) {
      setBlad(e instanceof Error ? e.message : 'Nie udało się przejąć wpisu.');
      setZajete(false);
    }
  }, [user, token, router]);

  /** „Nie mogę grać" — jedyna droga, jaką gość bez konta ma do zwolnienia
   *  swojego miejsca. Bez niej „wypiszcie mnie" szło na WhatsAppa, a skład
   *  w Bojo zostawał nieaktualny do chwili, aż organizator to zauważy. */
  const wypisz = useCallback(async () => {
    if (!podglad) return;
    if (await potwierdz({
      tytul: 'Wypisać Cię z tego meczu?',
      konsekwencje: [
        'Zwolnisz swoje miejsce, dostanie je pierwsza osoba z listy rezerwowej.',
        'Organizator zobaczy zmianę w składzie.',
        'Żeby wrócić, trzeba zapisać się od nowa, a miejsca może już nie być.',
      ],
      potwierdzLabel: 'Wypisz mnie',
      anulujLabel: 'Zostaję',
      wariant: 'destrukcyjny',
    }) !== 'tak') return;

    setZajete(true);
    setBlad(null);
    try {
      await wypiszWpisGoscia(token);
      // Token przestał do czegokolwiek prowadzić — pamięć na urządzeniu też
      // musi zniknąć, inaczej strona meczu dalej twierdziłaby „jesteś zapisany".
      zapomnijWpisGoscia(podglad.eventId);
      setWypisany(true);
    } catch (e) {
      setBlad(e instanceof Error ? e.message : 'Nie udało się wypisać.');
    } finally {
      setZajete(false);
    }
  }, [podglad, token, potwierdz]);

  /** Gość zostawia e-mail pod swoim linkiem (migracja `168`, Z-5).
   *
   *  PO CO. Organizator dopisuje ludzi ręką i zwykle nie zna ich adresów —
   *  na produkcji 29 z 29 takich wpisów w 60 dni jest bez e-maila, więc ci
   *  ludzie nie dostają od Bojo NICZEGO (ani potwierdzenia, ani „jutro
   *  grasz", ani informacji o odwołaniu). Ten formularz jest jedyną drogą,
   *  jaką tacy goście mają, żeby to sobie naprawić — bez zakładania konta. */
  const zapiszEmail = useCallback(async () => {
    setZapisujeEmail(true);
    setEmailBlad(null);
    try {
      const ok = await ustawEmailGoscia(token, emailInput);
      if (!ok) {
        // Ktoś inny zdążył ustawić adres w międzyczasie albo mecz się właśnie
        // zaczął/odwołał — token jest uprawnieniem tylko do PIERWSZEGO adresu.
        setEmailBlad('Nie udało się zapisać adresu. Odśwież stronę.');
        const swiezy = await podejrzyjWpisGoscia(token);
        setPodglad(swiezy);
        return;
      }
      setPodglad((p) => (p ? { ...p, maEmail: true } : p));
      setEmailZapisany(true);
    } catch (e) {
      setEmailBlad(e instanceof Error ? e.message : 'Nie udało się zapisać adresu.');
    } finally {
      setZapisujeEmail(false);
    }
  }, [token, emailInput]);

  // Auto-przejęcie: gdy link niesie `?auto=1` (wraca z zapisu jako gość na
  // Google/hasło z EventDetailClient), nie ma po co pytać jeszcze raz „czy to
  // Ty" — użytkownik przed chwilą sam wpisał swoje imię i e-mail w tym samym
  // oknie przeglądarki. Inne wejścia na tę stronę (np. link wysłany SMS-em
  // przez organizatora) nie mają `?auto=1` i nadal wymagają świadomego kliku.
  const autoProbowane = useRef(false);
  useEffect(() => {
    if (autoProbowane.current) return;
    if (ladowanie || authLoading) return;
    if (!podglad || podglad.juzPrzejety) return;
    if (!user) return;
    if (typeof window === 'undefined') return;
    if (new URLSearchParams(window.location.search).get('auto') !== '1') return;
    autoProbowane.current = true;
    przejmij();
  }, [ladowanie, authLoading, podglad, user, przejmij]);

  const ramka = (tresc: React.ReactNode) => (
    <div className="min-h-screen flex flex-col bg-canvas">
      <Header />
      <main className="flex-1 w-full max-w-md mx-auto px-4 py-10">{tresc}</main>
    </div>
  );

  if (ladowanie || authLoading) {
    return ramka(
      <div className="flex justify-center py-16 text-slate-300">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>,
    );
  }

  if (!podglad) {
    return ramka(
      <div className="rounded-2xl bg-white p-6 text-center shadow-sm">
        <h1 className="font-display text-xl font-bold text-ink">Link nieaktualny</h1>
        <p className="mt-2 text-sm text-slate-600">
          Ten link nie prowadzi do żadnego wpisu. Mógł zostać już użyty albo organizator usunął
          gracza ze składu.
        </p>
        <Link href="/mapa?gry=1" className="mt-5 inline-block">
          <Button variant="outline">Zobacz otwarte mecze</Button>
        </Link>
      </div>,
    );
  }

  if (wypisany) {
    return ramka(
      <div className="rounded-2xl bg-white p-6 text-center shadow-sm">
        <h1 className="font-display text-xl font-bold text-ink">Wypisaliśmy Cię z meczu</h1>
        <p className="mt-2 text-sm text-slate-600">
          Twoje miejsce wróciło do puli. Jeśli to pomyłka, możesz zapisać się jeszcze raz,
          o ile miejsce nadal jest wolne.
        </p>
        <Link href={`/wydarzenia/${podglad.eventId}`} className="mt-5 inline-block">
          <Button variant="outline">Wróć do meczu</Button>
        </Link>
      </div>,
    );
  }

  if (podglad.juzPrzejety) {
    return ramka(
      <div className="rounded-2xl bg-white p-6 text-center shadow-sm">
        <h1 className="font-display text-xl font-bold text-ink">Ten wpis ma już właściciela</h1>
        <p className="mt-2 text-sm text-slate-600">
          Ktoś przejął go wcześniej. Jeśli to pomyłka, napisz do organizatora meczu.
        </p>
        <Link href={`/wydarzenia/${podglad.eventId}`} className="mt-5 inline-block">
          <Button variant="outline">Zobacz mecz</Button>
        </Link>
      </div>,
    );
  }

  return ramka(
    <div className="rounded-2xl bg-white p-6 shadow-sm">
      {/* ODWOŁANIE NA SAMEJ GÓRZE. Gość bez konta nie dostaje o nim żadnego
          powiadomienia (wyzwalacz `070` pomija wiersze bez `user_id`), więc ta
          strona jest jedynym miejscem w Bojo, gdzie może się o tym dowiedzieć —
          i musi to zobaczyć, zanim przeczyta cokolwiek innego. */}
      {podglad.statusMeczu === 'cancelled' && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
          <Ban className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <div>
            <p className="text-sm font-semibold text-red-700">Mecz odwołany</p>
            <p className="text-xs text-red-600">Organizator odwołał ten mecz, nie odbędzie się.</p>
          </div>
        </div>
      )}

      {/* OFERTA ZWOLNIONEGO MIEJSCA — najważniejsza rzecz na tej stronie, gdy
          stoi, bo ma termin. Nad nagłówkiem, tak jak baner odwołania. */}
      {podglad.ofertaDo && podglad.moznaZmieniac && podglad.statusMeczu !== 'cancelled' && (
        <div className="mb-4 rounded-2xl border-2 border-green-300 bg-green-50 p-4">
          <p className="flex items-center gap-2 text-sm font-bold text-green-900">
            <TicketCheck className="h-4 w-4 shrink-0" />
            Zwolniło się miejsce, jest Twoje
          </p>
          <p className="mt-1 text-xs text-green-800">
            Masz czas do{' '}
            <span className="font-semibold">
              {format(new Date(podglad.ofertaDo), 'EEEE, d MMMM, HH:mm', { locale: pl })}
            </span>
            . Później miejsce przejdzie do kolejnej osoby, a Ty wrócisz na koniec kolejki.
          </p>
          <div className="mt-3 flex gap-2">
            <Button onClick={przyjmijOferte} isLoading={zajete} className="flex-1">
              Wchodzę
            </Button>
            <Button onClick={odpuscOferte} variant="outline" disabled={zajete} className="flex-1">
              Odpuszczam
            </Button>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 text-primary-700">
        <UserCheck className="h-5 w-5" />
        <span className="text-xs font-semibold uppercase tracking-wide">Twój zapis</span>
      </div>

      <h1 className="mt-2 font-display text-xl font-bold text-ink">
        {podglad.czekaNaAkceptacje
          ? `Czekasz na akceptację jako „${podglad.imie}"`
          : podglad.naRezerwie
            ? `Jesteś na liście rezerwowej jako „${podglad.imie}"`
            : `Masz miejsce w składzie jako „${podglad.imie}"`}
      </h1>
      {/* „Przejmij ten wpis" nikomu nic nie mówiło: „wpis" to słowo z naszej
          bazy danych, nie z języka gracza. Chodzi o jedno — potwierdzić, że ten
          ktoś w składzie to Ty. Bez podpowiedzi „bez zapisywania się drugi raz",
          bo sugerowała, że drugi zapis jest alternatywą; nie jest, zrobiłby
          w składzie dwie pozycje o tym samym imieniu. */}
      <p className="mt-1 text-sm text-slate-600">
        {podglad.moznaZmieniac
          ? 'Zachowaj ten link, stąd sprawdzisz mecz i wypiszesz się, gdyby coś wypadło.'
          : 'Ten mecz już się zaczął, składu nie da się już zmienić.'}
      </p>

      <div className="mt-4 space-y-1.5 rounded-xl bg-slate-50 p-4 text-sm text-slate-700">
        <p className="font-semibold text-ink">{podglad.tytul}</p>
        <p className="flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5 text-slate-400" />
          <span>
            {zWielkiejLitery(format(parseISO(podglad.data), 'EEEE, d MMMM', { locale: pl }))}
          </span>
          {' · '}
          {podglad.godzina?.slice(0, 5)}
        </p>
        {podglad.miejsce && (
          <p className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-slate-400" /> {podglad.miejsce}
          </p>
        )}
        {podglad.maxGraczy > 0 && (
          <p className="flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-slate-400" />
            {podglad.wSkladzie}/{podglad.maxGraczy} w składzie
          </p>
        )}
        {podglad.kosztGrosze > 0 && (
          <p className="flex items-center gap-1.5">
            <Wallet className="h-3.5 w-3.5 text-slate-400" />
            {zl(podglad.kosztGrosze)} od osoby
          </p>
        )}
      </div>

      {/* Lovable audit A7: the page had no way back to the match itself, and
          the calendar lived only on the match page. Both go right under the
          summary, before the e-mail and the account. */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Link href={`/wydarzenia/${podglad.eventId}`} className="block">
          <Button className="w-full">Przejdź do meczu →</Button>
        </Link>
        {podglad.statusMeczu !== 'cancelled' ? (() => {
          // Google Calendar or the .ics file, like the match page (2026-12-21):
          // on an iPhone the file always opens Apple Calendar.
          const mecz = {
            id: podglad.eventId,
            tytul: podglad.tytul,
            data: podglad.data,
            godzina: podglad.godzina,
            miejsce: podglad.miejsce || null,
            url: `${window.location.origin}/wydarzenia/${podglad.eventId}`,
          };
          return (
            <PrzyciskKalendarza
              onGoogle={() => { window.open(linkGoogleKalendarz(mecz), '_blank', 'noopener,noreferrer'); }}
              onPlik={() => { pobierzIcs(mecz); }}
              podpis="Do kalendarza"
              klasa="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 active:scale-[0.97] dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
            />
          );
        })() : <span />}
      </div>

      {/* GOŚĆ ZOSTAWIA E-MAIL (migracja `168`, Z-5). Jedyna droga, jaką ma
          osoba dopisana ręką przez organizatora, żeby dostawać przypomnienia
          i informację o odwołaniu — bez zakładania konta. Token jest
          uprawnieniem, ale adres da się ustawić TYLKO RAZ (baza pilnuje
          reszty), więc formularz znika, gdy adres już jest. */}
      {(!podglad.maEmail || emailZapisany) && podglad.moznaZmieniac && podglad.statusMeczu !== 'cancelled' && (
        <div className="mt-4 rounded-xl border border-slate-200 p-4">
          {emailZapisany ? (
            <p className="flex items-center gap-1.5 text-sm font-semibold text-green-700">
              <Check className="h-4 w-4 shrink-0" />
              Gotowe. Potwierdzenie wysłaliśmy na podany adres.
            </p>
          ) : (
            <>
              <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                Przypomnienie na e-mail
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Zostaw adres, a dzień przed meczem przypomnimy Ci o nim. Napiszemy też, gdyby
                mecz się zmienił albo odwołał. Konto nie jest potrzebne.
              </p>
              <div className="mt-3 sm:flex sm:gap-2">
                <input
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="Twój adres e-mail"
                  className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 sm:flex-1"
                />
                <Button
                  onClick={zapiszEmail}
                  isLoading={zapisujeEmail}
                  disabled={!emailInput.trim()}
                  className="mt-2 w-full sm:mt-0 sm:w-auto"
                >
                  Zapisz adres
                </Button>
              </div>
              {emailBlad && <p className="mt-2 text-xs text-red-600">{emailBlad}</p>}
            </>
          )}
        </div>
      )}
      {podglad.maEmail && !emailZapisany && podglad.statusMeczu !== 'cancelled' && (
        <p className="mt-3 text-xs text-slate-500">
          Przypomnienie i wiadomości o zmianach przyjdą na e-mail podany przy zapisie.
        </p>
      )}

      <SmsGoscia
        token={token}
        moznaZapisac={podglad.moznaZmieniac && podglad.statusMeczu !== 'cancelled'}
      />

      {/* TWOJA PŁATNOŚĆ — ta sama karta co na stronie meczu u gracza z kontem.
          Do migracji `163` gość widział tu samą kwotę: ani sposobu, ani statusu
          wpłaty, ani numeru BLIK, którego nie miał skąd wziąć (RLS na
          `event_blik` nie oddaje go anonimowi). Tu trafia z maila „Sprawdź
          skład”, więc to jest jedyne miejsce, gdzie może go zobaczyć
          (W-4, docs/faza1-przejscie-e2e-plan.md). Rezerwa i poczekalnia nie
          płacą — jak na stronie meczu. */}
      {podglad.kosztGrosze > 0 && !podglad.naRezerwie && !podglad.czekaNaAkceptacje
        && podglad.statusMeczu !== 'cancelled' && (
        <div className="mt-4">
          {/* Warunek liczy metodę WYBRANĄ, a bez niej — czy mecz w ogóle
              przyjmuje BLIK (Z-6, docs/faza1-runda10-plan.md): gość dopisany
              przez organizatora nie ma wybranej metody, ale kartę BLIK-a i tak
              zobaczy, więc zapowiedź numeru ma się pojawić także dla niego. */}
          {podglad.blikPozniej
            && (podglad.metodaPlatnosci === 'blik' || (!podglad.metodaPlatnosci && podglad.metodyPlatnosci.includes('blik')))
            && (
            <p className="mb-2 text-xs text-slate-500">
              Wróć tu przed meczem po numer BLIK.
              {podglad.maEmail ? ' Link do tej strony masz też w mailu.' : ''}
            </p>
          )}
          <TwojaPlatnosc
            kosztGrosze={podglad.kosztGrosze}
            znizkaKartyGrosze={podglad.znizkaKartyGrosze}
            kartaSportowa={podglad.kartaSportowa}
            metoda={podglad.metodaPlatnosci}
            metodyMeczu={podglad.metodyPlatnosci}
            blikTelefon={podglad.blikTelefon}
            blikPozniej={podglad.blikPozniej}
            pokazStatus={podglad.pokazStatusPlatnosci}
            oplacone={podglad.oplacone}
          />
        </div>
      )}

      {blad && (
        <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {blad}
        </p>
      )}

      {user ? (
        <Button onClick={przejmij} isLoading={zajete} className="mt-5 w-full" size="lg">
          To ja, potwierdzam
        </Button>
      ) : (
        <>
          {/* Lovable audit A7: the account is an offer, not the main action
              of this page, so it sits in its own card under the match. After
              logging in we come back right here and the entry gets confirmed. */}
          <div className="mt-5 rounded-xl border border-slate-200 p-4">
            <p className="text-sm font-bold text-ink">Chcesz zapisywać się jednym kliknięciem?</p>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-600">
              {KORZYSCI_KONTA.map((korzysc) => (
                <li key={korzysc} className="flex gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary-600" />
                  {korzysc}
                </li>
              ))}
            </ul>
            <Link href={`/logowanie?next=${encodeURIComponent(`/gracz/przejmij/${token}`)}`} className="mt-3 block">
              <Button variant="outline" className="w-full">Załóż konto (30 sekund)</Button>
            </Link>
            <p className="mt-2 text-center text-xs text-slate-500">
              Masz już konto?{' '}
              <Link
                href={`/logowanie?next=${encodeURIComponent(`/gracz/przejmij/${token}`)}`}
                className="font-semibold text-primary-700 underline"
              >
                Zaloguj się
              </Link>
              , a ten zapis przypiszemy do Ciebie.
            </p>
          </div>
        </>
      )}

      {/* „NIE MOGĘ GRAĆ" — druga akcja tej strony i cały powód, dla którego
          gość ma tu w ogóle wracać. Stoi POD zachętą do konta, bo konto jest
          lepszym wyjściem (powiadomienia, kolejne mecze), ale nie schowana:
          człowiek, który nie może przyjść, musi to załatwić w dwa dotknięcia,
          inaczej napisze na WhatsAppie i skład w Bojo zostanie nieaktualny.

          Znika po rozpoczęciu meczu i przy wpisie przejętym — obie reguły
          liczy baza (`mozna_zmieniac` w `podejrzyj_wpis_goscia`), więc
          interfejs nie zgaduje ich drugi raz. */}
      {podglad.moznaZmieniac && (
        <button
          type="button"
          onClick={wypisz}
          disabled={zajete}
          className="mt-5 w-full border-t border-slate-100 pt-4 text-center text-sm font-semibold text-red-600 transition hover:text-red-700 disabled:opacity-50"
        >
          Nie mogę grać, wypisz mnie
        </button>
      )}

      {oknoPotwierdzenia}
    </div>,
  );
}
