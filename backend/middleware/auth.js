const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { decryptData } = require('../utils/crypto');

const getJwtSecret = () => process.env.JWT_SECRET || 'laundry_loop_secret';

// Extract & verify AES-256-GCM encrypted session ID from X-Session-Id header
const extractSessionId = (req, res, next) => {
    const raw = req.headers['x-session-id'];
    if (raw && typeof raw === 'string') {
        try {
            const parsed = decryptData(raw);
            if (parsed && parsed.sid) {
                req.sessionId = parsed.sid;
            }
        } catch {
            // ignore forged/invalid session header
        }
    }
    next();
};

const verifyToken = async (req, res, next) => {
    const authHeader = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ message: 'Authentication required' });
    }
    const token = authHeader.split(' ')[1];

    let decoded;
    try {
        decoded = jwt.verify(token, getJwtSecret());
    } catch {
        return res.status(401).json({ message: 'Session expired or invalid' });
    }

    if (decoded && decoded.enc) {
        try {
            const payload = decryptData(decoded.enc);
            // Verify session_id exists & is not expired in active_sessions
            if (payload.sid) {
                const [sessions] = await db.execute(
                    'SELECT * FROM active_sessions WHERE session_id = ? AND expires_at > ?',
                    [payload.sid, Date.now()]
                );
                if (sessions.length === 0) {
                    return res.status(401).json({ message: 'Session revoked or expired' });
                }
            }
            req.userId = payload.id;
            req.userRole = payload.role;
            req.userName = payload.name;
            req.userEmail = payload.email;
            req.sessionId = payload.sid || req.sessionId;
            req.isEncryptedSession = true;
            return next();
        } catch {
            return res.status(401).json({ message: 'Encrypted session verification failed' });
        }
    }

    if (decoded.sid) {
        const [sessions] = await db.execute(
            'SELECT * FROM active_sessions WHERE session_id = ? AND expires_at > ?',
            [decoded.sid, Date.now()]
        );
        if (sessions.length === 0) {
            return res.status(401).json({ message: 'Session expired' });
        }
        req.sessionId = decoded.sid;
    }

    req.userId = decoded.id;
    req.userRole = decoded.role;
    req.userName = decoded.name;
    req.userEmail = decoded.email;
    req.isEncryptedSession = false;
    next();
};

const optionalAuth = async (req, res, next) => {
    const authHeader = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) return next();
    const token = authHeader.split(' ')[1];
    try {
        const decoded = jwt.verify(token, getJwtSecret());
        if (decoded.enc) {
            const payload = decryptData(decoded.enc);
            req.userId = payload.id;
            req.userRole = payload.role;
            req.userName = payload.name;
            req.userEmail = payload.email;
            req.sessionId = payload.sid || req.sessionId;
            req.isEncryptedSession = true;
        } else {
            req.userId = decoded.id;
            req.userRole = decoded.role;
            req.userName = decoded.name;
            req.userEmail = decoded.email;
            if (decoded.sid) req.sessionId = decoded.sid;
        }
    } catch {
        // ignore invalid optional token
    }
    next();
};

// Hidden Admin API Gate: rejects requests without valid X-Admin-Gate header with 404
const requireAdminGate = (req, res, next) => {
    const expected = process.env.ADMIN_GATE_KEY;
    const provided = req.headers['x-admin-gate'];
    if (expected && provided !== expected) {
        return res.status(404).json({ message: 'Not found' });
    }
    next();
};

const isProviderOrAdmin = (req, res, next) => {
    if (!['admin', 'provider'].includes(req.userRole) || !req.isEncryptedSession) {
        return res.status(403).json({ message: 'Encrypted Admin/Provider session required' });
    }
    next();
};

const isAdmin = (req, res, next) => {
    if (req.userRole !== 'admin' || !req.isEncryptedSession) {
        return res.status(403).json({ message: 'Encrypted Admin session required' });
    }
    next();
};

module.exports = {
    extractSessionId,
    verifyToken,
    optionalAuth,
    requireAdminGate,
    isProviderOrAdmin,
    isAdmin,
    getJwtSecret
};
