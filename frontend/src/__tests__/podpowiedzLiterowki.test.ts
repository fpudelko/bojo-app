import { describe, it, expect } from 'vitest';
import { podpowiedzLiterowki } from '@/lib/searchText';

describe('podpowiedź przy literówce w wyszukiwaniu (audyt Lovable F5)', () => {
  const miejsca = ['Poznań', 'Orlik Malta', 'Rataje', 'Swarzędz'];

  it('„Poznna” → Poznań, z polską literą jak w danych', () => {
    expect(podpowiedzLiterowki('Poznna', miejsca)).toBe('Poznań');
    expect(podpowiedzLiterowki('poznan', ['Poznań'])).toBeNull(); // to nie literówka, to trafienie
  });

  it('dopasowuje pojedyncze słowo nazwy obiektu', () => {
    expect(podpowiedzLiterowki('malat', miejsca)).toBe('Malta');
  });

  it('krótkie i dalekie zapytania nie dostają podpowiedzi', () => {
    expect(podpowiedzLiterowki('Poz', miejsca)).toBeNull();
    expect(podpowiedzLiterowki('Gdańsk', miejsca)).toBeNull();
  });
});
