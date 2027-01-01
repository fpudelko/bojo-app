// Just enough of `next/server` to run the website's `middleware.ts` here:
// it turns an address with a name into one with a uuid.
export interface Odpowiedz { sciezka: string | null }
export const NextResponse = {
  next: (): Odpowiedz => ({ sciezka: null }),
  rewrite: (url: { pathname: string }): Odpowiedz => ({ sciezka: url.pathname }),
};
export type NextRequest = { nextUrl: { pathname: string; clone: () => { pathname: string } } };
