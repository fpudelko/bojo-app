'use client';

// KODY QR TURNIEJU W JEDNYM OKNIE (2026-12-07, prośba właściciela): „QR
// w zależności od roli, swipe w lewo i w prawo”. Każdy widzi kod do strony
// turnieju i, gdy organizator ustawił link na ekranie (180), kod do zbiórki.
// Kto zarządza drużynami, dostaje jeszcze kod kapitana i kod dla graczy po
// wybraniu drużyny; gracz drużyny dostaje kod dla graczy swojej drużyny,
// żeby dopisać kolegę przy stoliku bez szukania linku.
//
// Przesuwanie robi `scroll-snap` przeglądarki, nie własny gest: działa
// palcem, kółkiem i klawiaturą, a przyciski u góry tylko przewijają do karty.
import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import KodQr from '@/components/ui/KodQr';
import { useBlokadaPrzewijania } from '@/lib/blokadaPrzewijania';
import { WARSTWA } from '@/lib/warstwy';
import { kanonicznyOrigin } from '@/lib/powrotPoLogowaniu';
import { useLinkPubliczny } from '@/lib/useLinkPubliczny';
import { track } from '@/lib/analytics';
import { zbiorkaTurnieju } from '@/lib/ekranTurnieju';
import { getDruzyny, getKodDruzyny, getMojaDruzyne, przygotujLinkiKapitanow, type LinkKapitana } from '@/lib/turniejDruzyny';
import type { Turniej, TurniejDruzyna } from '@/types';

export type KartaKodu = 'turniej' | 'kapitan' | 'gracze' | 'zbiorka';

/** Które karty widzi dana osoba, w kolejności przesuwania. */
export function kartyKodow(opcje: { zarzadzaDruzynami: boolean; maDruzyne: boolean; maZbiorke: boolean }): KartaKodu[] {
  return [
    'turniej',
    ...(opcje.zarzadzaDruzynami ? ['kapitan' as const] : []),
    ...(opcje.zarzadzaDruzynami || opcje.maDruzyne ? ['gracze' as const] : []),
    ...(opcje.maZbiorke ? ['zbiorka' as const] : []),
  ];
}

const ETYKIETY: Record<KartaKodu, string> = { turniej: 'Turniej', kapitan: 'Kapitan', gracze: 'Gracze', zbiorka: 'Zbiórka' };

const selectCls = 'mt-3 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-ink dark:border-slate-600 dark:bg-slate-900';

export default function OknoKodowTurnieju({ turniej, adres, userId, zarzadzaDruzynami, onZamknij }: {
  turniej: Turniej;
  adres: string;
  userId?: string;
  zarzadzaDruzynami: boolean;
  onZamknij: () => void;
}) {
  useBlokadaPrzewijania(true);
  const origin = kanonicznyOrigin(window.location.origin);
  const zbiorka = zbiorkaTurnieju(turniej);
  const publiczny = useLinkPubliczny(turniej, adres);

  // Drużyny: zarządzający widzi wszystkie, gracz tylko swoją.
  const [druzyny, setDruzyny] = useState<TurniejDruzyna[] | null>(null);
  const [mojaDruzyna, setMojaDruzyna] = useState<TurniejDruzyna | null>(null);
  useEffect(() => {
    let aktualne = true;
    if (zarzadzaDruzynami) {
      getDruzyny(turniej.id).then((d) => { if (aktualne) setDruzyny(d.filter((x) => x.status !== 'odrzucona' && x.status !== 'wycofana')); }, () => { if (aktualne) setDruzyny([]); });
    } else if (userId) {
      getMojaDruzyne(turniej.id, userId).then((d) => { if (aktualne) setMojaDruzyna(d); }, () => undefined);
    }
    return () => { aktualne = false; };
  }, [turniej.id, userId, zarzadzaDruzynami]);

  // Linki kapitanów nadaje funkcja w bazie (181) przy pierwszym otwarciu karty,
  // tak samo jak „Przygotuj linki” w panelu.
  const [kapitanowie, setKapitanowie] = useState<LinkKapitana[] | null>(null);
  const [bladKapitanow, setBladKapitanow] = useState<string | null>(null);

  const karty = kartyKodow({ zarzadzaDruzynami, maDruzyne: !!mojaDruzyna, maZbiorke: !!zbiorka });
  const [aktywna, setAktywna] = useState(0);
  const tasma = useRef<HTMLDivElement>(null);

  // Tournament report (migration 216): which codes were shown on a phone.
  // Once per card per opening, so swiping back and forth counts one display.
  const pokazane = useRef(new Set<KartaKodu>());
  useEffect(() => {
    const karta = karty[aktywna];
    if (!karta || pokazane.current.has(karta)) return;
    pokazane.current.add(karta);
    void track('turniej_kod_pokazany', { turniejId: turniej.id, karta });
  }, [aktywna, karty, turniej.id]);

  useEffect(() => {
    if (karty[aktywna] !== 'kapitan' || kapitanowie || bladKapitanow) return;
    przygotujLinkiKapitanow(turniej.id).then(setKapitanowie, (e: Error) => setBladKapitanow(e.message));
  }, [aktywna, karty, kapitanowie, bladKapitanow, turniej.id]);

  const [druzynaGraczy, setDruzynaGraczy] = useState('');
  const [druzynaKapitana, setDruzynaKapitana] = useState('');
  // Kod drużyny dopiero po jej wybraniu (225): lista drużyn go nie zawiera.
  const [kodGraczy, setKodGraczy] = useState<{ druzynaId: string; kod: string | null } | null>(null);
  const idGraczy = zarzadzaDruzynami ? druzynaGraczy : mojaDruzyna?.id ?? '';
  useEffect(() => {
    if (!idGraczy) return;
    let aktualne = true;
    getKodDruzyny(idGraczy).then(
      (k) => { if (aktualne) setKodGraczy({ druzynaId: idGraczy, kod: k }); },
      () => { if (aktualne) setKodGraczy({ druzynaId: idGraczy, kod: null }); },
    );
    return () => { aktualne = false; };
  }, [idGraczy]);

  const przewinDo = (i: number) => {
    const el = tasma.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
    setAktywna(i);
  };
  const poPrzewinieciu = () => {
    const el = tasma.current;
    if (!el || el.clientWidth === 0) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i !== aktywna) setAktywna(i);
  };

  const kod = (link: string, etykieta: string) => (
    <>
      <KodQr tekst={link} zrodlo="qr-telefon" etykieta={`Kod QR: ${etykieta}`} className="mx-auto mt-4 aspect-square w-full max-w-[18rem] rounded-xl" />
      <p className="mt-3 break-all font-mono text-xs text-slate-400">{link.replace(/^https?:\/\//, '')}</p>
    </>
  );
  const pusto = (tekst: string) => (
    <div className="mx-auto mt-4 flex aspect-square w-full max-w-[18rem] items-center justify-center rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-500 dark:border-slate-600 dark:text-slate-400">
      {tekst}
    </div>
  );

  const tresc = (k: KartaKodu) => {
    if (k === 'turniej') {
      return (
        <>
          <p className="text-sm text-slate-600 dark:text-slate-300">{publiczny.cykl
            ? `Zeskanuj aparatem w telefonie, żeby otworzyć stronę „${publiczny.nazwa}” ze wszystkimi kategoriami.`
            : 'Zeskanuj aparatem w telefonie, żeby otworzyć stronę turnieju.'}</p>
          {publiczny.gotowy ? kod(publiczny.link, publiczny.nazwa) : pusto('Przygotowuję kod…')}
        </>
      );
    }
    if (k === 'zbiorka' && zbiorka) {
      return (
        <>
          <p className="text-sm text-slate-600 dark:text-slate-300">{zbiorka.opis}</p>
          {kod(zbiorka.link, zbiorka.opis)}
        </>
      );
    }
    if (k === 'kapitan') {
      const wybrany = kapitanowie?.find((l) => l.druzynaId === druzynaKapitana);
      return (
        <>
          <p className="text-sm text-slate-600 dark:text-slate-300">Kapitan skanuje kod, loguje się i przejmuje drużynę. Kod działa raz.</p>
          {bladKapitanow ? pusto(bladKapitanow) : !kapitanowie ? pusto('Przygotowuję linki…') : kapitanowie.length === 0 ? pusto('Turniej nie ma jeszcze drużyn.') : (
            <>
              <select aria-label="Drużyna kapitana" value={druzynaKapitana} onChange={(e) => setDruzynaKapitana(e.target.value)} className={selectCls}>
                <option value="">Wybierz drużynę</option>
                {kapitanowie.map((l) => (
                  <option key={l.druzynaId} value={l.druzynaId}>{l.nazwa}{l.kod ? '' : ' (ma kapitana)'}</option>
                ))}
              </select>
              {!wybrany ? pusto('Wybierz drużynę, żeby pokazać jej kod.')
                : wybrany.kod ? kod(`${origin}/k/${wybrany.kod}`, `kapitan drużyny ${wybrany.nazwa}`)
                : pusto(`${wybrany.nazwa} ma już kapitana${wybrany.kapitan ? `: ${wybrany.kapitan}` : ''}.`)}
            </>
          )}
        </>
      );
    }
    if (k === 'gracze') {
      const lista = zarzadzaDruzynami ? druzyny : mojaDruzyna ? [mojaDruzyna] : [];
      const wybrana = zarzadzaDruzynami ? lista?.find((d) => d.id === druzynaGraczy) : mojaDruzyna;
      return (
        <>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Zawodnik skanuje kod i dopisuje się do składu{wybrana && !zarzadzaDruzynami ? ` drużyny ${wybrana.nazwa}` : ''}.
          </p>
          {zarzadzaDruzynami && (!lista ? pusto('Wczytuję drużyny…') : lista.length === 0 ? pusto('Turniej nie ma jeszcze drużyn.') : (
            <select aria-label="Drużyna graczy" value={druzynaGraczy} onChange={(e) => setDruzynaGraczy(e.target.value)} className={selectCls}>
              <option value="">Wybierz drużynę</option>
              {lista.map((d) => <option key={d.id} value={d.id}>{d.nazwa}</option>)}
            </select>
          ))}
          {wybrana ? (kodGraczy?.druzynaId !== wybrana.id ? pusto('Przygotowuję kod…')
            : kodGraczy.kod ? kod(`${origin}/t/${kodGraczy.kod}`, `gracze drużyny ${wybrana.nazwa}`)
            : pusto('Nie udało się pobrać kodu tej drużyny. Zamknij okno i spróbuj jeszcze raz.'))
            : zarzadzaDruzynami && lista && lista.length > 0 ? pusto('Wybierz drużynę, żeby pokazać jej kod.') : null}
        </>
      );
    }
    return null;
  };

  return (
    <div
      className={`fixed inset-0 flex items-center justify-center bg-black/60 p-4 ${WARSTWA.modal}`}
      onClick={onZamknij}
      role="dialog"
      aria-modal="true"
      aria-label={`Kody QR: ${turniej.nazwa}`}
    >
      <div
        className="relative w-full max-w-sm rounded-2xl bg-white py-6 text-center dark:bg-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onZamknij}
          aria-label="Zamknij"
          className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
        <h3 className="px-10 font-semibold text-ink">{turniej.nazwa}</h3>
        {karty.length > 1 && (
          <div role="tablist" aria-label="Rodzaj kodu" className="mx-6 mt-3 flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
            {karty.map((k, i) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={aktywna === i}
                onClick={() => przewinDo(i)}
                className={`min-h-[36px] flex-1 rounded-lg px-2 text-xs font-semibold transition-colors ${
                  aktywna === i ? 'bg-white text-ink shadow-sm dark:bg-slate-700' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {ETYKIETY[k]}
              </button>
            ))}
          </div>
        )}
        <div
          ref={tasma}
          onScroll={poPrzewinieciu}
          className="mt-4 flex snap-x snap-mandatory overflow-x-auto scrollbar-hide"
        >
          {karty.map((k) => (
            <section key={k} aria-label={ETYKIETY[k]} className="w-full shrink-0 snap-center px-6">
              {tresc(k)}
            </section>
          ))}
        </div>
        {karty.length > 1 && (
          <div className="mt-3 flex justify-center gap-1.5" aria-hidden="true">
            {karty.map((k, i) => (
              <span key={k} className={`h-1.5 rounded-full transition-all ${aktywna === i ? 'w-4 bg-primary-700' : 'w-1.5 bg-slate-300 dark:bg-slate-600'}`} />
            ))}
          </div>
        )}
        <div className="px-6">
          <button
            type="button"
            onClick={onZamknij}
            className="mt-3 min-h-[44px] w-full rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            Zamknij
          </button>
        </div>
      </div>
    </div>
  );
}
