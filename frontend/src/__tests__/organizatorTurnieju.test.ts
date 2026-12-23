import { describe, expect, it } from 'vitest';
import { czyPokazacOrganizatora, czyUkrycOrganizatora } from '@/lib/organizatorTurnieju';

describe('czyUkrycOrganizatora', () => {
  it('hides the owner standing in for an organizer not in Bojo yet', () => {
    expect(czyUkrycOrganizatora('Franciszek Pudełko')).toBe(true);
    expect(czyUkrycOrganizatora('FRANEK PUDELKO')).toBe(true);
    expect(czyUkrycOrganizatora('Pudełko')).toBe(true);
  });
  it('shows a real organizer', () => {
    expect(czyUkrycOrganizatora('Jan Kowalski')).toBe(false);
    expect(czyUkrycOrganizatora('Pudełkowski Adam')).toBe(false);
  });
  it('hides a missing name', () => {
    expect(czyUkrycOrganizatora(null)).toBe(true);
    expect(czyUkrycOrganizatora('')).toBe(true);
  });
});

describe('czyPokazacOrganizatora', () => {
  it('wybór admina wygrywa z regułą, bez nazwy nie ma czego pokazać', () => {
    expect(czyPokazacOrganizatora('Jan Pudełko')).toBe(false);
    expect(czyPokazacOrganizatora('Jan Pudełko', true)).toBe(true);
    expect(czyPokazacOrganizatora('Anna Nowak')).toBe(true);
    expect(czyPokazacOrganizatora('Anna Nowak', false)).toBe(false);
    expect(czyPokazacOrganizatora(null, true)).toBe(false);
  });
});
