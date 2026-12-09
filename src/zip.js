/* Minimal ZIP (store mode, no compression). Videos are already compressed, so storing them
 * as-is is fast and light on memory. Writing builds a Blob from parts; reading uses
 * File.slice so a big backup is never loaded into memory all at once. */
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function crc32(bytes) { let c = 0xFFFFFFFF; for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
const enc = new TextEncoder();
function dosTime(d) {
  return { time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() };
}

/** files: [{ name, data: Uint8Array | ArrayBuffer | string }] -> Blob (application/zip) */
export function makeZip(files, when = new Date()) {
  const parts = []; const central = []; let offset = 0;
  const { time, date } = dosTime(when);
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data instanceof Uint8Array ? f.data : new Uint8Array(f.data);
    const crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, time, true); lh.setUint16(12, date, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    parts.push(lh.buffer, name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
    ch.setUint16(12, time, true); ch.setUint16(14, date, true); ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true);
    ch.setUint32(42, offset, true);
    central.push(ch.buffer, name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((n, p) => n + (p.byteLength || p.length), 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' });
}

/** Read a store-mode ZIP from a Blob/File. Returns { names, get(name) -> Promise<Uint8Array>, text(name) } */
export async function readZip(blob) {
  const tailLen = Math.min(blob.size, 22 + 65535);
  const tail = new DataView(await blob.slice(blob.size - tailLen).arrayBuffer());
  let e = -1; for (let i = tailLen - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('Not a zip file');
  const count = tail.getUint16(e + 10, true); const cdSize = tail.getUint32(e + 12, true); const cdOff = tail.getUint32(e + 16, true);
  const cd = new DataView(await blob.slice(cdOff, cdOff + cdSize).arrayBuffer());
  const dec = new TextDecoder(); const entries = new Map(); let p = 0;
  for (let i = 0; i < count; i++) {
    if (cd.getUint32(p, true) !== 0x02014b50) throw new Error('Damaged zip file');
    const method = cd.getUint16(p + 10, true); const crc = cd.getUint32(p + 16, true); const size = cd.getUint32(p + 20, true);
    const nl = cd.getUint16(p + 28, true); const xl = cd.getUint16(p + 30, true); const cl = cd.getUint16(p + 32, true); const lo = cd.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nl));
    entries.set(name, { method, crc, size, lo });
    p += 46 + nl + xl + cl;
  }
  const get = async (name) => {
    const en = entries.get(name); if (!en) throw new Error('Missing in backup: ' + name);
    if (en.method !== 0) throw new Error('This backup is compressed in a way the app cannot read');
    const lh = new DataView(await blob.slice(en.lo, en.lo + 30).arrayBuffer());
    const start = en.lo + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
    const data = new Uint8Array(await blob.slice(start, start + en.size).arrayBuffer());
    if (crc32(data) !== en.crc) throw new Error('Damaged file in backup: ' + name);
    return data;
  };
  return { names: [...entries.keys()], get, text: async (n) => dec.decode(await get(n)) };
}
