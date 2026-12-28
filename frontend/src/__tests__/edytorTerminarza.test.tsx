import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import EdytorTerminarza, { type SzkicUkladu } from '@/components/turnieje/EdytorTerminarza';
import type { MeczUkladu } from '@/lib/ukladMeczow';

const at = (i: number) => new Date(Date.parse('2027-02-21T12:15:00Z') + i * 12 * 60_000).toISOString();
const mecz = (n: number, a: string, b: string, extra: Partial<MeczUkladu> = {}): MeczUkladu =>
  ({ id: `m${n}`, numer: n, faza: 'liga', druzynaAId: a, druzynaBId: b, arenaId: 'x', zaplanowanyAt: at(n - 1), status: 'zaplanowany', ...extra });

function Panel({ mecze, onZapisz, onOdmowa = () => {}, onOtworzMecz }: {
  mecze: MeczUkladu[]; onZapisz: () => Promise<void>; onOdmowa?: (p: string) => void; onOtworzMecz?: (m: MeczUkladu) => void;
}) {
  const [szkic, setSzkic] = useState<SzkicUkladu<MeczUkladu> | null>(null);
  return (
    <EdytorTerminarza
      tryb="zapisany" mecze={mecze} przerwy={[]} areny={[{ id: 'x', turniejId: 't', nazwa: 'Hala' } as never]} grupyPoId={new Map()}
      czasy={{ czasMeczuMin: 11, przerwaMin: 1 }} szkic={szkic} onSzkic={setSzkic}
      nazwaStrony={(m, s) => (s === 'a' ? m.druzynaAId : m.druzynaBId) ?? '?'} nazwaDruzyny={(d) => d}
      onOdmowa={onOdmowa} onZapisz={onZapisz} onOtworzMecz={onOtworzMecz}
    />
  );
}
const kafel = (n: string) => screen.getByRole('button', { name: new RegExp(`^M\\d+ ${n}`) });
const kolejnosc = () => Array.from(document.querySelectorAll('[data-mecz] > button[aria-pressed]')).map((b) => b.getAttribute('aria-label')!.replace(/,.*/, ''));

describe('EdytorTerminarza', () => {
  const cztery = [mecz(1, 'A', 'B'), mecz(2, 'C', 'D'), mecz(3, 'E', 'F'), mecz(4, 'G', 'H')];

  it('dotknięcie dwóch meczów zamienia je, „Cofnij” wraca, zapis oddaje nowy układ', async () => {
    const onZapisz = vi.fn().mockResolvedValue(undefined);
    render(<Panel mecze={cztery} onZapisz={onZapisz} />);
    expect(screen.queryByRole('button', { name: /^Zapisz/ })).toBeNull();
    fireEvent.click(kafel('A – B'));
    fireEvent.click(kafel('G – H'));
    expect(kolejnosc()).toEqual(['M1 G – H', 'M2 C – D', 'M3 E – F', 'M4 A – B']);
    fireEvent.click(screen.getByRole('button', { name: /Cofnij/ }));
    expect(kolejnosc()[0]).toBe('M1 A – B');
    expect(screen.queryByRole('button', { name: /^Zapisz/ })).toBeNull();

    fireEvent.click(kafel('C – D'));
    fireEvent.click(screen.getByRole('button', { name: 'Wcześniej o jeden mecz' }));
    expect(kolejnosc().slice(0, 2)).toEqual(['M1 C – D', 'M2 A – B']);
    fireEvent.click(screen.getByRole('button', { name: 'Zapisz (2 mecze)' }));
    await waitFor(() => expect(onZapisz).toHaveBeenCalledTimes(1));
    expect(onZapisz.mock.calls[0][0]).toMatchObject({ powiadom: false, zmienionePrzerwy: [] });
  });

  it('mecz rozegrany otwiera się zamiast wybierać, finału nie da się dać przed półfinał', () => {
    const [onOdmowa, onOtworz] = [vi.fn(), vi.fn()];
    const m = [mecz(1, 'A', 'B', { status: 'zakonczony' }), mecz(2, 'C', 'D', { faza: 'polfinal' }),
      mecz(3, 'X', 'Y', { faza: 'final', druzynaAId: undefined, druzynaBId: undefined, zrodloAMeczId: 'm2' })];
    render(<Panel mecze={m} onZapisz={async () => {}} onOdmowa={onOdmowa} onOtworzMecz={onOtworz} />);
    fireEvent.click(kafel('A – B'));
    expect(onOtworz).toHaveBeenCalledWith(m[0]);
    fireEvent.click(kafel('C – D'));
    fireEvent.click(kafel('\\?'));
    expect(onOdmowa).toHaveBeenCalledWith('Tak się nie da: M3 czeka na wynik M2, więc nie może być wcześniej.');
    expect(kolejnosc()[1]).toBe('M2 C – D');
  });
});
