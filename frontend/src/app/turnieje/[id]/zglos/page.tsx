'use client';

import { useAdresTurniejuWPasku, useSekcjaTurnieju } from '@/lib/useAdres';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Loader2, Copy, Check, Clock, Share2, CalendarPlus } from 'lucide-react';
import Header from '@/components/layout/Header';
import Button from '@/components/ui/Button';
import { useAuth } from '@/lib/auth';
import { adresZgloszeniaGoscia } from '@/lib/zgloszenieDruzyny';
import { useToast } from '@/lib/toast';
import { useWstecz } from '@/lib/historia';
import { getTurniej, getMojaOsobe, przyjmujeZgloszenia, uprawnieniaTurnieju } from '@/lib/turnieje';
import { useAdmin } from '@/lib/admin';
import { STATUS_DRUZYNY, liczDruzynyWTurnieju, etykietaTerminu } from '@/lib/turniejEtykiety';
import { getDruzyny, getKodDruzyny, getMojaDruzyne, zglosDruzyne, imieZProfilu } from '@/lib/turniejDruzyny';
import { getMecze, getPrzerwy } from '@/lib/turniejMecze';
import { pobierzIcs } from '@/lib/kalendarz';
import { turniejDoKalendarza } from '@/lib/turniejKalendarz';
import { linkDoTurnieju } from '@/lib/turniejShare';
import type { Turniej, TurniejDruzyna, TurniejMecz, TurniejOsoba, TurniejPrzerwa } from '@/types';
import LinkDoCyklu from '@/components/turnieje/LinkDoCyklu';
import EkranLadowania from '@/components/ui/EkranLadowania';

const inputCls =
  'w-full border border-slate-300 dark:border-slate-600 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent dark:bg-slate-700 dark:text-slate-100';
const labelCls = 'block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5';

export default function ZglosDruzynePage() {
  const { id } = useParams<{ id: string }>();
  useAdresTurniejuWPasku(id);
  const sekcjaUrl = useSekcjaTurnieju(id) ?? 'turnieje';
  const wstecz = useWstecz(`/${sekcjaUrl}/${id}`);
  const { user, loading } = useAuth();
  const { toast } = useToast();
  const jestAdmin = useAdmin();

  const [turniej, setTurniej] = useState<Turniej | null>(null);
  const [druzyny, setDruzyny] = useState<TurniejDruzyna[]>([]);
  const [ladowanie, setLadowanie] = useState(true);

  const [nazwa, setNazwa] = useState('');
  const [kontaktImie, setKontaktImie] = useState('');
  const [telefon, setTelefon] = useState('');
  const [regulaminOk, setRegulaminOk] = useState(false);
  const [blad, setBlad] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [zgloszona, setZgloszona] = useState<string | null>(null);
  const [kodZgloszonej, setKodZgloszonej] = useState<string | null>(null);
  /** Drużyna, którą ten użytkownik już zgłosił do tego turnieju. */
  const [mojaDruzyna, setMojaDruzyna] = useState<TurniejDruzyna | null>(null);
  // For "Dodaj do kalendarza": the entry ends with the last match or break.
  // Fetched up front, because a download started after an await loses the
  // user gesture on iOS Safari and the file never comes.
  const [mecze, setMecze] = useState<TurniejMecz[]>([]);
  const [przerwy, setPrzerwy] = useState<TurniejPrzerwa[]>([]);
  // Co-organizer role, so the "add as organizer" hint reaches them too.
  const [osoba, setOsoba] = useState<TurniejOsoba | null>(null);

  useEffect(() => {
    let aktualne = true;
    Promise.all([getTurniej(id), getDruzyny(id)])
      .then(async ([t, d]) => {
        if (!aktualne) return;
        setTurniej(t);
        setDruzyny(d);
        getMecze(id).then((m) => { if (aktualne) setMecze(m); }).catch(() => undefined);
        getPrzerwy(id).then((p) => { if (aktualne) setPrzerwy(p); }).catch(() => undefined);
        if (user) {
          const [moja, o] = await Promise.all([
            getMojaDruzyne(id, user.id).catch(() => null),
            getMojaOsobe(id, user.id).catch(() => null),
          ]);
          if (aktualne) { setMojaDruzyna(moja); setOsoba(o); }
        }
      })
      .finally(() => { if (aktualne) setLadowanie(false); });
    return () => { aktualne = false; };
  }, [id]);

  // The sign-up needs an account, so the name comes from the profile and the
  // e-mail field is gone: the account already has one (owner, 2026-12-08).
  useEffect(() => {
    if (!user) return;
    let aktualne = true;
    imieZProfilu(user.id)
      .then((imie) => { if (aktualne && imie) setKontaktImie((obecne) => obecne || imie); })
      .catch(() => undefined);
    return () => { aktualne = false; };
  }, [user]);

  if (!loading && !user) {
    // replace, not href: "Wróć" on the account screen must lead to the
    // tournament, not back here and straight into this redirect again.
    if (typeof window !== 'undefined') window.location.replace(adresZgloszeniaGoscia(id));
    return null;
  }

  const handleSubmit = async () => {
    if (!user || nazwa.trim().length < 2) return;
    setSubmitting(true);
    setBlad(null);
    try {
      const druzynaId = await zglosDruzyne(id, {
        nazwa,
        kontaktImie: kontaktImie || undefined,
        kontaktTelefon: telefon || undefined,
      }, user.id);
      // The REAL status of the entry (3A, 2026-12-06): with manual approval it
      // waits, over the limit it lands on the reserve list. The screen after
      // submitting must not say "you play" when the organiser has not decided.
      // The list fetched before submitting does not have the new team yet.
      const [swieze, kod] = await Promise.all([
        getDruzyny(id).catch(() => null),
        getKodDruzyny(druzynaId).catch(() => null),
      ]);
      setKodZgloszonej(kod);
      if (swieze) setDruzyny(swieze);
      setZgloszona(druzynaId);
    } catch (e) {
      setBlad(e instanceof Error ? e.message : 'Nie udało się zgłosić drużyny');
      setSubmitting(false);
    }
  };

  const kopiujLinkDruzyny = async (kod: string) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/t/${kod}`);
      toast('Link skopiowany');
    } catch {
      toast('Nie udało się skopiować linku', 'error');
    }
  };

  if (ladowanie) {
    return (
      <div className="flex min-h-screen flex-col bg-canvas">
        <Header />
        <EkranLadowania />
      </div>
    );
  }

  if (!turniej) {
    return (
      <div className="flex min-h-screen flex-col bg-canvas">
        <Header />
        <div className="flex-1 py-24 text-center text-sm text-slate-500">Nie znaleziono turnieju.</div>
      </div>
    );
  }

  // THE ORGANIZER ADDING SOMEONE ELSE'S TEAM (owner feedback, 2026-12-13).
  // This form makes the person filling it the captain, so an organizer who
  // signs up teams that called him ended up captain of the first one and was
  // refused the second ("Masz już drużynę"). The panel adds a team with no
  // captain, straight into the tournament.
  const mozeDodacJakoOrganizator = uprawnieniaTurnieju(turniej, osoba, user?.id, jestAdmin).mozeZarzadzacDruzynami;
  const dodajJakoOrganizator = mozeDodacJakoOrganizator ? (
    <Link
      prefetch={false}
      href={`/${sekcjaUrl}/${id}/panel?tab=druzyny#dodaj-druzyne`}
      className="mb-5 block rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 text-left text-sm shadow-sm"
      data-dodaj-druzyne-organizator
    >
      <span className="block font-medium text-ink">Dodajesz cudzą drużynę?</span>
      <span className="block text-slate-400">Jako organizator dodasz ją bez zgłoszenia i bez zostawania kapitanem.</span>
      <span className="mt-1 block font-medium text-primary-600">Dodaj drużynę jako organizator</span>
    </Link>
  ) : null;

  if (zgloszona) {
    const druzyna = druzyny.find((d) => d.id === zgloszona) ?? null;
    const statusDruzyny = druzyna?.status ?? (turniej.wymagaAkceptacji ? 'zgloszona' : 'przyjeta');
    const nazwaDruzyny = druzyna?.nazwa ?? nazwa.trim();
    const linkDruzyny = kodZgloszonej ? `${window.location.origin}/t/${kodZgloszonej}` : null;
    const wyslijDruzynie = async () => {
      if (!linkDruzyny) return;
      const tekst = `Dołącz do drużyny ${nazwaDruzyny} w turnieju ${turniej.nazwa}, ${etykietaTerminu(turniej.dataStartu, turniej.godzinaStartu)}`;
      if (typeof navigator.share === 'function') {
        try { await navigator.share({ title: nazwaDruzyny, text: tekst, url: linkDruzyny }); } catch { /* sheet cancelled */ }
        return;
      }
      try {
        await navigator.clipboard.writeText(`${tekst}\n${linkDruzyny}`);
        toast('Skopiowano, wklej na czacie drużyny');
      } catch {
        toast('Nie udało się skopiować linku', 'error');
      }
    };
    const naglowek = statusDruzyny === 'przyjeta' ? 'Jesteście w turnieju' : 'Zgłoszenie wysłane';
    const zdanie = statusDruzyny === 'przyjeta'
      ? `„${nazwaDruzyny}” jest w turnieju.`
      : statusDruzyny === 'rezerwa'
        ? `„${nazwaDruzyny}” jest na liście rezerwowej. Wejdziecie, jeśli zwolni się miejsce.`
        : `„${nazwaDruzyny}” czeka na akceptację organizatora. Dostaniesz powiadomienie, gdy zdecyduje.`;
    return (
      <div className="flex min-h-screen flex-col bg-canvas">
        <Header />
        {/* 3A (2026-12-06): the honest status first, then the one thing the
            captain has to do now: send the team link. Filling the squad by
            hand stays as the second path. */}
        <main className="mx-auto w-full max-w-lg flex-1 px-4 py-10 text-center" data-po-zgloszeniu>
          <span className={`mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full ${statusDruzyny === 'przyjeta' ? 'bg-primary-700' : 'bg-blue-600'}`}>
            {statusDruzyny === 'przyjeta'
              ? <Check className="h-7 w-7 text-white" strokeWidth={2.6} />
              : <Clock className="h-7 w-7 text-white" strokeWidth={2.4} />}
          </span>
          <h1 className="font-display text-2xl font-bold text-ink mb-2">{naglowek}</h1>
          <p className="text-[15px] font-medium text-ink">{zdanie}</p>
          <p className="mb-6 mt-1 text-[15px] text-slate-400">
            {turniej.skladUkryty
              ? 'To wszystko, drużyna jest zgłoszona. Listy zawodników nie musisz podawać, a jeśli ją wpiszesz, zobaczycie ją tylko Ty, organizator i prowadzący mecze.'
              : 'Teraz wyślij link swoim: każdy, kto w niego wejdzie, dopisze się do składu sam.'}
          </p>
          {/* Hidden rosters (223) are children's teams: the coach enters the
              team, nobody expects seven-year-olds to open accounts. */}
          {!turniej.skladUkryty && (
            <Button variant="accent" className="w-full" onClick={wyslijDruzynie} disabled={!linkDruzyny}>
              <Share2 className="h-4 w-4" /> Wyślij link drużynie
            </Button>
          )}
          {turniej.cyklId && <LinkDoCyklu cyklId={turniej.cyklId} tekst="Zgłoś drużynę w innej kategorii" />}
          <Link prefetch={false} href={`/${sekcjaUrl}/${id}/druzyna/${zgloszona}`} className="mt-3 block">
            <span className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 text-sm font-semibold text-ink hover:bg-slate-800">
              Uzupełnij skład ręcznie
            </span>
          </Link>
          <div className="mt-2 flex flex-wrap justify-center">
            {!turniej.skladUkryty && <button
              onClick={() => kodZgloszonej && kopiujLinkDruzyny(kodZgloszonej)}
              className="inline-flex min-h-[44px] items-center gap-2 px-4 text-sm font-medium text-slate-400 hover:text-ink"
            >
              <Copy className="h-4 w-4" /> Kopiuj link drużyny
            </button>}
            <button
              onClick={() => {
                if (pobierzIcs(turniejDoKalendarza(turniej, mecze, przerwy, linkDoTurnieju(id, window.location.origin, turniej.format)))) {
                  toast('Plik z terminem pobrany, otwórz go, żeby dodać turniej do kalendarza');
                }
              }}
              className="inline-flex min-h-[44px] items-center gap-2 px-4 text-sm font-medium text-slate-400 hover:text-ink"
            >
              <CalendarPlus className="h-4 w-4" /> Dodaj do kalendarza
            </button>
          </div>
          <div className="mt-4">
            <Link prefetch={false} href={`/${sekcjaUrl}/${id}`} className="text-sm text-primary-600">Wróć do turnieju</Link>
          </div>
        </main>
      </div>
    );
  }

  // MASZ JUŻ ZGŁOSZENIE. Powrót na ten adres dawał czysty formularz, bez słowa
  // o tym, że drużyna już czeka — więc ta sama osoba zakładała drugą. Stan
  // istniejącego zgłoszenia jest tu jedyną sensowną odpowiedzią.
  if (mojaDruzyna && !zgloszona) {
    const status = STATUS_DRUZYNY[mojaDruzyna.status];
    return (
      <div className="flex min-h-screen flex-col bg-canvas">
        <Header />
        <main className="mx-auto w-full max-w-lg flex-1 px-4 py-10 text-center">
          {dodajJakoOrganizator}
          <h1 className="font-display text-2xl font-bold text-ink">Masz już drużynę w tym turnieju</h1>
          <div className="mt-4 rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm">
            <p className="font-medium text-ink">{mojaDruzyna.nazwa}</p>
            <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${status.ton}`}>
              {status.label}
            </span>
          </div>
          <Link prefetch={false} href={`/${sekcjaUrl}/${id}/druzyna/${mojaDruzyna.id}`} className="mt-4 block">
            <Button className="w-full">Uzupełnij skład</Button>
          </Link>
          {turniej.cyklId && <div className="mt-3"><LinkDoCyklu cyklId={turniej.cyklId} tekst="Zgłoś drużynę w innej kategorii" /></div>}
          <Link prefetch={false} href={`/${sekcjaUrl}/${id}`} className="mt-4 inline-block text-sm text-primary-600">
            Wróć do turnieju
          </Link>
        </main>
      </div>
    );
  }

  if (!przyjmujeZgloszenia(turniej, liczDruzynyWTurnieju(druzyny))) {
    return (
      <div className="flex min-h-screen flex-col bg-canvas">
        <Header />
        <main className="mx-auto w-full max-w-lg flex-1 px-4 py-10 text-center">
          {dodajJakoOrganizator}
          <p className="font-medium text-ink">Zapisy do tego turnieju są zamknięte.</p>
          {turniej.cyklId && <div className="mt-3"><LinkDoCyklu cyklId={turniej.cyklId} /></div>}
          <Link prefetch={false} href={`/${sekcjaUrl}/${id}`} className="mt-2 inline-block text-sm text-primary-600">Wróć do turnieju</Link>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Header />
      <main className="mx-auto w-full max-w-lg flex-1 px-4 py-8">
        <button onClick={wstecz} className="mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-ink transition-colors">
          <ArrowLeft className="w-4 h-4" /> Wróć
        </button>

        <h1 className="font-display text-2xl font-bold text-ink mb-1">Zgłoś drużynę</h1>
        <p className="mb-6 text-sm text-slate-500 dark:text-slate-400">{turniej.nazwa}</p>

        {dodajJakoOrganizator}

        <div className="space-y-5 rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-6 shadow-sm">
          <div>
            <label className={labelCls}>Nazwa drużyny *</label>
            <input value={nazwa} onChange={(e) => setNazwa(e.target.value)} placeholder="np. Dzikie Bażanty" maxLength={40} className={inputCls} />
            {/* J4 (audyt Lovable): pole ucinało nazwę na 40. znaku bez słowa.
                Licznik pokazuje się dopiero przy końcu limitu. */}
            {nazwa.length >= 30 && (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{nazwa.length}/40 znaków</p>
            )}
          </div>
          <div>
            <label className={labelCls}>Twoje imię</label>
            <input value={kontaktImie} onChange={(e) => setKontaktImie(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Telefon (opcjonalnie)</label>
            <input value={telefon} onChange={(e) => setTelefon(e.target.value)} placeholder="500 100 200" className={inputCls} />
          </div>

          {turniej.regulamin && (
            <label className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
              <input type="checkbox" checked={regulaminOk} onChange={(e) => setRegulaminOk(e.target.checked)} className="mt-0.5" />
              <span>Akceptuję regulamin turnieju</span>
            </label>
          )}

          <p className="text-xs text-slate-400">
            {turniej.wymagaAkceptacji
              ? 'Organizator potwierdzi zgłoszenie. Dostaniesz powiadomienie.'
              : 'Wchodzicie od razu, po zgłoszeniu uzupełnij skład.'}
          </p>

          {blad && <p className="text-sm text-red-600">{blad}</p>}

          <Button
            onClick={handleSubmit}
            disabled={nazwa.trim().length < 2 || submitting || (!!turniej.regulamin && !regulaminOk)}
            className="w-full inline-flex items-center justify-center gap-2"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Zgłoś drużynę'}
          </Button>
        </div>
      </main>
    </div>
  );
}
