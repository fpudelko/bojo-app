'use client';

import { plural } from '@/lib/plural';
import { useRef, useState, useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { User, Bell, Camera, MapPin, ChevronDown, Check, LogOut, Phone, AlertTriangle, Building2, ChevronRight, MessageSquareWarning, Trophy, History } from 'lucide-react';
import Header from '@/components/layout/Header';
import Button from '@/components/ui/Button';
import { useAuth, displayName, avatarUrl } from '@/lib/auth';
import { SHOW_TURNIEJE } from '@/lib/features';
import { useMamTurnieje } from '@/lib/useMamTurnieje';
import { isPelneImie } from '@/lib/profileName';
import { useAdmin } from '@/lib/admin';
import { supabase } from '@/lib/supabase';
import { hasManagedVenue } from '@/lib/api';
import { ADMIN_LINKS } from '@/lib/adminLinks';
import { validatePhone, normalizePhone } from '@/lib/validation';
import { mojTelefon, zapiszMojTelefon } from '@/lib/telefon';
import PowiadomieniaPush from '@/components/PowiadomieniaPush';
import { odepnijApple } from '@/lib/apple';
import ZablokowaneOsoby from '@/components/moderacja/ZablokowaneOsoby';
import UstawieniaMaili from '@/components/UstawieniaMaili';
import MojeAlerty from '@/components/profil/MojeAlerty';
import TytulEkranu from '@/components/layout/TytulEkranu';
import EkranLadowania from '@/components/ui/EkranLadowania';
import { czytajPamiec, zapiszPamiec, uidZSesji, usePrzedMalowaniem } from '@/lib/pamiecEkranu';
import { getPlayerStats } from '@/lib/players';
import type { PlayerAggregateStats } from '@/types';

function WierszUstawien({ id, Ikona, tytul, wartosc, otwarteZKotwicy = false, children }: {
  id?: string;
  Ikona: typeof Bell;
  tytul: string;
  wartosc?: string;
  otwarteZKotwicy?: boolean;
  children: ReactNode;
}) {
  const [otwarte, setOtwarte] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!otwarteZKotwicy || !id || window.location.hash !== `#${id}`) return;
    setOtwarte(true);
    // The profile renders after the session loads, so the browser's own jump
    // to the anchor has nothing to land on yet.
    ref.current?.scrollIntoView?.();
  }, [id, otwarteZKotwicy]);
  return (
    <div ref={ref} id={id} className="scroll-mt-20">
      <button
        type="button"
        onClick={() => setOtwarte((o) => !o)}
        aria-expanded={otwarte}
        className="flex min-h-[56px] w-full items-center gap-3.5 text-left hover:bg-white/5"
      >
        <Ikona className="h-5 w-5 shrink-0 text-slate-400" />
        <span className="flex-1 text-[15px] text-white">{tytul}</span>
        {wartosc && <span className="max-w-[45%] truncate text-sm text-slate-400">{wartosc}</span>}
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${otwarte ? 'rotate-180' : ''}`} />
      </button>
      {otwarte && <div className="pb-4">{children}</div>}
    </div>
  );
}

function inicjaly(imie: string) {
  const s = imie.trim().split(/\s+/).filter(Boolean);
  return ((s[0]?.[0] ?? '?') + (s[1]?.[0] ?? '')).toUpperCase();
}

export default function ProfilePage() {
  const [awatarPadl, setAwatarPadl] = useState(false);
  const router = useRouter();
  const { user, loading, signOut, updateDisplayName, uploadAvatar } = useAuth();
  const mamTurnieje = useMamTurnieje();
  const isAdmin = useAdmin();
  // Guard against the server/client theme mismatch on first paint — same
  // pattern as components/layout/Header.tsx.
  // ONE LOADING SCREEN (2026-12-07, owner: "nie 0, a potem że jednak jest").
  // The stat tiles used to show "·" and the "Moje obiekty" row used to pop in
  // after the screen was drawn; both are waited for now (`undefined` = still
  // loading, `null` = failed, tiles then keep "·"). The last answer is kept in
  // `lib/pamiecEkranu.ts`, so coming back to the tab does not wait.
  const uid = user?.id ?? (loading ? uidZSesji() : null);
  const [hasVenue, setHasVenue] = useState<boolean | undefined>(undefined);
  const [statystyki, setStatystyki] = useState<PlayerAggregateStats | null | undefined>(undefined);
  usePrzedMalowaniem(() => {
    if (!uid) return;
    const st = czytajPamiec<PlayerAggregateStats>(`profil-statystyki:${uid}`);
    if (st) setStatystyki(st);
    const obiekt = czytajPamiec<boolean>(`profil-obiekt:${uid}`);
    if (obiekt !== undefined) setHasVenue(obiekt);
  }, [uid]);
  useEffect(() => {
    if (!user) return;
    let aktualne = true;
    getPlayerStats(user.id)
      .then((st) => { if (!aktualne) return; setStatystyki(st); zapiszPamiec(`profil-statystyki:${user.id}`, st); })
      .catch(() => { if (aktualne) setStatystyki((p) => p ?? null); });
    return () => { aktualne = false; };
  }, [user]);
  const [name, setName] = useState('');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Phone state
  const [phone, setPhone] = useState('');
  const [phoneConsent, setPhoneConsent] = useState(false);
  const [phoneEditMode, setPhoneEditMode] = useState(false);
  const [phoneSaving, setPhoneSaving] = useState(false);
  const [phoneSaved, setPhoneSaved] = useState(false);
  const [phoneError, setPhoneError] = useState<string | null>(null);

  // Delete account
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Load phone from profile. Through an RPC, not `from('profiles')`: since
  // migration `198` the phone column is not readable via the API at all
  // (before that, anyone could fetch every user's number).
  useEffect(() => {
    if (!user) return;
    mojTelefon()
      .then((t) => {
        setPhone(t.phone ?? '');
        setPhoneConsent(t.phoneConsent);
      })
      .catch((e) => console.warn('[profil] moj_telefon', e));
  }, [user]);

  // "Moje obiekty" — przeniesione tu z nagłówka (patrz Header.tsx), bo
  // hamburger na mobile stracił wszystkie opcje zalogowanego.
  useEffect(() => {
    if (!user) { setHasVenue(false); return; }
    let aktualne = true;
    hasManagedVenue(user.id)
      .then((v) => { if (!aktualne) return; setHasVenue(v); zapiszPamiec(`profil-obiekt:${user.id}`, v); })
      .catch(() => { if (aktualne) setHasVenue((p) => p ?? false); });
    return () => { aktualne = false; };
  }, [user]);

  if (loading || (user && (statystyki === undefined || hasVenue === undefined))) {
    return (
      <div className="min-h-screen flex flex-col bg-canvas">
        <Header />
        <EkranLadowania />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 flex items-center justify-center px-4">
          <div className="text-center max-w-sm">
            <User className="w-10 h-10 mx-auto mb-4 text-slate-300" />
            <h1 className="text-xl font-bold text-slate-900">Zaloguj się</h1>
            <p className="text-slate-500 text-sm mt-2 mb-6">Potrzebujesz konta, aby zobaczyć swój profil.</p>
            <Button onClick={() => { window.location.href = `/logowanie?next=${encodeURIComponent(window.location.pathname)}`; }}>Zaloguj się</Button>
          </div>
        </main>
      </div>
    );
  }

  const currentName = displayName(user);
  const currentAvatarUrl = avatarUrl(user);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setAvatarError('Plik jest za duży. Maksymalny rozmiar to 5 MB.');
      e.target.value = '';
      return;
    }
    setAvatarUploading(true);
    setAvatarError(null);
    try { await uploadAvatar(file); }
    catch (err) { setAvatarError(err instanceof Error ? err.message : 'Nie udało się przesłać zdjęcia.'); }
    finally { setAvatarUploading(false); e.target.value = ''; }
  };

  const handleStartEdit = () => { setName(currentName); setEditing(true); setSaved(false); setError(null); };

  const handleSave = async () => {
    const trimmed = name.trim();
    // Ta sama reguła, której pilnuje baner „Uzupełnij imię i nazwisko"
    // i rejestracja e-mailem. Wcześniej pole przyjmowało cokolwiek niepustego,
    // więc dało się zapisać „Franek", baner dalej wisiał, a nic nie mówiło,
    // czego właściwie brakuje.
    if (!trimmed) { setError('Podaj imię i nazwisko.'); return; }
    if (!isPelneImie(trimmed)) {
      setError('Podaj imię i nazwisko, nazwisko może być samym inicjałem, np. „Krzysiek W”.');
      return;
    }
    if (trimmed === currentName) { setEditing(false); return; }
    setSaving(true);
    setError(null);
    try {
      await updateDisplayName(trimmed);
      setEditing(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (e) { setError(e instanceof Error ? e.message : 'Nie udało się zapisać'); }
    finally { setSaving(false); }
  };

  const handleSavePhone = async () => {
    setPhoneError(null);
    const trimmed = phone.trim();
    if (trimmed && !validatePhone(trimmed)) {
      setPhoneError('Podaj numer w formacie 9-cyfrowym lub +48XXXXXXXXX.');
      return;
    }
    if (trimmed && !phoneConsent) {
      setPhoneError('Zaznacz zgodę na kontakt SMS, aby zapisać numer.');
      return;
    }
    setPhoneSaving(true);
    try {
      const normalized = trimmed ? normalizePhone(trimmed) : null;
      await zapiszMojTelefon(normalized, trimmed ? phoneConsent : false);
      if (normalized) setPhone(normalized);
      setPhoneEditMode(false);
      setPhoneSaved(true);
      setTimeout(() => setPhoneSaved(false), 3000);
    } catch (e) { setPhoneError(e instanceof Error ? e.message : 'Błąd zapisu'); }
    finally { setPhoneSaving(false); }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      // The photo first: once the account is gone nobody may remove it.
      if (user) await supabase.storage.from('avatars').remove([`${user.id}/avatar`]);
      await odepnijApple();
      const { error } = await supabase.rpc('delete_account');
      if (error) throw error;
      await signOut();
      router.push('/');
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Błąd usuwania konta. Spróbuj ponownie.');
      setDeleting(false);
      setDeleteConfirm(false);
    }
  };

  const inputCls =
    'w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Header />
      <main className="flex-1 max-w-lg mx-auto w-full px-4 py-8 space-y-4">
        <TytulEkranu tytul="Profil" className="-mt-6" />

        {/* Identity: direction A (2026-12-04): avatar, name and e-mail in one
            row, "Edytuj" opens the name editor in place. Tapping the avatar
            changes the photo. */}
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={avatarUploading}
              aria-label="Zmień zdjęcie"
              className="relative shrink-0 rounded-full disabled:opacity-50"
            >
              {currentAvatarUrl && !awatarPadl ? (
                // A dead link (expired Google photo) showed its alt text
                // „Awata.” cut in half; initials instead (2026-12-07).
                <img src={currentAvatarUrl} alt="" onError={() => setAwatarPadl(true)} className="h-[72px] w-[72px] rounded-full object-cover" />
              ) : (
                <span className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-primary-700 font-display text-2xl font-extrabold text-white">
                  {inicjaly(currentName)}
                </span>
              )}
              <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-slate-950 bg-slate-700 text-white">
                <Camera className="h-3 w-3" />
              </span>
            </button>
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
            <div className="min-w-0 flex-1">
              {/* Two lines instead of "Michał Kamiń…" next to the photo and "Edytuj" (review 2026-12-20). */}
              <p className="line-clamp-2 break-words font-display text-2xl font-extrabold leading-tight tracking-[-0.02em] text-white">{currentName}</p>
              <p className="truncate text-sm text-slate-400">{user.email}</p>
              {saved && <span className="mt-0.5 flex items-center gap-1 text-xs text-primary-300"><Check className="h-3 w-3" /> Zapisano</span>}
              {avatarUploading && <span className="text-xs text-slate-400">Przesyłanie zdjęcia…</span>}
            </div>
            {!editing && (
              <button onClick={handleStartEdit} className="shrink-0 rounded-xl border border-slate-600 px-3.5 py-1.5 text-sm font-bold text-slate-100 hover:border-accent-500 hover:text-accent-500">Edytuj</button>
            )}
          </div>
          {avatarError && <p className="text-xs text-red-400">{avatarError}</p>}
          {editing && (
            <div className="space-y-2 rounded-[20px] border border-slate-700 bg-slate-800 p-4">
              <label className="block text-xs font-bold uppercase tracking-[0.1em] text-slate-400">Imię i nazwisko</label>
              <input
                type="text" value={name} onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSave()}
                placeholder="np. Jan Kowalski" className={inputCls} maxLength={40} autoFocus
              />
              <p className="text-xs text-slate-400">
                Pod tą nazwą widzą Cię gracze na stronie meczu, dlatego prosimy o imię
                i nazwisko, nie pseudonim.
              </p>
              {error && <p className="text-sm text-red-400">{error}</p>}
              <div className="flex gap-2">
                <Button onClick={handleSave} isLoading={saving} className="flex-1">Zapisz</Button>
                <Button onClick={() => { setEditing(false); setError(null); }} variant="outline" className="flex-1" disabled={saving}>Anuluj</Button>
              </div>
            </div>
          )}
        </div>

        {/* Stats tiles from the mockup; the full history lives on /gracz/[id]. */}
        <div className="grid grid-cols-3 gap-2.5">
          {[
            // Review 2026-12-20: "0 gole" (fixed form); the word follows the number.
            [statystyki ? String(statystyki.matchesPlayed) : '·', statystyki ? plural(statystyki.matchesPlayed, 'mecz', 'mecze', 'meczów') : 'meczów'],
            [statystyki ? String(statystyki.goalsTotal) : '·', statystyki ? plural(statystyki.goalsTotal, 'gol', 'gole', 'goli') : 'goli'],
            [statystyki ? (statystyki.eventsJoined > 0 ? `${Math.round(((statystyki.eventsJoined - statystyki.noShows) / statystyki.eventsJoined) * 100)}%` : '–') : '·', 'obecności'],
          ].map(([liczba, podpis]) => (
            <div key={podpis} className="rounded-[18px] border border-slate-700 bg-slate-800 px-2 py-4 text-center">
              <div className="font-display text-[32px] font-extrabold leading-none tracking-[-0.03em] text-accent-500 tabular-nums">{liczba}</div>
              <div className="mt-1.5 text-xs text-slate-400">{podpis}</div>
            </div>
          ))}
        </div>
        <Link href={`/gracz/${user.id}`} className="block py-1 text-center text-sm font-bold text-white hover:text-primary-300">
          Zobacz, jak widzą Cię inni →
        </Link>

        <div>
          <p className="mb-1 text-xs font-bold uppercase tracking-[0.1em] text-slate-400">Aktywność</p>
          <div className="divide-y divide-[#12392577]">
            {/* History moved here from a tab of "Moje mecze" (2026-12-05). */}
            <Link href="/profil/historia" className="flex min-h-[56px] items-center gap-3.5 hover:bg-white/5">
              <History className="h-5 w-5 shrink-0 text-slate-400" />
              <span className="flex-1 text-[15px] text-white">Historia meczów</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
            </Link>
              {isAdmin && hasVenue && (
                <Link href="/obiekt" className="flex min-h-[56px] items-center gap-3.5 hover:bg-white/5">
                  <Building2 className="h-5 w-5 shrink-0 text-slate-400" />
                  <span className="flex-1 text-[15px] text-white">Moje obiekty</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                </Link>
              )}
              {(SHOW_TURNIEJE || mamTurnieje) && (
                <Link href="/turnieje" className="flex min-h-[56px] items-center gap-3.5 hover:bg-white/5">
                  <Trophy className="h-5 w-5 shrink-0 text-slate-400" />
                  <span className="flex-1 text-[15px] text-white">Turnieje</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                </Link>
              )}
          </div>
        </div>

        <p className="pt-2 text-xs font-bold uppercase tracking-[0.1em] text-slate-400">Ustawienia</p>

        {/* Settings as one list of rows (direction A, 2026-12-04). Each row
            unfolds in place, so every option from the old cards stays here;
            nothing moved to a sub-page. */}
        <div className="divide-y divide-[#12392577] border-y border-[#12392577]">
          {/* `id` is the target of the bell panel link (`/profil#powiadomienia`):
              the row opens by itself and `scroll-mt` keeps it clear of the header. */}
          <WierszUstawien id="powiadomienia" Ikona={Bell} tytul="Powiadomienia" wartosc="Telefon i mail" otwarteZKotwicy>
            <div className="space-y-4">
              <PowiadomieniaPush />
              {/* E-mail separately and WITHOUT the browser-permission condition. */}
              <UstawieniaMaili />
            </div>
          </WierszUstawien>
          {/* New-match alerts: the only settings home for them (migration 149
              made alerts open-ended, so they must be switchable off here). */}
          <WierszUstawien id="alerty" Ikona={MapPin} tytul="Alerty o nowych meczach" otwarteZKotwicy>
            <MojeAlerty />
          </WierszUstawien>
          <WierszUstawien Ikona={Phone} tytul="Numer telefonu" wartosc={phone || 'Nie podano'}>
            <div className="space-y-3 rounded-[16px] border border-slate-700 bg-slate-800 p-4">
          {!phoneEditMode ? (
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-600">
                {phone || <span className="text-slate-400 italic">Nie podano</span>}
                {phoneSaved && <span className="ml-2 text-xs text-green-600"><Check className="inline w-3 h-3" /> Zapisano</span>}
              </p>
              <button
                onClick={() => setPhoneEditMode(true)}
                className="text-xs text-primary-600 hover:text-primary-700 font-medium"
              >
                {phone ? 'Zmień' : 'Dodaj'}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => { setPhone(e.target.value); setPhoneError(null); }}
                  placeholder="np. 501234567 lub +48501234567"
                  className={inputCls}
                  maxLength={13}
                />
                {phoneError && <p className="text-xs text-red-500 mt-1">{phoneError}</p>}
              </div>

              {/* Consent checkbox — unchecked by default */}
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={phoneConsent}
                  onChange={(e) => setPhoneConsent(e.target.checked)}
                  className="mt-0.5 shrink-0 accent-primary-600"
                />
                <span className="text-xs text-slate-600 leading-relaxed">
                  Wyrażam zgodę na kontakt SMS w sprawach wydarzeń, w których uczestniczę
                  lub które organizuję. Zgoda jest dobrowolna i można ją cofnąć w dowolnym
                  momencie usuwając numer z profilu.
                </span>
              </label>

              <div className="flex gap-2">
                <Button onClick={handleSavePhone} isLoading={phoneSaving} className="flex-1" size="sm">Zapisz</Button>
                <Button onClick={() => { setPhoneEditMode(false); setPhoneError(null); }} variant="outline" className="flex-1" size="sm">Anuluj</Button>
              </div>
            </div>
          )}
            </div>
          </WierszUstawien>
          <ZablokowaneOsoby />
          {/* Help lives HERE as well: the footer is missing on the screens where
              things actually break (match page, moje gry, map). */}
          <Link href="/zglos-blad" className="flex min-h-[56px] items-center gap-3.5 hover:bg-white/5">
            <MessageSquareWarning className="h-5 w-5 shrink-0 text-slate-400" />
            <span className="flex-1 text-[15px] text-white">Zgłoś błąd</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
          </Link>
          <button onClick={() => signOut()} className="flex min-h-[56px] w-full items-center gap-3.5 text-left hover:bg-white/5">
            <LogOut className="h-5 w-5 shrink-0 text-slate-400" />
            <span className="flex-1 text-[15px] text-white">Wyloguj się</span>
          </button>
        </div>

        {/* Panel administratora — przeniesione z Header.tsx (mobile straciło
            hamburger; desktop nadal ma osobne menu z zębatką w Header.tsx) */}
        {isAdmin && (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 divide-y divide-slate-100 overflow-hidden">
            <div className="px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Panel administratora</p>
            </div>
            {ADMIN_LINKS.map(({ href, label, Icon }) => (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-3 px-4 py-3.5 hover:bg-slate-50 transition-colors"
              >
                <Icon className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="flex-1 text-sm font-medium text-slate-700">{label}</span>
                <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
              </Link>
            ))}
          </div>
        )}

        {/* Usuwanie konta — celowo dyskretne, ten sam wzorzec co na stronie
            grupy (`GroupDetailClient`). Czerwona ramka z nagłówkiem „Strefa
            niebezpieczna" na stałe w widoku czytała się jak zaproszenie:
            największy kontrast na całej stronie miała akcja, której nikt nie
            szuka przypadkiem. Kto chce usunąć konto, rozwinie; reszta nie musi
            tego oglądać przy każdej wizycie w profilu. */}
        {/* 2026-12-08 (owner): quieter still. Small grey text, no red, no
            icon, well below everything else: a rare action that nobody
            should be drawn to. */}
        <div className="pb-2 pt-12">
          {!deleteConfirm ? (
            <div className="flex justify-center">
              <button
                onClick={() => setDeleteConfirm(true)}
                className="px-3 py-2 text-xs text-slate-500 underline-offset-2 transition-colors hover:text-slate-300 hover:underline"
              >
                Usuń konto
              </button>
            </div>
          ) : (
            /* Po rozwinięciu skutki są opisane WPROST, zanim pojawi się
               przycisk potwierdzenia — dyskretne wejście nie może znaczyć
               „łatwiej zrobić to nieświadomie". */
            <div className="rounded-2xl border border-red-100 bg-white p-5 dark:border-red-900/40 dark:bg-slate-800">
              <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold text-red-700">
                <AlertTriangle className="h-4 w-4" /> Usunięcie konta
              </h2>
              <p className="mb-2 text-xs leading-relaxed text-slate-500">
                Tej operacji nie da się cofnąć. Twoje dane osobowe zostaną zanonimizowane
                lub usunięte zgodnie z{' '}
                <a href="/prywatnosc" className="text-primary-600 hover:underline">Polityką prywatności</a>.
                Twoje zapisy na mecze zostaną podpisane „Usunięty użytkownik".
              </p>
              {/* K1 (audyt Lovable): `delete_account()` kasuje konto z auth.users,
                  a `events.organizer_id` ma ON DELETE CASCADE (migracja 002),
                  więc mecze organizatora znikają razem ze składem. Wcześniej
                  tekst obiecywał, że „pozostaną widoczne", co dotyczyło
                  wyłącznie zapisów, nie organizowanych meczów. */}
              <p className="mb-4 text-xs leading-relaxed text-slate-500">
                Mecze, które organizujesz, także nadchodzące, zostaną usunięte razem z listą
                zapisanych. Odwołaj je wcześniej, żeby gracze dostali powiadomienie.
              </p>
              <div className="flex gap-2">
                <Button
                  onClick={handleDelete}
                  isLoading={deleting}
                  className="flex-1 border-transparent bg-red-600 text-white hover:bg-red-700 focus:ring-red-500"
                  size="sm"
                >
                  Tak, usuń bezpowrotnie
                </Button>
                <Button
                  onClick={() => setDeleteConfirm(false)}
                  variant="outline"
                  className="flex-1"
                  size="sm"
                  disabled={deleting}
                >
                  Anuluj
                </Button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
