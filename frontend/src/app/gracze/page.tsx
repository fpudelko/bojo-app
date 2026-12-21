import { redirect } from 'next/navigation';

export default function GraczeRedirect() {
  redirect('/mapa?gry=1');
}
