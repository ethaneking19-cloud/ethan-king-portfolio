/**
 * Motion layer: scroll reveals and re-initialisation on every View
 * Transition navigation.
 */

const REVEAL_SELECTOR = [
  '.section',
  '.about-strip',
  '.page-head',
  '.story-head',
  '.story-cover',
  '.story-body',
  '.gallery',
  '.story-links',
  '.next',
  '.split',
  '.rows .row',
].join(',');

const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let observer = null;

/* ------------------------------------------------------------
   Reveals
   ------------------------------------------------------------ */

function initReveals() {
  if (observer) {
    observer.disconnect();
    observer = null;
  }

  const nodes = Array.from(document.querySelectorAll(REVEAL_SELECTOR));
  if (!nodes.length) return;

  if (prefersReducedMotion()) {
    nodes.forEach((node) => node.classList.add('is-in'));
    return;
  }

  document.querySelectorAll('.rows').forEach((list) => {
    Array.from(list.querySelectorAll('.row')).forEach((row, index) => {
      row.style.transitionDelay = `${Math.min(index * 60, 260)}ms`;
    });
  });

  // A hidden tab delivers no IntersectionObserver callbacks, so show everything
  // rather than leaving the page blank until it is focused.
  if (document.hidden) {
    nodes.forEach((node) => node.classList.add('is-in'));
    return;
  }

  observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        observer.unobserve(entry.target);
      });
    },
    { rootMargin: '0px 0px -6% 0px', threshold: 0.08 },
  );

  const fold = window.innerHeight * 0.94;
  nodes.forEach((node) => {
    const rect = node.getBoundingClientRect();
    const onScreen = rect.top < fold && rect.bottom > 0;
    if (onScreen) node.classList.add('is-in');
    else observer.observe(node);
  });
}

/* ------------------------------------------------------------
   Boot
   ------------------------------------------------------------ */

function init() {
  initReveals();
  window.__motionReady = true;
}

// View Transitions copy the <html> attributes from the incoming document, which
// has no `js` class (the head script only runs once). Put it back before paint.
document.addEventListener('astro:after-swap', () => {
  document.documentElement.classList.add('js');
});

document.addEventListener('astro:page-load', init);

// Coming back to a tab that was throttled: re-run so anything above the fold
// is settled immediately.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) initReveals();
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
