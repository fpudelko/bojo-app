// Sign in with Apple. Off until the Apple Developer account exists: turned on
// with NEXT_PUBLIC_APPLE_LOGOWANIE=true once the provider is set up in Supabase
// (docs/aplikacje-sklepy.md). Apple requires it next to Google on an iPhone.
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

export const APPLE_LOGOWANIE = process.env.NEXT_PUBLIC_APPLE_LOGOWANIE === 'true';

const maApple = (s: Session) => s.user.identities?.some((i) => i.provider === 'apple')
  ?? s.user.app_metadata?.providers?.includes('apple') ?? false;

/** Apple gives this token once, right after signing in. Kept only so that
 *  deleting the account can also end "Sign in with Apple". */
export function zapamietajTokenApple(s: Session): void {
  if (!APPLE_LOGOWANIE || !s.provider_refresh_token || !maApple(s)) return;
  void supabase.rpc('zapisz_token_apple', { p_token: s.provider_refresh_token })
    .then(({ error }) => { if (error) console.error('[apple]', error.message); });
}

/** Before `delete_account()`. A failure here must not keep the account alive. */
export async function odepnijApple(): Promise<void> {
  if (!APPLE_LOGOWANIE) return;
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session || !maApple(data.session)) return;
    const odp = await fetch('/api/apple-uniewaznij', {
      method: 'POST', headers: { Authorization: `Bearer ${data.session.access_token}` },
    });
    if (!odp.ok) console.error('[apple] uniewaznij', odp.status);
  } catch (e) { console.error('[apple]', e); }
}
