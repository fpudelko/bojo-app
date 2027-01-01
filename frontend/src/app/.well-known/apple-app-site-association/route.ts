import { plikApple } from '@/lib/linkiAplikacji';

// Dowód dla systemu telefonu, że aplikacja i domena należą do tej samej osoby.
// Bez zmiennej środowiskowej 404, czyli stan sprzed aplikacji.
export const dynamic = 'force-dynamic';

export function GET() {
  const plik = plikApple(process.env.APLIKACJA_APPLE_TEAM_ID);
  return plik ? Response.json(plik) : new Response(null, { status: 404 });
}
