'use client';

import { useEffect } from 'react';

const KEPT = 'data-kept-title';

/** The page's own title elements: React's, not the stand-in and not the <title> of an SVG. */
const ownTitles = () =>
  Array.from(document.getElementsByTagName('title')).filter(
    (title) => title instanceof HTMLTitleElement && !title.hasAttribute(KEPT),
  );

/**
 * Whether this document has had a title of its own, and the last one. Kept outside the component: the layout
 * mounts afresh when the language changes, the document does not.
 */
let seen = false;
let last = '';

/**
 * The document keeps a <title>. On a navigation Next.js takes the old page's title out with the old page and
 * streams the new one in behind its own Suspense boundary, usually a millisecond later, at times 0.3 s (React
 * holds a reveal that follows another): until then the tab showed the bare address and a screen reader had no
 * page name. For that moment this puts in the new page's heading (what Next's route announcer falls back to),
 * and takes it out as soon as the real title is there. Mutation observers run before the next paint, so neither
 * the gap nor two titles are ever on screen.
 *
 * Never before the page's own first title: on a page opened directly that one may still be streaming, and React
 * hydrates by taking the first <title> of the document. A stand-in there would become React's element, and
 * React would fail on the next navigation once it had been taken out.
 */
export function KeepTitle() {
  useEffect(() => {
    const observer = new MutationObserver(() => check());
    const watched = new Set<Node>();
    const watch = (node: Node, options: MutationObserverInit) => {
      if (watched.has(node)) return;
      watched.add(node);
      observer.observe(node, options);
    };
    const check = () => {
      const kept = document.head.querySelector(`title[${KEPT}]`);
      const own = ownTitles();
      if (own.length > 0) {
        if (!seen) {
          // The first title is here: from now on only the places titles stand in are watched.
          observer.disconnect();
          watched.clear();
          seen = true;
        }
        kept?.remove();
        last = document.title;
        // React puts titles into <head>; one that came with the first HTML may stand in the body.
        watch(document.head, { childList: true });
        for (const title of own) if (title.parentNode) watch(title.parentNode, { childList: true });
      } else if (!seen) {
        // Still streaming, and it may land anywhere in the document.
        watch(document, { childList: true, subtree: true });
      } else if (!kept) {
        watch(document.head, { childList: true });
        const title = document.createElement('title');
        title.setAttribute(KEPT, '');
        title.textContent = document.querySelector('h1')?.textContent?.trim() || last;
        document.head.append(title);
      }
    };
    check();
    return () => {
      observer.disconnect();
      document.head.querySelector(`title[${KEPT}]`)?.remove();
    };
  }, []);
  return null;
}
