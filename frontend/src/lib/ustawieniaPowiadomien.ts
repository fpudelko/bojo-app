import { supabase } from './supabase';

/**
 * Czego użytkownik chce (i nie chce) dostawać na telefon.
 *
 * PRZECHOWUJEMY WYŁĄCZONE, NIE WŁĄCZONE. Domyślnie pusta lista = wszystko
 * działa, więc nowy rodzaj powiadomienia nie wymaga „obudzenia" nikomu
 * ustawień. Przy odwrotnym zapisie każdy nowy rodzaj byłby domyślnie wyłączony
 * dla wszystkich, którzy kiedykolwiek dotknęli tego ekranu — czyli funkcja
 * wchodziłaby martwa.
 *
 * DOTYCZY WYŁĄCZNIE PUSHA. Dzwonek w aplikacji pokazuje wszystko: to jest
 * historia tego, co się wydarzyło, a nie kanał, który przerywa komuś dzień.
 * „Wyłączone" znaczy „nie zawracaj mi telefonu", nie „ukryj to przede mną".
 */

export interface RodzajPowiadomienia {
  typ: string;
  nazwa: string;
  opis: string;
  /** Rzeczy, których wyłączenie prawie zawsze jest pomyłką — oznaczone, żeby
   *  wyłączenie było świadome, a nie przypadkowe przy przelatywaniu listy. */
  wazne?: boolean;
}

/**
 * Kolejność jest treścią: od rzeczy, które wymagają REAKCJI TERAZ, przez
 * zmiany w meczu, po rozmowy. Kto przewinie do połowy i przestanie czytać,
 * i tak zobaczy to, co najważniejsze.
 */
export const RODZAJE_POWIADOMIEN: RodzajPowiadomienia[] = [
  {
    typ: 'reserve_claim_offered',
    nazwa: 'Zwolniło się miejsce',
    opis: 'Jesteś na rezerwie i ktoś się wypisał, masz miejsce do przyjęcia',
    wazne: true,
  },
  {
    // Para do powyższego (migracja `135`). Wygaśnięcie oferty było dotąd
    // CAŁKOWICIE CICHE: gracz nie dowiadywał się, że miejsce przepadło, ani że
    // wraca do kolejki. Stoi zaraz pod ofertą, bo to ta sama sprawa widziana
    // z drugiej strony.
    typ: 'oferta_wygasla',
    nazwa: 'Czas na przyjęcie miejsca minął',
    opis: 'Nie zdążyłeś odpowiedzieć, miejsce poszło dalej, a Ty wracasz na koniec kolejki',
    wazne: true,
  },
  {
    typ: 'mecz_odwolany',
    nazwa: 'Mecz odwołany',
    opis: 'Organizator odwołał mecz, w którym grasz',
    wazne: true,
  },
  {
    // Para do powyższego (migracja `139`). Stoi bezpośrednio pod odwołaniem,
    // bo to ta sama sprawa widziana z drugiej strony — i bo wyłączenie
    // samego sprostowania, przy włączonym odwołaniu, jest ustawieniem
    // „powiedz mi tylko złe wiadomości". Nikt tego świadomie nie chce, ale
    // rozdzielone o dziesięć pozycji dałoby się w to wpaść przypadkiem.
    typ: 'mecz_przywrocony',
    nazwa: 'Mecz jednak się odbędzie',
    opis: 'Organizator cofnął odwołanie meczu, o którego odwołaniu już wiesz',
    wazne: true,
  },
  {
    // Trwałe usunięcie meczu (`116`), nie odwołanie — organizator skasował
    // mecz, nie zostaje po nim nawet strona z informacją „odwołany". Ta sama
    // rodzina co para wyżej: coś unieważnia Twoje plany na ten wieczór.
    typ: 'mecz_usuniety',
    nazwa: 'Mecz usunięty',
    opis: 'Organizator skasował mecz, nie zostaje po nim żaden ślad w Bojo',
    wazne: true,
  },
  {
    // DWA TYPY, KTÓRYCH TU NIE BYŁO, choć realnie przychodzą od migracji `065`
    // i `114` — czyli nie dało się ich wyłączyć nawet dla pusha, a od `140`
    // chodzą także pocztą. Stoją przy odwołaniu, bo to ta sama rodzina:
    // „coś, co unieważnia Twoje plany na ten wieczór".
    typ: 'zmiana_terminu',
    nazwa: 'Zmiana terminu meczu',
    opis: 'Organizator przesunął mecz na inny dzień albo godzinę',
    wazne: true,
  },
  {
    typ: 'zmiana_warunkow_meczu',
    nazwa: 'Zmiana miejsca lub kosztu',
    opis: 'Mecz przeniesiony na inne boisko albo zmieniona cena od osoby',
    wazne: true,
  },
  {
    // Organizator (albo delegat) usunął Cię ze składu (`113`) — dokładnie ta
    // sama waga co zmiana terminu: musisz wiedzieć, że w tym meczu już nie
    // grasz, żeby zdążyć poszukać czegoś innego.
    typ: 'usuniety_ze_skladu',
    nazwa: 'Usunięto Cię ze składu',
    opis: 'Organizator albo delegat wypisał Cię z meczu',
    wazne: true,
  },
  {
    typ: 'pytanie_o_udzial',
    nazwa: 'Pytanie, czy grasz',
    opis: 'Organizator pyta ekipę, kto wchodzi',
    wazne: true,
  },
  {
    typ: 'zaproszenie_na_mecz',
    nazwa: 'Zaproszenie na mecz',
    opis: 'Ktoś zaprosił Cię imiennie',
    wazne: true,
  },
  {
    typ: 'prosba_o_dolaczenie',
    nazwa: 'Prośba o dołączenie',
    opis: 'Ktoś chce wejść do Twojego meczu i czeka na zgodę',
    wazne: true,
  },
  {
    // Odpowiedź na prośbę wyżej — dwie strony tej samej sprawy, więc stoją
    // obok siebie. Ani jedna, ani druga nie wymaga już żadnej decyzji (ta
    // zapadła), stąd bez `wazne`.
    typ: 'zapis_zaakceptowany',
    nazwa: 'Zapis przyjęty',
    opis: 'Organizator zaakceptował Twoją prośbę o dołączenie',
  },
  {
    typ: 'prosba_odrzucona',
    nazwa: 'Prośba odrzucona',
    opis: 'Organizator nie przyjął Twojej prośby o dołączenie',
  },
  {
    // Konto założone po zapisie bez konta (`084`) — token przejęcia wpisu
    // gościa ma termin ważności, więc zwłoka kosztuje utracony skład i
    // historię. Ten sam poziom pilności co prośba o dołączenie wyżej.
    typ: 'niepotwierdzony_wpis_goscia',
    nazwa: 'Potwierdź swój zapis',
    opis: 'Masz niepotwierdzony wpis na mecz sprzed założenia konta',
    wazne: true,
  },
  {
    // Migracja `129`. Pierwsze powiadomienie w Bojo, które powstaje SAMO,
    // z zegara — reszta jest reakcją na czyjeś kliknięcie. Dla organizatora
    // niesie dodatkowo liczbę brakujących osób, bo dzień wcześniej to ostatni
    // moment, w którym da się z tym cokolwiek zrobić.
    typ: 'przypomnienie_o_meczu',
    nazwa: 'Przypomnienie dzień przed',
    opis: 'Jutro grasz, godzina, miejsce i stan składu',
    wazne: true,
  },
  {
    typ: 'po_meczu_do_domkniecia',
    nazwa: 'Po meczu: wynik i rozliczenie',
    opis: 'Dostaje organizator dzień po meczu i tylko wtedy, gdy zostało coś do domknięcia',
  },
  {
    // Próg „gra się odbędzie" (`097`, `SHOW_MIN_PLAYERS_THRESHOLD`) — flaga
    // dziś wyłączona, ale mecze założone przed jej wyłączeniem mogą mieć próg
    // ustawiony, więc te dwa typy wciąż realnie wychodzą do CAŁEGO składu,
    // nie tylko organizatora. „Zagrożona" jest `wazne`, bo to jest dokładnie
    // ta sama rodzina co zmiana terminu — plan na wieczór staje pod znakiem
    // zapytania; „potwierdzona" jest samą dobrą wiadomością, więc nie.
    typ: 'gra_zagrozona',
    nazwa: 'Mecz zagrożony',
    opis: 'Skład spadł poniżej minimum, mecz może się nie odbyć',
    wazne: true,
  },
  {
    typ: 'gra_potwierdzona',
    nazwa: 'Gramy',
    opis: 'Skład przekroczył minimum, mecz jest pewny',
  },
  {
    // Stan składu — ta sama rodzina co przypomnienie i „po meczu": Bojo mówi
    // organizatorowi, gdzie stoi jego mecz, bez czyjegoś kliknięcia jako
    // powodu (migracja `079`).
    typ: 'komplet_skladu',
    nazwa: 'Komplet',
    opis: 'Skład Twojego meczu jest pełny',
  },
  {
    // Migracja `222`: zapisy zbierane w jeden wpis, dopóki organizator go nie
    // przeczyta, więc to nie jest ping przy każdej osobie.
    typ: 'nowy_w_skladzie',
    nazwa: 'Nowe osoby w składzie',
    opis: 'Ktoś dołączył do Twojego meczu',
  },
  {
    typ: 'zwolnilo_sie_miejsce',
    nazwa: 'Zwolniło się miejsce',
    opis: 'Ktoś wypisał się z Twojego meczu, skład przestał być pełny',
  },
  {
    typ: 'sklady_opublikowane',
    nazwa: 'Są składy',
    opis: 'Organizator opublikował podział na drużyny',
  },
  {
    typ: 'nowy_mecz_w_grupie',
    nazwa: 'Nowy mecz w ekipie',
    opis: 'Ktoś z Twojej ekipy założył mecz',
  },
  {
    // Gry cykliczne usunięte całkowicie (decyzja właściciela, runda 9) —
    // baza już nigdy nie wstawi tego typu, ale migracja `073`, która kiedyś
    // to robiła, zostaje w historii niezmieniona (migracji się nie edytuje
    // wstecz) — `typyPowiadomien.test.ts` skanuje WSZYSTKIE migracje, więc
    // wciąż go tam znajdzie i będzie wymagać tego wiersza. Usunięcie go
    // wygląda na sprzątanie, a w rzeczywistości psuje test S-7.
    typ: 'nowy_termin_serii',
    nazwa: 'Nowy termin w serii',
    opis: 'Powstał kolejny termin Twojej cyklicznej gierki',
  },
  {
    typ: 'wiadomosc_w_meczu',
    nazwa: 'Wiadomości w meczu',
    opis: 'Ktoś napisał w rozmowie meczu, w którym grasz, najwyżej raz na godzinę',
  },
  {
    typ: 'wiadomosc_w_grupie',
    nazwa: 'Wiadomości w ekipie',
    opis: 'Ktoś napisał na tablicy Twojej ekipy, najwyżej raz na godzinę',
  },
  {
    typ: 'ogloszenie_w_grupie',
    nazwa: 'Ogłoszenia ekipy',
    opis: 'Przypięty wpis, czyli coś, co kapitan uznał za ważne',
  },
  {
    // Nudge o profilu (`070`/`086`), nie o konkretnym meczu — jedyny typ na
    // liście, który nie dotyczy żadnego wydarzenia.
    typ: 'uzupelnij_profil',
    nazwa: 'Uzupełnij profil',
    opis: 'Konto bez imienia i nazwiska, gracze widzą Cię pod adresem e-mail',
  },
  // Turniej (migracja 145). Cztery typy Etapu 0 — kolejne dochodzą wraz
  // z kolejnymi etapami modułu, patrz docs/turnieje-plan-*.md.
  {
    typ: 'turniej_zgloszenie_druzyny',
    nazwa: 'Zgłoszenie drużyny do turnieju',
    opis: 'Drużyna chce zagrać w Twoim turnieju, czeka na Twoją decyzję',
    wazne: true,
  },
  {
    typ: 'turniej_druzyna_przyjeta',
    nazwa: 'Wasza drużyna przyjęta',
    opis: 'Organizator potwierdził zgłoszenie Waszej drużyny',
    wazne: true,
  },
  {
    typ: 'turniej_druzyna_odrzucona',
    nazwa: 'Decyzja o zgłoszeniu drużyny',
    opis: 'Zgłoszenie trafiło na rezerwę albo nie zostało przyjęte',
  },
  {
    typ: 'turniej_kapitan_przejal',
    nazwa: 'Ktoś przejął drużynę',
    opis: 'Drużyna, którą dopisałeś ręcznie, ma teraz swojego kapitana',
  },
  // Zaproszenie do drużyny (migracja 154). `wazne` jak `zaproszenie_na_mecz`:
  // kapitan czeka na skład, a turniej ma jedną datę i nie przesunie się.
  // Prośby gracza do drużyny (migracja 186). Prośba czeka na decyzję
  // kapitana, więc `wazne` jak zgłoszenie drużyny.
  {
    typ: 'turniej_prosba_do_druzyny',
    nazwa: 'Prośba o dołączenie do drużyny',
    opis: 'Gracz chce dołączyć, mówi „to ja” przy zawodniku albo chce być kapitanem',
    wazne: true,
  },
  {
    typ: 'turniej_prosba_rozpatrzona',
    nazwa: 'Decyzja o Twojej prośbie do drużyny',
    opis: 'Kapitan albo organizator przyjął lub odrzucił Twoją prośbę',
  },
  // Wyniki od kapitanów (migracja 219). Zgłoszony wynik czeka na decyzję
  // organizatora, więc `wazne` jak prośba do drużyny.
  {
    typ: 'turniej_wynik_zgloszony',
    nazwa: 'Wynik meczu do zatwierdzenia',
    opis: 'Kapitan zgłosił wynik meczu w Twoim turnieju',
    wazne: true,
  },
  {
    typ: 'turniej_wynik_rozpatrzony',
    nazwa: 'Decyzja o zgłoszonym wyniku',
    opis: 'Organizator zatwierdził albo odrzucił wynik, który zgłosiłeś',
  },
  // Sparingi (migracja 241).
  {
    typ: 'sparing_zgloszenie',
    nazwa: 'Drużyna chce zagrać sparing',
    opis: 'Rywal zgłosił się do Twojego ogłoszenia i czeka na akceptację',
    wazne: true,
  },
  {
    typ: 'sparing_odpowiedz',
    nazwa: 'Odpowiedź w sprawie sparingu',
    opis: 'Kapitan odpowiedział na zgłoszenie Twojej drużyny',
    wazne: true,
  },
  {
    typ: 'sparing_zmiana',
    nazwa: 'Zmiana w sparingu',
    opis: 'Znalazł się rywal albo zrezygnował, zmienił się termin, miejsce, koszt albo Twój udział',
    wazne: true,
  },
  {
    typ: 'sparing_odwolany',
    nazwa: 'Sparing odwołany',
    opis: 'Sparing, na który umówiła się Twoja drużyna, się nie odbędzie',
    wazne: true,
  },
  {
    typ: 'sparing_przypomnienie',
    nazwa: 'Jutro sparing',
    opis: 'Przypomnienie dzień wcześniej, kapitanowi także o brakach w składzie',
    wazne: true,
  },
  {
    typ: 'sparing_sklad',
    nazwa: 'Skład na sparing',
    opis: 'Masz komplet albo ktoś z Twojego składu się wypisał',
    wazne: true,
  },
  {
    typ: 'wiadomosc_w_skladzie',
    nazwa: 'Wiadomości w składzie na sparing',
    opis: 'Ktoś napisał w rozmowie Twojej drużyny, najwyżej raz na godzinę',
  },
  // Niestandardowe zasady (migracja 230).
  {
    typ: 'turniej_prosba_o_zasady',
    nazwa: 'Prośba o niestandardowe zasady',
    opis: 'Tylko administratorzy Bojo: organizator opisał zasady, których nie umiemy',
  },
  {
    typ: 'turniej_zasady_gotowe',
    nazwa: 'Odpowiedź w sprawie zasad turnieju',
    opis: 'Bojo odpisało na Twoją prośbę o niestandardowe zasady',
  },
  // Zapis na mecz z wymaganym numerem (migracja 240).
  {
    typ: 'zagraniczny_numer',
    nazwa: 'Zagraniczny numer przy zapisie',
    opis: 'Tylko administratorzy Bojo: ktoś chciał się zapisać na mecz z numerem spoza Polski',
  },
  // Asystent AI bez limitu albo środków (migracja 243).
  {
    typ: 'asystent_awaria',
    nazwa: 'Asystent AI nie działa',
    opis: 'Tylko administratorzy Bojo: skończył się limit wydatków albo Anthropic odrzuca zapytania',
  },
  // Ktoś spoza zespołu założył grę (migracja 246).
  {
    typ: 'admin_nowy_turniej',
    nazwa: 'Ktoś założył turniej',
    opis: 'Tylko administratorzy Bojo: nowy turniej osoby spoza zespołu',
  },
  {
    typ: 'admin_nowy_mecz',
    nazwa: 'Ktoś założył mecz',
    opis: 'Tylko administratorzy Bojo: nowy mecz albo sparing osoby spoza zespołu',
  },
  // Moderacja (migracja 249).
  {
    typ: 'admin_zgloszenie_tresci',
    nazwa: 'Zgłoszona treść',
    opis: 'Tylko administratorzy Bojo: ktoś zgłosił wiadomość, profil albo mecz',
    wazne: true,
  },
  {
    typ: 'tresc_usunieta',
    nazwa: 'Usunięta treść',
    opis: 'Administrator usunął coś, co opublikowałeś, z podanym powodem',
    wazne: true,
  },
  // „To ja” bez zatwierdzenia (migracja 199): kapitan dowiaduje się, że ktoś
  // przypiął się do wpisu w składzie, i może to cofnąć na ekranie drużyny.
  {
    typ: 'turniej_to_ja',
    nazwa: 'Ktoś przypiął się do składu Twojej drużyny',
    opis: 'Zawodnik dopisany bez konta powiedział „to ja”; pomyłkę odepniesz na ekranie drużyny',
  },
  // Kilku zawodników z linku zbiera się w jedno powiadomienie (migracja 225).
  {
    typ: 'turniej_nowy_w_druzynie',
    nazwa: 'Nowy zawodnik w drużynie turniejowej',
    opis: 'Ktoś dołączył z linku drużyny albo kapitan przejął drużynę w Twoim turnieju',
  },
  {
    typ: 'turniej_zaproszenie_do_druzyny',
    nazwa: 'Zaproszenie do drużyny turniejowej',
    opis: 'Kapitan zaprasza Cię do składu na turniej',
    wazne: true,
  },
  // Terminarz (migracja 146). Ta sama waga co `zmiana_terminu` dla zwykłego
  // meczu: zmienia plan na konkretny dzień, więc `wazne`.
  {
    typ: 'turniej_terminarz_gotowy',
    nazwa: 'Terminarz turnieju gotowy',
    opis: 'Organizator ułożył plan meczów, sprawdź, kiedy gracie',
    wazne: true,
  },
  {
    typ: 'turniej_zmiana_terminu',
    nazwa: 'Zmiana terminarza turnieju',
    opis: 'Organizator przesunął godziny meczów Twojego turnieju',
    wazne: true,
  },
  // Migracja 155. `wazne`: przychodzi w dniu turnieju, kilka minut przed
  // wejściem na boisko — wyłączenie go czyni z niego rzecz bezużyteczną,
  // a nie mniej natrętną.
  {
    typ: 'turniej_nastepny_mecz',
    nazwa: 'Wasz mecz jest następny',
    opis: 'Poprzedni mecz na Waszej arenie się skończył, gracie za chwilę',
    wazne: true,
  },
  // Ogłoszenie organizatora (migracja 150) — jedyna wiadomość w tym module,
  // więc `wazne`, tak jak terminarz.
  {
    typ: 'turniej_ogloszenie',
    nazwa: 'Ogłoszenie w turnieju',
    opis: 'Organizator napisał coś do wszystkich drużyn',
    wazne: true,
  },
  {
    // Alert o nowym meczu w okolicy (`game_alerts`). WSTAWIA GO FUNKCJA
    // BRZEGOWA `notify-game-alert`, nie migracja — i właśnie dlatego przez rok
    // nie było go na tej liście: strażnik `typyPowiadomien.test.ts` czytał
    // wyłącznie `supabase/migrations/*.sql`. Skutek był dokładnie taki, przed
    // jakim ostrzega nagłówek tego pliku: push o alercie przychodził i NIE
    // DAŁO SIĘ GO WYŁĄCZYĆ na telefonie. Robi się to ważne od 2026-09-14,
    // bo alert jest domyślnie bezterminowy.
    //
    // NA KOŃCU LISTY, bo kolejność w tym pliku jest treścią: od rzeczy
    // wymagających reakcji TERAZ po czystą informację. Alert nie prosi
    // o żadną decyzję — mówi tylko, że coś się pojawiło.
    typ: 'game_alert',
    nazwa: 'Nowy mecz w okolicy',
    opis: 'Pojawił się mecz pasujący do Twojego alertu',
  },
];

/**
 * Rodzaje, które chodzą TAKŻE POCZTĄ — dwie listy, ta sama para co
 * w wyzwalaczu `wyslij_mail_po_powiadomieniu()` (migracje `140`/`169`).
 *
 * DLACZEGO DWIE LISTY, NIE JEDNA. Poczta jest kanałem, który przerywa dzień;
 * wysyłana przy byle czym przestaje być czytana, a wtedy przestaje działać
 * także przy rzeczach ważnych. `RODZAJE_MAILOWE_ZAWSZE` (migracja `140`) to
 * cztery rodzaje, przy których niedoręczenie kończy się CZYIMŚ WYJAZDEM NA
 * BOISKO — mail idzie zawsze, niezależnie od pusha. `RODZAJE_MAILOWE_BEZ_PUSHA`
 * (migracja `169`) to cztery rodzaje, które dziś chodzą wyłącznie pushem/
 * dzwonkiem, a mailem dostają ZAPAS wyłącznie wtedy, gdy konto nie ma żadnej
 * subskrypcji push — bo 9/10 kont jej nie ma.
 *
 * Obie listy MUSZĄ zgadzać się z warunkami w migracji `169`; pilnuje tego test
 * `ustawieniaPowiadomien.test.ts`. Rozjazd oznaczałby ekran, który obiecuje
 * (albo wyłączenie, albo wysyłkę) czegoś, co baza robi inaczej.
 */
export const RODZAJE_MAILOWE_ZAWSZE = [
  'mecz_odwolany',
  'zmiana_terminu',
  'zmiana_warunkow_meczu',
  'mecz_przywrocony',
] as const;

export const RODZAJE_MAILOWE_BEZ_PUSHA = [
  'przypomnienie_o_meczu',
  'reserve_claim_offered',
  'zaproszenie_na_mecz',
  'po_meczu_do_domkniecia',
] as const;

/** Suma obu list — dla wywołań, którym wystarczy wiedzieć, co w ogóle chodzi
 *  pocztą, bez rozróżniania „zawsze" od „tylko bez pusha". */
export const RODZAJE_MAILOWE = [...RODZAJE_MAILOWE_ZAWSZE, ...RODZAJE_MAILOWE_BEZ_PUSHA] as const;

export async function pobierzWylaczone(userId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('push_wylaczone')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.push_wylaczone as string[] | null) ?? [];
}

/**
 * Zapis całej listy naraz, nie pojedynczego przełącznika.
 *
 * Kolumna jest tablicą, więc dopisywanie i usuwanie po jednym elemencie
 * z dwóch kart naraz kończyłoby się nadpisaniem cudzej zmiany. Przy jednym
 * ekranie ustawień to teoretyczne, ale zapis całości jest tak samo prosty
 * i nie ma tego problemu w ogóle.
 */
export async function zapiszWylaczone(userId: string, wylaczone: string[]): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ push_wylaczone: wylaczone })
    .eq('id', userId);
  if (error) throw new Error(error.message);
}

/** Czysta funkcja do przełączania — testowalna bez bazy. */
export function przelacz(wylaczone: string[], typ: string, wlaczyc: boolean): string[] {
  if (wlaczyc) return wylaczone.filter((x) => x !== typ);
  return wylaczone.includes(typ) ? wylaczone : [...wylaczone, typ];
}

// ---------------------------------------------------------------------------
// Kanał pocztowy (migracja `140`)
// ---------------------------------------------------------------------------
// OSOBNA KOLUMNA, nie wspólna z `push_wylaczone`. To są dwa różne kanały
// o różnej cenie pomyłki: wyłączenie pusha znaczy „nie zawracaj mi telefonu",
// wyłączenie poczty — „nie pisz do mnie". Wspólna lista kazałaby wybierać oba
// naraz, a to nie jest ta sama decyzja.

export async function pobierzMailWylaczone(userId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('mail_wylaczone')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.mail_wylaczone as string[] | null) ?? [];
}

export async function zapiszMailWylaczone(userId: string, wylaczone: string[]): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ mail_wylaczone: wylaczone })
    .eq('id', userId);
  if (error) throw new Error(error.message);
}

/** Rodzaje mailowe w kolejności i z opisami z `RODZAJE_POWIADOMIEN` — żeby ten
 *  sam typ nazywał się na obu listach tak samo. */
export function rodzajeMailowe(): RodzajPowiadomienia[] {
  return RODZAJE_POWIADOMIEN.filter((r) => (RODZAJE_MAILOWE as readonly string[]).includes(r.typ));
}
