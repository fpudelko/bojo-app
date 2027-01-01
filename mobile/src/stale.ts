export const ADRES_STRONY = 'https://bojo.pl';
/** Where `/api/*` is called. `bojo.pl` answers 308 to `www`, and a CORS preflight
 *  may not be redirected. The other host is the fallback should that ever flip. */
export const ADRESY_API = ['https://www.bojo.pl', 'https://bojo.pl'];
export const ID_APLIKACJI = 'pl.bojo.app';
/** Return address of the system browser after signing in. Has to be on the
 *  redirect allow list in Supabase (Authentication → URL Configuration). */
export const POWROT_Z_LOGOWANIA = `${ID_APLIKACJI}://auth/callback`;
