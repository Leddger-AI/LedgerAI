// End-to-end encryption for private applications (Web Crypto only).
//
// Recruiter: makes an RSA-OAEP-256 (3072-bit) key pair. The public key goes to
// the server with the link; the private key stays in this browser's keyring
// and in the key file the recruiter downloads.
// Candidate: encrypts the answers and the resume with a fresh AES-256-GCM key,
// each with its own iv, wraps that key with the recruiter's public key, and
// sends only what comes out.

const RSA = { name: 'RSA-OAEP', hash: 'SHA-256' };
const KEYRING = 'ledgerai_recruiter_keys';

const toB64 = (buf) => {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromB64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

export async function generateRecruiterKeys() {
  const pair = await crypto.subtle.generateKey(
    { ...RSA, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) },
    true,
    ['encrypt', 'decrypt'],
  );
  const [publicJwk, privateJwk] = await Promise.all([
    crypto.subtle.exportKey('jwk', pair.publicKey),
    crypto.subtle.exportKey('jwk', pair.privateKey),
  ]);
  return { publicJwk, privateJwk };
}

/** `answers` is any JSON; `file` an optional File or Blob. */
export async function encryptForRecruiter(publicJwk, answers, file) {
  const pub = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: publicJwk.n, e: publicJwk.e, alg: 'RSA-OAEP-256', ext: true }, RSA, false, ['encrypt']);
  const aes = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const seal = async (plain) => {
    const iv = crypto.getRandomValues(new Uint8Array(12)); // never the same one twice for a key
    return { iv: toB64(iv), ciphertext: toB64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, plain)) };
  };
  const wrappedKey = toB64(await crypto.subtle.encrypt(RSA, pub, await crypto.subtle.exportKey('raw', aes)));
  return {
    wrappedKey, ...await seal(new TextEncoder().encode(JSON.stringify(answers))),
    ...(file && { resume: await seal(await file.arrayBuffer()) }),
  };
}

/** The bytes of one encrypted part: the answers, or a resume. Throws when the key does not fit or a byte was changed. */
export async function openSealed(privateJwk, { wrappedKey, iv, ciphertext }) {
  const priv = await crypto.subtle.importKey('jwk', privateJwk, RSA, false, ['decrypt']);
  const rawKey = await crypto.subtle.decrypt(RSA, priv, fromB64(wrappedKey));
  const aes = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['decrypt']);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(iv) }, aes, fromB64(ciphertext)));
}
export const openAnswers = async (privateJwk, sealed) => JSON.parse(new TextDecoder().decode(await openSealed(privateJwk, sealed)));

// --- Keyring: code -> private JWK, kept in this browser only ---------------
export function readKeyring() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEYRING) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}
const writeKeyring = (ring) => localStorage.setItem(KEYRING, JSON.stringify(ring));

/** Throws when this browser cannot keep it. */
export const saveKey = (code, privateJwk) => writeKeyring({ ...readKeyring(), [code]: privateJwk });
export function forgetKey(code) {
  const { [code]: _, ...rest } = readKeyring();
  writeKeyring(rest);
}

const fits = (link, key) => key?.kty === 'RSA' && Boolean(key.d) && key.n === link.publicKey.n;
/** { [code]: key } for the links whose key is in this browser. */
export function keysFor(links) {
  const ring = readKeyring();
  return Object.fromEntries(links.filter((link) => fits(link, ring[link.code])).map((link) => [link.code, ring[link.code]]));
}

/** The key file. Only keys of these links: somebody else may use this browser too. */
export const keyFile = (links) => new Blob([JSON.stringify({
  app: 'LedgerAI', kind: 'recruiter-keys', savedAt: new Date().toISOString(), keys: keysFor(links),
}, null, 2)], { type: 'application/json' });

/** Takes the keys of these links out of a key file. Returns how many links can be opened now that could not before. */
export function loadKeyFile(text, links) {
  let given;
  try { given = JSON.parse(text); } catch { throw new Error('This is not a LedgerAI key file.'); }
  const keys = given?.keys || given;
  if (!keys || typeof keys !== 'object' || !Object.keys(keys).some((code) => /^REC-[A-Z2-9]{10}$/.test(code))) throw new Error('This is not a LedgerAI key file.');
  const known = keysFor(links);
  const fresh = links.filter((link) => !known[link.code] && fits(link, keys[link.code])).map((link) => [link.code, keys[link.code]]);
  if (fresh.length) writeKeyring({ ...readKeyring(), ...Object.fromEntries(fresh) });
  return fresh.length;
}
