const db = require('../config/db');
const { encryptData, decryptData } = require('./crypto');

const logAdminAudit = async (adminId, action, details = {}) => {
    try {
        const encryptedPayload = encryptData({
            ...details,
            timestamp: new Date().toISOString()
        });
        await db.execute(
            'INSERT INTO admin_audit_logs (admin_id, action, encrypted_payload) VALUES (?, ?, ?)',
            [adminId || null, action, encryptedPayload]
        );
    } catch (err) {
        console.error('[AUDIT_LOG_ERROR]', err.message);
    }
};

const getDecryptedAuditLogs = async (limit = 50) => {
    const [rows] = await db.execute(
        `SELECT a.id, a.admin_id, u.name as admin_name, u.email as admin_email, a.action, a.encrypted_payload, a.created_at
         FROM admin_audit_logs a
         LEFT JOIN users u ON a.admin_id = u.id
         ORDER BY a.id DESC LIMIT ?`,
        [limit]
    );
    return rows.map((row) => {
        let details = {};
        let verified = true;
        try {
            details = decryptData(row.encrypted_payload);
        } catch {
            verified = false;
            details = { error: 'Decryption failed' };
        }
        return {
            id: row.id,
            admin_id: row.admin_id,
            admin_name: row.admin_name || 'System',
            admin_email: row.admin_email || '',
            action: row.action,
            details,
            encrypted_verified: verified,
            created_at: row.created_at
        };
    });
};

module.exports = { logAdminAudit, getDecryptedAuditLogs };
