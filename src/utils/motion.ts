/**
 * Shared motion presets — Apple Design springs + Web Animation Design timing.
 * Prefer appleSpring for interactive / interruptible motion; use cssEase for
 * fixed CSS transitions (hover color, chrome underlines).
 */

/** Apple-inspired spring presets (WWDC Designing Fluid Interfaces). */
export const appleSpring = {
  /** Default reposition / fade-in — damping 1.0, response ~0.4s */
  default: { type: 'spring' as const, bounce: 0, duration: 0.4 },
  /** Snappier chrome / press settle — response ~0.3s */
  snappy: { type: 'spring' as const, bounce: 0, duration: 0.3 },
  /** Soft settle for larger surfaces arriving */
  gentle: { type: 'spring' as const, bounce: 0, duration: 0.55 },
};

/**
 * Fixed-timing easings (animations.dev / web-animation-design).
 * Prefer for CSS transitions; avoid ease-in for UI.
 */
export const cssEase = {
  /** Enter/exit, user-initiated UI */
  out: 'cubic-bezier(0.23, 1, 0.32, 1)',
  /** On-screen move / morph */
  inOut: 'cubic-bezier(0.645, 0.045, 0.355, 1)',
  /** Hover / color */
  hover: 'ease',
} as const;

/** Durations aligned with web-animation-design guidelines (seconds for FM, ms for CSS). */
export const motionDuration = {
  microMs: 120,
  uiMs: 200,
  modalMs: 250,
  micro: 0.12,
  ui: 0.2,
  modal: 0.25,
} as const;

/** Instant press feedback — respond on pointer-down */
export const pressScale = {
  whileTap: { scale: 0.97 },
  transition: { duration: motionDuration.micro, ease: 'easeOut' as const },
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

/** Opacity-only entrance when reduced motion is preferred (or for list headers). */
export const fadeOnly = (delay = 0) => ({
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  transition: { duration: motionDuration.ui, ease: 'easeOut' as const, delay },
});
