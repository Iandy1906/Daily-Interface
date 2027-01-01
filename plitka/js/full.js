// Full-screen windows for cards. A card offers one with ctx.full?.(fn): app.js then adds the expand button in the corner,
// and a click on an empty part of the card opens it too. fn(event) opens the screen itself (brain-full.js, stock-full.js).
// Windows can lie on top of each other (a stock, then a note from it): Esc and Close go back one step.
const Full = (() => {
  const stack = [];
  const under = () => [...document.querySelectorAll('#grid, #dock, .hud')];
  // make(box, close) fills the window → { destroy(), leave() }; leave() === false keeps it open (unsaved text)
  function open({ label, cls = '', from = null, make }) {
    const box = h('section', { class: 'full ' + cls, role: 'dialog', 'aria-modal': 'true', 'aria-label': label, tabindex: '-1' }), back = h('div', { class: 'full-back', translate: 'no' }, box);
    const was = document.activeElement, r = from?.getBoundingClientRect?.();
    if (r) box.style.transformOrigin = `${r.left + r.width / 2}px ${r.top + r.height / 2}px`; // grows out of its card
    const me = { back, inst: null, close(sure) {
      if (!stack.includes(me) || (sure !== true && me.inst?.leave?.() === false)) return false;
      stack.splice(stack.indexOf(me), 1); me.inst?.destroy?.(); back.remove();
      if (stack.length) stack.at(-1).back.inert = false; else { document.body.classList.remove('full-on'); for (const e of under()) e.inert = false; window.dispatchEvent(new CustomEvent('torii:full', { detail: false })); }
      was?.focus?.({ preventScroll: true });
      return true;
    } };
    document.body.classList.add('full-on');
    if (stack.length) stack.at(-1).back.inert = true; else { for (const e of under()) e.inert = true; window.dispatchEvent(new CustomEvent('torii:full', { detail: true })); }
    stack.push(me); document.body.append(back);
    back.addEventListener('mousedown', (e) => { if (e.target === back) me.close(); });
    me.inst = make(box, () => me.close()) || null;
    if (!box.contains(document.activeElement)) box.focus({ preventScroll: true });
    return me;
  }
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !stack.length || document.querySelector('.modal-backdrop.open')) return; // a small window on top goes first
    e.preventDefault(); e.stopImmediatePropagation();
    if (!stack.at(-1).inst?.escape?.(e.target)) stack.at(-1).close();
  }, true);

  // the button and the click on a card. get() → the card's fn, or null while it has none
  const BUSY = 'button, a, input, textarea, select, label, summary, canvas, [contenteditable], [role="button"], [tabindex]';
  function arm(shell, get) {
    const go = (e) => { if (!document.body.classList.contains('editing')) get()?.(e); };
    shell.append(h('button', { type: 'button', class: 'w-grow', title: 'Full screen', 'aria-label': 'Open full screen', onclick: go, html: '<svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg>' }));
    shell.querySelector('.w-body').addEventListener('click', (e) => { if (get() && !e.defaultPrevented && !e.target.closest(BUSY) && e.target.isConnected && !String(getSelection())) go(e); });
  }
  return { open, arm, on: () => stack.length > 0 };
})();
window.Full = Full;
