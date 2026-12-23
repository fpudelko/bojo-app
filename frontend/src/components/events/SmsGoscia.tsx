'use client';

import { useCallback, useEffect, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import Button from '@/components/ui/Button';
import ZgodaSms from '@/components/events/ZgodaSms';
import { smsWpisu, ustawTelefonGoscia, wypiszZSms, type SmsWpisu } from '@/lib/sms';

/**
 * SMS-y na stronie wpisu gościa (`/gracz/przejmij/<token>`): zostawienie numeru
 * i wyłączenie SMS-ów. To tu prowadzi link z każdego SMS-a, a na nazwę „Bojo"
 * nie da się odpisać STOP, więc wyłączenie musi stać na tej stronie ZAWSZE,
 * także po odwołaniu meczu i po pierwszym gwizdku.
 */
export default function SmsGoscia({ token, moznaZapisac }: { token: string; moznaZapisac: boolean }) {
  const [stan, setStan] = useState<SmsWpisu | null>(null);
  const [zgoda, setZgoda] = useState(false);
  const [numer, setNumer] = useState('');
  const [zajete, setZajete] = useState(false);
  const [blad, setBlad] = useState<string | null>(null);
  const [wylaczone, setWylaczone] = useState(false);

  useEffect(() => {
    let anulowane = false;
    void smsWpisu(token).then((s) => { if (!anulowane) setStan(s); });
    return () => { anulowane = true; };
  }, [token]);

  const wykonaj = useCallback(async (co: () => Promise<void>, potem: () => void) => {
    setZajete(true);
    setBlad(null);
    try {
      await co();
      potem();
    } catch (e) {
      setBlad(e instanceof Error ? e.message : 'Nie udało się. Spróbuj ponownie.');
    } finally { setZajete(false); }
  }, []);

  if (!stan) return null;
  const komunikatBledu = blad && <p className="mt-2 text-xs text-red-600">{blad}</p>;

  if (wylaczone) {
    return <p className="mt-3 text-xs text-slate-500">SMS-y z Bojo na ten numer są wyłączone.</p>;
  }

  if (stan.maZgode) {
    return (
      <div className="mt-3 text-xs text-slate-500">
        O zmianie, odwołaniu i zwolnionym miejscu możemy dać znać SMS-em.{' '}
        <button
          type="button"
          disabled={zajete}
          onClick={() => wykonaj(() => wypiszZSms(token), () => setWylaczone(true))}
          className="font-semibold text-primary-700 underline disabled:opacity-50"
        >
          Nie wysyłajcie mi SMS-ów
        </button>
        {komunikatBledu}
      </div>
    );
  }

  // Numer podany organizatorowi do dzwonienia zostaje przy tamtej zgodzie;
  // tutaj gość może ją rozszerzyć, wpisując ten sam numer.
  if (!stan.dostepne || !moznaZapisac) return null;

  return (
    <div className="mt-4 rounded-xl border border-slate-200 p-4">
      <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-ink">
        <MessageSquare className="h-4 w-4 shrink-0 text-slate-400" />
        SMS, gdy coś się zmieni
      </p>
      <ZgodaSms
        etykieta="Chcę SMS, gdy mecz się zmieni albo odwoła"
        opis="Tylko o tym meczu, także gdy zwolni się miejsce z rezerwy. Wyłączysz to tutaj jednym kliknięciem."
        zgoda={zgoda}
        onZgoda={setZgoda}
        numer={numer}
        onNumer={setNumer}
        disabled={zajete}
      />
      {zgoda && (
        <Button
          onClick={() => wykonaj(() => ustawTelefonGoscia(token, numer), () => setStan({ ...stan, maNumer: true, maZgode: true }))}
          isLoading={zajete}
          disabled={!numer.trim()}
          className="mt-2 w-full"
        >
          Zapisz numer
        </Button>
      )}
      {komunikatBledu}
    </div>
  );
}
