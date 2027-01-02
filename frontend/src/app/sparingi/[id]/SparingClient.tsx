'use client';

import { useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { format, parseISO } from 'date-fns';
import { pl } from 'date-fns/locale';
import { ArrowLeft, Banknote, Calendar, Check, ChevronRight, Lock, MapPin, MessageCircle, Navigation, Pencil, Phone, Settings, Share2, Star, Swords, Trash2, Users, X } from 'lucide-react';
import Header from '@/components/layout/Header';
import ZglosTresc from '@/components/moderacja/ZglosTresc';
import EkranLadowania from '@/components/ui/EkranLadowania';
import OknoPotwierdzenia from '@/components/ui/OknoPotwierdzenia';
import ToggleRow from '@/components/ui/ToggleRow';
import PrzyciskKalendarza from '@/components/events/PrzyciskKalendarza';
import TerminJednaLinia from '@/components/events/TerminJednaLinia';
import { useOpcjaNumeru } from '@/components/sparingi/FormularzSparingu';
import { BrakSparingu, DRUGI, ETYKIETA, GLOWNY, Okno, POLE, PoleDruzyny, useNumerKapitana } from '@/components/sparingi/czesci';
import SkladDruzyny, { BrakujeWSkladzie } from '@/components/sparingi/SkladDruzyny';
import { useStronaSparingu } from '@/components/sparingi/useStronaSparingu';
import { useAdmin } from '@/lib/admin';
import { useAuth } from '@/lib/auth';
import { HideBottomNav } from '@/lib/bottomNavVisibility';
import { timeUntil } from '@/lib/eventDates';
import { useWstecz } from '@/lib/historia';
import { linkGoogleKalendarz, pobierzIcs } from '@/lib/kalendarz';
import { withCount } from '@/lib/plural';
import { sportLabel } from '@/lib/sports';
import { linkTelefonu } from '@/lib/telefon';
import { useToast } from '@/lib/toast';
import { linkDojazdu, zWielkiejLitery } from '@/lib/utils';
import {
  formatTekst, ileBrakuje, kiedyTekst, koniecSparingu, kosztTekst, miejsceTekst, odpowiedzNaSklad, odwolajSparing, poziomTekst, rozpatrzZgloszenie, sparingDoKalendarza,
  tytulSparingu, udostepnijSparing, ustawSparing, usunSparingJakoAdmin, dolaczBezKonta, przeniesWpisNaKonto, wycofajZgloszenie, wypiszBezKonta, zglosDruzyne, type WpisBezKonta, type SkladSparingu, type Sparing, type StronaSparingu, type ZgloszenieDruzyny,
} from '@/lib/sparingi';

const PIGULKA = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-700 px-3 py-1.5 text-[13px] font-semibold text-slate-100';
const KARTA = 'rounded-[20px] border border-slate-700 bg-slate-800 p-4';
const KWADRAT = 'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-700 text-white transition hover:bg-primary-600';
const WIERSZ = 'flex min-h-[48px] w-full items-center gap-3 text-left text-[15px]';

type Pytanie = { rodzaj: 'akceptuj' | 'odrzuc'; z: ZgloszenieDruzyny } | { rodzaj: 'odwolaj' | 'wycofaj' | 'usun' };

/** One page for the organiser, the team that applied and everyone else; the
 *  database already trimmed `strona` to what this person may see. */
export default function SparingClient({ id }: { id: string }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const admin = useAdmin();
  const powodUsuniecia = useRef('');
  const wstecz = useWstecz('/mapa?gry=1');
  const opcjaNumeru = useOpcjaNumeru();
  const { strona, sklad, kod, wpis, blad, odswiez } = useStronaSparingu(id);
  const [ustawienia, setUstawienia] = useState(false);
  const [zglasza, setZglasza] = useState(false);
  const [bezKonta, setBezKonta] = useState(false);
  const [podajeNumer, setPodajeNumer] = useState(false);
  const [pytanie, setPytanie] = useState<Pytanie | null>(null);
  const [busy, setBusy] = useState(false);

  if (blad && !strona) return <><Header /><p role="alert" className="p-8 text-center text-slate-300">{blad}</p></>;
  if (strona === undefined) return <EkranLadowania className="min-h-screen" />;
  if (strona === null) return <BrakSparingu />;

  const { sparing: s, rywal, organizator, moje, minal } = strona;
  const organizuje = !!user && s.organizatorId === user.id;
  const odwolany = s.status === 'odwolany';
  const otwarty = s.status === 'otwarty' && !minal;
  const czekaja = strona.zgloszenia.filter((z) => z.status === 'czeka');
  const kapitanRywali = organizuje
    ? strona.zgloszenia.find((z) => z.status === 'przyjete')
    : moje?.status === 'przyjete' && organizator
      ? { userId: organizator.id, kapitan: organizator.nazwa, telefon: organizator.telefon, potwierdzony: organizator.potwierdzony }
      : undefined;
  // Whoever came with a squad link is here to play, not to challenge the team.
  const aktywny = !odwolany && !minal;
  const zaproszony = !!sklad && !sklad.jestemKapitanem && sklad.mojaOdpowiedz !== 'gra' && (!wpis || !!user);
  const gra = sklad?.mojaOdpowiedz === 'gra' || (!user && !!wpis);
  const martwyLink = !!kod && !sklad && aktywny;
  const pelny = !!sklad && sklad.miejsc !== null && ileBrakuje(sklad) === 0;
  const zbieraSklad = !!sklad?.jestemKapitanem && aktywny && s.status === 'dogadany' && !!s.data && ileBrakuje(sklad) > 0;
  const mozeZglosic = !organizuje && !sklad && !martwyLink && otwarty && !s.zamkniety && moje?.status !== 'czeka' && moje?.status !== 'odrzucone';
  const zgloszony = !organizuje && !sklad && otwarty && moje?.status === 'czeka';

  const wykonaj = async (akcja: () => Promise<void>, komunikat?: string) => {
    setBusy(true);
    try {
      await akcja();
      if (komunikat) toast(komunikat);
      setPytanie(null);
    } catch (e) {
      setPytanie(null);
      toast(e instanceof Error ? e.message : 'Nie udało się.', 'error');
    }
    await odswiez();
    setBusy(false);
  };

  // Not through `wykonaj`: there is no page left to refresh afterwards.
  const usun = async () => {
    setBusy(true);
    try {
      await usunSparingJakoAdmin(s.id, powodUsuniecia.current.trim());
      toast('Ogłoszenie usunięte');
      router.replace('/mapa?gry=1');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się usunąć ogłoszenia.', 'error');
      setPytanie(null);
      setBusy(false);
    }
  };

  const wyslij = async (swoim?: SkladSparingu) => { if (await udostepnijSparing(s, swoim) === 'copied') toast('Link skopiowany'); };
  // With a rival found the page has nothing for other teams, so the link goes to one's own people.
  const linkNaGorze = sklad && (!organizuje || s.status === 'dogadany') ? sklad : undefined;
  const pasek = mozeZglosic || zgloszony || (zaproszony && aktywny);

  return (
    <div className="min-h-screen bg-canvas text-white" style={{ paddingBottom: 'calc(var(--bottom-nav-h) + 1.5rem)' }}>
      {pasek && <HideBottomNav />}
      <Header />
      <main className={`mx-auto flex w-full max-w-2xl flex-col gap-4 px-5 pt-3 ${pasek ? 'pb-28' : ''}`}>
        <div>
          <div className="flex items-center gap-1">
            <button type="button" onClick={wstecz} aria-label="Wróć" className="-ml-3 inline-flex h-11 w-11 items-center justify-center rounded-xl"><ArrowLeft className="h-4 w-4" /></button>
            <span className="flex-1" />
            {organizuje && !odwolany && !minal && (
              <button type="button" onClick={() => setUstawienia((x) => !x)} aria-label="Ustawienia sparingu" aria-pressed={ustawienia} className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${ustawienia ? 'bg-primary-700' : ''}`}><Settings className="h-5 w-5" /></button>
            )}
            {!odwolany && <button type="button" onClick={() => void wyslij(linkNaGorze)} aria-label={linkNaGorze ? 'Wyślij link swoim' : 'Wyślij link'} className="-mr-3 inline-flex h-11 w-11 items-center justify-center rounded-xl"><Share2 className="h-5 w-5" /></button>}
          </div>
          {organizuje && <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.1em] text-accent-500"><Star className="h-3.5 w-3.5 fill-current" />Organizujesz</p>}
          {!organizuje && gra && aktywny && <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.1em] text-primary-300"><Check className="h-3.5 w-3.5" strokeWidth={3} />Grasz</p>}
          <h1 className="mt-1 break-words font-display text-[32px] font-extrabold leading-[1.04] tracking-[-0.02em] md:text-5xl">{tytulSparingu(s, rywal)}</h1>
          <p className="mt-1 text-sm text-slate-400">{sportLabel(s.sport)}</p>
          <KiedyIGdzie s={s} rywal={rywal} minal={minal} />
          <div className="mt-3 flex flex-wrap gap-1.5">
            <span className={PIGULKA}><Swords className="h-3.5 w-3.5 text-primary-300" />Sparing {s.naStrone ? formatTekst(s.naStrone) : ''}</span>
            <span className={PIGULKA}><Banknote className="h-3.5 w-3.5 text-primary-300" />{zWielkiejLitery(kosztTekst(s))}</span>
            <span className={PIGULKA}><Users className="h-3.5 w-3.5 text-primary-300" />{poziomTekst(s.poziom)}</span>
            {s.wymagaTelefonu && otwarty && <span className={PIGULKA}><Phone className="h-3.5 w-3.5 text-primary-300" />Wymaga numeru</span>}
            {organizuje && !s.publiczny && !odwolany && <span className={PIGULKA}><Lock className="h-3.5 w-3.5 text-primary-300" />Tylko z linku</span>}
          </div>
        </div>

        {ustawienia ? (
          <section aria-label="Ustawienia" className={`${KARTA} py-2`}>
            <Link href={`/sparingi/${s.id}/edytuj`} className={WIERSZ}><Pencil className="h-4 w-4" />Edytuj szczegóły</Link>
            <div className="divide-y divide-slate-700 border-y border-slate-700">
              <ToggleRow label="Sparing publiczny" desc="Ogłoszenie widać w Szukaj. Wyłączone: tylko z linku." checked={s.publiczny} onChange={(v) => void wykonaj(() => ustawSparing(s.id, { publiczny: v }))} />
              <ToggleRow {...opcjaNumeru} checked={s.wymagaTelefonu} onChange={(v) => { if (v) setPodajeNumer(true); else void wykonaj(() => ustawSparing(s.id, { wymagaTelefonu: false })); }} />
            </div>
            {otwarty && (
              <button type="button" disabled={busy} onClick={() => void wykonaj(() => ustawSparing(s.id, { zamkniety: !s.zamkniety }), s.zamkniety ? 'Zgłoszenia otwarte' : 'Zgłoszenia zamknięte')} className={WIERSZ}>
                <Lock className="h-4 w-4" />{s.zamkniety ? 'Otwórz zgłoszenia' : 'Zamknij zgłoszenia'}
              </button>
            )}
            <button type="button" onClick={() => setPytanie({ rodzaj: 'odwolaj' })} className={`${WIERSZ} text-red-400`}><X className="h-4 w-4" />Odwołaj sparing</button>
          </section>
        ) : (
          <>
            {martwyLink && <section role="status" className={KARTA}><h2 className="text-sm font-semibold">Ten link do składu już nie działa</h2><p className="mt-0.5 text-[13px] text-slate-300">Poproś kapitana o nowy.</p></section>}
            {zbieraSklad ? <BrakujeWSkladzie sklad={sklad} wyslij={() => void wyslij(sklad)} />
              : sklad && !sklad.jestemKapitanem && aktywny ? <StanZawodnika sklad={sklad} pelny={pelny && !wpis} wpis={wpis} zalogowany={!!user} />
                : !martwyLink && <Stan strona={strona} organizuje={organizuje} ileCzeka={czekaja.length} wyslij={() => void wyslij()} />}

            {organizuje && otwarty && czekaja.length > 0 && (
              <section aria-label="Zgłoszenia rywali" className={`${KARTA} flex flex-col gap-3`}>
                <h2 className="flex items-center gap-2 text-sm font-semibold"><Swords className="h-4 w-4 text-primary-300" />Chcą z wami zagrać<span className="rounded-full bg-blue-600 px-2 py-0.5 text-xs">{czekaja.length}</span></h2>
                {czekaja.map((z) => (
                  <article key={z.id} className="flex flex-col gap-2.5 rounded-xl border border-slate-700 p-3">
                    <div>
                      <h3 className="break-words font-semibold">{z.druzyna}</h3>
                      <div className="flex flex-wrap items-center gap-x-1.5 text-[13px] text-slate-400"><span>{z.kapitan}</span><Numer telefon={z.telefon} potwierdzony={z.potwierdzony} /></div>
                      {z.wiadomosc && <p className="mt-1 whitespace-pre-line break-words text-sm text-slate-200">{z.wiadomosc}</p>}
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setPytanie({ rodzaj: 'akceptuj', z })} className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[12px] bg-primary-700 text-sm font-bold"><Check className="h-4 w-4" />Akceptuj</button>
                      <Link href={`/rozmowy/${z.userId}`} className="flex min-h-[44px] flex-1 items-center justify-center rounded-[12px] border border-slate-700 text-sm font-semibold">Napisz</Link>
                      <button type="button" aria-label={`Odrzuć ${z.druzyna}`} onClick={() => setPytanie({ rodzaj: 'odrzuc', z })} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border border-slate-700 text-slate-400"><X className="h-4 w-4" /></button>
                    </div>
                  </article>
                ))}
              </section>
            )}

            {kapitanRywali && !odwolany && (
              <section aria-label="Kapitan rywali" className={`${KARTA} flex flex-wrap items-center gap-2`}>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-400">Kapitan rywali</div>
                  <div className="truncate font-semibold">{kapitanRywali.kapitan}</div>
                  <div className="flex text-[13px] text-slate-400"><Numer telefon={kapitanRywali.telefon} potwierdzony={kapitanRywali.potwierdzony} /></div>
                </div>
                {kapitanRywali.telefon && <a href={linkTelefonu(kapitanRywali.telefon)} aria-label={`Zadzwoń: ${kapitanRywali.telefon}`} className={KWADRAT}><Phone className="h-4 w-4" /></a>}
                <Link href={`/rozmowy/${kapitanRywali.userId}`} aria-label="Napisz do kapitana rywali" className={KWADRAT}><MessageCircle className="h-4 w-4" /></Link>
                {!organizuje && !minal && (
                  <button type="button" onClick={() => setPytanie({ rodzaj: 'wycofaj' })} className="min-h-[44px] w-full text-left text-sm text-slate-400 underline underline-offset-2">Nie możemy zagrać</button>
                )}
              </section>
            )}

            {sklad && !odwolany && <SkladDruzyny id={s.id} sklad={sklad} aktywny={aktywny} busy={busy} wykonaj={wykonaj} wypisz={!user && wpis ? () => void wykonaj(() => wypiszBezKonta(s.id, wpis.token), 'Nie jesteś już w składzie') : undefined} wyslij={zbieraSklad ? undefined : () => void wyslij(sklad)} />}

            {s.opis && <section className={KARTA}><h2 className="text-sm font-semibold">O sparingu</h2><p className="mt-1.5 whitespace-pre-line break-words text-sm text-slate-200">{s.opis}</p></section>}

            {organizator && (
              <Link href={`/gracz/${organizator.id}`} className={`${KARTA} flex items-center gap-3`}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-700 text-xs font-bold">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {organizator.avatar ? <img src={organizator.avatar} alt="" className="h-full w-full object-cover" /> : organizator.nazwa.slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1"><span className="block text-[11px] font-bold uppercase tracking-[0.1em] text-slate-400">Organizator</span><span className="block truncate font-semibold">{organizator.nazwa}</span></span>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </Link>
            )}
            <ZglosTresc typ="sparing" celId={s.id} autorId={s.organizatorId} autorNazwa={organizator?.nazwa} napis="Zgłoś ogłoszenie" />
            {admin && <button type="button" onClick={() => { powodUsuniecia.current = ''; setPytanie({ rodzaj: 'usun' }); }} className="flex min-h-[44px] items-center justify-center gap-2 text-sm font-semibold text-red-400"><Trash2 className="h-4 w-4" />Usuń ogłoszenie (administrator)</button>}
          </>
        )}
      </main>

      {pasek && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-700 bg-slate-950 px-5 pt-3.5" style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}>
          <div className="mx-auto flex max-w-2xl items-center gap-2">
            {zaproszony && sklad ? (
              <>
                {user && !wpis && sklad.mojaOdpowiedz === null && <button type="button" disabled={busy} onClick={() => void wykonaj(() => odpowiedzNaSklad(s.id, false, kod), 'Kapitan będzie wiedzieć')} className={`${DRUGI} min-h-[52px] flex-1`}>Nie mogę</button>}
                <button type="button" disabled={busy || (pelny && !wpis)} onClick={() => { if (user) void wykonaj(() => (wpis ? przeniesWpisNaKonto(s.id, wpis.token) : odpowiedzNaSklad(s.id, true, kod)), 'Jesteś w składzie'); else setBezKonta(true); }} className={`${GLOWNY} flex-1 !min-h-[52px]`}>{wpis ? 'Przenieś na moje konto' : pelny ? 'Skład pełny' : sklad.mojaOdpowiedz === 'nie' ? 'Jednak gram' : 'Dołącz'}</button>
              </>
            ) : (<>
            <div className="min-w-0 flex-1">
              <div className="text-xs text-slate-400">{s.data ? 'od drużyny' : 'koszt'}</div>
              <div className="whitespace-nowrap font-display text-lg font-extrabold leading-tight">{s.data ? zWielkiejLitery(kosztTekst(s).replace(' / drużyna', '')) : 'Na pół'}</div>
            </div>
            {mozeZglosic ? (
              <button type="button" onClick={() => { if (user) setZglasza(true); else window.location.href = `/logowanie?next=${encodeURIComponent(`/sparingi/${s.id}`)}`; }} className="min-h-[52px] rounded-[14px] bg-blue-600 px-8 text-[17px] font-bold transition hover:bg-blue-500">Zagramy</button>
            ) : (
              <>
                <Link href={`/rozmowy/${s.organizatorId}`} className={DRUGI}>Napisz</Link>
                <button type="button" onClick={() => setPytanie({ rodzaj: 'wycofaj' })} className={DRUGI}>Wycofaj</button>
              </>
            )}
            </>)}
          </div>
        </div>
      )}

      {zglasza && <OknoZgloszenia s={s} zamknij={() => setZglasza(false)} wyslane={async () => { setZglasza(false); window.scrollTo(0, 0); await odswiez(); }} />}
      {bezKonta && sklad && <OknoDolaczenia s={s} sklad={sklad} zamknij={() => setBezKonta(false)} gotowe={async () => { setBezKonta(false); window.scrollTo(0, 0); await odswiez(); }} />}
      {podajeNumer && <OknoNumeru zamknij={() => setPodajeNumer(false)} gotowe={() => { setPodajeNumer(false); void wykonaj(() => ustawSparing(s.id, { wymagaTelefonu: true })); }} />}
      <PytanieOkno usun={() => void usun()} ustawPowod={(x) => { powodUsuniecia.current = x; }} pytanie={pytanie} s={s} pozostale={czekaja.length - 1} dogadany={s.status === 'dogadany'} busy={busy} wykonaj={wykonaj} zamknij={() => setPytanie(null)} />
    </div>
  );
}

function Numer({ telefon, potwierdzony }: { telefon: string | null; potwierdzony: boolean }) {
  if (!telefon) return null;
  return potwierdzony
    ? <span className="inline-flex items-center gap-1 text-primary-300"><Check className="h-3 w-3" strokeWidth={3} aria-label="Numer potwierdzony" />{telefon}</span>
    : <span>{telefon} · nr niepotwierdzony</span>;
}

/** The same slot for a player: which team this is about and whether they are in. */
function StanZawodnika({ sklad, pelny, wpis, zalogowany }: { sklad: SkladSparingu; pelny: boolean; wpis: WpisBezKonta | null; zalogowany: boolean }) {
  const [tytul, tekst] = wpis && zalogowany ? [`Jesteś w składzie bez konta jako ${wpis.imie}`, 'Przenieś ten wpis na konto, a dostaniesz powiadomienia i rozmowę składu.']
    : wpis ? [`${wpis.imie}, jesteś w składzie ${sklad.nazwa}`, wpis.maEmail ? 'O zmianach i odwołaniu napiszemy na Twój e-mail.' : 'Zajrzyj tu przed sparingiem, bo bez e-maila nie mamy jak dać Ci znać o zmianach.']
    : sklad.mojaOdpowiedz === 'gra' ? [`Jesteś w składzie ${sklad.nazwa}`, 'Zmiany i odwołanie dostaniesz w powiadomieniu.']
    : sklad.mojaOdpowiedz === 'nie' ? ['Nie grasz w tym sparingu', 'Zmienisz zdanie? Dołącz, dopóki są miejsca.']
      : [`${sklad.kapitan} zaprasza Cię do składu ${sklad.nazwa}`, pelny ? 'Skład jest już pełny. Napisz do kapitana, jeśli chcesz zagrać.' : zalogowany ? 'Dołącz albo daj znać, że nie możesz.' : 'Wystarczy imię, konto nie jest potrzebne.'];
  return <section role="status" className={KARTA}><h2 className="break-words font-semibold">{tytul}</h2><p className="mt-0.5 text-[13px] text-slate-300">{tekst}</p></section>;
}

/** What is going on right now, one card at a time. */
function Stan({ strona, organizuje, ileCzeka, wyslij }: { strona: StronaSparingu; organizuje: boolean; ileCzeka: number; wyslij: () => void }) {
  const { sparing: s, moje, minal } = strona;
  const zwykla = (tytul: string, tekst: string) => <section role="status" className={KARTA}><h2 className="text-sm font-semibold">{tytul}</h2><p className="mt-0.5 text-[13px] text-slate-300">{tekst}</p></section>;
  const niebieska = (tytul: string, tekst: string) => <section role="status" className="rounded-2xl border border-blue-800 bg-blue-950/60 p-4"><h2 className="text-sm font-semibold">{tytul}</h2><p className="mt-0.5 text-[13px] text-slate-200">{tekst}</p></section>;

  if (s.status === 'odwolany') return <section role="status" className="rounded-2xl border border-red-900 bg-red-950/50 p-4"><h2 className="text-sm font-semibold text-red-300">Sparing odwołany</h2></section>;
  if (minal) return zwykla(s.data ? 'Ten termin już minął' : 'To ogłoszenie wygasło', organizuje ? 'Szukacie dalej? Dodaj nowe ogłoszenie.' : 'Poszukaj innego rywala w Szukaj.');
  if (organizuje) {
    if (s.status === 'dogadany') return zwykla('Macie rywala', s.data ? 'Ogłoszenie zniknęło z listy. Resztę ustalicie z kapitanem rywali.' : 'Ustalcie termin i boisko, a potem wpisz je w „Edytuj szczegóły”.');
    if (s.zamkniety) return zwykla('Zgłoszenia zamknięte', 'Ogłoszenia nie widać na liście. Otworzysz je znowu pod zębatką.');
    return (
      <section className={`${KARTA} flex flex-col gap-3`}>
        <div>
          <h2 className="font-display text-2xl font-extrabold text-accent-500">Brakuje rywala</h2>
          <p className="mt-1 text-sm text-slate-200">
            {ileCzeka > 0
              ? `${withCount(ileCzeka, 'zgłoszenie czeka', 'zgłoszenia czekają', 'zgłoszeń czeka')} na Twoją akceptację.`
              : 'Wyślij link kapitanom drużyn, które znasz.'}
          </p>
        </div>
        <button type="button" onClick={wyslij} className={`${GLOWNY} w-full`}><Share2 className="h-4 w-4" />Wyślij rywalom</button>
      </section>
    );
  }
  if (moje?.status === 'przyjete') return zwykla('Gracie!', `Kapitan drużyny ${s.druzyna} zaakceptował Twoje zgłoszenie.`);
  if (moje?.status === 'odrzucone') return zwykla('Zgłoszenie nieprzyjęte', 'Poszukaj innego rywala w Szukaj.');
  if (s.status === 'dogadany') return zwykla('Termin zajęty', `${s.druzyna} ma już rywala.`);
  if (s.zamkniety) return zwykla('Zgłoszenia zamknięte', 'Kapitan nie przyjmuje teraz nowych drużyn.');
  if (moje?.status === 'czeka') return niebieska('Zgłoszenie wysłane', `Czeka na akceptację kapitana drużyny ${s.druzyna}. Damy Ci znać.`);
  return niebieska('Wymaga akceptacji', `Zgłaszasz drużynę, a kapitan drużyny ${s.druzyna} musi ją zaakceptować.`);
}

function KiedyIGdzie({ s, rywal, minal }: { s: Sparing; rywal: string | null; minal: boolean }) {
  const { toast } = useToast();
  const wpis = () => sparingDoKalendarza(s, rywal)!;
  const dojazd = s.data ? linkDojazdu({ lat: s.lat, lng: s.lng, adres: s.adres }) : null;
  const miejsce: ReactNode = (
    <>
      <MapPin className="h-[18px] w-[18px] shrink-0 text-accent-500" strokeWidth={2.25} />
      <span className={`min-w-0 flex-1 truncate py-2 text-sm font-semibold ${s.fieldId ? 'underline decoration-slate-600 underline-offset-2' : ''}`}>{miejsceTekst(s)}</span>
    </>
  );
  const d = s.data ? parseISO(s.data) : null;
  return (
    <div className="mt-3 rounded-2xl border border-slate-700 bg-slate-800 px-3">
      <div className="flex min-h-[52px] items-center gap-3 border-b border-slate-700 py-1.5">
        <Calendar className="h-[18px] w-[18px] shrink-0 text-accent-500" strokeWidth={2.25} />
        {d ? (
          <TerminJednaLinia
            daty={['EEEE, d MMMM', 'EEE, d MMMM', 'EEE, d MMM'].map((f) => zWielkiejLitery(format(d, f, { locale: pl }))).join('|')}
            start={s.godzina!} koniec={koniecSparingu(s)} zaCzas={timeUntil(s.data!, s.godzina!)}
          />
        ) : (
          <span className="min-w-0 flex-1 text-sm font-semibold">{s.kiedy === 'obojetnie' ? 'Termin do ustalenia' : `${kiedyTekst(s.kiedy)}, do ustalenia`}</span>
        )}
        {d && !minal && s.status !== 'odwolany' && (
          <PrzyciskKalendarza
            onGoogle={() => window.open(linkGoogleKalendarz(wpis()), '_blank', 'noopener')}
            onPlik={() => { if (pobierzIcs(wpis())) toast('Plik z terminem pobrany, otwórz go, żeby dodać sparing do kalendarza'); }}
          />
        )}
      </div>
      <div className="flex min-h-[52px] items-center gap-3 py-1.5">
        {s.fieldId ? <Link href={`/boisko/${s.fieldId}`} className="flex min-w-0 flex-1 items-center gap-3">{miejsce}</Link> : <p className="flex min-w-0 flex-1 items-center gap-3">{miejsce}</p>}
        {dojazd && <a href={dojazd} target="_blank" rel="noopener noreferrer" aria-label="Nawiguj w Mapach Google" className={`${KWADRAT} -mr-1 !h-10 !w-10`}><Navigation className="h-[18px] w-[18px]" strokeWidth={2.25} /></a>}
      </div>
    </div>
  );
}

function OknoZgloszenia({ s, zamknij, wyslane }: { s: Sparing; zamknij: () => void; wyslane: () => Promise<void> }) {
  const [druzyna, setDruzyna] = useState('');
  const [wiadomosc, setWiadomosc] = useState('');
  const [blad, setBlad] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const numer = useNumerKapitana(s.wymagaTelefonu, `Kapitan drużyny ${s.druzyna} zobaczy go przy zgłoszeniu. Jego numer dostaniesz po akceptacji.`);

  const wyslij = async () => {
    if (druzyna.trim().length < 2) { setBlad('Podaj nazwę drużyny.'); return; }
    setBlad(null);
    setBusy(true);
    try {
      if (await numer.przygotuj()) { await zglosDruzyne(s.id, druzyna.trim(), wiadomosc); await wyslane(); return; }
    } catch (e) {
      setBlad(e instanceof Error ? e.message : 'Nie udało się wysłać zgłoszenia.');
    }
    setBusy(false);
  };

  return (
    <>
      <Okno tytul="Zgłoś swoją drużynę" zamknij={zamknij}>
        <PoleDruzyny nazwa={druzyna} ustaw={setDruzyna} />
        {numer.pole}
        <label className={ETYKIETA}>
          Wiadomość do kapitana (opcjonalnie)
          <textarea rows={2} maxLength={500} value={wiadomosc} onChange={(e) => setWiadomosc(e.target.value)} placeholder="np. gramy razem od roku, mamy swoje koszulki" className={POLE} />
        </label>
        {blad && <p role="alert" className="text-sm text-red-400">{blad}</p>}
        <button type="button" disabled={busy} onClick={() => void wyslij()} className={`${GLOWNY} w-full`}>{busy ? 'Wysyłam…' : 'Wyślij zgłoszenie'}</button>
      </Okno>
      {numer.okno}
    </>
  );
}

/** Joining from the squad link without an account: a name is enough. */
function OknoDolaczenia({ s, sklad, zamknij, gotowe }: { s: Sparing; sklad: SkladSparingu; zamknij: () => void; gotowe: () => Promise<void> }) {
  const [imie, setImie] = useState('');
  const [email, setEmail] = useState('');
  const [blad, setBlad] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dolacz = async () => {
    if (imie.trim().length < 2) { setBlad('Podaj imię.'); return; }
    setBlad(null);
    setBusy(true);
    try {
      await dolaczBezKonta(s.id, sklad.kod, imie.trim(), email.trim());
      await gotowe();
    } catch (e) {
      setBlad(e instanceof Error ? e.message : 'Nie udało się dołączyć.');
      setBusy(false);
    }
  };
  return (
    <Okno tytul={`Dołącz do ${sklad.nazwa}`} zamknij={zamknij}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); void dolacz(); }} className="flex flex-col gap-4">
        <label className={ETYKIETA}>
          Imię i nazwisko
          <input value={imie} maxLength={60} autoComplete="name" onChange={(e) => setImie(e.target.value)} className={POLE} />
        </label>
        <label className={ETYKIETA}>
          E-mail (opcjonalnie)
          <input type="email" value={email} maxLength={200} autoComplete="email" onChange={(e) => setEmail(e.target.value)} className={POLE} />
          <span className="text-[13px] font-normal text-slate-400">Przypomnimy dzień przed i damy znać, gdyby coś się zmieniło. Nikt go nie zobaczy.</span>
        </label>
        {blad && <p role="alert" className="text-sm text-red-400">{blad}</p>}
        <button type="submit" disabled={busy} className={`${GLOWNY} w-full`}>{busy ? 'Dołączam…' : 'Dołącz bez konta'}</button>
        <Link href={`/logowanie?next=${encodeURIComponent(`/sparingi/${s.id}?sklad=${sklad.kod}`)}`} className="flex min-h-[44px] items-center justify-center text-sm font-semibold text-primary-300 underline underline-offset-4">Mam konto, zaloguj się</Link>
      </form>
    </Okno>
  );
}

/** Requiring numbers means giving one's own first; the database refuses otherwise. */
function OknoNumeru({ zamknij, gotowe }: { zamknij: () => void; gotowe: () => void }) {
  const numer = useNumerKapitana(true, 'Rywal zobaczy go dopiero, gdy zaakceptujesz jego drużynę.');
  const [busy, setBusy] = useState(false);
  const dalej = async () => {
    setBusy(true);
    if (await numer.przygotuj()) gotowe(); else setBusy(false);
  };
  return (
    <>
      <Okno tytul="Najpierw Twój numer" zamknij={zamknij}>
        {numer.pole}
        <button type="button" disabled={busy} onClick={() => void dalej()} className={`${GLOWNY} w-full`}>Dalej</button>
      </Okno>
      {numer.okno}
    </>
  );
}

function PytanieOkno({ usun, ustawPowod, pytanie, s, pozostale, dogadany, busy, wykonaj, zamknij }: {
  usun: () => void; ustawPowod: (powod: string) => void; pytanie: Pytanie | null; s: Sparing; pozostale: number; dogadany: boolean; busy: boolean;
  wykonaj: (akcja: () => Promise<void>, komunikat?: string) => Promise<void>; zamknij: () => void;
}) {
  if (!pytanie) return null;
  const wspolne = { open: true, busy, onAnuluj: zamknij, anulujLabel: 'Jeszcze nie' };
  switch (pytanie.rodzaj) {
    case 'akceptuj': {
      const { z } = pytanie;
      return (
        <OknoPotwierdzenia
          {...wspolne} tytul={`Zaakceptować drużynę ${z.druzyna}?`} potwierdzLabel="Akceptuj"
          konsekwencje={[
            'Ogłoszenie zniknie z listy.',
            'Każdy kapitan zbiera swój skład.',
            ...(s.wymagaTelefonu ? ['Kapitan rywali zobaczy Twój numer telefonu.'] : []),
            ...(pozostale > 0 ? ['Pozostałe drużyny dowiedzą się, że termin jest zajęty.'] : []),
          ]}
          onPotwierdz={() => void wykonaj(() => rozpatrzZgloszenie(z.id, true), `Gracie z drużyną ${z.druzyna}`)}
        />
      );
    }
    case 'odrzuc': {
      const { z } = pytanie;
      return <OknoPotwierdzenia {...wspolne} tytul={`Odrzucić drużynę ${z.druzyna}?`} potwierdzLabel="Odrzuć" wariant="destrukcyjny" konsekwencje={['Kapitan dostanie powiadomienie.', 'Ta drużyna nie zgłosi się już do tego sparingu.']} onPotwierdz={() => void wykonaj(() => rozpatrzZgloszenie(z.id, false))} />;
    }
    case 'odwolaj':
      return <OknoPotwierdzenia {...wspolne} tytul="Odwołać sparing?" potwierdzLabel="Odwołaj sparing" wariant="destrukcyjny" konsekwencje={['Zgłoszone drużyny i zawodnicy dostaną powiadomienie.', 'Tego nie da się cofnąć.']} onPotwierdz={() => void wykonaj(() => odwolajSparing(s.id), 'Sparing odwołany')} />;
    case 'usun':
      return <OknoPotwierdzenia {...wspolne} tytul={`Usunąć ogłoszenie drużyny ${s.druzyna}?`} potwierdzLabel="Usuń na zawsze" wariant="destrukcyjny" konsekwencje={['Znikają też zgłoszenia, składy i rozmowy.', 'Kapitan, zgłoszone drużyny i zawodnicy dostaną powiadomienie.', 'Tego nie da się cofnąć.']} notatka={{ etykieta: 'Powód dla kapitana (opcjonalnie)', placeholder: 'np. to nie jest ogłoszenie o sparingu' }} onNotatkaChange={ustawPowod} onPotwierdz={usun} />;
    case 'wycofaj':
      return <OknoPotwierdzenia {...wspolne} tytul={dogadany ? 'Rezygnujecie z tego sparingu?' : 'Wycofać zgłoszenie?'} potwierdzLabel={dogadany ? 'Rezygnujemy' : 'Wycofaj zgłoszenie'} wariant={dogadany ? 'destrukcyjny' : 'zwykly'} konsekwencje={dogadany ? ['Kapitan rywali i Twój skład dostaną powiadomienie.', 'Ogłoszenie wróci na listę.'] : undefined} onPotwierdz={() => void wykonaj(() => wycofajZgloszenie(s.id), 'Zgłoszenie wycofane')} />;
  }
}
