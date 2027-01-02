// Admin panel entries — shared between the desktop gear menu
// (components/layout/Header.tsx's AdminMenu) and the "Panel administratora"
// section on /profil (the mobile home for admin tools since the hamburger
// sheet dropped its logged-in branches).
import type { LucideIcon } from 'lucide-react';
import { BarChart3, Building2, Bug, CalendarRange, Flag, MessageSquare, Trophy, Users as UsersIcon } from 'lucide-react';

export interface AdminLink {
  href: string;
  label: string;
  Icon: LucideIcon;
}

export const ADMIN_LINKS: AdminLink[] = [
  { href: '/admin/analityka', label: 'Analityka', Icon: BarChart3 },
  { href: '/admin/rezerwacje', label: 'Rezerwacje obiektów', Icon: CalendarRange },
  { href: '/admin/turniej', label: 'Propozycja turnieju', Icon: Trophy },
  { href: '/admin/przeglad', label: 'Przegląd boisk', Icon: Building2 },
  { href: '/admin/moderacja', label: 'Moderacja boisk', Icon: Building2 },
  { href: '/admin/outreach', label: 'Kontakt z obiektami', Icon: Building2 },
  { href: '/admin/uzytkownicy', label: 'Użytkownicy', Icon: UsersIcon },
  { href: '/admin/zgloszenia', label: 'Zgłoszone treści', Icon: Flag },
  { href: '/admin/bledy', label: 'Zgłoszenia błędów', Icon: Bug },
  { href: '/admin/sms', label: 'SMS-y', Icon: MessageSquare },
];
