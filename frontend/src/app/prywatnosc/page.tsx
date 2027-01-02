import Link from 'next/link';
import Header from '@/components/layout/Header';
import { LegalSection, ContactMail } from '@/components/legal/LegalSection';
import { LEGAL } from '@/lib/legal';
import { APPLE_LOGOWANIE } from '@/lib/apple';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Polityka prywatności',
  description: 'Jak Bojo przetwarza dane osobowe użytkowników.',
  alternates: { canonical: '/prywatnosc' },
};

export default function PrywatnosePage() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-900">
      <Header />
      <main className="flex-1 max-w-2xl mx-auto w-full px-4 py-10">

        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-1">Polityka prywatności</h1>
        <p className="text-sm text-slate-400 mb-8">Ostatnia aktualizacja: {LEGAL.privacyLastUpdated}</p>

        <LegalSection title="1. Administrator danych">
          <p>
            Administratorem danych osobowych jest <strong>{LEGAL.operator}</strong>, operator
            serwisu {LEGAL.siteDomain} (dalej: „Serwis"). Kontakt we wszystkich sprawach
            dotyczących danych osobowych: <ContactMail />. Nie wyznaczyliśmy inspektora
            ochrony danych, zgłoszenia trafiają na powyższy adres.
          </p>
        </LegalSection>

        <LegalSection title="2. Jakie dane zbieramy">
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Adres e-mail</strong>: pobierany od Google podczas logowania przez OAuth 2.0 albo podawany bezpośrednio przy logowaniu e-mailem.</li>
            <li>
              <strong>Dane osób bez konta</strong>: imię i adres e-mail podane przy zapisie
              na mecz albo do składu na sparing. Imię widzą organizator i uczestnicy. Adres
              służy tylko do wiadomości o tym meczu lub sparingu, a przy sparingu nie widzi
              go nikt z uczestników.
            </li>
            <li><strong>Imię / pseudonim</strong>: podawany przez użytkownika jako wyświetlana nazwa.</li>
            <li><strong>Zdjęcie profilowe</strong>: opcjonalne, wgrywane przez użytkownika.</li>
            <li>
              <strong>Numer telefonu</strong>: opcjonalny, podawany wyłącznie za wyraźną
              zgodą. Jeśli organizator meczu wymaga numeru, widzi go przy Twoim zapisie,
              żeby mieć z Tobą kontakt. Przy zapisie na taki mecz wysyłamy Ci SMS
              z kodem, żeby sprawdzić, że numer jest Twój. Powiadomienia SMS o meczach
              nie są jeszcze uruchomione. Przy sparingu numer kapitana widzi kapitan drugiej
              drużyny: od zgłoszenia albo po akceptacji. Numer z konta możesz w każdej chwili usunąć
              w Profilu.
            </li>
            <li>
              <strong>Lokalizacje wydarzeń</strong>: współrzędne lub adresy boisk i miejsc
              dodawanych przez organizatorów wydarzeń.
            </li>
            <li>
              <strong>Dane o uczestnictwie</strong>: informacje o zapisaniu się na mecze,
              statusie płatności, wynikach, statystykach meczów.
            </li>
            <li>
              <strong>Zgłoszenia treści</strong>: kto i z jakiego powodu zgłosił treść albo zablokował
              osobę, wraz z kopią zgłoszonej treści. Widzą je tylko administratorzy.
            </li>
            <li>
              <strong>Dane techniczne</strong>: logi zapytań, adres IP (przechowywany przez
              dostawcę infrastruktury, Supabase).
            </li>
          </ul>
        </LegalSection>

        <LegalSection title="3. Dobrowolność podania danych">
          <p>
            Adres e-mail jest niezbędny do założenia konta, bez niego korzystanie z
            Serwisu nie jest możliwe. Imię, zdjęcie profilowe i numer telefonu są
            całkowicie dobrowolne i nie wpływają na dostęp do podstawowych funkcji
            Serwisu.
          </p>
        </LegalSection>

        <LegalSection title="4. Cel przetwarzania danych">
          <ul className="list-disc pl-5 space-y-1">
            <li>Umożliwienie logowania i identyfikacji użytkownika w Serwisie.</li>
            <li>Organizowanie i zarządzanie wydarzeniami sportowymi.</li>
            <li>Wysyłka powiadomień o wydarzeniach (SMS, e-mail): wyłącznie za zgodą.</li>
            <li>Potwierdzenie numeru telefonu kodem SMS przy zapisie na mecz albo sparing, który wymaga numeru.</li>
            <li>Prowadzenie statystyk aktywności gracza.</li>
            <li>Odpowiadanie na pytania i przygotowanie meczu, sparingu albo turnieju przez asystenta AI, gdy z niego korzystasz.</li>
            <li>Zapewnienie bezpieczeństwa Serwisu (rate limiting, logi).</li>
          </ul>
        </LegalSection>

        <LegalSection title="5. Podstawa prawna">
          <ul className="list-disc pl-5 space-y-1">
            <li>Art. 6 ust. 1 lit. b RODO: wykonanie umowy (korzystanie z Serwisu).</li>
            <li>Art. 6 ust. 1 lit. a RODO: zgoda (numer telefonu, powiadomienia).</li>
            <li>Art. 6 ust. 1 lit. f RODO: prawnie uzasadniony interes (bezpieczeństwo, rozpatrywanie zgłoszeń).</li>
            <li>Przekazanie wiadomości do asystenta AI: zgoda, o którą pytamy przed pierwszą wiadomością.</li>
          </ul>
        </LegalSection>

        <LegalSection title="6. Jak długo przechowujemy dane">
          <ul className="list-disc pl-5 space-y-1">
            <li>Dane konta: przez czas istnienia konta + 30 dni po usunięciu konta.</li>
            <li>Dane uczestnictwa (anonimizowane): po usunięciu konta imię zastępowane jest
              ciągiem „Usunięty użytkownik", a identyfikator użytkownika jest usuwany.</li>
            <li>Zgłoszenia treści: 2 lata od rozpatrzenia.</li>
            <li>Logi techniczne: zgodnie z polityką Supabase (zazwyczaj 30–90 dni).</li>
          </ul>
        </LegalSection>

        <LegalSection title="7. Komu udostępniamy dane">
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <strong>Supabase Inc.</strong>: dostawca infrastruktury bazy danych
              i uwierzytelniania. Dane przechowywane na serwerach w UE (region
              eu-central-1, Frankfurt). Supabase jest przetwarzającym dane w rozumieniu
              RODO.
            </li>
            <li>
              <strong>Google LLC</strong>: jako dostawca uwierzytelniania OAuth 2.0.
              Google może przetwarzać dane zgodnie z własną polityką prywatności.
            </li>
            {APPLE_LOGOWANIE && (
              <li>
                <strong>Apple Inc.</strong>: jako dostawca „Zaloguj się z Apple”. Możesz ukryć
                przed Bojo swój adres e-mail. Przy usunięciu konta cofamy też ten dostęp.
              </li>
            )}
            <li id="asystent" className="scroll-mt-20">
              <strong>Anthropic PBC</strong> (USA): dostawca modelu językowego, na którym
              działa asystent AI w Bojo. Dostaje treść wiadomości, które sam wpiszesz
              albo wkleisz do asystenta, i to, co z nich ustalono (np. wybrane boisko), a gdy
              piszesz ze strony ekipy, także jej sport i boisko. Nie dostaje Twojego
              imienia, adresu e-mail ani identyfikatora konta. Bojo nie zapisuje tych rozmów, liczy tylko liczbę
              wiadomości w danym dniu. Nie wklejaj danych, których nie chcesz przekazać.
            </li>
            <li>
              <strong>SzybkiSMS</strong> (dawniej GSMService): polska bramka, przez którą
              wysyłamy SMS z kodem potwierdzającym numer. Dostaje Twój numer telefonu
              i treść wiadomości, bez imienia i bez informacji o meczu.
            </li>
            <li>Nie sprzedajemy danych osobowych żadnym podmiotom trzecim.</li>
          </ul>
        </LegalSection>

        <LegalSection title="8. Przekazywanie danych poza EOG">
          <p>
            Dane przechowywane u Supabase nie opuszczają Europejskiego Obszaru
            Gospodarczego (serwery w Frankfurcie). Logowanie przez Google może wiązać
            się z przetwarzaniem danych przez Google LLC w USA, podstawą takiego
            transferu są standardowe klauzule umowne oraz przynależność Google do
            programu Data Privacy Framework UE–USA. Wiadomości do asystenta AI
            trafiają do Anthropic PBC w USA; podstawą są standardowe klauzule umowne. Kto nie
            korzysta z asystenta, tego danych to nie dotyczy.
          </p>
        </LegalSection>

        <LegalSection title="9. Prawa użytkownika">
          <p>Na podstawie RODO przysługują Ci następujące prawa:</p>
          <ul className="list-disc pl-5 space-y-1 mt-2">
            <li><strong>Dostęp</strong>: prawo uzyskania kopii swoich danych osobowych.</li>
            <li><strong>Sprostowanie</strong>: możliwość poprawienia błędnych danych w ustawieniach profilu.</li>
            <li>
              <strong>Usunięcie</strong> (prawo do bycia zapomnianym): możliwość usunięcia
              konta i danych w sekcji Profil → „Usuń konto" (<Link href="/usun-konto" className="text-primary-600 hover:underline">krok po kroku</Link>). Skutkuje anonimizacją zapisów
              uczestnictwa i usunięciem konta.
            </li>
            <li>
              <strong>Ograniczenie przetwarzania</strong>: prawo żądania czasowego
              ograniczenia przetwarzania danych w przypadkach przewidzianych RODO.
            </li>
            <li>
              <strong>Cofnięcie zgody</strong>: możliwość cofnięcia zgody na przetwarzanie
              numeru telefonu lub powiadomień w dowolnym momencie (Profil → ustawienia).
            </li>
            <li><strong>Przeniesienie</strong>: prawo do otrzymania danych w formacie
              nadającym się do odczytu maszynowego (na żądanie).</li>
            <li><strong>Sprzeciw</strong>: prawo do sprzeciwu wobec przetwarzania na
              podstawie prawnie uzasadnionego interesu.</li>
          </ul>
          <p className="mt-3">
            Aby skorzystać z praw, skontaktuj się pod adresem <ContactMail />.
            Masz również prawo złożyć skargę do Prezesa Urzędu Ochrony Danych Osobowych (UODO).
          </p>
        </LegalSection>

        <LegalSection title="10. Brak profilowania">
          <p>
            Bojo nie profiluje użytkowników i nie podejmuje wobec nich decyzji w sposób
            wyłącznie zautomatyzowany (art. 22 RODO).
          </p>
        </LegalSection>

        <LegalSection title="11. Pliki cookie">
          <p>
            Serwis używa wyłącznie niezbędnych plików cookie i danych lokalnych:
          </p>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700">
                  <th className="py-1.5 pr-3 font-semibold">Nazwa</th>
                  <th className="py-1.5 pr-3 font-semibold">Cel</th>
                  <th className="py-1.5 font-semibold">Czas życia</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-slate-100 dark:border-slate-800">
                  <td className="py-1.5 pr-3 font-mono">sb-*-auth-token</td>
                  <td className="py-1.5 pr-3">Sesja logowania (Supabase Auth)</td>
                  <td className="py-1.5">do wylogowania / ok. 1 roku</td>
                </tr>
                <tr>
                  <td className="py-1.5 pr-3 font-mono">bojo_cookie_consent_v1</td>
                  <td className="py-1.5 pr-3">Zapamiętanie zamknięcia baneru cookies (localStorage)</td>
                  <td className="py-1.5">bezterminowo</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-2">
            Nie używamy plików cookie do śledzenia aktywności ani do celów reklamowych
            i nie przekazujemy danych o ruchu do zewnętrznych narzędzi analitycznych
            (nie korzystamy z Google Analytics ani podobnych).
          </p>
          <p className="mt-2">
            Prowadzimy natomiast <strong>własny pomiar produktowy bez plików cookie</strong>:
            zapisujemy zdarzenia takie jak otwarcie strony obiektu, kliknięcie przycisku
            „Zorganizuj tutaj” czy utworzenie meczu, wraz z adresem podstrony i informacją,
            czy wejście nastąpiło z wyszukiwarki, z serwisu zewnętrznego, czy bezpośrednio.
            Służy to wyłącznie rozwojowi serwisu: pokazuje, które kroki sprawiają trudność.
          </p>
          <p className="mt-2">
            Liczymy też <strong>wejścia na podstrony</strong> (np. ile osób obejrzało stronę
            turnieju i o której godzinie), razem z rodzajem urządzenia, stroną, z której ktoś
            przyszedł, oznaczeniem kodu QR albo wysłanego linku (dopisek{' '}
            <span className="font-mono">?z=</span> w adresie) i przybliżonym miastem ustalonym
            z adresu sieci. Do wejścia dopisujemy też, <strong>jak długo strona była widoczna
            na ekranie</strong> (przeglądarka co minutę wysyła sam licznik sekund, gdy karta jest
            na wierzchu), czy otwarto ją z aplikacji zainstalowanej na telefonie oraz
            kliknięcia w logotypy sponsorów turnieju. To te same dane o wejściu, bez nowych
            identyfikatorów.
          </p>
          <p className="mt-2">
            Dla osób <strong>niezalogowanych zapis nie zawiera konta, adresu e-mail ani adresu
            IP</strong>, a przeglądarka nie dostaje żadnego identyfikatora (nie zapisujemy
            ciasteczek ani danych lokalnych w tym celu). Żeby policzyć, ile różnych osób weszło
            w danym dniu, serwer tworzy z adresu IP, przeglądarki i losowej wartości dnia
            krótki skrót, z którego nie da się odtworzyć adresu IP. Losowa wartość jest
            usuwana po upływie dnia, więc wizyt z różnych dni nie da się ze sobą powiązać ani
            przypisać do konkretnej osoby. Dla osób zalogowanych zdarzenie i wejście niosą
            identyfikator konta, żeby dało się odtworzyć ścieżkę w aplikacji; dotyczą ich te
            same prawa co pozostałych danych konta, w tym prawo do usunięcia (punkt 9).
          </p>
        </LegalSection>

        <LegalSection title="12. Bezpieczeństwo">
          <p>
            Dane przechowywane są na infrastrukturze Supabase z włączonymi regułami
            Row Level Security (RLS), zapewniającymi, że każdy użytkownik ma dostęp
            wyłącznie do swoich danych. Komunikacja odbywa się przez szyfrowane połączenie HTTPS.
          </p>
        </LegalSection>

        <div className="mt-10 pt-6 border-t border-slate-200 dark:border-slate-700 text-xs text-slate-400 text-center">
          <Link href="/" className="hover:text-slate-600 dark:hover:text-slate-300">← Wróć do strony głównej</Link>
          {' · '}
          <Link href="/regulamin" className="hover:text-slate-600 dark:hover:text-slate-300">Regulamin</Link>
        </div>
      </main>
    </div>
  );
}
