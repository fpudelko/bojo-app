import { describe, it, expect } from 'vitest';
import { wstepHubuSportu, wstepHubuWojewodztwa, wstepHubuSportuMiasta } from '@/content/boiska';

// E3 (audyt Lovable 2026-12): mała miejscowość dawała „jest 1 obiektów”.
describe('huby katalogu: liczba obiektów z odmianą', () => {
  it('1 obiekt, 3 obiekty, 12 obiektów, 22 obiekty', () => {
    expect(wstepHubuSportuMiasta(1, 'piłki nożnej', 'Kórnik')).toContain('jest 1 obiekt do gry');
    expect(wstepHubuSportuMiasta(3, 'piłki nożnej', 'Kórnik')).toContain('są 3 obiekty do gry');
    expect(wstepHubuSportu(12, 'piłki nożnej')).toContain('jest 12 obiektów do gry');
    expect(wstepHubuSportu(22, 'piłki nożnej')).toContain('są 22 obiekty do gry');
  });

  it('województwo: przymiotnik też się odmienia', () => {
    expect(wstepHubuWojewodztwa(1, 'lubuskie')).toContain('jest 1 obiekt sportowy w województwie');
    expect(wstepHubuWojewodztwa(4, 'lubuskie')).toContain('są 4 obiekty sportowe w województwie');
    expect(wstepHubuWojewodztwa(1235, 'lubuskie')).toContain('jest 1235 obiektów sportowych');
    expect(wstepHubuWojewodztwa(1234, 'lubuskie')).toContain('są 1234 obiekty sportowe');
  });
});
