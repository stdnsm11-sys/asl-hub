/* 🩺 Dev Kit: run one feature or all of them on this iPad, hands off.
 * Runs the real app in a sandbox (separate made-up database) inside a frame and taps through it. */
import { Driver, sleep } from './driver.js';
import { SUITES } from './suites.js';
import { seedV2, snapshot } from './fixture.js';
import { SANDBOX_DB } from '../db.js';
import { checks, APP_VERSION } from '../selfcheck.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LAST_KEY = 'hub-devkit-last';
const OUTBOX_KEY = 'hub-devkit-outbox';

/* Send the finished report to the site's Netlify form, where Claude reads it.
 * If the iPad is offline, keep it and try again next time the tester opens. */
export async function sendReport(entry) {
  const body = new URLSearchParams({ 'form-name': 'devkit-report', summary: entry.summary, device: entry.device, report: entry.report }).toString();
  const r = await fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
  if (!r.ok) throw new Error('The site answered ' + r.status);
}
function outbox() { try { return JSON.parse(localStorage.getItem(OUTBOX_KEY) || '[]'); } catch (e) { return []; } }
function saveOutbox(list) { try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(list.slice(-10))); } catch (e) { /* ignore */ } }
async function flushOutbox() {
  const list = outbox(); const left = [];
  for (const e of list) { try { await sendReport(e); } catch (err) { left.push(e); } }
  saveOutbox(left); return list.length - left.length;
}

function deleteDB(name) { return new Promise((res) => { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = () => res(); }); }

function deviceSuite(opts) {
  return { id: 'device', name: 'This iPad: offline, storage, fonts, privacy', run: async (t) => {
    for (const c of checks(Object.assign({}, opts, { camera: false })).filter((c) => c.id !== 'camera')) {
      await t.step(c.name, async () => { const r = await c.run(); t.note(r.detail); if (r.status === 'fail') throw new Error(r.detail); if (r.status === 'warn') t.warn(r.detail); });
    }
  } };
}

export function openDevKit({ videoBps, pickMime, onClose }) {
  const suites = [deviceSuite({ videoBps, pickMime }), ...SUITES];
  const root = document.createElement('div');
  root.className = 'devkit'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Dev Kit tester');
  root.innerHTML = `
    <header class="dk-top">
      <b class="dk-title"><span aria-hidden="true">🩺</span> Dev Kit tester</b>
      <span class="dk-sum" id="dkSum">Pick a feature, or run them all.</span>
      <button class="btn primary" data-dk="all">Run all</button>
      <button class="btn" data-dk="stop" hidden>Stop</button>
      <span class="dk-send" id="dkSend" aria-live="polite"></span>
      <button class="btn" data-dk="copy" disabled>Copy report</button>
      <button class="btn ghost" data-dk="close" aria-label="Close tester">✕</button>
    </header>
    <div class="dk-body">
      <ol class="dk-list" id="dkList">${suites.map((s) => `<li class="dk-suite" data-id="${s.id}">
        <div class="dk-row"><span class="dk-ic" aria-hidden="true">○</span><b>${esc(s.name)}</b>${s.camera ? '<small class="dk-tag">camera</small>' : ''}<button class="btn" data-dk="one" data-id="${s.id}">Run</button></div>
        <ul class="dk-steps"></ul></li>`).join('')}</ol>
      <div class="dk-stage"><div class="dk-stagelabel">Test copy with made-up students. Real student work is not touched.</div><iframe id="dkFrame" title="App under test" allow="camera" src="about:blank"></iframe></div>
    </div>`;
  document.body.appendChild(root);
  if (outbox().length && navigator.onLine) flushOutbox().then((n) => { if (n) { const el = root.querySelector('#dkSend'); el.textContent = `Sent ${n} earlier report${n === 1 ? '' : 's'} to Claude ✓`; el.className = 'dk-send ok'; } });
  document.body.classList.add('dk-open');
  const frame = root.querySelector('#dkFrame');
  const d = new Driver(frame);
  let running = false, stop = false;
  const results = new Map();

  const li = (id) => root.querySelector(`.dk-suite[data-id="${id}"]`);
  const setSuite = (id, status) => { const el = li(id); el.className = 'dk-suite dk-' + status; el.querySelector('.dk-ic').textContent = { run: '…', pass: '✓', fail: '✗', warn: '!', skip: '–' }[status] || '○'; };
  const summary = () => {
    const all = [...results.values()]; const n = (s) => all.filter((r) => r.status === s).length;
    root.querySelector('#dkSum').textContent = all.length ? `${n('pass')} passed, ${n('warn')} with warnings, ${n('fail')} failed${running ? ' · running…' : ''}` : 'Pick a feature, or run them all.';
    root.querySelector('[data-dk="copy"]').disabled = !all.length || running;
  };

  async function loadSandbox(ctx) {
    frame.src = 'about:blank'; await sleep(150);
    await deleteDB(SANDBOX_DB);
    ctx.seeded = await seedV2(indexedDB, SANDBOX_DB);
    ctx.before = await snapshot(indexedDB, SANDBOX_DB);
    ctx.errors = [];
    await new Promise((res) => { frame.onload = res; frame.src = '/?sandbox=1&t=' + Date.now(); });
    const w = frame.contentWindow;
    // Safari reports a harmless 'ResizeObserver loop' notice when layout settles; it is not an app error
    w.addEventListener('error', (e) => { const m = String(e.message || e); if (!/ResizeObserver loop/.test(m)) ctx.errors.push(m); });
    w.addEventListener('unhandledrejection', (e) => ctx.errors.push(String((e.reason && e.reason.message) || e.reason)));
    await d.waitFor(() => d.doc && d.doc.querySelector('#app h1'), 'the app to start', 15000);
  }

  async function runSuite(s) {
    setSuite(s.id, 'run');
    const ul = li(s.id).querySelector('.dk-steps'); ul.innerHTML = '';
    const r = { id: s.id, name: s.name, status: 'pass', steps: [] };
    results.set(s.id, r); summary();
    const t = {
      async step(name, fn) {
        if (stop) throw new Error('Stopped');
        const st = { name, status: 'run', notes: [] }; r.steps.push(st);
        const item = document.createElement('li'); item.className = 'dk-step dk-run'; item.innerHTML = `<span class="dk-ic">…</span><span>${esc(name)}</span>`; ul.appendChild(item);
        t._cur = st;
        try { await fn(); st.status = st.warned ? 'warn' : 'pass'; }
        catch (e) { st.status = 'fail'; st.error = (e && e.message) || String(e); }
        item.className = 'dk-step dk-' + st.status;
        item.innerHTML = `<span class="dk-ic">${{ pass: '✓', fail: '✗', warn: '!' }[st.status]}</span><span>${esc(name)}${st.notes.length ? `<small>${esc(st.notes.join(' '))}</small>` : ''}${st.error ? `<small class="dk-err">${esc(st.error)}</small>` : ''}</span>`;
        if (st.status === 'fail') throw Object.assign(new Error(st.error), { reported: true });
      },
      note(x) { if (t._cur) t._cur.notes.push(x); },
      warn(x) { if (t._cur) t._cur.warned = true; void x; }
    };
    const ctx = {};
    try {
      if (s.id !== 'device') await loadSandbox(ctx);
      await s.run(t, d, ctx);
      r.status = r.steps.some((x) => x.status === 'warn') ? 'warn' : 'pass';
    } catch (e) {
      r.status = stop ? 'skip' : 'fail';
      if (!e.reported) { r.steps.push({ name: 'Setup', status: 'fail', error: (e && e.message) || String(e) }); ul.insertAdjacentHTML('beforeend', `<li class="dk-step dk-fail"><span class="dk-ic">✗</span><span>${esc((e && e.message) || e)}</span></li>`); }
    }
    setSuite(s.id, r.status); summary();
  }

  async function run(list) {
    if (running) return; running = true; stop = false;
    root.querySelector('[data-dk="stop"]').hidden = false;
    root.querySelectorAll('[data-dk="one"],[data-dk="all"]').forEach((b) => { b.disabled = true; });
    for (const s of list) { if (stop) { setSuite(s.id, 'skip'); continue; } await runSuite(s); }
    frame.src = 'about:blank'; await sleep(100); await deleteDB(SANDBOX_DB);
    running = false; root.querySelector('[data-dk="stop"]').hidden = true;
    root.querySelectorAll('[data-dk="one"],[data-dk="all"]').forEach((b) => { b.disabled = false; });
    summary();
    try { localStorage.setItem(LAST_KEY, JSON.stringify({ at: new Date().toISOString(), report: report() })); } catch (e) { /* ignore */ }
    if (results.size) {
      const sendEl = root.querySelector('#dkSend');
      const entry = { summary: root.querySelector('#dkSum').textContent, device: `${navigator.userAgent} | ${innerWidth}x${innerHeight}`, report: report() };
      sendEl.textContent = 'Sending to Claude…'; sendEl.className = 'dk-send';
      try { await sendReport(entry); sendEl.textContent = 'Sent to Claude ✓'; sendEl.className = 'dk-send ok'; }
      catch (e) { saveOutbox([...outbox(), entry]); sendEl.textContent = 'Not sent yet (no internet?). It will send next time.'; sendEl.className = 'dk-send wait'; }
    }
  }

  function report() {
    const all = suites.map((s) => results.get(s.id)).filter(Boolean);
    const n = (st) => all.filter((r) => r.status === st).length;
    const mark = { pass: 'PASS', fail: 'FAIL', warn: 'WARN', skip: 'SKIP', run: 'RUN' };
    const lines = [`ASL Hub Dev Kit report (${new Date().toLocaleString()})`, `App ${APP_VERSION} at ${location.host}`, `Device: ${navigator.userAgent}`, `Screen: ${screen.width}x${screen.height}, window ${innerWidth}x${innerHeight}`, `Result: ${n('pass')} passed, ${n('warn')} warnings, ${n('fail')} failed, ${n('skip')} skipped`, ''];
    all.forEach((r, i) => {
      lines.push(`${i + 1}. [${mark[r.status]}] ${r.name}`);
      r.steps.forEach((st) => lines.push(`   - [${mark[st.status]}] ${st.name}${st.notes && st.notes.length ? ': ' + st.notes.join(' ') : ''}${st.error ? ' -> ' + st.error : ''}`));
    });
    return lines.join('\n');
  }

  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-dk]'); if (!b) return;
    const k = b.dataset.dk;
    if (k === 'all') run(suites);
    if (k === 'one') run(suites.filter((s) => s.id === b.dataset.id));
    if (k === 'stop') stop = true;
    if (k === 'close') { if (running) { stop = true; return; } frame.src = 'about:blank'; await deleteDB(SANDBOX_DB); root.remove(); document.body.classList.remove('dk-open'); onClose && onClose(); }
    if (k === 'copy') {
      const text = report();
      try { await navigator.clipboard.writeText(text); b.textContent = 'Copied ✓'; }
      catch (err) { if (navigator.share) { try { await navigator.share({ title: 'ASL Hub Dev Kit report', text }); } catch (e2) { /* cancelled */ } } else { const ta = document.createElement('textarea'); ta.value = text; ta.className = 'dk-copy'; root.querySelector('.dk-top').after(ta); ta.select(); } }
      setTimeout(() => { b.textContent = 'Copy report'; }, 2500);
    }
  });
  return { run: () => run(suites), report, root };
}
