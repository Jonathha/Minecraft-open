import { useEffect, useRef, type KeyboardEvent } from 'react';

export function useOWDialog() {
  const dialogRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const previous = document.activeElement;
    dialogRef.current?.focus({ preventScroll: true });
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) {
        previous.focus({ preventScroll: true });
      }
    };
  }, []);

  function trapTab(e: KeyboardEvent<HTMLElement>) {
    if (e.key !== 'Tab') return;
    const dialog = dialogRef.current;
    const controls = Array.from(dialog?.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), [href], [tabindex="0"]',
    ) ?? []);
    if (!controls.length) {
      e.preventDefault();
      return;
    }
    const active = document.activeElement;
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (!controls.some((el) => el === active) || (e.shiftKey ? active === first : active === last)) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    }
  }

  return { dialogRef, trapTab };
}
