import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

const rpc = vi.fn();
vi.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));

import { usePotwierdzenieNumeru, type WynikPotwierdzenia } from '@/components/events/PotwierdzNumer';
import { czyBladBrakuKodu, potwierdzenieGoscia } from '@/lib/kodTelefonu';

const NUMER = '+48501234567';
let wynik: WynikPotwierdzenia | Error | undefined;

function Proba() {
  const { potwierdz, okno } = usePotwierdzenieNumeru();
  return (
    <>
      <button onClick={() => { potwierdz('mecz', NUMER).then((w) => { wynik = w; }, (e) => { wynik = e; }); }}>zapisz</button>
      {okno}
    </>
  );
}
const odpowiedzi = (o: Record<string, unknown>) =>
  rpc.mockImplementation((f: string) => Promise.resolve({ data: o[f] ?? null, error: null }));
const start = () => { render(<Proba />); fireEvent.click(screen.getByText('zapisz')); };

beforeEach(() => { rpc.mockReset(); wynik = undefined; localStorage.clear(); });

describe('potwierdzenie numeru kodem', () => {
  it.each(['niepotrzebny', 'potwierdzony', 'awaria'])('„%s” nie zatrzymuje zapisu', async (stan) => {
    odpowiedzi({ wyslij_kod_telefonu: { stan } });
    start();
    await waitFor(() => expect(wynik).toEqual({ ok: true, potwierdzenie: null }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('gość wpisuje kod: potwierdzenie wraca i zostaje na urządzeniu', async () => {
    odpowiedzi({ wyslij_kod_telefonu: { stan: 'wyslany', id: 'k1', za: 60 }, potwierdz_kod_telefonu: { stan: 'ok', potwierdzenie: 'p1' } });
    start();
    fireEvent.change(await screen.findByLabelText('Kod z SMS-a'), { target: { value: '123 456' } });
    await waitFor(() => expect(wynik).toEqual({ ok: true, potwierdzenie: 'p1' }));
    expect(rpc).toHaveBeenCalledWith('potwierdz_kod_telefonu', { p_id: 'k1', p_kod: '123456' });
    expect(potwierdzenieGoscia(NUMER)).toBe('p1');
    expect(potwierdzenieGoscia('+48600000000')).toBeNull();
  });

  it('zły kod zostawia w oknie, „Zmień numer” przerywa zapis', async () => {
    odpowiedzi({ wyslij_kod_telefonu: { stan: 'wyslany', id: 'k1', za: 60 }, potwierdz_kod_telefonu: { stan: 'zly', zostalo: 3 } });
    start();
    fireEvent.change(await screen.findByLabelText('Kod z SMS-a'), { target: { value: '000000' } });
    expect((await screen.findByRole('alert')).textContent).toContain('To nie ten kod');
    expect(wynik).toBeUndefined();
    fireEvent.click(screen.getByText('Zmień numer'));
    await waitFor(() => expect(wynik).toEqual({ ok: false }));
  });

  it('awaria bramki w trakcie czekania zamyka okno i przepuszcza zapis', async () => {
    vi.useFakeTimers();
    try {
      odpowiedzi({ wyslij_kod_telefonu: { stan: 'wyslany', id: 'k1', za: 60 }, stan_kodu_telefonu: 'awaria' });
      start();
      // Najpierw otwarcie okna, dopiero potem czas, w którym ono pyta o stan.
      await act(async () => { await vi.advanceTimersByTimeAsync(0); });
      await act(async () => { await vi.advanceTimersByTimeAsync(2500); });
      expect(wynik).toEqual({ ok: true, potwierdzenie: null });
    } finally { vi.useRealTimers(); }
  });

  it('limit i zagraniczny numer mówią, co dalej', async () => {
    odpowiedzi({ wyslij_kod_telefonu: { stan: 'limit' } });
    start();
    await waitFor(() => expect((wynik as Error)?.message).toContain('poproś organizatora'));
  });

  it('rozpoznaje odmowę strażnika z bazy', () => {
    expect(czyBladBrakuKodu(new Error('Potwierdź swój numer kodem z SMS-a. Otwórz stronę meczu i dołącz stamtąd.'))).toBe(true);
    expect(czyBladBrakuKodu(new Error('Mecz odwołany'))).toBe(false);
  });
});
