import { NextRequest } from 'next/server';
import { czyAutomat, ipZNaglowka, numerOdslony, urzadzenieZ, type Odslona } from '@/lib/odslony';

// Zapis jednego wejścia na stronę (migracja 214, `zapisz_odslone`).
//
// DLACZEGO PRZEZ SERWER, a nie wprost z przeglądarki do Supabase jak reszta
// aplikacji: tylko tutaj są adres IP i przybliżone miasto (nagłówki Vercela
// `x-vercel-ip-*`). IP jest potrzebne wyłącznie do policzenia, ile RÓŻNYCH
// osób weszło w danym dniu: funkcja w bazie miesza je z solą dnia i
// przeglądarką w skrót, a samo IP nie trafia do żadnej tabeli.
//
// Token logowania przekazujemy dalej (nagłówek Authorization), więc baza
// sama ustala `user_id` przez `auth.uid()`; przeglądarka nie może go podać.
//
// Endpoint odpowiada 200 z numerem wejścia (`{ id }`, migracja 217: do niego
// przeglądarka dopisuje potem czas na stronie przez `/api/odslona/czas`), a przy
// każdym kłopocie 204: liczenie wejść nie może psuć strony ani wywoływać
// błędów w konsoli, nawet gdy baza nie odpowiada.

const pusta = () => new Response(null, { status: 204 });

function naglowekMiasta(wartosc: string | null): string | null {
  if (!wartosc) return null;
  try {
    return decodeURIComponent(wartosc);
  } catch {
    return wartosc;
  }
}

export async function POST(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const klucz = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !klucz) return pusta();

  const ua = req.headers.get('user-agent');
  if (czyAutomat(ua)) return pusta();

  let cialo: Odslona;
  try {
    cialo = (await req.json()) as Odslona;
  } catch {
    return pusta();
  }
  if (typeof cialo?.sciezka !== 'string' || !cialo.sciezka.startsWith('/')) return pusta();

  const autoryzacja = req.headers.get('authorization');
  const token = autoryzacja?.startsWith('Bearer ') ? autoryzacja : `Bearer ${klucz}`;
  const tekst = (v: unknown) => (typeof v === 'string' ? v : null);

  const tresc = JSON.stringify({
    p_sciezka: cialo.sciezka,
    p_zakladka: tekst(cialo.zakladka),
    p_zrodlo: tekst(cialo.zrodlo),
    p_ref_host: tekst(cialo.ref),
    p_kampania: tekst(cialo.kampania),
    p_urzadzenie: urzadzenieZ(ua, typeof cialo.szerokosc === 'number' ? cialo.szerokosc : null),
    p_ip: ipZNaglowka(req.headers.get('x-forwarded-for'), req.headers.get('x-real-ip')),
    p_ua: ua,
    p_miasto: naglowekMiasta(req.headers.get('x-vercel-ip-city')),
    p_region: req.headers.get('x-vercel-ip-country-region'),
    p_kraj: req.headers.get('x-vercel-ip-country'),
    p_pwa: cialo.pwa === true ? true : null,
  });
  const wyslij = (autoryzacjaBazy: string) => fetch(`${url}/rest/v1/rpc/zapisz_odslone`, {
    method: 'POST',
    headers: { apikey: klucz, Authorization: autoryzacjaBazy, 'Content-Type': 'application/json' },
    body: tresc,
    cache: 'no-store',
  });

  try {
    let odp = await wyslij(token);
    // Wygasły token: wejście i tak się liczy, tylko bez konta.
    if (odp.status === 401 && token !== `Bearer ${klucz}`) odp = await wyslij(`Bearer ${klucz}`);
    if (!odp.ok) return pusta();
    // PostgREST oddaje wynik funkcji skalarnej jako samą liczbę.
    const id = numerOdslony({ id: await odp.json() });
    return id ? Response.json({ id }) : pusta();
  } catch {
    // Pomiar jest mniej ważny niż strona: błąd zapisu połykamy.
    return pusta();
  }
}
