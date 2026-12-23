import TylkoAdmin from '@/components/rezerwacje/TylkoAdmin';

// Venue bookings are visible to admins only (owner's decision, 2026-12-23).
export default function Layout({ children }: { children: React.ReactNode }) {
  return <TylkoAdmin>{children}</TylkoAdmin>;
}
