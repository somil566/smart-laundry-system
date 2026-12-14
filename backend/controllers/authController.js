const db = require('../config/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const {
    encryptData,
    safeDecrypt,
    hashLookup,
    generateNonce,
    generateSessionId
} = require('../utils/crypto');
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
        const targetRole = ['admin', 'provider', 'customer'].includes(role) ? role : 'customer';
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

module.exports = {
    issueSession,
    customerSignup,
    customerLogin,
    getCustomerProfile,
    addAddress,
    subscribePlan,
    adminLogin,
    adminLogout,
    getAdminSession,
    getUsers,
    createUserByAdmin,
    deleteUser,
    getAuditLogs
};
