'use client';

/**
 * Ekran drużyny turniejowej — jedyne miejsce, w którym kapitan zarządza swoim
 * składem.
 *
 * DLACZEGO POWSTAŁ. Do 2026-09-20 kapitan widział link do swojej drużyny
 * DOKŁADNIE RAZ: na ekranie potwierdzenia zgłoszenia (`/turnieje/[id]/zglos`).
 * Kto zamknął kartę, nie odzyskiwał go nigdzie — pasek „Twoja drużyna" na
 * stronie turnieju pokazywał nazwę i najbliższy mecz, a jedyne inne miejsce
 * z tym linkiem był panel organizatora, do którego kapitan nie ma wstępu.
 * A ten link jest w module turniejowym całą pętlą wzrostu: turniej na
 * 12 drużyn to ~90 zawodników, z których każdy zakłada konto WYŁĄCZNIE
 * dlatego, że kapitan wysłał mu odnośnik.
 *
 * Operacje kapitańskie (dopisz zawodnika, zmień nazwę, wycofaj drużynę) były
 * napisane i przetestowane w `lib/turniejDruzyny.ts` od migracji `145` i nie
 * miały ani jednego przycisku poza panelem organizatora.
 *
 * Ekran jest publiczny (skład za ścianą logowania, jak wszędzie w module),
 * a przyciski kapitana pokazują się wyłącznie kapitanowi.
 */

import { zDopiskiemZrodla } from '@/lib/odslony';
import { slowoTurnieju } from '@/lib/rodzajTurnieju';
import OknoKoduQr from '@/components/turnieje/OknoKoduQr';
import { kwotaWpisowego, maWpisowe } from '@/lib/turniejWpisowe';
import { useAdmin } from '@/lib/admin';
import { useAdres, useAdresTurniejuWPasku, useSekcjaTurnieju } from '@/lib/useAdres';
import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Copy, Loader2, UserCog, Share2, UserPlus, Wallet,
  ChevronRight, Repeat, Settings2, CalendarDays, MapPin, QrCode,
  ClipboardList,
} from 'lucide-react';
import Header from '@/components/layout/Header';
import Button from '@/components/ui/Button';
import { useAuth } from '@/lib/auth';
import { useToast } from '@/lib/toast';
import RamkaTurnieju, { SZEROKOSC_TURNIEJU } from '@/components/turnieje/RamkaTurnieju';
import { usePotwierdzenie } from '@/lib/usePotwierdzenie';
import { getTurniej, getBlikTurnieju, getMojaOsobe, uprawnieniaTurnieju } from '@/lib/turnieje';
import {
  getDruzyna, getDruzyny, usunZawodnika, opuscDruzyne, updateDruzyne,
  usunDruzyne, zamienDruzyneWEkipe, mozeEdytowacSklad, ustawKapitana,
  dopiszZawodnikaDoDruzyny, czyProwadziWTurnieju,
  przygotujLinkiKapitanow, tekstLinkuKapitana,
} from '@/lib/turniejDruzyny';
import { getMecze, getAreny } from '@/lib/turniejMecze';
import { getZaproszeniaDruzyny } from '@/lib/turniejZaproszenia';
import { STATUS_DRUZYNY, etykietaTerminu, coTrafiDoProfilu } from '@/lib/turniejEtykiety';
import { sportEmoji } from '@/lib/sports';
import ZaprosZEkipyDialog from '@/components/turnieje/ZaprosZEkipyDialog';
import ProsbyDoRozpatrzenia from '@/components/turnieje/ProsbyDoRozpatrzenia';
import { getMojeProsby, zlozProsbe, anulujProsbe, przejmijWpis, odlaczKonto, type ProsbaDoDruzyny, type TypProsby } from '@/lib/turniejProsby';
import { getKodDruzyny, getMojaDruzyne, oznaczLinkiWyslane } from '@/lib/turniejDruzyny';
import { withCount } from '@/lib/plural';
import PokazJakToDziala from '@/components/turnieje/PokazJakToDziala';
import WklejListe from '@/components/turnieje/WklejListe';
import { kanonicznyOrigin } from '@/lib/powrotPoLogowaniu';
import KartaMeczu from '@/components/turnieje/KartaMeczu';
import { czyWolnyLos } from '@/lib/turniejWynik';
import type { Turniej, TurniejArena, TurniejDruzyna, TurniejMecz, TurniejOsoba } from '@/types';
import { kluczTurnieju as K, zPamieci } from '@/lib/turniejPamiec';
import EkranLadowania from '@/components/ui/EkranLadowania';

const inputCls =
  'w-full rounded-xl border border-slate-300 dark:border-slate-600 px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent dark:bg-slate-700 dark:text-slate-100';

export default function DruzynaClient() {
  const { id, druzynaId } = useParams<{ id: string; druzynaId: string }>();
  const jestAdmin = useAdmin();
  useAdresTurniejuWPasku(id);
  const sekcjaUrl = useSekcjaTurnieju(id) ?? 'turnieje';
  const router = useRouter();
  // Powrót ZAWSZE na turniej (2026-11-21): „‹ Drużyny” w ramce turnieju.
  const adresTurnieju = useAdres('turniej', id) ?? id;
  const { user, loading: ladujeSesje } = useAuth();
  const { toast } = useToast();
  const { potwierdz, oknoPotwierdzenia } = usePotwierdzenie();

  // Start z pamięci (`lib/turniejPamiec.ts`): drużyna otwarta z zakładki
  // „Drużyny” ma już na ekranie turniej, skład i mecze.
  const [startowe] = useState(() => {
    const t = zPamieci<Turniej | null>(K.turniej(id));
    const d = zPamieci<TurniejDruzyna | null>(K.druzyna(druzynaId))
      ?? zPamieci<TurniejDruzyna[]>(K.druzynyZeSkladem(id))?.find((x) => x.id === druzynaId);
    const m = zPamieci<TurniejMecz[]>(K.mecze(id));
    const wszystkie = zPamieci<TurniejDruzyna[]>(K.druzyny(id)) ?? zPamieci<TurniejDruzyna[]>(K.druzynyZeSkladem(id));
    if (!t || !d || d.turniejId !== id || !m || !wszystkie) return null;
    return { t, d, m, a: zPamieci<TurniejArena[]>(K.areny(id)) ?? [], nazwy: new Map(wszystkie.map((x) => [x.id, x.nazwa])) };
  });
  const [turniej, setTurniej] = useState<Turniej | null>(startowe?.t ?? null);
  const slowo = slowoTurnieju(turniej);
  const [druzyna, setDruzyna] = useState<TurniejDruzyna | null>(startowe?.d ?? null);
  const [mecze, setMecze] = useState<TurniejMecz[]>(startowe?.m ?? []);
  const [areny, setAreny] = useState<TurniejArena[]>(startowe?.a ?? []);
  // ZMIANA KAPITANA ZA PRZEŁĄCZNIKIEM (2026-11-28, zgłoszenie właściciela).
  // Zielone „Ustaw kapitanem” przy każdym zawodniku z kontem wyglądało jak
  // zadanie do zrobienia: kapitan, który właśnie przejął drużynę z linku,
  // widział je przy koledze, który dołączył chwilę wcześniej, i nie wiedział,
  // czy ma to kliknąć. Gdy drużyna ma kapitana, przycisk pojawia się dopiero
  // po „zmień” przy obecnym kapitanie.
  const [zmianaKapitana, setZmianaKapitana] = useState(false);
  const [nazwyDruzyn, setNazwyDruzyn] = useState<Map<string, string>>(() => startowe?.nazwy ?? new Map());
  const [zaproszonych, setZaproszonych] = useState<string[]>([]);
  const [blikTelefon, setBlikTelefon] = useState<string | null>(null);
  const [ladowanie, setLadowanie] = useState(!startowe);
  const [nieZnaleziono, setNieZnaleziono] = useState(false);

  const [noweImie, setNoweImie] = useState('');
  const [wkleja, setWkleja] = useState(false);
  const [dopisuje, setDopisuje] = useState(false);
  const [pokazZaproszenia, setPokazZaproszenia] = useState(false);
  // PROŚBY GRACZA (186): drużyna, w której zalogowany już gra w tym turnieju
  // (null = nigdzie), i jego czekające prośby.
  const [mojaWTurnieju, setMojaWTurnieju] = useState<TurniejDruzyna | null | undefined>(undefined);
  const [mojeProsby, setMojeProsby] = useState<ProsbaDoDruzyny[]>([]);
  const [wysylaProsbe, setWysylaProsbe] = useState(false);
  const [pokazUstawienia, setPokazUstawienia] = useState(false);
  const [nowaNazwa, setNowaNazwa] = useState(startowe?.d.nazwa ?? '');

  const wczytaj = useCallback(async () => {
    // Wszystko w jednej rundzie (2026-12-07). Były trzy po kolei: turniej,
    // potem drużyna, potem reszta, czyli trzykrotne czekanie na bazę przy
    // każdym wejściu i po każdej zmianie w składzie.
    const [t, d, m, a, wszystkie] = await Promise.all([
      getTurniej(id), getDruzyna(druzynaId), getMecze(id), getAreny(id), getDruzyny(id),
    ]);
    if (!t || !d || d.turniejId !== id) { setNieZnaleziono(true); return; }
    setTurniej(t);
    setDruzyna(d);
    setNowaNazwa(d.nazwa);
    setMecze(m);
    setAreny(a);
    setNazwyDruzyn(new Map(wszystkie.map((x) => [x.id, x.nazwa])));
  }, [id, druzynaId]);

  useEffect(() => {
    let aktualne = true;
    if (!startowe) setLadowanie(true);
    wczytaj()
      .catch(() => { if (aktualne) setNieZnaleziono(true); })
      .finally(() => { if (aktualne) setLadowanie(false); });
    return () => { aktualne = false; };
  }, [wczytaj, startowe]);

  // Zaproszenia i BLIK woła się „na wszelki wypadek": RLS i tak odda je
  // wyłącznie kapitanowi, więc nie trzeba wcześniej sprawdzać roli.
  useEffect(() => {
    if (!user) return;
    let aktualne = true;
    getZaproszeniaDruzyny(druzynaId)
      .then((z) => { if (aktualne) setZaproszonych(z.filter((x) => !x.dismissedAt).map((x) => x.userId)); })
      .catch(() => undefined);
    getBlikTurnieju(id)
      .then((b) => { if (aktualne) setBlikTelefon(b); })
      .catch(() => undefined);
    return () => { aktualne = false; };
  }, [user, id, druzynaId]);

  const odciskSkladu = druzyna
    ? `${druzyna.id}|${(druzyna.zawodnicy ?? []).map((z) => `${z.id}:${z.userId ?? ''}:${z.kapitan ? 'k' : ''}`).join(',')}`
    : '';
  useEffect(() => {
    if (!user) { setMojaWTurnieju(undefined); setMojeProsby([]); return; }
    let aktualne = true;
    getMojaDruzyne(id, user.id).then((d) => { if (aktualne) setMojaWTurnieju(d); }, () => { if (aktualne) setMojaWTurnieju(null); });
    getMojeProsby(id, user.id).then((p) => { if (aktualne) setMojeProsby(p); });
    return () => { aktualne = false; };
    // Po SKŁADZIE, nie po obiekcie drużyny: ekran wchodzi z pamięci, a potem
    // dostaje świeżą kopię tej samej drużyny, co odpalało oba zapytania drugi
    // raz bez żadnej zmiany. Przejęcie wpisu, odłączenie czy wyjście zmieniają
    // skład, więc dalej przeliczają „moją drużynę” (2026-12-07).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, id, odciskSkladu]);

  const wyslijProsbe = async (typ: TypProsby, zawodnikId?: string) => {
    if (!druzyna || !user) return;
    // Potwierdzenie przy prośbach z poważnym skutkiem (2026-11-27, test:
    // „prośba o wycofanie wysłała się od razu, bez potwierdzenia”).
    if (typ === 'wycofanie' || typ === 'kapitan') {
      const wynik = await potwierdz(typ === 'wycofanie'
        ? {
          tytul: `Poprosić o wycofanie drużyny ${druzyna.nazwa}?`,
          konsekwencje: ['Organizator dostanie prośbę i zdecyduje', `Po przyjęciu drużyna nie zagra w ${slowo.miejscownik}`, 'Dopóki organizator nie zdecyduje, prośbę możesz cofnąć'],
          potwierdzLabel: 'Wyślij prośbę',
          wariant: 'destrukcyjny',
          // Ta sama bramka co przy wycofaniu przez organizatora (2026-11-27).
          wpiszAby: druzyna.nazwa,
        }
        : {
          tytul: `Zostać kapitanem drużyny ${druzyna.nazwa}?`,
          konsekwencje: ['Organizator dostanie prośbę i zdecyduje', 'Kapitan prowadzi skład i dostaje powiadomienia drużyny'],
          potwierdzLabel: 'Wyślij prośbę',
        });
      if (wynik !== 'tak') return;
    }
    setWysylaProsbe(true);
    try {
      await zlozProsbe(druzyna.id, typ, { zawodnikId });
      setMojeProsby(await getMojeProsby(id, user.id));
      toast(typ === 'kapitan' ? 'Prośba wysłana do organizatora' : 'Prośba wysłana. Dostaniesz powiadomienie o decyzji');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się wysłać prośby', 'error');
    } finally {
      setWysylaProsbe(false);
    }
  };

  // „To ja” od razu, bez prośby (migracja `199`, decyzja właściciela
  // 2026-11-28). Potwierdzenie zostaje: kliknięcie przy cudzym nazwisku
  // przypisałoby komuś obcemu Twoje gole.
  const toJa = async (zawodnikId: string, imie: string) => {
    if (!druzyna || !user) return;
    const wynik = await potwierdz({
      tytul: `To Ty: ${imie}?`,
      konsekwencje: [
        `Wpis „${imie}” w drużynie ${druzyna.nazwa} zostanie przypięty do Twojego konta`,
        coTrafiDoProfilu(turniej?.sport),
        'Kapitan dostanie o tym informację i może to cofnąć',
      ],
      potwierdzLabel: 'Tak, to ja',
    });
    if (wynik !== 'tak') return;
    setWysylaProsbe(true);
    try {
      await przejmijWpis(zawodnikId);
      await wczytaj();
      setMojeProsby(await getMojeProsby(id, user.id));
      toast(`Jesteś w składzie drużyny ${druzyna.nazwa}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się przypisać', 'error');
    } finally {
      setWysylaProsbe(false);
    }
  };

  const odepnijKonto = async (zawodnikId: string, imie: string) => {
    const wynik = await potwierdz({
      tytul: `Odpiąć konto od wpisu „${imie}”?`,
      konsekwencje: ['Wpis zostaje w składzie razem z golami', 'Znika tylko powiązanie z kontem; ktoś inny może powiedzieć „to ja”'],
      potwierdzLabel: 'Odepnij konto',
      wariant: 'destrukcyjny',
    });
    if (wynik !== 'tak') return;
    try {
      await odlaczKonto(zawodnikId);
      await wczytaj();
      toast('Konto odpięte');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się odpiąć konta', 'error');
    }
  };

  const cofnijProsbe = async (typ: TypProsby, zawodnikId?: string) => {
    if (!druzyna || !user) return;
    const prosba = mojeProsby.find((p) => p.druzynaId === druzyna.id && p.typ === typ && (!zawodnikId || p.zawodnikId === zawodnikId));
    if (!prosba) return;
    try {
      await anulujProsbe(prosba.id);
      setMojeProsby(await getMojeProsby(id, user.id));
      toast('Prośba cofnięta');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się cofnąć prośby', 'error');
    }
  };

  const jestKapitanem = !!user && druzyna?.kapitanId === user.id;
  // Organizator prowadzi skład tak samo jak kapitan (decyzja z 2026-11-08):
  // drużyny dodane ręcznie w panelu nie mają kapitana, a organizator dostaje
  // składy na kartce i chce je wpisać sam. RLS przepuszczało go od `145`
  // (`czy_kapitan_druzyny()` obejmuje zarządzających), brakowało interfejsu.
  // „Organizator” na tym ekranie = każdy, kto zarządza drużynami: organizator,
  // admin i współorganizator z tym uprawnieniem (2026-12-03). Baza od 145
  // przepuszcza ich wszystkich (`czy_zarzadza_druzynami()`: nazwa, skład,
  // kapitan, wycofanie), a ekran pokazywał pola wyłącznie głównemu
  // organizatorowi, więc współorganizator nie miał jak np. poprawić nazwy.
  const [osobaTurnieju, setOsobaTurnieju] = useState<TurniejOsoba | null>(null);
  useEffect(() => {
    if (!user || !turniej?.id) { setOsobaTurnieju(null); return; }
    let aktualne = true;
    getMojaOsobe(turniej.id, user.id).then((o) => { if (aktualne) setOsobaTurnieju(o); }, () => undefined);
    return () => { aktualne = false; };
  }, [turniej?.id, user]);
  const jestOrganizatorem = !!user && !!turniej
    && uprawnieniaTurnieju(turniej, osobaTurnieju, user.id, jestAdmin).mozeZarzadzacDruzynami;
  const prowadziSklad = jestKapitanem || jestOrganizatorem;
  // PROWADZĄCY MECZE DOPISUJE (197, uwaga z turnieju 2026-11-28): przy stoliku
  // zjawia się zawodnik spoza listy. Prowadzący dostaje samo pole „Dopisz”:
  // bez usuwania, kapitana i zaproszeń, bo te są sprawą drużyny.
  const [prowadziMecze, setProwadziMecze] = useState(false);
  useEffect(() => {
    if (!user || prowadziSklad || !turniej?.id) { setProwadziMecze(false); return; }
    let aktualne = true;
    void czyProwadziWTurnieju(turniej.id).then((t) => { if (aktualne) setProwadziMecze(t); });
    return () => { aktualne = false; };
  }, [user, prowadziSklad, turniej?.id]);
  const mozeDopisac = prowadziSklad || prowadziMecze;
  const maKapitana = !!druzyna?.zawodnicy?.some((z) => z.kapitan);
  // „zmień” ma sens tylko, gdy jest komu przekazać: kapitanem zostaje
  // wyłącznie zawodnik z kontem.
  const moznaZmienicKapitana = !!druzyna?.zawodnicy?.some((z) => !z.kapitan && z.userId);
  // Kod dołączenia tylko dla tych, którzy mogą go rozsyłać (225).
  const [kodDruzyny, setKodDruzyny] = useState<string | null>(null);
  useEffect(() => {
    if (!prowadziSklad || !druzyna?.id) return;
    let aktualne = true;
    getKodDruzyny(druzyna.id).then((k) => { if (aktualne) setKodDruzyny(k); }, () => undefined);
    return () => { aktualne = false; };
  }, [prowadziSklad, druzyna?.id]);
  const link = typeof window !== 'undefined' && kodDruzyny
    ? `${kanonicznyOrigin(window.location.origin)}/t/${kodDruzyny}`
    : '';

  const kopiuj = async (tekst: string, etykieta = 'Link') => {
    try {
      await navigator.clipboard.writeText(tekst);
      toast(`${etykieta} skopiowany`);
    } catch {
      toast('Nie udało się skopiować', 'error');
    }
  };

  const wyslij = async () => {
    if (!druzyna || !turniej) return;
    const tekst = `Dołącz do drużyny ${druzyna.nazwa} w turnieju ${turniej.nazwa}, ${etykietaTerminu(turniej.dataStartu, turniej.godzinaStartu)}`;
    // Ten sam wzorzec co `udostepnijTurniej()`: arkusz systemowy tam, gdzie
    // jest, schowek wszędzie indziej. Na telefonie liczy się pierwsza droga —
    // link idzie prosto na WhatsAppa.
    if (navigator.share) {
      try {
        // `?z=link`: wejście z wysłanego zaproszenia w statystykach (migracja 217).
        await navigator.share({ title: druzyna.nazwa, text: tekst, url: zDopiskiemZrodla(link, 'link') });
        return;
      } catch {
        return; // anulowanie arkusza nie jest błędem
      }
    }
    await kopiuj(`${tekst}\n${zDopiskiemZrodla(link, 'link')}`, 'Zaproszenie');
  };

  const dopiszZawodnika = async () => {
    if (!druzyna || !turniej || noweImie.trim().length < 1) return;
    setDopisuje(true);
    try {
      await dopiszZawodnikaDoDruzyny(druzyna.id, noweImie.trim());
      setNoweImie('');
      await wczytaj();
      toast('Dopisany do składu');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się dopisać', 'error');
    } finally {
      setDopisuje(false);
    }
  };

  const dopiszListe = async (imiona: string[]) => {
    if (!druzyna) return;
    // Po kolei, nie naraz: kolejność z kartki zostaje, a limit składu baza
    // sprawdza przy każdym wpisie. Przerwana lista mówi, ile weszło.
    let dopisani = 0;
    try {
      for (const imie of imiona) { await dopiszZawodnikaDoDruzyny(druzyna.id, imie); dopisani += 1; }
      toast(`Dopisano ${withCount(dopisani, 'zawodnika', 'zawodników', 'zawodników')}`);
    } catch (e) {
      throw new Error(`Dopisano ${dopisani} z ${imiona.length}. ${e instanceof Error ? e.message : 'Nie udało się dopisać reszty.'}`);
    } finally {
      await wczytaj();
    }
  };

  const mianujKapitanem = async (zawodnikId: string, imie: string) => {
    if (!druzyna) return;
    // Przekazanie opaski zabiera ją obecnemu kapitanowi, więc pytamy.
    // Pierwszego kapitana (drużyna wpisana ręcznie) ustawia się bez pytania.
    const obecny = druzyna.zawodnicy?.find((z) => z.kapitan);
    if (obecny) {
      const wynik = await potwierdz({
        tytul: `Przekazać kapitana: ${imie}?`,
        konsekwencje: [
          jestKapitanem
            ? 'Przestaniesz prowadzić skład, zrobi to nowy kapitan'
            : `${obecny.imie} przestanie być kapitanem`,
        ],
        potwierdzLabel: 'Przekaż',
      });
      if (wynik !== 'tak') return;
    }
    try {
      await ustawKapitana(druzyna.id, zawodnikId);
      setZmianaKapitana(false);
      await wczytaj();
      toast(`${imie} jest kapitanem`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się ustawić kapitana', 'error');
    }
  };

  const usunZeSkladu = async (zawodnikId: string, imie: string) => {
    const wynik = await potwierdz({
      tytul: `Usunąć ${imie} ze składu?`,
      konsekwencje: ['Zawodnik zniknie z listy, ale może dołączyć ponownie linkiem'],
      potwierdzLabel: 'Usuń',
      wariant: 'destrukcyjny',
    });
    if (wynik !== 'tak') return;
    try {
      await usunZawodnika(zawodnikId);
      await wczytaj();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się usunąć', 'error');
    }
  };

  // OPUSZCZENIE DRUŻYNY (191, prośba właściciela 2026-11-27): zawodnik sam
  // wypisuje się ze składu. Kapitan też, wtedy drużyna zostaje bez kapitana.
  const opusc = async () => {
    if (!druzyna) return;
    const wynik = await potwierdz({
      tytul: `Opuścić drużynę ${druzyna.nazwa}?`,
      konsekwencje: [
        'Znikniesz ze składu tej drużyny',
        ...(jestKapitanem ? ['Drużyna zostanie bez kapitana: ktoś ze składu może poprosić o kapitanat, a skład prowadzi organizator'] : []),
        'Wrócisz tylko linkiem drużyny albo prośbą o dołączenie',
      ],
      potwierdzLabel: 'Opuść drużynę',
      wariant: 'destrukcyjny',
    });
    if (wynik !== 'tak') return;
    try {
      await opuscDruzyne(druzyna.id);
      toast('Nie jesteś już w składzie tej drużyny');
      setMojaWTurnieju(null);
      await wczytaj();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się opuścić drużyny', 'error');
    }
  };

  const zapiszNazwe = async () => {
    if (!druzyna || nowaNazwa.trim() === druzyna.nazwa) { setPokazUstawienia(false); return; }
    try {
      await updateDruzyne(druzyna.id, { nazwa: nowaNazwa.trim() });
      await wczytaj();
      setPokazUstawienia(false);
      toast('Nazwa zmieniona');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się zmienić nazwy', 'error');
    }
  };

  // LINK DLA KAPITANA Z EKRANU DRUŻYNY (2026-11-25): organizator nie musi
  // szukać go w Edytuj → Drużyny. Ta sama treść co przy komplecie linków.
  // Kod QR zamiast linku (2026-11-27): ten sam adres, do zeskanowania na hali.
  const [kodQr, setKodQr] = useState<{ tytul: string; opis: string; link: string; turniejId?: string; karta?: 'kapitan' | 'gracze' } | null>(null);
  const pokazQrKapitana = async () => {
    if (!druzyna) return;
    try {
      const linki = await przygotujLinkiKapitanow(id);
      const ten = linki.find((l) => l.druzynaId === druzyna.id && l.kod);
      if (!ten) { toast('Ta drużyna ma już kapitana', 'error'); return; }
      setKodQr({
        turniejId: druzyna.turniejId,
        karta: 'kapitan',
        tytul: `Kapitan drużyny ${druzyna.nazwa}`,
        opis: 'Kapitan skanuje kod aparatem telefonu, loguje się i przejmuje drużynę. Kod działa raz.',
        link: `${kanonicznyOrigin(window.location.origin)}/k/${ten.kod}`,
      });
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się przygotować kodu', 'error');
    }
  };

  const wyslijLinkKapitana = async () => {
    if (!druzyna || !turniej) return;
    try {
      const linki = await przygotujLinkiKapitanow(id);
      const ten = linki.find((l) => l.druzynaId === druzyna.id && l.kod);
      if (!ten) { toast('Ta drużyna ma już kapitana', 'error'); return; }
      const tekst = tekstLinkuKapitana(turniej.nazwa, ten, window.location.origin, adresTurnieju);
      if (navigator.share) {
        try { await navigator.share({ text: tekst }); } catch { return; /* anulowanie arkusza */ }
      } else {
        await kopiuj(tekst, 'Link dla kapitana');
      }
      // „Następny krok” organizatora nie liczy już tej drużyny jako niewysłanej.
      await oznaczLinkiWyslane([druzyna.id]).catch(() => undefined);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się przygotować linku', 'error');
    }
  };

  // WYCOFANIE (187): kapitan już nie wycofuje sam (i tak nie mógł: kasowanie
  // przepuszcza tylko organizatora, a przycisk udawał sukces). Organizator
  // wycofuje po wpisaniu nazwy drużyny.
  const wycofaj = async () => {
    if (!druzyna) return;
    const wynik = await potwierdz({
      tytul: `Wycofać drużynę ${druzyna.nazwa}?`,
      konsekwencje: [
        `Drużyna zniknie z listy uczestników ${slowo.dopelniacz}`,
        'Skład i zaproszenia przepadną',
        'Tego nie da się cofnąć',
      ],
      potwierdzLabel: 'Wycofaj drużynę',
      wariant: 'destrukcyjny',
      wpiszAby: druzyna.nazwa,
    });
    if (wynik !== 'tak') return;
    try {
      await usunDruzyne(druzyna.id);
      toast('Drużyna wycofana');
      router.push(`/${sekcjaUrl}/${id}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się wycofać drużyny', 'error');
    }
  };

  const wEkipe = async () => {
    if (!druzyna) return;
    const wynik = await potwierdz({
      tytul: 'Zamienić drużynę w ekipę?',
      konsekwencje: [
        'Powstanie nowa ekipa w Bojo z tą samą nazwą',
        'Zawodnicy z kontem trafią do niej od razu',
      ],
      potwierdzLabel: 'Zamień w ekipę',
    });
    if (wynik !== 'tak') return;
    try {
      const grupaId = await zamienDruzyneWEkipe(druzyna.id);
      toast('Ekipa założona 🎉');
      router.push(`/grupy/${grupaId}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się założyć ekipy', 'error');
    }
  };

  if (ladowanie || ladujeSesje) {
    return (
      <div className="flex min-h-screen flex-col bg-canvas">
        <Header />
        <EkranLadowania />
      </div>
    );
  }

  if (nieZnaleziono || !turniej || !druzyna) {
    return (
      <div className="flex min-h-screen flex-col bg-canvas">
        <Header />
        <main className="mx-auto w-full max-w-lg flex-1 px-4 py-16 text-center">
          <p className="font-medium text-ink">Nie ma takiej drużyny</p>
          <Link prefetch={false} href={`/${sekcjaUrl}/${id}`} className="mt-3 inline-block text-sm font-medium text-primary-600">
            Wróć do {slowo.dopelniacz}
          </Link>
        </main>
      </div>
    );
  }

  const zawodnicy = druzyna.zawodnicy ?? [];
  // Ukryty skład (223): baza oddaje obcemu pustą listę, a członkowi tylko jego
  // wpis. „Skład jeszcze pusty” byłoby wtedy nieprawdą.
  const skladNiewidoczny = turniej.skladUkryty && !mozeDopisac;
  const wolnoZmieniac = mozeEdytowacSklad(turniej, druzyna);
  const komplet = turniej.maxZawodnikow > 0 && zawodnicy.length >= turniej.maxZawodnikow;
  // Prosić może zalogowany, który nie gra jeszcze w żadnej drużynie turnieju
  // i nie prowadzi tego składu. O kapitana: drużyna bez kapitana, a proszący
  // gra w niej albo jeszcze nigdzie.
  const otwartyTurniej = turniej.status !== 'zakonczony' && turniej.status !== 'odwolany'
    && druzyna.status !== 'odrzucona' && druzyna.status !== 'wycofana';
  const mogeProsic = !!user && otwartyTurniej && !prowadziSklad && mojaWTurnieju === null;
  const mogeChciecKapitana = !!user && otwartyTurniej && !jestOrganizatorem && !druzyna.kapitanId
    && (mojaWTurnieju === null || mojaWTurnieju?.id === druzyna.id);
  // 187: nazwę zmienia organizator zawsze, kapitan według ustawienia turnieju.
  const mozeZmienicNazwe = jestOrganizatorem || turniej.kapitanZmieniaNazwe === 'zawsze'
    || (turniej.kapitanZmieniaNazwe === 'do_zamkniecia_zapisow' && (turniej.status === 'zapisy' || turniej.status === 'szkic'));
  const czekaProsba = (typ: TypProsby, zawodnikId?: string) =>
    mojeProsby.some((p) => p.druzynaId === druzyna.id && p.typ === typ && (!zawodnikId || p.zawodnikId === zawodnikId));
  const status = STATUS_DRUZYNY[druzyna.status];
  const naszeMecze = mecze.filter(
    (m) => m.druzynaAId === druzyna.id || m.druzynaBId === druzyna.id,
  );
  // Następny mecz tej drużyny: najpierw trwający, potem najbliższy
  // zaplanowany (wolne losy pomijamy, nikt w nich nie gra).
  const nastepnyMecz = naszeMecze
    .filter((m) => (m.status === 'trwa' || m.status === 'zaplanowany') && !czyWolnyLos(m))
    .sort((a, b) => (a.status === 'trwa' ? -1 : b.status === 'trwa' ? 1
      : (a.zaplanowanyAt ?? '9').localeCompare(b.zaplanowanyAt ?? '9') || a.numer - b.numer))[0];
  const poTurnieju = turniej.status === 'zakonczony';
  const arenyPoId = new Map(areny.map((a) => [a.id, a.nazwa]));
  const meczePoId = new Map(mecze.map((m) => [m.id, m]));

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Header />
      {/* STAŁA RAMKA (2026-11-25): ten sam nagłówek i zakładki co na stronie
          turnieju; zaznaczone „Drużyny”, a „‹ Drużyny” wraca do listy. */}
      <RamkaTurnieju
        turniej={turniej}
        adres={adresTurnieju}
        aktywna="druzyny"
        powrot={{ etykieta: 'Drużyny', href: `/${sekcjaUrl}/${adresTurnieju}?tab=druzyny` }}
      />
      <main className={`mx-auto w-full ${SZEROKOSC_TURNIEJU} flex-1 px-4 py-6`}>
        <div className="space-y-4 lg:mx-auto lg:max-w-2xl">

        <div>
          <div className="flex items-start gap-2">
            <h1 className="min-w-0 flex-1 font-display text-2xl font-bold text-ink">{druzyna.nazwa}</h1>
            <span className={`mt-1.5 shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${status.ton}`}>
              {status.label}
            </span>
          </div>
          <Link prefetch={false}
            href={`/${sekcjaUrl}/${id}`}
            className="mt-1 inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-slate-500 dark:text-slate-400 hover:text-ink"
          >
            <span>{sportEmoji(turniej.sport)} {turniej.nazwa}</span>
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="h-3.5 w-3.5" />{etykietaTerminu(turniej.dataStartu, turniej.godzinaStartu)}
            </span>
          </Link>
        </div>

        {/* ── Następny mecz — pierwsza odpowiedź dla zawodnika ──────────────
            Audyt 7 (2026-11-11): zawodnik przychodzi sprawdzić, kiedy i gdzie
            gra, a „Nasze mecze" leżały pod zaproszeniami, składem i BLIK-iem. */}
        {nastepnyMecz && (
          <div className="space-y-2">
            <h2 className="text-sm font-semibold text-slate-500">
              {nastepnyMecz.status === 'trwa' ? 'Gracie teraz' : 'Następny mecz'}
            </h2>
            <KartaMeczu
              mecz={nastepnyMecz}
              druzynyPoId={nazwyDruzyn}
              meczePoId={meczePoId}
              arenyPoId={arenyPoId}
              bezWyniku={turniej?.bezWynikow}
              onClick={() => router.push(`/${sekcjaUrl}/${id}/mecz/${nastepnyMecz.id}`)}
            />
          </div>
        )}
        {!nastepnyMecz && naszeMecze.length === 0 && !poTurnieju && (
          <p className="rounded-xl bg-slate-50 dark:bg-slate-800/60 px-4 py-3 text-sm text-slate-500 dark:text-slate-400">
            Terminarz jeszcze nie jest gotowy. Gdy organizator go ułoży, tu zobaczysz swój pierwszy mecz.
          </p>
        )}

        {/* Lista zawodników NAD zapraszaniem (2026-11-27): najpierw kto już jest. */}
        {/* ── Skład ─────────────────────────────────────────────────────── */}
        <div className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm">
          <h2 className="mb-2 text-sm font-semibold text-slate-500">
            {skladNiewidoczny ? 'Zawodnicy' : `Zawodnicy (${zawodnicy.length})`}
          </h2>

          {/* Roster is public since 209 (owner, 2026-12-10): "Gram w drużynie"
              led a player from a link to a login wall. */}
          {zawodnicy.length === 0 ? (
            <p className="py-4 text-center text-sm text-slate-400">
              {prowadziSklad
                ? 'Skład jest jeszcze pusty. Wyślij link zawodnikom albo dopisz ich niżej.'
                : skladNiewidoczny
                  ? 'Składy w tym turnieju nie są publiczne. Widzą je kapitan drużyny i organizator.'
                  : 'Skład jeszcze pusty.'}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-700">
              {zawodnicy.map((z) => (
                <li key={z.id} className="flex flex-wrap items-center gap-x-2 py-1">
                  {/* `flex-wrap` + imię co najmniej 45% wiersza: przy kilku
                      przyciskach (Odepnij konto, Ustaw kapitanem, Usuń)
                      schodzą one pod imię, zamiast ściskać je do „J…”. */}
                  {z.numer !== undefined && (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 dark:bg-slate-700 text-[11px] font-mono">
                      {z.numer}
                    </span>
                  )}
                  {/* Zawodnik z kontem prowadzi do profilu, dopisany z ręki
                      zostaje tekstem — ta sama reguła co w `KartaDruzyny`. */}
                  {z.userId ? (
                    <Link prefetch={false} href={`/gracz/${z.userId}`} className="flex min-h-[44px] min-w-[45%] flex-1 items-center gap-1 text-sm text-slate-700 dark:text-slate-200">
                      <span className="min-w-0 truncate">{z.imie}</span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
                    </Link>
                  ) : (
                    <span className="flex min-h-[44px] min-w-[45%] flex-1 items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                      <span className="min-w-0 truncate">{z.imie}</span>
                      <span className="shrink-0 text-xs text-slate-400">bez konta</span>
                    </span>
                  )}
                  {/* „To ja” przypina od razu (199). Stara czekająca prośba
                      `to_ja` sprzed migracji dalej da się cofnąć. */}
                  {mogeProsic && !z.userId && (
                    czekaProsba('to_ja', z.id) ? (
                      <button onClick={() => cofnijProsbe('to_ja', z.id)} className="shrink-0 px-2 text-xs text-blue-600" title="Cofnij prośbę">
                        czeka · cofnij
                      </button>
                    ) : (
                      <button
                        onClick={() => toJa(z.id, z.imie)}
                        disabled={wysylaProsbe}
                        className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-primary-700 hover:bg-primary-50"
                      >
                        To ja
                      </button>
                    )
                  )}
                  {/* Bezpiecznik do „To ja” bez zatwierdzenia: kapitan
                      i organizator odpinają konto od wpisu. Kapitana odpina
                      tylko organizator (baza pilnuje tego samego). */}
                  {prowadziSklad && z.userId && z.userId !== user?.id
                    && (jestOrganizatorem || z.userId !== druzyna.kapitanId) && (
                    <button
                      onClick={() => odepnijKonto(z.id, z.imie)}
                      className="shrink-0 px-2 text-xs font-medium text-slate-400 hover:text-red-600"
                    >
                      Odepnij konto
                    </button>
                  )}
                  {z.kapitan && <span className="shrink-0 text-xs text-slate-400">kapitan</span>}
                  {z.kapitan && prowadziSklad && wolnoZmieniac && moznaZmienicKapitana && (
                    <button
                      onClick={() => setZmianaKapitana((v) => !v)}
                      className="shrink-0 px-2 text-xs font-medium text-slate-500 hover:text-primary-700"
                    >
                      {zmianaKapitana ? 'anuluj' : 'zmień'}
                    </button>
                  )}
                  {prowadziSklad && wolnoZmieniac && !z.kapitan && z.userId && (!maKapitana || zmianaKapitana) && (
                    <button
                      onClick={() => mianujKapitanem(z.id, z.imie)}
                      className="shrink-0 px-2 text-xs font-medium text-primary-600"
                    >
                      Ustaw kapitanem
                    </button>
                  )}
                  {prowadziSklad && wolnoZmieniac && !z.kapitan && (
                    <button
                      onClick={() => usunZeSkladu(z.id, z.imie)}
                      className="shrink-0 px-2 text-xs font-medium text-slate-400 hover:text-red-600"
                    >
                      Usuń
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {user && wolnoZmieniac && zawodnicy.some((z) => z.userId === user.id) && (
            <button
              onClick={opusc}
              className="mt-2 inline-flex min-h-[40px] items-center text-sm font-medium text-slate-500 hover:text-red-600"
            >
              Opuść drużynę
            </button>
          )}

          {mozeDopisac && wolnoZmieniac && !komplet && wkleja && (
            <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-700">
              <WklejListe
                czego="zawodników" przyklad={'Jan Kowalski\nKuba Nowak\nBartek'} maxZnakow={60} minZnakow={1}
                istniejace={zawodnicy.map((z) => z.imie)}
                wolnychMiejsc={turniej.maxZawodnikow - zawodnicy.length}
                odmien={(n) => withCount(n, 'zawodnika', 'zawodników', 'zawodników')}
                onDodaj={dopiszListe}
                onAnuluj={() => setWkleja(false)}
              />
            </div>
          )}
          {mozeDopisac && wolnoZmieniac && !komplet && !wkleja && (
            <div className="mt-3 flex gap-2 border-t border-slate-100 dark:border-slate-700 pt-3">
              <input
                value={noweImie}
                onChange={(e) => setNoweImie(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') dopiszZawodnika(); }}
                placeholder="Imię i nazwisko"
                className={inputCls}
              />
              <Button onClick={dopiszZawodnika} disabled={dopisuje || noweImie.trim().length < 1} className="shrink-0 inline-flex items-center gap-1.5">
                {dopisuje ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                Dopisz
              </Button>
            </div>
          )}
          {mozeDopisac && wolnoZmieniac && !komplet && !wkleja && (
            <div>
              <button type="button" onClick={() => setWkleja(true)} className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-primary-600">
                <ClipboardList className="h-4 w-4" aria-hidden /> Wklej cały skład
              </button>
              <p className="text-xs text-slate-400">
                Dopisujesz kogoś bez konta. Gdy otworzy link do drużyny i się zaloguje, przejmie ten wpis.
              </p>
            </div>
          )}
          {mozeDopisac && komplet && (
            <p className="mt-3 border-t border-slate-100 dark:border-slate-700 pt-3 text-xs text-slate-400">
              Skład pełny ({turniej.maxZawodnikow} zawodników), nikogo więcej nie dopiszesz.
            </p>
          )}
          {/* ZAPRASZANIE NA DOLE LISTY (2026-11-27, uwaga właściciela): jedna
              całość z zawodnikami, bez licznika „1 z 40”, bo nie dążymy do
              wypełnienia składu, a limit to tylko górna granica. */}
          {prowadziSklad && wolnoZmieniac && (
            <div className="mt-3 space-y-3 border-t border-slate-100 pt-3 dark:border-slate-700">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Wyślij link zawodnikom. Kto go otworzy i się zaloguje, wybierze swoje imię
                z listy (przejmie wpis) albo dopisze się sam.
              </p>
              <PokazJakToDziala pokaz="zawodnik" />
              {/* ZAPROSZENIE BEZ GOŁEGO LINKU (2026-11-27, uwaga właściciela):
                  adres na ekranie nic nie mówi zawodnikowi, liczą się trzy
                  drogi: udostępnij, skopiuj, pokaż kod QR na hali. „Zaproś
                  z ekipy” na razie schowane. */}
              {/* Trzy w rzędzie dopiero od `sm`: na telefonie „Udostępnij”
                  z ikoną wystawało poza przycisk (2026-12-28). */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <Button onClick={wyslij} disabled={!link} className="col-span-2 min-h-[44px] whitespace-nowrap sm:col-span-1">
                  <Share2 className="h-4 w-4 shrink-0" /> Udostępnij
                </Button>
                <Button
                  variant="outline"
                  disabled={!link}
                  onClick={() => kopiuj(`Dołącz do drużyny ${druzyna.nazwa} w turnieju ${turniej.nazwa}, ${etykietaTerminu(turniej.dataStartu, turniej.godzinaStartu)}\n${link}`, 'Zaproszenie')}
                  className="min-h-[44px] whitespace-nowrap"
                >
                  <Copy className="h-4 w-4 shrink-0" /> Kopiuj
                </Button>
                <Button
                  variant="outline"
                  disabled={!link}
                  onClick={() => setKodQr({
                    turniejId: druzyna.turniejId,
                    karta: 'gracze',
                    tytul: `Dołącz do drużyny ${druzyna.nazwa}`,
                    opis: 'Zawodnik skanuje kod aparatem telefonu, loguje się i dołącza do składu.',
                    link,
                  })}
                  className="min-h-[44px] whitespace-nowrap"
                >
                  <QrCode className="h-4 w-4 shrink-0" /> Kod QR
                </Button>
              </div>
              {jestOrganizatorem && !druzyna.kapitanId && (
                <div className="space-y-1.5 rounded-xl border border-primary-200 bg-white p-3 dark:border-primary-900 dark:bg-slate-800">
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    Drużyna nie ma kapitana. Wyślij mu jednorazowy link: po zalogowaniu przejmie drużynę.
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Button variant="outline" onClick={wyslijLinkKapitana} className="min-h-[44px] whitespace-nowrap">
                      <UserCog className="h-4 w-4 shrink-0" /> Wyślij link dla kapitana
                    </Button>
                    <Button variant="outline" onClick={pokazQrKapitana} className="min-h-[44px] whitespace-nowrap">
                      <QrCode className="h-4 w-4 shrink-0" /> Kod QR dla kapitana
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Prośby gracza (186) ─────────────────────────────────────── */}
        {/* Kto nie ma linku od kapitana, prosi o miejsce; kapitan (albo
            organizator, gdy kapitana nie ma) dostaje powiadomienie. */}
        {user && prowadziSklad && (
          <ProsbyDoRozpatrzenia turniejId={id} userId={user.id} druzynaId={druzyna.id} onZmiana={() => { void wczytaj(); }} />
        )}
        {user && (mogeProsic || mogeChciecKapitana) && (
          <div className="space-y-2 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
            {mogeProsic && (
              czekaProsba('dolaczenie') ? (
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Prośba o dołączenie wysłana. Dostaniesz powiadomienie, gdy kapitan zdecyduje.{' '}
                  <button onClick={() => cofnijProsbe('dolaczenie')} className="font-medium text-primary-600">Cofnij prośbę</button>
                </p>
              ) : (
                <>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {skladNiewidoczny
                      ? 'Grasz w tej drużynie? Poproś kapitana o miejsce w składzie.'
                      : 'Grasz w tej drużynie? Jeśli jesteś na liście bez konta, kliknij „To ja” przy swoim imieniu. Jeśli Cię nie ma, poproś kapitana o miejsce.'}
                  </p>
                  <Button onClick={() => wyslijProsbe('dolaczenie')} disabled={wysylaProsbe || komplet} className="w-full">
                    {komplet ? 'Skład jest pełny' : 'Poproś o dołączenie'}
                  </Button>
                </>
              )
            )}
            {mogeChciecKapitana && (
              czekaProsba('kapitan') ? (
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Prośba o kapitana wysłana do organizatora.{' '}
                  <button onClick={() => cofnijProsbe('kapitan')} className="font-medium text-primary-600">Cofnij prośbę</button>
                </p>
              ) : (
                <Button variant="outline" onClick={() => wyslijProsbe('kapitan')} disabled={wysylaProsbe} className="w-full">
                  Chcę być kapitanem
                </Button>
              )
            )}
          </div>
        )}

        {/* ── Wpisowe ───────────────────────────────────────────────────── */}
        {maWpisowe(turniej) && jestKapitanem && (
          <div className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm">
            <h2 className="mb-1 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500">
              <Wallet className="h-4 w-4" /> Wpisowe
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {kwotaWpisowego(turniej) && <>{kwotaWpisowego(turniej)}:{' '}</>}
              {druzyna.wpisoweOplaconeAt
                ? <span className="font-medium text-primary-700">opłacone ✓</span>
                : <span>nieopłacone</span>}
            </p>
            {!druzyna.wpisoweOplaconeAt && (
              blikTelefon ? (
                <button
                  onClick={() => kopiuj(blikTelefon, 'Numer BLIK')}
                  className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-medium text-primary-600"
                >
                  BLIK: {blikTelefon} <Copy className="h-3.5 w-3.5" />
                </button>
              ) : (
                <p className="mt-1.5 text-xs text-slate-400">
                  Organizator nie podał jeszcze numeru BLIK.
                </p>
              )
            )}
          </div>
        )}

        {/* ── Nasze mecze ───────────────────────────────────────────────── */}
        {naszeMecze.length > 0 && (
          <div className="space-y-2">
            <h2 className="text-sm font-semibold text-slate-500">Wszystkie nasze mecze</h2>
            {naszeMecze.map((m) => (
              <KartaMeczu
                key={m.id}
                mecz={m}
                druzynyPoId={nazwyDruzyn}
                meczePoId={meczePoId}
                arenyPoId={arenyPoId}
                bezWyniku={turniej?.bezWynikow}
                onClick={() => router.push(`/${sekcjaUrl}/${id}/mecz/${m.id}`)}
              />
            ))}
          </div>
        )}

        {/* ── Po turnieju: drużyna zostaje ekipą ────────────────────────── */}
        {jestKapitanem && poTurnieju && (
          <button
            onClick={wEkipe}
            className="w-full rounded-2xl border border-primary-100 dark:border-primary-900 bg-primary-50/60 dark:bg-primary-950/30 p-4 text-left"
          >
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Repeat className="h-4 w-4" /> Zamień drużynę w ekipę
            </span>
            <span className="mt-0.5 block text-sm text-slate-600 dark:text-slate-300">
              Graliście razem, grajcie dalej. Zostanie Wam ekipa w Bojo z całym składem.
            </span>
          </button>
        )}

        {/* ── Ustawienia drużyny ────────────────────────────────────────── */}
        {(jestKapitanem || jestOrganizatorem) && wolnoZmieniac && (
          <div className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm">
            <button
              onClick={() => setPokazUstawienia((v) => !v)}
              aria-expanded={pokazUstawienia}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-ink"
            >
              <Settings2 className="h-4 w-4" /> Ustawienia drużyny
            </button>
            {pokazUstawienia && (
              <div className="mt-3 space-y-3 border-t border-slate-100 dark:border-slate-700 pt-3">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                    Nazwa drużyny
                  </label>
                  {mozeZmienicNazwe ? (
                    <div className="flex gap-2">
                      <input value={nowaNazwa} onChange={(e) => setNowaNazwa(e.target.value)} className={inputCls} />
                      <Button onClick={zapiszNazwe} disabled={nowaNazwa.trim().length < 2} className="shrink-0">Zapisz</Button>
                    </div>
                  ) : (
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      {druzyna.nazwa}. Nazwy nie da się już zmienić, napisz do organizatora turnieju.
                    </p>
                  )}
                </div>
                {jestOrganizatorem ? (
                  <button onClick={wycofaj} className="text-sm font-medium text-red-600 hover:text-red-700">
                    Wycofaj drużynę z {slowo.dopelniacz}
                  </button>
                ) : czekaProsba('wycofanie') ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Prośba o wycofanie wysłana. Organizator zdecyduje.{' '}
                    <button onClick={() => cofnijProsbe('wycofanie')} className="font-medium text-primary-600">Cofnij prośbę</button>
                  </p>
                ) : (
                  <button onClick={() => wyslijProsbe('wycofanie')} disabled={wysylaProsbe} className="text-sm font-medium text-red-600 hover:text-red-700">
                    Poproś organizatora o wycofanie drużyny
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Ktoś, kto nie jest kapitanem, ale jest w składzie — dla niego ten
            ekran jest podglądem, nie panelem. Jedna droga wyjścia zamiast
            ślepego zaułka. */}
        {!jestKapitanem && (
          <Link prefetch={false}
            href={`/${sekcjaUrl}/${id}`}
            className="flex items-center gap-2 rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 text-sm text-slate-600 dark:text-slate-300 shadow-sm"
          >
            <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
            <span className="min-w-0 flex-1">Terminarz, tabela i pozostałe drużyny</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
          </Link>
        )}
        </div>
      </main>

      {pokazZaproszenia && user && (
        <ZaprosZEkipyDialog
          druzynaId={druzyna.id}
          druzynaNazwa={druzyna.nazwa}
          userId={user.id}
          wSkladzieUserIds={zawodnicy.map((z) => z.userId).filter((x): x is string => !!x)}
          juzZaproszeni={zaproszonych}
          onClose={() => setPokazZaproszenia(false)}
          onZaproszeni={async (ile) => {
            setPokazZaproszenia(false);
            toast(ile > 0 ? `Wysłano ${ile === 1 ? 'zaproszenie' : 'zaproszenia'}` : 'Nikt nowy nie został zaproszony');
            const z = await getZaproszeniaDruzyny(druzynaId).catch(() => []);
            setZaproszonych(z.filter((x) => !x.dismissedAt).map((x) => x.userId));
          }}
        />
      )}
      {oknoPotwierdzenia}
      {kodQr && <OknoKoduQr {...kodQr} onZamknij={() => setKodQr(null)} />}
    </div>
  );
}
