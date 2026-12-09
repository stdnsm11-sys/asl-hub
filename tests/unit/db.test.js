import { describe, it, expect, beforeEach } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { seedV2, snapshot } from '../fixture-v2.js';

let idb;
let mod;
beforeEach(async () => {
  idb = new IDBFactory();
  globalThis.indexedDB = idb;
  mod = await import('../../src/db.js');
  mod.resetDBCache();
});

const closeCached = async () => { (await mod.openDB(idb)).close(); mod.resetDBCache(); };

describe('sign-dictionary v2 -> v3', () => {
  it('keeps every record and every byte of media', async () => {
    const seeded = await seedV2(idb);
    const before = await snapshot(idb);
    await closeCached();
    const after = await snapshot(idb);
    expect(after.version).toBe(3);
    expect(after.counts).toEqual(seeded.counts);
    expect(after.mediaBytes).toEqual(seeded.mediaBytes);
    expect(after.mediaSums).toEqual(before.mediaSums);
    expect(after.kv.settings).toEqual(before.kv.settings);
  });

  it('writes a schemaMeta note with the counts it found', async () => {
    const seeded = await seedV2(idb);
    await closeCached();
    const { kv } = await snapshot(idb);
    expect(kv.schemaMeta.version).toBe(3);
    expect(kv.schemaMeta.migratedFrom).toBe(2);
    expect(kv.schemaMeta.counts).toEqual(seeded.counts);
  });

  it('is idempotent: opening again changes nothing', async () => {
    await seedV2(idb);
    await closeCached();
    const first = await snapshot(idb);
    await closeCached();
    await closeCached();
    const again = await snapshot(idb);
    expect(again).toEqual(first);
  });

  it('starts a brand-new device at v3 with empty stores', async () => {
    await closeCached();
    const s = await snapshot(idb);
    expect(s.version).toBe(3);
    expect(Object.values(s.counts).every((n) => n === 0)).toBe(true);
    expect(s.kv.schemaMeta.migratedFrom).toBeNull();
  });
});
