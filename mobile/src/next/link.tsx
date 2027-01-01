import { forwardRef, type AnchorHTMLAttributes } from 'react';
import { adresWewnetrzny, idz } from '../historia';
import { ADRES_STRONY } from '../stale';
import { jestWAplikacji } from '../trasy';

type Cel = string | { pathname?: string | null; query?: Record<string, string>; hash?: string };
interface Props extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  href: Cel; replace?: boolean; scroll?: boolean; prefetch?: boolean | null; shallow?: boolean;
}

function napis(href: Cel): string {
  if (typeof href === 'string') return href;
  const q = new URLSearchParams(href.query ?? {}).toString();
  return `${href.pathname ?? ''}${q ? `?${q}` : ''}${href.hash ? `#${href.hash.replace(/^#/, '')}` : ''}`;
}

const Link = forwardRef<HTMLAnchorElement, Props>(function Link(
  { href, replace, scroll, prefetch: _p, shallow: _s, onClick, target, ...reszta }, ref,
) {
  const adres = napis(href);
  const wewn = adresWewnetrzny(adres);
  // A page the app does not have opens in the browser, on the real address.
  if (wewn !== null && !jestWAplikacji(wewn.split(/[?#]/)[0])) {
    return <a ref={ref} href={ADRES_STRONY + wewn} target="_blank" rel="noopener" onClick={onClick} {...reszta} />;
  }
  return (
    <a
      ref={ref}
      href={wewn ?? adres}
      target={wewn === null ? target ?? '_blank' : undefined}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || wewn === null) return;
        e.preventDefault();
        idz(wewn, { zastap: replace, scroll });
      }}
      {...reszta}
    />
  );
});
export default Link;
