/* Made-up data shaped exactly like the original app (database "sign-dictionary" v2).
 * No real students. Used by unit tests (fake-indexeddb) and browser tests (page.evaluate).
 * Must stay self-contained: it is serialized with Function.prototype.toString(). */
export async function seedV2(idb, dbName = 'sign-dictionary') {
  const STORES = ['words', 'media', 'projects', 'slt', 'kv', 'profiles', 'phrases', 'messages', 'attempts'];
  const bytes = (n, seed) => { const a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = (i * 31 + seed) & 255; return a.buffer; };
  const t0 = '2026-11-03T14:02:00.000Z';
  const data = {
    kv: [{ k: 'settings', v: { pin: '1234', adultName: 'Ms. Example', lastBackup: null } }],
    profiles: [
      { id: 'p_demo1', name: 'Demo Student A', color: '#B85C14', prefs: { textSize: 'large', countdown: 0, videoLength: 3 }, createdAt: t0 },
      { id: 'p_demo2', name: 'Demo Student B', color: '#2F5BD3', prefs: {}, createdAt: t0 }
    ],
    media: [
      { id: 'm_vid1', type: 'video/mp4', data: bytes(250000, 1), createdAt: t0 },
      { id: 'm_pos1', type: 'image/jpeg', data: bytes(18000, 2), createdAt: t0 },
      { id: 'm_drw1', type: 'image/png', data: bytes(9000, 3), createdAt: t0 },
      { id: 'm_pho1', type: 'image/jpeg', data: bytes(40000, 4), createdAt: t0 },
      { id: 'm_phr1', type: 'video/mp4', data: bytes(600000, 5), createdAt: t0 },
      { id: 'm_slt1', type: 'video/mp4', data: bytes(120000, 6), createdAt: t0 },
      { id: 'm_msg1', type: 'image/png', data: bytes(7000, 7), createdAt: t0 },
      { id: 'm_att1', type: 'video/mp4', data: bytes(200000, 8), createdAt: t0 }
    ],
    words: [
      { id: 'w_apple', profileId: 'p_demo1', word: 'apple', category: 'Food & Drink', versions: [
        { id: 'v_1', kind: 'video', mediaId: 'm_vid1', posterId: 'm_pos1', checked: true, createdAt: t0 },
        { id: 'v_2', kind: 'drawing', mediaId: 'm_drw1', checked: false, createdAt: t0 }], coverId: 'v_1', refId: 'm_pho1', createdAt: t0, updatedAt: t0 },
      { id: 'w_more', profileId: 'p_demo1', word: 'more', category: 'Actions', versions: [
        { id: 'v_3', kind: 'photo', mediaId: 'm_pho1', checked: false, createdAt: t0 }], coverId: 'v_3', createdAt: t0, updatedAt: t0 },
      { id: 'w_dog', profileId: 'p_demo2', word: 'dog', category: 'Animals', versions: [], coverId: null, createdAt: t0, updatedAt: t0 }
    ],
    phrases: [{ id: 'ph_1', profileId: 'p_demo1', text: 'more apple please', wordIds: ['w_more', 'w_apple'], mediaId: 'm_phr1', posterId: null, checked: false, createdAt: t0 }],
    projects: [{ id: 'pr_1', profileId: 'p_demo1', type: 'sentence', title: 'Snack time', wordIds: ['w_more', 'w_apple'], createdAt: t0, updatedAt: t0 }],
    slt: [{ id: 's_1', profileId: 'p_demo1', at: t0, wordId: 'w_more', word: 'more', place: 'Snack / lunch', partner: 'Aide / para', purpose: 'Request', cue: 'spont', note: '', loggedBy: 'Ms. Example', mediaId: 'm_slt1', posterId: null, kind: 'video', createdAt: t0 }],
    messages: [{ id: 'msg_1', fromId: 'p_demo1', fromName: 'Demo Student A', to: 'all', text: 'hi', kind: 'drawing', mediaId: 'm_msg1', status: 'approved', createdAt: t0 }],
    attempts: [{ id: 'a_1', profileId: 'p_demo1', at: t0, result: 'got', toTeacher: true, mediaId: 'm_att1', posterId: null, status: 'checked', note: 'Nice', wordId: 'w_apple', phraseId: null, label: 'apple' }]
  };
  await new Promise((res, rej) => {
    const r = idb.open(dbName, 2);
    r.onupgradeneeded = () => { const d = r.result; for (const s of STORES) d.createObjectStore(s, { keyPath: s === 'kv' ? 'k' : 'id' }); };
    r.onsuccess = () => {
      const d = r.result;
      const t = d.transaction(STORES, 'readwrite');
      for (const s of STORES) for (const row of data[s]) t.objectStore(s).put(row);
      t.oncomplete = () => { d.close(); res(); };
      t.onerror = () => rej(t.error);
    };
    r.onerror = () => rej(r.error);
  });
  const counts = {}; for (const s of STORES) if (s !== 'kv') counts[s] = data[s].length;
  const mediaBytes = {}; for (const m of data.media) mediaBytes[m.id] = m.data.byteLength;
  return { counts, mediaBytes };
}

/* Reads every store back: counts, media byte lengths, and a simple checksum per media blob. */
export async function snapshot(idb, dbName = 'sign-dictionary') {
  const STORES = ['words', 'media', 'projects', 'slt', 'kv', 'profiles', 'phrases', 'messages', 'attempts'];
  return new Promise((res, rej) => {
    const r = idb.open(dbName);
    r.onsuccess = () => {
      const d = r.result;
      const out = { version: d.version, counts: {}, mediaBytes: {}, mediaSums: {}, kv: {} };
      const t = d.transaction(STORES, 'readonly');
      for (const s of STORES) {
        const q = t.objectStore(s).getAll();
        q.onsuccess = () => {
          if (s === 'kv') { for (const row of q.result) out.kv[row.k] = row.v; return; }
          out.counts[s] = q.result.length;
          if (s === 'media') for (const m of q.result) {
            const a = new Uint8Array(m.data); let sum = 0; for (let i = 0; i < a.length; i++) sum = (sum * 33 + a[i]) >>> 0;
            out.mediaBytes[m.id] = a.length; out.mediaSums[m.id] = sum;
          }
        };
      }
      t.oncomplete = () => { d.close(); res(out); };
      t.onerror = () => rej(t.error);
    };
    r.onerror = () => rej(r.error);
  });
}
