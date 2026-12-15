/**
 * Odczyt raportów wejść (migracja `214`, funkcje `analityka_*`) dla
 * `/admin/analityka/*`. Czyste funkcje: zakresy dat, etykiety, uzupełnianie
 * pustych godzin. Liczy baza; tu jest tylko to, co ludzie czytają.
 */

/** `YYYY-MM-DD` przesunięte o `n` dni (bez stref: działa na samej dacie). */
export function dodajDni(data: string, n: number): string {
  // Accepts 'YYYY-MM-DD' and full ISO timestamps alike.
  const [r, m, d] = data.slice(0, 10).split('-').map(Number);
  const t = new Date(Date.UTC(r, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

/** Zakres „ostatnie N dni” kończący się dziś (w Polsce). `1` = sam dzisiejszy dzień. */
export function zakresDni(ileDni: number, dzis: string): { od: string; do: string } {
  return { od: dodajDni(dzis, -(Math.max(1, ileDni) - 1)), do: dzis };
}

export const ZAKRESY = [
  { dni: 1, etykieta: 'Dziś' },
  { dni: 7, etykieta: '7 dni' },
  { dni: 30, etykieta: '30 dni' },
  { dni: 90, etykieta: '90 dni' },
] as const;

export const ETYKIETY_ZRODEL: Record<string, string> = {
  wyszukiwarka: 'Wyszukiwarka',
  model: 'Model językowy (ChatGPT itp.)',
  zewnetrzne: 'Link z innej strony',
  bezposrednie: 'Bezpośrednio (wpisany adres, aplikacja, QR)',
  wewnetrzne: 'Wewnątrz Bojo',
};

export const ETYKIETY_KAMPANII: Record<string, string> = {
  'qr-plakat': 'QR z plakatu',
  'qr-ekran': 'QR z ekranu na hali',
  'qr-instrukcja': 'QR z instrukcji dla drużyn',
  'qr-telefon': 'QR pokazany na telefonie',
};

export const ETYKIETY_URZADZEN: Record<string, string> = {
  telefon: 'Telefon',
  komputer: 'Komputer',
  tablet: 'Tablet',
  nieznane: 'Nieznane',
};

/** Rodzaj strony z `odslony.rodzaj` (pierwszy człon adresu albo turniej/mecz). */
export const ETYKIETY_RODZAJOW: Record<string, string> = {
  turniej: 'Turnieje i ligi',
  mecz: 'Mecze',
  glowna: 'Strona główna',
  wydarzenia: 'Lista meczów',
  turnieje: 'Lista turniejów',
  ligi: 'Lista lig',
  boisko: 'Strony boisk',
  boiska: 'Katalog boisk',
  mapa: 'Mapa',
  'moje-gry': 'Moje mecze',
  profil: 'Profil',
  rozmowy: 'Rozmowy',
  grupy: 'Ekipy',
  gracz: 'Profile graczy',
  logowanie: 'Logowanie',
  'organizuj-turniej': 'Organizuj turniej',
  tv: 'Ekran TV',
  materialy: 'Materiały',
};

const PODSTRONY: Record<string, string> = {
  info: 'Strona turnieju',
  mecz: 'Strona meczu',
  druzyna: 'Strona drużyny',
  panel: 'Panel organizatora',
  zglos: 'Zgłoszenie drużyny',
  plakat: 'Plakat',
  ekran: 'Ekran na hali',
  instrukcja: 'Instrukcja',
  jestem: '„To ja” (zawodnik)',
  link_druzyny: 'Link drużyny (/t/…)',
  link_kapitana: 'Link kapitana (/k/…)',
  zaproszenie: 'Zaproszenie do prowadzenia',
};

const ZAKLADKI: Record<string, string> = {
  info: 'Info',
  mecze: 'Mecze',
  tabela: 'Tabela',
  druzyny: 'Drużyny',
  wiecej: 'Więcej',
  // Zakładki panelu organizatora.
  prowadz: 'Prowadź',
  terminarz: 'Terminarz',
  wyglad: 'Wygląd',
  ustawienia: 'Ustawienia',
  statystyki: 'Statystyki',
};

/** „Strona turnieju · Tabela”, „Panel organizatora · Drużyny”. */
export function nazwaPodstrony(podstrona: string | null, zakladka: string | null): string {
  const p = podstrona ? (PODSTRONY[podstrona] ?? podstrona) : 'Inne';
  if (!zakladka) return p;
  const z = ZAKLADKI[zakladka] ?? zakladka;
  return `${p} · ${z}`;
}

/**
 * Host w raporcie „skąd przyszli”: Facebook ma kilka adresów (`l.`, `lm.`,
 * `m.facebook.com`), Messenger też, więc zbijamy je w jedną pozycję.
 */
export function nazwaHosta(host: string): string {
  const h = host.toLowerCase().replace(/^www\./, '');
  if (/(^|\.)facebook\.com$|(^|\.)fb\.com$|(^|\.)fb\.me$/.test(h)) return 'Facebook';
  if (/(^|\.)messenger\.com$/.test(h)) return 'Messenger';
  if (/(^|\.)instagram\.com$/.test(h)) return 'Instagram';
  if (/(^|\.)google\./.test(h)) return 'Google';
  if (/(^|\.)whatsapp\.(com|net)$/.test(h)) return 'WhatsApp';
  return h;
}

/** Zbija pozycje o tej samej nazwie (np. trzy adresy Facebooka) i sortuje malejąco. */
export function zbijHosty(lista: readonly { host: string; goscie: number }[]): { nazwa: string; goscie: number }[] {
  const m = new Map<string, number>();
  for (const { host, goscie } of lista) {
    const n = nazwaHosta(host);
    m.set(n, (m.get(n) ?? 0) + goscie);
  }
  return Array.from(m.entries())
    .map(([nazwa, goscie]) => ({ nazwa, goscie }))
    .sort((a, b) => b.goscie - a.goscie);
}

export interface GodzinaRaportu { dzien: string; godzina: number; goscie: number; odslony: number }

/** 24 godziny wybranego dnia, z zerami tam, gdzie nikt nie wszedł (wykres bez dziur). */
export function godzinyDnia(godziny: readonly GodzinaRaportu[], dzien: string): GodzinaRaportu[] {
  const zDnia = new Map(godziny.filter((g) => g.dzien === dzien).map((g) => [g.godzina, g]));
  return Array.from({ length: 24 }, (_, h) => zDnia.get(h) ?? { dzien, godzina: h, goscie: 0, odslony: 0 });
}

/** Dzień z największą liczbą osób; `null`, gdy pusto. Przy remisie wcześniejszy. */
export function najlepszyDzien(dni: readonly { dzien: string; goscie: number }[]): string | null {
  let naj: { dzien: string; goscie: number } | null = null;
  for (const d of dni) if (!naj || d.goscie > naj.goscie) naj = d;
  return naj?.dzien ?? null;
}

/** Procent jako liczba całkowita; `null` przy zerowym mianowniku (nie „0%”, bo to kłamstwo). */
export function procent(czesc: number, calosc: number): number | null {
  if (!calosc) return null;
  return Math.round((czesc / calosc) * 100);
}

/** „pt 13.12” z `YYYY-MM-DD`. */
export function krotkaData(data: string): string {
  // Accepts 'YYYY-MM-DD' and full ISO timestamps alike.
  const [r, m, d] = data.slice(0, 10).split('-').map(Number);
  const dzienTyg = ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'sb'][new Date(Date.UTC(r, m - 1, d)).getUTCDay()];
  return `${dzienTyg} ${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}`;
}
