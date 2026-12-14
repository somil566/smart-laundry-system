const crypto = require('crypto');

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

const getEncryptionKey = () => {
    const rawKey = process.env.ADMIN_ENCRYPTION_KEY || process.env.JWT_SECRET || 'laundry_loop_dev_key';
    return crypto.scryptSync(rawKey, 'laundry_loop_admin_salt_v1', 32);
};

const encryptData = (payload) => {
    const plaintext = typeof payload === 'string' ? payload : JSON.stringify(payload);
    const iv = crypto.randomBytes(IV_LENGTH);
    const key = getEncryptionKey();
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `enc:${iv.toString('base64url')}:${authTag.toString('base64url')}:${encrypted.toString('base64url')}`;
};

const decryptData = (encryptedString) => {
    if (!encryptedString || typeof encryptedString !== 'string') {
        throw new Error('Invalid encrypted payload');
    }
    const raw = encryptedString.startsWith('enc:') ? encryptedString.slice(4) : encryptedString;
    const parts = raw.split(':');
    if (parts.length !== 3) {
        throw new Error('Malformed encrypted payload');
    }
    const [ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, 'base64url');
    const authTag = Buffer.from(tagB64, 'base64url');
    const encrypted = Buffer.from(dataB64, 'base64url');

    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');

    try {
        return JSON.parse(decrypted);
    } catch {
        return decrypted;
    }
};

const safeDecrypt = (value, fallback = '') => {
    if (value === null || value === undefined) return fallback;
    if (typeof value === 'string' && value.startsWith('enc:')) {
        try {
            return decryptData(value);
        } catch {
            return fallback;
        }
    }
    if (typeof value === 'string') {
        try {
            return JSON.parse(value);
        } catch {
            return value;
        }
    }
    return value;
};

const hashLookup = (value) => {
    const normalized = String(value || '').replace(/\D/g, '') || String(value || '').trim().toLowerCase();
    return crypto
        .createHmac('sha256', getEncryptionKey())
        .update(normalized)
        .digest('hex');
};

const generateNonce = () => crypto.randomBytes(16).toString('hex');
const generateSessionId = () => `sid_${crypto.randomBytes(24).toString('hex')}`;
const generateSecureOrderId = () => `LL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

module.exports = {
    encryptData,
    decryptData,
    safeDecrypt,
    hashLookup,
    generateNonce,
    generateSessionId,
    generateSecureOrderId,
    ALGORITHM
};
