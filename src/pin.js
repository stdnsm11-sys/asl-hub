/* Grown-up PIN, stored as a salted SHA-256 hash instead of plain text.
 * A 4-digit PIN can still be guessed by someone determined; this keeps it out of
 * plain sight in the saved data. It is a lock for kids, not real security. */
const enc = new TextEncoder();
const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');

export async function hashPin(pin, salt) {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(salt + ':' + String(pin))));
}

export async function makePinRecord(pin) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return { algo: 'SHA-256', salt, hash: await hashPin(pin, salt) };
}

export async function checkPin(pin, rec) {
  if (!rec || !rec.salt || !rec.hash) return false;
  return (await hashPin(pin, rec.salt)) === rec.hash;
}
