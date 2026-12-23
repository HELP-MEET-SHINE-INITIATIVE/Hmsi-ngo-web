'use client';

import { useEffect } from 'react';

// Several homepage sections render only once their data arrives. That pushes a
// linked section such as /#impact further down after the browser has already
// picked where to scroll. While the page loads, scroll to the section again
// whenever it moves, until the visitor takes over.
const LOADING_MS = 10_000;
const TAKEOVERS = ['wheel', 'touchstart', 'pointerdown', 'keydown'];

export default function KeepHashTargetInView() {
  useEffect(() => {
    const openedAt = Date.now();
    let release = () => {};

    const keep = (id: string, scrollNow: boolean) => {
      release();
      const positionOf = (target: HTMLElement) => Math.round(target.getBoundingClientRect().top + window.scrollY);
      const current = document.getElementById(id);
      let placedAt = !scrollNow && current ? positionOf(current) : null;

      const observer = new ResizeObserver(() => {
        const target = document.getElementById(id);
        if (!target || positionOf(target) === placedAt) return;
        placedAt = positionOf(target);
        target.scrollIntoView({ behavior: 'instant' });
      });
      const stop = () => {
        observer.disconnect();
        window.clearTimeout(timer);
        TAKEOVERS.forEach((type) => window.removeEventListener(type, stop));
      };
      const timer = window.setTimeout(stop, openedAt + LOADING_MS - Date.now());
      TAKEOVERS.forEach((type) => window.addEventListener(type, stop, { passive: true }));
      observer.observe(document.body);
      release = stop;
    };

    // A link on this page, such as the header's "Our impact", clicked while loading.
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest<HTMLAnchorElement>('a[href*="#"]');
      if (!link?.hash || link.origin !== window.location.origin || link.pathname !== window.location.pathname) return;
      if (Date.now() - openedAt < LOADING_MS) keep(link.hash.slice(1), false);
    };
    document.addEventListener('click', onClick, true);

    // Arriving from another page or a shared link: the address already has the target.
    if (window.location.hash) keep(window.location.hash.slice(1), true);

    return () => {
      document.removeEventListener('click', onClick, true);
      release();
    };
  }, []);

  return null;
}
