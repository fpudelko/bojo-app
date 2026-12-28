import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import GrupyDruzyn from '@/components/turnieje/GrupyDruzyn';
import ListaDruzynPanelu from '@/components/turnieje/ListaDruzynPanelu';
import type { TurniejDruzyna, TurniejGrupa } from '@/types';

// Zgłoszenie właściciela 2026-12-28: „boję się coś kliknąć, żeby nie zepsuć”.
// Obie listy mają być bezpieczne do dotykania, dopóki nie wejdzie się w edycję.
afterEach(cleanup);

const grupy = [{ id: 'gA', nazwa: 'A' }, { id: 'gB', nazwa: 'B' }] as TurniejGrupa[];
const orly = { id: 'd1', nazwa: 'Orły', grupaId: 'gA' } as TurniejDruzyna;
const wilki = { id: 'd2', nazwa: 'Wilki', grupaId: 'gB' } as TurniejDruzyna;

function grupyProps() {
  return {
    grupy, druzyny: [orly, wilki], rozegrano: false, maTerminarz: true, liczbaGrup: 2,
    onLiczbaGrup: vi.fn(), onPrzenies: vi.fn().mockResolvedValue(true), onLosuj: vi.fn(), onUstawRecznie: vi.fn(),
  };
}

describe('podział na grupy', () => {
  it('domyślnie nie ma czego zmienić przypadkiem', () => {
    render(<GrupyDruzyn {...grupyProps()} />);
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Zmień podział']);
  });

  it('przeniesienie w edycji da się cofnąć', async () => {
    const p = grupyProps();
    render(<GrupyDruzyn {...p} />);
    fireEvent.click(screen.getByText('Zmień podział'));
    fireEvent.change(screen.getByLabelText('Grupa drużyny Orły'), { target: { value: 'gB' } });
    fireEvent.click(await screen.findByText('Cofnij'));
    await waitFor(() => expect(p.onPrzenies).toHaveBeenLastCalledWith(orly, 'gA'));
    await waitFor(() => expect(screen.queryByText('Cofnij')).toBeNull());
  });

  it('nieudany zapis nie obiecuje cofania', async () => {
    const p = { ...grupyProps(), onPrzenies: vi.fn().mockResolvedValue(false) };
    render(<GrupyDruzyn {...p} />);
    fireEvent.click(screen.getByText('Zmień podział'));
    fireEvent.change(screen.getByLabelText('Grupa drużyny Orły'), { target: { value: 'gB' } });
    await waitFor(() => expect((screen.getByLabelText('Grupa drużyny Orły') as HTMLSelectElement).disabled).toBe(false));
    expect(screen.queryByText('Cofnij')).toBeNull();
  });

  it('drużyna bez grupy ma wybór od razu, a po rozegranym meczu nie ma edycji', () => {
    const bez = { id: 'd3', nazwa: 'Nowi', grupaId: null } as unknown as TurniejDruzyna;
    const { rerender } = render(<GrupyDruzyn {...grupyProps()} druzyny={[orly, bez]} />);
    expect(screen.getAllByRole('combobox')).toHaveLength(1);
    rerender(<GrupyDruzyn {...grupyProps()} druzyny={[orly, bez]} rozegrano />);
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('lista drużyn', () => {
  it('usuwanie i wpisowe dopiero w edycji', async () => {
    const onUsun = vi.fn();
    const onOplacone = vi.fn().mockResolvedValue(undefined);
    render(<ListaDruzynPanelu druzyny={[orly]} wpisowe hrefDruzyny={(x) => `/d/${x}`} onUsun={onUsun} onOplacone={onOplacone} />);
    expect(screen.queryByLabelText('Usuń drużynę Orły')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.getByText(/wpisowe nieopłacone/)).toBeTruthy();
    fireEvent.click(screen.getByText('Wpisowe i usuwanie'));
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByLabelText('Usuń drużynę Orły'));
    expect(onOplacone).toHaveBeenCalledWith(orly);
    expect(onUsun).toHaveBeenCalledWith(orly);
    await waitFor(() => expect((screen.getByRole('checkbox') as HTMLInputElement).disabled).toBe(false));
  });
});
