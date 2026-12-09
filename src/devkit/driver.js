/* A tiny on-device test driver: it taps, types and waits inside the sandbox copy of the app
 * (an iframe on the same origin), the way Playwright does on the computer. */
export class Driver {
  constructor(frame) { this.frame = frame; }
  get win() { return this.frame.contentWindow; }
  get doc() { return this.frame.contentDocument; }

  async waitFor(fn, what, timeout = 8000) {
    const t0 = Date.now(); let last;
    while (Date.now() - t0 < timeout) {
      try { const v = await fn(); if (v) return v; } catch (e) { last = e; }
      await sleep(60);
    }
    throw new Error(`Timed out waiting for ${what}${last ? ' (' + last.message + ')' : ''}`);
  }

  visible(el) {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) return false;
    const cs = this.win.getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none';
  }
  nameOf(el) {
    if (el.getAttribute('aria-label')) return el.getAttribute('aria-label').trim();
    const txt = (n) => n.nodeType === 3 ? n.nodeValue : n.nodeType === 1 && n.getAttribute('aria-hidden') !== 'true' && n.tagName !== 'svg' ? [...n.childNodes].map(txt).join('') : '';
    return txt(el).replace(/\s+/g, ' ').trim();
  }
  match(name, want) { return want instanceof RegExp ? want.test(name) : name === want; }

  /** All visible buttons whose accessible name matches (string = exact, RegExp = pattern). */
  buttons(want) { return [...this.doc.querySelectorAll('button,[role="button"],label.btn')].filter((b) => this.visible(b) && this.match(this.nameOf(b), want)); }
  async button(want, timeout) { return this.waitFor(() => this.buttons(want)[0], `the "${want}" button`, timeout); }
  async tap(want, timeout) {
    // re-find each time: the app redraws screens, so an old button can go stale
    const b = typeof want === 'object' && want && want.nodeType ? await this.waitFor(() => !want.disabled && want, 'the button to be enabled', timeout)
      : await this.waitFor(() => this.buttons(want).find((x) => !x.disabled), `"${want}" to be enabled`, timeout);
    b.scrollIntoView({ block: 'center' }); b.click(); await sleep(120); return b;
  }
  $(sel) { return this.doc.querySelector(sel); }
  $$(sel) { return [...this.doc.querySelectorAll(sel)]; }
  async el(sel, timeout) { return this.waitFor(() => { const e = this.$(sel); return this.visible(e) && e; }, sel, timeout); }
  async gone(sel, timeout) { return this.waitFor(() => !this.visible(this.$(sel)), `${sel} to go away`, timeout); }
  async text(want, timeout) { return this.waitFor(() => (want instanceof RegExp ? want.test(this.doc.body.innerText) : this.doc.body.innerText.includes(want)), `the text "${want}"`, timeout); }
  bodyText() { return this.doc.body.innerText; }
  async fill(sel, value) {
    const e = await this.el(sel); e.focus(); e.value = value;
    e.dispatchEvent(new this.win.Event('input', { bubbles: true })); e.dispatchEvent(new this.win.Event('change', { bubbles: true }));
    await sleep(60); return e;
  }
  async submit(sel) { const e = await this.el(sel); const f = e.closest('form'); if (f.requestSubmit) f.requestSubmit(); else f.dispatchEvent(new this.win.Event('submit', { cancelable: true, bubbles: true })); await sleep(150); }
  async draw(sel = 'canvas') {
    const c = await this.el(sel); const r = c.getBoundingClientRect();
    const ev = (type, x, y) => c.dispatchEvent(new this.win.PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: r.left + x, clientY: r.top + y, buttons: type === 'pointerup' ? 0 : 1 }));
    ev('pointerdown', 40, 40); for (let i = 1; i <= 10; i++) ev('pointermove', 40 + i * 14, 40 + i * 9); ev('pointerup', 180, 130);
    await sleep(100);
  }
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function expect(cond, message) { if (!cond) throw new Error(message); }
