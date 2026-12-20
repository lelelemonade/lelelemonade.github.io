/**
 * Apple-inspired spring presets (WWDC Designing Fluid Interfaces).
 * Default UI: critically damped (bounce 0). Reserve bounce for momentum gestures.
 */
export const appleSpring = {
  /** Default reposition / fade-in — damping 1.0, response ~0.4s */
  default: { type: 'spring' as const, bounce: 0, duration: 0.4 },
  /** Snappier chrome / press settle — response ~0.3s */
  snappy: { type: 'spring' as const, bounce: 0, duration: 0.3 },
  /** Soft settle for larger surfaces arriving */
  gentle: { type: 'spring' as const, bounce: 0, duration: 0.55 },
};

/** Instant press feedback — respond on pointer-down */
export const pressScale = {
  whileTap: { scale: 0.97 },
  transition: { duration: 0.1, ease: 'easeOut' as const },
};

/**
 * Opacity-only route transitions. Avoid translating Y — on iOS Safari/Chrome it
 * fights scroll restoration when returning to long lists (Languages / Stickers).
 */
export const pageTransition = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: appleSpring.snappy,
};

export const fadeUp = (delay = 0) => ({
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
  transition: { ...appleSpring.default, delay },
});

export const fadeUpInView = (delay = 0) => ({
  initial: { opacity: 0, y: 16 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-40px' },
  transition: { ...appleSpring.default, delay },
});
