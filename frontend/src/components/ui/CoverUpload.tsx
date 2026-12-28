'use client';

import { useRef, useState } from 'react';
import { Camera, Crop, Loader2, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { DOPISEK_ORYGINALU, adresKadru, adresOryginalu, proporcjaZAdresu } from '@/lib/kadr';
import KadrowanieZdjecia, { type KsztaltKadru } from './KadrowanieZdjecia';

interface Props {
  currentUrl?: string;
  path: string; // e.g. 'turnieje/abc123/cover' or 'groups/def456/cover'
  onSaved: (url: string | null) => void | Promise<void>;
  /** `baner`: organizer picks the shape. `kwadrat`: group covers, which are
   *  only ever shown as small square tiles. */
  wariant: 'baner' | 'kwadrat';
  /** The page already shows the photo right above the buttons. */
  bezPodgladu?: boolean;
}

const KSZTALTY: Record<Props['wariant'], readonly KsztaltKadru[]> = {
  baner: [
    { nazwa: 'Całe zdjęcie', proporcja: null },
    { nazwa: 'Pasek', proporcja: 2.5 },
    { nazwa: 'Poziome', proporcja: 16 / 9 },
    { nazwa: 'Kwadrat', proporcja: 1 },
  ],
  kwadrat: [{ nazwa: 'Kwadrat', proporcja: 1 }],
};

/**
 * Cover preview with its buttons. File picker (or "Popraw kadr" on the existing
 * photo) → crop dialog → uploads the full photo and the crop to storage/covers
 * → calls onSaved(url of the crop).
 */
export default function CoverUpload({ currentUrl, path, onSaved, wariant, bezPodgladu }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [doKadru, setDoKadru] = useState<File | null>(null);
  const [zajete, setZajete] = useState(false);
  const [error, setError] = useState('');

  const wybierz = (file: File) => {
    if (file.size > 5 * 1024 * 1024) { setError('Maksymalny rozmiar: 5 MB'); return; }
    if (!file.type.startsWith('image/')) { setError('Tylko pliki graficzne'); return; }
    setError('');
    setDoKadru(file);
  };

  const poprawKadr = async () => {
    if (!currentUrl) return;
    setError('');
    setZajete(true);
    try {
      const odp = await fetch(adresOryginalu(currentUrl));
      if (!odp.ok) throw new Error();
      const blob = await odp.blob();
      setDoKadru(new File([blob], 'okladka', { type: blob.type }));
    } catch {
      setError('Nie udało się wczytać zdjęcia. Dodaj je jeszcze raz.');
    } finally {
      setZajete(false);
    }
  };

  const zapisz = async (kadr: Blob, proporcja: number) => {
    if (!doKadru) return;
    const covers = supabase.storage.from('covers');
    // The full photo first: a crop without its original would open a broken preview.
    const oryginal = await covers.upload(path + DOPISEK_ORYGINALU, doKadru, { upsert: true, contentType: doKadru.type });
    if (oryginal.error) throw oryginal.error;
    const wycinek = await covers.upload(path, kadr, { upsert: true, contentType: kadr.type });
    if (wycinek.error) throw wycinek.error;
    // The timestamp busts the cache: the path never changes.
    await onSaved(adresKadru(covers.getPublicUrl(path).data.publicUrl, proporcja, Date.now()));
    setDoKadru(null);
  };

  const remove = async () => {
    setError('');
    setZajete(true);
    try {
      // The row first: a failed save must not leave a link to a deleted file.
      await onSaved(null);
      await supabase.storage.from('covers').remove([path, path + DOPISEK_ORYGINALU]);
    } catch { setError('Nie udało się usunąć zdjęcia. Spróbuj ponownie.'); }
    finally { setZajete(false); }
  };

  const proporcja = currentUrl ? proporcjaZAdresu(currentUrl) : null;
  const przycisk = 'inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700';

  return (
    <div className="space-y-3">
      {currentUrl && !bezPodgladu && (
        <div
          className={`overflow-hidden rounded-xl ${wariant === 'kwadrat' ? 'h-28 w-28' : proporcja ? '' : 'h-36'}`}
          style={wariant === 'baner' && proporcja ? { aspectRatio: proporcja, width: `min(100%, calc(40vh * ${proporcja}))` } : undefined}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={currentUrl} alt="" className="h-full w-full object-cover" />
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) wybierz(f); e.target.value = ''; }}
      />
      <div className="flex flex-wrap gap-2">
        {currentUrl && (
          <button type="button" onClick={poprawKadr} disabled={zajete} className={przycisk}>
            {zajete ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crop className="h-4 w-4" />} Popraw kadr
          </button>
        )}
        <button type="button" onClick={() => inputRef.current?.click()} disabled={zajete} className={przycisk}>
          <Camera className="h-4 w-4" /> {currentUrl ? 'Zmień zdjęcie' : 'Dodaj zdjęcie'}
        </button>
        {currentUrl && (
          <button type="button" onClick={remove} disabled={zajete} aria-label="Usuń zdjęcie" title="Usuń zdjęcie" className={przycisk}>
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
      {doKadru && (
        <KadrowanieZdjecia plik={doKadru} ksztalty={KSZTALTY[wariant]} onZapisz={zapisz} onZamknij={() => setDoKadru(null)} />
      )}
    </div>
  );
}
