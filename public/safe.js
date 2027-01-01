/**
 * MY FINANCE KINGDOM: a backup file that opens only with your password.
 * PBKDF2 with 600,000 rounds makes every guess slow, AES-GCM locks the file and notices every change in it. All of it happens on this device.
 */
(function (root) {
"use strict";
const ROUNDS = 600000, enc = new TextEncoder(), C = () => root.crypto.subtle;
const to64 = b => { let s = ""; const x = new Uint8Array(b); for (let i = 0; i < x.length; i += 32768) s += String.fromCharCode(...x.subarray(i, i + 32768)); return btoa(s); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const keyOf = async (password, salt, rounds) => C().deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds }, await C().importKey("raw", enc.encode(password.normalize("NFKC")), "PBKDF2", false, ["deriveKey"]), { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);

async function lock(words, password) {
  const salt = root.crypto.getRandomValues(new Uint8Array(16)), iv = root.crypto.getRandomValues(new Uint8Array(12));
  const data = await C().encrypt({ name: "AES-GCM", iv }, await keyOf(password, salt, ROUNDS), enc.encode(words));
  return JSON.stringify({ app: "my-finance-kingdom", version: 2, note: "Locked with your password. Open it in My Finance Kingdom: I have a backup, or Settings, Your numbers, Bring back a backup.", rounds: ROUNDS, salt: to64(salt), iv: to64(iv), data: to64(data) }, null, 1);
}
function parse(words) { try { const b = JSON.parse(words); return b && b.app === "my-finance-kingdom" && b.version === 2 && typeof b.data === "string" ? b : null; } catch (e) { return null; } }
/** The words inside. A wrong password and a changed file look the same: WRONG_KEY. */
async function open(words, password) {
  const b = parse(words); if (!b) throw new Error("NO_BACKUP");
  try { return new TextDecoder().decode(await C().decrypt({ name: "AES-GCM", iv: un64(b.iv) }, await keyOf(password, un64(b.salt), Math.min(5e6, Math.max(ROUNDS, +b.rounds || 0))), un64(b.data))); } catch (e) { throw new Error("WRONG_KEY"); }
}
const Safe = { lock, open, isLocked: words => !!parse(words) };
if (typeof module === "object" && module.exports) module.exports = Safe; else root.Safe = Safe;
})(typeof window === "object" ? window : globalThis);
