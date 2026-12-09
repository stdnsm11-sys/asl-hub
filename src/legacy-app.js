import { openDB, getMeta, DB_VERSION } from './db.js';
import { registerSW } from 'virtual:pwa-register';
import { makePinRecord, checkPin } from './pin.js';
import { SANDBOX } from './db.js';
import { PICTURES, bestMatches, pictureBlob } from './pictures.js';
import { makeZip, readZip } from './zip.js';
import { seedTour, startTour } from './tour.js';
const TOUR = /[?&]tour=1/.test(location.search);
/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const now = () => new Date().toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fmtDate = (iso) => iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const fmtTime = (iso) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const pad = (n) => String(n).padStart(2, '0');
const toLocalInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

const P = {
  book: '<path d="M2 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H2z"/><path d="M22 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z"/>',
  folder: '<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  chart: '<path d="M4 20V11M10 20V4M16 20v-7M2 20h20"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  play: '<path d="M7 4l13 8-13 8z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M7 4h3v16H7zM14 4h3v16h-3z" fill="currentColor" stroke="none"/>',
  camera: '<path d="M3 8h4l2-3h6l2 3h4v12H3z"/><circle cx="12" cy="13" r="4"/>',
  video: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="M16 10l6-3v10l-6-3"/>',
  pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  check: '<path d="M4 12l5 5L20 6"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  left: '<path d="M15 6l-6 6 6 6"/>',
  right: '<path d="M9 6l6 6-6 6"/>',
  print: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  upload: '<path d="M12 17V5M7 10l5-5 5 5M4 21h16"/>',
  star: '<path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.2l7.1-.6z" fill="currentColor" stroke="none"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
  flip: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  eraser: '<path d="M20 20H8l-5-5 10-10 8 8-6 7"/>',
  wifi: '<path d="M2 9a15 15 0 0 1 20 0M5 13a10 10 0 0 1 14 0M8.5 16.5a5 5 0 0 1 7 0"/><circle cx="12" cy="20" r="1"/>',
  wifioff: '<path d="M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5-2.7M14 10.3A10 10 0 0 1 19 13M2 9a15 15 0 0 1 5.5-3.4M12 5a15 15 0 0 1 10 4"/><circle cx="12" cy="20" r="1"/>',
  hand: '<path d="M8 13V5a1.5 1.5 0 0 1 3 0v6M11 11V3.5a1.5 1.5 0 0 1 3 0V11M14 11V5a1.5 1.5 0 0 1 3 0v8M8 13l-1.6-1.8a1.6 1.6 0 0 0-2.4 2.1L8 19a5 5 0 0 0 4 2h1a5 5 0 0 0 5-5v-3"/>'
};
const icon = (n, s = 24) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;

const KIND_LABEL = { drawing: 'Drawing', photo: 'Photo', video: 'Video' };
const KIND_ICON = { drawing: 'pencil', photo: 'camera', video: 'video' };
const CATEGORIES = ['Food & Drink', 'People', 'Feelings', 'Actions', 'School', 'Places', 'Animals', 'Things', 'Questions', 'Other'];
const PLACES = ['Snack / lunch', 'Classroom', 'Recess / playground', 'Specials', 'Hallway', 'Bus', 'Therapy', 'Home', 'Community', 'Other'];
const PARTNERS = ['Teacher', 'Aide / para', 'Interpreter', 'Peer', 'Family', 'Therapist', 'Other'];
const PURPOSES = ['Request', 'Comment', 'Answer', 'Greeting', 'Protest / refuse', 'Question', 'Labeling'];
const CUES = [
  { id: 'spont', label: 'Fully spontaneous' },
  { id: 'env', label: 'Something they saw prompted it' },
  { id: 'cue', label: 'After an adult cue' }
];
const PTYPES = {
  sentence: { label: 'Sentence strip', hint: 'Put words in order, then play them.' },
  story: { label: 'Story page', hint: 'My signs tell a story.' },
  poster: { label: 'Poster', hint: 'Make a poster to print or show.' },
  slides: { label: 'Slides', hint: 'One word per slide. Videos play.' }
};
const DEFAULTS = {
  studentName: '', adultName: '', pin: '',
  textSize: 'normal', highContrast: false, reduceMotion: false,
  celebrate: 'flash', countdown: 3, flashCue: true, recordSound: false, videoLength: 5,
  mirrorPreview: true, captions: true, wordCase: 'lower', hand: 'right', lastBackup: null, phraseLength: 20, practicePic: true, practicePrint: true, practiceCount: 5, hidePrint: false
};
const PROFILE_KEYS = ['textSize', 'highContrast', 'reduceMotion', 'celebrate', 'countdown', 'flashCue', 'recordSound', 'videoLength', 'phraseLength', 'mirrorPreview', 'captions', 'wordCase', 'hand', 'practicePic', 'practicePrint', 'practiceCount', 'hidePrint'];
const PCOLORS = ['#B85C14', '#2F5BD3', '#1E7A4F', '#7A3EB0', '#B42318', '#0B6E7A', '#8A5A00', '#B0125A'];
const STORES = ['words', 'media', 'projects', 'slt', 'kv', 'profiles', 'phrases', 'messages', 'attempts'];
const NUMERIC = new Set(['countdown', 'videoLength', 'phraseLength', 'practiceCount']);

/* ---------- storage (IndexedDB, works offline) ---------- */
const db = () => openDB();
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const req = fn(t.objectStore(store));
    let out;
    if (req) req.onsuccess = () => { out = req.result; };
    t.oncomplete = () => res(out);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  });
}
const getAll = (s) => tx(s, 'readonly', (st) => st.getAll());
const getOne = (s, id) => tx(s, 'readonly', (st) => st.get(id));
const putOne = (s, v) => tx(s, 'readwrite', (st) => st.put(v));
const delOne = (s, id) => tx(s, 'readwrite', (st) => st.delete(id));
const clearStore = (s) => tx(s, 'readwrite', (st) => st.clear());

function saveWhy(e) {
  const n = (e && e.name) || '', m = (e && e.message) || String(e || '');
  let why;
  if (n === 'QuotaExceededError' || /quota|full/i.test(m)) why = 'This device is out of space. Back up, then delete old videos.';
  else if (n === 'SecurityError' || n === 'InvalidStateError' || /blocked|denied|private|not allowed|cannot save/i.test(m)) why = 'The browser is blocking storage here (private window, preview, or storage turned off).';
  else if (n === 'UnknownError' || /backing store|disk/i.test(m)) why = 'The browser could not write to storage. Close other tabs and try again.';
  else why = 'Unknown storage problem.';
  return `${why} [${n || 'Error'}${m ? ': ' + m.slice(0, 80) : ''}]`;
}
const urlCache = new Map();
function isQuota(e) { const n = (e && e.name) || '', m = (e && e.message) || ''; return n === 'QuotaExceededError' || /quota|full/i.test(m); }
function storageFullAlert() {
  if ($('#fullAlert')) return;
  const el = openLayer(`<div class="sheet" id="fullAlert" role="alertdialog" aria-labelledby="fullT"><div style="color:var(--orange);text-align:center">${icon('download', 64)}</div><h2 id="fullT" style="text-align:center">This iPad is full</h2><p style="text-align:center">Ask a grown-up to back up and make space. Nothing you already saved was lost.</p><div class="row" style="justify-content:center"><button class="btn primary big" data-m="ok">OK</button></div></div>`);
  el.addEventListener('click', (ev) => { if (ev.target.closest('[data-m]')) closeLayer(el); });
}
async function putMedia(blob) {
  const id = uid();
  const data = await blob.arrayBuffer();
  try { await putOne('media', { id, type: blob.type || 'application/octet-stream', data, createdAt: now() }); }
  catch (e) { if (isQuota(e)) storageFullAlert(); throw e; }
  return id;
}
async function mediaURL(id) {
  if (!id) return null;
  if (urlCache.has(id)) return urlCache.get(id);
  const m = await getOne('media', id);
  if (!m) return null;
  const u = URL.createObjectURL(new Blob([m.data], { type: m.type }));
  urlCache.set(id, u);
  return u;
}
async function deleteMedia(id) {
  if (!id) return;
  await delOne('media', id);
  const u = urlCache.get(id);
  if (u) { URL.revokeObjectURL(u); urlCache.delete(id); }
}
async function hydrate(root) {
  const jobs = [];
  for (const el of $$('[data-media]', root)) {
    const id = el.dataset.media; el.removeAttribute('data-media');
    jobs.push(mediaURL(id).then((u) => { if (u) el.src = u; }).catch(() => {}));
  }
  for (const el of $$('[data-poster]', root)) {
    const id = el.dataset.poster; el.removeAttribute('data-poster');
    jobs.push(mediaURL(id).then((u) => { if (u) el.poster = u; }).catch(() => {}));
  }
  await Promise.all(jobs);
}

/* ---------- state ---------- */
const S = {
  words: [], projects: [], slt: [], phrases: [], attempts: [], messages: [], profiles: [], profileId: null, review: null, migrated: null,
  settings: Object.assign({}, DEFAULTS),
  route: { name: 'dict' }, q: '', cat: 'All', adultUntil: 0, dictMode: 'words', focusOnly: false,
  draft: null, sltDraft: null, sltRange: 'week', dbError: null
};
const fmtWord = (w) => { const c = S.settings.wordCase; return c === 'upper' ? w.toUpperCase() : c === 'lower' ? w.toLowerCase() : w; };
const coverOf = (w) => w.versions.find((v) => v.id === w.coverId) || w.versions[0];
const wordById = (id) => S.words.find((w) => w.id === id);
const sortedWords = () => S.words.slice().sort((a, b) => a.word.localeCompare(b.word, undefined, { sensitivity: 'base' }));

const profileById = (id) => S.profiles.find((p) => p.id === id);
const me = () => profileById(S.profileId);
async function migrateProfiles(kv) {
  const [w, p, l] = await Promise.all([getAll('words'), getAll('projects'), getAll('slt')]);
  if (!S.profiles.length) {
    const old = (kv && kv.v) || {}; const prefs = {};
    PROFILE_KEYS.forEach((k) => { if (old[k] !== undefined) prefs[k] = old[k]; });
    const pr = { id: uid(), name: String(old.studentName || '').trim() || 'Student 1', color: PCOLORS[0], prefs, createdAt: now() };
    await putOne('profiles', pr); S.profiles.push(pr);
    if (w.length || p.length || l.length) S.migrated = pr.name;
  }
  const first = S.profiles[0].id;
  for (const [store, list] of [['words', w], ['projects', p], ['slt', l]]) for (const r of list) if (!r.profileId) { r.profileId = first; await putOne(store, r); }
}
async function activateProfile(id) {
  const pr = profileById(id); if (!pr) return;
  try { clearPending(); } catch (e) { /* none */ }
  S.draft = null; S.sltDraft = null; S.q = ''; S.cat = 'All'; S.dictMode = 'words'; S.focusOnly = false;
  S.profileId = id;
  const [w, p, l, ph, at] = await Promise.all([getAll('words'), getAll('projects'), getAll('slt'), getAll('phrases'), getAll('attempts')]);
  const mine = (r) => r.profileId === id;
  S.words = w.filter(mine); S.projects = p.filter(mine); S.slt = l.filter(mine); S.phrases = ph.filter(mine); S.attempts = at.filter(mine);
  const g = { pinHash: S.settings.pinHash, adultName: S.settings.adultName, lastBackup: S.settings.lastBackup, lastBackupBytes: S.settings.lastBackupBytes };
  S.settings = Object.assign({}, DEFAULTS, g, pr.prefs || {}, { studentName: pr.name });
  S.route = { name: 'home' };
  applySettings();
}
async function load(keepId) {
  try {
    const [kv, profiles] = await Promise.all([getOne('kv', 'settings'), getAll('profiles')]);
    if (kv && kv.v) Object.assign(S.settings, kv.v);
    // Old app kept the PIN in plain text. Hash it once; the same PIN keeps working.
    if (S.settings.pin && !S.settings.pinHash) {
      S.settings.pinHash = await makePinRecord(S.settings.pin);
      const v = Object.assign({}, kv.v, { pinHash: S.settings.pinHash }); delete v.pin;
      await putOne('kv', { k: 'settings', v });
    }
    delete S.settings.pin;
    S.profiles = profiles || [];
    await migrateProfiles(kv);
    S.messages = await getAll('messages');
    const start = keepId && profileById(keepId) ? keepId : (S.profiles.length === 1 ? S.profiles[0].id : null);
    if (start) await activateProfile(start); else { S.profileId = null; S.route = { name: 'who' }; }
  } catch (e) { S.dbError = String(e && e.message || e); }
  applySettings();
  render();
  if (S.migrated) { toast(`Your words are now in ${S.migrated}'s profile.`); S.migrated = null; }
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* optional */ }
}
async function saveSettings() {
  applySettings();
  try {
    await putOne('kv', { k: 'settings', v: { pinHash: S.settings.pinHash || null, adultName: S.settings.adultName, lastBackup: S.settings.lastBackup, lastBackupBytes: S.settings.lastBackupBytes || 0 } });
    const pr = me();
    if (pr) { pr.prefs = Object.assign({}, pr.prefs); PROFILE_KEYS.forEach((k) => { pr.prefs[k] = S.settings[k]; }); pr.name = String(S.settings.studentName || '').trim() || pr.name; await putOne('profiles', pr); }
  } catch (e) { toast('Could not save settings. ' + saveWhy(e)); }
}
function applySettings() {
  const st = S.settings;
  document.documentElement.className = st.textSize === 'large' ? 'fs-large' : st.textSize === 'xl' ? 'fs-xl' : '';
  document.body.classList.toggle('hc', !!st.highContrast);
  document.body.classList.toggle('rm', !!st.reduceMotion);
  document.body.classList.toggle('np', !!st.hidePrint);
}

/* ---------- media rendering ---------- */
function vctlHTML() {
  return `<div class="vctl"><button class="btn" data-act="v-slow" aria-pressed="false">${icon('play', 20)} Slow</button><button class="btn" data-act="v-loop" aria-pressed="false">${icon('undo', 20)} Loop</button></div>`;
}
function mediaInner(v, big, word, raw) {
  if (!v) return '<div class="ph">No picture yet</div>';
  if (v.kind === 'video') {
    if (big) return `<video controls playsinline preload="metadata" data-media="${v.mediaId}" ${v.posterId ? `data-poster="${v.posterId}"` : ''}></video>${S.settings.captions && word ? `<span class="cap">${esc(raw ? word : fmtWord(word))}</span>` : ''}`;
    return (v.posterId ? `<img alt="" data-media="${v.posterId}">` : '') + `<span class="playbadge">${icon('play', 20)}</span>`;
  }
  return `<img alt="" data-media="${v.mediaId}">`;
}
function cardHTML(w) {
  const v = coverOf(w);
  const kinds = [...new Set(w.versions.map((x) => x.kind))];
  return `<button class="card" data-act="open" data-id="${w.id}" aria-label="${esc(fmtWord(w.word))}">
    <div class="media k-${v ? v.kind : ''}">${mediaInner(v)}<div class="badge">${kinds.map((k) => `<span title="${KIND_LABEL[k]}">${icon(KIND_ICON[k], 16)}</span>`).join('')}</div></div>
    ${w.focus ? `<span class="focusstar" title="This week">${icon('star', 22)}</span>` : ''}<div class="cw">${esc(fmtWord(w.word))}</div></button>`;
}

/* ---------- iPad: add to Home Screen banner ---------- */
function isIOS() { return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
function isStandalone() { return !!navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches); }
function a2hsBanner() {
  try { if (localStorage.getItem('hub-a2hs-hide') === '1') return ''; } catch (e) { /* ignore */ }
  if (!isIOS() || isStandalone() || !/^https?:$/.test(location.protocol)) return '';
  return `<div class="banner" role="note">${icon('download')}<span><b>Keep my Hub safe.</b> In Safari, tap <b>Share</b>, then <b>Add to Home Screen</b>, and open it from that icon. Safari can erase saved words, signs and videos from a web page that is not added to the Home Screen.</span><button class="btn" data-act="a2hs-dismiss">Got it</button></div>`;
}

/* ---------- views ---------- */
const GROWN_ROUTES = new Set(['review', 'slt', 'sltNew', 'sltQuick', 'settings', 'manage']);
function reviewCount() {
  const msgs = S.messages.filter((m) => m.status === 'pending').length;
  const att = ((S.review && S.review.attempts) || []).filter((a) => a.toTeacher && a.status === 'new' && a.mediaId).length;
  return msgs + att;
}
function topbar() {
  const r = S.route.name;
  const pr = me();
  const net = `<div id="net" class="net ${navigator.onLine ? 'on' : 'off'}">${netLabel()}</div>`;
  if (S.grown) {
    const sec = { review: 'review', slt: 'slt', sltNew: 'slt', sltQuick: 'slt', manage: 'manage', settings: 'settings' }[r];
    const tab = (id, label, ic, act, extra = '') => `<button class="tab ${sec === id ? 'on' : ''}" data-act="${act}" ${sec === id ? 'aria-current="page"' : ''}>${icon(ic, 20)}${label}${extra}</button>`;
    const n = reviewCount();
    return `<header class="top grownbar">
    <div class="brand"><span class="logo">${icon('lock', 24)}</span><div><div class="bt">Grown-up area</div>${pr ? `<div class="bs">Open: ${esc(pr.name)}</div>` : ''}</div></div>
    <nav class="tabs" aria-label="Grown-up">${tab('review', 'Review', 'check', 'go-review', n ? ` <span class="badge" aria-label="${n} waiting">${n}</span>` : '')}${tab('slt', 'Tracking', 'chart', 'go-slt')}${tab('manage', 'Manage', 'hand', 'go-manage')}${tab('settings', 'Settings &amp; backups', 'gear', 'go-settings')}</nav>
    <button class="btn primary" data-act="grown-exit">${icon('back', 20)} Back to ${pr ? esc(pr.name) : 'students'}</button>
    ${net}
  </header>`;
  }
  const showNav = r !== 'who' && !!pr;
  return `<header class="top">
    <div class="brand"><span class="logo">${icon('hand', 26)}</span><div><div class="bt">My ASL Hub</div></div></div>
    ${showNav ? `<div class="row studentnav">
      ${r !== 'home' ? `<button class="navbig" data-act="go-home" aria-label="Home">${icon('hand', 30)}</button>` : ''}
      <button class="navbig who" data-act="switch-student" aria-label="${S.profiles.length > 1 ? 'Switch student' : esc(pr.name)}" ${S.profiles.length > 1 ? '' : 'disabled'}>${avatar(pr, 40)}</button>
    </div>` : ''}
    <button class="lockbtn" data-act="grown-enter" aria-label="Grown-ups">${icon('lock', 20)}</button>
  </header>`;
}
function netLabel() { return navigator.onLine ? `${icon('wifi', 16)} Saved on this device` : `${icon('wifioff', 16)} Offline · still saving`; }

function render() {
  if (GROWN_ROUTES.has(S.route.name) && !S.grown) S.route = { name: me() ? 'home' : 'who' };
  const r = S.route.name;
  let html;
  if (S.dbError) html = `<div class="panel"><h2>Saving is turned off</h2><p>This browser blocked storage (${esc(S.dbError)}). If this is a private window, open the app in a normal window.</p></div>`;
  else html = ({ who: viewWho, home: viewHome, dict: viewDict, word: viewWord, new: viewNew, phrases: viewPhrases, phrase: viewPhrase, practice: viewPractice, review: viewReview, manage: viewManage, messages: viewMessages, projects: viewProjects, project: viewProject, slt: viewSlt, sltNew: viewSltNew, sltQuick: viewSltQuick, settings: viewSettings }[r] || viewHome)();
  $('#app').innerHTML = (SANDBOX ? `<div class="sandboxbar">${window.top === window.self ? 'Practice copy · made-up students · <a href="/">Back to my app</a>' : 'Test copy · made-up students'}</div>` : '') + topbar() + `<main id="main">${S.grown ? backupBanner() : ''}${html}</main>` + devkitButton();
  hydrate($('#app'));
  if (r === 'settings') fillStorageInfo();
  if (r === 'messages') markRead();
  document.body.classList.toggle('grown', !!S.grown);
}
function go(route) { S.route = route; render(); window.scrollTo(0, 0); if (route.name === 'who' && typeof tryUpdate === 'function') tryUpdate(); }

function filteredWords() {
  const q = S.q.trim().toLowerCase();
  return sortedWords().filter((w) => (!S.focusOnly || w.focus) && (S.cat === 'All' || (w.category || 'Other') === S.cat) && (!q || w.word.toLowerCase().includes(q)));
}
function gridHTML() {
  if (!S.words.length) return `<div class="empty panel" style="grid-column:1/-1"><h2>My dictionary is empty</h2><p class="muted">Make the first word: type it, then draw it, take a photo, or record a video of the sign.</p><button class="btn primary big" data-act="new-word">${icon('plus')} Make my first word</button></div>`;
  const list = filteredWords();
  if (!list.length) return `<div class="empty" style="grid-column:1/-1"><p class="muted">No words match.</p><button class="btn primary" data-act="new-word">${icon('plus')} Make “${esc(S.q)}”</button></div>`;
  return list.map(cardHTML).join('');
}
const FOCUS_MAX = 5;
const focusWords = () => S.words.filter((w) => w.focus);
function dictToggleHTML() {
  const b = (m, ic, l) => `<button class="seg ${S.dictMode === m ? 'on' : ''}" data-act="dict-mode" data-mode="${m}" aria-pressed="${S.dictMode === m}">${icon(ic, 22)} ${l}</button>`;
  return `<div class="segs" role="group" aria-label="Show">${b('words', 'book', 'Words')}${b('phrases', 'video', 'Phrases')}</div>`;
}
function viewDictPhrases() {
  const list = S.phrases.slice().sort(byNewest);
  return `<div class="row spread"><div><h1>My Dictionary</h1><div class="muted">${list.length} phrase${list.length === 1 ? '' : 's'}</div></div>${dictToggleHTML()}
    <button class="btn primary big" data-act="new-phrase">${icon('plus')} New phrase</button></div>
    <div class="grid" style="margin-top:14px">${list.length ? list.map(phraseCardHTML).join('') : `<div class="empty panel" style="grid-column:1/-1"><h2>No phrases yet</h2><p class="muted">Type what you want to say, then record yourself signing it.</p><button class="btn primary big" data-act="new-phrase">${icon('plus')} Make my first phrase</button></div>`}</div>`;
}
function viewDict() {
  if (S.dictMode === 'phrases') return viewDictPhrases();
  const nFocus = focusWords().length;
  if (!nFocus) S.focusOnly = false;
  const cats = ['All', ...[...new Set(S.words.map((w) => w.category || 'Other'))].sort()];
  if (!cats.includes(S.cat)) S.cat = 'All';
  const backup = '';
  return `<div class="row spread"><div><h1>My Dictionary</h1><div class="muted">${S.words.length} word${S.words.length === 1 ? '' : 's'} I made${S.words.length ? ' · press and hold a card for more' : ''}</div></div>
    <label class="search">${icon('search')}<span class="vh">Find a word</span><input id="q" type="search" placeholder="Find a word" value="${esc(S.q)}" autocomplete="off" autocapitalize="none"></label>
    ${dictToggleHTML()}
    <button class="btn primary big" data-act="new-word">${icon('plus')} New word</button></div>
    ${a2hsBanner()}${backup}
    ${S.words.length ? `<div class="chips" style="margin-top:14px" role="group" aria-label="Category">${nFocus ? `<button class="chip focus ${S.focusOnly ? 'on' : ''}" data-act="focus-only" aria-pressed="${S.focusOnly}">${icon('star', 20)} This week</button>` : ''}${cats.map((c) => `<button class="chip ${S.cat === c ? 'on' : ''}" data-act="cat" data-cat="${esc(c)}" aria-pressed="${S.cat === c}">${esc(c)}</button>`).join('')}</div>` : ''}
    <div id="grid" class="grid">${gridHTML()}</div>`;
}

function viewWord() {
  const w = wordById(S.route.id);
  if (!w) { S.route = { name: 'dict' }; return viewDict(); }
  const v = w.versions.find((x) => x.id === S.route.v) || coverOf(w);
  const vers = w.versions.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const inProjects = S.projects.filter((p) => p.wordIds.includes(w.id)).length;
  const uses = S.slt.filter((e) => e.wordId === w.id).length;
  return `<div class="row"><button class="iconbtn" data-act="go-dict" aria-label="Back to my dictionary">${icon('back')}</button><span class="muted">${esc(w.category || 'Other')}</span></div>
  <div class="split">
    <div class="bigcard vwrap"><div class="media k-${v ? v.kind : ''}">${mediaInner(v, true, w.word)}</div>${v && v.kind === 'video' ? vctlHTML() : ''}<div class="cw">${esc(fmtWord(w.word))}</div></div>
    <div class="stack">
      ${refPanel(w)}
      <h2>Ways I showed it (${w.versions.length})</h2>
      <div class="vers">${vers.map((x) => `<button class="ver ${x.id === (v && v.id) ? 'on' : ''}" data-act="ver" data-v="${x.id}" aria-pressed="${x.id === (v && v.id)}">
        <span class="vt media k-${x.kind}">${mediaInner(x)}</span>
        <span><b>${KIND_LABEL[x.kind]}</b>${x.id === w.coverId ? ' · cover' : ''}<br><small class="muted">${fmtDate(x.createdAt)}</small>${x.checked ? `<br><span class="ok">${icon('check', 16)} Teacher checked</span>` : ''}</span></button>`).join('')}</div>
      <div class="lbl">Add another way</div>
      <div class="capbtns">
        <button class="capbtn" data-act="add-ver" data-kind="drawing">${icon('pencil', 32)}Draw</button>
        <button class="capbtn" data-act="add-ver" data-kind="photo">${icon('camera', 32)}Photo</button>
        <button class="capbtn" data-act="add-ver" data-kind="video">${icon('video', 32)}Video</button>
      </div>
      <button class="btn blue big" data-act="to-project">${icon('folder')} Use in a project${inProjects ? ` <small>(in ${inProjects})</small>` : ''}</button>
      <details class="adult"><summary>${icon('lock', 18)} Grown-up tools</summary>
        <div class="stack" style="margin-top:10px">
          <button class="btn ghost" data-act="focus-toggle">${icon('star')} ${w.focus ? 'Take off This week' : 'Star for This week'}</button>
          <button class="btn ghost" data-act="log-word">${icon('chart')} Log spontaneous use${uses ? ` <small>(${uses} logged)</small>` : ''}</button>
          ${v ? `<button class="btn ghost" data-act="check" data-v="${v.id}">${icon('check')} ${v.checked ? 'Remove teacher check' : 'Mark this one teacher checked'}</button>` : ''}
          ${v && v.id !== w.coverId ? `<button class="btn ghost" data-act="cover" data-v="${v.id}">Use this one on the card</button>` : ''}
          <button class="btn ghost" data-act="edit-word">${icon('pencil')} Change word or category</button>
          ${v && w.versions.length > 1 ? `<button class="btn danger" data-act="del-ver" data-v="${v.id}">${icon('trash')} Delete this ${KIND_LABEL[v.kind].toLowerCase()}</button>` : ''}
          <button class="btn danger" data-act="del-word">${icon('trash')} Delete the whole word</button>
        </div></details>
    </div>
  </div>`;
}

function pendingInner() {
  const p = S.draft && S.draft.pending;
  if (!p) return '<div class="ph">Draw it, take a photo, or record a video of the sign</div>';
  if (p.kind === 'video') return `<video src="${p.url}" controls playsinline ${p.posterUrl ? `poster="${p.posterUrl}"` : ''}></video>`;
  return `<img alt="" src="${p.url}">`;
}
function dupHint() {
  const t = S.draft.word.trim().toLowerCase();
  const w = t && S.words.find((x) => x.word.trim().toLowerCase() === t);
  return w ? `You already have “${esc(fmtWord(w.word))}”. Saving adds this as another way to show it.` : '';
}
function viewNew() {
  if (!S.draft) S.draft = { word: '', category: 'Other', pending: null };
  const d = S.draft;
  const can = d.word.trim() && d.pending;
  const hint = dupHint();
  return `<div class="row"><button class="iconbtn" data-act="go-dict" aria-label="Back to my dictionary">${icon('back')}</button><h1>Make a new word</h1></div>
  <div class="split">
    <div class="stack">
      <div class="panel step"><label class="lbl" for="wordInput"><span class="num">1</span>My word</label>
        <input id="wordInput" class="bigin" value="${esc(d.word)}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="type the word">
        <div id="dupHint" class="hint" ${hint ? '' : 'hidden'}>${hint}</div></div>
      <div class="panel step"><span class="lbl"><span class="num">2</span>Show my sign</span>
        <div class="capbtns">
          <button class="capbtn" data-act="cap" data-kind="drawing">${icon('pencil', 40)}Draw it</button>
          <button class="capbtn" data-act="cap" data-kind="photo">${icon('camera', 40)}Photo of me</button>
          <button class="capbtn" data-act="cap" data-kind="video">${icon('video', 40)}Video of me</button>
        </div>
        <button class="btn ghost" data-act="cap" data-kind="file">${icon('file')} Choose a picture or video I already have</button></div>
      <div class="panel step"><span class="lbl">Picture for my flash card <small class="muted">(optional)</small></span>
        ${d.ref ? `<div class="refimg"><img alt="" src="${d.ref.url}"></div>` : '<p class="muted" style="margin:0">A picture helps me remember the word, even before I can read it.</p>'}
        <div class="row"><button class="btn blue" data-act="draft-pic">${icon('camera')} ${d.ref ? 'Change picture' : 'Add a picture'}</button>${d.ref ? '<button class="btn ghost" data-act="draft-pic-clear">Remove</button>' : ''}</div></div>
      <div class="panel step"><label class="lbl" for="catSel">Put it with</label>
        <select id="catSel" class="sel">${CATEGORIES.map((c) => `<option ${c === d.category ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
    </div>
    <div class="stack">
      <div class="lbl muted">My dictionary page</div>
      <div class="bigcard"><div class="media k-${d.pending ? d.pending.kind : ''}">${pendingInner()}</div><div class="cw" id="pvWord">${esc(fmtWord(d.word.trim()) || 'my word')}</div></div>
      <button class="btn primary big" id="saveWord" data-act="save-word" ${can ? '' : 'disabled'}>${icon('check')} Save to my dictionary</button>
      ${d.pending ? `<button class="btn ghost" data-act="clear-pending">Start the picture over</button>` : ''}
    </div>
  </div>`;
}

function viewProjects() {
  const list = S.projects.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return `<h1>My projects</h1><p class="muted">Use words from my dictionary in sentences, stories, posters and slides.</p>
  <h2 style="margin-top:8px">Start a new one</h2>
  <div class="ptiles">${Object.entries(PTYPES).map(([id, t]) => `<button class="ptile" data-act="new-project" data-type="${id}"><span style="color:var(--blue)">${icon('plus', 28)}</span><h3>${t.label}</h3><span class="muted">${t.hint}</span></button>`).join('')}</div>
  ${list.length ? `<h2 style="margin-top:22px">Saved projects</h2><div class="ptiles">${list.map((p) => {
    const ws = p.wordIds.map(wordById).filter(Boolean);
    return `<button class="ptile" data-act="open-project" data-id="${p.id}"><h3>${esc(p.title)}</h3><span class="muted">${PTYPES[p.type].label} · ${ws.length} word${ws.length === 1 ? '' : 's'}</span>
      <div class="minis">${ws.slice(0, 4).map((w) => { const v = coverOf(w); return `<span class="media k-${v ? v.kind : ''}">${mediaInner(v)}</span>`; }).join('')}</div></button>`;
  }).join('')}</div>` : ''}`;
}
function viewProject() {
  const p = S.projects.find((x) => x.id === S.route.id);
  if (!p) { S.route = { name: 'projects' }; return viewProjects(); }
  const ws = p.wordIds.map(wordById);
  const items = ws.map((w, i) => w ? `<div class="pitem"><div class="media k-${coverOf(w) ? coverOf(w).kind : ''}">${mediaInner(coverOf(w))}</div><div class="cw">${esc(fmtWord(w.word))}</div>
    <div class="pctl"><button class="iconbtn" data-act="p-move" data-i="${i}" data-d="-1" aria-label="Move ${esc(w.word)} earlier" ${i === 0 ? 'disabled' : ''}>${icon('left')}</button>
    <button class="iconbtn" data-act="p-remove" data-i="${i}" aria-label="Take ${esc(w.word)} out">${icon('x')}</button>
    <button class="iconbtn" data-act="p-move" data-i="${i}" data-d="1" aria-label="Move ${esc(w.word)} later" ${i === ws.length - 1 ? 'disabled' : ''}>${icon('right')}</button></div></div>` : '').join('');
  return `<div class="row spread"><div class="row"><button class="iconbtn" data-act="go-projects" aria-label="Back to projects">${icon('back')}</button>
    <label class="vh" for="pTitle">Project title</label><input id="pTitle" class="bigin" style="max-width:520px;font-size:1.6rem;min-height:56px" value="${esc(p.title)}"></div>
    <div class="row"><button class="btn primary" data-act="p-play" ${p.wordIds.length ? '' : 'disabled'}>${icon('play')} Play</button><button class="btn" data-act="p-print" ${p.wordIds.length ? '' : 'disabled'}>${icon('print')} Print</button><button class="iconbtn" data-act="p-delete" aria-label="Delete project">${icon('trash')}</button></div></div>
  <div class="chips" style="margin:14px 0" role="group" aria-label="Project type">${Object.entries(PTYPES).map(([id, t]) => `<button class="chip ${p.type === id ? 'on' : ''}" data-act="p-type" data-type="${id}" aria-pressed="${p.type === id}">${t.label}</button>`).join('')}</div>
  <div class="stage ${p.type === 'poster' ? 'poster' : ''}">${items}<div class="drop">Tap a word below to add it</div></div>
  ${p.type === 'story' ? `<label class="stack" style="margin-top:14px"><span class="lbl">My story words (optional)</span><textarea id="pText" class="txt" rows="3">${esc(p.text || '')}</textarea></label>` : ''}
  <h2 style="margin:18px 0 8px">From my dictionary</h2>
  ${S.words.length ? `<div class="tray">${sortedWords().map((w) => { const v = coverOf(w); return `<button class="tw" data-act="p-add" data-w="${w.id}" aria-label="Add ${esc(w.word)}"><span class="media k-${v ? v.kind : ''}">${mediaInner(v)}</span><span class="cw">${esc(fmtWord(w.word))}</span></button>`; }).join('')}</div>` : `<p class="muted">No words yet. <button class="btn" data-act="new-word">Make a word</button></p>`}`;
}

/* ----- Spontaneous Language Tracking ----- */
function rangeStart(r) {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  if (r === 'today') return d;
  if (r === 'week') { d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; }
  if (r === 'month') { d.setDate(1); return d; }
  return new Date(0);
}
const entryWord = (e) => { const w = e.wordId && wordById(e.wordId); return w ? w.word : (e.word || '?'); };
function barsHTML(pairs, max) {
  if (!pairs.length) return '<p class="muted">Nothing logged yet.</p>';
  return `<div class="bars">${pairs.map(([k, n]) => `<div class="bar"><span>${esc(k)}</span><span class="tr"><i style="width:${Math.max(4, (n / max) * 100)}%"></i></span><span>${n}</span></div>`).join('')}</div>`;
}
function countBy(list, fn) { const m = new Map(); for (const e of list) { const k = fn(e); if (k) m.set(k, (m.get(k) || 0) + 1); } return [...m.entries()].sort((a, b) => b[1] - a[1]); }
function viewSlt() {
  const start = rangeStart(S.sltRange);
  const list = S.slt.filter((e) => new Date(e.at) >= start).sort((a, b) => b.at.localeCompare(a.at));
  const distinct = new Set(list.map((e) => entryWord(e).toLowerCase())).size;
  const spont = list.filter((e) => e.cue === 'spont').length;
  const byWord = countBy(list, (e) => fmtWord(entryWord(e))).slice(0, 10);
  const byPlace = countBy(list, (e) => e.place).slice(0, 8);
  const byPurpose = countBy(list, (e) => e.purpose).slice(0, 8);
  // last 8 weeks
  const wk0 = rangeStart('week');
  const weeks = [];
  for (let i = 7; i >= 0; i--) { const s = new Date(wk0); s.setDate(s.getDate() - 7 * i); const e = new Date(s); e.setDate(e.getDate() + 7); weeks.push({ s, n: S.slt.filter((x) => { const t = new Date(x.at); return t >= s && t < e; }).length }); }
  const wmax = Math.max(1, ...weeks.map((w) => w.n));
  const lowerDict = new Set(S.words.map((w) => w.word.trim().toLowerCase()));
  const missing = [...new Set(S.slt.filter((e) => !e.wordId && e.word && !lowerDict.has(e.word.trim().toLowerCase())).map((e) => e.word.trim()))];
  const ranges = [['today', 'Today'], ['week', 'This week'], ['month', 'This month'], ['all', 'All time']];
  return `${sltSwitchHTML('reports')}<div class="row spread"><div><h1>Spontaneous Language Tracking</h1><p class="muted" style="margin:4px 0 0">Log signs used outside lessons: what, where, with whom, and why.</p></div>
    <div class="row"><button class="btn" data-act="slt-csv" ${S.slt.length ? '' : 'disabled'}>${icon('download')} Export CSV</button><button class="btn" data-act="slt-iep" ${S.slt.length ? '' : 'disabled'}>${icon('print')} Print IEP summary</button><button class="btn primary big" data-act="slt-new">${icon('plus')} Log a sign</button></div></div>
  <div class="chips" style="margin-top:14px" role="group" aria-label="Time range">${ranges.map(([id, l]) => `<button class="chip ${S.sltRange === id ? 'on' : ''}" data-act="slt-range" data-r="${id}" aria-pressed="${S.sltRange === id}">${l}</button>`).join('')}</div>
  <div class="stats">
    <div class="stat"><span>Signs logged</span><b>${list.length}</b></div>
    <div class="stat"><span>Different words</span><b>${distinct}</b></div>
    <div class="stat"><span>Fully spontaneous</span><b>${list.length ? Math.round((spont / list.length) * 100) : 0}%</b></div>
    <div class="stat"><span>Dictionary words used</span><b>${new Set(S.slt.filter((e) => e.wordId && wordById(e.wordId)).map((e) => e.wordId)).size}<small class="muted"> / ${S.words.length}</small></b></div>
  </div>
  ${missing.length ? `<div class="banner">${icon('book')}<span><b>Signed but not in the dictionary yet:</b></span>${missing.slice(0, 12).map((m) => `<button class="chip" data-act="slt-add-dict" data-word="${esc(m)}">+ ${esc(fmtWord(m))}</button>`).join('')}</div>` : ''}
  <div class="cols2">
    <div class="panel"><h2 style="margin-bottom:10px">Most used words</h2>${barsHTML(byWord, byWord.length ? byWord[0][1] : 1)}</div>
    <div class="panel"><h2 style="margin-bottom:10px">Signs per week (last 8 weeks)</h2>
      <div class="wk" role="img" aria-label="Weekly counts: ${weeks.map((w) => w.n).join(', ')}">${weeks.map((w) => `<div><span>${w.n}</span><i style="height:${(w.n / wmax) * 100}%"></i></div>`).join('')}</div>
      <div class="wkl">${weeks.map((w) => `<span>${w.s.getMonth() + 1}/${w.s.getDate()}</span>`).join('')}</div></div>
    <div class="panel"><h2 style="margin-bottom:10px">Where</h2>${barsHTML(byPlace, byPlace.length ? byPlace[0][1] : 1)}</div>
    <div class="panel"><h2 style="margin-bottom:10px">Why they signed</h2>${barsHTML(byPurpose, byPurpose.length ? byPurpose[0][1] : 1)}</div>
  </div>
  <div class="panel" style="margin-top:14px"><h2 style="margin-bottom:8px">Log</h2>
  ${list.length ? `<div class="scrollx"><table class="tbl"><thead><tr><th>When</th><th>Word</th><th>Where</th><th>With</th><th>Why</th><th>How</th><th>Note</th><th>Media</th><th><span class="vh">Delete</span></th></tr></thead><tbody>
  ${list.map((e) => `<tr><td>${fmtDate(e.at)}<br><small class="muted">${fmtTime(e.at)}</small></td><td><b>${esc(fmtWord(entryWord(e)))}</b>${e.wordId ? '' : '<br><small class="muted">not in dictionary</small>'}</td><td>${esc(e.place)}</td><td>${esc(e.partner)}</td><td>${esc(e.purpose)}</td><td>${esc((CUES.find((c) => c.id === e.cue) || {}).label || '')}</td><td>${esc(e.note)}</td>
  <td>${e.mediaId ? `<button class="thumb media k-${e.kind}" data-act="slt-view" data-id="${e.id}" aria-label="See media">${e.kind === 'video' ? (e.posterId ? `<img alt="" data-media="${e.posterId}">` : '') + `<span class="playbadge">${icon('play', 12)}</span>` : `<img alt="" data-media="${e.mediaId}">`}</button>` : ''}</td>
  <td><button class="iconbtn" data-act="slt-del" data-id="${e.id}" aria-label="Delete this entry">${icon('trash', 20)}</button></td></tr>`).join('')}
  </tbody></table></div>` : '<p class="muted">Nothing logged in this time range.</p>'}</div>`;
}
function chipGroup(field, options, value) {
  return `<div class="chips" role="group">${options.map((o) => { const id = typeof o === 'string' ? o : o.id; const l = typeof o === 'string' ? o : o.label; const on = value === id; return `<button class="chip ${on ? 'on' : ''}" data-act="slt-chip" data-field="${field}" data-val="${esc(id)}" aria-pressed="${on}">${esc(l)}</button>`; }).join('')}</div>`;
}
function sltPicksHTML() {
  const d = S.sltDraft; const q = (d.q || '').trim().toLowerCase();
  const ws = sortedWords().filter((w) => !q || w.word.toLowerCase().includes(q));
  if (!S.words.length) return '<p class="muted">No dictionary words yet. Type the word below.</p>';
  return ws.map((w) => { const v = coverOf(w); return `<button class="pick ${d.wordId === w.id ? 'on' : ''}" data-act="slt-pick" data-w="${w.id}" aria-pressed="${d.wordId === w.id}"><span class="media k-${v ? v.kind : ''}">${mediaInner(v)}</span><span class="cw">${esc(fmtWord(w.word))}</span></button>`; }).join('');
}
function sltMediaHTML() {
  const m = S.sltDraft.media;
  if (!m) return '';
  return `<div class="bigcard" style="max-width:320px"><div class="media k-${m.kind}">${m.kind === 'video' ? `<video src="${m.url}" controls playsinline></video>` : `<img alt="" src="${m.url}">`}</div></div><button class="btn ghost" data-act="slt-media-clear">Remove</button>`;
}
/* ----- Quick-log: tap a word, tap Save. Where / With whom / Why / How stay picked. ----- */
const QL_KEY = 'hub-quicklog';
function qlSticky() {
  let d = {}; try { d = JSON.parse(localStorage.getItem(QL_KEY) || '{}'); } catch (e) { d = {}; }
  if (!d.placeAt || Date.now() - d.placeAt > 30 * 60 * 1000) d.place = '';
  return { place: d.place || '', partner: d.partner || '', purpose: d.purpose || '', cue: d.cue || 'spont' };
}
function qlRemember(q) { try { localStorage.setItem(QL_KEY, JSON.stringify({ place: q.place, placeAt: Date.now(), partner: q.partner, purpose: q.purpose, cue: q.cue })); } catch (e) { /* ignore */ } }
function qlWords() {
  const out = []; const add = (w) => { if (w && !out.includes(w)) out.push(w); };
  focusWords().forEach(add);
  S.slt.slice().sort((a, b) => b.at.localeCompare(a.at)).forEach((e) => add(e.wordId && wordById(e.wordId)));
  S.words.slice().sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')).forEach(add);
  return out.slice(0, 8);
}
function sltSwitchHTML(on) {
  const b = (id, act, ic, l) => `<button class="seg ${on === id ? 'on' : ''}" data-act="${act}" aria-pressed="${on === id}">${icon(ic, 22)} ${l}</button>`;
  return `<div class="segs" role="group" aria-label="Tracking" style="margin-bottom:12px">${b('quick', 'slt-quick', 'plus', 'Quick log')}${b('reports', 'slt-reports', 'chart', 'Reports')}</div>`;
}
function viewSltQuick() {
  if (!S.ql || S.ql.profileId !== S.profileId) S.ql = Object.assign({ profileId: S.profileId, wordId: null, other: '' }, qlSticky());
  const q = S.ql; const pr = me();
  const ws = qlWords();
  const today = rangeStart('today');
  const nToday = S.slt.filter((e) => new Date(e.at) >= today).length;
  const qchips = (field, options) => `<div class="chips" role="group" aria-label="${field}">${options.map((o) => { const id = typeof o === 'string' ? o : o.id; const l = typeof o === 'string' ? o : o.label; const sel = q[field] === id; return `<button class="chip ${sel ? 'on' : ''}" data-act="ql-chip" data-field="${field}" data-val="${esc(id)}" aria-pressed="${sel}">${esc(l)}</button>`; }).join('')}</div>`;
  const can = !!(q.wordId || q.other.trim());
  return `${sltSwitchHTML('quick')}<div class="row spread"><div><h1>Quick log${pr ? ` · ${esc(pr.name)}` : ''}</h1><p class="muted" style="margin:4px 0 0">Tap the word, then Save. The other answers stay picked for next time. Logged today: <b id="qlToday">${nToday}</b></p></div>
    <button class="btn primary big" id="qlSave" data-act="ql-save" ${can ? '' : 'disabled'}>${icon('check')} Save</button></div>
  <div class="panel stack" style="margin-top:12px"><span class="lbl">Which word?</span>
    <div class="picks">${ws.length ? ws.map((w) => { const v = coverOf(w); return `<button class="pick ${q.wordId === w.id ? 'on' : ''}" data-act="ql-word" data-w="${w.id}" aria-pressed="${q.wordId === w.id}" aria-label="${esc(fmtWord(w.word))}"><span class="media k-${v ? v.kind : ''}">${mediaInner(v)}</span><span class="cw">${w.focus ? icon('star', 16) + ' ' : ''}${esc(fmtWord(w.word))}</span></button>`; }).join('') : '<p class="muted">No dictionary words yet. Type the word below.</p>'}</div>
    <label class="stack"><span>Another word? Type it:</span><input id="qlOther" class="txt" value="${esc(q.other)}" autocomplete="off" autocapitalize="none" list="qlList"></label>
    <datalist id="qlList">${sortedWords().map((w) => `<option value="${esc(w.word)}">`).join('')}</datalist></div>
  <div class="qlgrid">
    <div class="panel stack"><span class="lbl">Where</span>${qchips('place', PLACES)}</div>
    <div class="panel stack"><span class="lbl">With whom</span>${qchips('partner', PARTNERS)}</div>
    <div class="panel stack"><span class="lbl">Why they signed</span>${qchips('purpose', PURPOSES)}</div>
    <div class="panel stack"><span class="lbl">How it happened</span>${qchips('cue', CUES)}</div>
  </div>
  <button class="btn ghost" data-act="ql-more">${icon('camera')} Add a photo, video or note instead</button>`;
}
async function quickSave(b) {
  const q = S.ql; const other = q.other.trim();
  let wordId = q.wordId;
  if (!wordId && other) { const m = S.words.find((w) => w.word.trim().toLowerCase() === other.toLowerCase()); if (m) wordId = m.id; }
  if (!wordId && !other) return toast('Tap a word or type it first.');
  if (b) b.disabled = true;
  const entry = { id: uid(), profileId: S.profileId, at: now(), wordId: wordId || null, word: wordId ? wordById(wordId).word : other, place: q.place, partner: q.partner, purpose: q.purpose, cue: q.cue || 'spont', note: '', loggedBy: S.settings.adultName || '', mediaId: null, posterId: null, kind: null, createdAt: now(), via: 'quick' };
  try {
    await putOne('slt', entry); S.slt.push(entry); qlRemember(q);
    q.wordId = null; q.other = '';
    toast(`Logged “${fmtWord(entry.word)}”.`); render();
  } catch (err) { if (b) b.disabled = false; toast('Could not save. ' + saveWhy(err)); }
}
/* ----- IEP summary: one printable page for the chosen time range ----- */
function iepSummary() {
  const start = rangeStart(S.sltRange);
  const list = S.slt.filter((e) => new Date(e.at) >= start);
  const n = list.length;
  const pct = (k) => n ? Math.round((list.filter((e) => e.cue === k).length / n) * 100) : 0;
  const words = new Set(list.map((e) => entryWord(e).toLowerCase()));
  const first = list.length ? list.map((e) => e.at).sort()[0] : null;
  return {
    n, unique: words.size, spont: pct('spont'), env: pct('env'), cue: pct('cue'),
    places: countBy(list, (e) => e.place), partners: countBy(list, (e) => e.partner), purposes: countBy(list, (e) => e.purpose),
    top: countBy(list, (e) => fmtWord(entryWord(e))).slice(0, 12),
    from: S.sltRange === 'all' ? first : start.toISOString(), to: now()
  };
}
function iepHTML() {
  const x = iepSummary(); const pr = me();
  const li = (pairs) => pairs.length ? `<ul>${pairs.map(([k, v]) => `<li>${esc(k)}: <b>${v}</b></li>`).join('')}</ul>` : '<p>None logged.</p>';
  return `<h1>Signing outside lessons: summary</h1>
    <p><b>${esc(pr ? pr.name : '')}</b> · ${fmtDate(x.from)} to ${fmtDate(x.to)}</p>
    <div class="iepstats"><div><span>Signs logged</span><b>${x.n}</b></div><div><span>Different words</span><b>${x.unique}</b></div><div><span>Fully spontaneous</span><b>${x.spont}%</b></div><div><span>Something they saw prompted it</span><b>${x.env}%</b></div><div><span>After an adult cue</span><b>${x.cue}%</b></div></div>
    <div class="iepcols"><div><h2>Why they signed</h2>${li(x.purposes)}</div><div><h2>Where (${x.places.length} places)</h2>${li(x.places)}</div><div><h2>With whom (${x.partners.length} partners)</h2>${li(x.partners)}</div><div><h2>Words used most</h2>${li(x.top)}</div></div>`;
}
function openIep() {
  const el = openLayer(`<div class="sheet wide"><div id="iepBody" class="iep">${iepHTML()}</div><div class="row" style="justify-content:flex-end"><button class="btn ghost" data-iep="no">Close</button><button class="btn primary" data-iep="print">${icon('print')} Print</button></div></div>`);
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-iep]'); if (!b) return;
    if (b.dataset.iep === 'no') return closeLayer(el);
    let box = $('#print'); if (box) box.remove();
    box = document.createElement('div'); box.id = 'print'; box.className = 'iep'; box.innerHTML = iepHTML(); document.body.appendChild(box);
    try { window.print(); } catch (err) { toast('Printing is not available here.'); }
  });
}
function viewSltNew() {
  const d = S.sltDraft;
  return `<div class="row"><button class="iconbtn" data-act="go-slt" aria-label="Back to tracking">${icon('back')}</button><h1>Log a spontaneous sign</h1></div>
  <div class="stack" style="margin-top:14px">
    <div class="panel stack"><span class="lbl">Which word?</span>
      <label class="search" style="max-width:none">${icon('search')}<span class="vh">Find a word</span><input id="sltQ" type="search" placeholder="Find a word" value="${esc(d.q || '')}" autocomplete="off" autocapitalize="none"></label>
      <div class="picks" id="sltPicks">${sltPicksHTML()}</div>
      <label class="stack"><span>Not in the dictionary? Type it:</span><input id="sltOther" class="txt" value="${esc(d.other)}" autocomplete="off" autocapitalize="none"></label></div>
    <div class="fgrid">
      <div class="panel stack"><span class="lbl">Where</span>${chipGroup('place', PLACES, d.place)}</div>
      <div class="panel stack"><span class="lbl">With whom</span>${chipGroup('partner', PARTNERS, d.partner)}</div>
      <div class="panel stack"><span class="lbl">Why (communication purpose)</span>${chipGroup('purpose', PURPOSES, d.purpose)}</div>
      <div class="panel stack"><span class="lbl">How it happened</span>${chipGroup('cue', CUES, d.cue)}</div>
    </div>
    <div class="fgrid">
      <div class="panel stack"><label class="stack"><span class="lbl">When</span><input id="sltAt" type="datetime-local" class="txt" value="${esc(d.at)}"></label>
        <label class="stack"><span class="lbl">Logged by</span><input id="sltBy" class="txt" value="${esc(d.loggedBy)}"></label></div>
      <div class="panel stack"><label class="stack"><span class="lbl">Note</span><textarea id="sltNote" class="txt" rows="3" placeholder="What happened right before? Did anyone understand?">${esc(d.note)}</textarea></label></div>
      <div class="panel stack"><span class="lbl">Photo or video (optional)</span>
        <div class="row"><button class="btn" data-act="slt-media" data-kind="photo">${icon('camera')} Photo</button><button class="btn" data-act="slt-media" data-kind="video">${icon('video')} Video</button></div>
        <div id="sltMedia" class="stack">${sltMediaHTML()}</div></div>
    </div>
    <button class="btn primary big" data-act="slt-save">${icon('check')} Save this sign</button>
  </div>`;
}

/* ----- settings ----- */
function sw(key, title, desc) { return `<label class="setrow"><span><b>${title}</b>${desc ? `<small>${desc}</small>` : ''}</span><input type="checkbox" class="sw" data-set="${key}" ${S.settings[key] ? 'checked' : ''}></label>`; }
function sel(key, title, desc, opts) { const id = 'set-' + key; return `<div class="setrow"><span><label for="${id}"><b>${title}</b></label>${desc ? `<small>${desc}</small>` : ''}</span><select id="${id}" class="sel" data-set="${key}">${opts.map(([v, l]) => `<option value="${v}" ${String(S.settings[key]) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`; }
function txtrow(key, title, desc) { const id = 'set-' + key; return `<div class="setrow"><span><label for="${id}"><b>${title}</b></label>${desc ? `<small>${desc}</small>` : ''}</span><input id="${id}" class="txt" style="max-width:240px" data-set="${key}" value="${esc(S.settings[key])}"></div>`; }
function viewSettings() {
  const st = S.settings;
  return `<h1>Settings &amp; backups</h1><p class="muted" style="margin:4px 0 0">The left side is for ${me() ? esc(me().name) : 'the open student'}. Switch students to change theirs.</p>${a2hsBanner()}
  <div class="setgrid">
    <section class="panel"><h2>Deaf &amp; Hard of Hearing</h2><p class="muted" style="margin:6px 0 4px">This app never uses sound for alerts, timers or rewards. Every cue is visual.</p>
      ${sel('countdown', 'Countdown before recording', 'Big numbers on screen before the camera starts.', [[0, 'None'], [3, '3 seconds'], [5, '5 seconds']])}
      ${sw('flashCue', 'Flash when recording starts', 'The screen flashes and a thick orange border stays on while recording.')}
      ${sel('videoLength', 'Video length', 'Recording stops on its own. A bar shows time left.', [[3, '3 seconds'], [5, '5 seconds'], [8, '8 seconds'], [10, '10 seconds'], [15, '15 seconds']])}
      ${sel('phraseLength', 'Phrase and message length', 'How long a phrase or message recording can run.', [[10, '10 seconds'], [20, '20 seconds'], [30, '30 seconds']])}
      ${sw('recordSound', 'Record sound with videos', 'Off by default. Turn on only if voice or environmental sound is useful.')}
      ${sw('hidePrint', 'Hide written words on cards', 'For students who cannot read print yet. Cards, pickers and projects show signs and pictures only.')}
      ${sw('captions', 'Show the word on videos', 'The written word stays on screen while a video plays.')}
      ${sw('mirrorPreview', 'Mirror the camera preview', 'Like looking in a mirror. Saved photos and videos are not mirrored.')}
      ${sel('hand', 'Signing hand', 'Moves the drawing tools to the other side.', [['right', 'Right-handed'], ['left', 'Left-handed']])}
      ${sel('celebrate', 'Celebration', 'Shown when a new word is saved.', [['flash', 'Screen flash + star'], ['stars', 'Star only'], ['none', 'Short message only']])}
      ${sel('wordCase', 'How words are written', '', [['lower', 'lowercase'], ['upper', 'UPPERCASE'], ['asis', 'As typed']])}
      ${sel('textSize', 'Text size', '', [['normal', 'Normal'], ['large', 'Large'], ['xl', 'Extra large']])}
      ${sw('highContrast', 'High contrast', 'Black lines and stronger colors.')}
      ${sw('reduceMotion', 'Reduce motion', 'Turns off pop and flash animations.')}
    </section>
    <section class="stack">
      <div class="panel"><h2>Student &amp; staff</h2>
        ${txtrow('studentName', 'Student name', 'Shown at the top. Stays on this device.')}
        ${txtrow('adultName', 'Default “logged by” name', 'Used in Spontaneous Language Tracking.')}
        <div class="setrow"><span><b>Grown-up PIN</b><small>Locks Settings, Spontaneous Language Tracking and deleting. ${st.pinHash ? 'A PIN is set.' : 'No PIN yet. Without one, students can open the grown-up area.'}</small></span>
          <span class="row"><button class="btn" data-act="pin-set">${st.pinHash ? 'Change' : 'Set PIN'}</button>${st.pinHash ? '<button class="btn ghost" data-act="pin-clear">Remove</button>' : ''}</span></div>
      </div>
      
      <div class="panel"><h2>Offline &amp; storage</h2>
        <p class="muted" style="margin:6px 0">Words, phrases, messages, drawings, photos, videos, projects and tracking logs are saved <b>on this device</b> as soon as they're made. No internet is needed to capture or save.</p>
        <div class="setrow"><span><b>Connection</b><small>${navigator.onLine ? 'Online now.' : 'Offline now. Everything still saves.'}</small></span><span class="net ${navigator.onLine ? 'on' : 'off'}">${navigator.onLine ? 'Online' : 'Offline'}</span></div>
        ${SANDBOX ? '' : `<div class="setrow"><span><b>Tour of what's new</b><small>A short walk through every change from the old app, and why it helps. It only looks and never changes anything. <a href="/?sandbox=1&tour=1">Practice copy with made-up students</a></small></span><button class="btn primary" data-act="tour">Start the tour</button></div>`}
        ${SANDBOX ? '' : `<div class="setrow"><span><b><span aria-hidden="true">🩺</span> Dev Kit tester</b><small>Tests every feature, or one at a time, on made-up students. Real student work is never touched. The report sends itself when it's done.</small></span><button class="btn primary" data-act="selfcheck">Open the tester</button></div>`}
        <div class="setrow"><span><b>Works without internet</b><small id="offlineState">Checking…</small></span></div>
        <div class="setrow"><span><b>Saved data</b><small id="schemaState">Checking…</small></span></div>
        <div class="setrow"><span><b>Space used</b><small id="storageUse">Checking…</small></span></div>
        <div class="setrow"><span><b>Protect from automatic clean-up</b><small id="persistState">Checking…</small></span><button class="btn" data-act="persist">Protect</button></div>
        <div class="setrow"><span><b>Backup</b><small>${backupAgo()}. One backup file holds every student, word and video on this iPad. Save it to Files or AirDrop it.</small></span>
          <span class="row"><button class="btn blue" data-act="backup">${icon('download')} Back up</button></span></div>
        <div class="setrow"><span><b>Restore</b><small>Bring back everything from a backup (.zip, or an older .json). Items with the same ID are replaced.</small></span>
          <label class="btn">${icon('upload')} Restore<input type="file" id="restoreFile" accept=".zip,.json,application/zip,application/json" class="vh"></label></div>
        <div class="setrow"><span><b>Add from another iPad</b><small>Adds students and work from another iPad's backup. Nothing here is removed, and newer work is kept.</small></span>
          <label class="btn">${icon('upload')} Add<input type="file" id="mergeFile" accept=".zip,.json,application/zip,application/json" class="vh"></label></div>
        <details class="adult" style="margin-top:10px"><summary>Install so it opens without internet</summary>
          <div class="stack" style="margin-top:8px">
          <p style="margin:0"><b>Camera keeps asking on iPad?</b> Open the app's address once in Safari, tap the <b>aA</b> button, choose <b>Website Settings</b>, set <b>Camera</b> to <b>Allow</b>. Then open it from the Home Screen icon.</p>
          <p style="margin:0"><b>iPad:</b> open the app's web address in Safari, tap Share, then <b>Add to Home Screen</b>. Open it from the home-screen icon from then on. This also stops Safari from clearing the saved data.</p>
          <p style="margin:0"><b>Windows laptop:</b> open the app's web address in Edge or Chrome and choose <b>Install</b> in the address bar, or double-click the downloaded <b>index.html</b> file. Data saved from the file and from the web address are kept separately, so use one or move data with a backup.</p></div></details>
      </div>
      <details class="panel adult"><summary><b>Lock the iPad to this app (Guided Access)</b></summary>
        <ol class="steps">
          <li>On the iPad: <b>Settings → Accessibility → Guided Access</b>, turn it on and set a passcode.</li>
          <li>Open ASL Hub, then <b>triple-click</b> the top (or Home) button and tap <b>Start</b>.</li>
          <li>To leave, triple-click again and enter the passcode.</li>
        </ol></details>
      <div class="panel"><h2>Danger zone</h2><div class="setrow"><span><b>Erase everything on this device</b><small>Back up first. This cannot be undone.</small></span><button class="btn danger" data-act="wipe">${icon('trash')} Erase</button></div></div>
    </section>
  </div>`;
}
async function fillStorageInfo() {
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const e = await navigator.storage.estimate();
      const mb = (n) => (n / 1048576).toFixed(n > 1048576 * 100 ? 0 : 1) + ' MB';
      const el = $('#storageUse'); if (el) el.textContent = `${mb(e.usage || 0)} used of about ${mb(e.quota || 0)} available.`;
    } else { const el = $('#storageUse'); if (el) el.textContent = 'Not reported by this browser.'; }
    const ps = $('#persistState');
    if (ps) ps.textContent = navigator.storage && navigator.storage.persisted ? ((await navigator.storage.persisted()) ? 'Protected. The browser will not clear it on its own.' : 'Not protected yet. Tap Protect (on iPad, also add to Home Screen).') : 'Not available in this browser.';
    const os = $('#offlineState');
    if (os) {
      let ready = false; try { ready = localStorage.getItem('hub-offline-ready') === '1'; } catch (e) { /* ignore */ }
      const ctl = 'serviceWorker' in navigator && navigator.serviceWorker.controller;
      os.textContent = ready || ctl ? 'Ready. The app opens with Wi-Fi off.' : 'Not ready yet. Open the app once while online.';
    }
    const ss = $('#schemaState');
    if (ss) {
      const m = await getMeta();
      const c = (m && m.counts) || {};
      const n = (k, one, many) => `${c[k] || 0} ${(c[k] || 0) === 1 ? one : many}`;
      const what = `${n('profiles', 'student', 'students')}, ${n('words', 'word', 'words')}, ${n('phrases', 'phrase', 'phrases')}, ${n('media', 'picture or video', 'pictures and videos')}, ${n('slt', 'tracking entry', 'tracking entries')}`;
      ss.textContent = !m ? `Version ${DB_VERSION}.` : m.migratedFrom ? `Version ${m.version}. Moved from the old app on ${fmtDate(m.migratedAt)} with nothing lost: ${what}.` : `Version ${m.version}. Started fresh on ${fmtDate(m.migratedAt)}.`;
    }
  } catch (e) { /* ignore */ }
}

/* ---------- 🩺 Dev Kit tester: fixed in the top right corner, behind the grown-up PIN ---------- */
function devkitButton() { return SANDBOX ? '' : `<button class="devkitbtn" data-act="selfcheck" aria-label="Dev Kit tester"><span aria-hidden="true">🩺</span></button>`; }
async function openTester() {
  if (!(await adult())) return;
  const { openDevKit } = await import('./devkit/runner.js');
  openDevKit({ videoBps: VIDEO_BPS, pickMime });
}

/* ---------- layers, toast, confirm ---------- */
function openLayer(html, cls = '') {
  const el = document.createElement('div');
  el.className = 'layer ' + cls;
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  el.innerHTML = html;
  $('#layers').appendChild(el);
  setTimeout(() => { const f = el.querySelector('[autofocus],input,button'); if (f) f.focus(); }, 30);
  return el;
}
const closeLayer = (el) => { if (el && el.parentNode) el.parentNode.removeChild(el); };
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, msg.length > 60 ? 8000 : 2800); }
function confirmBox(title, body, ok = 'OK', danger = false) {
  return new Promise((res) => {
    const el = openLayer(`<div class="sheet"><h2>${title}</h2>${body ? `<p style="margin:0">${body}</p>` : ''}<div class="row" style="justify-content:flex-end"><button class="btn ghost" data-m="no">Cancel</button><button class="btn ${danger ? 'danger' : 'blue'}" data-m="yes">${ok}</button></div></div>`);
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (!b && e.target !== el) return; closeLayer(el); res(!!b && b.dataset.m === 'yes'); });
  });
}
function celebrate(text) {
  const mode = S.settings.celebrate;
  if (mode === 'none') return toast(text);
  const el = document.createElement('div');
  el.className = 'celebrate'; el.setAttribute('role', 'status');
  el.innerHTML = `<div><span style="color:var(--orange)">${icon('star', 72)}</span>${esc(text)}</div>`;
  document.body.appendChild(el);
  if (mode === 'flash') { document.body.classList.add('flash'); setTimeout(() => document.body.classList.remove('flash'), 700); }
  setTimeout(() => el.remove(), 1400);
}
function pinPrompt(title = 'Grown-up PIN') {
  return new Promise((res) => {
    const el = openLayer(`<form class="sheet"><h2>${title}</h2><label class="stack"><span>Enter the PIN</span><input class="bigin" type="password" inputmode="numeric" autocomplete="off" maxlength="8" autofocus></label><p class="muted" data-err hidden style="margin:0;color:var(--red)">That PIN doesn't match.</p><div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" data-m="no">Cancel</button><button class="btn blue">Unlock</button></div></form>`);
    const f = el.querySelector('form'); const inp = el.querySelector('input');
    f.addEventListener('submit', async (e) => { e.preventDefault(); if (await checkPin(inp.value, S.settings.pinHash)) { closeLayer(el); res(true); } else { el.querySelector('[data-err]').hidden = false; inp.value = ''; inp.focus(); } });
    el.querySelector('[data-m="no"]').addEventListener('click', () => { closeLayer(el); res(false); });
  });
}
async function adult() {
  if (!S.settings.pinHash || Date.now() < S.adultUntil) return true;
  const ok = await pinPrompt();
  if (ok) S.adultUntil = Date.now() + 10 * 60 * 1000;
  return ok;
}
function textPrompt(title, fields) {
  return new Promise((res) => {
    const el = openLayer(`<form class="sheet"><h2>${title}</h2>${fields.map((f, i) => f.options
      ? `<label class="stack"><span class="lbl">${f.label}</span><select class="sel" name="f${i}">${f.options.map((o) => `<option ${o === f.value ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`
      : `<label class="stack"><span class="lbl">${f.label}</span><input class="txt" name="f${i}" value="${esc(f.value || '')}" ${f.type ? `type="${f.type}" inputmode="numeric"` : ''} autocomplete="off"></label>`).join('')}
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" data-m="no">Cancel</button><button class="btn blue">Save</button></div></form>`);
    el.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); const vals = fields.map((f, i) => el.querySelector(`[name="f${i}"]`).value); closeLayer(el); res(vals); });
    el.querySelector('[data-m="no"]').addEventListener('click', () => { closeLayer(el); res(null); });
  });
}

/* ---------- capture: camera, file, drawing ---------- */
/* Safari records at about 10 Mbps when no bitrate is given. 1.2 Mbps at 480p-540p, 30 fps
   keeps handshapes clear at roughly 0.15 MB per second. */
export const VIDEO_BPS = 1200000;
export const AUDIO_BPS = 64000;
function pickMime() {
  const c = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  if (!window.MediaRecorder || !MediaRecorder.isTypeSupported) return '';
  for (const m of c) { try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (e) { /* skip */ } }
  return '';
}
function downscale(blob, max = 1600) {
  return new Promise((res) => {
    const img = new Image(); const u = URL.createObjectURL(blob);
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      if (s >= 1 && blob.type === 'image/jpeg') { URL.revokeObjectURL(u); return res(blob); }
      const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
      const g = c.getContext('2d'); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u); c.toBlob((b) => res(b || blob), 'image/jpeg', 0.88);
    };
    img.onerror = () => { URL.revokeObjectURL(u); res(blob); };
    img.src = u;
  });
}
function posterFromVideo(blob) {
  return new Promise((res) => {
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto';
    const u = URL.createObjectURL(blob);
    let finished = false;
    const done = (b) => { if (finished) return; finished = true; URL.revokeObjectURL(u); res(b || null); };
    const to = setTimeout(() => done(null), 5000);
    v.onloadeddata = () => { try { v.currentTime = Math.min(0.5, (v.duration || 1) / 3); } catch (e) { clearTimeout(to); done(null); } };
    v.onseeked = () => {
      try {
        if (!v.videoWidth) { clearTimeout(to); return done(null); }
        const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
        c.getContext('2d').drawImage(v, 0, 0); c.toBlob((b) => { clearTimeout(to); done(b); }, 'image/jpeg', 0.8);
      } catch (e) { clearTimeout(to); done(null); }
    };
    v.onerror = () => { clearTimeout(to); done(null); };
    v.src = u;
  });
}
async function fromFile(file) {
  if (!file) return null;
  if (file.type.startsWith('video')) return { kind: 'video', blob: file, poster: await posterFromVideo(file) };
  if (file.type.startsWith('image') || /\.(heic|jpe?g|png|gif|webp)$/i.test(file.name)) return { kind: 'photo', blob: await downscale(file) };
  toast('That file is not a picture or video.');
  return null;
}
function pickFile(accept = 'image/*,video/*') {
  return new Promise((res) => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = accept; inp.className = 'vh';
    document.body.appendChild(inp);
    inp.addEventListener('change', async () => { const f = inp.files && inp.files[0]; inp.remove(); res(await fromFile(f)); });
    inp.addEventListener('cancel', () => { inp.remove(); res(null); });
    inp.click();
  });
}
function captureFlow(kind, opts) {
  if (kind === 'drawing') return openDraw();
  if (kind === 'file') return pickFile();
  return openCamera(kind, opts || {});
}

function openCamera(kind, opts = {}) {
  return new Promise((resolve) => {
    const isVideo = kind === 'video';
    const touchDev = matchMedia('(pointer:coarse)').matches;
    let inFrame = false; try { inFrame = window.top !== window.self; } catch (e) { inFrame = true; }
    const el = openLayer(`<div class="cam">
      <div class="camtop"><h2>${isVideo ? 'Video of me signing' : 'Photo of me signing'}</h2><button class="btn" data-c="cancel">${icon('x')} Cancel</button></div>
      <div class="camstage" id="camStage">
        <video id="camV" playsinline muted autoplay></video>
        ${isVideo ? `<div class="frameguide" id="frameGuide" aria-hidden="true"><svg viewBox="0 0 300 300" preserveAspectRatio="xMidYMax meet" fill="none" stroke="rgba(232,131,58,.95)" stroke-width="4" stroke-dasharray="12 9" stroke-linecap="round"><circle cx="150" cy="78" r="44"/><path d="M150 122v14M40 300c0-70 20-130 70-150 15-6 25-8 40-8s25 2 40 8c50 20 70 80 70 150"/></svg></div>` : '<div class="guide" aria-hidden="true"></div>'}
        <div class="cammsg" id="camMsg">Starting the camera…</div>
        <div class="count" id="camCount" hidden aria-live="assertive"></div>
        <div class="recpill" id="recPill" hidden>RECORDING</div>
        <div class="recbar" id="recBar" hidden><i id="recFill"></i></div>
        <div class="camfallback" id="camFb" hidden>
          <p id="camFbMsg"></p>
          <button class="btn primary big" data-c="retry">${icon(isVideo ? 'video' : 'camera')} Try the camera again</button>
          ${touchDev ? `<label class="btn big">${icon(isVideo ? 'video' : 'camera')} Use the device camera app<input type="file" class="vh" data-c="file" accept="${isVideo ? 'video/*' : 'image/*'}" capture="user"></label>` : ''}
          <label class="btn">${icon('file')} Choose a ${isVideo ? 'video' : 'photo'} file from this computer<input type="file" class="vh" data-c="file" accept="image/*,video/*"></label>
          ${inFrame ? `<a class="btn" href="${esc(location.href)}" target="_blank" rel="noopener">Open My ASL Hub in its own tab</a>` : ''}
        </div>
      </div>
      <div class="camctl">
        <label class="btn">${icon('file')} File<input type="file" class="vh" data-c="file" accept="image/*,video/*"></label>
        <button class="shutter ${isVideo ? 'video' : ''}" id="shutter" aria-label="${isVideo ? 'Start recording' : 'Take photo'}" disabled></button>
        <button class="btn" data-c="flip" id="flipBtn" hidden>${icon('flip')} Switch camera</button>
      </div></div>`, 'full');
    const v = $('#camV', el), stage = $('#camStage', el), msg = $('#camMsg', el), shutter = $('#shutter', el);
    let stream = null, rec = null, chunks = [], finished = false, timer = null, recording = false, cancelled = false, poster = null, busy = false;
    let devices = [], devIdx = -1;
    const stopStream = () => { if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; };
    const finish = (val) => { if (finished) return; finished = true; clearInterval(timer); stopStream(); closeLayer(el); document.removeEventListener('keydown', onKey); resolve(val); };
    const onKey = (e) => { if (e.key === 'Escape') { cancelled = true; if (rec && recording) rec.stop(); finish(null); } };
    document.addEventListener('keydown', onKey);
    const fallback = (text) => { $('#camFbMsg', el).textContent = text; $('#camFb', el).hidden = false; msg.hidden = true; shutter.disabled = true; };

    async function start() {
      stopStream();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return fallback('The live camera is not available here. Open the app in its own tab, or choose a file.');
      const size = isVideo ? { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30, max: 30 } } : { width: { ideal: 1280 }, height: { ideal: 720 } };
      const video = devIdx >= 0 && devices[devIdx] ? Object.assign({ deviceId: { exact: devices[devIdx].deviceId } }, size) : Object.assign({ facingMode: 'user' }, size);
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video, audio: isVideo && !!S.settings.recordSound });
      } catch (e) {
        if (isVideo && S.settings.recordSound) { try { stream = await navigator.mediaDevices.getUserMedia({ video, audio: false }); } catch (e2) { /* fall through */ } }
        if (!stream) return fallback(inFrame ? 'This preview window blocks the camera, so it cannot work here. Use the hosted copy of the app (see your hosting files), or choose a photo file below.' : e && e.name === 'NotAllowedError' ? 'Camera permission is off. Click the camera icon in the address bar and choose Allow, then try again.' : (inFrame ? 'This preview window blocks the camera. Open the app in its own tab (or from your Home Screen) and the camera will work.' : 'The camera could not start. Make sure no other app is using it, then try again.'));
      }
      if (finished) return stopStream();
      v.srcObject = stream;
      try { await v.play(); } catch (e) { /* autoplay may need tap */ }
      const tr = stream.getVideoTracks()[0];
      const facing = tr && tr.getSettings ? tr.getSettings().facingMode : '';
      v.classList.toggle('mirror', !!S.settings.mirrorPreview && facing !== 'environment');
      msg.textContent = isVideo ? 'Head to waist in the outline' : 'Face and hands in the box. Hold the sign still.';
      shutter.disabled = false;
      if (!devices.length && navigator.mediaDevices.enumerateDevices) {
        try { devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput'); } catch (e) { devices = []; }
        if (devices.length > 1) { $('#flipBtn', el).hidden = false; devIdx = Math.max(0, devices.findIndex((d) => tr && d.label === tr.label)); }
      }
    }
    function snap() {
      const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
      c.getContext('2d').drawImage(v, 0, 0);
      return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
    }
    async function countdown() {
      const n = +S.settings.countdown || 0; const cEl = $('#camCount', el);
      for (let i = n; i > 0; i--) { if (finished) return; cEl.textContent = i; cEl.hidden = false; await sleep(1000); }
      cEl.hidden = true;
      if (S.settings.flashCue && !S.settings.reduceMotion) { const f = document.createElement('div'); f.className = 'flashwhite'; stage.appendChild(f); setTimeout(() => f.remove(), 600); }
    }
    async function startRec() {
      busy = true; shutter.disabled = true;
      await countdown();
      if (finished) return;
      const mime = pickMime();
      const ro = { videoBitsPerSecond: VIDEO_BPS }; if (S.settings.recordSound) ro.audioBitsPerSecond = AUDIO_BPS; if (mime) ro.mimeType = mime;
      try { rec = new MediaRecorder(stream, ro); }
      catch (e) { try { rec = new MediaRecorder(stream); } catch (e2) { return fallback('This browser cannot record video here. Use the device camera instead:'); } }
      chunks = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = () => {
        recording = false;
        if (cancelled) return;
        const blob = new Blob(chunks, { type: (rec.mimeType || mime || 'video/mp4').split(';')[0] });
        if (!blob.size) { toast('The recording was empty. Try again.'); return finish(null); }
        finish({ kind: 'video', blob, poster });
      };
      rec.start(250); recording = true;
      const fg = $('#frameGuide', el); if (fg) fg.hidden = true;
      if (S.settings.flashCue) stage.classList.add('rec');
      $('#recPill', el).hidden = false; $('#recBar', el).hidden = false;
      msg.hidden = true;
      shutter.classList.add('stop'); shutter.setAttribute('aria-label', 'Stop recording'); shutter.disabled = false;
      const len = (opts.len || +S.settings.videoLength || 5) * 1000; const t0 = Date.now();
      timer = setInterval(async () => {
        const p = (Date.now() - t0) / len;
        $('#recFill', el).style.width = Math.min(100, p * 100) + '%';
        if (!poster && p > 0.4 && v.videoWidth) { poster = 'pending'; poster = await snap(); }
        if (p >= 1) stopRec();
      }, 100);
    }
    function stopRec() { clearInterval(timer); if (rec && recording && rec.state !== 'inactive') rec.stop(); stage.classList.remove('rec'); }

    shutter.addEventListener('click', async () => {
      if (isVideo) { if (recording) return stopRec(); if (!busy) startRec(); return; }
      if (busy) return; busy = true; shutter.disabled = true;
      await countdown();
      if (finished) return;
      const b = await snap();
      if (!b) { busy = false; shutter.disabled = false; return toast('Could not take the photo. Try again.'); }
      finish({ kind: 'photo', blob: b });
    });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-c]'); if (!b) return;
      if (b.dataset.c === 'cancel') { cancelled = true; if (rec && recording) rec.stop(); finish(null); }
      if (b.dataset.c === 'retry') { $('#camFb', el).hidden = true; msg.hidden = false; msg.textContent = 'Starting the camera…'; start(); }
      if (b.dataset.c === 'flip' && devices.length > 1 && !recording) { devIdx = (devIdx + 1) % devices.length; shutter.disabled = true; start(); }
    });
    el.addEventListener('change', async (e) => {
      const inp = e.target.closest('[data-c="file"]'); if (!inp || !inp.files || !inp.files[0]) return;
      const r = await fromFile(inp.files[0]); if (r) { cancelled = true; finish(r); }
    });
    start();
  });
}

function openDraw() {
  return new Promise((resolve) => {
    const COLORS = [['Black', '#1F2430'], ['Red', '#D23B2E'], ['Orange', '#E8833A'], ['Yellow', '#E8B500'], ['Green', '#1E9A5A'], ['Blue', '#2F5BD3'], ['Purple', '#7A3EB0'], ['Brown', '#7A4E2A']];
    const SIZES = [6, 14, 28];
    let color = COLORS[0][1], size = SIZES[1], erase = false;
    const W = 1200, H = 900;
    const el = openLayer(`<div class="draw ${S.settings.hand === 'left' ? 'lefty' : ''}">
      <div class="tools" role="toolbar" aria-label="Drawing tools">
        ${COLORS.map(([n, h], i) => `<button class="sw8 ${i === 0 ? 'on' : ''}" style="background:${h}" data-d="color" data-v="${h}" aria-label="${n}" aria-pressed="${i === 0}"></button>`).join('')}
        ${SIZES.map((s, i) => `<button class="size ${i === 1 ? 'on' : ''}" data-d="size" data-v="${s}" aria-label="${['Thin', 'Medium', 'Thick'][i]} line"><i style="width:${Math.max(6, s / 1.4)}px;height:${Math.max(6, s / 1.4)}px"></i></button>`).join('')}
        <button class="iconbtn" data-d="erase" aria-label="Eraser" aria-pressed="false">${icon('eraser')}</button>
        <button class="iconbtn" data-d="undo" aria-label="Undo">${icon('undo')}</button>
      </div>
      <div class="drawmain">
        <div class="drawhead"><h2>Draw my sign</h2><div class="row"><button class="btn ghost" data-d="clear">Clear</button><button class="btn ghost" data-d="cancel">Cancel</button><button class="btn primary" data-d="done">${icon('check')} Done</button></div></div>
        <div class="drawwrap"><canvas width="${W}" height="${H}" aria-label="Drawing space. Draw with a finger, pen or mouse."></canvas></div>
      </div></div>`, 'full');
    const cv = $('canvas', el), g = cv.getContext('2d'), wrap = $('.drawwrap', el);
    const strokes = []; let cur = null;
    const fit = () => { const r = wrap.getBoundingClientRect(); const w = Math.max(100, r.width - 24), h = Math.max(100, r.height - 24); const s = Math.min(w / W, h / H); cv.style.width = W * s + 'px'; cv.style.height = H * s + 'px'; };
    fit(); window.addEventListener('resize', fit);
    const paint = () => { g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, W, H); };
    const drawStroke = (st) => {
      g.strokeStyle = st.erase ? '#FFFFFF' : st.color; g.fillStyle = g.strokeStyle; g.lineWidth = st.size; g.lineCap = 'round'; g.lineJoin = 'round';
      if (st.pts.length === 1) { g.beginPath(); g.arc(st.pts[0][0], st.pts[0][1], st.size / 2, 0, Math.PI * 2); g.fill(); return; }
      g.beginPath(); g.moveTo(st.pts[0][0], st.pts[0][1]); for (let i = 1; i < st.pts.length; i++) g.lineTo(st.pts[i][0], st.pts[i][1]); g.stroke();
    };
    const redraw = () => { paint(); strokes.forEach(drawStroke); };
    paint();
    const pt = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
    cv.addEventListener('pointerdown', (e) => { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* ok */ } cur = { color, size: erase ? size * 2 : size, erase, pts: [pt(e)] }; drawStroke(cur); });
    cv.addEventListener('pointermove', (e) => { if (!cur) return; const p = pt(e); const last = cur.pts[cur.pts.length - 1]; cur.pts.push(p); g.strokeStyle = cur.erase ? '#FFFFFF' : cur.color; g.lineWidth = cur.size; g.lineCap = 'round'; g.beginPath(); g.moveTo(last[0], last[1]); g.lineTo(p[0], p[1]); g.stroke(); });
    const end = () => { if (cur) { strokes.push(cur); cur = null; } };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end); cv.addEventListener('pointerleave', end);
    const finish = (val) => { window.removeEventListener('resize', fit); closeLayer(el); resolve(val); };
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-d]'); if (!b) return;
      const d = b.dataset.d;
      if (d === 'color') { color = b.dataset.v; erase = false; $$('.sw8', el).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); $('[data-d="erase"]', el).setAttribute('aria-pressed', 'false'); $('[data-d="erase"]', el).style.background = ''; }
      if (d === 'size') { size = +b.dataset.v; $$('.size', el).forEach((x) => x.classList.toggle('on', x === b)); }
      if (d === 'erase') { erase = !erase; b.setAttribute('aria-pressed', String(erase)); b.style.background = erase ? 'var(--blue-soft)' : ''; }
      if (d === 'undo') { strokes.pop(); redraw(); }
      if (d === 'clear') { strokes.length = 0; redraw(); }
      if (d === 'cancel') finish(null);
      if (d === 'done') { if (!strokes.length) return toast('Draw something first.'); cv.toBlob((blob) => finish(blob ? { kind: 'drawing', blob } : null), 'image/png'); }
    });
  });
}

/* ---------- player & print ---------- */
function openPlayer(words, title) {
  let i = 0, auto = true, t = null;
  const el = openLayer(`<div class="player"><div class="camtop"><h2 style="color:#FFFFFF">${esc(title)}</h2><button class="btn" data-p="close" style="border-color:#FFFFFF;color:#FFFFFF;background:transparent">${icon('x')} Close</button></div>
    <div class="pstage" id="pst"></div>
    <div class="camctl"><button class="btn" data-p="prev" style="border-color:#FFFFFF;color:#FFFFFF;background:transparent">${icon('left')} Back</button><span id="pcount" style="font-weight:700"></span><button class="btn" data-p="auto" style="border-color:#FFFFFF;color:#FFFFFF;background:transparent"></button><button class="btn primary" data-p="next">Next ${icon('right')}</button></div></div>`, 'full');
  const pst = $('#pst', el);
  const show = () => {
    clearTimeout(t);
    const w = words[i]; const v = coverOf(w);
    pst.innerHTML = `<div class="pcard"><div class="media k-${v ? v.kind : ''}">${v && v.kind === 'video' ? `<video autoplay muted playsinline data-media="${v.mediaId}" ${v.posterId ? `data-poster="${v.posterId}"` : ''}></video>${S.settings.captions ? `<span class="cap">${esc(fmtWord(w.word))}</span>` : ''}` : mediaInner(v)}</div><div class="cw">${esc(fmtWord(w.word))}</div></div>`;
    $('#pcount', el).textContent = `${i + 1} of ${words.length}`;
    $('[data-p="auto"]', el).innerHTML = auto ? `${icon('pause')} Pause` : `${icon('play')} Auto-play`;
    hydrate(pst).then(() => {
      const vid = $('video', pst);
      if (vid) { vid.muted = true; vid.play().catch(() => { vid.controls = true; }); vid.onended = () => { if (auto) next(); }; }
      else if (auto) t = setTimeout(next, 2600);
    });
  };
  const next = () => { if (i < words.length - 1) { i++; show(); } else { auto = false; show(); } };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-p]'); if (!b) return;
    const a = b.dataset.p;
    if (a === 'close') { clearTimeout(t); closeLayer(el); }
    if (a === 'next') { if (i < words.length - 1) { i++; show(); } }
    if (a === 'prev') { if (i > 0) { i--; show(); } }
    if (a === 'auto') { auto = !auto; show(); }
  });
  show();
}
async function printProject(p) {
  const ws = p.wordIds.map(wordById).filter(Boolean);
  let box = $('#print'); if (box) box.remove();
  box = document.createElement('div'); box.id = 'print';
  box.innerHTML = `<h1>${esc(p.title)}</h1>${p.type === 'story' && p.text ? `<p>${esc(p.text)}</p>` : ''}<div class="pgrid">${ws.map((w) => { const v = coverOf(w); const id = v ? (v.kind === 'video' ? v.posterId : v.mediaId) : null; return `<div class="pcardp">${id ? `<img alt="" data-media="${id}">` : ''}<div>${esc(fmtWord(w.word))}</div></div>`; }).join('')}</div>`;
  document.body.appendChild(box);
  await hydrate(box);
  await Promise.all($$('img', box).map((im) => im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; })));
  try { window.print(); } catch (e) { toast('Printing is not available here.'); }
}

/* ---------- files out ---------- */
async function saveFile(filename, blob) {
  try {
    if (window.claude && typeof window.claude.use === 'function') {
      const dl = await Promise.race([window.claude.use('downloads'), sleep(2500).then(() => null)]);
      if (dl) {
        try { await dl.save({ filename, data: blob }); return true; }
        catch (e) { if (e && e.code === 'declined') { toast('Not saved.'); return false; } if (e && e.code === 'rate_limited') { toast('Please wait a moment and try again.'); return false; } }
      }
    }
  } catch (e) { /* use plain download */ }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  return true;
}
function abToB64(buf) { const bytes = new Uint8Array(buf); let s = ''; const CH = 0x8000; for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH)); return btoa(s); }
function b64ToAb(b64) { const s = atob(b64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; }
const stamp = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const fmtMB = (n) => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
function backupDays() { return S.settings.lastBackup ? Math.floor((Date.now() - new Date(S.settings.lastBackup)) / 864e5) : Infinity; }
function backupAgo() {
  const d = backupDays(); if (d === Infinity) return 'No backup yet';
  return `Last backup ${d === 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago'}${S.settings.lastBackupBytes ? ' (' + fmtMB(S.settings.lastBackupBytes) + ')' : ''}`;
}
function backupBanner() {
  if (!S.words.length || backupDays() <= 7) return '';
  return `<div class="banner">${icon('download')}<span><b>Time for a backup.</b> ${backupAgo()}. Everything lives on this iPad only.</span><button class="btn" data-act="backup">Back up now</button></div>`;
}
/* Backup format 3: a store-mode .zip with manifest.json and the real video and picture files. */
const BACKUP_STORES = ['profiles', 'words', 'projects', 'slt', 'phrases', 'messages', 'attempts'];
async function buildBackup() {
  const tables = {}; for (const st of BACKUP_STORES) tables[st] = await getAll(st);
  const media = await getAll('media');
  const files = []; const list = [];
  for (const m of media) { const file = `media/${m.id}.${extOf(m.type)}`; list.push({ id: m.id, type: m.type, createdAt: m.createdAt, size: m.data.byteLength, file }); files.push({ name: file, data: m.data }); }
  const manifest = Object.assign({ app: 'sign-dictionary', format: 3, version: 3, exportedAt: now(), media: list }, tables);
  const blob = makeZip([{ name: 'manifest.json', data: JSON.stringify(manifest) }, ...files]);
  return { blob, name: `asl-hub-backup-${stamp()}.zip`, counts: Object.fromEntries(BACKUP_STORES.map((k) => [k, tables[k].length]).concat([['media', media.length]])) };
}
async function exportBackup() {
  toast('Making the backup…');
  let b; try { b = await buildBackup(); } catch (e) { return toast('Could not make the backup. ' + saveWhy(e)); }
  // a fresh tap is needed before the iPad Share sheet can open, so ask for one
  const el = openLayer(`<div class="sheet"><h2>${icon('download', 26)} Backup ready</h2><p style="margin:0">${b.counts.profiles} student${b.counts.profiles === 1 ? '' : 's'}, ${b.counts.words} words, ${b.counts.media} pictures and videos · <b>${fmtMB(b.blob.size)}</b></p>
    <p class="muted" style="margin:0">On iPad, choose <b>Save to Files</b> (or AirDrop it to another iPad). Keep it somewhere other than this iPad.</p>
    <div class="row" style="justify-content:flex-end"><button class="btn ghost" data-m="no">Cancel</button><button class="btn primary big" data-m="share">${icon('download')} Save or share</button></div></div>`);
  el.addEventListener('click', async (e) => {
    const x = e.target.closest('[data-m]'); if (!x) return;
    if (x.dataset.m === 'no') return closeLayer(el);
    const ok = await shareBlob(b.blob, b.name, 'ASL Hub backup');
    closeLayer(el);
    if (ok) { S.settings.lastBackup = now(); S.settings.lastBackupBytes = b.blob.size; await saveSettings(); render(); toast('Backup made.'); }
  });
}
async function readBackupFile(file) {
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  if (head[0] === 0x50 && head[1] === 0x4B) {
    const z = await readZip(file);
    const data = JSON.parse(await z.text('manifest.json'));
    if (data.app !== 'sign-dictionary') throw new Error('not a backup');
    data.media = (data.media || []).map((m) => Object.assign({}, m, { load: () => z.get(m.file) }));
    return data;
  }
  const data = JSON.parse(await file.text());
  if (data.app !== 'sign-dictionary') throw new Error('not a backup');
  data.media = (data.media || []).map((m) => Object.assign({}, m, { load: async () => new Uint8Array(b64ToAb(m.b64)) }));
  return data;
}
const newerOrSame = (a, b) => String(a.updatedAt || a.createdAt || a.at || '') >= String(b.updatedAt || b.createdAt || b.at || '');
async function restoreBackup(file, opts = {}) {
  const merge = !!opts.merge;
  try {
    const data = await readBackupFile(file);
    const v2 = (data.version || 1) >= 2;
    const nWords = (data.words || []).length, nStudents = (data.profiles || []).length;
    const ok = opts.yes || await confirmBox(merge ? 'Add from this backup?' : 'Restore this backup?',
      merge ? `${nStudents} student${nStudents === 1 ? '' : 's'} and ${nWords} words will be added. Nothing on this iPad is removed. When both have the same item, the newer one is kept.`
        : `${nWords} words, ${(data.phrases || []).length} phrases, ${(data.projects || []).length} projects and ${(data.slt || []).length} tracking entries will be added to this device${v2 ? '' : ' (into the student who is open now)'}. Items with the same ID are replaced.`, merge ? 'Add' : 'Restore');
    if (!ok) return false;
    if (!opts.quiet) toast(merge ? 'Adding…' : 'Restoring…');
    const into = S.profileId || (S.profiles[0] && S.profiles[0].id);
    const tag = (r) => { if (!r.profileId) r.profileId = into; return r; };
    const put = async (store, rec) => {
      if (merge) { const have = await getOne(store, rec.id); if (have && (store === 'profiles' || newerOrSame(have, rec))) return; }
      await putOne(store, rec);
    };
    for (const m of data.media || []) {
      if (merge && await getOne('media', m.id)) continue;
      const bytes = await m.load();
      await putOne('media', { id: m.id, type: m.type, createdAt: m.createdAt, data: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
    }
    for (const p of data.profiles || []) await put('profiles', p);
    for (const w of data.words || []) await put('words', tag(w));
    for (const p of data.projects || []) await put('projects', tag(p));
    for (const e of data.slt || []) await put('slt', tag(e));
    for (const x of data.phrases || []) await put('phrases', tag(x));
    for (const x of data.attempts || []) await put('attempts', tag(x));
    for (const x of data.messages || []) await put('messages', x);
    if (!v2 && data.settings) { PROFILE_KEYS.forEach((k) => { if (data.settings[k] !== undefined) S.settings[k] = data.settings[k]; }); await saveSettings(); }
    await load(S.profileId); if (!opts.quiet) toast(merge ? 'Added from the other iPad.' : 'Backup restored.');
    return true;
  } catch (e) { if (isQuota(e)) storageFullAlert(); toast('That file could not be restored. ' + ((e && e.message) || '')); return false; }
}
if (SANDBOX) window.__hub = { buildBackup, restoreBackup }; // Dev Kit only (made-up students)
function exportCSV() {
  const rows = [['student', 'date', 'time', 'word', 'in_dictionary', 'where', 'with', 'purpose', 'how', 'note', 'has_media', 'logged_by']];
  for (const e of S.slt.slice().sort((a, b) => a.at.localeCompare(b.at))) {
    const d = new Date(e.at);
    rows.push([(me() || {}).name || '', `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, `${pad(d.getHours())}:${pad(d.getMinutes())}`, entryWord(e), e.wordId && wordById(e.wordId) ? 'yes' : 'no', e.place, e.partner, e.purpose, (CUES.find((c) => c.id === e.cue) || {}).label || '', e.note, e.mediaId ? 'yes' : 'no', e.loggedBy]);
  }
  const safe = (c) => { let t = String(c == null ? '' : c); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; }; /* stop spreadsheet formulas */
  const csv = rows.map((r) => r.map(safe).join(',')).join('\r\n');
  saveFile(`spontaneous-language-tracking-${stamp()}.csv`, new Blob(['﻿' + csv], { type: 'text/csv' }));
}

/* ---------- actions ---------- */
async function addVersion(w, cap) {
  try {
    const mediaId = await putMedia(cap.blob);
    const posterId = cap.poster && cap.poster instanceof Blob ? await putMedia(cap.poster) : null;
    const ver = { id: uid(), kind: cap.kind, mediaId, posterId, createdAt: now(), checked: false };
    w.versions.push(ver); w.updatedAt = now();
    if (!w.coverId) w.coverId = ver.id;
    await putOne('words', w);
    return ver;
  } catch (e) {
    toast('Could not save. ' + saveWhy(e));
    return null;
  }
}
function setPending(cap) {
  const d = S.draft; clearPending();
  d.pending = Object.assign({}, cap, { url: URL.createObjectURL(cap.blob), posterUrl: cap.poster instanceof Blob ? URL.createObjectURL(cap.poster) : null });
}
function clearPending() {
  const p = S.draft && S.draft.pending;
  if (p) { URL.revokeObjectURL(p.url); if (p.posterUrl) URL.revokeObjectURL(p.posterUrl); S.draft.pending = null; }
}
function newSltDraft(prefill = {}) {
  if (S.sltDraft && S.sltDraft.media) URL.revokeObjectURL(S.sltDraft.media.url);
  S.sltDraft = Object.assign({ wordId: null, other: '', q: '', place: '', partner: '', purpose: '', cue: 'spont', note: '', at: toLocalInput(new Date()), media: null, loggedBy: S.settings.adultName || '' }, prefill);
}
async function newProject(type, wordIds = []) {
  const n = S.projects.filter((p) => p.type === type).length + 1;
  const p = { id: uid(), profileId: S.profileId, type, title: `My ${PTYPES[type].label.toLowerCase()} ${n}`, wordIds, text: '', createdAt: now(), updatedAt: now() };
  S.projects.push(p); await putOne('projects', p);
  return p;
}
async function saveProject(p) { p.updatedAt = now(); await putOne('projects', p); }

async function editWordFlow(w) {
      if (!(await adult())) return;
      const vals = await textPrompt('Change word', [{ label: 'Word', value: w.word }, { label: 'Category', value: w.category || 'Other', options: CATEGORIES }]);
      if (!vals || !vals[0].trim()) return; w.word = vals[0].trim(); w.category = vals[1]; w.updatedAt = now(); await putOne('words', w); render();
}
async function deleteWordFlow(w) {
      if (!(await adult())) return;
      if (!(await confirmBox(`Delete “${esc(w.word)}”?`, 'All its drawings, photos and videos will be removed from this device. Tracking entries stay, marked “not in dictionary”.', 'Delete', true))) return;
      for (const v of w.versions) { await deleteMedia(v.mediaId); await deleteMedia(v.posterId); }
      await deleteMedia(w.refId);
      await delOne('words', w.id); S.words = S.words.filter((x) => x.id !== w.id);
      for (const p of S.projects) if (p.wordIds.includes(w.id)) { p.wordIds = p.wordIds.filter((id) => id !== w.id); await saveProject(p); }
      for (const en of S.slt) if (en.wordId === w.id) { en.word = w.word; en.wordId = null; await putOne('slt', en); }
      go({ name: 'dict' });
}
function projectPicker(w) {
      const list = S.projects.slice().sort((x, y) => y.updatedAt.localeCompare(x.updatedAt));
      const el = openLayer(`<div class="sheet"><h2>Put “${esc(fmtWord(w.word))}” in…</h2>
        ${list.map((p) => `<button class="btn ghost wide" data-m="p" data-id="${p.id}" style="justify-content:space-between"><span>${esc(p.title)}</span><small class="muted">${PTYPES[p.type].label}</small></button>`).join('')}
        <div class="lbl">Or start a new one</div><div class="row">${Object.entries(PTYPES).map(([id, t]) => `<button class="btn" data-m="new" data-type="${id}">${icon('plus', 18)} ${t.label}</button>`).join('')}</div>
        <button class="btn ghost" data-m="close">Cancel</button></div>`);
      el.addEventListener('click', async (ev) => {
        const x = ev.target.closest('[data-m]'); if (!x && ev.target !== el) return;
        closeLayer(el); if (!x || x.dataset.m === 'close') return;
        let p;
        if (x.dataset.m === 'new') p = await newProject(x.dataset.type, [w.id]);
        else { p = S.projects.find((y) => y.id === x.dataset.id); p.wordIds.push(w.id); await saveProject(p); }
        go({ name: 'project', id: p.id });
      });
}

/* ---------- reference picture (helps remember the sign) ---------- */
function refPanel(w) {
  return `<div class="panel stack"><h3>${icon('camera', 20)} Picture to help me remember</h3>
    ${w.refId ? `<div class="refimg"><img alt="Picture for ${esc(w.word)}" data-media="${w.refId}"></div>` : '<p class="muted" style="margin:0">No picture yet. Pick one from the built-in pictures, or use your own.</p>'}
    <div class="row"><button class="btn blue" data-act="ref-builtin">${icon('star')} Pick a picture</button>
      <button class="btn" data-act="ref-paste">${icon('file')} Paste</button>
      <button class="btn ghost" data-act="ref-file">${icon('upload')} Choose file</button>
      <button class="btn ghost" data-act="ref-photo">${icon('camera')} Take a photo</button>
      ${w.refId ? `<button class="btn danger" data-act="ref-clear">${icon('trash')} Remove</button>` : ''}</div>
    <div id="pasteZone" class="pastezone" contenteditable="true" role="textbox" aria-label="Paste a picture here" inputmode="none" spellcheck="false">Tap here, then choose Paste</div>
    <small class="muted">The built-in pictures work without internet. Every picture stays on this device.</small></div>`;
}
async function setReference(w, blob) {
  try {
    const small = await downscale(blob, 1000);
    const id = await putMedia(small);
    const old = w.refId; w.refId = id; w.updatedAt = now();
    await putOne('words', w);
    if (old) await deleteMedia(old);
    toast('Picture saved.'); render();
  } catch (e) { toast('Could not save the picture. ' + saveWhy(e)); }
}
async function refFromBlob(blob) {
  const w = S.route.name === 'word' && wordById(S.route.id);
  if (!w || !blob) return;
  if (!/^image\//.test(blob.type || '')) return toast('That is not a picture.');
  await setReference(w, blob);
}
document.addEventListener('paste', (e) => {
  if (S.route.name !== 'word') return;
  const t = e.target;
  if (t && t.matches && t.matches('input,textarea,select')) return;
  const items = (e.clipboardData && e.clipboardData.items) || [];
  for (const it of items) {
    if (it.kind === 'file' && /^image\//.test(it.type)) { e.preventDefault(); refFromBlob(it.getAsFile()); return; }
  }
  e.preventDefault(); toast('No picture found. Copy a picture (not a link), then paste.');
});
document.addEventListener('beforeinput', (e) => { if (e.target && e.target.id === 'pasteZone' && e.inputType !== 'insertFromPaste') e.preventDefault(); });

document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('#refFind'); if (!a) return;
  setTimeout(() => { if (!document.hidden) toast('If no tab opened, this page blocks new tabs. Open the app from its web address or the downloaded file instead.'); }, 900);
});

/* ================= My ASL Hub: students, home, messages, phrases, practice ================= */
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const initialOf = (n) => (String(n || '?').trim()[0] || '?').toUpperCase();
const avatar = (p, size = 48) => `<span class="avatar" style="width:${size}px;height:${size}px;background:${p.color || '#4E5565'};font-size:${Math.round(size * 0.5)}px" aria-hidden="true">${esc(initialOf(p.name))}</span>`;
const stampOf = (r) => String(r.createdAt || r.at || '');
const byNewest = (a, b) => stampOf(b).localeCompare(stampOf(a));
const byOldest = (a, b) => stampOf(a).localeCompare(stampOf(b));
const phraseMedia = (ph) => ({ kind: ph.kind, mediaId: ph.mediaId, posterId: ph.posterId });
async function blobOfMedia(id) { const m = id && await getOne('media', id); return m ? new Blob([m.data], { type: m.type }) : null; }
const extOf = (t) => ({ 'video/mp4': 'mp4', 'video/webm': 'webm', 'image/png': 'png', 'image/jpeg': 'jpg' }[t] || 'bin');
async function shareBlob(blob, filename, text) {
  try {
    const file = new File([blob], filename, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: text || '', title: filename }); return true; }
  } catch (e) { if (e && e.name === 'AbortError') return false; }
  const ok = await saveFile(filename, blob); if (ok !== false) toast('Saved to downloads.'); return ok !== false;
}

/* ----- who is signing ----- */
function viewWho() {
  return `<div class="stack" style="align-items:center;margin-top:24px;text-align:center"><h1>Who is signing?</h1>
    <div class="whogrid">${S.profiles.map((p) => `<button class="whobtn" data-act="pick-student" data-id="${p.id}">${avatar(p, 96)}<span>${esc(p.name)}</span></button>`).join('')}
</div></div>`;
}
async function addStudent() {
  if (!(await adult())) return;
  const vals = await textPrompt('Add a student', [{ label: 'Name', value: '' }]);
  if (!vals || !vals[0].trim()) return;
  const pr = { id: uid(), name: vals[0].trim().slice(0, 40), color: PCOLORS[S.profiles.length % PCOLORS.length], prefs: {}, createdAt: now() };
  try { await putOne('profiles', pr); S.profiles.push(pr); toast(`${pr.name} added.`); } catch (e) { return toast('Could not save. ' + saveWhy(e)); }
  render();
}
async function deleteStudent(id) {
  if (S.profiles.length < 2) return toast('There must be at least one student.');
  if (!(await adult())) return;
  const pr = profileById(id); if (!pr) return;
  if (!(await confirmBox(`Delete ${esc(pr.name)}?`, 'Their words, phrases, messages, projects, tracking and practice recordings are removed from this device. This cannot be undone. Back up first if you may need them.', 'Delete', true))) return;
  const dm = async (...ids) => { for (const x of ids) await deleteMedia(x); };
  for (const w of await getAll('words')) if (w.profileId === id) { for (const v of w.versions) await dm(v.mediaId, v.posterId); await dm(w.refId); await delOne('words', w.id); }
  for (const p of await getAll('projects')) if (p.profileId === id) await delOne('projects', p.id);
  for (const l of await getAll('slt')) if (l.profileId === id) { await dm(l.mediaId, l.posterId); await delOne('slt', l.id); }
  for (const x of await getAll('phrases')) if (x.profileId === id) { await dm(x.mediaId, x.posterId, x.refId); await delOne('phrases', x.id); }
  for (const x of await getAll('attempts')) if (x.profileId === id) { await dm(x.mediaId, x.posterId); await delOne('attempts', x.id); }
  for (const m of await getAll('messages')) {
    const onlyTo = Array.isArray(m.to) && m.to.length && m.to.every((t) => t === id);
    if (m.fromId === id || onlyTo) { await dm(m.mediaId, m.posterId); await delOne('messages', m.id); }
    else if (Array.isArray(m.to) && m.to.includes(id)) { m.to = m.to.filter((t) => t !== id); await putOne('messages', m); }
  }
  await delOne('profiles', id); S.profiles = S.profiles.filter((p) => p.id !== id);
  S.messages = await getAll('messages');
  if (S.profileId === id) { await activateProfile(S.profiles[0].id); }
  toast('Student deleted.'); render();
}
function studentsPanelHTML() {
  return `<div class="panel"><h2>Students on this device</h2><p class="muted" style="margin:6px 0">Each student has their own words, phrases, practice and settings. A grown-up checks messages before other students see them.</p>
    ${S.profiles.map((p) => `<div class="setrow"><span class="row">${avatar(p, 36)}<b>${esc(p.name)}</b>${p.id === S.profileId ? ' <small>(open now)</small>' : ''}</span><span class="row"><button class="btn ghost" data-act="rename-student" data-id="${p.id}">Rename</button>${S.profiles.length > 1 ? `<button class="btn danger" data-act="del-student" data-id="${p.id}">Delete</button>` : ''}</span></div>`).join('')}
    <div class="row" style="margin-top:10px"><button class="btn" data-act="add-student">${icon('plus')} Add a student</button></div></div>`;
}
function schoolYearPanelHTML() {
  return `<div class="panel"><h2>School year</h2><p class="muted" style="margin:6px 0">Videos stay on this device for the current school year only. At year end, back up anything to keep, then clear.</p><button class="btn" data-act="year-reset">${icon('trash')} Start a new school year…</button></div>`;
}
async function doYearReset(o) {
  const dm = async (...ids) => { for (const x of ids) await deleteMedia(x); };
  try {
    if (o.msgs) for (const m of await getAll('messages')) { await dm(m.mediaId, m.posterId); await delOne('messages', m.id); }
    if (o.phr) for (const x of await getAll('phrases')) { await dm(x.mediaId, x.posterId, x.refId); await delOne('phrases', x.id); }
    if (o.att) for (const x of await getAll('attempts')) if (x.mediaId) { await dm(x.mediaId, x.posterId); x.mediaId = null; x.posterId = null; x.toTeacher = false; x.status = null; await putOne('attempts', x); }
    if (o.dict) for (const w of await getAll('words')) {
      const gone = w.versions.filter((v) => v.kind === 'video'); if (!gone.length) continue;
      for (const v of gone) await dm(v.mediaId, v.posterId);
      w.versions = w.versions.filter((v) => v.kind !== 'video'); if (!w.versions.some((v) => v.id === w.coverId)) w.coverId = w.versions[0] ? w.versions[0].id : null;
      await putOne('words', w);
    }
    if (o.slt) for (const l of await getAll('slt')) if (l.kind === 'video') { await dm(l.mediaId, l.posterId); l.mediaId = null; l.posterId = null; l.kind = null; await putOne('slt', l); }
    S.messages = await getAll('messages');
    const keep = S.profileId; await activateProfile(keep); S.route = { name: 'settings' };
    toast('Cleared. Ready for the new school year.'); render();
  } catch (e) { toast('Could not clear everything. ' + saveWhy(e)); }
}
async function yearReset() {
  if (!(await adult())) return;
  const opts = [['msgs', 'Messages and message videos'], ['phr', 'Phrases and phrase videos'], ['att', 'Practice recordings sent to the teacher'], ['dict', 'Videos inside dictionary words (words, drawings and photos stay)'], ['slt', 'Videos attached to tracking entries (entries stay)']];
  const el = openLayer(`<div class="sheet"><h2>Start a new school year</h2><p style="margin:0">Choose what to clear for <b>every student</b> on this device.</p>
    ${opts.map(([k, l]) => `<label class="setrow"><span>${l}</span><input type="checkbox" class="sw" data-k="${k}" checked></label>`).join('')}
    <button class="btn blue" data-m="backup">${icon('download')} Back up first</button>
    <div class="row" style="justify-content:flex-end"><button class="btn ghost" data-m="no">Cancel</button><button class="btn danger" data-m="go">Clear selected</button></div></div>`);
  el.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-m]'); if (!b) return; const m = b.dataset.m;
    if (m === 'no') return closeLayer(el);
    if (m === 'backup') return exportBackup();
    if (m === 'go') {
      const o = {}; opts.forEach(([k]) => { o[k] = $(`[data-k="${k}"]`, el).checked; });
      if (!(await confirmBox('Clear these now?', 'This cannot be undone.', 'Clear', true))) return;
      closeLayer(el); await doYearReset(o);
    }
  });
}

/* ----- home + message board ----- */
function visibleMessages() {
  const id = S.profileId;
  return S.messages.filter((m) => (m.status === 'approved' && (m.to === 'all' || (Array.isArray(m.to) && m.to.includes(id)))) || m.fromId === id).sort(byNewest);
}
const senderOf = (m) => m.fromId === 'adult' ? { name: m.fromName || 'Grown-up', color: '#1F2430' } : (profileById(m.fromId) || { name: m.fromName || '?', color: '#4E5565' });
const toLabel = (m) => m.to === 'all' ? 'everyone' : (m.to || []).map((id) => (profileById(id) || {}).name || '?').join(', ');
function msgMediaHTML(m) {
  if (!m.mediaId) return '';
  return `<button class="msgmedia media k-${m.kind}" data-act="msg-view" data-id="${m.id}" aria-label="Open this ${esc(KIND_LABEL[m.kind] || 'message').toLowerCase()}">${m.kind === 'video' ? (m.posterId ? `<img alt="" data-media="${m.posterId}">` : '') + `<span class="playbadge">${icon('play', 20)}</span>` : `<img alt="" data-media="${m.mediaId}">`}</button>`;
}
function msgHTML(m) {
  const s = senderOf(m); const mine = m.fromId === S.profileId;
  const isNew = !mine && !(m.readBy && m.readBy[S.profileId]);
  return `<article class="msg ${isNew ? 'new' : ''}"><div class="row">${avatar(s, 40)}<div><b>${esc(s.name)}</b> <span class="muted">to ${esc(toLabel(m))} · ${fmtDate(m.createdAt)} ${fmtTime(m.createdAt)}</span>${isNew ? ' <span class="newtag">NEW</span>' : ''}${m.status === 'pending' ? ' <span class="waittag">Waiting for a grown-up to check</span>' : ''}</div></div>
    ${m.text ? `<p class="msgtext">${esc(m.text)}</p>` : ''}${msgMediaHTML(m)}
    <div class="row"><button class="btn ghost" data-act="msg-del" data-id="${m.id}">${icon('trash', 18)} Delete</button></div></article>`;
}
const showsProjects = (pr) => !pr || !pr.prefs || pr.prefs.showProjects !== false;
const showsMessages = (pr) => !pr || !pr.prefs || pr.prefs.showMessages !== false;
function viewHome() {
  const pr = me();
  const unread = visibleMessages().filter((m) => m.fromId !== S.profileId && !(m.readBy && m.readBy[S.profileId])).length;
  const tile = (act, ic, title, extra = '') => `<button class="bigtile" data-act="${act}" aria-label="${title}"><span class="bigtile-ic">${icon(ic, 64)}</span><span class="bigtile-t">${title}</span>${extra}</button>`;
  const tiles = [
    tile('go-dict', 'book', 'My Dictionary'),
    tile('go-practice', 'star', 'Practice', unseenFeedback().filter((a) => a.feedbackMediaId).length ? `<span class="badge big" aria-label="Teacher feedback to watch">${icon('play', 22)}</span>` : ''),
    showsProjects(pr) ? tile('go-projects', 'folder', 'My projects') : '',
    showsMessages(pr) ? tile('go-messages', 'sentence', 'Messages', unread ? `<span class="badge big" aria-label="${unread} new">${unread}</span>` : '') : ''
  ].join('');
  return `<h1 class="hi">Hi, ${esc(pr ? pr.name : '')}!</h1>${a2hsBanner()}<div class="bigtiles">${tiles}</div>`;
}
function viewMessages() {
  const msgs = visibleMessages().slice(0, 30);
  return `<h1>Messages</h1>
  <div class="row" style="margin:10px 0 4px"><button class="btn primary big" data-act="msg-new">${icon('plus')} New message</button></div>
  <p class="muted" style="margin:4px 0 0">A grown-up checks every message before other students see it.</p>
  <div class="msgs">${msgs.length ? msgs.map(msgHTML).join('') : '<p class="muted">No messages yet.</p>'}</div>`;
}
/* ----- ready-made setups (presets). Record sound stays off in every one. ----- */
const PRESETS = {
  prereader: { label: 'Pre-reader', hint: 'Pictures and signs only. No written words. Bigger text. Projects and Messages hidden.', v: { hidePrint: true, captions: false, textSize: 'large', practicePrint: false, practicePic: true, recordSound: false, showProjects: false, showMessages: false } },
  beginning: { label: 'Beginning reader', hint: 'Pictures with big words and captions. Projects on, Messages hidden.', v: { hidePrint: false, captions: true, textSize: 'large', practicePrint: true, practicePic: true, recordSound: false, showProjects: true, showMessages: false } },
  older: { label: 'Older student', hint: 'Everything on, normal text size.', v: { hidePrint: false, captions: true, textSize: 'normal', practicePrint: true, practicePic: true, recordSound: false, showProjects: true, showMessages: true } }
};
function presetOf(pr) {
  const p = pr && pr.prefs || {}; const pre = PRESETS[p.preset];
  if (!pre) return null;
  const val = (k) => (k === 'showProjects' || k === 'showMessages') ? p[k] !== false : (p[k] !== undefined ? p[k] : DEFAULTS[k]);
  return Object.entries(pre.v).every(([k, v]) => val(k) === v) ? p.preset : null;
}
function presetRowHTML(p) {
  const cur = presetOf(p);
  return `<div class="stack" style="margin:6px 0 10px"><div class="chips" role="group" aria-label="Setup for ${esc(p.name)}">${Object.entries(PRESETS).map(([id, x]) => `<button class="chip ${cur === id ? 'on' : ''}" data-act="preset" data-id="${p.id}" data-p="${id}" aria-pressed="${cur === id}">${x.label}</button>`).join('')}</div>
    <small class="muted">${cur ? esc(PRESETS[cur].hint) : 'Custom: own settings. Pick a setup to change several at once.'}</small></div>`;
}
async function applyPreset(id, key) {
  const pr = profileById(id); const pre = PRESETS[key]; if (!pr || !pre) return;
  if (!presetOf(pr) && !(await confirmBox(`Use “${pre.label}” for ${pr.name}?`, 'This changes several settings at once. You can still fine-tune each one in Settings. Nothing saved is deleted.', 'Use it'))) return;
  pr.prefs = Object.assign({}, pr.prefs, pre.v, { preset: key });
  try { await putOne('profiles', pr); } catch (err) { toast('Could not save. ' + saveWhy(err)); return; }
  if (pr.id === S.profileId) { Object.assign(S.settings, pre.v); applySettings(); }
  toast(`${pr.name}: ${pre.label}.`); render();
}
function viewManage() {
  const row = (p, key, label) => `<label class="setrow"><span><b>${label}</b></span><input type="checkbox" class="sw" data-act="prof-toggle" data-id="${p.id}" data-key="${key}" ${p.prefs && p.prefs[key] === false ? '' : 'checked'}></label>`;
  return `<h1>Manage</h1>
  <div class="setgrid">
    <section class="stack">${studentsPanelHTML()}
      <div class="panel"><h2>Message board</h2><p class="muted" style="margin:6px 0">Post a message that every student sees right away.</p><button class="btn" data-act="msg-adult">${icon('plus')} Message as grown-up</button></div>
    </section>
    <section class="stack">
      <div class="panel"><h2>Setup for each student</h2><p class="muted" style="margin:6px 0">Pick a ready-made setup, or turn My projects and Messages on and off yourself. Record sound stays off. Nothing is deleted.</p>
        ${S.profiles.map((p) => `<h3 class="row" style="margin:14px 0 4px">${avatar(p, 32)} ${esc(p.name)}</h3>${presetRowHTML(p)}${row(p, 'showProjects', 'My projects')}${row(p, 'showMessages', 'Messages')}`).join('')}
      </div>
      ${schoolYearPanelHTML()}
    </section>
  </div>`;
}
function markRead() {
  const id = S.profileId;
  for (const m of visibleMessages()) if (m.fromId !== id && !(m.readBy && m.readBy[id])) { m.readBy = Object.assign({}, m.readBy, { [id]: true }); putOne('messages', m).catch(() => {}); }
}
async function composeMessage(opts = {}) {
  const fromAdult = !!opts.fromAdult;
  const others = S.profiles.filter((p) => p.id !== S.profileId);
  const d = { to: 'all', picked: new Set(), text: opts.text || '', media: opts.media || null, url: null };
  if (d.media) d.url = URL.createObjectURL(d.media.blob);
  const el = openLayer(`<div class="sheet"><h2>${fromAdult ? 'Message from a grown-up' : 'New message'}</h2>
    <div class="stack"><span class="lbl">To</span><div class="chips" id="mTo" role="group" aria-label="Send to"></div></div>
    <label class="stack"><span class="lbl">Words (optional)</span><input id="mText" class="txt" autocomplete="off" maxlength="200" value="${esc(d.text)}"></label>
    <div class="stack"><span class="lbl">Show it</span><div class="row"><button class="btn" data-m="video">${icon('video')} Video</button><button class="btn" data-m="photo">${icon('camera')} Photo</button><button class="btn" data-m="drawing">${icon('pencil')} Draw</button></div><div id="mPrev" class="stack"></div></div>
    <p class="muted" style="margin:0">${fromAdult ? 'Grown-up messages show right away.' : 'A grown-up checks it before others see it.'}</p>
    <div class="row" style="justify-content:flex-end"><button class="btn ghost" data-m="no">Cancel</button><button class="btn primary" data-m="send">${icon('check')} Send</button></div></div>`);
  const paint = () => {
    $('#mTo', el).innerHTML = `<button class="chip ${d.to === 'all' ? 'on' : ''}" data-to="all" aria-pressed="${d.to === 'all'}">Everyone</button>` + others.map((p) => { const on = d.to !== 'all' && d.picked.has(p.id); return `<button class="chip ${on ? 'on' : ''}" data-to="${p.id}" aria-pressed="${on}">${esc(p.name)}</button>`; }).join('');
    $('#mPrev', el).innerHTML = d.media ? `<div class="bigcard" style="max-width:300px"><div class="media k-${d.media.kind}">${d.media.kind === 'video' ? `<video src="${d.url}" controls playsinline></video>` : `<img alt="" src="${d.url}">`}</div></div><button class="btn ghost" data-m="clear">Remove</button>` : '';
  };
  paint();
  const finish = () => { if (d.url) URL.revokeObjectURL(d.url); closeLayer(el); };
  el.addEventListener('input', (e) => { if (e.target.id === 'mText') d.text = e.target.value; });
  el.addEventListener('click', async (e) => {
    const chip = e.target.closest('[data-to]');
    if (chip) { const v = chip.dataset.to; if (v === 'all') { d.to = 'all'; d.picked.clear(); } else { d.to = 'some'; if (d.picked.has(v)) d.picked.delete(v); else d.picked.add(v); if (!d.picked.size) d.to = 'all'; } return paint(); }
    const b = e.target.closest('[data-m]'); if (!b) return; const m = b.dataset.m;
    if (m === 'no') return finish();
    if (m === 'clear') { if (d.url) URL.revokeObjectURL(d.url); d.media = null; d.url = null; return paint(); }
    if (m === 'video' || m === 'photo' || m === 'drawing') {
      const cap = await captureFlow(m, m === 'video' ? { len: +S.settings.phraseLength || 20 } : undefined);
      if (cap) { if (d.url) URL.revokeObjectURL(d.url); d.media = cap; d.url = URL.createObjectURL(cap.blob); paint(); }
      return;
    }
    if (m === 'send') {
      const text = d.text.trim();
      if (!text && !d.media) return toast('Add words, a video, a photo or a drawing first.');
      b.disabled = true;
      try {
        const msg = { id: uid(), fromId: fromAdult ? 'adult' : S.profileId, fromName: fromAdult ? (S.settings.adultName || 'Grown-up') : (me() || {}).name, to: d.to === 'all' ? 'all' : [...d.picked], text, kind: d.media ? d.media.kind : null, mediaId: null, posterId: null, status: fromAdult ? 'approved' : 'pending', createdAt: now(), readBy: {} };
        if (d.media) { msg.mediaId = await putMedia(d.media.blob); if (d.media.poster instanceof Blob) msg.posterId = await putMedia(d.media.poster); }
        await putOne('messages', msg); S.messages.push(msg);
        finish(); celebrate(fromAdult ? 'Sent!' : 'Sent! A grown-up will check it.');
        if (S.route.name === 'home') render();
      } catch (err) { b.disabled = false; toast('Could not send. ' + saveWhy(err)); }
    }
  });
}

/* ----- phrases ----- */
function phraseCardHTML(ph) {
  const v = phraseMedia(ph);
  return `<button class="card" data-act="open-phrase" data-id="${ph.id}" aria-label="${esc(ph.text)}"><div class="media k-${ph.kind}">${mediaInner(v)}</div><div class="cw" style="font-size:1.15rem">${esc(ph.text)}</div></button>`;
}
function viewPhrases() {
  const list = S.phrases.slice().sort(byNewest);
  return `<div class="row spread"><div><h1>My phrases</h1><div class="muted">Record short signed phrases and messages.</div></div><button class="btn primary big" data-act="new-phrase">${icon('plus')} New phrase</button></div>
  <div class="grid">${list.length ? list.map(phraseCardHTML).join('') : `<div class="empty panel" style="grid-column:1/-1"><h2>No phrases yet</h2><p class="muted">Type what you want to say, then record yourself signing it.</p><button class="btn primary big" data-act="new-phrase">${icon('plus')} Make my first phrase</button></div>`}</div>`;
}
function newPhrase() {
  const d = { text: '', media: null, url: null };
  const el = openLayer(`<div class="sheet"><h2>New phrase</h2>
    <label class="stack"><span class="lbl">The words</span><input id="phText" class="bigin" style="font-size:1.5rem" placeholder="I want a snack" autocomplete="off" autocapitalize="none" maxlength="200"></label>
    <div class="stack"><span class="lbl">Show my sign</span><div class="capbtns" style="grid-template-columns:repeat(2,minmax(0,1fr))"><button class="capbtn" data-m="video">${icon('video', 36)}Video of me</button><button class="capbtn" data-m="file">${icon('file', 36)}Choose a video</button></div><div id="phPrev" class="stack"></div></div>
    <div class="row" style="justify-content:flex-end"><button class="btn ghost" data-m="no">Cancel</button><button class="btn primary" data-m="save" disabled>${icon('check')} Save phrase</button></div></div>`);
  const sync = () => { $('[data-m="save"]', el).disabled = !(d.text.trim() && d.media); };
  const paint = () => { $('#phPrev', el).innerHTML = d.media ? `<div class="bigcard" style="max-width:320px"><div class="media k-${d.media.kind}">${d.media.kind === 'video' ? `<video src="${d.url}" controls playsinline></video>` : `<img alt="" src="${d.url}">`}</div></div>` : ''; sync(); };
  const finish = () => { if (d.url) URL.revokeObjectURL(d.url); closeLayer(el); };
  el.addEventListener('input', (e) => { if (e.target.id === 'phText') { d.text = e.target.value; sync(); } });
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-m]'); if (!b) return; const m = b.dataset.m;
    if (m === 'no') return finish();
    if (m === 'video' || m === 'file') {
      const cap = await captureFlow(m, m === 'video' ? { len: +S.settings.phraseLength || 20 } : undefined);
      if (cap) { if (d.url) URL.revokeObjectURL(d.url); d.media = cap; d.url = URL.createObjectURL(cap.blob); paint(); }
      return;
    }
    if (m === 'save') {
      b.disabled = true;
      try {
        const ph = { id: uid(), profileId: S.profileId, text: d.text.trim(), kind: d.media.kind, mediaId: await putMedia(d.media.blob), posterId: null, createdAt: now(), checked: false };
        if (d.media.poster instanceof Blob) ph.posterId = await putMedia(d.media.poster);
        await putOne('phrases', ph); S.phrases.push(ph); finish(); celebrate('Phrase saved!'); go({ name: 'phrase', id: ph.id });
      } catch (err) { b.disabled = false; toast('Could not save. ' + saveWhy(err)); }
    }
  });
}
function viewPhrase() {
  const ph = S.phrases.find((x) => x.id === S.route.id);
  if (!ph) { S.route = { name: 'phrases' }; return viewPhrases(); }
  const known = [...new Set(ph.text.toLowerCase().split(/[^\p{L}\p{N}']+/u).filter(Boolean))].map((t) => S.words.find((w) => w.word.trim().toLowerCase() === t)).filter(Boolean);
  return `<div class="row"><button class="iconbtn" data-act="go-phrases" aria-label="Back to my phrases">${icon('back')}</button><span class="muted">${fmtDate(ph.createdAt)}</span></div>
  <div class="split"><div class="bigcard vwrap"><div class="media k-${ph.kind}">${mediaInner(phraseMedia(ph), true, ph.text, true)}</div>${ph.kind === 'video' ? vctlHTML() : ''}<div class="cw" style="font-size:2rem">${esc(ph.text)}</div></div>
  <div class="stack">
    ${ph.refId ? `<div class="refimg"><img alt="Picture for this phrase" data-media="${ph.refId}"></div>` : ''}
    <button class="btn" data-act="ph-pic">${icon('camera')} ${ph.refId ? 'Change picture' : 'Add a picture'}</button>
    <button class="btn blue big" data-act="ph-practice">${icon('video')} Practice this phrase</button>
    <button class="btn" data-act="ph-send">${icon('plus')} Send as a message</button>
    ${ph.checked ? `<div class="ok">${icon('check', 16)} Teacher checked</div>` : ''}
    ${known.length ? `<div class="lbl">Words in my dictionary</div><div class="chips">${known.map((w) => `<button class="chip" data-act="open" data-id="${w.id}">${esc(fmtWord(w.word))}</button>`).join('')}</div>` : ''}
    <details class="adult"><summary>${icon('lock', 18)} Grown-up tools</summary><div class="stack" style="margin-top:10px">
      <button class="btn ghost" data-act="ph-check">${icon('check')} ${ph.checked ? 'Remove teacher check' : 'Mark teacher checked'}</button>
      <button class="btn ghost" data-act="ph-edit">${icon('pencil')} Change the words</button>
      <button class="btn ghost" data-act="ph-share">${icon('upload')} Share or save the video</button>
      <button class="btn danger" data-act="ph-del">${icon('trash')} Delete this phrase</button></div></details>
  </div></div>`;
}

/* ----- practice ----- */
const signed = () => S.words.filter((w) => coverOf(w));
function lastTry(id) { let t = 0; for (const a of S.attempts) if (a.wordId === id) t = Math.max(t, new Date(a.at).getTime()); return t; }
const pickPractice = (n) => shuffle(signed()).sort((a, b) => lastTry(a.id) - lastTry(b.id)).slice(0, n);
async function logAttempt(o) {
  const a = Object.assign({ id: uid(), profileId: S.profileId, at: now(), result: 'got', toTeacher: false, mediaId: null, posterId: null, status: null, note: '', wordId: null, phraseId: null, label: '' }, o);
  await putOne('attempts', a); S.attempts.push(a); return a;
}
function viewPractice() {
  const n = signed().length; const wk = rangeStart('week');
  const wkA = S.attempts.filter((a) => new Date(a.at) >= wk); const gotN = wkA.filter((a) => a.result === 'got').length;
  const fb = S.attempts.filter((a) => a.toTeacher && (a.status === 'checked' || a.status === 'again')).sort((a, b) => (b.reviewedAt || b.at).localeCompare(a.reviewedAt || a.at)).slice(0, 6);
  const nFocus = focusWords().filter((w) => coverOf(w)).length;
  // written feedback counts as seen once Practice is opened; a video counts once it is watched
  for (const a of fb) if (a.fbSeen === false && !a.feedbackMediaId) { a.fbSeen = true; putOne('attempts', a).catch(() => {}); }
  const fbRow = (a) => `<div class="setrow ${a.feedbackMediaId && a.fbSeen === false ? 'fbnew' : ''}"><span><b>${esc(a.label || 'Practice')}</b><small>${a.status === 'checked' ? 'Checked. Nice work!' : 'Keep practicing.'}${a.note ? ' ' + esc(a.note) : ''}</small></span>
    ${a.feedbackMediaId ? `<button class="btn ${a.fbSeen === false ? 'primary' : ''}" data-act="fb-play" data-id="${a.id}" aria-label="Watch my teacher: ${esc(a.label || 'Practice')}">${icon('play', 20)} Watch</button>` : `<span class="${a.status === 'checked' ? 'ok' : 'muted'}">${a.status === 'checked' ? icon('check', 20) : ''}</span>`}</div>`;
  const tile = (act, ic, title, sub, on) => `<button class="ptile" data-act="${act}" ${on ? '' : 'disabled'}><span style="color:var(--blue)">${icon(ic, 30)}</span><h3>${title}</h3><span class="muted">${sub}</span></button>`;
  return `<h1>Practice</h1><p class="muted">Practice the signs you made. Everything stays on this device.</p>
  <div class="ptiles">${nFocus ? tile('game-focus', 'star', 'This week', `Sign my ${nFocus} This week word${nFocus === 1 ? '' : 's'}.`, true) : ''}${tile('game-sign', 'video', 'Sign it back', n ? 'See the word, sign it, and compare with my sign.' : 'Make a word with a sign first.', n > 0)}${tile('game-which', 'search', 'Which word?', n >= 2 ? 'Watch a sign and pick the word.' : 'Needs 2 words with signs.', n >= 2)}${tile('game-phrase', 'play', 'My phrases', S.phrases.length ? 'Sign my phrases back.' : 'Make a phrase first.', S.phrases.length > 0)}</div>
  <div class="cols2" style="margin-top:18px"><div class="panel"><h2>This week</h2><div class="stats"><div class="stat"><span>Tries</span><b>${wkA.length}</b></div><div class="stat"><span>Got it</span><b>${gotN}</b></div></div></div>
  <div class="panel"><h2>From my teacher</h2>${fb.length ? fb.map(fbRow).join('') : '<p class="muted" style="margin:6px 0">Send a practice recording to your teacher to get feedback.</p>'}</div></div>
`;
}
/* ----- built-in pictures: offline, nothing fetched from outside ----- */
function pickBuiltin(word) {
  return new Promise((resolve) => {
    const cats = Object.keys(PICTURES);
    const matches = bestMatches(word);
    let cat = matches.length ? 'match' : (cats.find((c) => PICTURES[c].some(([n]) => String(word || '').toLowerCase().includes(n))) || cats[0]);
    const el = openLayer(`<div class="sheet wide"><h2>Pick a picture${word ? ` for “${esc(word)}”` : ''}</h2>
      <div class="chips" id="pbCats" role="group" aria-label="Picture group"></div>
      <div class="pbgrid" id="pbGrid"></div>
      <div class="row" style="justify-content:flex-end"><button class="btn ghost" data-pb="no">Cancel</button></div></div>`);
    const paint = () => {
      $('#pbCats', el).innerHTML = (matches.length ? [['match', 'Best match']] : []).concat(cats.map((c) => [c, c])).map(([id, l]) => `<button class="chip ${cat === id ? 'on' : ''}" data-pbcat="${esc(id)}" aria-pressed="${cat === id}">${esc(l)}</button>`).join('');
      const list = cat === 'match' ? matches.map((m) => [m.name, m.e]) : PICTURES[cat];
      $('#pbGrid', el).innerHTML = list.map(([n, e]) => `<button class="pbpic" data-pb="pick" data-e="${esc(e)}" aria-label="Picture: ${esc(n)}"><span class="pbe" aria-hidden="true">${e}</span><span class="pbn">${esc(n)}</span></button>`).join('');
    };
    paint();
    const done = (b) => { closeLayer(el); resolve(b || null); };
    el.addEventListener('click', async (e) => {
      const c = e.target.closest('[data-pbcat]'); if (c) { cat = c.dataset.pbcat; return paint(); }
      const b = e.target.closest('[data-pb]'); if (!b) return;
      if (b.dataset.pb === 'no') return done(null);
      if (b.dataset.pb === 'pick') done(await pictureBlob(b.dataset.e));
    });
  });
}
/* ----- pictures (flash cards): pick, paste, photo or upload on the fly ----- */
function pickPicture(label) {
  return new Promise((resolve) => {
    const el = openLayer(`<div class="sheet"><h2>Picture for “${esc(label || 'this card')}”</h2>
      <div class="stack">
        <button class="btn blue wide" data-pc="builtin">${icon('star')} Pick a built-in picture</button>
        <button class="btn wide" data-pc="paste">${icon('file')} Paste a picture</button>
        <button class="btn wide" data-pc="photo">${icon('camera')} Take a photo</button>
        <button class="btn wide" data-pc="file">${icon('upload')} Choose from my pictures</button>
        <div id="picZone" class="pastezone" contenteditable="true" role="textbox" aria-label="Paste a picture here" inputmode="none" spellcheck="false">Tap here, then choose Paste</div>
        <small class="muted">The picture stays on this device.</small>
      </div><button class="btn ghost" data-pc="no">Cancel</button></div>`);
    const done = (b) => { closeLayer(el); resolve(b || null); };
    el.addEventListener('paste', (e) => {
      e.preventDefault(); e.stopPropagation();
      const items = (e.clipboardData && e.clipboardData.items) || [];
      for (const it of items) if (it.kind === 'file' && /^image\//.test(it.type)) return done(it.getAsFile());
      toast('No picture found. Copy a picture (not a link), then paste.');
    });
    el.addEventListener('beforeinput', (e) => { if (e.target.id === 'picZone' && e.inputType !== 'insertFromPaste') e.preventDefault(); });
    el.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-pc]'); if (!b) return; const k = b.dataset.pc;
      if (k === 'no') return done(null);
      if (k === 'builtin') { const bl = await pickBuiltin(label); if (bl) done(bl); return; }
      if (k === 'paste') {
        try {
          if (!navigator.clipboard || !navigator.clipboard.read) throw new Error('no clipboard');
          const items = await navigator.clipboard.read();
          for (const it of items) { const ty = it.types.find((t) => t.startsWith('image/')); if (ty) return done(await it.getType(ty)); }
          toast('No picture found. Copy a picture first.');
        } catch (err) { const z = $('#picZone', el); if (z) z.focus(); toast('Tap the box, then choose Paste.'); }
        return;
      }
      if (k === 'photo') { const c = await openCamera('photo'); if (c) done(c.blob); return; }
      if (k === 'file') { const f = await pickFile('image/*'); if (f && f.kind === 'photo') done(f.blob); }
    });
  });
}
async function setPicture(target, store, blob) {
  try {
    const small = await downscale(blob, 1000); const id = await putMedia(small);
    const old = target.refId; target.refId = id; target.updatedAt = now();
    await putOne(store, target); if (old) await deleteMedia(old);
    return true;
  } catch (e) { toast('Could not save the picture. ' + saveWhy(e)); return false; }
}

/* ----- practice setup (print / picture choices) ----- */
function practiceSetup(kind) {
  const st = S.settings;
  const titles = { sign: 'Sign it back', which: 'Which word?', phrase: 'My phrases' };
  const el = openLayer(`<div class="sheet"><h2>${titles[kind]}</h2>
    <label class="setrow"><span><b>Show the picture</b><small>Flash card picture for each card.</small></span><input type="checkbox" class="sw" id="pPic" ${st.practicePic ? 'checked' : ''}></label>
    <label class="setrow"><span><b>Show the written word</b><small>Turn off for students who cannot read print yet.</small></span><input type="checkbox" class="sw" id="pPrint" ${st.practicePrint && !st.hidePrint ? 'checked' : ''}></label>
    <label class="setrow"><span><b>How many cards</b></span><select id="pCount" class="sel">${[3, 5, 8, 10].map((n) => `<option ${+st.practiceCount === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <div id="pWarn" class="hint" hidden></div>
    <div class="row" style="justify-content:flex-end"><button class="btn ghost" data-m="no">Cancel</button><button class="btn primary big" data-m="go">${icon('play')} Start</button></div></div>`);
  const read = () => ({ pic: $('#pPic', el).checked, print: $('#pPrint', el).checked, count: +$('#pCount', el).value });
  const check = () => {
    const o = read(); const w = $('#pWarn', el); let msg = '';
    if (!o.pic && !o.print) msg = 'Turn on the picture or the written word.';
    else if (kind === 'which' && !o.print) { const n = S.words.filter((x) => coverOf(x) && x.refId).length; if (n < 2) msg = 'With the written word off, at least 2 words need a picture and a sign. Open a word to add its picture, or turn the written word on.'; }
    else if (kind === 'sign' && !signed().length) msg = 'Make a word with a sign first.';
    w.hidden = !msg; w.textContent = msg; $('[data-m="go"]', el).disabled = !!msg;
  };
  check();
  el.addEventListener('change', check);
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    if (b.dataset.m === 'no') return closeLayer(el);
    if (b.dataset.m !== 'go' || b.disabled) return;
    const o = read(); closeLayer(el);
    S.settings.practicePic = o.pic; S.settings.practicePrint = o.print; S.settings.practiceCount = o.count; saveSettings();
    if (kind === 'sign') { const w = pickPractice(o.count); if (w.length) openSignBack(w.map((x) => ({ word: x })), 'Sign it back', o); }
    if (kind === 'which') { const pool = S.words.filter((x) => coverOf(x) && (o.print || x.refId)); const w = shuffle(pool).sort((a, c) => lastTry(a.id) - lastTry(c.id)).slice(0, o.count); if (w.length && S.words.filter((x) => o.print || x.refId).length >= 2) openWhichWord(w, 'Which word?', o); }
    if (kind === 'phrase') { const p = shuffle(S.phrases).slice(0, o.count); if (p.length) openSignBack(p.map((x) => ({ phrase: x })), 'My phrases', o); }
  });
}

function openSignBack(items, title, opts = { pic: true, print: true }) {
  let i = 0, got = 0, cap = null;
  const el = openLayer(`<div class="player gplay"><div class="camtop"><h2>${esc(title)}</h2><button class="btn" data-p="close">${icon('x')} Close</button></div><div class="gstage" id="gst"></div></div>`, 'full');
  const st = $('#gst', el);
  const it = () => items[i];
  const modelOf = (x) => x.word ? coverOf(x.word) : phraseMedia(x.phrase);
  const textOf = (x) => x.word ? fmtWord(x.word.word) : x.phrase.text;
  const picOf = (x) => (x.word || x.phrase).refId;
  const prog = () => `<div class="gprog">${i + 1} of ${items.length}</div>`;
  function prompt() {
    const x = it(); const m = modelOf(x); const pic = picOf(x);
    const showPic = opts.pic && pic; const none = !showPic && !opts.print;
    st.innerHTML = `${prog()}<div class="gcard">${showPic ? `<div class="refimg gimgbig"><img alt="" data-media="${pic}"></div>` : ''}${opts.print ? `<div class="cw">${esc(textOf(x))}</div>` : ''}${none ? `<div class="ph" style="padding:30px">No picture on this card yet.</div>` : ''}</div>
      <div id="peek" class="gpeek" hidden><div class="media k-${m.kind}" style="border-radius:16px;overflow:hidden">${mediaInner(m, true)}</div></div>
      <div class="row gbtns"><button class="btn ${none ? 'blue' : ''}" data-g="pic">${icon('camera', 22)} ${pic ? 'Change picture' : 'Add a picture'}</button><button class="btn" data-g="peek">${icon('flip', 22)} Flip card: my sign</button><button class="btn" data-g="skip">Skip ${icon('right', 18)}</button><button class="btn primary big" data-g="rec">${icon('video')} Record me</button></div>`;
    hydrate(st);
  }
  function review() {
    const x = it(); const m = modelOf(x);
    st.innerHTML = `${prog()}<div class="gpair"><div class="gside"><div class="lbl">My saved sign</div><div class="media k-${m.kind}">${mediaInner(m, true)}</div></div><div class="gside"><div class="lbl">Me now</div><div class="media k-video"><video src="${cap.url}" controls playsinline autoplay muted loop></video></div></div></div>
      <label class="gsend"><input type="checkbox" class="sw" id="gTeacher"><span>Send to my teacher to check</span></label>
      <div class="row gbtns"><button class="btn" data-g="again">${icon('flip')} Try again</button><button class="btn primary big" data-g="got">${icon('check')} I got it</button></div>`;
    hydrate(st);
  }
  function summary() {
    st.innerHTML = `<div class="gsummary"><span style="color:var(--orange)">${icon('star', 72)}</span><h2>All done!</h2><p style="margin:0;font-size:1.2rem">You got ${got} of ${items.length}.</p><button class="btn primary big" data-p="close">Finish</button></div>`;
    celebrate('Great practice!');
  }
  const next = () => { i++; if (i >= items.length) summary(); else prompt(); };
  async function finishTry(result) {
    const x = it(); const teacher = !!($('#gTeacher', el) && $('#gTeacher', el).checked);
    try {
      const o = { wordId: x.word ? x.word.id : null, phraseId: x.phrase ? x.phrase.id : null, result, toTeacher: teacher, label: textOf(x) };
      if (teacher) { o.mediaId = await putMedia(cap.blob); if (cap.poster instanceof Blob) o.posterId = await putMedia(cap.poster); o.status = 'new'; }
      await logAttempt(o);
    } catch (err) { toast('Could not save. ' + saveWhy(err)); }
    URL.revokeObjectURL(cap.url); cap = null;
    if (result === 'again') return prompt();
    got++; next();
  }
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-p],[data-g]'); if (!b) return;
    if (b.dataset.p === 'close') { if (cap) URL.revokeObjectURL(cap.url); closeLayer(el); render(); return; }
    const g = b.dataset.g;
    if (g === 'peek') { const p = $('#peek', el); p.hidden = !p.hidden; }
    if (g === 'skip') next();
    if (g === 'pic') {
      const x = it(); const blob = await pickPicture(textOf(x));
      if (blob && await setPicture(x.word || x.phrase, x.word ? 'words' : 'phrases', blob)) prompt();
    }
    if (g === 'rec') {
      const x = it(); const c = await openCamera('video', { len: x.phrase ? (+S.settings.phraseLength || 20) : null });
      if (c) { cap = Object.assign({}, c, { url: URL.createObjectURL(c.blob) }); review(); }
    }
    if (g === 'again') finishTry('again');
    if (g === 'got') finishTry('got');
  });
  prompt();
}
function openWhichWord(words, title, opts = { pic: true, print: true }) {
  let i = 0, correct = 0, first = true;
  const el = openLayer(`<div class="player gplay"><div class="camtop"><h2>${esc(title)}</h2><button class="btn" data-p="close">${icon('x')} Close</button></div><div class="gstage" id="gst"></div></div>`, 'full');
  const st = $('#gst', el);
  const pool = S.words.filter((w) => opts.print || w.refId);
  const choiceHTML = (w) => { const img = opts.pic && w.refId; const txt = opts.print || !img;
    return `<button class="btn big gchoice ${img ? 'hasimg' : ''}" data-g="choose" data-id="${w.id}" aria-label="${esc(fmtWord(w.word))}">${img ? `<img class="gimg" alt="" data-media="${w.refId}">` : ''}${txt ? `<span>${esc(fmtWord(w.word))}</span>` : ''}</button>`; };
  function round() {
    const t = words[i]; first = true;
    const choices = shuffle([t, ...shuffle(pool.filter((w) => w.id !== t.id)).slice(0, 3)]);
    st.innerHTML = `<div class="gprog">${i + 1} of ${words.length}</div><div class="gpeek"><div class="media k-${coverOf(t).kind}" style="border-radius:16px;overflow:hidden;aspect-ratio:4/3">${mediaInner(coverOf(t), true)}</div></div>
      <h2>${opts.print ? 'Which word is this sign?' : 'Which picture is this sign?'}</h2><div class="gchoices">${choices.map(choiceHTML).join('')}</div>`;
    hydrate(st).then(() => { const v = $('video', st); if (v) { v.muted = true; v.loop = true; v.play().catch(() => {}); } });
  }
  function summary() {
    st.innerHTML = `<div class="gsummary"><span style="color:var(--orange)">${icon('star', 72)}</span><h2>All done!</h2><p style="margin:0;font-size:1.2rem">${correct} of ${words.length} on the first try.</p><button class="btn primary big" data-p="close">Finish</button></div>`;
    celebrate('Great practice!');
  }
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-p],[data-g]'); if (!b) return;
    if (b.dataset.p === 'close') { closeLayer(el); render(); return; }
    if (b.dataset.g !== 'choose') return;
    const t = words[i];
    if (b.dataset.id === t.id) {
      b.classList.add('right'); $$('.gchoice', el).forEach((x) => { x.disabled = true; });
      try { await logAttempt({ wordId: t.id, result: first ? 'got' : 'again', label: fmtWord(t.word) }); } catch (err) { /* keep playing */ }
      if (first) correct++;
      setTimeout(() => { i++; if (i >= words.length) summary(); else round(); }, 800);
    } else { first = false; b.classList.add('wrong'); b.disabled = true; toast('Not that one. Try again.'); }
  });
  round();
}

/* ----- grown-up review ----- */
/* ----- signed teacher feedback: a short video the student watches on Practice ----- */
const FB_SECONDS = 8;
function fbDraftHTML(id) {
  const d = S.review && S.review.fb && S.review.fb[id];
  if (!d) return `<button class="btn" data-act="rv-fb" data-id="${id}">${icon('video')} Record signed feedback (up to ${FB_SECONDS} seconds)</button>`;
  return `<div class="row"><div class="media k-video rvmedia" style="max-width:260px"><video src="${d.url}" controls playsinline muted></video></div><span class="ok">${icon('check', 18)} Feedback ready. It is saved when you tap Checked or Keep practicing.</span><button class="btn ghost" data-act="rv-fb-clear" data-id="${id}">Remove</button></div>`;
}
const unseenFeedback = () => S.attempts.filter((a) => a.fbSeen === false && (a.status === 'checked' || a.status === 'again'));
function viewReview() {
  const pendMsgs = S.messages.filter((m) => m.status === 'pending').sort(byOldest);
  const pendAtt = ((S.review && S.review.attempts) || []).filter((a) => a.toTeacher && a.status === 'new' && a.mediaId).sort(byOldest);
  const who = (id) => profileById(id) || { name: '?', color: '#4E5565' };
  const msgItem = (m) => { const s = senderOf(m); return `<article class="msg"><div class="row">${avatar(s, 40)}<div><b>${esc(s.name)}</b> <span class="muted">to ${esc(toLabel(m))} · ${fmtDate(m.createdAt)} ${fmtTime(m.createdAt)}</span></div></div>
    ${m.text ? `<p class="msgtext">${esc(m.text)}</p>` : ''}${m.mediaId ? `<div class="media k-${m.kind} rvmedia">${m.kind === 'video' ? `<video controls playsinline data-media="${m.mediaId}" ${m.posterId ? `data-poster="${m.posterId}"` : ''}></video>` : `<img alt="" data-media="${m.mediaId}">`}</div>` : ''}
    <div class="row"><button class="btn blue" data-act="rv-msg-ok" data-id="${m.id}">${icon('check')} Approve</button><button class="btn danger" data-act="rv-msg-del" data-id="${m.id}">${icon('trash')} Delete</button></div></article>`; };
  const attItem = (a) => { const s = who(a.profileId); return `<article class="msg"><div class="row">${avatar(s, 40)}<div><b>${esc(s.name)}</b> <span class="muted">practiced “${esc(a.label || '')}” · ${fmtDate(a.at)}</span></div></div>
    <div class="media k-video rvmedia"><video controls playsinline data-media="${a.mediaId}" ${a.posterId ? `data-poster="${a.posterId}"` : ''}></video></div>
    <label class="stack"><span class="lbl">Note for the student (optional)</span><input class="txt" id="note-${a.id}" maxlength="140" autocomplete="off"></label>
    <div class="stack" id="fb-${a.id}">${fbDraftHTML(a.id)}</div>
    <div class="row"><button class="btn blue" data-act="rv-ok" data-id="${a.id}">${icon('check')} Checked</button><button class="btn" data-act="rv-again" data-id="${a.id}">Keep practicing</button><button class="btn danger" data-act="rv-del" data-id="${a.id}">${icon('trash')} Delete</button></div></article>`; };
  return `<h1>Review</h1>
  <h2 style="margin-top:14px">Messages waiting (${pendMsgs.length})</h2><div class="msgs">${pendMsgs.length ? pendMsgs.map(msgItem).join('') : '<p class="muted">Nothing waiting.</p>'}</div>
  <h2 style="margin-top:22px">Practice recordings to check (${pendAtt.length})</h2><div class="msgs">${pendAtt.length ? pendAtt.map(attItem).join('') : '<p class="muted">Nothing waiting.</p>'}</div>`;
}

/* ----- actions for the Hub ----- */
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const a = b.dataset.act;
  const phr = () => S.phrases.find((x) => x.id === S.route.id);
  switch (a) {
    case 'go-home': go({ name: 'home' }); break;
    case 'go-phrases': S.dictMode = 'phrases'; go({ name: 'dict' }); break;
    case 'go-practice': go({ name: 'practice' }); break;
    case 'grown-enter':
    case 'go-review': if (await adult()) { S.grown = true; S.review = { attempts: await getAll('attempts') }; go({ name: 'review' }); } break;
    case 'go-manage': if (await adult()) { S.grown = true; go({ name: 'manage' }); } break;
    case 'grown-exit': S.grown = false; S.adultUntil = 0; go({ name: me() ? 'home' : 'who' }); break;
    case 'go-messages': go({ name: 'messages' }); break;
    case 'selfcheck': openTester(); break;
    case 'tour': runTour(); break;
    case 'v-slow': case 'v-loop': {
      const vid = b.closest('.vwrap') && b.closest('.vwrap').querySelector('video'); if (!vid) break;
      const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on));
      if (a === 'v-slow') { vid.playbackRate = on ? 0.5 : 1; vid.defaultPlaybackRate = vid.playbackRate; }
      else vid.loop = on;
      if (on) vid.play().catch(() => {});
      break;
    }
    case 'preset': await applyPreset(b.dataset.id, b.dataset.p); break;
    case 'prof-toggle': {
      const pr = profileById(b.dataset.id); if (!pr) break;
      pr.prefs = Object.assign({}, pr.prefs, { [b.dataset.key]: !!b.checked });
      try { await putOne('profiles', pr); } catch (err) { toast('Could not save. ' + saveWhy(err)); }
      render(); break;
    }
    case 'switch-student': if (S.profiles.length < 2) break; S.adultUntil = 0; S.grown = false; S.route = { name: 'who' }; render(); break;
    case 'pick-student': S.adultUntil = 0; S.grown = false; await activateProfile(b.dataset.id); render(); window.scrollTo(0, 0); break;
    case 'add-student': await addStudent(); break;
    case 'rename-student': {
      if (!(await adult())) return; const pr = profileById(b.dataset.id); if (!pr) return;
      const vals = await textPrompt('Rename student', [{ label: 'Name', value: pr.name }]); if (!vals || !vals[0].trim()) return;
      pr.name = vals[0].trim().slice(0, 40); await putOne('profiles', pr); if (pr.id === S.profileId) S.settings.studentName = pr.name; render(); break;
    }
    case 'del-student': await deleteStudent(b.dataset.id); break;
    case 'year-reset': await yearReset(); break;
    case 'msg-new': composeMessage(); break;
    case 'msg-adult': if (await adult()) composeMessage({ fromAdult: true }); break;
    case 'msg-view': {
      const m = S.messages.find((x) => x.id === b.dataset.id); if (!m || !m.mediaId) return;
      const el = openLayer(`<div class="sheet"><h2>${esc(senderOf(m).name)}</h2><div class="bigcard"><div class="media k-${m.kind}">${m.kind === 'video' ? `<video controls playsinline autoplay muted data-media="${m.mediaId}"></video>` : `<img alt="" data-media="${m.mediaId}">`}</div>${m.text ? `<div class="cw" style="font-size:1.5rem">${esc(m.text)}</div>` : ''}</div><div class="row"><button class="btn ghost" data-m="share">${icon('lock', 18)} Grown-up: share or save</button><button class="btn" data-m="close">Close</button></div></div>`);
      hydrate(el);
      el.addEventListener('click', async (ev) => {
        if (ev.target === el) return closeLayer(el);
        const x = ev.target.closest('[data-m]'); if (!x) return;
        if (x.dataset.m === 'close') return closeLayer(el);
        if (x.dataset.m === 'share' && await adult()) { const blob = await blobOfMedia(m.mediaId); if (blob) await shareBlob(blob, `message-${stamp()}.${extOf(blob.type)}`, m.text); }
      });
      break;
    }
    case 'msg-del': {
      const m = S.messages.find((x) => x.id === b.dataset.id); if (!m) return;
      if (m.fromId !== S.profileId && !(await adult())) return;
      if (!(await confirmBox('Delete this message?', '', 'Delete', true))) return;
      await deleteMedia(m.mediaId); await deleteMedia(m.posterId); await delOne('messages', m.id); S.messages = S.messages.filter((x) => x.id !== m.id); render(); break;
    }
    case 'rv-msg-ok': { const m = S.messages.find((x) => x.id === b.dataset.id); if (!m) return; m.status = 'approved'; m.approvedAt = now(); await putOne('messages', m); toast('Approved. Others can see it now.'); render(); break; }
    case 'rv-msg-del': {
      const m = S.messages.find((x) => x.id === b.dataset.id); if (!m) return;
      if (!(await confirmBox('Delete this message?', 'It will not be shown to anyone.', 'Delete', true))) return;
      await deleteMedia(m.mediaId); await deleteMedia(m.posterId); await delOne('messages', m.id); S.messages = S.messages.filter((x) => x.id !== m.id); render(); break;
    }
    case 'rv-ok': case 'rv-again': {
      const x = S.review.attempts.find((y) => y.id === b.dataset.id); if (!x) return;
      const fb = S.review.fb && S.review.fb[x.id];
      try {
        if (fb) { x.feedbackMediaId = await putMedia(fb.blob); if (fb.poster instanceof Blob) x.feedbackPosterId = await putMedia(fb.poster); URL.revokeObjectURL(fb.url); delete S.review.fb[x.id]; }
        x.status = a === 'rv-ok' ? 'checked' : 'again'; x.note = ($('#note-' + x.id) || {}).value || ''; x.fbSeen = false; x.reviewedAt = now();
        await putOne('attempts', x);
      } catch (err) { toast('Could not save. ' + saveWhy(err)); break; }
      const mine = S.attempts.find((y) => y.id === x.id); if (mine) Object.assign(mine, x);
      toast('Saved. The student will see this.'); render(); break;
    }
    case 'rv-fb': {
      const cap = await captureFlow('video', { len: FB_SECONDS }); if (!cap) break;
      S.review.fb = S.review.fb || {};
      const old = S.review.fb[b.dataset.id]; if (old) URL.revokeObjectURL(old.url);
      S.review.fb[b.dataset.id] = Object.assign({}, cap, { url: URL.createObjectURL(cap.blob) });
      const box = $('#fb-' + b.dataset.id); if (box) box.innerHTML = fbDraftHTML(b.dataset.id);
      break;
    }
    case 'rv-fb-clear': {
      const d = S.review.fb && S.review.fb[b.dataset.id]; if (d) { URL.revokeObjectURL(d.url); delete S.review.fb[b.dataset.id]; }
      const box = $('#fb-' + b.dataset.id); if (box) box.innerHTML = fbDraftHTML(b.dataset.id);
      break;
    }
    case 'fb-play': {
      const x = S.attempts.find((y) => y.id === b.dataset.id); if (!x || !x.feedbackMediaId) break;
      const el = openLayer(`<div class="sheet"><h2>${icon('star', 24)} From my teacher</h2><div class="bigcard vwrap"><div class="media k-video"><video controls playsinline autoplay muted data-media="${x.feedbackMediaId}" ${x.feedbackPosterId ? `data-poster="${x.feedbackPosterId}"` : ''}></video></div>${vctlHTML()}</div>${x.note ? `<p class="msgtext">${esc(x.note)}</p>` : ''}<button class="btn primary big" data-m="close">Done</button></div>`);
      hydrate(el);
      el.addEventListener('click', (ev) => { if (ev.target.closest('[data-m="close"]')) { closeLayer(el); render(); } });
      if (x.fbSeen === false) { x.fbSeen = true; putOne('attempts', x).catch(() => {}); }
      break;
    }
    case 'game-focus': {
      const st = S.settings; const ws = shuffle(focusWords().filter((w) => coverOf(w)));
      if (ws.length) openSignBack(ws.map((x) => ({ word: x })), 'This week', { pic: st.practicePic, print: st.practicePrint && !st.hidePrint, count: ws.length });
      break;
    }
    case 'rv-del': {
      const x = S.review.attempts.find((y) => y.id === b.dataset.id); if (!x) return;
      if (!(await confirmBox('Delete this recording?', '', 'Delete', true))) return;
      await deleteMedia(x.mediaId); await deleteMedia(x.posterId); await delOne('attempts', x.id);
      S.review.attempts = S.review.attempts.filter((y) => y.id !== x.id); S.attempts = S.attempts.filter((y) => y.id !== x.id); render(); break;
    }
    case 'new-phrase': newPhrase(); break;
    case 'open-phrase': go({ name: 'phrase', id: b.dataset.id }); break;
    case 'ph-practice': { const p = phr(); if (p) openSignBack([{ phrase: p }], 'Practice this phrase'); break; }
    case 'ph-send': {
      const p = phr(); if (!p) return; const blob = await blobOfMedia(p.mediaId); if (!blob) return toast('Could not open that video.');
      const poster = p.posterId ? await blobOfMedia(p.posterId) : null;
      composeMessage({ text: p.text, media: { kind: p.kind, blob, poster } }); break;
    }
    case 'ph-check': { if (!(await adult())) return; const p = phr(); p.checked = !p.checked; await putOne('phrases', p); render(); break; }
    case 'ph-edit': {
      if (!(await adult())) return; const p = phr();
      const vals = await textPrompt('Change the words', [{ label: 'Words', value: p.text }]); if (!vals || !vals[0].trim()) return;
      p.text = vals[0].trim(); await putOne('phrases', p); render(); break;
    }
    case 'ph-share': { if (!(await adult())) return; const p = phr(); const blob = await blobOfMedia(p.mediaId); if (blob) await shareBlob(blob, `phrase-${stamp()}.${extOf(blob.type)}`, p.text); break; }
    case 'ph-del': {
      if (!(await adult())) return; const p = phr();
      if (!(await confirmBox('Delete this phrase?', 'Its video is removed from this device.', 'Delete', true))) return;
      await deleteMedia(p.mediaId); await deleteMedia(p.posterId); await deleteMedia(p.refId); await delOne('phrases', p.id); S.phrases = S.phrases.filter((x) => x.id !== p.id); go({ name: 'phrases' }); break;
    }
    case 'game-sign': practiceSetup('sign'); break;
    case 'game-which': practiceSetup('which'); break;
    case 'game-phrase': practiceSetup('phrase'); break;
    case 'draft-pic': { const blob = await pickPicture((S.draft && S.draft.word || '').trim() || 'picture'); if (blob && S.draft) { const small = await downscale(blob, 1000); if (S.draft.ref) URL.revokeObjectURL(S.draft.ref.url); S.draft.ref = { blob: small, url: URL.createObjectURL(small) }; render(); } break; }
    case 'draft-pic-clear': if (S.draft && S.draft.ref) { URL.revokeObjectURL(S.draft.ref.url); S.draft.ref = null; render(); } break;
    case 'ref-photo': { const w = wordById(S.route.id); if (!w) return; const c = await openCamera('photo'); if (c) { if (await setPicture(w, 'words', c.blob)) { toast('Picture saved.'); render(); } } break; }
    case 'ph-pic': { const p = phr(); if (!p) return; const blob = await pickPicture(p.text); if (blob && await setPicture(p, 'phrases', blob)) { toast('Picture saved.'); render(); } break; }
  }
});

/* ---------- long-press menu on dictionary cards ---------- */
let suppressClick = false;
function wordMenu(id) {
  const w = wordById(id); if (!w) return;
  const el = openLayer(`<div class="sheet"><h2>${esc(fmtWord(w.word))}</h2>
    <button class="btn ghost wide" data-m="open">${icon('book')} Open</button>
    <button class="btn ghost wide" data-m="project">${icon('folder')} Use in a project</button>
    <button class="btn ghost wide" data-m="log">${icon('chart')} Log spontaneous use</button>
    <button class="btn ghost wide" data-m="edit">${icon('pencil')} Change word or category</button>
    <button class="btn danger wide" data-m="del">${icon('trash')} Delete this word</button>
    <button class="btn ghost wide" data-m="close">Cancel</button></div>`);
  const t0 = Date.now();
  el.addEventListener('click', async (ev) => {
    if (Date.now() - t0 < 700) return; /* ignore the tap that lifts off after a long press */
    const x = ev.target.closest('[data-m]'); if (!x && ev.target !== el) return;
    closeLayer(el); if (!x) return;
    const m = x.dataset.m;
    if (m === 'open') go({ name: 'word', id });
    else if (m === 'project') projectPicker(w);
    else if (m === 'log') { if (await adult()) { S.grown = true; newSltDraft({ wordId: id }); go({ name: 'sltNew' }); } }
    else if (m === 'edit') { await editWordFlow(w); }
    else if (m === 'del') { await deleteWordFlow(w); }
  });
}
(function () {
  let timer = null, sx = 0, sy = 0;
  const cancel = () => { clearTimeout(timer); timer = null; };
  const target = (e) => e.target.closest && e.target.closest('.card[data-act="open"]');
  document.addEventListener('pointerdown', (e) => {
    const c = target(e); if (!c || (e.pointerType === 'mouse' && e.button !== 0)) return;
    sx = e.clientX; sy = e.clientY; cancel();
    timer = setTimeout(() => { timer = null; suppressClick = true; setTimeout(() => { suppressClick = false; }, 600); wordMenu(c.dataset.id); }, 550);
  });
  document.addEventListener('pointermove', (e) => { if (timer && Math.hypot(e.clientX - sx, e.clientY - sy) > 10) cancel(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => document.addEventListener(t, cancel, true));
  document.addEventListener('scroll', cancel, true);
  document.addEventListener('contextmenu', (e) => { const c = target(e); if (c) { e.preventDefault(); cancel(); wordMenu(c.dataset.id); } });
  document.addEventListener('click', (e) => { if (suppressClick && target(e)) { e.stopPropagation(); e.preventDefault(); suppressClick = false; } }, true);
})();

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  const a = b.dataset.act;
  const curWord = () => wordById(S.route.id);
  const curProj = () => S.projects.find((x) => x.id === S.route.id);
  switch (a) {
    case 'go-dict': go({ name: 'dict' }); break;
    case 'go-projects': go({ name: 'projects' }); break;
    case 'go-slt': if (await adult()) { S.grown = true; go({ name: 'sltQuick' }); } break;
    case 'slt-quick': go({ name: 'sltQuick' }); break;
    case 'slt-reports': go({ name: 'slt' }); break;
    case 'slt-iep': openIep(); break;
    case 'ql-word': { const q = S.ql; q.wordId = q.wordId === b.dataset.w ? null : b.dataset.w; if (q.wordId) q.other = ''; render(); break; }
    case 'ql-chip': { const q = S.ql; const f = b.dataset.field; q[f] = q[f] === b.dataset.val && f !== 'cue' ? '' : b.dataset.val; qlRemember(q); render(); break; }
    case 'ql-save': await quickSave(b); break;
    case 'ql-more': { const q = S.ql; newSltDraft({ wordId: q.wordId, other: q.wordId ? '' : q.other, place: q.place, partner: q.partner, purpose: q.purpose, cue: q.cue }); go({ name: 'sltNew' }); break; }
    case 'go-settings': if (await adult()) { S.grown = true; go({ name: 'settings' }); } break;
    case 'cat': S.cat = b.dataset.cat; render(); break;
    case 'focus-only': S.focusOnly = !S.focusOnly; render(); break;
    case 'dict-mode': S.dictMode = b.dataset.mode === 'phrases' ? 'phrases' : 'words'; S.focusOnly = false; render(); break;
    case 'focus-toggle': {
      if (!(await adult())) return; const w = curWord(); if (!w) return;
      if (!w.focus && focusWords().length >= FOCUS_MAX) return toast(`Up to ${FOCUS_MAX} This week words. Take the star off one first.`);
      w.focus = !w.focus; w.updatedAt = now();
      try { await putOne('words', w); toast(w.focus ? 'Starred for This week.' : 'Taken off This week.'); } catch (err) { w.focus = !w.focus; toast('Could not save. ' + saveWhy(err)); }
      render(); break;
    }
    case 'open': go({ name: 'word', id: b.dataset.id }); break;
    case 'new-word': S.draft = { word: S.route.name === 'dict' ? S.q.trim() : '', category: S.cat !== 'All' ? S.cat : 'Other', pending: null }; go({ name: 'new' }); break;
    case 'cap': { const cap = await captureFlow(b.dataset.kind); if (cap && S.draft) { setPending(cap); render(); } break; }
    case 'clear-pending': clearPending(); render(); break;
    case 'save-word': {
      const d = S.draft; const text = d.word.trim(); if (!text || !d.pending) return;
      b.disabled = true;
      let w = S.words.find((x) => x.word.trim().toLowerCase() === text.toLowerCase());
      const isNew = !w;
      if (isNew) w = { id: uid(), profileId: S.profileId, word: text, category: d.category, createdAt: now(), updatedAt: now(), versions: [], coverId: null };
      const ver = await addVersion(w, d.pending);
      if (!ver) { b.disabled = false; return; }
      if (d.ref) { if (!w.refId) { try { await setPicture(w, 'words', d.ref.blob); } catch (err) { /* picture is optional */ } } URL.revokeObjectURL(d.ref.url); }
      if (isNew) S.words.push(w);
      clearPending(); S.draft = null;
      celebrate(isNew ? 'New word saved!' : 'Added another way!');
      go({ name: 'word', id: w.id, v: ver.id });
      break;
    }
    case 'ver': S.route.v = b.dataset.v; render(); break;
    case 'add-ver': {
      const w = curWord(); if (!w) return;
      const cap = await captureFlow(b.dataset.kind); if (!cap) return;
      const ver = await addVersion(w, cap); if (ver) { celebrate('Saved!'); S.route.v = ver.id; render(); }
      break;
    }
    case 'cover': { const w = curWord(); w.coverId = b.dataset.v; await putOne('words', w); toast('This one is on the card now.'); render(); break; }
    case 'check': { if (!(await adult())) return; const w = curWord(); const v = w.versions.find((x) => x.id === b.dataset.v); v.checked = !v.checked; await putOne('words', w); render(); break; }
    case 'edit-word': await editWordFlow(curWord()); break;
    case 'ref-builtin': { const w = curWord(); if (!w) return; const bl = await pickBuiltin(w.word); if (bl) await setReference(w, bl); break; }
    case 'ref-file': { const w = curWord(); const f = await pickFile('image/*'); if (f && f.kind === 'photo') await setReference(w, f.blob); break; }
    case 'ref-paste': {
      try {
        if (!navigator.clipboard || !navigator.clipboard.read) throw new Error('no clipboard');
        const items = await navigator.clipboard.read();
        for (const it of items) { const ty = it.types.find((x) => x.startsWith('image/')); if (ty) { await refFromBlob(await it.getType(ty)); return; } }
        toast('No picture found. Copy a picture first.');
      } catch (err) { const z = $('#pasteZone'); if (z) { z.focus(); } toast('Tap the box, then choose Paste.'); }
      break;
    }
    case 'ref-clear': { if (!(await adult())) return; const w = curWord(); if (!w.refId) return; if (!(await confirmBox('Remove the picture?', 'The word and its signs stay.', 'Remove', true))) return; await deleteMedia(w.refId); w.refId = null; await putOne('words', w); render(); break; }
    case 'del-ver': {
      if (!(await adult())) return; const w = curWord(); const v = w.versions.find((x) => x.id === b.dataset.v);
      if (!(await confirmBox(`Delete this ${KIND_LABEL[v.kind].toLowerCase()}?`, 'It will be removed from this device.', 'Delete', true))) return;
      w.versions = w.versions.filter((x) => x.id !== v.id); if (w.coverId === v.id) w.coverId = w.versions[0] ? w.versions[0].id : null;
      await putOne('words', w); await deleteMedia(v.mediaId); await deleteMedia(v.posterId); S.route.v = null; render(); break;
    }
    case 'del-word': await deleteWordFlow(curWord()); break;
    case 'to-project': projectPicker(curWord()); break;
    case 'log-word': if (await adult()) { S.grown = true; newSltDraft({ wordId: S.route.id }); go({ name: 'sltNew' }); } break;
    case 'new-project': { const p = await newProject(b.dataset.type); go({ name: 'project', id: p.id }); break; }
    case 'open-project': go({ name: 'project', id: b.dataset.id }); break;
    case 'p-add': { const p = curProj(); p.wordIds.push(b.dataset.w); await saveProject(p); render(); const st = $('.stage'); if (st && p.type !== 'poster') st.scrollLeft = st.scrollWidth; break; }
    case 'p-remove': { const p = curProj(); p.wordIds.splice(+b.dataset.i, 1); await saveProject(p); render(); break; }
    case 'p-move': { const p = curProj(); const i = +b.dataset.i, j = i + (+b.dataset.d); if (j < 0 || j >= p.wordIds.length) return; [p.wordIds[i], p.wordIds[j]] = [p.wordIds[j], p.wordIds[i]]; await saveProject(p); render(); break; }
    case 'p-type': { const p = curProj(); p.type = b.dataset.type; await saveProject(p); render(); break; }
    case 'p-play': { const p = curProj(); const ws = p.wordIds.map(wordById).filter(Boolean); if (ws.length) openPlayer(ws, p.title); break; }
    case 'p-print': printProject(curProj()); break;
    case 'p-delete': { const p = curProj(); if (!(await confirmBox('Delete this project?', 'The words stay in the dictionary.', 'Delete', true))) return; await delOne('projects', p.id); S.projects = S.projects.filter((x) => x.id !== p.id); go({ name: 'projects' }); break; }
    case 'slt-new': newSltDraft(); go({ name: 'sltNew' }); break;
    case 'slt-range': S.sltRange = b.dataset.r; render(); break;
    case 'slt-pick': {
      const d = S.sltDraft; d.wordId = d.wordId === b.dataset.w ? null : b.dataset.w; if (d.wordId) { d.other = ''; const o = $('#sltOther'); if (o) o.value = ''; }
      $$('.pick').forEach((x) => { const on = x.dataset.w === d.wordId; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
      break;
    }
    case 'slt-chip': {
      const d = S.sltDraft; const f = b.dataset.field; d[f] = d[f] === b.dataset.val && f !== 'cue' ? '' : b.dataset.val;
      $$(`[data-field="${f}"]`).forEach((x) => { const on = x.dataset.val === d[f]; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
      break;
    }
    case 'slt-media': {
      const cap = await captureFlow(b.dataset.kind); if (!cap || !S.sltDraft) return;
      if (S.sltDraft.media) URL.revokeObjectURL(S.sltDraft.media.url);
      S.sltDraft.media = Object.assign({}, cap, { url: URL.createObjectURL(cap.blob) });
      $('#sltMedia').innerHTML = sltMediaHTML(); break;
    }
    case 'slt-media-clear': if (S.sltDraft.media) { URL.revokeObjectURL(S.sltDraft.media.url); S.sltDraft.media = null; $('#sltMedia').innerHTML = ''; } break;
    case 'slt-save': {
      const d = S.sltDraft;
      const other = d.other.trim();
      let wordId = d.wordId;
      if (!wordId && other) { const m = S.words.find((w) => w.word.trim().toLowerCase() === other.toLowerCase()); if (m) wordId = m.id; }
      if (!wordId && !other) return toast('Pick the word or type it first.');
      b.disabled = true;
      const entry = { id: uid(), profileId: S.profileId, at: d.at ? new Date(d.at).toISOString() : now(), wordId: wordId || null, word: wordId ? wordById(wordId).word : other, place: d.place, partner: d.partner, purpose: d.purpose, cue: d.cue, note: d.note.trim(), loggedBy: d.loggedBy.trim(), mediaId: null, posterId: null, kind: null, createdAt: now() };
      try {
        if (d.media) { entry.mediaId = await putMedia(d.media.blob); entry.kind = d.media.kind; if (d.media.poster instanceof Blob) entry.posterId = await putMedia(d.media.poster); URL.revokeObjectURL(d.media.url); }
        await putOne('slt', entry); S.slt.push(entry);
        if (d.loggedBy.trim() && !S.settings.adultName) { S.settings.adultName = d.loggedBy.trim(); saveSettings(); }
        S.sltDraft = null; toast(`Logged “${fmtWord(entry.word)}”.`); go({ name: 'slt' });
      } catch (err) { b.disabled = false; toast('Could not save. ' + saveWhy(err)); }
      break;
    }
    case 'slt-del': {
      if (!(await confirmBox('Delete this entry?', '', 'Delete', true))) return;
      const en = S.slt.find((x) => x.id === b.dataset.id); await delOne('slt', en.id); await deleteMedia(en.mediaId); await deleteMedia(en.posterId);
      S.slt = S.slt.filter((x) => x.id !== en.id); render(); break;
    }
    case 'slt-view': {
      const en = S.slt.find((x) => x.id === b.dataset.id);
      const el = openLayer(`<div class="sheet"><h2>${esc(fmtWord(entryWord(en)))}</h2><div class="bigcard"><div class="media k-${en.kind}">${en.kind === 'video' ? `<video controls playsinline autoplay muted data-media="${en.mediaId}"></video>` : `<img alt="" data-media="${en.mediaId}">`}</div></div><button class="btn" data-m="close">Close</button></div>`);
      hydrate(el); el.addEventListener('click', (ev) => { if (ev.target === el || ev.target.closest('[data-m]')) closeLayer(el); });
      break;
    }
    case 'slt-csv': exportCSV(); break;
    case 'slt-add-dict': S.draft = { word: b.dataset.word, category: 'Other', pending: null }; go({ name: 'new' }); break;
    case 'pin-set': {
      const vals = await textPrompt('Set a grown-up PIN', [{ label: 'New PIN (4–8 numbers)', value: '', type: 'password' }, { label: 'Type it again', value: '', type: 'password' }]);
      if (!vals) return;
      if (!/^\d{4,8}$/.test(vals[0])) return toast('Use 4 to 8 numbers.');
      if (vals[0] !== vals[1]) return toast('The two PINs did not match.');
      S.settings.pinHash = await makePinRecord(vals[0]); S.adultUntil = Date.now() + 10 * 60 * 1000; await saveSettings(); toast('PIN saved.'); render(); break;
    }
    case 'pin-clear': if (await confirmBox('Remove the PIN?', 'Settings and tracking will open without a PIN.', 'Remove')) { S.settings.pinHash = null; await saveSettings(); render(); } break;
    case 'backup': exportBackup(); break;
    case 'a2hs-dismiss': try { localStorage.setItem('hub-a2hs-hide', '1'); } catch (err) { /* ignore */ } render(); break;
    case 'persist': {
      if (navigator.storage && navigator.storage.persist) { const ok = await navigator.storage.persist(); toast(ok ? 'Protected.' : 'The browser said no. On iPad, add the app to the Home Screen.'); fillStorageInfo(); }
      else toast('Not available in this browser.');
      break;
    }
    case 'wipe': {
      if (!(await confirmBox('Erase everything?', 'All students, words, phrases, messages, pictures, videos, projects and tracking logs on this device will be deleted. This cannot be undone.', 'Erase everything', true))) return;
      for (const s of ['words', 'media', 'projects', 'slt', 'phrases', 'messages', 'attempts', 'profiles']) await clearStore(s);
      urlCache.forEach((u) => URL.revokeObjectURL(u)); urlCache.clear();
      S.profiles = []; S.profileId = null; S.words = []; S.projects = []; S.slt = []; S.phrases = []; S.attempts = []; S.messages = [];
      await load(); toast('Erased.'); break;
    }
  }
});

document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'q') { S.q = t.value; const g = $('#grid'); if (g) { g.innerHTML = gridHTML(); hydrate(g); } }
  else if (t.id === 'wordInput' && S.draft) {
    S.draft.word = t.value;
    const pv = $('#pvWord'); if (pv) pv.textContent = fmtWord(t.value.trim()) || 'my word';
    const h = dupHint(); const dh = $('#dupHint'); if (dh) { dh.textContent = h.replace(/&[^;]+;/g, (m) => ({ '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" }[m] || m)); dh.hidden = !h; }
    const sb = $('#saveWord'); if (sb) sb.disabled = !(t.value.trim() && S.draft.pending);
  }
  else if (S.sltDraft && t.id === 'sltQ') { S.sltDraft.q = t.value; const pk = $('#sltPicks'); pk.innerHTML = sltPicksHTML(); hydrate(pk); }
  else if (S.sltDraft && t.id === 'sltOther') { S.sltDraft.other = t.value; if (t.value.trim()) { S.sltDraft.wordId = null; $$('.pick').forEach((x) => { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); }); } }
  else if (S.ql && t.id === 'qlOther') {
    S.ql.other = t.value; if (t.value.trim()) { S.ql.wordId = null; $$('[data-act="ql-word"]').forEach((x) => { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); }); }
    const sb = $('#qlSave'); if (sb) sb.disabled = !(S.ql.wordId || S.ql.other.trim());
  }
  else if (S.sltDraft && t.id === 'sltNote') S.sltDraft.note = t.value;
  else if (S.sltDraft && t.id === 'sltBy') S.sltDraft.loggedBy = t.value;
  else if (S.sltDraft && t.id === 'sltAt') S.sltDraft.at = t.value;
});
document.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.id === 'catSel' && S.draft) S.draft.category = t.value;
  else if (t.dataset && t.dataset.set) {
    const k = t.dataset.set;
    S.settings[k] = t.type === 'checkbox' ? t.checked : NUMERIC.has(k) ? +t.value : t.value;
    await saveSettings();
    if (t.type !== 'text' && t.tagName !== 'INPUT' || t.type === 'checkbox') render();
  }
  else if (t.id === 'pTitle') { const p = S.projects.find((x) => x.id === S.route.id); if (p) { p.title = t.value.trim() || p.title; await saveProject(p); } }
  else if (t.id === 'pText') { const p = S.projects.find((x) => x.id === S.route.id); if (p) { p.text = t.value; await saveProject(p); } }
  else if (t.id === 'restoreFile' && t.files && t.files[0]) { await restoreBackup(t.files[0]); t.value = ''; }
  else if (t.id === 'mergeFile' && t.files && t.files[0]) { await restoreBackup(t.files[0], { merge: true }); t.value = ''; }
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const layers = $$('#layers > .layer'); const top = layers[layers.length - 1];
  if (top && !top.querySelector('.cam') && !top.querySelector('.draw')) { const c = top.querySelector('[data-m="no"],[data-m="close"],[data-p="close"]'); if (c) c.click(); }
});
const updateNet = () => { const n = $('#net'); if (n) { n.className = 'net ' + (navigator.onLine ? 'on' : 'off'); n.innerHTML = netLabel(); } };
window.addEventListener('online', updateNet);
window.addEventListener('offline', updateNet);

/* offline app shell: service worker built by vite-plugin-pwa */
/* Updates: a new version waits until a safe moment (app just opened, on Who is signing?, or put in
 * the background), so nobody loses a recording. If the old offline copy is stuck, the offline copy
 * is cleared (saved words and videos live in IndexedDB and are never touched) and the app reloads once. */
const BOOTED = Date.now();
let applyUpdate = null; let stale = null; let swReg = null;
function safeMoment() {
  if ($$('#layers > .layer').length || (S.draft && S.draft.pending) || (S.sltDraft && S.sltDraft.media)) return false;
  return document.visibilityState === 'hidden' || Date.now() - BOOTED < 15000 || S.route.name === 'who';
}
async function hardRefresh(build) {
  const key = 'hub-refreshed-' + build;
  try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch (e) { return; }
  try { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); } catch (e) { /* ignore */ }
  try { for (const k of await caches.keys()) await caches['delete'](k); } catch (e) { /* ignore */ }
  location.reload();
}
function tryUpdate() {
  if (!safeMoment()) return;
  if (applyUpdate) { const f = applyUpdate; applyUpdate = null; f(true); return; }
  if (stale && Date.now() - stale.at > 4000) hardRefresh(stale.build);
}
async function checkVersion() {
  if (!navigator.onLine) return;
  try {
    const r = await fetch('/version.json', { cache: 'no-store' }); if (!r.ok) return;
    const { build } = await r.json();
    if (build && build !== __BUILD_ID__) { if (!stale) stale = { build, at: Date.now() }; if (swReg) swReg.update().catch(() => {}); setTimeout(tryUpdate, 5000); }
  } catch (e) { /* offline or blocked */ }
}
function startUpdates() {
  const updateSW = registerSW({
    immediate: true,
    onOfflineReady() { try { localStorage.setItem('hub-offline-ready', '1'); } catch (e) { /* ignore */ } },
    onNeedRefresh() { applyUpdate = updateSW; tryUpdate(); },
    onRegisteredSW(url, reg) { swReg = reg || null; }
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (swReg) swReg.update().catch(() => {}); checkVersion(); } else tryUpdate(); });
  setInterval(() => { if (swReg && navigator.onLine) swReg.update().catch(() => {}); tryUpdate(); }, 30 * 60 * 1000);
  checkVersion();
}
try {
  if ('serviceWorker' in navigator && window.top === window.self) {
    startUpdates();
  }
} catch (e) { /* not available */ }

/* Tour API. In the practice copy it uses the made-up students; in the real app it shows her own
 * screens and only navigates: it never saves, changes or deletes anything. */
const tourApi = {
  demo: SANDBOX,
  async student(route, id) {
    S.grown = false;
    if (SANDBOX && S.profileId !== 'p_demo1') await activateProfile('p_demo1');
    if (!me() && S.profiles.length) await activateProfile(S.profiles[0].id);
    if (!me()) return go({ name: 'who' });
    S.dictMode = 'words'; S.focusOnly = false;
    if (route === 'word') {
      const w = wordById(id) || S.words.find((x) => x.focus) || sortedWords()[0];
      return go(w ? { name: 'word', id: w.id } : { name: 'dict' });
    }
    go({ name: route });
  },
  async grown(route) {
    if (SANDBOX && S.profileId !== 'p_demo1') await activateProfile('p_demo1');
    if (!me() && S.profiles.length) await activateProfile(S.profiles[0].id);
    if (SANDBOX) S.adultUntil = Date.now() + 3600e3;
    if (!S.grown && !(await adult())) return; // PIN cancelled: the card still explains the change
    S.grown = true;
    if (route === 'review') S.review = { attempts: await getAll('attempts') };
    go({ name: route });
  },
  done() { S.grown = false; S.adultUntil = 0; go({ name: me() ? 'home' : 'who' }); }
};
function runTour() { if (!$('.tourcard')) startTour(tourApi); }
(async () => {
  if (TOUR && SANDBOX) { try { await seedTour(); } catch (e) { /* the app still opens */ } }
  await load();
  if (TOUR) {
    try { history.replaceState(null, '', location.pathname + (SANDBOX ? '?sandbox=1' : '')); } catch (e) { /* ignore */ }
    if (window.top === window.self && !S.dbError) runTour();
  }
})();
