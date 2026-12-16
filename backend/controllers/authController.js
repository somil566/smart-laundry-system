const db = require('../config/db');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const {
    encryptData,
    safeDecrypt,
    hashLookup,
    generateNonce,
    generateSessionId
} = require('../utils/crypto');
const { sendEmail } = require('../utils/notifications');
const { logAdminAudit, getDecryptedAuditLogs } = require('../utils/audit');
const { getJwtSecret } = require('../middleware/auth');

const BCRYPT_ROUNDS = 12;

const createActiveSession = async (userId, role, meta = {}, ttlMs = 7 * 24 * 60 * 60 * 1000) => {
    const sid = generateSessionId();
    const expiresAt = Date.now() + ttlMs;
    await db.execute(
        'INSERT INTO active_sessions (session_id, user_id, role, encrypted_meta, expires_at) VALUES (?, ?, ?, ?, ?)',
        [sid, userId || null, role, encryptData(meta), expiresAt]
    );
    return sid;
};

const issueCustomerToken = (user, sid) => {
    return jwt.sign(
        { id: user.id, role: 'customer', name: user.name, email: user.email, sid },
        getJwtSecret(),
        { expiresIn: '7d' }
    );
};

const issueEncryptedAdminToken = (user, sid) => {
    const encryptedPayload = encryptData({
        id: user.id,
        role: user.role,
        name: user.name,
        email: user.email,
        sid,
        sessionType: 'encrypted_admin_session',
        nonce: generateNonce(),
        issuedAt: Date.now()
    });
    return jwt.sign(
        { enc: encryptedPayload, cipher: 'aes-256-gcm' },
        getJwtSecret(),
        { expiresIn: '12h' }
    );
};

const buildCustomerAuthPayload = async (user, guestSessionId = null) => {
    const sid = await createActiveSession(user.id, user.role || 'customer', { email: user.email });
    if (guestSessionId) {
        await db.execute(
            'UPDATE orders SET customer_id = ? WHERE session_id = ? AND customer_id IS NULL',
            [user.id, guestSessionId]
        );
    }
    const [rawAddresses] = await db.execute(
        'SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC',
        [user.id]
    );
    const addresses = rawAddresses.map((a) => ({
        ...a,
        full_address: safeDecrypt(a.full_address, '')
    }));
    const decryptedPhone = safeDecrypt(user.phone, '');
    const token = issueCustomerToken(user, sid);
    return {
        token,
        sessionToken: encryptData({ sid, issuedAt: Date.now() }),
        user: {
            id: user.id,
            name: user.name,
            email: user.email,
            phone: decryptedPhone,
            role: user.role || 'customer',
            wallet_balance: user.wallet_balance ?? 1250,
            subscription_plan: user.subscription_plan || 'None'
        },
        addresses
    };
};

const getAuthProvidersConfig = (req, res) => {
    const googleClientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
    const smsConfigured = Boolean(
        process.env.FAST2SMS_API_KEY ||
            (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER)
    );
    res.json({
        googleEnabled: Boolean(googleClientId),
        googleClientId,
        emailOtpEnabled: true,
        emailDeliveryConfigured: Boolean(process.env.BREVO_API_KEY || process.env.RESEND_API_KEY),
        smsDeliveryConfigured: smsConfigured
    });
};

// Google OAuth ID Token Sign-In / Auto Sign-Up
const googleCustomerAuth = async (req, res) => {
    const { credential } = req.body;
    const expectedClientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
    if (!expectedClientId) {
        return res.status(503).json({ message: 'Google Sign-In is not configured yet (missing GOOGLE_CLIENT_ID)' });
    }
    if (!credential || typeof credential !== 'string') {
        return res.status(400).json({ message: 'Google credential token is required' });
    }
    try {
        const verifyRes = await fetch(
            `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
        );
        const profile = await verifyRes.json().catch(() => ({}));
        if (!verifyRes.ok || !profile.email || (profile.email_verified !== 'true' && profile.email_verified !== true)) {
            return res.status(401).json({ message: 'Invalid or unverified Google account token' });
        }
        if (profile.aud !== expectedClientId) {
            return res.status(401).json({ message: 'Google token audience mismatch' });
        }

        const email = profile.email.trim().toLowerCase();
        const [existing] = await db.execute(
            'SELECT * FROM users WHERE LOWER(email) = LOWER(?) OR google_sub = ? LIMIT 1',
            [email, profile.sub || '']
        );
        let user = existing[0];

        if (!user) {
            const randomPw = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), BCRYPT_ROUNDS);
            const displayName = (profile.name || email.split('@')[0]).trim();
            const [result] = await db.execute(
                `INSERT INTO users (name, email, phone, phone_hash, password, role, auth_provider, google_sub, wallet_balance, subscription_plan)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [displayName, email, '', null, randomPw, 'customer', 'google', profile.sub || '', 1250.0, 'None']
            );
            const [created] = await db.execute('SELECT * FROM users WHERE id = ?', [result.insertId]);
            user = created[0];
        } else if (!user.google_sub && profile.sub) {
            await db.execute('UPDATE users SET google_sub = ? WHERE id = ?', [profile.sub, user.id]);
        }

        const payload = await buildCustomerAuthPayload(user, req.sessionId);
        res.json(payload);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// Passwordless Email OTP Request (auto sign-up / login)
const requestEmailOtp = async (req, res) => {
    const email = (req.body?.email || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ message: 'Please enter a valid email address' });
    }
    try {
        const code = String(crypto.randomInt(100000, 1000000));
        const codeHash = hashLookup(`otp:${email}:${code}`);
        const expiresAt = Date.now() + 10 * 60 * 1000;

        await db.execute('UPDATE email_otps SET used = 1 WHERE LOWER(email) = LOWER(?)', [email]);
        await db.execute(
            'INSERT INTO email_otps (email, code_hash, expires_at, used) VALUES (?, ?, ?, 0)',
            [email, codeHash, expiresAt]
        );

        const emailRes = await sendEmail({
            to: email,
            subject: 'Your Laundry Loop sign-in code',
            text: `Your Laundry Loop verification code is: ${code}\n\nThis code expires in 10 minutes.`
        });

        if (emailRes.ok) {
            return res.json({ success: true, delivery: 'email', message: `Verification code sent to ${email}` });
        }

        if (process.env.NODE_ENV !== 'production' && emailRes.status === 'not_configured') {
            return res.json({
                success: true,
                delivery: 'preview',
                devOtpPreview: code,
                message: 'Email provider not configured yet — using local preview code.'
            });
        }

        return res.status(502).json({
            message: `Could not send verification email (${emailRes.error || 'email service error'})`
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// Passwordless Email OTP Verify (auto creates customer account if new)
const verifyEmailOtp = async (req, res) => {
    const email = (req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const cleanName = (req.body?.name || '').trim();
    const cleanPhone = (req.body?.phone || '').trim();

    if (!email || !code) {
        return res.status(400).json({ message: 'Email and 6-digit code are required' });
    }
    try {
        const codeHash = hashLookup(`otp:${email}:${code}`);
        const [otps] = await db.execute(
            'SELECT * FROM email_otps WHERE LOWER(email) = LOWER(?) AND code_hash = ? AND used = 0 AND expires_at > ? ORDER BY id DESC LIMIT 1',
            [email, codeHash, Date.now()]
        );
        if (otps.length === 0) {
            return res.status(401).json({ message: 'Invalid or expired verification code' });
        }
        await db.execute('UPDATE email_otps SET used = 1 WHERE id = ?', [otps[0].id]);

        const [existing] = await db.execute('SELECT * FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1', [email]);
        let user = existing[0];
        if (!user) {
            const randomPw = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), BCRYPT_ROUNDS);
            const fallbackName = cleanName || email.split('@')[0].replace(/[._-]+/g, ' ');
            const [result] = await db.execute(
                `INSERT INTO users (name, email, phone, phone_hash, password, role, auth_provider, wallet_balance, subscription_plan)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    fallbackName,
                    email,
                    cleanPhone ? encryptData(cleanPhone) : '',
                    cleanPhone ? hashLookup(cleanPhone) : null,
                    randomPw,
                    'customer',
                    'email_otp',
                    1250.0,
                    'None'
                ]
            );
            const [created] = await db.execute('SELECT * FROM users WHERE id = ?', [result.insertId]);
            user = created[0];
        }

        const payload = await buildCustomerAuthPayload(user, req.sessionId);
        res.json(payload);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// Issue or verify an encrypted browser session ID for guest/customer isolation
const issueSession = async (req, res) => {
    try {
        if (req.sessionId) {
            const [existing] = await db.execute(
                'SELECT session_id FROM active_sessions WHERE session_id = ? AND expires_at > ?',
                [req.sessionId, Date.now()]
            );
            if (existing.length > 0) {
                return res.json({
                    sessionToken: encryptData({ sid: req.sessionId, issuedAt: Date.now() }),
                    active: true
                });
            }
        }
        const sid = await createActiveSession(null, 'guest', { ip: req.ip });
        res.json({
            sessionToken: encryptData({ sid, issuedAt: Date.now() }),
            active: true
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// Customer Sign Up
const customerSignup = async (req, res) => {
    const { name, phone, email, password } = req.body;
    try {
        if (!name || !email || !password) {
            return res.status(400).json({ message: 'Full name, email, and password are required' });
        }
        const [existing] = await db.execute('SELECT id FROM users WHERE LOWER(email) = LOWER(?)', [email.trim()]);
        if (existing.length > 0) {
            return res.status(409).json({ message: 'An account with this email already exists' });
        }
        const hashed = await bcrypt.hash(password, BCRYPT_ROUNDS);
        const cleanPhone = (phone || '').trim();
        const [result] = await db.execute(
            'INSERT INTO users (name, email, phone, phone_hash, password, role, wallet_balance, subscription_plan) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [
                name.trim(),
                email.trim().toLowerCase(),
                cleanPhone ? encryptData(cleanPhone) : '',
                cleanPhone ? hashLookup(cleanPhone) : null,
                hashed,
                'customer',
                1250.0,
                'None'
            ]
        );
        const userId = result.insertId;
        const sid = await createActiveSession(userId, 'customer', { email: email.trim().toLowerCase() });
        const user = {
            id: userId,
            name: name.trim(),
            email: email.trim().toLowerCase(),
            phone: cleanPhone,
            role: 'customer',
            wallet_balance: 1250,
            subscription_plan: 'None'
        };
        const token = issueCustomerToken(user, sid);
        res.status(201).json({
            token,
            sessionToken: encryptData({ sid, issuedAt: Date.now() }),
            user,
            addresses: []
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// Customer Login (Email or Phone)
const customerLogin = async (req, res) => {
    const { identifier, email, password } = req.body;
    const lookup = (identifier || email || '').trim();
    try {
        if (!lookup || !password) {
            return res.status(400).json({ message: 'Email/phone and password are required' });
        }
        const lookupHash = hashLookup(lookup);
        const [users] = await db.execute(
            'SELECT * FROM users WHERE LOWER(email) = LOWER(?) OR phone_hash = ?',
            [lookup, lookupHash]
        );
        const user = users[0];
        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).json({ message: 'Invalid email/number or password' });
        }
        const sid = await createActiveSession(user.id, user.role, { ip: req.ip });
        const [rawAddresses] = await db.execute(
            'SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC',
            [user.id]
        );
        const addresses = rawAddresses.map((a) => ({
            ...a,
            full_address: safeDecrypt(a.full_address, '')
        }));
        const decryptedPhone = safeDecrypt(user.phone, '');
        const token = issueCustomerToken(user, sid);
        res.json({
            token,
            sessionToken: encryptData({ sid, issuedAt: Date.now() }),
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                phone: decryptedPhone,
                role: user.role,
                wallet_balance: user.wallet_balance,
                subscription_plan: user.subscription_plan
            },
            addresses
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const getCustomerProfile = async (req, res) => {
    try {
        const [users] = await db.execute(
            'SELECT id, name, email, phone, role, wallet_balance, subscription_plan, created_at FROM users WHERE id = ?',
            [req.userId]
        );
        if (users.length === 0) return res.status(404).json({ message: 'User not found' });
        const [rawAddresses] = await db.execute(
            'SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC',
            [req.userId]
        );
        res.json({
            user: { ...users[0], phone: safeDecrypt(users[0].phone, '') },
            addresses: rawAddresses.map((a) => ({ ...a, full_address: safeDecrypt(a.full_address, '') }))
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const updateCustomerProfile = async (req, res) => {
    const { name, phone, address, label } = req.body;
    try {
        const [existing] = await db.execute('SELECT * FROM users WHERE id = ?', [req.userId]);
        if (existing.length === 0) return res.status(404).json({ message: 'User not found' });
        const current = existing[0];

        const nextName = (name || '').trim() || current.name;
        const cleanPhone = phone !== undefined ? String(phone).trim() : safeDecrypt(current.phone, '');
        const encPhone = cleanPhone ? encryptData(cleanPhone) : '';
        const phoneHash = cleanPhone ? hashLookup(cleanPhone) : null;

        await db.execute(
            'UPDATE users SET name = ?, phone = ?, phone_hash = ? WHERE id = ?',
            [nextName, encPhone, phoneHash, req.userId]
        );

        if (address && String(address).trim()) {
            await db.execute('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [req.userId]);
            await db.execute(
                'INSERT INTO addresses (user_id, label, full_address, is_default) VALUES (?, ?, ?, ?)',
                [req.userId, (label || 'Home').trim(), encryptData(String(address).trim()), 1]
            );
        }

        const [users] = await db.execute(
            'SELECT id, name, email, phone, role, wallet_balance, subscription_plan, created_at FROM users WHERE id = ?',
            [req.userId]
        );
        const [rawAddresses] = await db.execute(
            'SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC',
            [req.userId]
        );
        res.json({
            user: { ...users[0], phone: safeDecrypt(users[0].phone, '') },
            addresses: rawAddresses.map((a) => ({ ...a, full_address: safeDecrypt(a.full_address, '') }))
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const addAddress = async (req, res) => {
    const { label, full_address } = req.body;
    try {
        if (!full_address || !full_address.trim()) {
            return res.status(400).json({ message: 'Address is required' });
        }
        await db.execute(
            'INSERT INTO addresses (user_id, label, full_address, is_default) VALUES (?, ?, ?, ?)',
            [req.userId, label || 'Home', encryptData(full_address.trim()), 1]
        );
        const [rawAddresses] = await db.execute('SELECT * FROM addresses WHERE user_id = ? ORDER BY id DESC', [req.userId]);
        res.status(201).json({
            addresses: rawAddresses.map((a) => ({ ...a, full_address: safeDecrypt(a.full_address, '') }))
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const subscribePlan = async (req, res) => {
    const { plan_name } = req.body;
    const PLANS = {
        Basic: { price: 499, kg: 5 },
        Pro: { price: 699, kg: 10 },
        Premium: { price: 999, kg: 20 }
    };
    const selected = PLANS[plan_name];
    if (!selected) return res.status(400).json({ message: 'Invalid subscription plan' });

    try {
        const [users] = await db.execute('SELECT id, name FROM users WHERE id = ?', [req.userId]);
        if (users.length === 0) return res.status(404).json({ message: 'User not found' });

        await db.execute('UPDATE users SET subscription_plan = ? WHERE id = ?', [plan_name, req.userId]);
        await db.execute(
            'INSERT INTO subscriptions (user_id, customer_name, plan_name, price_per_month, kg_limit, status) VALUES (?, ?, ?, ?, ?, ?)',
            [req.userId, users[0].name, plan_name, selected.price, selected.kg, 'Active']
        );

        res.json({ success: true, subscription_plan: plan_name, plan: selected });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// Separate Hidden Encrypted Admin / Service Provider Login
const adminLogin = async (req, res) => {
    const { email, password } = req.body;
    try {
        if (!email || !password) {
            return res.status(400).json({ message: 'Email and password are required' });
        }
        const [users] = await db.execute('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', [email.trim()]);
        const user = users[0];

        if (!user || !(await bcrypt.compare(password, user.password))) {
            await logAdminAudit(null, 'FAILED_ADMIN_LOGIN', { email: email.trim(), ip: req.ip });
            return res.status(401).json({ message: 'Invalid admin or provider credentials' });
        }

        if (!['admin', 'provider'].includes(user.role)) {
            return res.status(403).json({ message: 'Access restricted to Service Providers & Admins' });
        }

        const sid = await createActiveSession(user.id, user.role, { ip: req.ip, email: user.email }, 12 * 60 * 60 * 1000);
        const token = issueEncryptedAdminToken(user, sid);

        await logAdminAudit(user.id, 'ADMIN_LOGIN', {
            email: user.email,
            role: user.role,
            sid,
            ip: req.ip
        });

        res.json({
            token,
            user: { id: user.id, name: user.name, email: user.email, role: user.role },
            encryption: {
                transportToken: 'AES-256-GCM + JWT HS256',
                passwordHash: 'bcrypt-12',
                sessionStore: 'SQLite active_sessions'
            }
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const adminLogout = async (req, res) => {
    try {
        if (req.sessionId) {
            await db.execute('DELETE FROM active_sessions WHERE session_id = ?', [req.sessionId]);
        }
        await logAdminAudit(req.userId, 'ADMIN_LOGOUT', { sid: req.sessionId });
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const getAdminSession = (req, res) => {
    res.json({
        user: { id: req.userId, name: req.userName, email: req.userEmail, role: req.userRole },
        encrypted: !!req.isEncryptedSession,
        session_id: req.sessionId,
        cipher: 'AES-256-GCM'
    });
};

const getUsers = async (req, res) => {
    try {
        const [users] = await db.execute(
            'SELECT id, name, email, phone, role, wallet_balance, subscription_plan, created_at FROM users ORDER BY created_at DESC'
        );
        res.json(users.map((u) => ({ ...u, phone: safeDecrypt(u.phone, '') })));
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const createUserByAdmin = async (req, res) => {
    const { name, email, phone, password, role } = req.body;
    try {
        if (!name || !email || !password) {
            return res.status(400).json({ message: 'Name, email, and password are required' });
        }
        if (role && !['admin', 'provider'].includes(role)) {
            return res.status(400).json({
                message: 'Staff creation only supports Admin or Service Provider roles'
            });
        }
        const targetRole = role === 'admin' ? 'admin' : 'provider';
        const hashed = await bcrypt.hash(password, BCRYPT_ROUNDS);
        const cleanPhone = (phone || '').trim();
        const [result] = await db.execute(
            'INSERT INTO users (name, email, phone, phone_hash, password, role) VALUES (?, ?, ?, ?, ?, ?)',
            [
                name.trim(),
                email.trim().toLowerCase(),
                cleanPhone ? encryptData(cleanPhone) : '',
                cleanPhone ? hashLookup(cleanPhone) : null,
                hashed,
                targetRole
            ]
        );
        await logAdminAudit(req.userId, 'USER_CREATED', { userId: result.insertId, email, role: targetRole });
        res.status(201).json({ success: true, id: result.insertId });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const deleteUser = async (req, res) => {
    try {
        if (String(req.params.id) === String(req.userId)) {
            return res.status(400).json({ message: 'Cannot delete active admin account' });
        }
        await db.execute('DELETE FROM active_sessions WHERE user_id = ?', [req.params.id]);
        await db.execute('DELETE FROM users WHERE id = ?', [req.params.id]);
        await logAdminAudit(req.userId, 'USER_DELETED', { targetUserId: req.params.id });
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const getAuditLogs = async (req, res) => {
    try {
        const logs = await getDecryptedAuditLogs(60);
        res.json(logs);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const getNotificationLogs = async (req, res) => {
    try {
        const [rows] = await db.execute('SELECT * FROM notification_logs ORDER BY id DESC LIMIT 60');
        res.json(rows);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

module.exports = {
    issueSession,
    getAuthProvidersConfig,
    googleCustomerAuth,
    requestEmailOtp,
    verifyEmailOtp,
    customerSignup,
    customerLogin,
    getCustomerProfile,
    updateCustomerProfile,
    addAddress,
    subscribePlan,
    adminLogin,
    adminLogout,
    getAdminSession,
    getUsers,
    createUserByAdmin,
    deleteUser,
    getAuditLogs,
    getNotificationLogs
};
