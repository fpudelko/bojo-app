// Reporting content and the administrator's queue (migration 249).
import { supabase } from './supabase';

export type TypTresci =
  | 'komentarz_meczu' | 'wpis_ekipy' | 'komentarz_obiektu' | 'wiadomosc_sparingu' | 'wiadomosc_prywatna'
  | 'profil' | 'mecz' | 'ekipa' | 'sparing' | 'turniej' | 'zdjecie_turnieju';

export type PowodZgloszenia = 'obrazliwe' | 'nekanie' | 'seksualne' | 'spam' | 'podszywanie' | 'dziecko' | 'inne';
export type DecyzjaZgloszenia = 'usunieto' | 'zablokowano' | 'odrzucono';

export const POWODY_ZGLOSZENIA: Record<PowodZgloszenia, string> = {
  obrazliwe: 'Obraża albo nawołuje do nienawiści',
  nekanie: 'Nęka albo grozi',
  seksualne: 'Treść seksualna albo drastyczna',
  dziecko: 'Zagraża dziecku',
  spam: 'Spam albo oszustwo',
  podszywanie: 'Podszywa się pod kogoś',
  inne: 'Coś innego',
};

export const NAZWA_TRESCI: Record<TypTresci, string> = {
  komentarz_meczu: 'Wiadomość w meczu',
  wpis_ekipy: 'Wiadomość w ekipie',
  komentarz_obiektu: 'Komentarz pod boiskiem',
  wiadomosc_sparingu: 'Wiadomość w składzie na sparing',
  wiadomosc_prywatna: 'Wiadomość prywatna',
  profil: 'Profil',
  mecz: 'Mecz',
  ekipa: 'Ekipa',
  sparing: 'Sparing',
  turniej: 'Turniej',
  zdjecie_turnieju: 'Zdjęcie z turnieju',
};

/** What "remove" does to each kind; shown before the click. */
export const SKUTEK_USUNIECIA: Record<TypTresci, string> = {
  komentarz_meczu: 'Wiadomość zniknie.',
  wpis_ekipy: 'Wiadomość zniknie.',
  komentarz_obiektu: 'Komentarz zniknie.',
  wiadomosc_sparingu: 'Wiadomość zniknie.',
  wiadomosc_prywatna: 'Wiadomość zniknie u obu osób.',
  profil: 'Zdjęcie profilowe zniknie. Nazwa zostaje.',
  mecz: 'Mecz zniknie na zawsze razem ze składem, zapisani dostaną powiadomienie.',
  ekipa: 'Ekipa zniknie na zawsze razem z członkami i rozmową.',
  sparing: 'Ogłoszenie zniknie na zawsze razem ze zgłoszeniami i składami.',
  turniej: 'Turniej zobaczą tylko administratorzy. Da się to cofnąć.',
  zdjecie_turnieju: 'Zdjęcie zniknie z galerii.',
};

export interface ZgloszenieTresci {
  id: string;
  typ: TypTresci;
  powod: PowodZgloszenia | 'blokada';
  opis: string | null;
  tresc: string | null;
  adres: string | null;
  autorId: string | null;
  autorNazwa: string | null;
  status: 'nowe' | 'zamkniete';
  decyzja: DecyzjaZgloszenia | null;
  createdAt: string;
}

export async function zglosTresc(typ: TypTresci, celId: string, powod: PowodZgloszenia, opis?: string): Promise<void> {
  const { error } = await supabase.rpc('zglos_tresc', { p_typ: typ, p_cel: celId, p_powod: powod, p_opis: opis?.trim() || null });
  if (error) throw new Error(error.message);
}

export async function pobierzZgloszeniaTresci(status: 'nowe' | 'zamkniete'): Promise<ZgloszenieTresci[]> {
  const { data, error } = await supabase
    .from('zgloszenia_tresci')
    .select('id, typ, powod, opis, tresc, adres, autor_id, autor_nazwa, status, decyzja, created_at')
    .eq('status', status)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({
    id: r.id, typ: r.typ, powod: r.powod, opis: r.opis, tresc: r.tresc, adres: r.adres,
    autorId: r.autor_id, autorNazwa: r.autor_nazwa, status: r.status, decyzja: r.decyzja, createdAt: r.created_at,
  }));
}

export async function rozpatrzZgloszenieTresci(id: string, decyzja: DecyzjaZgloszenia, powod?: string): Promise<void> {
  const { error } = await supabase.rpc('rozpatrz_zgloszenie_tresci', { p_id: id, p_decyzja: decyzja, p_powod: powod?.trim() || null });
  if (error) throw new Error(error.message);
}

export async function odblokujKonto(userId: string): Promise<void> {
  const { error } = await supabase.rpc('odblokuj_konto', { p_user: userId });
  if (error) throw new Error(error.message);
}
