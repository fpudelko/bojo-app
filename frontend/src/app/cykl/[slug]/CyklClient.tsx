'use client';

// Wspólna strona kilku turniejów jednej imprezy (223): link z plakatu, wybór
// kategorii, zgłoszenie drużyny.
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import CoverUpload from '@/components/ui/CoverUpload';
import { MapPin, Navigation, Phone, QrCode, Share2 } from 'lucide-react';
import Header from '@/components/layout/Header';
import EkranLadowania from '@/components/ui/EkranLadowania';
import OknoKoduQr from '@/components/turnieje/OknoKoduQr';
import { BiletZGrafika } from '@/components/turnieje/GrafikaTurnieju';
import EdycjaCyklu from '@/components/turnieje/EdycjaCyklu';
import PanelCyklu from '@/components/turnieje/PanelCyklu';
import WierszOrganizatora from '@/components/turnieje/WierszOrganizatora';
import { useAdmin } from '@/lib/admin';
import { useAuth } from '@/lib/auth';
import { czyPokazacOrganizatora, pobierzOrganizatora, type OrganizatorTurnieju } from '@/lib/organizatorTurnieju';
import { useToast } from '@/lib/toast';
import { zDopiskiemZrodla } from '@/lib/odslony';
import { adresZgloszeniaGoscia } from '@/lib/zgloszenieDruzyny';
import { sciezkaTurnieju } from '@/lib/rodzajTurnieju';
import { etykietaTerminu, miejsceTurnieju } from '@/lib/turniejEtykiety';
import { dniCyklu, getCyklPoSlugu, getTurniejeCyklu, linkDoCyklu, nazwaKategorii, setOkladkaCyklu, stanKategorii, zakresCyklu } from '@/lib/turniejCykle';
import type { Turniej, TurniejCykl } from '@/types';

const wielka = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function CyklClient({ slug }: { slug: string }) {
  const { user } = useAuth();
  const jestAdmin = useAdmin();
  const { toast } = useToast();
  const [cykl, setCykl] = useState<TurniejCykl | null>(null);
  const [turnieje, setTurnieje] = useState<Turniej[]>([]);
  const [organizator, setOrganizator] = useState<OrganizatorTurnieju | null>(null);
  const [stan, setStan] = useState<'laduje' | 'gotowe' | 'blad'>('laduje');
  const [qr, setQr] = useState(false);
  // Ustawienia w osobnej karcie (2026-12-28): organizator widzi najpierw to, co
  // widzą goście. Adres czytany po montażu, bo `useSearchParams` wywraca build.
  const [karta, setKarta] = useState<'info' | 'ustawienia'>('info');
  useEffect(() => {
    const zAdresu = () => setKarta(new URLSearchParams(window.location.search).get('tab') === 'ustawienia' ? 'ustawienia' : 'info');
    zAdresu();
    window.addEventListener('popstate', zAdresu);
    return () => window.removeEventListener('popstate', zAdresu);
  }, []);

  const pobierz = useCallback(async () => {
    const c = await getCyklPoSlugu(slug);
    const [lista, org] = c
      ? await Promise.all([getTurniejeCyklu(c.id), pobierzOrganizatora(c.organizatorId).catch(() => null)])
      : [[], null];
    return { c, lista, org };
  }, [slug]);
  const pokaz = useCallback(({ c, lista, org }: Awaited<ReturnType<typeof pobierz>>) => {
    setCykl(c);
    setTurnieje(lista);
    setOrganizator(org);
  }, []);

  useEffect(() => {
    let aktualne = true;
    (async () => {
      try {
        const dane = await pobierz();
        if (!aktualne) return;
        pokaz(dane);
        setStan('gotowe');
      } catch {
        if (aktualne) setStan('blad');
      }
    })();
    return () => { aktualne = false; };
  }, [pobierz, pokaz]);

  if (stan === 'laduje') {
    return <div className="flex min-h-screen flex-col bg-canvas"><Header /><EkranLadowania /></div>;
  }
  if (!cykl) {
    return (
      <div className="flex min-h-screen flex-col bg-canvas">
        <Header />
        <main className="mx-auto w-full max-w-lg flex-1 px-4 py-16 text-center">
          <h1 className="font-medium text-ink">{stan === 'blad' ? 'Nie udało się wczytać turnieju.' : 'Nie znaleziono turnieju.'}</h1>
          {stan === 'blad' ? (
            <button type="button" onClick={() => window.location.reload()} className="mt-2 min-h-[44px] text-sm text-primary-600">Spróbuj ponownie</button>
          ) : (
            <Link prefetch={false} href="/turnieje" className="mt-2 inline-block text-sm text-primary-600">Zobacz turnieje</Link>
          )}
        </main>
      </div>
    );
  }

  const zarzadza = jestAdmin || user?.id === cykl.organizatorId;
  const naKarte = (k: typeof karta) => {
    if (k === karta) return;
    window.history.pushState(null, '', `${window.location.pathname}${k === 'ustawienia' ? '?tab=ustawienia' : ''}`);
    setKarta(k);
    window.scrollTo({ top: 0 });
  };
  const link = linkDoCyklu(cykl.slug);
  const miejsce = miejsceTurnieju(cykl);
  const dojazd = cykl.miejsceAdres
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent([cykl.miejsceAdres, cykl.miasto].filter(Boolean).join(', '))}`
    : null;

  const udostepnij = async () => {
    const url = zDopiskiemZrodla(link, 'link');
    if (typeof navigator.share === 'function') {
      try { await navigator.share({ title: cykl.nazwa, url }); } catch { /* sheet cancelled */ }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast('Link skopiowany');
    } catch {
      toast('Nie udało się skopiować linku', 'error');
    }
  };
  const przycisk = 'inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-slate-700 px-3 text-sm font-semibold text-white hover:bg-slate-700';

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Header />
      <main className="mx-auto w-full max-w-2xl flex-1 space-y-5 px-4 pb-28 pt-6" data-cykl>
        {zarzadza && (
          <nav aria-label="Karty turnieju" className="flex gap-1">
            {([['info', 'Info i kategorie'], ['ustawienia', 'Ustawienia']] as const).map(([k, nazwa]) => (
              <button
                key={k}
                type="button"
                onClick={() => naKarte(k)}
                aria-current={karta === k ? 'page' : undefined}
                className={`inline-flex min-h-[44px] items-center rounded-[12px] px-3.5 text-sm transition-colors ${karta === k ? 'bg-primary-700 font-bold text-white' : 'font-semibold text-slate-200 hover:bg-slate-800'}`}
              >
                {nazwa}
              </button>
            ))}
          </nav>
        )}
        {zarzadza && karta === 'ustawienia' ? (
        <>
        <h1 className="font-display text-xl font-bold text-ink [overflow-wrap:anywhere]">{cykl.nazwa}</h1>
          <section className="rounded-[20px] border border-slate-700 bg-slate-800 p-4" aria-label="Ustawienia strony" data-ustawienia-cyklu>
            <h2 className="text-sm font-semibold text-slate-400">Ustawienia strony</h2>
            <p className="mb-3 mt-1 text-xs text-slate-400">Zdjęcie widać na górze strony imprezy i na liście turniejów.</p>
            <CoverUpload
              wariant="baner"
              bezPodgladu
              currentUrl={cykl.okladkaUrl}
              path={`cykle/${cykl.id}/cover`}
              onSaved={async (url) => {
                await setOkladkaCyklu(cykl.id, url);
                setCykl((c) => (c ? { ...c, okladkaUrl: url ?? undefined } : c));
              }}
            />
            <div className="mt-3 border-t border-slate-700 pt-3">
              <EdycjaCyklu cykl={cykl} onZapisano={(dane) => setCykl((c) => (c ? { ...c, ...dane } : c))} />
            </div>
          </section>

        {jestAdmin && (
          <PanelCyklu cykl={cykl} turnieje={turnieje} organizator={organizator?.nazwa ?? null} onZmiana={async () => pokaz(await pobierz())} />
        )}
        </>
        ) : (
        <>
        <div className="rounded-[20px] border border-slate-700 bg-slate-800 p-4">
          <BiletZGrafika url={cykl.okladkaUrl} opis={`Okładka: ${cykl.nazwa}`}>
          <p className="text-xs font-bold uppercase tracking-[0.06em] text-accent-500">{zakresCyklu(turnieje)}</p>
          <h1 className="mt-1 font-display text-[26px] font-extrabold leading-tight tracking-[-0.02em] text-white [overflow-wrap:anywhere]">{cykl.nazwa}</h1>
          </BiletZGrafika>
          {(miejsce || cykl.miejsceAdres) && (
            <div className="mt-3 flex items-start gap-2.5 border-t border-slate-700 pt-3 text-sm">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
              <div className="min-w-0 flex-1">
                {miejsce && <p className="font-semibold text-white">{miejsce}</p>}
                {cykl.miejsceAdres && <p className="text-xs text-slate-400">{cykl.miejsceAdres}</p>}
                {dojazd && (
                  <a href={dojazd} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-primary-600">
                    <Navigation className="h-4 w-4" aria-hidden /> Nawiguj
                  </a>
                )}
              </div>
            </div>
          )}
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => void udostepnij()} className={przycisk}>
              <Share2 className="h-4 w-4 text-primary-600" aria-hidden /> Udostępnij
            </button>
            <button type="button" onClick={() => setQr(true)} className={przycisk}>
              <QrCode className="h-4 w-4 text-primary-600" aria-hidden /> Kod QR
            </button>
          </div>
        </div>

        <div>
          <h2 className="font-display text-xl font-bold text-ink">Wybierz kategorię</h2>
          <p className="mt-0.5 text-sm text-slate-400">
            Drużynę zgłasza kapitan albo trener.{!user && ' Potrzebne będzie konto.'} W każdej kategorii możesz zgłosić jedną drużynę.
          </p>
        </div>

        {turnieje.length === 0 && <p className="text-sm text-slate-400">Organizator nie dodał jeszcze żadnej kategorii.</p>}
        {dniCyklu(turnieje).map((dzien) => (
          <section key={dzien.data} aria-label={etykietaTerminu(dzien.data)}>
            <h3 className="mb-2 text-sm font-semibold text-slate-400">{wielka(etykietaTerminu(dzien.data))}</h3>
            <ul className="space-y-2.5">
              {dzien.turnieje.map((t) => {
                const { opis, przyjmuje } = stanKategorii(t);
                const adres = sciezkaTurnieju(t.id, t);
                return (
                  <li key={t.id} className="rounded-[20px] border border-slate-700 bg-slate-800 p-4" data-kategoria>
                    <div className="flex items-start justify-between gap-3">
                      <Link prefetch={false} href={adres} className="min-w-0 flex-1">
                        <span className="block font-display text-lg font-extrabold leading-tight text-white [overflow-wrap:anywhere]">{nazwaKategorii(t)}</span>
                        <span className="mt-0.5 block text-sm text-slate-400">{t.godzinaStartu ? `Start ${t.godzinaStartu} · ` : ''}{opis}</span>
                      </Link>
                      <span className="shrink-0 font-display text-lg font-extrabold tabular-nums text-white">
                        {t.liczbaDruzyn ?? 0}<span className="font-semibold text-slate-400">/{t.maxDruzyn}</span>
                      </span>
                    </div>
                    <div className="mt-3 flex gap-2">
                      {przyjmuje && (
                        <Link
                          prefetch={false}
                          href={user ? `${adres}/zglos` : adresZgloszeniaGoscia(t.id)}
                          aria-label={`Zgłoś drużynę: ${nazwaKategorii(t)}`}
                          className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-accent-500 px-3 text-sm font-bold text-[#1a1205]"
                        >
                          Zgłoś drużynę
                        </Link>
                      )}
                      {user?.id === t.organizatorId ? (
                        <Link prefetch={false} href={`/turnieje/${t.id}/panel`} aria-label={`Panel: ${nazwaKategorii(t)}`} className={przycisk}>Panel</Link>
                      ) : (
                        <Link prefetch={false} href={adres} aria-label={`Szczegóły: ${nazwaKategorii(t)}`} className={przycisk}>Szczegóły</Link>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

        {cykl.telefonZgloszen && (
          <a href={`tel:${cykl.telefonZgloszen.replace(/[^\d+]/g, '')}`} className="flex min-h-[56px] items-center gap-3 rounded-2xl border border-slate-700 px-4 py-2.5 text-sm">
            <Phone className="h-4 w-4 shrink-0 text-primary-600" aria-hidden />
            <span><span className="block text-xs text-slate-400">Wolisz zgłosić telefonicznie?</span><span className="font-semibold text-white">{cykl.telefonZgloszen}</span></span>
          </a>
        )}
        {cykl.opis && (
          <div className="rounded-[20px] border border-slate-700 bg-slate-800 p-4">
            <h2 className="mb-1 text-sm font-semibold text-slate-400">O turnieju</h2>
            <p className="max-w-prose whitespace-pre-wrap text-base leading-6 text-slate-200">{cykl.opis}</p>
          </div>
        )}
        {organizator?.nazwa && czyPokazacOrganizatora(organizator.nazwa, cykl.organizatorWidoczny) && (
          <WierszOrganizatora id={cykl.organizatorId} nazwa={organizator.nazwa} avatar={organizator.avatar} />
        )}
        </>
        )}
      </main>
      {qr && <OknoKoduQr tytul={cykl.nazwa} opis="Po zeskanowaniu otwiera się lista kategorii z zapisami." link={link} onZamknij={() => setQr(false)} />}
    </div>
  );
}
