import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import KartaTurnieju from '@/components/turnieje/KartaTurnieju';
import { turniejDoPodgladu } from '@/lib/podgladKreatora';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => '/' }));

const POLA = {
  nazwa: 'Nazwa turnieju', sport: 'piłka nożna', format: 'grupy_puchar', miejsceNazwa: 'Miejsce', miasto: undefined,
  dataStartu: '', godzinaStartu: '10:00', zapisyDo: undefined, maxDruzyn: 8, widocznosc: 'publiczny',
} as const;

describe('podgląd karty turnieju w kreatorze', () => {
  it('przed wybraniem daty nie pokazuje „NaN” ani „undefined”', () => {
    const { container } = render(<KartaTurnieju t={turniejDoPodgladu(POLA)} />);
    expect(container.textContent).not.toMatch(/NaN|undefined/);
    expect(container.textContent).toContain('?');
  });
  it('pokazuje to, co wpisano', () => {
    render(<KartaTurnieju t={turniejDoPodgladu({ ...POLA, nazwa: 'Orlik Cup', dataStartu: '2099-10-01' })} />);
    expect(screen.getByText('Orlik Cup')).toBeTruthy();
    expect(screen.getByText(/0\/8/)).toBeTruthy();
  });
});
