'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import Header from '@/components/layout/Header';
import Button from '@/components/ui/Button';
import OknoPotwierdzenia from '@/components/ui/OknoPotwierdzenia';
import { useAdmin } from '@/lib/admin';
import { useToast } from '@/lib/toast';
import {
  NAZWA_TRESCI, POWODY_ZGLOSZENIA, SKUTEK_USUNIECIA, odblokujKonto, pobierzZgloszeniaTresci, rozpatrzZgloszenieTresci,
  type DecyzjaZgloszenia, type ZgloszenieTresci,
} from '@/lib/moderacja';

const DECYZJE: Record<DecyzjaZgloszenia, string> = {
  usunieto: 'Usunięte', zablokowano: 'Konto zablokowane', odrzucono: 'Bez zmian',
};

/** Reported content (migration 249). The promise to the person who reported is
 *  24 hours, so new reports are what opens first. */
export default function AdminZgloszeniaPage() {
  const jestAdmin = useAdmin();
  const { toast } = useToast();
  const [status, setStatus] = useState<'nowe' | 'zamkniete'>('nowe');
  const [lista, setLista] = useState<ZgloszenieTresci[] | null>(null);
  const [pytanie, setPytanie] = useState<{ z: ZgloszenieTresci; decyzja: 'usunieto' | 'zablokowano' } | null>(null);
  const [busy, setBusy] = useState(false);
  const powod = useRef('');

  const wczytaj = useCallback(async () => {
    try { setLista(await pobierzZgloszeniaTresci(status)); }
    catch (e) { setLista([]); toast(e instanceof Error ? e.message : 'Nie udało się wczytać zgłoszeń', 'error'); }
  }, [status, toast]);
  useEffect(() => { if (jestAdmin) { setLista(null); void wczytaj(); } }, [jestAdmin, wczytaj]);

  const wykonaj = async (akcja: () => Promise<void>, komunikat: string) => {
    setBusy(true);
    try { await akcja(); toast(komunikat); setPytanie(null); await wczytaj(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Nie udało się', 'error'); }
    finally { setBusy(false); }
  };
  const zapytaj = (z: ZgloszenieTresci, decyzja: 'usunieto' | 'zablokowano') => { powod.current = ''; setPytanie({ z, decyzja }); };

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Header />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        {!jestAdmin ? (
          <p className="py-16 text-center text-sm text-slate-500">Ta strona jest tylko dla administratorów.</p>
        ) : (
          <>
            <h1 className="font-display text-2xl font-bold text-ink">Zgłoszone treści</h1>
            <p className="mt-1 text-sm text-slate-500">Na nowe odpowiadamy w ciągu 24 godzin.</p>
            <div className="my-4 flex gap-2">
              {([['nowe', 'Nowe'], ['zamkniete', 'Zamknięte']] as const).map(([w, n]) => (
                <button key={w} type="button" aria-pressed={status === w} onClick={() => setStatus(w)} className={`min-h-[44px] rounded-full border px-4 text-sm font-medium ${status === w ? 'border-primary-700 bg-primary-700 text-white' : 'border-slate-700 text-slate-400'}`}>{n}</button>
              ))}
            </div>
            {lista === null ? (
              <div className="flex justify-center py-16 text-slate-400"><Loader2 className="h-5 w-5 animate-spin" /></div>
            ) : lista.length === 0 ? (
              <p className="py-16 text-center text-sm text-slate-500">Nic tu nie ma.</p>
            ) : (
              <ul className="space-y-3">
                {lista.map((z) => (
                  <li key={z.id} className="rounded-2xl border border-slate-700 bg-slate-800 p-4">
                    <p className="text-xs font-semibold text-slate-400">
                      {NAZWA_TRESCI[z.typ]} · {new Date(z.createdAt).toLocaleString('pl-PL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-white">{z.powod === 'blokada' ? 'Ktoś zablokował tę osobę' : POWODY_ZGLOSZENIA[z.powod]}</p>
                    {z.opis && <p className="mt-1 break-words text-sm text-slate-300">{z.opis}</p>}
                    {z.tresc && <blockquote className="mt-2 whitespace-pre-line break-words border-l-2 border-slate-600 pl-3 text-sm text-slate-200">{z.tresc}</blockquote>}
                    <p className="mt-2 flex flex-wrap items-center gap-x-4 text-sm">
                      {z.autorId && <Link href={`/gracz/${z.autorId}`} className="inline-flex min-h-[44px] items-center font-semibold text-primary-300">{z.autorNazwa ?? 'Autor'}</Link>}
                      {z.adres && z.typ !== 'profil' && <Link href={z.adres} className="inline-flex min-h-[44px] items-center font-semibold text-primary-300">Zobacz na miejscu</Link>}
                    </p>
                    {z.status === 'zamkniete' ? (
                      <div className="flex flex-wrap items-center gap-3 text-sm text-slate-400">
                        {z.decyzja && DECYZJE[z.decyzja]}
                        {z.decyzja === 'zablokowano' && z.autorId && (
                          <Button size="sm" variant="outline" disabled={busy} onClick={() => void wykonaj(() => odblokujKonto(z.autorId!), 'Konto odblokowane')} className="min-h-[44px]">Odblokuj konto</Button>
                        )}
                      </div>
                    ) : (
                      <div className="mt-1 flex flex-wrap gap-2">
                        <Button variant="outline" disabled={busy} onClick={() => void wykonaj(() => rozpatrzZgloszenieTresci(z.id, 'odrzucono'), 'Zamknięte bez zmian')} className="min-h-[44px]">Zostaw</Button>
                        {z.powod !== 'blokada' && <Button variant="outline" disabled={busy} onClick={() => zapytaj(z, 'usunieto')} className="min-h-[44px]">Usuń treść</Button>}
                        {z.autorId && <Button variant="outline" disabled={busy} onClick={() => zapytaj(z, 'zablokowano')} className="min-h-[44px]">Zablokuj konto</Button>}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </main>
      {pytanie && (
        <OknoPotwierdzenia
          open
          wariant="destrukcyjny"
          busy={busy}
          tytul={pytanie.decyzja === 'usunieto' ? 'Usunąć tę treść?' : `Zablokować konto: ${pytanie.z.autorNazwa ?? 'autor'}?`}
          potwierdzLabel={pytanie.decyzja === 'usunieto' ? 'Usuń' : 'Zablokuj konto'}
          konsekwencje={pytanie.decyzja === 'usunieto'
            ? [SKUTEK_USUNIECIA[pytanie.z.typ], 'Autor dostanie powiadomienie.']
            : [SKUTEK_USUNIECIA[pytanie.z.typ], 'Ta osoba nie zaloguje się i niczego nie opublikuje.', 'Konto odblokujesz w zakładce „Zamknięte”.']}
          notatka={pytanie.decyzja === 'usunieto' ? { etykieta: 'Powód dla autora (opcjonalnie)' } : undefined}
          onNotatkaChange={(t) => { powod.current = t; }}
          onPotwierdz={() => void wykonaj(() => rozpatrzZgloszenieTresci(pytanie.z.id, pytanie.decyzja, powod.current), 'Zrobione')}
          onAnuluj={() => setPytanie(null)}
        />
      )}
    </div>
  );
}
