// Reduce motion (hard limit): every animation time is multiplied by T, so it is 0 and nothing moves.
// A live binding: it follows the setting when it changes while a page is open (fix F7).
const query = matchMedia('(prefers-reduced-motion: reduce)');
export let T = query.matches ? 0 : 1;
query.addEventListener('change', () => (T = query.matches ? 0 : 1));
