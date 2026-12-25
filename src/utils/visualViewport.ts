import { useEffect, useState } from 'react';

export interface VisualViewportBox {
  /** Visual viewport height in CSS pixels. */
  height: number;
  /** Offset of the visual viewport from the layout viewport top. */
  offsetTop: number;
  /** True when the visual viewport is meaningfully shorter than the layout viewport (IME open). */
  keyboardOpen: boolean;
}

function readBox(): VisualViewportBox {
  if (typeof window === 'undefined') {
    return { height: 0, offsetTop: 0, keyboardOpen: false };
  }
  const vv = window.visualViewport;
  if (!vv) {
    return { height: window.innerHeight, offsetTop: 0, keyboardOpen: false };
  }
  const height = vv.height;
  const offsetTop = vv.offsetTop;
  const keyboardOpen = window.innerHeight - height > 80;
  return { height, offsetTop, keyboardOpen };
}

/**
 * Track the visual viewport while `active` so overlays can sit above the iOS
 * software keyboard. Ignores updates while pinch-zoomed (scale > 1).
 */
export function useVisualViewportBox(active: boolean): VisualViewportBox {
  const [box, setBox] = useState<VisualViewportBox>(readBox);

  useEffect(() => {
    if (!active) return;

    const sync = () => {
      const vv = window.visualViewport;
      if (vv && vv.scale > 1) return;
      setBox(readBox());
    };

    sync();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', sync);
    vv?.addEventListener('scroll', sync);
    window.addEventListener('resize', sync);
    return () => {
      vv?.removeEventListener('resize', sync);
      vv?.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
    };
  }, [active]);

  return box;
}
