// A tiny client-side router: five pages need no routing library. Astryx links go through RouterLink (LinkProvider),
// so every internal href navigates without a page reload; the Flask server returns index.html for these paths.
import {forwardRef, useEffect, useState, type AnchorHTMLAttributes, type MouseEvent} from 'react';

const listeners = new Set<() => void>();

export function navigate(to: string) {
  if (to === window.location.pathname + window.location.hash) return;
  window.history.pushState(null, '', to);
  listeners.forEach(l => l());
  const hash = to.split('#')[1];
  if (hash) requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView({behavior: 'smooth'}));
  else window.scrollTo({top: 0});
}

export function usePath() {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const update = () => setPath(window.location.pathname);
    listeners.add(update);
    window.addEventListener('popstate', update);
    return () => {
      listeners.delete(update);
      window.removeEventListener('popstate', update);
    };
  }, []);
  return path;
}

export const RouterLink = forwardRef<HTMLAnchorElement, AnchorHTMLAttributes<HTMLAnchorElement>>(
  function RouterLink({href, onClick, target, ...rest}, ref) {
    const handle = (e: MouseEvent<HTMLAnchorElement>) => {
      onClick?.(e);
      const internal = href?.startsWith('/') && !href.startsWith('//') && !href.startsWith('/api/') && !href.startsWith('/data/');
      if (e.defaultPrevented || !internal || target || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
        return;
      e.preventDefault();
      navigate(href!);
    };
    return <a ref={ref} href={href} target={target} onClick={handle} {...rest} />;
  },
);
