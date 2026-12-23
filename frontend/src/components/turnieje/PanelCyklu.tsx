'use client';

// Karta admina na stronie cyklu (231): jedno miejsce zamiast tylu paneli, ile
// jest kategorii.
import { useState } from 'react';
import Button from '@/components/ui/Button';
import { useToast } from '@/lib/toast';
import { usePotwierdzenie } from '@/lib/usePotwierdzenie';
import { withCount } from '@/lib/plural';
import { czyPokazacOrganizatora } from '@/lib/organizatorTurnieju';
import { kanonicznyOrigin } from '@/lib/powrotPoLogowaniu';
import { nazwaKategorii, tekstZaproszeniaCyklu, ustawCykl, utworzZaproszenieCyklu, type ZmianaCyklu } from '@/lib/turniejCykle';
import type { Turniej, TurniejCykl } from '@/types';

interface Props {
  cykl: TurniejCykl;
  turnieje: Turniej[];
  /** Nazwa z profilu organizatora cyklu; `null`, gdy profil jej nie ma. */
  organizator: string | null;
  onZmiana: () => Promise<void>;
}

export default function PanelCyklu({ cykl, turnieje, organizator, onZmiana }: Props) {
  const { toast } = useToast();
  const { potwierdz, oknoPotwierdzenia } = usePotwierdzenie();
  const [email, setEmail] = useState('');
  const [zapisuje, setZapisuje] = useState(false);
  const [wiadomosc, setWiadomosc] = useState<string | null>(null);

  const ile = withCount(turnieje.length, 'turniej', 'turnieje', 'turniejów');
  const inni = turnieje.filter((t) => t.organizatorId !== cykl.organizatorId);
  const podpis = czyPokazacOrganizatora(organizator, cykl.organizatorWidoczny);
  const naLiscie = turnieje.filter((t) => t.widocznosc === 'publiczny').length;

  const zapisz = async (zmiana: ZmianaCyklu, komunikat: string) => {
    setZapisuje(true);
    try {
      await ustawCykl(cykl.id, zmiana);
      await onZmiana();
      toast(komunikat);
      return true;
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się zapisać', 'error');
      return false;
    } finally {
      setZapisuje(false);
    }
  };

  const ustawOrganizatora = async () => {
    const adres = email.trim();
    const wynik = await potwierdz({
      tytul: 'Ustawić organizatora?',
      konsekwencje: [
        `${adres} przejmie ${ile}: panele, zgłoszenia i powiadomienia`,
        'Dotychczasowy organizator zostanie współorganizatorem',
      ],
      potwierdzLabel: 'Ustaw organizatora',
    });
    if (wynik !== 'tak') return;
    if (await zapisz({ email: adres }, 'Organizator ustawiony')) setEmail('');
  };

  // Dla kogoś bez konta: link prowadzi przez rejestrację wprost do przejęcia.
  const przygotujLink = async () => {
    setZapisuje(true);
    try {
      const kod = await utworzZaproszenieCyklu(cykl.id);
      const tekst = tekstZaproszeniaCyklu(cykl.nazwa, `${kanonicznyOrigin(window.location.origin)}/o/${kod}`);
      setWiadomosc(tekst);
      try { await navigator.clipboard.writeText(tekst); toast('Wiadomość z linkiem skopiowana'); }
      catch { toast('Skopiuj wiadomość z pola poniżej'); }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się przygotować linku', 'error');
    } finally {
      setZapisuje(false);
    }
  };

  const pole = 'flex min-h-[44px] cursor-pointer items-start gap-3 py-2 text-sm';
  return (
    <section className="rounded-[20px] border border-slate-700 bg-slate-800 p-4" aria-label="Ustawienia admina" data-panel-cyklu>
      <h2 className="text-sm font-semibold text-slate-400">Ustawienia admina, dla wszystkich kategorii</h2>

      <p className="mt-3 text-sm text-slate-200">
        Organizator: <span className="font-semibold text-white" data-obecny-organizator>{organizator ?? 'konto bez nazwy w profilu'}</span>
      </p>
      {inni.length > 0 && (
        <p className="mt-1 text-xs text-slate-400">Ktoś inny organizuje: {inni.map(nazwaKategorii).join(', ')}.</p>
      )}
      <Button className="mt-3 w-full" onClick={() => void przygotujLink()} disabled={zapisuje}>Skopiuj link dla organizatora</Button>
      <p className="mt-1.5 text-xs text-slate-400">
        Założy konto albo się zaloguje i od razu przejmie {ile}. Link działa raz, a nowy unieważnia poprzedni.
      </p>
      {wiadomosc && (
        <textarea
          readOnly
          rows={7}
          value={wiadomosc}
          onFocus={(e) => e.target.select()}
          aria-label="Wiadomość z linkiem"
          className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-900 p-3 text-sm text-slate-200"
        />
      )}
      <p className="mt-4 text-sm text-slate-400">Ma już konto? Ustaw od razu po e-mailu.</p>
      <form
        className="mt-2 flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => { e.preventDefault(); if (email.includes('@') && !zapisuje) void ustawOrganizatora(); }}
      >
        <input
          type="email"
          inputMode="email"
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="E-mail konta w Bojo"
          aria-label="E-mail nowego organizatora"
          className="min-h-[44px] w-full min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 text-base text-white placeholder:text-slate-500"
        />
        <Button type="submit" variant="secondary" disabled={!email.includes('@') || zapisuje}>Ustaw organizatora</Button>
      </form>

      <div className="mt-3 border-t border-slate-700 pt-1">
        <label className={pole}>
          <input
            type="checkbox"
            className="mt-0.5 h-5 w-5 shrink-0 accent-primary-600"
            checked={podpis}
            disabled={zapisuje || !organizator}
            onChange={(e) => void zapisz({ organizatorWidoczny: e.target.checked }, e.target.checked ? 'Organizator jest widoczny' : 'Organizator ukryty')}
          />
          <span>
            <span className="block font-semibold text-white">Pokaż organizatora na stronie</span>
            <span className="block text-xs text-slate-400">„Organizuje {organizator ?? '…'}” tutaj i na stronie każdej kategorii.</span>
          </span>
        </label>
        <label className={pole}>
          <input
            type="checkbox"
            className="mt-0.5 h-5 w-5 shrink-0 accent-primary-600"
            checked={turnieje.length > 0 && naLiscie === turnieje.length}
            disabled={zapisuje || turnieje.length === 0}
            onChange={(e) => void zapisz({ widocznosc: e.target.checked ? 'publiczny' : 'na_link' }, e.target.checked ? 'Turniej jest na liście' : 'Turniej widać tylko z linku')}
          />
          <span>
            <span className="block font-semibold text-white">Pokaż na liście turniejów</span>
            <span className="block text-xs text-slate-400">
              {naLiscie > 0 && naLiscie < turnieje.length
                ? `Na liście: ${naLiscie} z ${turnieje.length} kategorii.`
                : naLiscie > 0 ? 'Każdy znajdzie go w zakładce Turnieje.' : 'Teraz wejdą tylko osoby z linkiem.'}
            </span>
          </span>
        </label>
      </div>
      {oknoPotwierdzenia}
    </section>
  );
}
