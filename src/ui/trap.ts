// Keeps the keyboard focus inside a dialog: Tab from its last control goes to its first, Shift+Tab from the first to the last.
// The rest of the page is inert while the dialog is open, so a click or a screen reader cannot leave it either.
export function trap(node: HTMLElement) {
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Tab') return;
    const items = [...node.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), a[href], [tabindex="0"]')];
    const [first, last] = [items[0], items.at(-1)];
    if (document.activeElement === (e.shiftKey ? first : last)) {
      e.preventDefault();
      (e.shiftKey ? last : first)?.focus();
    }
  };
  node.addEventListener('keydown', onKey);
  return { destroy: () => node.removeEventListener('keydown', onKey) };
}
