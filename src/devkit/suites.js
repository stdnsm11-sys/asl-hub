/* On-device feature tests. Each one starts from a fresh sandbox of made-up students,
 * then taps through the real app like a person would. Student work is never touched. */
import { expect, sleep } from './driver.js';
import { snapshot } from './fixture.js';
import { SANDBOX_DB } from '../db.js';

const PIN = '1234';
const snap = () => snapshot(indexedDB, SANDBOX_DB);
function putRec(store, rec) {
  return new Promise((res, rej) => {
    const r = indexedDB.open(SANDBOX_DB);
    r.onerror = () => rej(r.error);
    r.onsuccess = () => { const db = r.result; const t = db.transaction(store, 'readwrite'); t.objectStore(store).put(rec); t.oncomplete = () => { db.close(); res(); }; t.onerror = () => { db.close(); rej(t.error); }; };
  });
}
function delRec(store, id) {
  return new Promise((res, rej) => {
    const r = indexedDB.open(SANDBOX_DB);
    r.onerror = () => rej(r.error);
    r.onsuccess = () => { const db = r.result; const t = db.transaction(store, 'readwrite'); t.objectStore(store).delete(id); t.oncomplete = () => { db.close(); res(); }; t.onerror = () => { db.close(); rej(t.error); }; };
  });
}
function readAll(store) {
  return new Promise((res, rej) => {
    const r = indexedDB.open(SANDBOX_DB);
    r.onerror = () => rej(r.error);
    r.onsuccess = () => { const db = r.result; const q = db.transaction(store).objectStore(store).getAll(); q.onsuccess = () => { db.close(); res(q.result); }; q.onerror = () => { db.close(); rej(q.error); }; };
  });
}
const GROWN_NAMES = ['Tracking', 'Settings', 'Review', 'Manage', 'Grown-up review', 'Message as grown-up', 'Add a student'];

async function pickA(d) { await d.tap('Demo Student A'); await d.el('h1.hi'); }
async function unlock(d, pin = PIN) {
  await d.tap('Grown-ups');
  await d.fill('input.bigin', pin); await d.submit('input.bigin');
}
async function drawWord(d, word) {
  await d.tap('My Dictionary');
  await d.tap(/^(Make my first word|New word)/);
  await d.fill('#wordInput', word);
  await d.tap(/Draw it/);
  await d.draw('.layer canvas, canvas');
  await d.tap(/^Done/);
  await d.tap(/Save to my dictionary/);
}

export const SUITES = [
  { id: 'upgrade', name: 'Old data moves over safely', run: async (t, d, ctx) => {
    await t.step('The made-up old database (version 2) opens', async () => { await d.text('Who is signing?'); });
    const after = await snap();
    await t.step('Upgraded to version 3', () => expect(after.version === 3, `Version is ${after.version}`));
    await t.step('Every record carried over', () => expect(JSON.stringify(after.counts) === JSON.stringify(ctx.seeded.counts), `Counts ${JSON.stringify(after.counts)}`));
    await t.step('Every video and picture identical, byte for byte', () => expect(JSON.stringify(after.mediaSums) === JSON.stringify(ctx.before.mediaSums), 'A media file changed'));
    await t.step('Both students show on Who is signing?', async () => { await d.button('Demo Student A'); await d.button('Demo Student B'); });
  } },

  { id: 'student', name: 'Student mode is simple', run: async (t, d) => {
    await t.step('No "Add a student" for students', () => expect(!d.buttons(/Add a student/).length, 'Add a student is showing'));
    await pickA(d);
    await t.step('Home has 2 to 4 big picture tiles', () => { const n = d.$$('.bigtile').length; expect(n >= 2 && n <= 4, `${n} tiles`); });
    await t.step('No grown-up buttons on the student screen', () => { const seen = GROWN_NAMES.filter((n) => d.buttons(n).length); expect(!seen.length, 'Showing: ' + seen.join(', ')); });
    await t.step('Home tiles are big enough to tap (64 px or more)', () => {
      const small = d.$$('.bigtile').filter((b) => { const r = b.getBoundingClientRect(); return r.width < 64 || r.height < 64; });
      expect(!small.length, `${small.length} tile(s) too small`);
    });
    await t.step('Padlock is easy for an adult to tap (44 px or more)', async () => { const r = (await d.button('Grown-ups')).getBoundingClientRect(); expect(r.width >= 44 && r.height >= 44, `${Math.round(r.width)}x${Math.round(r.height)}`); });
    await t.step('Fits the screen with no side-scrolling', () => expect(d.doc.documentElement.scrollWidth <= d.win.innerWidth + 1, 'Page is wider than the screen'));
  } },

  { id: 'lock', name: 'Grown-up lock and PIN', run: async (t, d) => {
    await pickA(d);
    await t.step('Padlock asks for the PIN', async () => { await d.tap('Grown-ups'); await d.el('input.bigin'); });
    await t.step('A wrong PIN is refused', async () => { await d.fill('input.bigin', '9999'); await d.submit('input.bigin'); await d.text("That PIN doesn't match."); await d.tap('Cancel'); });
    await t.step('The old PIN opens the grown-up area', async () => { await unlock(d); await d.waitFor(() => d.$('h1') && d.$('h1').textContent === 'Review', 'the Review screen'); });
    await t.step('PIN is stored scrambled, not as plain text', async () => { const s = await snap(); expect(!s.kv.settings.pin && s.kv.settings.pinHash && /^[0-9a-f]{64}$/.test(s.kv.settings.pinHash.hash), 'PIN is not hashed'); });
    await t.step('Switching students locks it again', async () => {
      await d.tap(/^Back to/); await d.tap('Switch student'); await d.tap('Demo Student B'); await d.el('h1.hi');
      await d.tap('Grown-ups'); await d.el('input.bigin'); await d.tap('Cancel');
    });
  } },

  { id: 'wording', name: 'Neutral wording (no he/his)', run: async (t, d) => {
    await pickA(d);
    const texts = [d.bodyText()];
    await unlock(d);
    for (const tab of [/^Tracking/, /^Manage/, /^Settings/, /^Review/]) { await d.tap(tab); await sleep(150); texts.push(d.bodyText()); }
    await d.tap(/^Tracking/); await d.tap(/Reports/); texts.push(d.bodyText()); await d.tap(/Log a sign/); await sleep(150); texts.push(d.bodyText());
    await t.step('No "he", "his" or "him" on any screen', () => { const hit = texts.find((x) => /\b(he|his|him)\b/i.test(x)); expect(!hit, 'Found: ' + (hit || '').match(/.{0,30}\b(he|his|him)\b.{0,30}/i)?.[0]); });
    await t.step('Tracking says "Why they signed"', () => expect(texts.join(' ').includes('Why they signed'), 'Missing "Why they signed"'));
  } },

  { id: 'tiles', name: 'Hide My projects and Messages per student', run: async (t, d) => {
    await pickA(d);
    await unlock(d);
    await d.tap(/^Manage/);
    await t.step('Turn both off for Demo Student A', async () => {
      const boxes = await d.waitFor(() => { const b = d.$$('[data-act="prof-toggle"][data-id="p_demo1"]'); return b.length === 2 && b; }, 'the switches');
      boxes.forEach((b) => b.click()); await sleep(300);
    });
    await d.tap(/^Back to/);
    await t.step('Tiles are gone from Home', async () => { await d.el('h1.hi'); expect(!d.buttons('My projects').length && !d.buttons('Messages').length, 'Tiles still showing'); });
    await t.step('Nothing was deleted', async () => { const s = await snap(); expect(s.counts.projects === 1 && s.counts.messages === 1, 'A project or message was deleted'); });
  } },

  { id: 'word', name: 'Make a word with a drawing', run: async (t, d) => {
    await pickA(d);
    await t.step('Draw and save "cat"', async () => { await drawWord(d, 'cat'); await d.waitFor(() => d.bodyText().includes('cat'), 'the saved word'); });
    await t.step('"cat" is in the dictionary', async () => { await d.tap('Home'); await d.tap('My Dictionary'); await d.button('cat'); });
    await t.step('Saved on the device', async () => { const s = await snap(); expect(s.counts.words === 4, `${s.counts.words} words`); });
  } },

  { id: 'video', name: 'Record a sign video (camera)', camera: true, run: async (t, d) => {
    await pickA(d);
    const before = await snap();
    await d.tap('My Dictionary'); await d.tap(/^(Make my first word|New word)/); await d.fill('#wordInput', 'ball');
    await t.step('Camera opens with the head-to-waist outline', async () => { await d.tap(/Video of me/); await d.el('#frameGuide', 15000); await d.waitFor(() => !d.$('#shutter').disabled, 'the camera to start (allow the camera if asked)', 20000); });
    await t.step('Outline hides while recording', async () => { d.$('#shutter').click(); await d.waitFor(() => d.$('#frameGuide') && d.$('#frameGuide').hidden, 'the outline to hide', 6000); });
    await t.step('Recording stops on its own and saves', async () => { await d.tap(/Save to my dictionary/, 20000); await d.waitFor(() => d.bodyText().includes('ball'), 'the saved word'); });
    await t.step('Video is small: about 1.2 Mbps, under 2.5', async () => {
      const s = await snap();
      const added = Object.keys(s.mediaBytes).filter((k) => !(k in before.mediaBytes)).map((k) => s.mediaBytes[k]).sort((a, b) => b - a);
      expect(added.length, 'No new video was saved');
      const mbps = (added[0] * 8) / 3 / 1e6; // Demo Student A records 3 seconds
      t.note(`${(added[0] / 1024).toFixed(0)} KB for 3 seconds, about ${mbps.toFixed(2)} Mbps`);
      expect(mbps <= 2.5, `${mbps.toFixed(2)} Mbps is bigger than expected`);
    });
    await t.step('Camera is turned off afterwards', () => expect(!d.$$('video').some((v) => v.srcObject && v.srcObject.getTracks().some((tr) => tr.readyState === 'live')), 'The camera is still on'));
  } },

  { id: 'slowloop', name: 'Slow and Loop buttons', run: async (t, d) => {
    await pickA(d);
    await d.tap('My Dictionary'); await d.tap('apple');
    const vid = await d.el('.vwrap video');
    await t.step('Slow plays at half speed', async () => { await d.tap(/Slow/); expect(vid.playbackRate === 0.5, `Speed is ${vid.playbackRate}`); });
    await t.step('Loop repeats', async () => { await d.tap(/Loop/); expect(vid.loop === true, 'Loop is off'); });
    await t.step('Tap Slow again for normal speed', async () => { await d.tap(/Slow/); expect(vid.playbackRate === 1, `Speed is ${vid.playbackRate}`); });
  } },

  { id: 'full', name: 'A full iPad shows a calm warning', run: async (t, d) => {
    await pickA(d);
    const before = await snap();
    const W = d.win; const put = W.IDBObjectStore.prototype.put;
    W.IDBObjectStore.prototype.put = function (v, k) { if (this.name === 'media') throw new W.DOMException('The quota has been exceeded.', 'QuotaExceededError'); return put.call(this, v, k); };
    await t.step('Saving a word on a full iPad shows "This iPad is full"', async () => { await drawWord(d, 'cup'); await d.waitFor(() => d.$('[role="alertdialog"]') && d.$('[role="alertdialog"]').textContent.includes('This iPad is full'), 'the warning'); });
    W.IDBObjectStore.prototype.put = put;
    await t.step('Nothing already saved was lost', async () => { const s = await snap(); expect(JSON.stringify(s.mediaSums) === JSON.stringify(before.mediaSums), 'Saved media changed'); });
  } },

  { id: 'focus', name: 'This week words (Focus words)', run: async (t, d) => {
    await pickA(d);
    await d.tap('My Dictionary');
    await t.step('No This week chip before anything is starred', () => expect(!d.buttons(/This week/).length, 'This week chip is showing'));
    await d.tap('apple');
    await t.step('Star is a grown-up tool and needs the PIN', async () => {
      d.$('details.adult').open = true; await sleep(100);
      await d.tap(/Star for This week/); await d.el('input.bigin');
      await d.fill('input.bigin', PIN); await d.submit('input.bigin');
      await d.text('Starred for This week.');
    });
    await t.step('The word is saved with its star', async () => { const s = await readAll('words'); expect(s.find((w) => w.id === 'w_apple').focus === true, 'Not saved'); });
    await d.tap('Back to my dictionary');
    await t.step('This week chip shows only starred words', async () => {
      await d.tap(/This week/);
      const cards = d.$$('#grid .card').map((c) => c.getAttribute('aria-label'));
      expect(cards.length === 1 && cards[0] === 'apple', 'Showing: ' + cards.join(', '));
    });
    await t.step('One tap shows every word again', async () => { await d.tap(/This week/); expect(d.$$('#grid .card').length === 2, `${d.$$('#grid .card').length} cards`); });
    await t.step('Starred card shows a star', () => expect(!!d.$('.card[aria-label="apple"] .focusstar'), 'No star on the card'));
  } },

  { id: 'dictswitch', name: 'Words / Phrases switch and built-in pictures', run: async (t, d) => {
    await pickA(d);
    await d.tap('My Dictionary');
    await t.step('Words / Phrases switch is on My Dictionary', async () => { await d.button(/Words$/); await d.button(/Phrases$/); });
    await t.step('Phrases shows the saved phrase', async () => { await d.tap(/Phrases$/); await d.waitFor(() => d.$('[aria-label="more apple please"]'), 'the phrase card'); });
    await t.step('Words brings the words back', async () => { await d.tap(/Words$/); await d.waitFor(() => d.$$('#grid .card').length === 2, 'two word cards'); });
    await t.step('No outside picture search anywhere', () => expect(!d.$('a[href*="google"]'), 'A Google link is showing'));
    await d.tap('more');
    await t.step('Word page has no more than 4 big student actions', () => {
      const shown = d.$$('main .capbtn, main .btn.blue.big').filter((b) => d.visible(b) && !b.closest('details'));
      expect(shown.length <= 4, `${shown.length} actions`);
    });
    await t.step('Log spontaneous use is a grown-up tool', () => expect(!d.buttons(/Log spontaneous use/).some((b) => !b.closest('details:not([open])')), 'Showing to students'));
    await t.step('Pick a built-in picture (works offline)', async () => {
      await d.tap(/Pick a picture/);
      await d.waitFor(() => d.$$('.pbpic').length >= 1, 'the picture grid');
      await d.tap(/Best match/);
      await d.tap('Picture: more');
      await d.text('Picture saved.');
    });
    await t.step('Picture is saved on the word', async () => { const s = await readAll('words'); expect(!!s.find((w) => w.id === 'w_more').refId, 'No picture saved'); });
  } },

  { id: 'presets', name: 'Ready-made setups per student', run: async (t, d) => {
    await pickA(d);
    await unlock(d);
    await d.tap(/^Manage/);
    await t.step('Each student starts as Custom (nothing changed)', () => expect(!d.$('[data-act="preset"].on'), 'A setup is already picked'));
    await t.step('Pre-reader asks first, then applies', async () => {
      await d.tap(d.$('[data-act="preset"][data-id="p_demo1"][data-p="prereader"]'));
      await d.tap('Use it');
      await d.text('Demo Student A: Pre-reader.');
    });
    await t.step('Pre-reader: no written words, sound off, Projects and Messages hidden', async () => {
      const s = await readAll('profiles'); const p = s.find((x) => x.id === 'p_demo1').prefs;
      expect(p.preset === 'prereader' && p.hidePrint === true && p.recordSound === false && p.showProjects === false && p.showMessages === false, JSON.stringify(p));
    });
    await t.step('Old settings for this student are kept (video length)', async () => { const s = await readAll('profiles'); expect(s.find((x) => x.id === 'p_demo1').prefs.videoLength === 3, 'Video length changed'); });
    await t.step('Student B is not changed', async () => { const s = await readAll('profiles'); expect(!s.find((x) => x.id === 'p_demo2').prefs.preset, 'Student B changed'); });
    await d.tap(/^Back to/);
    await t.step('Student Home shows 2 tiles and no written words', async () => {
      await d.el('h1.hi');
      expect(d.$$('.bigtile').length === 2, `${d.$$('.bigtile').length} tiles`);
      expect(d.doc.body.classList.contains('np'), 'Written words still showing');
    });
    await t.step('Older student turns everything back on', async () => {
      await unlock(d); await d.tap(/^Manage/);
      await d.tap(d.$('[data-act="preset"][data-id="p_demo1"][data-p="older"]'));
      await d.text('Demo Student A: Older student.');
      const s = await readAll('profiles'); const p = s.find((x) => x.id === 'p_demo1').prefs;
      expect(p.hidePrint === false && p.showProjects === true && p.showMessages === true && p.recordSound === false, JSON.stringify(p));
    });
  } },

  { id: 'quicklog', name: 'Quick log and IEP summary', run: async (t, d) => {
    try { d.win.localStorage.removeItem('hub-quicklog'); } catch (e) { /* ignore */ }
    await pickA(d);
    await unlock(d);
    await t.step('Tracking opens on Quick log', async () => { await d.tap(/^Tracking/); await d.text('Quick log'); await d.el('#qlSave'); });
    await t.step('Save waits until a word is picked', () => expect(d.$('#qlSave').disabled, 'Save is on with no word'));
    await t.step('Log a word in 2 taps (word, Save)', async () => {
      const before = (await snap()).counts.slt;
      await d.tap(d.$('[data-act="ql-word"][data-w="w_more"]'));
      await d.tap(/^Save$/);
      await d.text('Logged “more”.');
      const s = await snap(); expect(s.counts.slt === before + 1, `${s.counts.slt - before} saved`);
    });
    await t.step('Answers stay picked for next time', async () => {
      await d.tap(d.$('[data-act="ql-chip"][data-field="place"][data-val="Classroom"]'));
      await d.tap(d.$('[data-act="ql-chip"][data-field="partner"][data-val="Teacher"]'));
      await d.tap(d.$('[data-act="ql-word"][data-w="w_apple"]'));
      await d.tap(/^Save$/); await d.text('Logged “apple”.');
      expect(!!d.$('[data-act="ql-chip"][data-field="place"][data-val="Classroom"].on'), 'Where was cleared');
    });
    await t.step('A new word can be typed', async () => {
      await d.fill('#qlOther', 'cookie');
      await d.tap(/^Save$/); await d.text('Logged “cookie”.');
      const s = await readAll('slt'); const e = s.find((x) => x.word === 'cookie'); expect(e && !e.wordId && e.place === 'Classroom' && e.partner === 'Teacher', JSON.stringify(e));
    });
    await t.step('Reports keep the old log and the new ones', async () => { await d.tap(/Reports/); await d.text('Spontaneous Language Tracking'); await d.text('Signed but not in the dictionary yet'); });
    await t.step('IEP summary opens with the totals', async () => {
      await d.tap(/All time/);
      await d.tap(/Print IEP summary/);
      await d.el('#iepBody');
      const txt = d.$('#iepBody').innerText;
      expect(/Signs logged\s*4/.test(txt) && /Different words\s*3/.test(txt), txt.slice(0, 200));
      await d.tap('Close');
    });
  } },

  { id: 'feedback', name: 'Signed teacher feedback (camera)', camera: true, run: async (t, d) => {
    await putRec('attempts', { id: 'a_new', profileId: 'p_demo1', at: new Date().toISOString(), result: 'got', toTeacher: true, mediaId: 'm_att1', posterId: null, status: 'new', note: '', wordId: 'w_more', phraseId: null, label: 'more' });
    await pickA(d);
    await unlock(d);
    await t.step('Review shows the practice recording to check', async () => { await d.text('practiced “more”'); await d.button(/Record signed feedback/); });
    await t.step('Record a short signed feedback video', async () => {
      await d.tap(/Record signed feedback/);
      await d.waitFor(() => d.$('#shutter') && !d.$('#shutter').disabled, 'the camera to start (allow the camera if asked)', 20000);
      d.$('#shutter').click();
      await d.text('Feedback ready', 20000);
    });
    await t.step('Checked saves the feedback with the recording', async () => {
      await d.tap(/^Checked$/); await d.text('Saved. The student will see this.');
      const a = (await readAll('attempts')).find((x) => x.id === 'a_new');
      expect(a && a.status === 'checked' && a.feedbackMediaId && a.fbSeen === false, JSON.stringify(a));
    });
    await t.step('Feedback video stays small (8 seconds at most)', async () => {
      const a = (await readAll('attempts')).find((x) => x.id === 'a_new');
      const m = (await readAll('media')).find((x) => x.id === a.feedbackMediaId);
      const kb = m.data.byteLength / 1024; t.note(`${kb.toFixed(0)} KB`);
      expect(kb < 2600, `${kb.toFixed(0)} KB is bigger than expected`);
    });
    await d.tap(/^Back to/);
    await t.step('Home shows a sign on Practice: feedback to watch', async () => { await d.el('h1.hi'); expect(!!d.$('[data-act="go-practice"] .badge'), 'No sign on Practice'); });
    await t.step('Practice: tap Watch to see the teacher', async () => {
      await d.tap('Practice');
      await d.tap(/Watch my teacher: more/);
      await d.waitFor(() => d.$('.layer video'), 'the feedback video');
      await d.tap('Done');
    });
    await t.step('Once watched, the sign on Home goes away', async () => {
      await d.tap('Home'); await d.el('h1.hi');
      expect(!d.$('[data-act="go-practice"] .badge'), 'Sign still showing');
      const a = (await readAll('attempts')).find((x) => x.id === 'a_new'); expect(a.fbSeen === true, 'Not marked as watched');
    });
  } },

  { id: 'focuspractice', name: 'Practice my This week words', run: async (t, d) => {
    await pickA(d);
    await t.step('No This week practice before anything is starred', async () => { await d.tap('Practice'); await d.el('main h1'); expect(!d.buttons(/^This week/).length, 'Showing already'); await d.tap('Home'); });
    await d.tap('My Dictionary'); await d.tap('apple');
    d.$('details.adult').open = true; await sleep(100);
    await d.tap(/Star for This week/); await d.el('input.bigin'); await d.fill('input.bigin', PIN); await d.submit('input.bigin');
    await d.text('Starred for This week.');
    await d.tap('Home');
    await t.step('Practice has a This week tile', async () => { await d.tap('Practice'); await d.button(/^This week/); });
    await t.step('One tap starts Sign it back with the This week words', async () => {
      await d.tap(/^This week/);
      await d.waitFor(() => d.$('.gplay h2') && d.$('.gplay h2').textContent.includes('This week'), 'the practice player');
      await d.tap('Close');
    });
  } },

  { id: 'projects', name: 'My projects: one-tap reorder and silent slideshow', run: async (t, d) => {
    await pickA(d);
    await d.tap('My projects');
    await t.step('Start a sentence strip and add two words', async () => {
      await d.tap(/^Sentence strip/);
      await d.tap('Add more'); await d.tap('Add apple');
      await d.waitFor(() => d.$$('.stage .pitem').length === 2, 'two words on the strip');
    });
    await t.step('Move buttons are big (44 px or more)', () => {
      const small = d.$$('.pctl .iconbtn').filter((b) => { const r = b.getBoundingClientRect(); return r.width < 44 || r.height < 44; });
      expect(!small.length, `${small.length} button(s) too small`);
    });
    await t.step('One tap moves a word, no dragging needed', async () => {
      await d.tap('Move apple earlier');
      const order = d.$$('.stage .pitem .cw').map((x) => x.textContent.trim());
      expect(order.join(',') === 'apple,more', 'Order is ' + order.join(','));
    });
    await t.step('The new order is saved', async () => {
      const p = (await readAll('projects')).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
      expect(p.wordIds.join(',') === 'w_apple,w_more', p.wordIds.join(','));
    });
    await t.step('Play shows the words in order, with no sound', async () => {
      await d.tap(/^Play$/);
      await d.waitFor(() => d.$('#pcount') && d.$('#pcount').textContent === '1 of 2', 'the slideshow');
      const loud = d.$$('.player video').filter((v) => !v.muted);
      expect(!loud.length, 'A video plays with sound');
      const first = d.$('.player .pcard .cw').textContent.trim(); expect(first === 'apple', 'First is ' + first);
      await d.tap(/^Next/); await d.waitFor(() => d.$('#pcount').textContent === '2 of 2', 'the second word');
      await d.tap('Close');
    });
  } },

  { id: 'messages', name: 'Message board: a grown-up approves first', run: async (t, d) => {
    await pickA(d);
    await t.step('Student A sends a message', async () => {
      await d.tap('Messages'); await d.tap(/New message/);
      await d.fill('#mText', 'hello friends'); await d.tap(/^Send$/);
      await d.text('A grown-up will check it.');
    });
    await t.step('It waits for a grown-up', async () => { const m = (await readAll('messages')).find((x) => x.text === 'hello friends'); expect(m && m.status === 'pending', JSON.stringify(m)); });
    await d.tap('Home'); await d.tap('Switch student'); await d.tap('Demo Student B'); await d.el('h1.hi');
    await t.step('Student B cannot see it yet', async () => { await d.tap('Messages'); await sleep(200); expect(!d.bodyText().includes('hello friends'), 'Shown before approval'); });
    await t.step('A grown-up approves it in Review', async () => {
      await unlock(d); await d.text('hello friends');
      await d.tap(d.$('[data-act="rv-msg-ok"]')); await d.text('Approved. Others can see it now.');
    });
    await t.step('Now Student B sees it', async () => { await d.tap(/^Back to/); await d.tap('Messages'); await d.text('hello friends'); });
  } },

  { id: 'backup', name: 'Backups: ZIP, restore, add from another iPad', run: async (t, d) => {
    await pickA(d);
    const hub = d.win.__hub;
    const before = await snap();
    let zip;
    await t.step('Back up makes a .zip with the real video files', async () => {
      const b = await hub.buildBackup(); zip = new d.win.File([b.blob], b.name, { type: 'application/zip' });
      const head = new Uint8Array(await zip.slice(0, 2).arrayBuffer());
      expect(head[0] === 0x50 && head[1] === 0x4B && /\.zip$/.test(b.name), 'Not a zip file');
      const raw = Object.values(before.mediaBytes).reduce((a, n) => a + n, 0);
      t.note(`${(zip.size / 1024).toFixed(0)} KB for ${(raw / 1024).toFixed(0)} KB of pictures and videos`);
      expect(zip.size < raw * 1.02 + 64 * 1024, 'Backup is much bigger than the media (base64?)');
      expect(b.counts.media === before.counts.media, `${b.counts.media} of ${before.counts.media} media files`);
    });
    await t.step('Restore brings back a deleted word and its pictures, byte for byte', async () => {
      await delRec('words', 'w_apple'); await delRec('media', 'm_pho1');
      expect(await hub.restoreBackup(zip, { yes: true, quiet: true }), 'Restore failed');
      const s = await snap();
      expect(JSON.stringify(s.counts) === JSON.stringify(before.counts), 'Counts ' + JSON.stringify(s.counts));
      expect(JSON.stringify(s.mediaSums) === JSON.stringify(before.mediaSums), 'A media file changed');
    });
    await t.step('Add from another iPad keeps newer work here and makes no duplicates', async () => {
      const words = await readAll('words'); const more = words.find((w) => w.id === 'w_more');
      more.category = 'Edited here'; more.updatedAt = '2999-01-01T00:00:00.000Z'; await putRec('words', more);
      await delRec('words', 'w_apple');
      expect(await hub.restoreBackup(zip, { merge: true, yes: true, quiet: true }), 'Add failed');
      const after = await readAll('words');
      expect(after.find((w) => w.id === 'w_more').category === 'Edited here', 'Newer work here was replaced');
      expect(!!after.find((w) => w.id === 'w_apple'), 'Missing word was not added');
      const s = await snap(); expect(JSON.stringify(s.counts) === JSON.stringify(before.counts), 'Counts ' + JSON.stringify(s.counts));
    });
    await t.step('Old .json backups still restore with every video', async () => {
      const tables = {}; for (const st of ['profiles', 'words', 'projects', 'slt', 'phrases', 'messages', 'attempts']) tables[st] = await readAll(st);
      const b64 = (buf) => { const u = new Uint8Array(buf); let x = ''; for (let i = 0; i < u.length; i += 0x8000) x += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return d.win.btoa(x); };
      const media = (await readAll('media')).map((m) => ({ id: m.id, type: m.type, createdAt: m.createdAt, b64: b64(m.data) }));
      const json = new d.win.File([JSON.stringify(Object.assign({ app: 'sign-dictionary', version: 2, exportedAt: new Date().toISOString(), media }, tables))], 'old.json', { type: 'application/json' });
      await delRec('words', 'w_apple'); await delRec('media', 'm_pho1');
      expect(await hub.restoreBackup(json, { yes: true, quiet: true }), 'Restore failed');
      const s = await snap(); expect(JSON.stringify(s.mediaSums) === JSON.stringify(before.mediaSums), 'A media file changed');
    });
    await t.step('Settings shows Back up, Restore and Add from another iPad', async () => {
      await unlock(d); await d.tap(/^Settings/);
      await d.text('Add from another iPad'); await d.text('Restore');
      await d.tap(/^Back up$/); await d.text('Backup ready'); await d.tap('Cancel');
    });
  } },

  { id: 'screens', name: 'Every screen opens without errors', run: async (t, d, ctx) => {
    await pickA(d);
    for (const tile of ['My Dictionary', 'Practice', 'My projects', 'Messages']) {
      await t.step(`Student: ${tile}`, async () => { await d.tap(tile); await d.el('main h1'); await d.tap('Home'); });
    }
    await unlock(d);
    for (const tab of ['Review', 'Tracking', 'Manage', 'Settings & backups']) {
      await t.step(`Grown-up: ${tab}`, async () => { await d.tap(new RegExp('^' + tab)); await d.el('main h1'); });
    }
    await t.step('No errors in the app', () => expect(!ctx.errors.length, ctx.errors.slice(0, 3).join(' | ')));
  } }
];
