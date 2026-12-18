import { describe, it, expect } from 'vitest';
import {
  dayGroup, daysFromToday, etykietaKiedy, dataZKiedy, eventDay, filterByRadius, filterByMinFreeSpots,
  freeSpots, groupByDay, matchesDateFilter, multiLabel, sortEvents, startKey, toggleInArray,
  type EventRow, etykietaSkladu, etykietaGrupyDnia } from '@/lib/eventFilters';
import type { EventItem } from '@/types';

/** Minimalny mecz — tylko pola, których dotyka filtrowanie i sortowanie. */
function ev(over: Partial<EventItem> & { date: string }): EventItem {
  // Domyślne najpierw, `over` na końcu — odwrotna kolejność kasowałaby
  // wartości domyślne polami, których wywołujący wcale nie podał.
  return {
    id: over.date + (over.time ?? ''),
    time: '18:00',
    maxPlayers: 14,
    participantsCount: 0,
    ...over,
  } as EventItem;
}

const row = (e: EventItem, distance?: number): EventRow => ({ event: e, distance });

/** Środa 2026-08-05, 12:00 — środek tygodnia, żeby granice tygodnia
 *  (pon–niedz) i najbliższy weekend były jednoznaczne. */
const SRODA = new Date(2026, 7, 5, 12, 0, 0);

describe('eventDay — parsowanie daty bez pułapki strefy czasowej', () => {
  it('zwraca lokalną północ, nie UTC', () => {
    const d = eventDay('2026-08-07')!;
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(7); // sierpień
    expect(d.getDate()).toBe(7);
    expect(d.getHours()).toBe(0);
  });

  it('zwraca null dla śmieci', () => {
    expect(eventDay('')).toBeNull();
    expect(eventDay('nie-data')).toBeNull();
  });
});

describe('daysFromToday', () => {
  it('liczy różnicę w dniach względem podanego „teraz"', () => {
    expect(daysFromToday(new Date(2026, 7, 5), SRODA)).toBe(0);
    expect(daysFromToday(new Date(2026, 7, 6), SRODA)).toBe(1);
    expect(daysFromToday(new Date(2026, 7, 4), SRODA)).toBe(-1);
  });
});

describe('matchesDateFilter', () => {
  it('„wszystkie" przepuszcza wszystko, także niepoprawną datę', () => {
    expect(matchesDateFilter('2030-01-01', 'wszystkie', SRODA)).toBe(true);
    expect(matchesDateFilter('nonsens', 'wszystkie', SRODA)).toBe(true);
  });

  it('„dzisiaj" łapie dokładnie jeden dzień', () => {
    expect(matchesDateFilter('2026-08-05', 'dzisiaj', SRODA)).toBe(true);
    expect(matchesDateFilter('2026-08-06', 'dzisiaj', SRODA)).toBe(false);
  });

  it('„najbliższe 3 dni" LICZY DZISIAJ jako pierwszy z nich', () => {
    // Sedno zamiany dawnego „Jutro" na ten zakres: „w ciągu trzech dni" znaczy
    // dla człowieka dziś, jutro i pojutrze. Dawne „Jutro" wykluczało DZISIAJ,
    // czyli mecz za dwie godziny — najwęższa możliwa odpowiedź na pytanie,
    // które zadaje się, chcąc zagrać jak najszybciej.
    expect(matchesDateFilter('2026-08-05', 'trzy-dni', SRODA)).toBe(true);  // dziś
    expect(matchesDateFilter('2026-08-06', 'trzy-dni', SRODA)).toBe(true);  // jutro
    expect(matchesDateFilter('2026-08-07', 'trzy-dni', SRODA)).toBe(true);  // pojutrze
    expect(matchesDateFilter('2026-08-08', 'trzy-dni', SRODA)).toBe(false); // czwarty dzień
    expect(matchesDateFilter('2026-08-04', 'trzy-dni', SRODA)).toBe(false); // wczoraj
  });

  it('„ten tydzień" obejmuje dziś i resztę tygodnia, ale nie przeszłość', () => {
    expect(matchesDateFilter('2026-08-05', 'tydzien', SRODA)).toBe(true); // środa
    expect(matchesDateFilter('2026-08-09', 'tydzien', SRODA)).toBe(true); // niedziela
    expect(matchesDateFilter('2026-08-03', 'tydzien', SRODA)).toBe(false); // miniony poniedziałek
    expect(matchesDateFilter('2026-08-10', 'tydzien', SRODA)).toBe(false); // następny tydzień
  });

  it('własny termin „do:" domyka się na wybranym dniu WŁĄCZNIE', () => {
    // Kalendarz pyta „do kiedy", a nie „przed kiedy": dzień wskazany palcem
    // ma jeszcze wejść.
    expect(matchesDateFilter('2026-08-20', 'do:2026-08-20', SRODA)).toBe(true);
    expect(matchesDateFilter('2026-08-21', 'do:2026-08-20', SRODA)).toBe(false);
    expect(matchesDateFilter('2026-08-05', 'do:2026-08-20', SRODA)).toBe(true);  // dziś
    expect(matchesDateFilter('2026-08-04', 'do:2026-08-20', SRODA)).toBe(false); // wczoraj
  });

  it('zepsuta data w wartości filtra NIE wycina całej listy', () => {
    // Filtr siedzi w adresie, więc trafi tam kiedyś śmieć. Pusta lista bez
    // powodu jest gorsza niż filtr, który w takiej chwili nic nie zawęża.
    expect(matchesDateFilter('2026-08-20', 'do:nonsens', SRODA)).toBe(true);
  });

  it('odrzuca niepoprawną datę przy każdym filtrze innym niż „wszystkie"', () => {
    expect(matchesDateFilter('nonsens', 'dzisiaj', SRODA)).toBe(false);
  });
});

describe('dayGroup', () => {
  it('rozdziela dziś / jutro / ten tydzień / później', () => {
    expect(dayGroup('2026-08-05', SRODA)).toBe('dzisiaj');
    expect(dayGroup('2026-08-06', SRODA)).toBe('jutro');
    expect(dayGroup('2026-08-08', SRODA)).toBe('tydzien');
    expect(dayGroup('2026-08-20', SRODA)).toBe('pozniej');
  });

  it('niepoprawna data ląduje w „później", a nie wysypuje grupowania', () => {
    expect(dayGroup('nonsens', SRODA)).toBe('pozniej');
  });
});

describe('startKey — godzina rozstrzyga kolejność w obrębie dnia', () => {
  // To jest sedno naprawy: getPublicEvents sortuje samą kolumną event_date,
  // więc mecz o 21:00 potrafił stanąć przed tym o 8:00 tego samego dnia.
  // Klucze porównujemy leksykograficznie (są stringami), więc `<` a nie
  // toBeLessThan — dokładnie tak, jak używa ich sortEvents.
  it('mecz wcześniejszy tego samego dnia ma mniejszy klucz', () => {
    const rano = startKey({ date: '2026-08-05', time: '08:00' });
    const wieczor = startKey({ date: '2026-08-05', time: '21:00' });
    expect(rano < wieczor).toBe(true);
  });

  it('brak godziny spycha mecz na koniec dnia', () => {
    const bezGodziny = startKey({ date: '2026-08-05', time: '' });
    const wieczor = startKey({ date: '2026-08-05', time: '21:00' });
    expect(bezGodziny > wieczor).toBe(true);
  });

  it('ucina sekundy z formatu HH:MM:SS', () => {
    expect(startKey({ date: '2026-08-05', time: '18:00:00' })).toBe('2026-08-05T18:00');
  });
});

describe('sortEvents — po terminie', () => {
  it('układa rosnąco po dacie i godzinie', () => {
    const rows = [
      row(ev({ date: '2026-08-05', time: '21:00' })),
      row(ev({ date: '2026-08-05', time: '08:00' })),
      row(ev({ date: '2026-08-04', time: '19:00' })),
    ];
    expect(sortEvents(rows, 'termin').map((r) => startKey(r.event))).toEqual([
      '2026-08-04T19:00', '2026-08-05T08:00', '2026-08-05T21:00',
    ]);
  });

  it('nie modyfikuje tablicy wejściowej', () => {
    const rows = [row(ev({ date: '2026-08-09' })), row(ev({ date: '2026-08-01' }))];
    const before = rows.map((r) => r.event.date);
    sortEvents(rows, 'termin');
    expect(rows.map((r) => r.event.date)).toEqual(before);
  });
});

describe('sortEvents — po odległości', () => {
  it('bliższy mecz jest pierwszy', () => {
    const rows = [
      row(ev({ date: '2026-08-05' }), 12),
      row(ev({ date: '2026-08-06' }), 1.5),
      row(ev({ date: '2026-08-07' }), 7),
    ];
    expect(sortEvents(rows, 'odleglosc').map((r) => r.distance)).toEqual([1.5, 7, 12]);
  });

  it('mecz bez współrzędnych ląduje na końcu, ale nie znika', () => {
    const rows = [
      row(ev({ date: '2026-08-05' })),          // brak dystansu
      row(ev({ date: '2026-08-06' }), 9),
      row(ev({ date: '2026-08-07' }), 2),
    ];
    const out = sortEvents(rows, 'odleglosc');
    expect(out).toHaveLength(3);
    expect(out.map((r) => r.distance)).toEqual([2, 9, undefined]);
  });

  it('same mecze bez współrzędnych wracają do kolejności czasowej', () => {
    const rows = [
      row(ev({ date: '2026-08-09', time: '10:00' })),
      row(ev({ date: '2026-08-05', time: '10:00' })),
    ];
    expect(sortEvents(rows, 'odleglosc').map((r) => r.event.date)).toEqual(['2026-08-05', '2026-08-09']);
  });
});

describe('sortEvents — po wolnych miejscach', () => {
  it('najwięcej wolnych miejsc na górze', () => {
    const rows = [
      row(ev({ date: '2026-08-05', maxPlayers: 14, participantsCount: 13 })), // 1
      row(ev({ date: '2026-08-06', maxPlayers: 14, participantsCount: 2 })),  // 12
      row(ev({ date: '2026-08-07', maxPlayers: 10, participantsCount: 5 })),  // 5
    ];
    expect(sortEvents(rows, 'miejsca').map((r) => freeSpots(r.event))).toEqual([12, 5, 1]);
  });
});

describe('filterByRadius', () => {
  it('bez promienia zwraca wszystko bez zmian', () => {
    const rows = [row(ev({ date: '2026-08-05' }), 50), row(ev({ date: '2026-08-06' }))];
    expect(filterByRadius(rows, null)).toEqual(rows);
  });

  it('wiersz bez dystansu wypada, gdy promień jest ustawiony', () => {
    const rows = [row(ev({ date: '2026-08-05' })), row(ev({ date: '2026-08-06' }), 3)];
    expect(filterByRadius(rows, 5).map((r) => r.distance)).toEqual([3]);
  });

  it('granica jest domknięta — dokładnie na promieniu zostaje', () => {
    const rows = [row(ev({ date: '2026-08-05' }), 5), row(ev({ date: '2026-08-06' }), 5.1)];
    expect(filterByRadius(rows, 5).map((r) => r.distance)).toEqual([5]);
  });
});

describe('groupByDay', () => {
  it('zachowuje kolejność sekcji od dziś w przyszłość', () => {
    const rows = [
      row(ev({ date: '2026-08-20' })), // później
      row(ev({ date: '2026-08-05' })), // dzisiaj
      row(ev({ date: '2026-08-08' })), // ten tydzień
      row(ev({ date: '2026-08-06' })), // jutro
    ];
    expect(groupByDay(rows, SRODA).map((g) => g.group)).toEqual(['dzisiaj', 'jutro', 'tydzien', 'pozniej']);
  });

  it('pomija sekcje, w których nic nie ma', () => {
    const rows = [row(ev({ date: '2026-08-05' })), row(ev({ date: '2026-08-20' }))];
    expect(groupByDay(rows, SRODA).map((g) => g.group)).toEqual(['dzisiaj', 'pozniej']);
  });

  it('nie gubi ani nie duplikuje meczów', () => {
    const rows = ['2026-08-05', '2026-08-05', '2026-08-06', '2026-08-20'].map((d) => row(ev({ date: d })));
    const total = groupByDay(rows, SRODA).reduce((n, g) => n + g.rows.length, 0);
    expect(total).toBe(rows.length);
  });

  it('pusta lista daje zero sekcji', () => {
    expect(groupByDay([], SRODA)).toEqual([]);
  });
});

describe('filterByMinFreeSpots', () => {
  it('0 (dowolna liczba) zwraca wszystko bez zmian', () => {
    const rows = [row(ev({ date: '2026-08-05', maxPlayers: 14, participantsCount: 14 }))];
    expect(filterByMinFreeSpots(rows, 0)).toEqual(rows);
  });

  it('granica jest domknięta — dokładnie na progu zostaje', () => {
    const rows = [
      row(ev({ date: '2026-08-05', maxPlayers: 14, participantsCount: 9 })),  // 5 wolnych
      row(ev({ date: '2026-08-06', maxPlayers: 14, participantsCount: 10 })), // 4 wolne
    ];
    expect(filterByMinFreeSpots(rows, 5).map((r) => freeSpots(r.event))).toEqual([5]);
  });
});

describe('multiLabel', () => {
  const options = [
    { value: 'pilka-nozna', label: 'Piłka nożna' },
    { value: 'siatkowka', label: 'Siatkówka' },
  ];

  it('brak wyboru → etykieta zbiorcza', () => {
    expect(multiLabel([], 'Wszystkie sporty', options)).toBe('Wszystkie sporty');
  });

  it('jeden wybór → etykieta tej opcji', () => {
    expect(multiLabel(['siatkowka'], 'Wszystkie sporty', options)).toBe('Siatkówka');
  });

  it('kilka wyborów → nazwy po przecinku, nie licznik', () => {
    expect(multiLabel(['pilka-nozna', 'siatkowka'], 'Wszystkie sporty', options)).toBe('Piłka nożna, Siatkówka');
  });

  it('kolejność bierze się z listy opcji, nie z kolejności klikania', () => {
    expect(multiLabel(['siatkowka', 'pilka-nozna'], 'Wszystkie sporty', options))
      .toBe('Piłka nożna, Siatkówka');
  });

  it('wybór spoza listy opcji nie daje pustego podpisu', () => {
    // Zapisany filtr może nieść sport, którego już nie ma na liście — wtedy
    // podpis wraca do zbiorczego zamiast pokazać pusty wiersz.
    expect(multiLabel(['kometka'], 'Wszystkie sporty', options)).toBe('Wszystkie sporty');
  });
});

describe('toggleInArray', () => {
  it('dodaje brakującą wartość', () => {
    expect(toggleInArray(['a'], 'b')).toEqual(['a', 'b']);
  });

  it('usuwa istniejącą wartość', () => {
    expect(toggleInArray(['a', 'b'], 'a')).toEqual(['b']);
  });
});

describe('etykietaSkladu — skład na pinezce mapy', () => {
  it('składa liczby w „8/14"', () => {
    expect(etykietaSkladu({ maxPlayers: 14, participantsCount: 8 }))
      .toEqual({ tekst: '8/14', komplet: false, zamkniete: false });
  });

  it('komplet oznacza się osobno, bo dostaje własny kolor', () => {
    expect(etykietaSkladu({ maxPlayers: 10, participantsCount: 10 }))
      .toEqual({ tekst: '10/10', komplet: true, zamkniete: false });
  });

  it('przekroczony limit też jest kompletem — organizator może dodać ponad', () => {
    // Awans „Do składu" ponad limit jest świadomą funkcją (patrz R13
    // w seed_regresja), więc 12/10 musi się narysować, a nie wyglądać
    // na wolne miejsca.
    expect(etykietaSkladu({ maxPlayers: 10, participantsCount: 12 }))
      .toEqual({ tekst: '12/10', komplet: true, zamkniete: false });
  });

  it('zamknięte zapisy niesie osobne pole, bo pigułka dostaje własny kolor', () => {
    // Migracja `141`. Pinezka to jedyne miejsce, gdzie mecz widać BEZ karty,
    // więc gdyby tego pola nie było, mapa pokazywałaby zamknięty mecz tak
    // samo jak otwarty.
    expect(etykietaSkladu({ maxPlayers: 14, participantsCount: 8, zapisyZamkniete: true }))
      .toEqual({ tekst: '8/14', komplet: false, zamkniete: true });
  });

  it('zamknięcie i komplet są NIEZALEŻNE — mecz może być zamknięty z wolnymi miejscami', () => {
    // To jest sedno `R-10`: organizator mówi „gramy w tym składzie" przy
    // 8 z 14, więc `komplet` musi zostać fałszem, a `zamkniete` prawdą.
    const s = etykietaSkladu({ maxPlayers: 14, participantsCount: 8, zapisyZamkniete: true })!;
    expect(s.komplet).toBe(false);
    expect(s.zamkniete).toBe(true);
  });

  it('bez liczby zapisanych NIE zgadujemy — pinezka zostaje bez pigułki', () => {
    // `participantsCount` wypełniają wyłącznie zapytania listowe. Bez tego
    // warunku pinezka rysowałaby „undefined/14".
    expect(etykietaSkladu({ maxPlayers: 14, participantsCount: undefined })).toBeNull();
  });
});

describe('podpisy „Kiedy"', () => {
  it('nazywa stan domyślny, który nie ma własnego przycisku', () => {
    // Cztery przyciski to cztery ZAWĘŻENIA; „wszystkie terminy" jest tym, co
    // zostaje po odznaczeniu i musi dać się przeczytać, bo inaczej nie wiadomo,
    // czy filtr działa.
    expect(etykietaKiedy('wszystkie')).toBe('Wszystkie terminy');
  });

  it('rozwija skróty z przycisków w pełne zdanie', () => {
    expect(etykietaKiedy('dzisiaj')).toBe('Tylko dzisiaj');
    expect(etykietaKiedy('trzy-dni')).toBe('Najbliższe 3 dni');
    expect(etykietaKiedy('tydzien')).toBe('Ten tydzień');
  });

  it('własny termin pokazuje datę po polsku, bez zera wiodącego w dniu', () => {
    expect(etykietaKiedy('do:2026-09-07')).toBe('Do 7.09.2026');
  });

  it('dataZKiedy wyciąga datę tylko z własnego terminu', () => {
    expect(dataZKiedy('do:2026-09-07')).toBe('2026-09-07');
    expect(dataZKiedy('tydzien')).toBeNull();
    expect(dataZKiedy('wszystkie')).toBeNull();
  });
});

describe('etykietaGrupyDnia', () => {
  it('„Później” bez niczego nad sobą staje się „Nadchodzące”', () => {
    expect(etykietaGrupyDnia('pozniej', true)).toBe('Nadchodzące');
  });
  it('„Później” pod wcześniejszą sekcją zostaje', () => {
    expect(etykietaGrupyDnia('pozniej', false)).toBe('Później');
  });
  it('dzisiaj to „Dziś”, pozostałe bez zmian', () => {
    expect(etykietaGrupyDnia('dzisiaj', true)).toBe('Dziś');
    expect(etykietaGrupyDnia('tydzien', true)).toBe('W tym tygodniu');
  });
});
