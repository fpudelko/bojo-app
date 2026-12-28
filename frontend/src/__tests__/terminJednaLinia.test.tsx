import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import TerminJednaLinia from '@/components/events/TerminJednaLinia';

// jsdom has no layout: pretend every character is 8 px wide in a box of `szer` px.
let szer = 200;
let zglosZmiane: () => void = () => {};
beforeEach(() => {
  szer = 200;
  vi.stubGlobal('ResizeObserver', class {
    constructor(cb: () => void) { zglosZmiane = cb; }
    observe() {}
    disconnect() {}
  });
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => szer);
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return (this.textContent ?? '').length * 8;
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const DATY = 'Wtorek, 29 grudnia|Wt., 29 grudnia|Wt., 29 gru';

describe('TerminJednaLinia', () => {
  it('skraca datę, gdy się nie mieści', () => {
    const { container } = render(<TerminJednaLinia daty={DATY} start="18:00" koniec="19:30" zaCzas={null} />);
    expect(container.textContent).toBe('Wt., 29 gru · 18:00–19:30');
  });

  // Fails on the version from before 2026-12-28: at the full form `setPoziom(0)`
  // changed nothing, so nothing measured the row again.
  it('mierzy od nowa po zwężeniu, choć stała w pełnej formie', () => {
    szer = 1000;
    const { container } = render(<TerminJednaLinia daty={DATY} start="18:00" koniec="19:30" zaCzas={null} />);
    expect(container.textContent).toBe('Wtorek, 29 grudnia · 18:00–19:30');
    szer = 200;
    act(() => zglosZmiane());
    expect(container.textContent).toBe('Wt., 29 gru · 18:00–19:30');
  });
});
