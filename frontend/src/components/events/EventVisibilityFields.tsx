'use client';

import { useEffect, useState } from 'react';
import { Globe, Lock } from 'lucide-react';
import ToggleRow from '@/components/ui/ToggleRow';
import { opisWidocznosciWGrupie } from '@/lib/eventFeatures';
import { kodyDostepne } from '@/lib/kodTelefonu';
import type { Visibility } from '@/types';

/**
 * Karty Publiczne/Prywatne + „Wymagaj akceptacji”. Wspólne dla kreatora
 * (`wydarzenia/nowe`) i edycji wydarzenia (dawniej edycja miała Prywatne
 * jako pierwszą kartę — ujednolicone z kolejnością kreatora).
 *
 * PODPISY SKRÓCONE 2026-09-13, ale NIE do „tylko dla zaproszonych" —
 * o taki skrót padła prośba i byłby nieprawdą. Do prywatnego meczu wchodzi
 * też każdy, kto dostanie link (`/d/<kod>`), a link jest w Bojo GŁÓWNYM
 * sposobem zapraszania: panel „Zaproś" na stronie meczu zaczyna się od
 * „Udostępnij" i „Kopiuj". Podpis, który przemilcza link, obiecuje
 * szczelność, której nie ma — a to jedyne miejsce, gdzie organizator tę
 * decyzję podejmuje. Ekipa siedzi w osobnym zdaniu pod kartami
 * (`opisWidocznosciWGrupie()`), więc tu jej nie wymieniamy drugi raz.
 */
export default function EventVisibilityFields({
  visibility, setVisibility, requireApproval, setRequireApproval, requirePhone, setRequirePhone,
  grupaNazwa, liczbaCzlonkowGrupy,
}: {
  visibility: Visibility;
  setVisibility: (v: Visibility) => void;
  requireApproval: boolean;
  setRequireApproval: (v: boolean) => void;
  /** „Wymagaj numeru telefonu” (migracja `198`). Stoi przy akceptacji, bo to
   *  ta sama rodzina decyzji: kto i na jakich warunkach wchodzi do składu. */
  requirePhone: boolean;
  setRequirePhone: (v: boolean) => void;
  /** Gdy mecz jest przypięty do grupy — dokłada zdanie o tym, kto naprawdę go
   *  zobaczy. Bez tego „Prywatne" wygląda jak obietnica, której RLS nie
   *  dotrzymuje: cała ekipa i tak widzi mecz na liście grupy. */
  grupaNazwa?: string;
  liczbaCzlonkowGrupy?: number;
}) {
  const opisGrupy = opisWidocznosciWGrupie(visibility, grupaNazwa, liczbaCzlonkowGrupy);
  // Potwierdzony numer obiecujemy tylko wtedy, gdy kody SMS naprawdę działają
  // (migracja `236`). Bez nich przełącznik wymaga samego numeru.
  const [kody, setKody] = useState(false);
  useEffect(() => {
    let anulowane = false;
    void kodyDostepne().then((v) => { if (!anulowane) setKody(v); });
    return () => { anulowane = true; };
  }, []);
  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 mb-2">Widoczność</label>
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button" onClick={() => setVisibility('public')}
          className={['flex items-start gap-2 p-3 rounded-lg border text-left transition-colors', visibility === 'public' ? 'border-primary-500 bg-primary-50' : 'border-slate-300 hover:border-slate-400'].join(' ')}
        >
          <Globe className="w-4 h-4 mt-0.5 text-slate-600 shrink-0" />
          <span>
            <span className="block text-sm font-medium text-slate-900">Publiczny</span>
            <span className="block text-xs text-slate-500">Widoczne dla wszystkich, dołączy każdy chętny</span>
          </span>
        </button>
        <button
          type="button" onClick={() => setVisibility('private')}
          className={['flex items-start gap-2 p-3 rounded-lg border text-left transition-colors', visibility === 'private' ? 'border-primary-500 bg-primary-50' : 'border-slate-300 hover:border-slate-400'].join(' ')}
        >
          <Lock className="w-4 h-4 mt-0.5 text-slate-600 shrink-0" />
          <span>
            <span className="block text-sm font-medium text-slate-900">Prywatny</span>
            <span className="block text-xs text-slate-500">Nie pojawia się na liście, wejdzie tylko ktoś z zaproszeniem lub linkiem</span>
          </span>
        </button>
      </div>

      {opisGrupy && (
        <p className="mt-2 text-xs text-slate-500">{opisGrupy}</p>
      )}

      {/* Approval + phone toggles — apply to both public and private events */}
      <div className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200 px-4">
        <ToggleRow
          label="Wymagaj akceptacji"
          desc="Każdą prośbę o dołączenie zatwierdzasz ręcznie, zanim gracz wejdzie do składu"
          checked={requireApproval}
          onChange={setRequireApproval}
        />
        <ToggleRow
          label={kody ? 'Tylko z potwierdzonym numerem telefonu' : 'Wymagaj numeru telefonu'}
          desc={kody
            ? 'Przy zapisie gracz jednorazowo potwierdza numer kodem z SMS-a. Zobaczysz ten numer przy nazwisku w składzie, więc masz z nim kontakt'
            : 'Zapisze się tylko ktoś, kto poda numer. Zobaczysz go przy nazwisku w składzie, żeby zadzwonić w sprawie meczu'}
          checked={requirePhone}
          onChange={setRequirePhone}
        />
      </div>
    </div>
  );
}
