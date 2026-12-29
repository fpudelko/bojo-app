// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const stan = vi.hoisted(() => ({
  uzytkownik: { id: 'u1' } as { id: string } | null,
  admin: true as boolean | undefined,
  limit: { data: 29 as number | null, error: null as { code: string } | null },
  model: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: stan.uzytkownik } }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { is_admin: stan.admin } }) }) }) }),
    rpc: async (n: string, a?: unknown) => { if (a) stan.rpc(n, a); else stan.rpc(n); return stan.limit; },
  }),
}));
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    static APIError = class extends Error {
      constructor(public status = 529, public apiMessage: string | null = null, public errorCode: string | null = null) { super('x'); }
    };
    messages = { create: stan.model };
  },
}));

import { POST } from '@/app/api/asystent/route';

const zapytaj = (body: unknown, token: string | null = 'tok') => POST(new Request('http://x/api/asystent', {
  method: 'POST', body: JSON.stringify(body), headers: token ? { authorization: `Bearer ${token}` } : {},
}));
const PYTANIE = { wiadomosci: [{ rola: 'user', tekst: 'Jak działa rezerwa?' }] };
const odpowiedzModelu = (o: unknown, stop_reason = 'end_turn') => ({
  stop_reason, content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(o) }],
});

beforeEach(() => {
  stan.uzytkownik = { id: 'u1' }; stan.admin = true; stan.limit = { data: 29, error: null };
  stan.model.mockReset().mockResolvedValue(odpowiedzModelu({ odpowiedz: 'Tak.', przyciski: [], link: 'brak', mecz: [], turniej: [] }));
  stan.rpc.mockReset();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://x.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
  vi.stubEnv('ANTHROPIC_API_KEY', 'test');
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('POST /api/asystent: kto wchodzi', () => {
  it('bez tokenu, ze złym tokenem i bez roli admina model nie rusza', async () => {
    expect((await zapytaj(PYTANIE, null)).status).toBe(401);
    stan.uzytkownik = null;
    expect((await zapytaj(PYTANIE)).status).toBe(401);
    stan.uzytkownik = { id: 'u1' };
    for (const admin of [false, undefined]) {
      stan.admin = admin;
      expect((await zapytaj(PYTANIE)).status).toBe(403);
    }
    expect(stan.rpc).not.toHaveBeenCalled();
    expect(stan.model).not.toHaveBeenCalled();
  });
  it('bez klucza odpowiada, że asystent nie jest włączony', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '');
    expect((await zapytaj(PYTANIE)).status).toBe(503);
  });
  it('po limicie i przy zepsutym liczniku model nie rusza', async () => {
    stan.limit = { data: -1, error: null };
    expect((await zapytaj(PYTANIE)).status).toBe(429);
    stan.limit = { data: null, error: { code: 'PGRST202' } };
    expect((await zapytaj(PYTANIE)).status).toBe(503);
    expect(stan.model).not.toHaveBeenCalled();
  });
  it('zła rozmowa nie zużywa limitu', async () => {
    const zle = [
      null, {}, { wiadomosci: [] }, { wiadomosci: [{ rola: 'system', tekst: 'x' }] },
      { wiadomosci: [{ rola: 'user', tekst: 'x'.repeat(4001) }] }, { wiadomosci: [{ rola: 'assistant', tekst: 'x' }] },
    ];
    for (const b of zle) expect((await zapytaj(b)).status).toBe(400);
    expect(stan.rpc).not.toHaveBeenCalled();
  });
});

describe('POST /api/asystent: rozmowa z modelem', () => {
  it('oddaje sprawdzoną odpowiedź i licznik', async () => {
    const r = await zapytaj(PYTANIE);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ odpowiedz: 'Tak.', przyciski: [], link: null, mecz: null, turniej: null, zostalo: 29 });
  });
  it('stan meczu jedzie z ostatnią wiadomością, a stała część jest buforowana', async () => {
    await zapytaj({ ...PYTANIE, mecz: { godzina: '18:00', sport: 'szachy' }, boisko: 'Orlik Rolna' });
    const p = stan.model.mock.calls[0][0];
    expect(p.messages.at(-1).content).toContain('"mecz":{"godzina":"18:00"},"turniej":null,"boiskoWybrane":"Orlik Rolna"');
    expect(p.system[0].cache_control).toEqual({ type: 'ephemeral' });
    expect(p.system[0].text).not.toContain('Teraz w Polsce');
    expect(p.system[1].text).toContain('Teraz w Polsce');
  });
  it('stan turnieju też jedzie, po sprawdzeniu', async () => {
    await zapytaj({ ...PYTANIE, turniej: { maxDruzyn: 8, format: 'szwajcar' } });
    expect(stan.model.mock.calls[0][0].messages.at(-1).content).toContain('"turniej":{"maxDruzyn":8}');
  });
  it('długa rozmowa zaczyna się od wiadomości człowieka', async () => {
    const wiadomosci = Array.from({ length: 31 }, (_, i) => ({ rola: i % 2 ? 'assistant' : 'user', tekst: `w${i}` }));
    await zapytaj({ wiadomosci });
    const m = stan.model.mock.calls[0][0].messages;
    expect(m.length).toBeLessThanOrEqual(20);
    expect(m[0].role).toBe('user');
    expect(m.at(-1).content).toBe('w30');
  });
  it('odmowa, ucięta odpowiedź i awaria kończą się zdaniem dla człowieka', async () => {
    stan.model.mockResolvedValueOnce({ stop_reason: 'refusal', content: [] });
    expect((await (await zapytaj(PYTANIE)).json()).odpowiedz).toMatch(/nie pomogę/);
    stan.model.mockResolvedValueOnce(odpowiedzModelu({}, 'max_tokens'));
    expect((await zapytaj(PYTANIE)).status).toBe(502);
    stan.model.mockResolvedValueOnce({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'nie json' }] });
    expect((await zapytaj(PYTANIE)).status).toBe(502);
    stan.model.mockRejectedValueOnce(new Error('sekretna treść'));
    const r = await zapytaj(PYTANIE);
    expect(r.status).toBe(502);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('sekretna');
    expect((await r.json()).blad).toMatch(/niedostępny/);
  });
});

describe('POST /api/asystent: wyczerpany limit', () => {
  type Blad = new (status?: number, apiMessage?: string | null, errorCode?: string | null) => Error;
  const pada = async (...a: ConstructorParameters<Blad>) => {
    const { default: A } = await import('@anthropic-ai/sdk');
    stan.model.mockRejectedValue(new (A.APIError as unknown as Blad)(...a));
    return zapytaj(PYTANIE);
  };
  it.each([
    [400, 'You have reached your specified workspace API usage limits. You will regain access on 2027-01-01.', null],
    [400, 'Your credit balance is too low to access the Anthropic API.', null],
    [402, null, null],
    [429, null, 'enforced_spend_limit_reached'],
  ])('%s %s: admini dostają powiadomienie, a człowiek drogę do formularza', async (status, tresc, kod) => {
    const odp = await pada(status, tresc, kod);
    expect(odp.status).toBe(503);
    expect((await odp.json()).blad).toContain('formularzem');
    expect(stan.rpc).toHaveBeenCalledWith('zglos_awarie_asystenta', { p_powod: 'limit' });
  });
  it('inna trwała odmowa jest zgłaszana ogólnie', async () => {
    await pada(401, 'invalid x-api-key');
    expect(stan.rpc).toHaveBeenCalledWith('zglos_awarie_asystenta', { p_powod: 'blad' });
  });
  it('chwilowy tłok niczego nie zgłasza', async () => {
    for (const status of [429, 500, 529]) expect((await pada(status)).status).toBe(502);
    expect(stan.rpc).not.toHaveBeenCalledWith('zglos_awarie_asystenta', expect.anything());
  });
});
