import type { EventItem, Turniej } from '@/types';
import { DOMYSLNE_MINUTY_REZERWY } from '@/lib/events';

/**
 * "Tak zobaczą to inni" in the creators: the unsaved form as the same object
 * the lists get, so the preview is the real card and cannot drift from it.
 * Fields no card reads are filled with neutral defaults.
 */
type PolaMeczu = Pick<EventItem,
  'sport' | 'title' | 'fieldId' | 'fieldName' | 'fieldCity' | 'fieldAddress' | 'customAddress' | 'date' | 'time' | 'maxPlayers'
  | 'participantsCount' | 'visibility' | 'requireApproval' | 'costGrosze' | 'organizerName'>;

export function meczDoPodgladu(pola: PolaMeczu): EventItem {
  return {
    id: 'podglad',
    organizerId: '',
    createdAt: '',
    status: 'active',
    zapisyZamkniete: false,
    teamMode: 'brak',
    trackPayments: false,
    showPaymentStatus: false,
    trackResults: false,
    teamsPublished: false,
    allowGuestAdds: false,
    joinCode: '',
    requirePhone: false,
    maxGoalkeepers: 0,
    goalkeeperSlotsReserved: false,
    goalkeepersEnabled: false,
    reserveClaimMinutes: DOMYSLNE_MINUTY_REZERWY,
    reserveEnabled: true,
    acceptedPaymentMethods: [],
    acceptedSportsCards: [],
    sportsCardDiscountGrosze: null,
    ...pola,
  };
}

type PolaTurnieju = Pick<Turniej, 'nazwa' | 'sport' | 'format' | 'miejsceNazwa' | 'miasto' | 'dataStartu' | 'godzinaStartu' | 'zapisyDo' | 'maxDruzyn' | 'widocznosc'>;

export function turniejDoPodgladu(pola: PolaTurnieju): Turniej {
  return {
    id: 'podglad',
    organizatorId: '',
    status: 'zapisy',
    minZawodnikow: 1,
    maxZawodnikow: 1,
    awansujeZGrupy: 2,
    meczO3Miejsce: false,
    meczeOMiejsca: false,
    czasMeczuMin: 0,
    przerwaMin: 0,
    punktyZaWygrana: 3,
    punktyZaRemis: 1,
    karnePrzyRemisie: false,
    wpisoweGrosze: 0,
    wpisoweBezKwoty: false,
    wymagaAkceptacji: true,
    meczWPolowach: false,
    bezWynikow: false,
    wynikiOdKapitanow: false,
    skladUkryty: false,
    trybMeczow: 'reczny',
    liczbaSetow: 3,
    wszystkieSety: false,
    setDoPunktow: 25,
    kapitanZmieniaNazwe: 'zawsze',
    liczbaDruzyn: 0,
    createdAt: '',
    ...pola,
  };
}
