import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import PrzyciskKalendarza from '@/components/events/PrzyciskKalendarza';

// Kalendarz ma wybór Google / plik .ics (2026-12-21): iPhone otwiera plik
// zawsze w Kalendarzu Apple. Ten sam przycisk stoi w karcie „Kiedy i gdzie”,
// na ekranie po zapisie i na stronie „Twój zapis”.

afterEach(cleanup);

describe('PrzyciskKalendarza', () => {
  it('otwiera menu i woła wybraną drogę', () => {
    const onGoogle = vi.fn();
    const onPlik = vi.fn();
    render(<PrzyciskKalendarza onGoogle={onGoogle} onPlik={onPlik} />);
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Dodaj mecz do kalendarza' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Kalendarz Google/ }));
    expect(onGoogle).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Dodaj mecz do kalendarza' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /plik \.ics/ }));
    expect(onPlik).toHaveBeenCalledOnce();
  });

  it('wariant z podpisem pokazuje napis na przycisku', () => {
    render(<PrzyciskKalendarza onGoogle={() => {}} onPlik={() => {}} podpis="Do kalendarza" />);
    expect(screen.getByRole('button', { name: 'Do kalendarza' })).toBeTruthy();
  });
});
