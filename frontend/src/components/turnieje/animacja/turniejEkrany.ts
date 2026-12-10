/**
 * Znaczniki ekranów telefonu w animacji turnieju (trzy perspektywy).
 *
 * Wzorem `home/landing/hero/heroEkrany.ts`: to OBRAZEK aplikacji, nie jej
 * interfejs, więc zwykły łańcuch HTML wstawiany po zamontowaniu i sterowany
 * DOM-em przez `turniejSilnik.ts`. Łańcuch jest stały (bez danych
 * użytkownika), jedyna wartość zmienna to data z `lib/datyHero.ts`, więc
 * `innerHTML` nie otwiera drogi do wstrzyknięcia.
 *
 * Klasy pochodzą z `hero.css` (ten sam telefon co animacja meczu); to, czego
 * animacja meczu nie miała (tabela grupy, terminarz, wynik na żywo), dokłada
 * `turniej-animacja.css` z tym samym prefiksem `.ha`. Identyfikatory mają
 * prefiks `t`, ikony biorą sprite `SPRITE_IKON` z animacji meczu.
 *
 * Postacie: organizator Marek Sikora („M”), kapitan Tomek Zieliński („T”),
 * zawodnik Filip Jankowski („F”). Turniej „Puchar Rataj”, drużyna kapitana
 * i zawodnika „Rataje Ballers”.
 */
import type { DatyHero } from '@/lib/datyHero';

const ic = (n: string, c = '') => `<svg class="i ${c}"><use href="#ha-ic-${n}"/></svg>`;
const pasek = (av: string, dzwonek = '') =>
  `<div class="ab"><span class="lg">bojo</span><i class="sp"></i><span class="bell">${ic('bell')}${dzwonek}</span><span class="av">${av}</span></div>`;
const tytul = (nazwa: string, zakladki: string[], aktywna: number) =>
  `<div class="ttl"><h2>${ic('back')}${nazwa}</h2><div class="tabs">${zakladki
    .map((z, i) => `<span${i === aktywna ? ' class="on"' : ''}>${z}</span>`).join('')}</div></div>`;
const ZAKLADKI_ORG = ['Info', 'Drużyny', 'Terminarz', 'Prowadź', 'Ustawienia'];
const ZAKLADKI_GRACZ = ['Info', 'Drużyny', 'Terminarz', 'Tabela', 'Na żywo'];
const nawigacja = `<div class="bn"><span>${ic('cal')}Mecze</span><span>${ic('comp')}Szukaj</span><span style="opacity:0">.</span><span>${ic('chat')}Rozmowy</span><span>${ic('users')}Ekipy</span><div class="fab">${ic('plus')}</div></div>`;

/** Wiersz tabeli grupy: miejsce, drużyna, mecze, bramki, punkty. */
const wierszTabeli = (m: number, n: string, mm: string, b: string, p: string, klasa = '') =>
  `<div class="tt-tw ${klasa}"><span>${m}</span><span class="nz">${n}</span><span>${mm}</span><span>${b}</span><b>${p}</b></div>`;
const naglowekTabeli = '<div class="tt-tw hd"><span>#</span><span class="nz">Drużyna</span><span>M</span><span>B</span><b>Pkt</b></div>';

export function turniejEkranyHtml(d: DatyHero): string {
  return `
  <div class="scr on" id="t-o1">
    ${pasek('M')}
    <div class="ttl" style="padding-bottom:12px"><h2>${ic('back')}Nowy turniej</h2></div>
    <div class="vp"><div class="in" id="to1-in">
      <span class="lbl" style="margin-top:2px">Nazwa turnieju *</span>
      <div class="inp" id="to-nazwa"><span class="v"></span></div>
      <span class="lbl">Sport</span>
      <div class="chips" style="flex-wrap:nowrap;overflow:hidden"><span class="chip on">⚽ Piłka nożna</span><span class="chip">🏐 Siatkówka</span><span class="chip">🏀</span></div>
      <span class="lbl">Data startu *</span>
      <div class="sel" id="to-data"><span class="v"></span>${ic('chev')}</div>
      <span class="lbl">Format</span>
      <div class="chips"><span class="chip" id="to-f1">Grupy → puchar</span><span class="chip" id="to-f2">Puchar</span><span class="chip" id="to-f3">Liga</span></div>
      <div class="hint" id="to-fopis">&nbsp;</div>
      <span class="lbl">Maks. drużyn</span>
      <div class="stepper"><span>–</span><b id="to-max"></b><span id="to-plus">+</span></div>
    </div></div>
    <div class="foot"><div class="btn" id="to-pub">Opublikuj turniej</div></div>
    <div class="toast" id="to-toast" style="top:66px">${ic('check', 's')}Turniej jest ogłoszony</div>
  </div>

  <div class="scr" id="t-o2">
    ${pasek('M', '<em id="to2-bell">1</em>')}
    ${tytul('Puchar Rataj', ZAKLADKI_ORG, 1)}
    <div class="vp"><div class="in" id="to2-in">
      <div class="card cnt"><div class="big" id="to2-big"></div><div class="bar" id="to2-barw"><i id="to2-bar"></i></div><div class="left" id="to2-left"></div></div>
      <div class="card tt-prosba" id="to2-prosba">
        <div class="tt-ph">${ic('uplus', 's')}Zgłoszenie czeka na akceptację</div>
        <div class="tt-r"><span class="ai" style="background:#4E6A8A">RB</span><div class="tt-c"><b>Rataje Ballers</b><small>Kapitan: Tomek Zieliński · 7 zawodników</small></div></div>
        <div class="tt-btns"><div class="btn ghost xs">Odrzuć</div><div class="btn xs" id="to2-przyjmij">Przyjmij</div></div>
      </div>
      <div class="card" style="padding:4px 16px"><div id="to2-lista"></div></div>
    </div></div>
    ${nawigacja}
    <div class="toast" id="to2-toast" style="top:128px">${ic('check', 's')}Rataje Ballers w turnieju</div>
  </div>

  <div class="scr" id="t-o3">
    ${pasek('M')}
    ${tytul('Puchar Rataj', ZAKLADKI_ORG, 3)}
    <div class="vp"><div class="in" id="to3-in">
      <div class="card" id="to3-plan">
        <div class="sk-h">${ic('cal')}Terminarz</div>
        <div class="hint" style="margin:4px 0 10px">8 drużyn, 2 grupy, 2 boiska. Start ${d.celDluga}, 10:00.</div>
        <div class="btn sm" id="to3-uloz">${ic('shuf', 's')}Ułóż terminarz</div>
        <div id="to3-mecze"></div>
      </div>
      <div class="card tt-live" id="to3-live">
        <div class="tt-lh"><span class="tt-dot"></span>NA ŻYWO · GRUPA A · BOISKO 1</div>
        <div class="tt-sc"><div><i style="background:#4E6A8A">RB</i>Rataje Ballers</div><b id="to3-wynik">0:0</b><div><i style="background:#8A4E5E">WU</i>Wilda United</div></div>
        <div class="tt-gole"><span id="to3-gA">⚽ Gol</span><span id="to3-gB">⚽ Gol</span></div>
        <div id="to3-ev"></div>
      </div>
      <div class="card" id="to3-tab"><div class="sk-h" style="margin-bottom:8px">Grupa A</div>${naglowekTabeli}<div id="to3-rows"></div></div>
    </div></div>
    ${nawigacja}
    <div class="dim" id="to3-dim"></div>
    <div class="sheet tt-arkusz" id="to3-sheet">
      <h3>Gol zapisany. Kto strzelił? <span>✕</span></h3>
      <div class="sub" id="to3-shd"></div>
      <div class="tt-shl" id="to3-shl"></div>
      <div class="tt-bez">Zapisz bez strzelca</div>
    </div>
  </div>

  <div class="scr" id="t-k1">
    ${pasek('T')}
    ${tytul('Puchar Rataj', ZAKLADKI_GRACZ, 0)}
    <div class="vp"><div class="in">
      <div class="card">
        <div class="chips" style="margin-bottom:10px"><span class="pill g">Zapisy trwają</span><span class="pill gr">⚽ Piłka nożna</span></div>
        <div style="font:800 22px/1.15 var(--text)">${d.celDlugaWielka}</div>
        <div style="font:700 17px/1.4 var(--text);color:var(--amber)">10:00</div>
        <div class="row2" style="margin-top:8px">${ic('pin')}<div class="place">Orlik Rataje<small>os. Lecha, Poznań</small></div></div>
      </div>
      <div class="card">
        <div class="tt-zap"><b>Zapisy</b><span id="tk1-ile">6/8 drużyn</span></div>
        <div class="bar" style="margin:10px 0"><i id="tk1-bar" style="width:75%"></i></div>
        <div class="hint" style="margin:0 0 12px">Grupy → puchar · do 10 zawodników w drużynie</div>
        <div class="btn tt-am" id="tk1-zglos">Zgłoś drużynę</div>
      </div>
    </div></div>
    ${nawigacja}
    <div class="dim" id="tk1-dim"></div>
    <div class="dlg" id="tk1-dlg">
      <h3>Zgłoś drużynę <span>✕</span></h3>
      <div class="sub">Puchar Rataj · ${d.celDluga}</div>
      <div class="ul">NAZWA DRUŻYNY</div><div class="inp" id="tk1-nazwa"><span class="v"></span></div>
      <div class="hint">Skład dopiszesz potem albo wyślesz zawodnikom link.</div>
      <div class="dbtns"><div class="btn ghost sm">Anuluj</div><div class="btn sm" id="tk1-wyslij">Zgłoś</div></div>
    </div>
    <div class="toast" id="tk1-toast" style="top:128px">${ic('check', 's')}Drużyna zgłoszona</div>
  </div>

  <div class="scr" id="t-k2">
    ${pasek('T')}
    <div class="ttl" style="padding-bottom:12px"><h2>${ic('back')}Rataje Ballers</h2></div>
    <div class="vp"><div class="in" id="tk2-in">
      <div class="card cnt"><div class="big" id="tk2-big"></div><div class="bar" id="tk2-barw"><i id="tk2-bar"></i></div><div class="left" id="tk2-left"></div>
        <div class="btn sm" id="tk2-link" style="margin-top:14px">${ic('share', 's')}Wyślij link do drużyny</div></div>
      <div class="card" style="padding:4px 16px"><div id="tk2-sklad"></div></div>
    </div></div>
    ${nawigacja}
  </div>

  <div class="scr" id="t-wa">
    <div class="wa-h">${ic('back')}<div class="wa-av">⚽</div>
      <div><div class="wa-t">Rataje Ballers</div><div class="wa-s">Tomek, Filip, Olek, Kuba i 3 innych</div></div></div>
    <div class="chat" id="t-chat"></div>
    <div class="wa-in"><div>Wiadomość</div><span>${ic('send')}</span></div>
  </div>

  <div class="scr" id="t-k3">
    ${pasek('T', '<em>1</em>')}
    ${tytul('Puchar Rataj', ZAKLADKI_GRACZ, 2)}
    <div class="vp"><div class="in">
      <div class="card tt-next" id="tk3-next">
        <div class="tt-lh" id="tk3-lh">TWÓJ NAJBLIŻSZY MECZ · ZA 15 MIN</div>
        <div class="tt-sc"><div><i style="background:#4E6A8A">RB</i>Rataje Ballers</div><b id="tk3-wynik">10:24</b><div><i style="background:#3E7C78">GS</i>Górczyn Squad</div></div>
        <div class="hint" style="text-align:center;margin-top:8px">Boisko 2 · Grupa A</div>
      </div>
      <div class="card" id="tk3-tab"><div class="sk-h" style="margin-bottom:8px">Grupa A</div>${naglowekTabeli}<div id="tk3-rows"></div></div>
      <div class="chips"><span class="pill gd" id="tk3-awans" style="opacity:0;transition:opacity .4s">🏆 Awans do ćwierćfinału</span></div>
    </div></div>
    ${nawigacja}
  </div>

  <div class="scr" id="t-z1">
    <div class="cr">${ic('home')}<div class="url">bojo.pl<span>/turnieje/puchar-rataj</span></div><span class="tabn">2</span>${ic('dots')}</div>
    <div class="ttl" style="padding-bottom:12px"><h2>${ic('back')}Rataje Ballers</h2></div>
    <div class="vp"><div class="in">
      <div class="card"><div class="hint" style="margin:0 0 4px">Puchar Rataj · ${d.celDluga}, 10:00</div>
        <div style="font:700 15px/1.4 var(--text)">Kapitan Tomek zaprasza Cię do składu</div>
        <div class="btn tt-am sm" id="tz1-dolacz" style="margin-top:12px">Dołącz do drużyny</div></div>
      <div class="card" style="padding:4px 16px"><div id="tz1-sklad"></div></div>
    </div></div>
    <div class="dim" id="tz1-dim"></div>
    <div class="dlg" id="tz1-dlg">
      <h3>Dołącz do Rataje Ballers <span>✕</span></h3>
      <div class="sub">Puchar Rataj</div>
      <div class="ul">IMIĘ I NAZWISKO</div><div class="inp" id="tz1-imie"><span class="v"></span></div>
      <div class="ul">NUMER NA KOSZULCE</div><div class="inp" id="tz1-nr"><span class="v"></span></div>
      <div class="dbtns"><div class="btn ghost sm">Anuluj</div><div class="btn sm" id="tz1-ok">Dołącz</div></div>
    </div>
    <div class="toast" id="tz1-toast" style="top:118px">${ic('check', 's')}Jesteś w składzie</div>
  </div>

  <div class="scr" id="t-z2">
    ${pasek('F', '<em id="tz2-bell" style="display:none">1</em>')}
    ${tytul('Puchar Rataj', ZAKLADKI_GRACZ, 2)}
    <div class="vp"><div class="in">
      <div class="chips" style="margin-bottom:12px"><span class="pill gd">Tylko moja drużyna</span><span class="pill gr">Wszystkie mecze</span></div>
      <div class="card" style="padding:4px 16px" id="tz2-lista"></div>
    </div></div>
    ${nawigacja}
    <div class="toast tt-powiad" id="tz2-toast">${ic('bell', 's')}<span>Za 15 min gracie na Boisku 2</span></div>
  </div>

  <div class="scr" id="t-z3">
    ${pasek('F')}
    ${tytul('Puchar Rataj', ZAKLADKI_GRACZ, 4)}
    <div class="vp"><div class="in" id="tz3-in">
      <div class="card tt-live">
        <div class="tt-lh"><span class="tt-dot"></span>NA ŻYWO · <span id="tz3-min">11'</span> · BOISKO 2</div>
        <div class="tt-sc"><div><i style="background:#4E6A8A">RB</i>Rataje Ballers</div><b id="tz3-wynik">1:1</b><div><i style="background:#3E7C78">GS</i>Górczyn Squad</div></div>
        <div id="tz3-ev"></div>
      </div>
      <div class="card" id="tz3-strz">
        <div class="sk-h" style="margin-bottom:6px">Strzelcy turnieju</div>
        <div id="tz3-rows"></div>
      </div>
    </div></div>
    ${nawigacja}
  </div>

  <div class="finger" id="finger"></div>`;
}

export { wierszTabeli };
