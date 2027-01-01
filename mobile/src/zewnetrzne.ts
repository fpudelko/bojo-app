import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';

/** Web page in the system browser sheet; phone, mail and the like in their own apps. */
export async function otworzNaZewnatrz(adres: string): Promise<void> {
  if (/^https?:/.test(adres) && Capacitor.isNativePlatform()) await Browser.open({ url: adres });
  else window.open(adres, '_blank', 'noopener');
}
