'use client';

import { useEffect } from 'react';
import EkranLadowania from '@/components/ui/EkranLadowania';
import FormularzSparingu from '@/components/sparingi/FormularzSparingu';
import { useAuth } from '@/lib/auth';

export default function NowySparingClient() {
  const { user, loading } = useAuth();
  const doLogowania = !loading && !user;
  useEffect(() => {
    if (doLogowania) window.location.replace(`/logowanie?next=${encodeURIComponent('/sparingi/nowy')}`);
  }, [doLogowania]);
  return user ? <FormularzSparingu /> : <EkranLadowania className="min-h-screen" />;
}
