export type BookingType = 'internal' | 'external' | 'none';
export type MapVisibility = 'public' | 'organizer_only' | 'hidden';

export interface Field {
  id: string;
  name: string;
  sport: string[];
  address: string;
  lat: number;
  lng: number;
  available: boolean;
  surface: string;
  isIndoor: boolean;
  isBookable: boolean;
  bookingType: BookingType;
  bookingUrl?: string;
  bookingEnabled: boolean;
  managerId?: string;
  phone?: string;
  website?: string;
  email?: string;
  operator?: string;
  operatorType?: string;
  description?: string;
  imageUrl?: string;
  photoUrl?: string;
  photoReference?: string;
  photoSource?: string;
  openingHours?: string;
  postcode?: string;
  lit?: boolean;
  access?: string;
  fee?: boolean;
  hasChangingRooms?: boolean;
  hasShower?: boolean;
  hasToilets?: boolean;
  capacity?: number;
  mapVisibility: MapVisibility;
  district?: string;
  contactVisible?: boolean;
  venueType?: string;
  dimensionsM?: string;
  accessType?: string;
  isVerifiedVenue?: boolean;
  condition?: string;
  aiTypedAt?: string;
  /** Znormalizowane w scraper/backfill_lokalizacja.py — nie parsować z address. */
  city?: string;
  voivodeship?: string;
  /** 1 = pełna indeksacja, 2 = warunkowa, 3 = noindex,follow. Patrz migracja 112. */
  seoTier?: 1 | 2 | 3;
}

export interface FieldsResponse {
  fields: Field[];
  total: number;
}

export type SportType =
  | 'piłka nożna'
  | 'koszykówka'
  | 'siatkówka'
  | 'siatkówka plażowa'
  | 'futsal'
  | 'piłka ręczna'
  | 'gokarty'
  | 'inne';

export interface FieldFilters {
  sport?: SportType;
  available?: boolean;
  bookable?: boolean;
  bookingType?: BookingType;
  managerId?: string;
  search?: string;
  lat?: number;
  lng?: number;
  radius_km?: number;
  limit?: number;
  offset?: number;
  mapVisibility?: MapVisibility;
  /** `false`: bez `count: 'exact'`. Liczenie całego katalogu (dziesiątki
   *  tysięcy wierszy) kosztuje, a sekcja, która bierze kilka obiektów, sumy
   *  nie używa (`total` wraca wtedy jako liczba pobranych). */
  policz?: boolean;
}

export interface VenueSchedule {
  id: string;
  fieldId: string;
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  slotMinutes: number;
  createdAt?: string;
}

export interface VenuePricing {
  id: string;
  fieldId: string;
  name: string;
  priceGrosze: number;
  dayOfWeek?: number[];
  timeFrom?: string;
  timeTo?: string;
  priority: number;
  createdAt?: string;
}

export interface Booking {
  id: string;
  fieldId: string;
  userId: string;
  userName: string;
  date: string;
  startTime: string;
  endTime: string;
  priceGrosze: number;
  status: 'pending' | 'confirmed' | 'cancelled';
  sport?: string;
  playersCount: number;
  phone?: string;
  notes?: string;
  createdAt: string;
}

export interface TimeSlot {
  startTime: string;
  endTime: string;
  priceGrosze: number;
  available: boolean;
}

export type Visibility = 'private' | 'public';
export type EventStatus = 'active' | 'cancelled';

export type TeamMode = 'brak' | 'reczne' | 'kapitanowie' | 'losowe';

export interface EventAdvancedSettings {
  teamMode: TeamMode;
  trackPayments: boolean;
  showPaymentStatus: boolean;
  trackResults: boolean;
  costGrosze: number;
}

export type PaymentMethod = 'blik' | 'gotowka' | 'inne';
export type SportsCardProvider = 'multisport' | 'fitprofit' | 'medicover' | 'inne';

export interface EventItem {
  id: string;
  organizerId: string;
  organizerName: string;
  sport: string;
  fieldId?: string;
  fieldName: string;
  lat?: number;
  lng?: number;
  title?: string;
  description?: string;
  date: string;
  time: string;
  endTime?: string;
  maxPlayers: number;
  /** Ilu graczy musi być w składzie, żeby gra się odbyła. `undefined` = brak progu (097). */
  minPlayers?: number;
  participantsCount?: number; // non-reserve app participants (populated in list queries)
  pendingApprovalCount?: number; // awaiting organizer approval (requireApproval matches)
  /** Regulars (not reserve, not pending) without has_paid — populated in list
   *  queries alongside participantsCount. Undefined where not fetched. */
  unpaidCount?: number;
  visibility: Visibility;
  createdAt: string;
  status: EventStatus;
  /** Organizator zamknął zapisy (migracja `141`): nikt nowy nie wejdzie — ani
   *  do składu, ani na rezerwę — ale mecz się odbywa i skład zostaje.
   *
   *  ROZŁĄCZNE ZE `status`. „Odwołany" znaczy „nie gramy" i wysyła
   *  powiadomienia; „zapisy zamknięte" znaczy „gramy w tym składzie" i nie
   *  wysyła nic. Warunek na jedno nigdy nie zastępuje warunku na drugie. */
  zapisyZamkniete: boolean;
  /** Notatka organizatora dołączona do powiadomień o ODWOŁANIU (migracja `142`)
   *  — dzwonek, push i mail (do konta i do gościa). `undefined` = nic nie
   *  wpisał. Nadpisywana przy każdym odwołaniu, czyszczona przy przywróceniu —
   *  nie jest to trwały opis meczu, tylko treść jednego konkretnego zdarzenia. */
  notatkaOdwolania?: string;
  customLocationName?: string;
  customAddress?: string;
  fieldAddress?: string; // address fetched from fields table (when field_id is set)
  district?: string;     // dzielnica from the linked field (when field_id is set)
  /** `fields.city` (migration `112`), only in list queries. */
  fieldCity?: string;
  groupId?: string;      // optional group this event belongs to
  // advanced features (always present, default false/0/'brak')
  teamMode: TeamMode;
  trackPayments: boolean;
  showPaymentStatus: boolean;
  trackResults: boolean;
  costGrosze: number;
  teamsPublished: boolean;
  allowGuestAdds: boolean;
  joinCode: string;
  requireApproval: boolean;
  /** Zapis wymaga numeru telefonu (migracja `198`). Organizator widzi numery
   *  składu przez `telefonySkladu()`; pilnuje tego wyzwalacz w bazie. */
  requirePhone: boolean;
  coverImageUrl?: string;
  /** Max goalkeepers before extras overflow to reserve (football). Default 2. */
  maxGoalkeepers: number;
  /** `true` = miejsca dla bramkarzy zarezerwowane (pole ma `maxPlayers - maxGoalkeepers`).
   *  `false` = wspólna pula, bramkarze tylko ograniczeni liczbowo. Migracja `077`. */
  goalkeeperSlotsReserved: boolean;
  /** Whether the goalkeeper / field-player distinction is used at all. */
  goalkeepersEnabled: boolean;
  /** How long (minutes) a reserve has to accept a freed spot before it passes on. */
  reserveClaimMinutes: number;
  /** Czy przy komplecie chętni trafiają na listę rezerwową (migracja `124`).
   *  `false` = mecz przy komplecie jest ZAMKNIĘTY; kto chce więcej ludzi,
   *  podnosi `maxPlayers`. Wyłączenie nie kasuje kolejki, która już powstała. */
  reserveEnabled: boolean;
  /** Ways participants may pay when the match costs money. */
  acceptedPaymentMethods: PaymentMethod[];
  /** Phone number for BLIK transfers — shown when 'blik' is accepted. */
  blikPhone?: string;
  /** Sports-benefit cards honoured for this match (informational + discount). */
  acceptedSportsCards: SportsCardProvider[];
  /** Flat discount (grosze) when a participant holds an accepted card. Null =
   *  "there is a discount, but ask the organizer" (varies too much to fix a number). */
  sportsCardDiscountGrosze: number | null;
  /** Name for the "inne" (other) card option, e.g. "OK System" — shown instead
   *  of the generic "Inna karta" label wherever this event's cards are listed. */
  sportsCardOtherName?: string;
}

export interface EventParticipant {
  id: string;
  eventId: string;
  userId?: string;
  name: string;
  isGuest: boolean;
  hasPaid: boolean;
  isReserve: boolean;
  createdAt: string;
  /** Moment, od którego liczy się miejsce w kolejce rezerwowej (migracja `110`).
   *  Różny od `createdAt` dla kogoś, kto najpierw obserwował (rsvp 'maybe') —
   *  wiersz powstał wcześniej niż prawdziwe dołączenie. Brak (baza bez migracji
   *  `110`) — użyj `momentZapisu()` z `lib/events.ts`, nie tego pola wprost. */
  zapisanoAt?: string;
  avatarUrl?: string;
  // advanced fields
  team?: 'A' | 'B';
  paidAmount: number;
  isCaptain: boolean;
  addedBy?: string;
  isGoalkeeper: boolean;
  /** True while awaiting organizer approval (event.requireApproval). */
  pendingApproval: boolean;
  /** 'yes' = confirmed spot; 'maybe' = interested, doesn't take a capacity slot. */
  rsvp: 'yes' | 'maybe';
  /** Set when a freed spot has been offered to this reserve. Null = no pending
   *  offer. The window length is `event.reserveClaimMinutes`. */
  claimOfferedAt?: string;
  /** True once they DECLINED the offer („Odpuszczam"). Stays on the reserve list
   *  (organizer can still promote by hand) but the queue skips them for good.
   *  Do 2026-09-08 oznaczało też wygaśnięcie oferty — patrz `ofertaWygaslaAt`. */
  claimPassed: boolean;
  /** Kiedy ostatnio WYGASŁA oferta miejsca (brak odpowiedzi w czasie). Odsuwa na
   *  koniec kolejki, ale w niej zostawia — inaczej niż `claimPassed`
   *  (migracja `135`). */
  ofertaWygaslaAt?: string;
  /** Czy do tego gościa da się w ogóle napisać (migracja `137`). Sam adres
   *  pozostaje nieczytelny przez API (`127`) — to jest wyłącznie FAKT, nie
   *  treść. Bez niego nie dało się pokazać organizatorowi, kogo kolejka
   *  rezerwowa pominie. */
  maGuestEmail?: boolean;
  /** Jednorazowy token, którym osoba dopisana ręcznie zwiąże ten wpis ze swoim
   *  kontem (migracja `066`).
   *
   *  UWAGA: wiersze z listy składu go NIE NIOSĄ — od migracji `127` kolumna
   *  `claim_token` nie jest czytelna przez API (był to sekret na okaziciela
   *  wystawiony każdemu, kto otworzył stronę meczu). Pole zostaje wyłącznie
   *  dla wyników operacji, które token tworzą (`addGuest`, zapis gościa bez
   *  konta). Żeby wysłać zaproszenie z listy składu, poproś o token funkcją
   *  `pobierzTokenGoscia()` — wyda go organizatorowi albo osobie, która tego
   *  gościa dopisała. Do samego PYTANIA „czy jest co przejmować" wystarczy
   *  `isGuest && !claimedAt`. */
  claimToken?: string;
  /** Kiedy wpis gościa został związany z kontem (migracja `066`). Ustawione =
   *  nie ma już czego przejmować. */
  claimedAt?: string;
  /** How this participant intends to pay (chosen when joining a paid match). */
  paymentMethod?: PaymentMethod;
  /** Whether they hold one of the event's accepted sports cards. */
  hasSportsCard: boolean;
  sportsCardProvider?: SportsCardProvider;
}

/** Jawna odmowa udziału (migracja `097`) — "nie gram", nie "nieobecność". */
export interface EventDecline {
  eventId: string;
  userId: string;
  createdAt: string;
}

export interface EventCreate {
  sport: string;
  fieldId?: string;
  fieldName: string;
  lat?: number;
  lng?: number;
  title?: string;
  description?: string;
  date: string;
  time: string;
  endTime?: string;
  maxPlayers: number;
  /** Ilu graczy musi być, żeby gra się odbyła. Brak = brak progu (097). */
  minPlayers?: number;
  visibility: Visibility;
  customLocationName?: string;
  customAddress?: string;
  // advanced (optional, default false)
  teamMode?: TeamMode;
  trackPayments?: boolean;
  showPaymentStatus?: boolean;
  trackResults?: boolean;
  costGrosze?: number;
  requireApproval?: boolean;
  requirePhone?: boolean;
  groupId?: string;
  maxGoalkeepers?: number;
  goalkeeperSlotsReserved?: boolean;
  goalkeepersEnabled?: boolean;
  reserveClaimMinutes?: number;
  reserveEnabled?: boolean;
  acceptedPaymentMethods?: PaymentMethod[];
  blikPhone?: string;
  acceptedSportsCards?: SportsCardProvider[];
  sportsCardDiscountGrosze?: number | null;
  sportsCardOtherName?: string;
}

// ---------------------------------------------------------------------------
// Match results — flexible per sport
// ---------------------------------------------------------------------------

export type MatchResultType =
  | 'goals'       // football, futsal, handball
  | 'volleyball'  // volleyball, beach volleyball
  | 'basketball'
  | 'racing'      // karting / other racing
  | 'generic';

export interface GoalsScorerStat { participantId: string; goals: number; assists?: number }
export interface VolleyballSet { a: number; b: number }
export interface BasketballPlayerStat { participantId: string; points: number; rebounds?: number; assists?: number }
export interface RacingRank { participantId: string; position: number; lapTime?: string }

export type MatchResultData =
  | { type: 'goals';      scoreA: number; scoreB: number; scorers?: GoalsScorerStat[] }
  | { type: 'volleyball'; setsA: number; setsB: number; sets: VolleyballSet[] }
  | { type: 'basketball'; scoreA: number; scoreB: number; players?: BasketballPlayerStat[] }
  | { type: 'racing';     rankings: RacingRank[] }
  | { type: 'generic';    text: string; winner?: 'A' | 'B' | 'remis' };

export interface MatchResult {
  id: string;
  eventId: string;
  scoreA: number;
  scoreB: number;
  winner?: 'A' | 'B' | 'remis';
  resultData?: MatchResultData;
  recordedBy?: string;
  recordedAt: string;
}

export interface PlayerGoal {
  id: string;
  eventId: string;
  participantId: string;
  participantName: string;
  goals: number;
}

export interface PlayerMatchStat {
  id: string;
  eventId: string;
  participantId: string;
  statData: Record<string, unknown>;
}

export interface GameAlert {
  id: string;
  userId: string;
  /** Sporty, które alert łapie. Pusta tablica = dowolny sport (migracja `152`).
   *  Dawne pojedyncze `sport` zostało w bazie, ale kod czyta już tylko to. */
  sports: string[];
  daysOfWeek: number[]; // [] = any day; 1=Mon…7=Sun (ISO)
  lat: number;
  lng: number;
  radiusKm: number;
  cityLabel?: string;
  isActive: boolean;
  createdAt: string;
  /** Kiedy alert gaśnie sam; `undefined` = bezterminowo (migracja `149`). */
  expiresAt?: string;
  /** Para godzin 0–23 albo oba puste = dowolna pora dnia meczu. */
  godzinaOd?: number;
  godzinaDo?: number;
  kanalEmail: boolean;
}

export interface AppNotification {
  id: string;
  userId: string;
  type: string;
  title: string;
  body?: string;
  eventId?: string;
  alertId?: string;
  claimToken?: string;
  groupId?: string; // 093 — powiadomienia bez meczu (np. ogłoszenie na tablicy)
  turniejId?: string; // 145 — powiadomienia turniejowe (zgłoszenie drużyny, wynik…)
  sparingId?: string; // 241
  readAt?: string;
  createdAt: string;
}

export interface EventComment {
  id: string;
  eventId: string;
  userId: string;
  userName: string;
  body: string;
  deletedAt?: string;
  createdAt: string;
}

/** Komentarz pod obiektem z katalogu boisk (migracja `063`). Osobny od
 *  `EventComment`, bo żyje dłużej niż pojedynczy mecz i opisuje miejsce. */
export interface FieldComment {
  id: string;
  fieldId: string;
  userId: string;
  userName: string;
  body: string;
  deletedAt?: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Groups — a recurring crew of players
// ---------------------------------------------------------------------------

/** Etykieta wyliczana z `can_*` przez trigger `ustaw_role_czlonka` (migracja
 *  `092`) — nie źródło prawdy o uprawnieniach, tylko podpis pod awatarem. */
export type GroupRole = 'admin' | 'member';

export interface Group {
  id: string;
  name: string;
  description?: string;
  sport?: string;
  city?: string;
  createdBy?: string;
  joinCode: string;
  createdAt: string;
  memberCount?: number; // populated in list queries
  coverImageUrl?: string;
  fieldId?: string;    // optional venue this group is tied to
  fieldName?: string;
  joinCodeRotatedAt?: string; // 094 — kiedy ostatnio unieważniono stary link
}

/** Grupa z terminem najbliższego meczu — dla listy `/grupy`, żeby karta
 *  odpowiadała od razu na pytanie "kiedy gramy", nie tylko "jak się nazywa". */
export interface GroupWithNext extends Group {
  nextEvent?: EventItem;
}

export interface GroupMember {
  id: string;
  groupId: string;
  userId: string;
  role: GroupRole;
  joinedAt: string;
  // Cztery niezależne przełączniki (migracje `092`, `096`) — założyciel ma
  // je zawsze `true` niezależnie od tego, co jest zapisane w wierszu (patrz
  // `uprawnieniaCzlonka()` w `lib/groups.ts`, lustro wyzwalacza w bazie).
  canManageMembers: boolean;
  canCreateEvents: boolean;
  canModerateWall: boolean;
  canInvite: boolean; // 096 — widzi przycisk "Zaproś" i kod dołączenia
  invitedBy?: string; // 094 — kto przyprowadził tę osobę do ekipy
  // joined from profiles / participations
  name: string;
  avatarUrl?: string;
}

/** Czyje uprawnienia w grupie widzi UI — wyliczone, nie surowy wiersz bazy. */
export interface GroupPermissions {
  isFounder: boolean;
  canManageMembers: boolean;
  canCreateEvents: boolean;
  canModerateWall: boolean;
  canInvite: boolean;
}

/** Wpis na tablicy grupy (migracja `093`) — płaska lista, bez wątków. */
export interface GroupPost {
  id: string;
  groupId: string;
  userId: string;
  userName: string;
  body: string;
  pinnedAt?: string;
  deletedAt?: string;
  createdAt: string;
}

/** Nagłówek statystyk grupy — publiczny, z `get_group_stats()` (migracja `095`). */
export interface GroupStats {
  matchesPlayed: number;
  matchesUpcoming: number;
  goalsTotal: number;
  membersCount: number;
  distinctPlayers: number;
}

/** Wiersz tabeli graczy grupy — z `get_group_leaderboard()` (migracja `095`),
 *  wyłącznie dla członków. `wins` ma sens wyłącznie gdy `matchesWithTeams > 0`
 *  — patrz `pokazacKolumneWygranych()` w `lib/groupStats.ts`. */
export interface GroupLeaderboardEntry {
  userId: string;
  name: string;
  avatarUrl?: string;
  matchesPlayed: number;
  goals: number;
  wins: number;
  matchesWithTeams: number;
  noShows: number;
  niezawodnoscPct: number;
}

// ---------------------------------------------------------------------------
// Player profile — aggregated stats + game history
// ---------------------------------------------------------------------------

export interface PlayerAggregateStats {
  eventsJoined: number;
  eventsOrganized: number;
  matchesPlayed: number;
  goalsTotal: number;
  noShows: number;
}

export interface PlayerHistoryItem {
  eventId: string;
  sport: string;
  title?: string;
  fieldName: string;
  date: string;
  isOrganizer: boolean;
  isReserve: boolean;
  goals: number;
  hasResult: boolean;
}

// ---------------------------------------------------------------------------
// Turnieje (migracja 145+) — zastępuje dawny „BOJO Community Cup"
// (`029`/`030`, tabele `tournament_*`, skasowane migracją `149`). Plan →
// docs/turnieje-plan-duze-klocki.md, docs/turnieje-plan-srednie-klocki.md.
// ---------------------------------------------------------------------------

export type TurniejFormat = 'grupy_puchar' | 'grupy_finalowa' | 'puchar' | 'liga';
export type TurniejStatus =
  | 'szkic'
  | 'zapisy'
  | 'zamkniete_zapisy'
  | 'trwa'
  | 'zakonczony'
  | 'odwolany';
/** `ukryty` (235): only admins can read it, enforced by RLS. */
export type TurniejWidocznosc = 'publiczny' | 'na_link' | 'ukryty';
export type DruzynaStatus =
  | 'zgloszona'
  | 'przyjeta'
  | 'rezerwa'
  | 'odrzucona'
  | 'wycofana';
export type MeczFaza =
  | 'grupa'
  | 'liga'
  | '1/32'
  | '1/16'
  | '1/8'
  | 'cwierc'
  | 'polfinal'
  | 'o_miejsce'
  | 'o_3_miejsce'
  | 'final';
export type MeczStatus =
  | 'zaplanowany'
  | 'trwa'
  | 'zakonczony'
  | 'walkower'
  | 'odwolany';
export type ZdarzenieTyp = 'gol' | 'samobojczy' | 'zolta' | 'czerwona' | 'punkty';

export interface Turniej {
  id: string;
  organizatorId: string;
  nazwa: string;
  sport: string;
  format: TurniejFormat;
  status: TurniejStatus;
  widocznosc: TurniejWidocznosc;
  fieldId?: string;
  miejsceNazwa?: string;
  miejsceAdres?: string;
  lat?: number;
  lng?: number;
  miasto?: string;
  dataStartu: string; // 'YYYY-MM-DD'
  dataKonca?: string;
  godzinaStartu: string; // 'HH:MM'
  zapisyDo?: string; // ISO
  maxDruzyn: number;
  /** Opcjonalne minimum podane przez organizatora. `undefined` = nie podał,
   *  co jest innym stanem niż zero. Informacja, nie warunek (migracja 157). */
  minDruzyn?: number;
  minZawodnikow: number;
  maxZawodnikow: number;
  graczyWPolu?: number;
  liczbaGrup?: number;
  awansujeZGrupy: number;
  meczO3Miejsce: boolean;
  /** Po dwóch grupach drużyny bez awansu grają o dalsze miejsca (227). */
  meczeOMiejsca: boolean;
  /** O które miejsca gramy (230): 5, 7, 9…; `null` = o wszystkie. */
  miejscaDoGry?: number[] | null;
  czasMeczuMin: number;
  /** Czas meczu w fazie pucharowej (221); brak = `czasMeczuMin`. Czytaj przez
   *  `czasGryMeczu()` z `lib/zegarMeczu.ts`. */
  czasMeczuPucharMin?: number;
  przerwaMin: number;
  punktyZaWygrana: number;
  punktyZaRemis: number;
  karnePrzyRemisie: boolean;
  wpisoweGrosze: number; // kolumna: wpisowe_grosz (bez „e") — jak cost_grosz
  /** Wpisowe jest, ale bez publicznej kwoty (204), patrz lib/turniejWpisowe.ts. */
  wpisoweBezKwoty: boolean;
  regulamin?: string;
  opis?: string;
  okladkaUrl?: string;
  wymagaAkceptacji: boolean;
  /** Najlepszy gracz turnieju, wskazany przez organizatora (kolumna z 145,
   *  używana od 197). Nie mylić z MVP pojedynczego meczu. */
  mvpZawodnikId?: string;
  /** Najlepszy bramkarz turnieju, wskazany przez organizatora (197). */
  bramkarzZawodnikId?: string;
  /** Król strzelców wskazany przez organizatora przy remisie (213). Liczy się
   *  tylko, gdy zawodnik nadal remisuje na czele, patrz `krolStrzelcow()`. */
  krolStrzelcowZawodnikId?: string;
  /** Opcjonalny dopisek „dlaczego on” do wskazanego króla strzelców (213). */
  krolStrzelcowUzasadnienie?: string;
  /** Zegar meczu w dwóch połowach; domyślnie jeden ciąg (197). */
  meczWPolowach: boolean;
  /** Wyniki ukryte przed kibicami (201): publiczne widoki bez wyniku, tabel, strzelców i podium; organizator wpisuje je normalnie. */
  bezWynikow: boolean;
  /** Kapitanowie zgłaszają wyniki swoich meczów, organizator zatwierdza (219). */
  wynikiOdKapitanow: boolean;
  /** Skład drużyn widzi tylko kapitan, organizator, prowadzący i zawodnik przy
   *  swoim wpisie (223, RLS). Dla turniejów dzieci. */
  skladUkryty: boolean;
  /** Wspólna strona kilku turniejów jednej imprezy, `/cykl/<slug>` (223). */
  cyklId?: string;
  /** Podpis „Organizuje …”: wybór admina, bez niego reguła `czyPokazacOrganizatora()` (231). */
  organizatorWidoczny?: boolean;
  /** Nazwa kategorii na stronie cyklu, np. „Rocznik 2017” (223). */
  kategoria?: string;
  /** Kto startuje i kończy mecze: prowadzący czy automat według godzin (201). */
  trybMeczow: TurniejTrybMeczow;
  /** Siatkówka (200): ile setów najwyżej, albo dokładnie, gdy `wszystkieSety`. */
  liczbaSetow: number;
  /** Siatkówka (200): grane zawsze wszystkie sety, remis możliwy. */
  wszystkieSety: boolean;
  /** Siatkówka (200): do ilu punktów set, z przewagą dwóch. */
  setDoPunktow: number;
  createdAt: string;
  /** Ekran na halę (180): ogłoszenie i link (zbiórka, fundacja) z kodem QR. */
  ekranKomunikat?: string;
  ekranLink?: string;
  ekranLinkOpis?: string;
  /** Do kiedy kapitan zmienia nazwę drużyny (187). */
  kapitanZmieniaNazwe: KapitanZmieniaNazwe;
  /** Liczone przy pobieraniu listy, nie kolumna. */
  liczbaDruzyn?: number;
  /** A league's progress for its tile; computed with the list, not a column. */
  sezon?: SezonLigi;
}

/** Where a league stands: `podsumujSezon()` in `lib/turniejEtykiety.ts`. */
export interface SezonLigi {
  kolejka?: number;
  kolejek?: number;
  /** Day (in Poland) of the next match from today on; today when one is live. */
  nastepnyDzien?: string;
  rozegrane: number;
  wszystkie: number;
}

/** Impreza złożona z kilku turniejów, np. kategorii wiekowych (223). */
export interface TurniejCykl {
  id: string;
  slug: string;
  organizatorId: string;
  nazwa: string;
  opis?: string;
  miejsceNazwa?: string;
  miejsceAdres?: string;
  miasto?: string;
  /** Jak `Turniej.organizatorWidoczny` (231). */
  organizatorWidoczny?: boolean;
  /** Publiczny numer do zgłoszeń, ten z plakatu. */
  telefonZgloszen?: string;
  okladkaUrl?: string;
}

/** Pola ustawiane przez kreator (`/turnieje/nowe`) i panel „Ustawienia" —
 *  te same pola, bo edycja jest tym samym formularzem wypełnionym danymi. */
/** 'reczny' = start i koniec klika prowadzący; 'automatyczny' = mecz rusza
 *  o swojej godzinie i kończy się po czasie gry (pg_cron, migracja 201). */
export type TurniejTrybMeczow = 'reczny' | 'automatyczny';

export interface TurniejCreate {
  nazwa: string;
  sport: string;
  format?: TurniejFormat;
  widocznosc?: TurniejWidocznosc;
  fieldId?: string;
  miejsceNazwa?: string;
  miejsceAdres?: string;
  lat?: number;
  lng?: number;
  miasto?: string;
  dataStartu: string;
  dataKonca?: string;
  godzinaStartu?: string;
  zapisyDo?: string;
  maxDruzyn?: number;
  minDruzyn?: number;
  minZawodnikow?: number;
  maxZawodnikow?: number;
  graczyWPolu?: number;
  liczbaGrup?: number;
  awansujeZGrupy?: number;
  meczO3Miejsce?: boolean;
  meczeOMiejsca?: boolean;
  miejscaDoGry?: number[] | null;
  czasMeczuMin?: number;
  /** `null` = jak w grupach (221). */
  czasMeczuPucharMin?: number | null;
  meczWPolowach?: boolean;
  bezWynikow?: boolean;
  wynikiOdKapitanow?: boolean;
  skladUkryty?: boolean;
  trybMeczow?: TurniejTrybMeczow;
  liczbaSetow?: number;
  wszystkieSety?: boolean;
  setDoPunktow?: number;
  przerwaMin?: number;
  punktyZaWygrana?: number;
  punktyZaRemis?: number;
  karnePrzyRemisie?: boolean;
  wpisoweGrosze?: number;
  wpisoweBezKwoty?: boolean;
  regulamin?: string;
  opis?: string;
  wymagaAkceptacji?: boolean;
  /** Ekran na halę (180): ogłoszenie i link (zbiórka, fundacja) z kodem QR. */
  ekranKomunikat?: string;
  ekranLink?: string;
  ekranLinkOpis?: string;
  kapitanZmieniaNazwe?: KapitanZmieniaNazwe;
}

/** 187: do kiedy kapitan (nie organizator) może zmienić nazwę drużyny. */
export type KapitanZmieniaNazwe = 'do_zamkniecia_zapisow' | 'zawsze' | 'nigdy';

export interface TurniejOsoba {
  turniejId: string;
  userId: string;
  mozeEdytowac: boolean;
  mozeProwadzic: boolean;
  mozeZarzadzacDruzynami: boolean;
  /** Z `profiles`, dołączane przy pobraniu listy. */
  imie?: string;
  avatarUrl?: string;
}

/** Uprawnienia wyliczone jak `uprawnieniaCzlonka()` dla grup — czysta funkcja,
 *  lustro tego, co liczy RLS w bazie. */
export interface TurniejUprawnienia {
  jestOrganizatorem: boolean;
  mozeEdytowac: boolean;
  mozeProwadzic: boolean;
  mozeZarzadzacDruzynami: boolean;
}

export interface TurniejDruzyna {
  id: string;
  turniejId: string;
  nazwa: string;
  kapitanId?: string;
  status: DruzynaStatus;
  dodanaRecznie: boolean;
  grupaId?: string;
  rozstawienie?: number;
  pozycjaRecznie?: number;
  kontaktImie?: string;
  wpisoweOplaconeAt?: string;
  regulaminZaakceptowanyAt?: string;
  createdAt: string;
  zawodnicy?: TurniejZawodnik[];
  liczbaZawodnikow?: number;
}

export interface TurniejZawodnik {
  id: string;
  druzynaId: string;
  turniejId: string;
  userId?: string;
  imie: string;
  numer?: number;
  kapitan: boolean;
  createdAt: string;
}

/** Przerwa w terminarzu z nazwą (migracja 176): konkurs, dekoracja, odpoczynek. */
export interface TurniejPrzerwa {
  id: string;
  turniejId: string;
  /** ISO, UTC. */
  odAt: string;
  doAt: string;
  nazwa: string;
  opis?: string;
}

export interface TurniejGrupa {
  id: string;
  turniejId: string;
  nazwa: string;
  /** Grupa finałowa (175): drużyny trafiają do niej z innych grup przez mecze,
   *  nie przez `TurniejDruzyna.grupaId`. */
  finalowa?: boolean;
  /** Zdanie organizatora pod tabelą grupy (179), np. jak rozstrzygnięto remis. */
  komentarz?: string;
  /** Kolejność drużyn ustalona przez organizatora (179); bije liczoną. */
  kolejnoscReczna?: string[];
}

export interface TurniejArena {
  id: string;
  turniejId: string;
  nazwa: string;
  fieldId?: string;
  kolejnosc: number;
}

export interface TurniejMecz {
  id: string;
  turniejId: string;
  numer: number;
  faza: MeczFaza;
  grupaId?: string;
  kolejka?: number;
  pozycjaWDrabince?: number;
  druzynaAId?: string;
  druzynaBId?: string;
  zrodloAMeczId?: string;
  zrodloBMeczId?: string;
  zrodloATyp?: 'zwyciezca' | 'przegrany';
  zrodloBTyp?: 'zwyciezca' | 'przegrany';
  /** Miejsce z grupy (175): „Zwycięzca A" = grupa A, miejsce 1. */
  zrodloAGrupaId?: string;
  zrodloAMiejsce?: number;
  zrodloBGrupaId?: string;
  zrodloBMiejsce?: number;
  arenaId?: string;
  zaplanowanyAt?: string;
  prowadzacyId?: string;
  status: MeczStatus;
  rozpoczetyAt?: string;
  /** Zegar meczu (182): start bieżącego odcinka gry; brak = zegar stoi. */
  zegarOd?: string;
  /** Sekundy zebrane w bieżącej połowie przed `zegarOd`. */
  zegarSekundy?: number;
  polowa?: 1 | 2;
  zakonczonyAt?: string;
  /** Czas gry tego meczu; brak = `Turniej.czasMeczuMin` (201). Czytaj przez
   *  `czasGryMeczu()` z `lib/zegarMeczu.ts`, nie wprost. */
  czasGryMin?: number;
  wynikA: number;
  wynikB: number;
  /** Siatkówka: punkty w setach. Element z `trwa: true` to set W TOKU (zapisywany
   *  przy każdym punkcie, żeby przetrwał odświeżenie), nie zakończony. */
  sety?: { a: number; b: number; trwa?: boolean }[];
  karneA?: number;
  karneB?: number;
  wynikRecznie: boolean;
  walkowerDla?: string;
  zwyciezcaId?: string;
  mvpZawodnikId?: string;
  notatka?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TurniejZdarzenie {
  id: string;
  meczId: string;
  turniejId: string;
  druzynaId: string;
  zawodnikId?: string;
  asystaZawodnikId?: string;
  typ: ZdarzenieTyp;
  wartosc: number;
  minuta?: number;
  createdAt: string;
}

export interface TurniejOgloszenie {
  id: string;
  turniejId: string;
  autorId: string;
  tresc: string;
  createdAt: string;
}

/** Zdjęcie w galerii turnieju (`turniej_zdjecia`, migracja `159`). Baza trzyma
 *  ścieżkę w Storage, `url` liczy `lib/turniejGaleria.ts` przy odczycie —
 *  patrz docs/turniej-galeria-sponsorzy-plan.md §3. */
export interface TurniejZdjecie {
  id: string;
  turniejId: string;
  url: string;
  kolejnosc: number;
  dodanePrzez?: string;
  createdAt: string;
}

/** Sponsor turnieju (`turniej_sponsorzy`, migracja `159`). Logo opcjonalne —
 *  bez niego wyświetla się jako plakietka z samą nazwą. */
export interface TurniejSponsor {
  id: string;
  turniejId: string;
  nazwa: string;
  logoUrl?: string;
  link?: string;
  kolejnosc: number;
  createdAt: string;
}

/** Imienne zaproszenie kapitana do drużyny (`turniej_zaproszenia`, migracja
 *  `154`). Bliźniak `PlayerInvite` z `lib/playerInvites.ts`: nie zajmuje
 *  miejsca w składzie i niczego nie przesądza — jest wyłącznie sposobem, żeby
 *  turniej pojawił się u zapraszanego w aplikacji, zamiast ginąć w linku
 *  wklejonym na czacie. */
export interface TurniejZaproszenie {
  id: string;
  turniejId: string;
  druzynaId: string;
  userId: string;
  zaprosilId?: string;
  groupId?: string;
  createdAt: string;
  dismissedAt?: string;
}

/** Zaproszenie razem z tym, co trzeba pokazać na karcie na stronie głównej.
 *  Osobny typ, bo `turniej_zaproszenia` wskazuje na `auth.users`, nie na
 *  `profiles` — PostgREST nie zbuduje joinu (patrz docs/baza-danych.md). */
export interface ZaproszenieZKontekstem {
  zaproszenie: TurniejZaproszenie;
  turniej: Turniej;
  druzynaNazwa: string;
  kodDolaczenia: string;
  zaprosilNazwa?: string;
}

/** Wiersz tabeli — liczony w przeglądarce (`lib/turniejTabela.ts`), nie ma
 *  odpowiednika w bazie: zero widoków SQL w tym module, żeby nie omijać RLS. */
export interface WierszTabeli {
  druzynaId: string;
  nazwa: string;
  grupaId?: string;
  mecze: number;
  wygrane: number;
  remisy: number;
  przegrane: number;
  bramkiZdobyte: number;
  bramkiStracone: number;
  roznica: number;
  /** Siatkówka: suma punktów w setach (z `turniej_mecze.sety`, 200). W sportach
   *  bez setów zero, więc nie wpływa na kolejność. */
  malePunktyZdobyte: number;
  malePunktyStracone: number;
  punkty: number;
  /** true, gdy o pozycji zdecydowało `pozycjaRecznie`, a nie liczone kryteria. */
  rozstrzygnietyRecznie: boolean;
}

export interface WpisKlasyfikacji {
  zawodnikId: string;
  imie: string;
  numer?: number;
  druzynaId: string;
  druzynaNazwa: string;
  gole: number;
  asysty: number;
  zolte: number;
  czerwone: number;
  mvp: number;
  mecze: number;
}
