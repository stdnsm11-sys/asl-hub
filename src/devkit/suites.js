/* On-device feature tests. Each one starts from a fresh sandbox of made-up students,
 * then taps through the real app like a person would. Student work is never touched. */
import { expect, sleep } from './driver.js';
import { snapshot } from './fixture.js';
import { SANDBOX_DB } from '../db.js';

const PIN = '1234';
const snap = () => snapshot(indexedDB, SANDBOX_DB);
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
    await t.step('Home has 3 to 5 big picture tiles', () => { const n = d.$$('.bigtile').length; expect(n >= 3 && n <= 5, `${n} tiles`); });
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
    await d.tap(/^Tracking/); await d.tap(/Log a sign/); await sleep(150); texts.push(d.bodyText());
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

  { id: 'screens', name: 'Every screen opens without errors', run: async (t, d, ctx) => {
    await pickA(d);
    for (const tile of ['My Dictionary', 'My phrases', 'Practice', 'My projects', 'Messages']) {
      await t.step(`Student: ${tile}`, async () => { await d.tap(tile); await d.el('main h1'); await d.tap('Home'); });
    }
    await unlock(d);
    for (const tab of ['Review', 'Tracking', 'Manage', 'Settings & backups']) {
      await t.step(`Grown-up: ${tab}`, async () => { await d.tap(new RegExp('^' + tab)); await d.el('main h1'); });
    }
    await t.step('No errors in the app', () => expect(!ctx.errors.length, ctx.errors.slice(0, 3).join(' | ')));
  } }
];
