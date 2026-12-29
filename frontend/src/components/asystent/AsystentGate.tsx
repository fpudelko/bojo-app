'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { useAuth } from '@/lib/auth';
import { useOknoAsystenta } from '@/lib/asystent/okno';

// Loaded on first opening: whoever never opens it does not pay for it in the bundle.
const OknoAsystenta = dynamic(() => import('./OknoAsystenta'), { ssr: false });

export default function AsystentGate() {
  const { user } = useAuth();
  const otwarte = useOknoAsystenta();
  // Stays mounted after the first opening, so closing the window to look at
  // something does not lose the conversation.
  const [uzyte, setUzyte] = useState(false);
  useEffect(() => { if (otwarte) setUzyte(true); }, [otwarte]);
  return user && (uzyte || otwarte) ? <OknoAsystenta otwarte={otwarte} /> : null;
}
