const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex) {
  if (typeof hex !== 'string' || hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(hex)) {
    return null;
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function base64UrlEncode(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = textEncoder.encode(a);
  const bufB = textEncoder.encode(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.subtle.timingSafeEqual(bufA, bufB);
}

export function generateRandomHex(numBytes = 16) {
  const bytes = new Uint8Array(numBytes);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

export function generateOrderId() {
  return `LL-${generateRandomHex(4).toUpperCase()}`;
}

export function generateSessionId() {
  return `ll_sess_${generateRandomHex(16)}`;
}

/**
 * Derive a deterministic 256-bit AES-GCM CryptoKey from secret text.
 */
async function importAesKey(secret) {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(String(secret || 'laundry-loop-dev')));
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

/**
 * Encrypt string or JSON-serializable object/array with AES-256-GCM.
 * Returns `<ivHex>:<tagHex>:<cipherHex>`.
 */
export async function encryptData(data, secret) {
  if (data === null || data === undefined) return data;
  const text = typeof data === 'string' ? data : JSON.stringify(data);
  const key = await importAesKey(secret);
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);

  const sealed = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      textEncoder.encode(text)
    )
  );
  // Web Crypto appends the 16-byte GCM authentication tag at the end
  const cipher = sealed.subarray(0, sealed.length - 16);
  const tag = sealed.subarray(sealed.length - 16);
  return `${bytesToHex(iv)}:${bytesToHex(tag)}:${bytesToHex(cipher)}`;
}

/**
 * Decrypt `<ivHex>:<tagHex>:<cipherHex>` using AES-256-GCM.
 * Automatically parses JSON objects/arrays when applicable.
 */
export async function decryptData(encryptedText, secret) {
  if (!encryptedText || typeof encryptedText !== 'string' || !encryptedText.includes(':')) {
    return encryptedText;
  }
  const parts = encryptedText.split(':');
  if (parts.length !== 3) return encryptedText;

  const iv = hexToBytes(parts[0]);
  const tag = hexToBytes(parts[1]);
  const cipher = hexToBytes(parts[2]);
  if (!iv || !tag || !cipher || iv.length !== 12 || tag.length !== 16) {
    return encryptedText;
  }

  const combined = new Uint8Array(cipher.length + tag.length);
  combined.set(cipher, 0);
  combined.set(tag, cipher.length);

  const key = await importAesKey(secret);
  const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, combined);
  const decoded = textDecoder.decode(plainBuf);
  if (decoded.startsWith('{') || decoded.startsWith('[')) {
    try {
      return JSON.parse(decoded);
    } catch {
      return decoded;
    }
  }
  return decoded;
}

/**
 * Safely decrypt stored fields without throwing on legacy plaintext rows.
 */
export async function safeDecrypt(val, secret, fallback = '[Encrypted Data]') {
  if (val === null || val === undefined || val === '') return fallback !== undefined && val === '' ? '' : val;
  if (typeof val !== 'string' || !val.includes(':')) return val;
  try {
    return await decryptData(val, secret);
  } catch {
    return fallback;
  }
}

/**
 * Keyed HMAC-SHA256 hex digest for phone/email lookups without storing plaintext.
 */
export async function hashLookup(value, secret) {
  const normalized = String(value || '').trim().toLowerCase();
  const key = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(String(secret || 'laundry-loop-hmac')),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, textEncoder.encode(normalized)));
  return bytesToHex(sig);
}

/**
 * Hash password with Web Crypto PBKDF2-SHA256 (100,000 iterations).
 */
export async function hashPassword(password) {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const iterations = 100000;
  const baseKey = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(String(password)),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
      baseKey,
      256
    )
  );
  return `pbkdf2_sha256$${iterations}$${bytesToHex(salt)}$${bytesToHex(bits)}`;
}

/**
 * Verify password against stored PBKDF2-SHA256 hash using timing-safe comparison.
 */
export async function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;

  const iterations = Number(parts[1]);
  const salt = hexToBytes(parts[2]);
  const expected = hexToBytes(parts[3]);
  if (!Number.isInteger(iterations) || iterations < 1000 || !salt || !expected) return false;

  const baseKey = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
      baseKey,
      expected.length * 8
    )
  );
  return crypto.subtle.timingSafeEqual(derived, expected);
}

/**
 * Sign an HS256 JWT using Web Crypto.
 */
export async function signJwt(payload, secret, expiresInSeconds = 7 * 24 * 60 * 60) {
  const now = Math.floor(Date.now() / 1000);
  const headerB64 = base64UrlEncode(textEncoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const bodyB64 = base64UrlEncode(
    textEncoder.encode(JSON.stringify({ ...payload, iat: now, exp: now + expiresInSeconds }))
  );
  const signingInput = `${headerB64}.${bodyB64}`;
  const key = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(String(secret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, textEncoder.encode(signingInput)));
  return `${signingInput}.${base64UrlEncode(sig)}`;
}

/**
 * Verify an HS256 JWT and return its decoded payload, or null if invalid/expired.
 */
export async function verifyJwt(token, secret) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, bodyB64, sigB64] = parts;
  const key = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(String(secret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify']
  );

  let sigBytes;
  try {
    sigBytes = base64UrlDecode(sigB64);
  } catch {
    return null;
  }

  const valid = await crypto.subtle.verify(
    'HMAC',
    key,
    sigBytes,
    textEncoder.encode(`${headerB64}.${bodyB64}`)
  );
  if (!valid) return null;

  try {
    const payload = JSON.parse(textDecoder.decode(base64UrlDecode(bodyB64)));
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.exp === 'number' && payload.exp < now) return null;
    return payload;
  } catch {
    return null;
  }
}
