import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';

const user = { id: 'u1' };
const toast = vi.fn();
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user }) }));
vi.mock('@/lib/toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/lib/push', () => ({ stanPush: async () => 'nieobslugiwane', wlaczPush: vi.fn() }));
vi.mock('@/lib/geo', async (o) => ({
  ...(await o<typeof import('@/lib/geo')>()), pozycjaBezPytania: async () => null,
}));

const saveAlert = vi.fn();
const zaktualizujAlert = vi.fn();
const deleteMyAlert = vi.fn();
vi.mock('@/lib/alerts', async (o) => ({
  ...(await o<typeof import('@/lib/alerts')>()),
  getMojeAlerty: async () => [],
  saveAlert: (...a: unknown[]) => saveAlert(...a),
  zaktualizujAlert: (...a: unknown[]) => zaktualizujAlert(...a),
  deleteMyAlert: (...a: unknown[]) => deleteMyAlert(...a),
}));

import AlertSetupDialog from '@/components/home/AlertSetupDialog';

const wiersz = (input: object) => ({ id: 'a1', userId: 'u1', isActive: true, createdAt: '', ...input });

beforeEach(() => {
  vi.clearAllMocks();
  saveAlert.mockImplementation(async (_u, input) => wiersz(input));
  zaktualizujAlert.mockImplementation(async (_id, input) => wiersz(input));
  deleteMyAlert.mockResolvedValue(undefined);
});
afterEach(cleanup);

async function zapiszPoznan(props = {}) {
  const onClose = vi.fn();
  render(<AlertSetupDialog onClose={onClose} {...props} />);
  fireEvent.click(screen.getByRole('button', { name: 'Poznań' }));
  fireEvent.click(screen.getByRole('button', { name: 'Zapisz alert' }));
  await screen.findByRole('heading', { name: 'Alert uruchomiony' });
  return onClose;
}

describe('alert: miasto jednym dotknięciem i ekran po zapisie', () => {
  it('pokazuje, co zapisano, i zostaje otwarty', async () => {
    const onClose = await zapiszPoznan();
    expect(saveAlert.mock.calls[0][1]).toMatchObject({ cityLabel: 'Poznań', radiusKm: 10 });
    expect(screen.getByText('Poznań, do 10 km')).toBeTruthy();
    expect(screen.getByText('Dzwonek w aplikacji i mail')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Alerty o nowych meczach' }).getAttribute('href')).toBe('/profil#alerty');
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Gotowe' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('„Edytuj” poprawia ten sam alert, nie zakłada drugiego', async () => {
    await zapiszPoznan();
    fireEvent.click(screen.getByRole('button', { name: 'Edytuj' }));
    fireEvent.click(screen.getByRole('button', { name: 'Zapisz zmiany' }));
    await screen.findByRole('heading', { name: 'Zmiany zapisane' });
    expect(zaktualizujAlert.mock.calls[0][0]).toBe('a1');
    expect(saveAlert).toHaveBeenCalledOnce();
  });

  it('„Usuń” kasuje alert i odświeża listę wywołującego', async () => {
    const onDeleted = vi.fn();
    const onClose = await zapiszPoznan({ onDeleted });
    fireEvent.click(screen.getByRole('button', { name: 'Usuń' }));
    await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(deleteMyAlert).toHaveBeenCalledWith('a1');
    expect(onDeleted).toHaveBeenCalledOnce();
  });

  it('nieudany zapis nie udaje, że alert działa', async () => {
    saveAlert.mockRejectedValue(new Error('x'));
    render(<AlertSetupDialog onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Poznań' }));
    fireEvent.click(screen.getByRole('button', { name: 'Zapisz alert' }));
    await vi.waitFor(() => expect(toast).toHaveBeenCalledWith('Nie udało się zapisać alertu', 'error'));
    expect(screen.queryByText('Alert uruchomiony')).toBeNull();
  });
});
