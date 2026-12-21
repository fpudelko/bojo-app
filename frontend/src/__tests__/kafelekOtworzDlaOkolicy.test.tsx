import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import KafelekOtworzDlaOkolicy from '@/components/events/KafelekOtworzDlaOkolicy';

// Lovable review 2026-12-21 (4.1): the tile asked "Brakuje ludzi?" without
// saying how many, so the organiser had to count the squad to judge it.

afterEach(cleanup);

describe('KafelekOtworzDlaOkolicy', () => {
  it('mówi, ilu brakuje', () => {
    render(<KafelekOtworzDlaOkolicy onOtworz={() => {}} brakuje={11} />);
    expect(screen.getByText('Brakuje 11 osób?')).toBeTruthy();
  });

  it('odmienia liczbę pojedynczą', () => {
    render(<KafelekOtworzDlaOkolicy onOtworz={() => {}} brakuje={1} />);
    expect(screen.getByText('Brakuje 1 osoby?')).toBeTruthy();
  });

  it('bez liczby zostaje ogólne pytanie', () => {
    render(<KafelekOtworzDlaOkolicy onOtworz={() => {}} />);
    expect(screen.getByText('Brakuje ludzi?')).toBeTruthy();
  });
});
