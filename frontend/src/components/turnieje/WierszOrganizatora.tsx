'use client';

// Podpis „Organizuje …” na stronie turnieju i cyklu (231).
import { useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';

export default function WierszOrganizatora({ id, nazwa, avatar }: { id: string; nazwa: string; avatar: string | null }) {
  const [zepsuty, setZepsuty] = useState<string | null>(null);
  return (
    <Link
      prefetch={false}
      href={`/gracz/${id}`}
      className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-1 py-2 text-sm text-slate-400"
      data-organizator-turnieju
    >
      {avatar && avatar !== zepsuty ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={avatar} alt="" onError={() => setZepsuty(avatar)} className="h-7 w-7 shrink-0 rounded-full object-cover" />
      ) : (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-700 text-[11px] font-bold text-white" aria-hidden>
          {nazwa.split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
        </span>
      )}
      <span className="min-w-0 flex-1 truncate">
        Organizuje <span className="font-semibold text-slate-200">{nazwa}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
    </Link>
  );
}
