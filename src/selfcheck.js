/* 🩺 Self-check: runs on the real device (iPad) and checks the things only a real device can show.
 * It never reads or changes student work: storage is tested in a separate, throwaway database.
 * The report holds no names or student data, so it is safe to paste back to Claude. */
import { DB_VERSION, getMeta, openDB } from './db.js';

export const APP_VERSION = '3.5.0 (phase 4: signed teacher feedback, This week practice, safe updates)';
const TEST_DB = 'asl-hub-selfcheck';

const ok = (detail) => ({ status: 'pass', detail });
const bad = (detail) => ({ status: 'fail', detail });
const warn = (detail) => ({ status: 'warn', detail });
const skip = (detail) => ({ status: 'skip', detail });
const mb = (n) => (n / 1048576).toFixed(1) + ' MB';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const withTimeout = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(what + ' took too long')), ms))]);

function req2p(req) { return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); }); }

export function checks({ videoBps, pickMime, camera = true }) {
  return [
    { id: 'version', name: 'App and data version', run: async () => {
      const m = await getMeta();
      return ok(`App ${APP_VERSION}. Data version ${DB_VERSION}${m && m.migratedFrom ? `, moved from version ${m.migratedFrom}` : ''}.`);
    } },
    { id: 'installed', name: 'Opened from the Home Screen', run: async () => {
      const standalone = !!navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
      return standalone ? ok('Running as a Home Screen app, so Safari will not clear its data after 7 days.') : warn('Opened in a browser tab. On iPad: Share, then Add to Home Screen, and open it from the icon.');
    } },
    { id: 'offline', name: 'Works without internet', run: async () => {
      if (!('serviceWorker' in navigator)) return bad('This browser has no offline support.');
      if (!navigator.serviceWorker.controller) return warn('Not ready yet. Close the app and open it again while online.');
      const urls = [];
      for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) urls.push(new URL(r.url).pathname);
      const need = [['the page', /\/index\.html$/], ['the app code', /\/assets\/index-.*\.js$/], ['the styles', /\/assets\/index-.*\.css$/], ['the main font', /atkinson-hyperlegible-latin-400/], ['the heading font', /fredoka-latin-600/]];
      const missing = need.filter(([, re]) => !urls.some((u) => re.test(u))).map(([n]) => n);
      return missing.length ? bad('Missing from the offline copy: ' + missing.join(', ') + '.') : ok(`All ${urls.length} files are saved for offline use.`);
    } },
    { id: 'protected', name: 'Saved work is protected', run: async () => {
      if (!navigator.storage || !navigator.storage.persisted) return warn('This browser does not report it.');
      let p = await navigator.storage.persisted();
      if (!p && navigator.storage.persist) p = await navigator.storage.persist();
      return p ? ok('The browser will not clear saved work on its own.') : warn('Not protected yet. Add to Home Screen, then tap Protect in Settings & backups.');
    } },
    { id: 'space', name: 'Space left on this device', run: async () => {
      if (!navigator.storage || !navigator.storage.estimate) return warn('This browser does not report space.');
      const e = await navigator.storage.estimate();
      const used = e.usage || 0, quota = e.quota || 0, pct = quota ? used / quota : 0;
      const d = `${mb(used)} used of about ${mb(quota)} (${Math.round(pct * 100)}%).`;
      return pct > 0.75 ? warn(d + ' Back up and clear old videos soon.') : ok(d);
    } },
    { id: 'saveread', name: 'Save and read back a 1 MB test file', run: async () => {
      const size = 1048576; const data = new Uint8Array(size); for (let i = 0; i < size; i++) data[i] = (i * 7) & 255;
      const t0 = performance.now();
      await new Promise((res, rej) => { const r = indexedDB.deleteDatabase(TEST_DB); r.onsuccess = res; r.onerror = res; r.onblocked = res; void rej; });
      const d = await req2p(Object.assign(indexedDB.open(TEST_DB, 1), { onupgradeneeded: (ev) => ev.target.result.createObjectStore('t', { keyPath: 'id' }) }));
      const tw = d.transaction('t', 'readwrite'); tw.objectStore('t').put({ id: 1, data: data.buffer });
      await new Promise((res, rej) => { tw.oncomplete = res; tw.onerror = () => rej(tw.error); });
      const back = await req2p(d.transaction('t', 'readonly').objectStore('t').get(1));
      d.close(); indexedDB.deleteDatabase(TEST_DB);
      const a = new Uint8Array(back.data); let same = a.length === size; for (let i = 0; same && i < size; i += 4099) same = a[i] === data[i];
      const ms = Math.round(performance.now() - t0);
      return same ? ok(`Saved and read back correctly in ${ms} ms. (A separate test database; student work is not touched.)`) : bad('The file came back different.');
    } },
    { id: 'pin', name: 'Grown-up PIN stored safely', run: async () => {
      const db = await openDB();
      const kv = await req2p(db.transaction('kv', 'readonly').objectStore('kv').get('settings'));
      const v = (kv && kv.v) || {};
      if (v.pin) return bad('The PIN is still stored as plain text.');
      return v.pinHash ? ok('A PIN is set and stored scrambled, not as plain text.') : warn('No PIN is set, so students can open the grown-up area.');
    } },
    { id: 'fonts', name: 'Easy-to-read fonts loaded', run: async () => {
      const a = (await document.fonts.load('16px "Atkinson Hyperlegible"')).length > 0;
      const f = (await document.fonts.load('600 16px "Fredoka"')).length > 0;
      return a && f ? ok('Atkinson Hyperlegible and Fredoka are loaded from the app itself.') : bad(`Missing: ${[!a && 'Atkinson Hyperlegible', !f && 'Fredoka'].filter(Boolean).join(', ')}.`);
    } },
    { id: 'private', name: 'Nothing sent off the device', run: async () => {
      const outside = performance.getEntriesByType('resource').map((e) => e.name).filter((u) => { try { return new URL(u).origin !== location.origin && !u.startsWith('blob:') && !u.startsWith('data:'); } catch (e) { return false; } });
      return outside.length ? bad('Outside requests: ' + [...new Set(outside.map((u) => new URL(u).host))].join(', ')) : ok('No requests to any other website.');
    } },
    { id: 'fit', name: 'Screen fits without side-scrolling', run: async () => {
      const over = document.documentElement.scrollWidth - window.innerWidth;
      return over <= 1 ? ok(`${window.innerWidth} x ${window.innerHeight} screen, ${window.innerWidth > window.innerHeight ? 'landscape' : 'portrait'}.`) : bad(`The page is ${over} px wider than the screen.`);
    } },
    { id: 'camera', name: 'Camera records small, silent videos', run: async () => {
      if (!camera) return skip('Skipped (turned off for this run).');
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return bad('No camera access in this browser.');
      if (!window.MediaRecorder) return bad('This browser cannot record video.');
      let stream;
      try { stream = await withTimeout(navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30, max: 30 } }, audio: false }), 15000, 'The camera'); }
      catch (e) { return bad(e && e.name === 'NotAllowedError' ? 'Camera permission is off. In Safari: aA, Website Settings, Camera, Allow.' : 'The camera did not start: ' + ((e && e.message) || e)); }
      const tracks = stream.getTracks();
      const s = tracks[0] && tracks[0].getSettings ? tracks[0].getSettings() : {};
      const mime = pickMime();
      const chunks = []; const secs = 3;
      try {
        const rec = new MediaRecorder(stream, Object.assign({ videoBitsPerSecond: videoBps }, mime ? { mimeType: mime } : {}));
        rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
        const stopped = new Promise((r) => { rec.onstop = r; });
        rec.start(250); await sleep(secs * 1000); rec.stop(); await withTimeout(stopped, 5000, 'Stopping the recording');
      } catch (e) { tracks.forEach((t) => t.stop()); return bad('Recording failed: ' + ((e && e.message) || e)); }
      tracks.forEach((t) => t.stop());
      const live = tracks.filter((t) => t.readyState === 'live').length;
      const bytes = chunks.reduce((n, c) => n + c.size, 0);
      const mbps = (bytes * 8) / secs / 1e6;
      const type = (chunks[0] && chunks[0].type) || mime || 'unknown';
      const d = `${s.width || '?'}x${s.height || '?'} at ${Math.round(s.frameRate || 0) || '?'} fps, ${type.split(';')[0]}, about ${mbps.toFixed(2)} Mbps (${(bytes / secs / 1024).toFixed(0)} KB per second), no sound.`;
      if (!bytes) return bad('The test recording was empty.');
      if (live) return bad(d + ' The camera did not turn off afterwards.');
      return mbps > 2.5 ? warn(d + ' Bigger than the 1.2 Mbps target.') : ok(d + ' Camera turned off afterwards.');
    } }
  ];
}

export async function runSelfCheck(opts, onProgress) {
  const list = checks(opts);
  const results = [];
  for (const c of list) {
    onProgress && onProgress(c, results);
    let r;
    try { r = await withTimeout(c.run(), 30000, c.name); } catch (e) { r = bad('Error: ' + ((e && e.message) || e)); }
    results.push(Object.assign({ id: c.id, name: c.name }, r));
  }
  const report = buildReport(results);
  try { localStorage.setItem('hub-selfcheck-last', JSON.stringify({ at: new Date().toISOString(), results, report })); } catch (e) { /* ignore */ }
  return { results, report };
}

export function lastSelfCheck() { try { return JSON.parse(localStorage.getItem('hub-selfcheck-last') || 'null'); } catch (e) { return null; } }

export function buildReport(results) {
  const mark = { pass: 'PASS', fail: 'FAIL', warn: 'WARN', skip: 'SKIP' };
  const count = (s) => results.filter((r) => r.status === s).length;
  const lines = [
    `ASL Hub self-check (${new Date().toLocaleString()})`,
    `App ${APP_VERSION} at ${location.host}`,
    `Device: ${navigator.userAgent}`,
    `Screen: ${screen.width}x${screen.height}, window ${window.innerWidth}x${window.innerHeight}`,
    `Result: ${count('pass')} passed, ${count('warn')} warnings, ${count('fail')} failed, ${count('skip')} skipped`,
    '',
    ...results.map((r, i) => `${i + 1}. [${mark[r.status]}] ${r.name}: ${r.detail}`)
  ];
  return lines.join('\n');
}
