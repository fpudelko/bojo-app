import { NextRequest } from 'next/server';
import { czyAutomat, ipZNaglowka, numerOdslony } from '@/lib/odslony';

// Czas na stronie (migracja 217, `odslona_trwa`): „wejście N trwa już S sekund
// widocznego czasu”. Przeglądarka wysyła to co minutę, gdy karta jest widoczna,
// i raz przy jej schowaniu (`navigator.sendBeacon`, bez nagłówków logowania).
//
// Przez serwer z tego samego powodu co `/api/odslona`: baza przyjmuje zmianę
// tylko od tej samej osoby w tym samym dniu, a „ta sama osoba” to pseudonim
// liczony z IP i przeglądarki. IP widzi tylko serwer i nigdzie go nie zapisuje.
//
// Zawsze 204: pomiar nie może psuć strony.

const pusta = () => new Response(null, { status: 204 });

export async function POST(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const klucz = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !klucz) return pusta();

  const ua = req.headers.get('user-agent');
  if (czyAutomat(ua)) return pusta();

  let cialo: unknown;
  try {
    // sendBeacon wysyła Blob; `text()` czyta go niezależnie od nagłówka typu.
    cialo = JSON.parse(await req.text());
  } catch {
    return pusta();
  }
  const id = numerOdslony(cialo);
  const s = (cialo as { s?: unknown } | null)?.s;
  if (!id || typeof s !== 'number' || !Number.isFinite(s) || s < 0) return pusta();

  try {
    await fetch(`${url}/rest/v1/rpc/odslona_trwa`, {
      method: 'POST',
      headers: { apikey: klucz, Authorization: `Bearer ${klucz}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        p_id: id,
        p_sekundy: Math.round(s),
        p_ip: ipZNaglowka(req.headers.get('x-forwarded-for'), req.headers.get('x-real-ip')),
        p_ua: ua,
      }),
      cache: 'no-store',
    });
  } catch {
    // Połykamy: brak jednego pomiaru czasu nie jest błędem strony.
  }
  return pusta();
}
