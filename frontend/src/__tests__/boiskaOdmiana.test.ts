import { describe, it, expect } from 'vitest';
import { wstepHubuSportu, wstepHubuWojewodztwa, wstepHubuSportuMiasta } from '@/content/boiska';

// E3 (audyt Lovable 2026-12): mała miejscowość dawała „jest 1 obiektów”.
describe('huby katalogu: liczba obiektów z odmianą', () => {
  it('1 obiekt, 3 obiekty, 12 obiektów, 22 obiekty', () => {
    expect(wstepHubuSportuMiasta(1, 'piłki nożnej', 'Kórnik')).toContain('jest 1 obiekt do piłki nożnej');
    expect(wstepHubuSportuMiasta(3, 'piłki nożnej', 'Kórnik')).toContain('są 3 obiekty do piłki nożnej');
    expect(wstepHubuSportu(12, 'piłki nożnej')).toContain('jest 12 obiektów do piłki nożnej');
    expect(wstepHubuSportu(22, 'piłki nożnej')).toContain('są 22 obiekty do piłki nożnej');
  });

  it('województwo: przymiotnik też się odmienia', () => {
    expect(wstepHubuWojewodztwa(1, 'lubuskie')).toContain('jest 1 obiekt sportowy w województwie');
    expect(wstepHubuWojewodztwa(4, 'lubuskie')).toContain('są 4 obiekty sportowe w województwie');
    expect(wstepHubuWojewodztwa(1235, 'lubuskie')).toContain('jest 1235 obiektów sportowych');
    expect(wstepHubuWojewodztwa(1234, 'lubuskie')).toContain('są 1234 obiekty sportowe');
  });
});

describe('wstęp hubu sportu: przypadek po „do” (przegląd 2026-12-18)', () => {
  it('„obiektów do piłki nożnej”, nie „do gry w piłki nożnej”', () => {
    expect(wstepHubuSportu(17797, 'piłki nożnej')).toContain('17\u00a0797 obiektów do piłki nożnej:');
    expect(wstepHubuSportu(17797, 'piłki nożnej')).not.toContain('do gry w');
    expect(wstepHubuSportuMiasta(12, 'koszykówki', 'Poznań')).toContain('obiektów do koszykówki w miejscowości Poznań');
  });
});
