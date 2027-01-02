// Ends "Sign in with Apple" for the caller, right before the account is deleted
// (App Store 5.1.1). Needs the team's private key, which only the server has.
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { sekretKlienta } from './_klucz';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const { APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY } = process.env;
  if (!APPLE_CLIENT_ID || !APPLE_TEAM_ID || !APPLE_KEY_ID || !APPLE_PRIVATE_KEY) {
    return NextResponse.json({ blad: 'Logowanie przez Apple nie jest skonfigurowane.' }, { status: 503 });
  }
  const autoryzacja = req.headers.get('authorization') ?? '';
  if (!autoryzacja.startsWith('Bearer ')) return NextResponse.json({ blad: 'Zaloguj się.' }, { status: 401 });

  // The caller's own token: the function returns only what belongs to auth.uid().
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: autoryzacja } }, auth: { persistSession: false },
  });
  const { data: token, error } = await supabase.rpc('moj_token_apple');
  if (error) return NextResponse.json({ blad: 'Zaloguj się.' }, { status: 401 });
  if (!token) return NextResponse.json({ ok: true });

  try {
    const odp = await fetch('https://appleid.apple.com/auth/revoke', {
      method: 'POST',
      body: new URLSearchParams({
        client_id: APPLE_CLIENT_ID, token, token_type_hint: 'refresh_token',
        client_secret: sekretKlienta({ clientId: APPLE_CLIENT_ID, teamId: APPLE_TEAM_ID, keyId: APPLE_KEY_ID, klucz: APPLE_PRIVATE_KEY }),
      }),
    });
    if (odp.ok) return NextResponse.json({ ok: true });
    console.error('[apple-uniewaznij]', odp.status, await odp.text());
  } catch (e) { console.error('[apple-uniewaznij]', e instanceof Error ? e.message : e); }
  return NextResponse.json({ blad: 'Apple nie odpowiedziało.' }, { status: 502 });
}
