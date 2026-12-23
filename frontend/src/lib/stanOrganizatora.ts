/** Stan podpowiedzi organizatora w bazie (migracja 225), wspólny dla telefonu i laptopa. */
import { supabase } from './supabase';

export interface StanOrganizatora {
  /** Które to wejście; powrót w ciągu 30 minut liczy się jako to samo. */
  wejscia: number;
  linkiOdlozoneDo: string | null;
  skladySamodzielnie: boolean;
  dzienGotowy: boolean;
}

export type ZmianaStanu = 'odloz' | 'odloz_koniec' | 'samodzielnie' | 'samodzielnie_cofnij' | 'dzien' | 'dzien_cofnij';

/** Zapisuje wejście organizatora i oddaje stan. */
export async function wejscieOrganizatora(turniejId: string): Promise<StanOrganizatora> {
  const { data, error } = await supabase.rpc('wejscie_organizatora', { p_turniej: turniejId });
  if (error) throw new Error(error.message);
  const r = Array.isArray(data) ? data[0] : data;
  return {
    wejscia: r?.wejscia ?? 1,
    linkiOdlozoneDo: r?.linki_odlozone_do ?? null,
    skladySamodzielnie: !!r?.sklady_samodzielnie,
    dzienGotowy: !!r?.dzien_gotowy,
  };
}

export async function ustawStanOrganizatora(turniejId: string, co: ZmianaStanu): Promise<void> {
  const { error } = await supabase.rpc('ustaw_stan_organizatora', { p_turniej: turniejId, p_co: co });
  if (error) throw new Error(error.message);
}
