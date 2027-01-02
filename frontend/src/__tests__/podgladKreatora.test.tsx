import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import KartaTurnieju from '@/components/turnieje/KartaTurnieju';
import KartaCyklu from '@/components/turnieje/KartaCyklu';
import type { TurniejCykl } from '@/types';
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

describe('plakietka widoczności na kafelku', () => {
  const t = (widocznosc: 'publiczny' | 'na_link' | 'ukryty') => turniejDoPodgladu({ ...POLA, widocznosc });
  const cykl = { id: 'c', slug: 'c', nazwa: 'Impreza' } as TurniejCykl;

  it('turniej: z linku i tylko dla admina mówią to wprost, publiczny milczy', () => {
    const { rerender } = render(<KartaTurnieju t={t('na_link')} />);
    expect(screen.getByText('Ukryty, tylko z linku')).toBeTruthy();
    rerender(<KartaTurnieju t={t('ukryty')} />);
    expect(screen.getByText('Ukryty, widzi tylko admin')).toBeTruthy();
    rerender(<KartaTurnieju t={t('publiczny')} />);
    expect(screen.queryByText(/Ukryty/)).toBeNull();
  });
  it('impreza: ukryta tylko wtedy, gdy żadna kategoria nie jest publiczna', () => {
    const { rerender } = render(<KartaCyklu cykl={cykl} turnieje={[t('ukryty'), t('na_link')]} />);
    expect(screen.getByText('Ukryty, tylko z linku')).toBeTruthy();
    rerender(<KartaCyklu cykl={cykl} turnieje={[t('na_link'), t('publiczny')]} />);
    expect(screen.queryByText(/Ukryty/)).toBeNull();
  });
});
