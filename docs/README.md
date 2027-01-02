# Dokumentacja Bojo

Baza wiedzy o projekcie. Zasady pracy w repo (komendy, konwencje, pułapki) →
[AGENTS.md](../AGENTS.md).

## Który plik na jakie pytanie

| Pytanie | Plik |
|---|---|
| Po co jest ten produkt? Co ma robić? Czy funkcja X jest w planie? | [wizja.md](./wizja.md) |
| Co jest zbudowane? Które flagi co ukrywają? Czego NIE ma? | [funkcje.md](./funkcje.md) |
| Jak to jest zamodelowane? Dlaczego architektura wygląda tak? | [domena.md](./domena.md) |
| Która migracja tworzy tabelę X? Czemu zapis nie działa? | [baza-danych.md](./baza-danych.md) |
| Jak postawić osobną bazę pod dev i preview? | [baza-danych.md](./baza-danych.md#osobna-baza-dev--preview) |
| Jak wydać aplikację w App Store i Google Play? Co wpisać w formularze? | [aplikacje-sklepy.md](./aplikacje-sklepy.md) |
| Ile to kosztuje? Kto co robi? Co jest w której fazie? | [strategia.md](./strategia.md) |
| Jak opisać Bojo modelowi, który nie ma dostępu do repo? | [llm-context.md](./llm-context.md) |
| Chcę, żeby model zakwestionował ten produkt — co mu wkleić? | [prompt-rewizja.md](./prompt-rewizja.md) |
| Chcę wdrożyć naprawy i quick winy SEO/GEO — co uruchomić? | [prompt-seo-geo.md](./prompt-seo-geo.md) |
| Na jakie zapytania Bojo ma odpowiadać? Co jest zepsute w SEO i co robimy dalej? | [seo-geo-strategia.md](./seo-geo-strategia.md) |
| Co pokazało Search Console, co zmieniliśmy pod Google i kiedy sprawdzić efekt? | [gsc-dziennik.md](./gsc-dziennik.md) (skille `.claude/skills/gsc*`) |
| Co wyszło z rewizji przed startem? | [rewizja-2026-08.md](./rewizja-2026-08.md) |
| Co działa, czego brakuje i co robić poza kodem na etapie GTM? | [analiza-gtm-2026-09.md](./analiza-gtm-2026-09.md) |
| Gdzie organizator się zacina przy tworzeniu meczu? Co zostaje bez zmian i dlaczego? | [przeplyw-organizatora.md](./przeplyw-organizatora.md) |
| Co dokładnie poprawić w fazie 1 (organizator), w jakiej kolejności i jak? | [faza1-organizator-plan.md](./faza1-organizator-plan.md) |
| Co wyszło z przejścia całej ścieżki na żywym stosie (runda 8, `W-n`)? Co czeka na decyzję? | [faza1-przejscie-e2e-plan.md](./faza1-przejscie-e2e-plan.md) |
| Co wyszło z rundy 9 (życie meczu po publikacji, rozjazd produkcji z repo, `X-n`)? Co czeka na decyzję? | [faza1-runda9-plan.md](./faza1-runda9-plan.md) |
| Co wyszło z rundy 10 (czy wiadomość od Bojo dochodzi, podgląd linku, gość dopisany ręcznie, `Z-n`)? Co czeka na decyzję? | [faza1-runda10-plan.md](./faza1-runda10-plan.md) |
| Jak wdrożyć SMS-y do gości bez konta (bramka, kolejka, limity, koszt)? Co czeka na decyzję? | [sms-plan.md](./sms-plan.md) |
| Jak zrobić z Bojo aplikację na Androida i iOS, czego wymagają sklepy i co czeka na decyzję? | [aplikacje-mobilne-plan.md](./aplikacje-mobilne-plan.md) |
| Co planujemy w module turniejowym i dlaczego? | [turnieje-plan-duze-klocki.md](./turnieje-plan-duze-klocki.md) |
| Jak dokładnie wdrożyć moduł turniejowy — schemat, sygnatury, ekrany? | [turnieje-plan-srednie-klocki.md](./turnieje-plan-srednie-klocki.md) |
| Kto używa turnieju, kiedy i czego wtedy szuka? Co blokuje odmrożenie flagi? | [turnieje-scenariusze-ux.md](./turnieje-scenariusze-ux.md) |
| Jak mają wyglądać ekrany turnieju dla organizatora, kapitana i gracza? | [turnieje-ux-ekrany.md](./turnieje-ux-ekrany.md) |
| Co poprawić w turniejach przed pierwszym prawdziwym turniejem (Luboń 28.11)? | [turnieje-poprawki-lubon.md](./turnieje-poprawki-lubon.md) |
| Jak ręcznie przetestować cały moduł turniejowy (konta, co założyć, co przeklikać)? | [turnieje-scenariusz-testu-recznego.md](./turnieje-scenariusz-testu-recznego.md) |
| Co zostało z audytów 5 i 6, co jest do decyzji i jak wprowadzić migracje turniejów? | [turnieje-plan-po-audycie-5.md](./turnieje-plan-po-audycie-5.md) |
| Jak wdrożyć galerię zdjęć i sponsorów turnieju — schemat, RLS, ekrany? | [turniej-galeria-sponsorzy-plan.md](./turniej-galeria-sponsorzy-plan.md) |
| Co przetestować ręką przed wpuszczeniem ludzi? Czego automat nie dosięga? | [testy-przedpremierowe.md](./testy-przedpremierowe.md) |
| Jak zaczepić organizatora na Facebooku? Co mu wolno obiecać? | [outreach-organizatorzy.md](./outreach-organizatorzy.md) |
| Jak rozmawiać z obiektem o grafiku rezerwacji? | [outreach-obiekty.md](./outreach-obiekty.md) |
| Skąd wzięło się obecne logo? Jakie warianty odrzuciliśmy i dlaczego? | [logo-warianty.md](./logo-warianty.md) |
| Jak ma wyglądać nowy wygląd Bojo (kierunek A)? Gdzie obejrzeć makiety ekranów? | [makiety.md](./makiety.md) |

## Hierarchia

**[wizja.md](./wizja.md) jest dokumentem nadrzędnym.** Gdy kod nie zgadza się z wizją,
to kod nie nadążył — rozbieżność trafia do [BACKLOG.md](../BACKLOG.md) jako zadanie,
a nie do dokumentacji jako sprostowanie.

Celowo NIE utrzymujemy inwentarzy tras, funkcji i komponentów — agent znajdzie je
w kodzie szybciej, niż my utrzymamy tabelę. Dokumentujemy tylko to, czego kod sam
nie powie: wizję, nieoczywiste reguły, schemat bazy, stan flag.

## Rytmy aktualizacji

| Rytm | Co obejmuje | Mechanizm |
|---|---|---|
| **Zdarzenie — ten sam PR/commit** | [domena.md](./domena.md), [funkcje.md](./funkcje.md), [baza-danych.md](./baza-danych.md), [llm-context.md](./llm-context.md), `frontend/public/llms.txt`, [AGENTS.md](../AGENTS.md) | hook doc-guard przypomina; `npm run check:docs` weryfikuje; CI odrzuca rozjazd |
| **Audyt kwartalny** | statusy w [wizja.md](./wizja.md) §2–3, [BACKLOG.md](../BACKLOG.md), [PRZEWODNIK.md](../PRZEWODNIK.md) | checklista poniżej |
| **Ręcznie, gdy ludzie coś ustalą** | [wizja.md](./wizja.md) §1 (werbatim — nigdy przez agenta), [strategia.md](./strategia.md) | człowiek |

### Checklista audytu kwartalnego

1. `npm run check:docs` — zielony?
2. Statusy w [wizja.md](./wizja.md) §2 nadal zgodne z flagami i kodem?
3. [BACKLOG.md](../BACKLOG.md): wykreśl zrobione, zaktualizuj „luki wobec wizji".
4. Liczby w [AGENTS.md](../AGENTS.md) i [PRZEWODNIK.md](../PRZEWODNIK.md) (testy,
   migracje, workflowy) — aktualne?
5. Czy funkcja odmrożona od ostatniego audytu czeka na wpis w `llms.txt` i sitemap?

## Mapowanie: zmiana kodu → dokument

| Zmieniasz | Sprawdź |
|---|---|
| `frontend/src/lib/features.ts`, `config/features.ts` | [funkcje.md](./funkcje.md#flagi-funkcji) |
| `frontend/src/lib/*` | [domena.md](./domena.md), [funkcje.md](./funkcje.md) |
| `frontend/src/app/*` (nowa lub usunięta trasa) | [funkcje.md](./funkcje.md), `frontend/public/llms.txt` |
| `supabase/migrations/*` | [baza-danych.md](./baza-danych.md) |

## Odbiorcy dokumentacji

- **Modele rozwijające kod** — `AGENTS.md` (zasady) + `docs/` (wiedza)
- **Modele czytające o Bojo na zimno, bez dostępu do repo** —
  [llm-context.md](./llm-context.md), serwowany też pod `bojo.pl/llm-context.md`
  (kopia w `frontend/public/`, synchronizacja: `npm run sync:llm-context`)
- **Wyszukiwarki i crawlery** — JSON-LD na stronach publicznych
  (`lib/structuredData.ts`), `robots.txt`, `sitemap.xml` oraz `frontend/public/llms.txt`
  — indeks odsyłający do `llm-context.md`. Zastrzeżenie zostaje aktualne: żaden duży
  dostawca nie potwierdził, że czyta `llms.txt`, więc plik ma być krótki i tani
  w utrzymaniu, a nie rozbudowywany
- **Ludzie** — [PRZEWODNIK.md](../PRZEWODNIK.md) (opis funkcji),
  [README.md](../README.md) (start)
