import { describe, it, expect } from 'vitest';
import { podpowiedzNazwyMeczu } from '@/lib/podpowiedzNazwyMeczu';

describe('podpowiedź nazwy meczu (audyt Lovable C5)', () => {
  it('dzień tygodnia odmieniony do rodzaju sportu, miejsce po kropce', () => {
    // 2026-12-19 to sobota.
    expect(podpowiedzNazwyMeczu('piłka nożna', '2026-12-19', 'Orlik Rataje')).toBe('Sobotnia piłka · Orlik Rataje');
    expect(podpowiedzNazwyMeczu('futsal', '2026-12-19', 'Hala Arena')).toBe('Sobotni futsal · Hala Arena');
    expect(podpowiedzNazwyMeczu('koszykówka', '2026-12-20', null)).toBe('Niedzielna koszykówka');
  });

  it('z adresu bierze tylko pierwszą część, przed przecinkiem', () => {
    expect(podpowiedzNazwyMeczu('siatkówka', '2026-12-16', 'Orlik Malta, Baraniaka 1, Poznań'))
      .toBe('Środowa siatkówka · Orlik Malta');
  });

  it('bez daty nie podpowiada nic; nieznany sport to „gra”', () => {
    expect(podpowiedzNazwyMeczu('piłka nożna', '', 'Orlik')).toBeNull();
    expect(podpowiedzNazwyMeczu('inne', '2026-12-18', '')).toBe('Piątkowa gra');
  });

  it('nie przekracza limitu tytułu (80 znaków)', () => {
    const w = podpowiedzNazwyMeczu('piłka nożna', '2026-12-19', 'X'.repeat(90));
    expect(w).toBe('Sobotnia piłka');
  });
});
