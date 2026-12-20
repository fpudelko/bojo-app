import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Płatny mecz bez żadnej metody płatności jest dozwolony (kreator ostrzega,
// nie blokuje). Okno zapisu gościa wymagało jednak wyboru metody, a listy do
// wyboru nie pokazywało, więc „Zapisz się” zostawało wyszarzone na zawsze.
// Wyszło przy zrzutach do audytu Lovable (2026-12-20).
const strona = readFileSync(join(__dirname, '../app/wydarzenia/[id]/EventDetailClient.tsx'), 'utf8');

describe('zapis gościa na płatny mecz bez metod płatności', () => {
  it('metoda jest wymagana tylko wtedy, gdy jest z czego wybrać', () => {
    expect(strona).not.toContain('event.costGrosze > 0 && !guestPaymentMethod');
    expect(strona).toContain("event.costGrosze > 0 && event.acceptedPaymentMethods.length > 0 && !guestPaymentMethod) braki.push('sposób płatności')");
    expect(strona).toContain('(event.costGrosze > 0 && event.acceptedPaymentMethods.length > 0 && !guestPaymentMethod)');
  });
});
