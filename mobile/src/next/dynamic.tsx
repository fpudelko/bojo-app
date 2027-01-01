import { lazy, Suspense, type ComponentType, type ReactNode } from 'react';

type Modul<P> = { default: ComponentType<P> } | ComponentType<P>;

export default function dynamic<P extends object>(
  wczytaj: () => Promise<Modul<P>>, opcje: { ssr?: boolean; loading?: () => ReactNode } = {},
) {
  const Leniwy = lazy(async () => {
    const m = await wczytaj();
    return 'default' in m ? m : { default: m as ComponentType<P> };
  }) as unknown as ComponentType<P>;
  return function Dynamiczny(props: P) {
    return <Suspense fallback={opcje.loading?.() ?? null}><Leniwy {...props} /></Suspense>;
  };
}
