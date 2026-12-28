// The assistant only gives WORDS; the venue comes from our catalogue and is
// confirmed by a person. An ad says "orlik na Kórnickiej", while the catalogue
// search wants every word to match, so we loosen the phrase step by step.
import type { Field } from '@/types';
import { searchExplorerFields } from '@/lib/api';
import { foldText } from '@/lib/searchText';

export const MAKS_TRAFIEN = 4;

/** Words that describe a kind of place and rarely stand in the address. */
const OGOLNE = new Set([
  'orlik', 'orliku', 'boisko', 'boisku', 'boiska', 'hala', 'hali', 'szkola', 'szkole', 'stadion', 'obiekt',
  'na', 'w', 'we', 'przy', 'ul', 'ul.', 'ulica', 'ulicy', 'al', 'al.', 'os', 'os.', 'osiedle', 'sala', 'sportowa', 'kolo',
]);

/** Phrases to try in order, from the most exact one. */
export function wariantySzukania(fraza: string): string[] {
  const slowa = fraza.replace(/[,;()]/g, ' ').split(/\s+/).filter(Boolean);
  const bezOgolnych = slowa.filter((s) => !OGOLNE.has(foldText(s)));
  // "Kórnickiej" and "Kórnicka" share a stem: cut the ending of longer words.
  const rdzenie = bezOgolnych.map((s) => (s.length > 6 && !/\d/.test(s) ? s.slice(0, -3) : s));
  return Array.from(new Set([slowa, bezOgolnych, rdzenie].map((s) => s.join(' ')).filter((s) => s.length >= 3)));
}

export async function szukajBoiska(fraza: string, sport?: string): Promise<Field[]> {
  for (const wariant of wariantySzukania(fraza)) {
    const trafienia = await searchExplorerFields(wariant);
    if (!trafienia.length) continue;
    const zSportem = sport ? trafienia.filter((f) => f.sport?.includes(sport)) : trafienia;
    return (zSportem.length ? zSportem : trafienia).slice(0, MAKS_TRAFIEN);
  }
  return [];
}
