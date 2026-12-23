'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Phone } from 'lucide-react';
import { clsx } from 'clsx';
import Header from '@/components/layout/Header';
import Button from '@/components/ui/Button';
import EkranLadowania from '@/components/ui/EkranLadowania';
import { HideBottomNav } from '@/lib/bottomNavVisibility';
import { terazWPolsce } from '@/lib/czasPolski';
import { useWstecz } from '@/lib/historia';
import { linkTelefonu, przygotujTelefon } from '@/lib/telefon';
import { validateEmail } from '@/lib/validation';
import { DNI, dodajDni, dzienTygodnia, formatDnia, zlKrotko } from '@/lib/rezerwacjeObiektu';
import {
  DLUGOSCI, DLUGOSC_NAPIS, DNI_NAPRZOD, najblizszyWolnyDzien, wolneTerminy,
  type OfertaObiektu, type WybranyTermin, type ZrodloRezerwacji,
} from '@/lib/rezerwacjaGracza';
import { ETYKIETA, FOKUS, POLE } from './styl';
import { nazwaCzesci } from './SzczegolyRezerwacji';

const dlugiDzien = (d: string) => formatDnia(d, { weekday: 'long', day: 'numeric', month: 'long' });
const ten = (a: WybranyTermin | null, b: WybranyTermin) => !!a && a.boiskoId === b.boiskoId && a.data === b.data && a.od === b.od;

/**
 * The player's side of a venue: pick a day, a length and a free hour, leave
 * the contact the venue asks for, send. Phone first: one column, the form
 * opens under the hours; from `lg` up it stands beside them.
 */
export default function RezerwujTermin({ zrodlo, powrot, pokaz = false }: { zrodlo: ZrodloRezerwacji; powrot: string; pokaz?: boolean }) {
  const wstecz = useWstecz(powrot);
  const [teraz] = useState(() => terazWPolsce());
  const [oferta, setOferta] = useState<OfertaObiektu | null | undefined>(undefined);
  const [bladWczytania, setBladWczytania] = useState('');
  const [data, setData] = useState(teraz.data);
  const [poczatek, setPoczatek] = useState(teraz.data);
  const [minuty, setMinuty] = useState<number>(60);
  const [czesciowo, setCzesciowo] = useState<Record<string, boolean>>({});
  const [termin, setTermin] = useState<WybranyTermin | null>(null);
  const [pola, setPola] = useState({ nazwa: '', telefon: '', email: '', notatka: '' });
  const [blad, setBlad] = useState('');
  const [wTrakcie, setWTrakcie] = useState(false);
  const [wyslane, setWyslane] = useState<{ termin: WybranyTermin; status: 'prosba' | 'potwierdzona' } | null>(null);
  const formularz = useRef<HTMLFormElement>(null);
  const potwierdzenie = useRef<HTMLHeadingElement>(null);

  const wczytaj = useCallback(async () => {
    try { setOferta(await zrodlo.wczytaj()); } catch (e) { setBladWczytania(e instanceof Error ? e.message : 'Nie udało się wczytać terminów.'); }
  }, [zrodlo]);
  useEffect(() => { void wczytaj(); }, [wczytaj]);
  useEffect(() => { if (wyslane) { window.scrollTo({ top: 0 }); potwierdzenie.current?.focus(); } }, [wyslane]);

  const terminy = useMemo(() => (oferta?.boiska ?? []).map((b) => ({
    boisko: b, lista: wolneTerminy(oferta!, b, data, minuty, !!czesciowo[b.id], teraz),
  })), [oferta, data, minuty, czesciowo, teraz]);
  const pusto = terminy.every((t) => t.lista.length === 0);
  const najblizszy = useMemo(
    () => (oferta && pusto ? najblizszyWolnyDzien(oferta, data, minuty, teraz) ?? najblizszyWolnyDzien(oferta, teraz.data, minuty, teraz) : null),
    [oferta, pusto, data, minuty, teraz],
  );

  if (bladWczytania || oferta === null) {
    return <div className="flex min-h-screen flex-col bg-canvas"><Header /><main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 text-center">
      <p className="text-white">{bladWczytania || 'Tego obiektu nie można zarezerwować przez Bojo.'}</p><Link href={powrot} className="font-semibold text-accent-500">Wróć do obiektu</Link></main></div>;
  }
  if (!oferta) return <div className="flex min-h-screen flex-col bg-canvas"><Header /><EkranLadowania /></div>;

  const { wymagaTelefonu, wymagaEmail, autoPotwierdzanie } = oferta.ustawienia;
  const boiskoTerminu = (t: WybranyTermin) => nazwaCzesci(oferta.boiska.find((b) => b.id === t.boiskoId), t.czesc);
  const wybierzDzien = (d: string) => {
    setData(d); setTermin(null); setBlad('');
    if (d < poczatek || d > dodajDni(poczatek, 6)) setPoczatek(d);
  };
  const wybierz = (t: WybranyTermin) => {
    setTermin(t); setBlad('');
    if (!window.matchMedia('(min-width: 1024px)').matches) {
      requestAnimationFrame(() => formularz.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  };
  const pole = (k: keyof typeof pola) => ({
    value: pola[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { setPola({ ...pola, [k]: e.target.value }); setBlad(''); },
  });

  const wyslij = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!termin) return;
    try {
      if (!pola.nazwa.trim()) throw new Error('Podaj imię albo nazwę ekipy.');
      if (wymagaTelefonu && !pola.telefon.trim()) throw new Error('Podaj numer telefonu.');
      const telefon = przygotujTelefon(pola.telefon) ?? '';
      const email = wymagaEmail || pola.email.trim() ? validateEmail(pola.email) : '';
      setWTrakcie(true);
      const { status } = await zrodlo.popros({ ...termin, nazwa: pola.nazwa, telefon, email, notatka: pola.notatka });
      setWyslane({ termin, status });
      setTermin(null);
      void wczytaj();
    } catch (err) {
      setBlad(err instanceof Error ? err.message : 'Nie udało się wysłać prośby.');
      void wczytaj();
    } finally { setWTrakcie(false); }
  };

  const strzalka = clsx('grid h-14 w-10 shrink-0 place-items-center rounded-xl text-[#9dbfab] hover:bg-white/[0.06] hover:text-white disabled:opacity-30', FOKUS);
  const ostatni = dodajDni(teraz.data, DNI_NAPRZOD);

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <HideBottomNav />
      <Header />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-16 pt-5 lg:pt-8">
        <button type="button" onClick={wstecz} className={clsx('mb-3 inline-flex items-center gap-1.5 rounded-md text-sm text-[#9dbfab] hover:text-white', FOKUS)}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />{pokaz ? 'Panel obiektu' : 'Obiekt'}
        </button>
        <h1 className="font-display text-3xl font-bold leading-tight text-white">{oferta.nazwa}</h1>
        <p className="mt-1 text-[15px] text-[#9dbfab]">{oferta.adres}</p>

        {wyslane ? (
          <section className="mt-6 max-w-xl rounded-2xl bg-[#0b2a1a] p-6" aria-live="polite">
            <CheckCircle2 className="h-9 w-9 text-[#44be80]" aria-hidden="true" />
            <h2 ref={potwierdzenie} tabIndex={-1} className="mt-3 text-2xl font-bold text-white focus:outline-none">{wyslane.status === 'prosba' ? 'Prośba wysłana' : 'Termin jest Twój'}</h2>
            <p className="mt-3 text-lg font-semibold text-white first-letter:uppercase">{dlugiDzien(wyslane.termin.data)}, <span className="tabular-nums">{wyslane.termin.od}–{wyslane.termin.do}</span></p>
            <p className="text-[15px] text-[#cfe3d7]">{boiskoTerminu(wyslane.termin)}, {zlKrotko(wyslane.termin.cenaGrosze)} na miejscu</p>
            <p className="mt-4 text-[15px] leading-relaxed text-[#cfe3d7]">
              {wyslane.status === 'potwierdzona' ? 'Obiekt ma już Twoją rezerwację w grafiku.'
                : `Obiekt ma do 48 godzin na odpowiedź. Do tego czasu trzymamy dla Ciebie ten termin. ${pola.email.trim() ? 'Decyzja przyjdzie na Twój e-mail.' : 'Obiekt odezwie się do Ciebie.'}`}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              {pokaz && <Link href="/admin/rezerwacje/pokaz" className="inline-flex h-11 items-center rounded-xl bg-accent-500 px-4 text-sm font-bold text-[#1a1205] hover:bg-accent-400">Zobacz w grafiku obiektu</Link>}
              <Button variant="outline" className="h-11" onClick={() => setWyslane(null)}>Zarezerwuj kolejny termin</Button>
            </div>
          </section>
        ) : (
          <div className="mt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
            <div>
              <div className="flex items-center gap-1">
                <button type="button" className={strzalka} aria-label="Wcześniejsze dni" disabled={poczatek <= teraz.data}
                  onClick={() => setPoczatek(dodajDni(poczatek, -7) < teraz.data ? teraz.data : dodajDni(poczatek, -7))}><ChevronLeft className="h-5 w-5" /></button>
                <div role="radiogroup" aria-label="Dzień" className="grid min-w-0 flex-1 grid-cols-7 gap-1">
                  {Array.from({ length: 7 }, (_, i) => dodajDni(poczatek, i)).map((d) => (
                    <button key={d} type="button" role="radio" aria-checked={d === data} aria-label={dlugiDzien(d)} disabled={d > ostatni} onClick={() => wybierzDzien(d)}
                      className={clsx('flex h-14 flex-col items-center justify-center rounded-xl transition-colors disabled:opacity-30', FOKUS,
                        d === data ? 'bg-[#f2f7f4] text-[#061d12]' : 'text-white hover:bg-white/[0.06]')}>
                      <span className={clsx('text-xs', d === data ? 'text-[#2a5f43]' : 'text-[#9dbfab]')}>{d === teraz.data ? 'dziś' : DNI[dzienTygodnia(d) - 1]}</span>
                      <span className="text-lg font-bold tabular-nums leading-tight">{Number(d.slice(8))}</span>
                    </button>
                  ))}
                </div>
                <button type="button" className={strzalka} aria-label="Późniejsze dni" disabled={dodajDni(poczatek, 7) > ostatni} onClick={() => setPoczatek(dodajDni(poczatek, 7))}><ChevronRight className="h-5 w-5" /></button>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-white first-letter:uppercase">{dlugiDzien(data)}</h2>
                <div role="radiogroup" aria-label="Jak długo" className="flex w-full gap-1 rounded-xl bg-[#0b2a1a] p-1 sm:w-auto">
                  {DLUGOSCI.map((m) => (
                    <button key={m} type="button" role="radio" aria-checked={m === minuty} onClick={() => { setMinuty(m); setTermin(null); }}
                      className={clsx('h-10 flex-1 whitespace-nowrap rounded-lg px-2.5 text-sm font-medium transition-colors', FOKUS, m === minuty ? 'bg-[#2a5f43] text-white' : 'text-[#9dbfab] hover:text-white')}>{DLUGOSC_NAPIS[m]}</button>
                  ))}
                </div>
              </div>

              {pusto && (
                <div className="mt-6 rounded-2xl bg-[#0b2a1a] p-5">
                  <p className="font-semibold text-white">Tego dnia nie ma już wolnych godzin.</p>
                  {najblizszy && <button type="button" onClick={() => wybierzDzien(najblizszy)} className={clsx('mt-2 rounded-md text-[15px] font-semibold text-accent-500 hover:text-accent-400', FOKUS)}>Najbliższy wolny dzień: {formatDnia(najblizszy, { weekday: 'long', day: 'numeric', month: 'long' })}</button>}
                </div>
              )}

              {terminy.map(({ boisko, lista }) => (lista.length > 0 || (boisko.czesci > 1 && !pusto) ? (
                <section key={boisko.id} className="mt-7" aria-label={boisko.nazwa}>
                  <div className="mb-2.5 flex min-h-9 items-center justify-between gap-3">
                    <h3 className="min-w-0 truncate text-[17px] font-semibold text-white">{boisko.nazwa}</h3>
                    {boisko.czesci > 1 && (
                      <div role="radiogroup" aria-label={`${boisko.nazwa}: ile boiska`} className="flex shrink-0 gap-1 rounded-lg bg-[#0b2a1a] p-0.5">
                        {[[false, 'Całe'], [true, boisko.czesci === 2 ? 'Połowa' : `1/${boisko.czesci}`]].map(([v, n]) => (
                          <button key={String(n)} type="button" role="radio" aria-checked={!!czesciowo[boisko.id] === v}
                            onClick={() => { setCzesciowo({ ...czesciowo, [boisko.id]: v as boolean }); if (termin?.boiskoId === boisko.id) setTermin(null); }}
                            className={clsx('h-9 rounded-md px-3 text-sm font-medium', FOKUS, !!czesciowo[boisko.id] === v ? 'bg-[#2a5f43] text-white' : 'text-[#9dbfab] hover:text-white')}>{n}</button>
                        ))}
                      </div>
                    )}
                  </div>
                  {lista.length === 0 ? <p className="text-[15px] text-[#9dbfab]">Wszystko zajęte. Sprawdź drugą opcję.</p> : (
                    <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                      {lista.map((t) => (
                        <button key={t.od} type="button" aria-pressed={ten(termin, t)} onClick={() => wybierz(t)} aria-label={`${boisko.nazwa}, ${t.od} do ${t.do}, ${zlKrotko(t.cenaGrosze)}`}
                          className={clsx('flex h-14 flex-col items-center justify-center rounded-xl border transition-colors', FOKUS,
                            ten(termin, t) ? 'border-accent-500 bg-accent-500 text-[#1a1205]' : 'border-[#2a5f43] text-white hover:border-[#44be80] hover:bg-white/[0.04]')}>
                          <span className="font-bold tabular-nums leading-tight">{t.od}</span>
                          <span className={clsx('text-xs tabular-nums', ten(termin, t) ? 'text-[#3d2c05]' : 'text-[#9dbfab]')}>{zlKrotko(t.cenaGrosze)}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              ) : null))}
            </div>

            <div className="mt-8 lg:mt-0">
              {termin ? (
                <form ref={formularz} noValidate onSubmit={(e) => void wyslij(e)} className="scroll-mt-20 rounded-2xl bg-[#0b2a1a] p-5 lg:sticky lg:top-24">
                  <p className="text-lg font-bold leading-snug text-white first-letter:uppercase">{dlugiDzien(termin.data)}</p>
                  <p className="text-[15px] text-[#cfe3d7]"><span className="tabular-nums">{termin.od}–{termin.do}</span>, {boiskoTerminu(termin)}</p>
                  <p className="mt-2 flex items-baseline gap-2"><span className="font-display text-3xl font-bold tabular-nums text-white">{zlKrotko(termin.cenaGrosze)}</span><span className="text-sm text-[#9dbfab]">płacisz na miejscu</span></p>
                  <div className="mt-5 space-y-4">
                    <div><label htmlFor="rez-nazwa" className={ETYKIETA}>Imię albo nazwa ekipy</label><input id="rez-nazwa" className={POLE} maxLength={80} autoComplete="name" {...pole('nazwa')} /></div>
                    <div><label htmlFor="rez-tel" className={ETYKIETA}>Telefon{!wymagaTelefonu && ' (nieobowiązkowo)'}</label><input id="rez-tel" type="tel" className={POLE} maxLength={20} autoComplete="tel" {...pole('telefon')} /></div>
                    <div><label htmlFor="rez-mail" className={ETYKIETA}>E-mail{!wymagaEmail && ' (nieobowiązkowo)'}</label><input id="rez-mail" type="email" className={POLE} maxLength={100} autoComplete="email" {...pole('email')} /></div>
                    <div><label htmlFor="rez-notatka" className={ETYKIETA}>Wiadomość do obiektu (nieobowiązkowo)</label><textarea id="rez-notatka" rows={2} maxLength={500} className={clsx(POLE, 'h-auto py-2.5')} {...pole('notatka')} /></div>
                  </div>
                  {blad && <p role="alert" className="mt-4 text-[15px] text-red-300">{blad}</p>}
                  <Button type="submit" variant="accent" className="mt-5 h-12 w-full text-base" isLoading={wTrakcie}>{autoPotwierdzanie ? 'Zarezerwuj' : 'Wyślij prośbę'}</Button>
                  <p className="mt-3 text-[13px] leading-relaxed text-[#9dbfab]">{!autoPotwierdzanie && 'Obiekt potwierdza każdą rezerwację. '}Twoje dane trafią do obiektu, żeby mógł obsłużyć rezerwację.</p>
                </form>
              ) : !pusto && (
                <p className="hidden rounded-2xl bg-[#0b2a1a] p-5 text-[15px] leading-relaxed text-[#cfe3d7] lg:block">Wybierz wolną godzinę, a tu dokończysz rezerwację.</p>
              )}
              {oferta.telefon && (
                <p className="mt-5 text-[15px] text-[#9dbfab]"><a href={linkTelefonu(oferta.telefon)} className="inline-flex items-center gap-2 hover:text-white"><Phone className="h-4 w-4" aria-hidden="true" />Wolisz zadzwonić? {oferta.telefon}</a></p>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
