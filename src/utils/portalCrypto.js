// End-to-end encryption for recruiter access codes (Web Crypto only).
//
// Recruiter: makes an RSA-OAEP-256 (3072-bit) key pair. The public key goes to
// the server with the code; the private key stays in this browser's keyring
// (and in any backup file the recruiter downloads).
// Candidate: encrypts the application with a fresh AES-256-GCM key, wraps that
// key with the recruiter's public key, and uploads only ciphertext.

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

export async function encryptForRecruiter(publicJwk, data) {
  const pub = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: publicJwk.n, e: publicJwk.e, alg: 'RSA-OAEP-256', ext: true }, RSA, false, ['encrypt']);
  const aes = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = new TextEncoder().encode(JSON.stringify(data));
  const [ciphertext, rawKey] = await Promise.all([
    crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, plain),
    crypto.subtle.exportKey('raw', aes),
  ]);
  const wrappedKey = await crypto.subtle.encrypt(RSA, pub, rawKey);
  return { wrappedKey: toB64(wrappedKey), iv: toB64(iv), ciphertext: toB64(ciphertext) };
}

export async function decryptApplication(privateJwk, { wrappedKey, iv, ciphertext }) {
  const priv = await crypto.subtle.importKey('jwk', privateJwk, RSA, false, ['decrypt']);
  const rawKey = await crypto.subtle.decrypt(RSA, priv, fromB64(wrappedKey));
  const aes = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(iv) }, aes, fromB64(ciphertext));
  return JSON.parse(new TextDecoder().decode(plain));
}

// --- Keyring: code -> private JWK, kept in this browser only ---------------
export function readKeyring() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEYRING) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveKey(code, privateJwk) {
  const ring = readKeyring();
  ring[code] = privateJwk;
  localStorage.setItem(KEYRING, JSON.stringify(ring));
}

export function forgetKey(code) {
  const ring = readKeyring();
  delete ring[code];
  localStorage.setItem(KEYRING, JSON.stringify(ring));
}

// Merge keys from a backup file; returns how many new codes were added.
export function importKeyring(text) {
  const incoming = JSON.parse(text);
  const keys = incoming && typeof incoming === 'object' ? (incoming.keys || incoming) : {};
  const ring = readKeyring();
  let added = 0;
  for (const [code, jwk] of Object.entries(keys)) {
    if (/^REC-[A-Z2-9]{10}$/.test(code) && jwk && jwk.kty === 'RSA' && jwk.d) {
      if (!ring[code]) added++;
      ring[code] = jwk;
    }
  }
  localStorage.setItem(KEYRING, JSON.stringify(ring));
  return added;
}

export function keyringBackup() {
  return JSON.stringify({ app: 'LedgerAI', kind: 'recruiter-keys', savedAt: new Date().toISOString(), keys: readKeyring() }, null, 2);
}

// Shrink a profile photo so the encrypted application stays small.
export function shrinkImage(file, size = 160) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, size / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Not an image')); };
    img.src = url;
  });
}
