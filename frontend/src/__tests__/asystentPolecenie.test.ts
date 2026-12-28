import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { kalendarz, polecenieSystemowe, wiedzaZKontekstu } from '@/app/api/asystent/_polecenie';
import { LINKI_ASYSTENTA } from '@/lib/asystent/mecz';

describe('wiedza asystenta', () => {
  it('bierze opis dla ludzi, a zostawia część dla programistów', async () => {
    const p = await polecenieSystemowe();
    expect(p).toContain('## Turnieje');
    expect(p).toContain('## Zapisy, pojemność, rezerwa');
    expect(p).not.toContain('## Architektura');
    expect(p).not.toContain('## Ostatnie zmiany');
    expect(p).not.toContain('**Mechanika.**');
    // A stable prefix is what makes prompt caching work.
    expect(await polecenieSystemowe()).toBe(p);
    expect(p).not.toMatch(/Kalendarz:\n/);
  });
  it('zdejmuje odnośniki do plików repo', () => {
    expect(wiedzaZKontekstu('# T\n\n## A\n\npatrz [opis](./funkcje.md#x).\n\n**Mechanika.** tabela x'))
      .toBe('## A\n\npatrz opis.');
  });
});

it('kalendarz podaje dzień tygodnia do każdej daty, także przez przełom roku', () => {
  const k = kalendarz({ data: '2026-12-28', godzina: '09:05' }, 5);
  expect(k).toContain('Teraz w Polsce: 2026-12-28 09:05');
  expect(k).toContain('2026-12-28 poniedziałek (dziś)');
  expect(k).toContain('2026-12-29 wtorek (jutro)');
  expect(k).toContain('2027-01-01 piątek');
});

it('każdy ekran, na który asystent może wskazać, istnieje', () => {
  for (const { href } of Object.values(LINKI_ASYSTENTA)) {
    const sciezka = href.split('?')[0];
    expect(existsSync(path.join(process.cwd(), 'src/app', sciezka, 'page.tsx')), href).toBe(true);
  }
});
