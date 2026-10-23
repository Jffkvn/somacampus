import { useEffect, useRef, type RefObject } from 'react';

/**
 * Standard behaviour for a menu or small panel: while it is open, it closes when the
 * person taps or clicks anywhere outside it, or presses Escape.
 */
export function useDismiss(open: boolean, onClose: () => void, inside: RefObject<HTMLElement | null>): void {
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (inside.current && event.target instanceof Node && inside.current.contains(event.target)) return;
      close.current();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close.current();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, inside]);
}
