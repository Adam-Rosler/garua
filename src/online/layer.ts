import type { Ui } from '../ui';
import type { Layer } from '../ui/core/layers';

/** The room sheet is a dialog of the browser: this makes it a layer of the menus (keys, pad, mouse pointer). */
export function roomLayer(ui: Ui) {
  const layers = ui.layers;
  let dialog: Layer | undefined;
  return {
  show(el: HTMLDialogElement, close: () => void) {
    const hooks = new AbortController(), { signal } = hooks;
    // Closing Pause can have an asynchronous pointer lock request in flight.
    // A late grant must release the mouse while the room sheet is visible.
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === ui.c.canvas) layers.sync();
    }, { signal });
    const sync = () => {
      if (layers.top !== dialog || !el.open) return;
      const active = document.activeElement;
      if (active instanceof HTMLElement && el.contains(active) && active.matches('button,input')) {
        layers.focus(active, false, true);
      } else if (!layers.focused || !el.contains(layers.focused)) {
        // Room changes replace the body, including the current pad target.
        layers.auto(el.querySelector('[aria-pressed=true]'));
      }
    };
    el.addEventListener('focusin', sync, { signal });
    const observer = new MutationObserver(sync);
    observer.observe(el, { subtree: true, childList: true });
    dialog = {
      id: 'sala', el, pauses: true, cursor: true, back: close, nav: true, scroll: () => el,
      key(e) {
        if (e.target instanceof HTMLInputElement && e.code === 'Enter' && e.target.form) {
          if (!e.repeat) e.target.form.requestSubmit();
          return true;
        }
      },
      tab(direction) {
        const items = [...el.querySelectorAll<HTMLElement>('button:not(:disabled),input')];
        const index = items.indexOf(layers.focused ?? el);
        items[(index + direction + items.length) % items.length]?.focus();
      },
      closed() { hooks.abort(); observer.disconnect(); }
    };
    layers.push(dialog);
  },
  hide() {
    if (dialog) layers.remove(dialog);
    dialog = undefined;
  },
  };
}
