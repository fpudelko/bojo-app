// Moduł rezerwacji obiektów widzi wyłącznie admin (decyzja właściciela,
// 2026-12-23). Granicą danych jest RLS (supabase/test/rezerwacje-obiektow.sql);
// ten test pilnuje, żeby nikt przypadkiem nie pokazał modułu w interfejsie.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

const SRC = join(__dirname, '..');
const czytaj = (p: string) => readFileSync(join(SRC, p), 'utf8');

describe('rezerwacje obiektów tylko dla admina', () => {
  it.each(['app/admin/rezerwacje', 'app/admin/[fieldId]', 'app/obiekt', 'app/rezerwacje', 'app/boisko/[id]/rezerwuj'])('%s stoi za bramką', (trasa) => {
    expect(czytaj(`${trasa}/layout.tsx`)).toContain('<TylkoAdmin>{children}</TylkoAdmin>');
  });

  it('do panelu prowadzą tylko linki z miejsc dla admina', () => {
    const pliki = (readdirSync(SRC, { recursive: true }) as string[]).filter((p) => /\.tsx?$/.test(p) && !p.startsWith('__tests__'));
    const zLinkiem = pliki.filter((p) => czytaj(p).includes('/admin/rezerwacje'))
      .filter((p) => !p.startsWith('app/admin/rezerwacje') && !p.startsWith('components/rezerwacje'));
    expect(zLinkiem).toEqual(['lib/adminLinks.ts']);
  });

  it('wolnych terminów strona obiektu szuka tylko adminowi', () => {
    const t = czytaj('app/boisko/[id]/VenueDetailClient.tsx');
    expect(t).toContain('if (!isAdmin || !idObiektu) return;');
    expect(t).toContain('{isAdmin && rezerwacjeBojo && (');
  });

  it('strona obiektu pokazuje rezerwację przez Bojo tylko adminowi', () => {
    const wiersze = czytaj('app/boisko/[id]/VenueDetailClient.tsx').split('\n').filter((w) => w.includes("bookingType === 'internal' &&"));
    expect(wiersze.length).toBeGreaterThan(0);
    for (const w of wiersze) expect(w).toContain('isAdmin &&');
  });
});
