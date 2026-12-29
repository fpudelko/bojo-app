import { supabase } from '@/lib/supabase';
import type { MeczZRozmowy, OdpowiedzAsystenta, SparingZRozmowy, TurniejZRozmowy, WiadomoscAsystenta } from './mecz';

const NIEDOSTEPNY = 'Asystent jest teraz niedostępny. Spróbuj za chwilę albo wypełnij formularz ręcznie.';

export async function zapytajBojo(zapytanie: {
  wiadomosci: WiadomoscAsystenta[];
  mecz?: MeczZRozmowy | null;
  turniej?: TurniejZRozmowy | null;
  sparing?: SparingZRozmowy | null;
  boisko?: string;
  /** The squad the match is for: its usual sport and venue. */
  ekipa?: { sport?: string; miejsce?: string };
}): Promise<OdpowiedzAsystenta> {
  const { data } = await supabase.auth.getSession();
  let res: Response;
  try {
    res = await fetch('/api/asystent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token ?? ''}` },
      body: JSON.stringify(zapytanie),
    });
  } catch {
    throw new Error('Brak połączenia z internetem. Spróbuj jeszcze raz.');
  }
  const tresc = await res.json().catch(() => null);
  if (!res.ok || !tresc?.odpowiedz) throw new Error(tresc?.blad ?? NIEDOSTEPNY);
  return tresc as OdpowiedzAsystenta;
}
