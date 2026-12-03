// Reduce motion (hard limit): every animation time is multiplied by T, so it is 0 and nothing moves.
export const T = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1;
