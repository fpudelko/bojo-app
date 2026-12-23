import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ZasadyGry, { DOMYSLNE_ZASADY, taSamaZasada, type WartosciZasad } from '@/components/turnieje/ZasadyGry';

let ostatnie: WartosciZasad;
function Proba() {
  const [w, setW] = useState<WartosciZasad>({ ...DOMYSLNE_ZASADY, meczeOMiejsca: true });
  ostatnie = w;
  return <ZasadyGry format="grupy_puchar" liczbaDruzyn={10} wartosci={w} onChange={(z) => setW((s) => ({ ...s, ...z }))} />;
}

describe('wybór miejsc, o które się gra (230)', () => {
  it('odznaczenie, zaznaczenie z powrotem i odznaczenie wszystkich', () => {
    render(<Proba />);
    const klik = (m: number) => fireEvent.click(screen.getByRole('button', { name: new RegExp(`o ${m}\\.`) }));
    klik(7);
    expect(ostatnie.miejscaDoGry).toEqual([5, 9]);
    klik(7);
    expect(ostatnie.miejscaDoGry).toBeNull();
    klik(5); klik(7); klik(9);
    expect(ostatnie).toMatchObject({ meczeOMiejsca: false, miejscaDoGry: null });
    expect(screen.queryByText('O które miejsca gracie')).toBeNull();
  });
  it('porównanie list po treści, nie po referencji', () => {
    expect(taSamaZasada([5, 9], [5, 9])).toBe(true);
    expect(taSamaZasada([5], null)).toBe(false);
  });
});
