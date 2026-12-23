import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { useZnacznikKlawiatury } from '@/lib/oknoCzatu';

function Ekran() {
  useZnacznikKlawiatury(true);
  return <><textarea aria-label="pole" /><button>Dodaj</button></>;
}
const znacznik = () => document.documentElement.dataset.klawiatura;

describe('dolny pasek po zejściu z pola', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(window, 'visualViewport', {
      configurable: true, value: Object.assign(new EventTarget(), { height: window.innerHeight, scale: 1 }),
    });
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it('nie wraca, zanim dokończy się dotknięcie przycisku', () => {
    const { getByLabelText, getByText } = render(<Ekran />);
    getByLabelText('pole').focus();
    vi.advanceTimersByTime(5000);
    expect(znacznik()).toBe('1');
    getByText('Dodaj').focus();
    vi.advanceTimersByTime(200);
    expect(znacznik()).toBe('1');
    vi.advanceTimersByTime(400);
    expect(znacznik()).toBeUndefined();
  });
});
