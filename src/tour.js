/* "What's new" tour. Runs only in the practice copy (?sandbox=1&tour=1) with made-up students,
 * so nothing in the classroom app is touched. Each step opens the real screen, rings the part
 * that changed, and says what it used to be and why the new way is better. */
import { openDB, SANDBOX_DB } from './db.js';
import { pictureBlob } from './pictures.js';

const T0 = '2026-11-03T14:02:00.000Z';
const ago = (days) => new Date(Date.now() - days * 864e5).toISOString();

/** Fresh made-up classroom for the tour. Pictures are drawn on the device (no real students). */
export async function seedTour() {
  await new Promise((res) => { const r = indexedDB.deleteDatabase(SANDBOX_DB); r.onsuccess = r.onerror = r.onblocked = () => res(); });
  const d = await openDB();
  const media = []; const pic = async (id, e) => { const b = await pictureBlob(e, 360); media.push({ id, type: 'image/png', data: await b.arrayBuffer(), createdAt: T0 }); return id; };
  const W = [['w_apple', 'apple', 'Food & Drink', '🍎', true], ['w_more', 'more', 'Actions', '➕', true], ['w_drink', 'drink', 'Food & Drink', '🥤', true], ['w_play', 'play', 'Actions', '🧸', false], ['w_happy', 'happy', 'Feelings', '😀', false], ['w_dog', 'dog', 'Animals', '🐶', false]];
  const words = [];
  for (const [id, word, category, e, focus] of W) {
    const m = await pic('m_' + word, e);
    words.push({ id, profileId: 'p_demo1', word, category, focus, versions: [{ id: 'v_' + word, kind: 'drawing', mediaId: m, checked: word === 'apple', createdAt: T0 }], coverId: 'v_' + word, refId: m, createdAt: T0, updatedAt: T0 });
  }
  const ph = await pic('m_phrase', '🍎');
  const fb = await pic('m_fb', '👍');
  const att = await pic('m_att', '🙋');
  const slt = [];
  const add = (i, wordId, word, place, partner, purpose, cue) => slt.push({ id: 's_' + i, profileId: 'p_demo1', at: ago(i % 6), wordId, word, place, partner, purpose, cue, note: '', loggedBy: 'Ms. Example', mediaId: null, posterId: null, kind: null, createdAt: ago(i % 6) });
  add(1, 'w_more', 'more', 'Snack / lunch', 'Aide / para', 'Request', 'spont'); add(2, 'w_more', 'more', 'Snack / lunch', 'Teacher', 'Request', 'cue');
  add(3, 'w_drink', 'drink', 'Snack / lunch', 'Aide / para', 'Request', 'spont'); add(4, 'w_happy', 'happy', 'Classroom', 'Peer', 'Comment', 'env');
  add(5, 'w_play', 'play', 'Recess / playground', 'Peer', 'Request', 'spont'); add(6, null, 'bathroom', 'Classroom', 'Teacher', 'Request', 'spont');
  const data = {
    kv: [{ k: 'settings', v: { adultName: 'Ms. Example', lastBackup: ago(9), lastBackupBytes: 0 } }],
    profiles: [
      { id: 'p_demo1', name: 'Demo Student A', color: '#B85C14', prefs: { textSize: 'large', showProjects: true, showMessages: true }, createdAt: T0 },
      { id: 'p_demo2', name: 'Demo Student B', color: '#2F5BD3', prefs: { preset: 'prereader', hidePrint: true, captions: false, textSize: 'large', practicePrint: false, practicePic: true, recordSound: false, showProjects: false, showMessages: false }, createdAt: T0 }
    ],
    words, media, slt,
    phrases: [{ id: 'ph_1', profileId: 'p_demo1', text: 'more apple please', wordIds: ['w_more', 'w_apple'], kind: 'photo', mediaId: ph, posterId: null, checked: false, createdAt: T0 }],
    projects: [{ id: 'pr_1', profileId: 'p_demo1', type: 'sentence', title: 'Snack time', wordIds: ['w_more', 'w_apple', 'w_drink'], text: '', createdAt: T0, updatedAt: T0 }],
    messages: [],
    attempts: [
      { id: 'a_new', profileId: 'p_demo1', at: ago(0), result: 'got', toTeacher: true, mediaId: att, posterId: att, status: 'new', note: '', wordId: 'w_more', phraseId: null, label: 'more' },
      { id: 'a_fb', profileId: 'p_demo1', at: ago(1), result: 'got', toTeacher: true, mediaId: att, posterId: att, status: 'checked', note: 'Great handshape!', wordId: 'w_apple', phraseId: null, label: 'apple', feedbackMediaId: fb, feedbackPosterId: fb, fbSeen: false, reviewedAt: ago(1) }
    ]
  };
  await new Promise((res, rej) => {
    const stores = Object.keys(data); const t = d.transaction(stores, 'readwrite');
    for (const st of stores) for (const rec of data[st]) t.objectStore(st).put(rec);
    t.oncomplete = res; t.onerror = () => rej(t.error);
  });
}

/* Each step: what to open, what to ring, and the story. `was` is the old app; `why` is the point. */
export const STEPS = [
  { title: 'Welcome to the new ASL Hub', now: (a) => a.demo ? 'This is a practice copy with two made-up students. Tap Next to see each change on the real screens.' : 'This tour walks through each change on your own screens. Tap Next to go on, or Exit tour at any time.', why: (a) => a.demo ? 'Nothing here touches your classroom app or your students. You can tap around freely after the tour.' : 'The tour only looks. It never changes, adds or deletes anything.', open: (a) => a.student('home') },
  { title: 'Big picture tiles on Home', was: 'Seven text tabs across the top, including Tracking and Settings.', now: 'A few big picture tiles: My Dictionary, Practice, My projects and Messages.', why: 'Students who can\'t read yet can find their way by picture, and there are fewer places to get lost.', target: '.bigtiles', open: (a) => a.student('home') },
  { title: 'Grown-up tools stay behind the padlock', was: 'Tracking and Settings sat right next to the student tabs, and the PIN was saved as plain text.', now: 'One small padlock opens the Grown-up area. The PIN is stored scrambled.', why: 'Students can\'t wander into tracking or settings, and the PIN can\'t be read off the iPad.', target: '.lockbtn', open: (a) => a.student('home') },
  { title: 'One Grown-up area', now: 'Review, Tracking, Manage and Settings & backups, all in one place with a big "Back to student" button.', why: 'Everything you need as the teacher is together, and handing the iPad back takes one tap.', target: '.grownbar .tabs', open: (a) => a.grown('review') },
  { title: 'Words and phrases together', was: 'Phrases had their own tab.', now: 'My Dictionary has a Words / Phrases switch.', why: 'One place to look, and one less button on Home.', target: '.segs', open: (a) => a.student('dict') },
  { title: '⭐ This week words', was: 'No way to point a student at the week\'s target signs.', now: 'Star up to 5 words per student. A This week chip shows just those.', why: 'Students practice what you\'re teaching right now, not their whole dictionary.', target: '.chip.focus', open: (a) => a.student('dict') },
  { title: 'Safe, built-in pictures', was: '"Find a picture" opened a Google image search on the internet.', now: '"Pick a picture" offers about 200 simple pictures built into the app, by category.', why: 'No internet search in front of kids: no surprises, no ads. It also works with no Wi-Fi.', target: '[data-act="ref-builtin"]', open: (a) => a.student('word', 'w_apple') },
  { title: 'Smaller videos, with Slow and Loop', was: 'Videos were saved at full size and could fill the iPad quickly.', now: 'Sign videos are saved several times smaller, and still look sharp. Slow and Loop buttons sit under each video.', why: 'Far more signs fit on one iPad, and slow-motion helps students see handshapes. If the iPad does fill up, a calm message says so and nothing is lost.', open: (a) => a.student('word', 'w_apple') },
  { title: 'Practice: This week and teacher feedback', was: 'Feedback on practice was text only.', now: 'A This week practice tile, plus signed video feedback from you. A ▶ on the Practice tile shows there\'s something to watch.', why: 'Feedback in ASL works for students who can\'t read yet, and it\'s more personal.', target: '.ptiles', open: (a) => a.student('practice') },
  { title: 'Record feedback in Review', now: 'Under each practice recording: Record signed feedback (up to 8 seconds), then Checked or Keep practicing.', why: 'Reviewing and replying happen in one spot, in a few taps.', target: '[data-act="rv-fb"]', open: (a) => a.grown('review') },
  { title: 'Quick log: 2 taps', was: 'Logging a sign meant a long form, every time.', now: 'Tracking opens on Quick log. Tap the word, tap Save. Where, With whom and Why stay picked from last time.', why: 'You can log a sign in the moment, at snack or on the playground, without stopping the class.', target: '.picks', open: (a) => a.grown('sltQuick') },
  { title: 'IEP summary, ready to print', was: 'You had to export a spreadsheet and work out the numbers yourself.', now: 'Reports has Print IEP summary: signs logged, different words, % spontaneous, why they signed, where and with whom.', why: 'Progress data for IEP meetings in one tap.', target: '[data-act="slt-iep"]', open: (a) => a.grown('slt') },
  { title: 'A ready-made setup per student', was: 'About 17 separate switches to set up for each student.', now: 'Pick Pre-reader, Beginning reader or Older student in Manage. You can still fine-tune any switch.', why: 'Setting up a new student takes one tap, and each student gets a screen that fits them.', target: '[data-act="preset"]', open: (a) => a.grown('manage') },
  { title: 'Backups that are easy to keep', was: 'Backups were one giant text file that could be slow on an iPad.', now: 'Back up makes one smaller .zip and opens the iPad Share sheet: Save to Files or AirDrop. A reminder shows after 7 days. You can also add students from another iPad.', why: 'Your students\' work is much safer, and moving it to a new iPad is simple.', target: '[data-act="backup"]', open: (a) => a.grown('settings') },
  { title: 'That\'s the tour!', now: (a) => a.demo ? 'Tap Finish and try anything you like on the made-up students: star a word, log a sign, record feedback.' : 'Tap Finish to start using it. You can take this tour again any time from Settings & backups.', why: (a) => a.demo ? 'When you\'re happy with it, your students\' work moves over to the new version with nothing lost. A backup comes first.' : 'Everything you had is still here. The new version just makes it simpler and safer.', open: (a) => a.student('home') }
];

export function startTour(api) {
  let i = 0; let busy = false;
  const ring = document.createElement('div'); ring.className = 'tourring'; ring.hidden = true;
  const shade = document.createElement('div'); shade.className = 'tourshade';
  const card = document.createElement('div'); card.className = 'tourcard'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'Tour of what\'s new');
  document.body.append(shade, ring, card);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const place = () => {
    const st = STEPS[i]; const el = st.target && [...document.querySelectorAll(st.target)].find((x) => x.offsetParent !== null);
    if (el) {
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect(); const pad = 8;
      Object.assign(ring.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
      ring.hidden = false; shade.classList.add('clear');
      card.classList.toggle('top', r.top + r.height / 2 > window.innerHeight / 2);
    } else { ring.hidden = true; shade.classList.remove('clear'); card.classList.remove('top'); window.scrollTo(0, 0); }
  };
  const show = async () => {
    busy = true; const st = STEPS[i];
    const txt = (v) => typeof v === 'function' ? v(api) : v;
    shade.hidden = ring.hidden = card.hidden = true;
    try { await st.open(api); } catch (e) { /* keep going: the card still explains the change */ }
    await new Promise((r) => setTimeout(r, 150));
    shade.hidden = card.hidden = false;
    card.innerHTML = `<div class="tourcount">${i + 1} of ${STEPS.length}</div><h2>${esc(st.title)}</h2>
      ${st.was ? `<p class="tourwas"><b>Before:</b> ${esc(st.was)}</p>` : ''}<p class="tournow">${st.was ? '<b>Now:</b> ' : ''}${esc(txt(st.now))}</p>
      <p class="tourwhy"><b>Why it's better:</b> ${esc(txt(st.why))}</p>
      <div class="tourbtns"><button class="btn ghost" data-t="end">${i === STEPS.length - 1 ? '' : 'Exit tour'}</button><span></span>
      ${i ? '<button class="btn" data-t="back">Back</button>' : ''}<button class="btn primary big" data-t="next">${i === STEPS.length - 1 ? 'Finish' : 'Next'}</button></div>`;
    if (i === STEPS.length - 1) card.querySelector('[data-t="end"]').remove();
    place(); card.querySelector('[data-t="next"]').focus(); busy = false;
  };
  const end = () => { ring.remove(); shade.remove(); card.remove(); window.removeEventListener('resize', place); api.done(); };
  card.addEventListener('click', (e) => {
    const b = e.target.closest('[data-t]'); if (!b || busy) return;
    if (b.dataset.t === 'end') return end();
    if (b.dataset.t === 'back') { i = Math.max(0, i - 1); return show(); }
    if (i === STEPS.length - 1) return end();
    i++; show();
  });
  window.addEventListener('resize', place);
  show();
}
