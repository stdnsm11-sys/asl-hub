import { describe, it, expect } from 'vitest';
import { makeZip, readZip, crc32 } from '../../src/zip.js';

describe('store-mode zip', () => {
  it('crc32 matches the known value', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xCBF43926);
  });
  it('writes and reads back files byte for byte', async () => {
    const big = new Uint8Array(300000); for (let i = 0; i < big.length; i++) big[i] = (i * 31) & 255;
    const blob = makeZip([{ name: 'manifest.json', data: '{"a":1}' }, { name: 'media/m1.mp4', data: big }]);
    expect(blob.size).toBeLessThan(big.length + 400);
    const z = await readZip(blob);
    expect(z.names).toEqual(['manifest.json', 'media/m1.mp4']);
    expect(JSON.parse(await z.text('manifest.json'))).toEqual({ a: 1 });
    expect(await z.get('media/m1.mp4')).toEqual(big);
  });
  it('refuses a file that is not a zip', async () => {
    await expect(readZip(new Blob(['hello']))).rejects.toThrow();
  });
});
