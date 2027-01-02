// Dane usługodawcy w jednym miejscu — dawniej powtórzone osobno w prywatnosc/
// i regulamin/. Uzupełnienie o nazwę podmiotu / adres / NIP (patrz BACKLOG) to
// odtąd edycja wyłącznie tutaj.
export const LEGAL = {
  siteName: 'Bojo',
  siteDomain: 'bojo.pl',
  operator: 'zespół Bojo',
  contactEmail: 'bojopolska@gmail.com',
  /** In Poland a person consents to online services alone from 16 (GDPR art. 8). */
  minWiek: 16,
  lastUpdated: '2 stycznia 2027',
  /** §11: 14 days' notice for people who already have an account. */
  zmianyOdDla: '20 stycznia 2027',
  privacyLastUpdated: '2 stycznia 2027',
} as const;
