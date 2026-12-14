const db = require('../config/db');
const { safeDecrypt } = require('../utils/crypto');
const { dispatchCustomerNotification } = require('../utils/notifications');

const getMessages = async (req, res) => {
    try {
        if (req.isEncryptedSession && ['admin', 'provider'].includes(req.userRole)) {
            const [rows] = await db.execute('SELECT * FROM messages ORDER BY id ASC LIMIT 100');
            return res.json(rows);
        }

        if (req.sessionId) {
            const [rows] = await db.execute(
                'SELECT * FROM messages WHERE session_id = ? ORDER BY id ASC LIMIT 100',
                [req.sessionId]
            );
            return res.json(rows);
        }

        res.json([]);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

const sendMessage = async (req, res) => {
    const {
        order_id,
        customer_name,
        customer_phone,
        sender_role,
        text,
        target_session_id,
        notify_channel,
        recipient_email,
        recipient_phone
    } = req.body;
    try {
        if (!text || !text.trim()) return res.status(400).json({ error: 'Message text required' });
        const role =
            sender_role === 'provider' && req.isEncryptedSession && ['admin', 'provider'].includes(req.userRole)
                ? 'provider'
                : 'customer';
        const sid = role === 'provider' ? (target_session_id || null) : (req.sessionId || null);

        const [result] = await db.execute(
            'INSERT INTO messages (order_id, session_id, customer_name, customer_phone, sender_role, text) VALUES (?, ?, ?, ?, ?, ?)',
            [order_id || '', sid, customer_name || 'Guest', customer_phone || '', role, text.trim()]
        );
        const [rows] = await db.execute('SELECT * FROM messages WHERE id = ?', [result.insertId]);
        const msg = rows[0];

        const io = req.app.get('io');
        if (io) io.emit('new_message', msg);

        let notifications = [];
        if (role === 'provider' && notify_channel && notify_channel !== 'chat') {
            let email = (recipient_email || '').trim();
            let phone = (recipient_phone || customer_phone || '').trim();
            if (order_id) {
                const [ordRows] = await db.execute('SELECT * FROM orders WHERE UPPER(id) = UPPER(?)', [order_id]);
                const ord = ordRows[0];
                if (ord) {
                    if (!phone) phone = safeDecrypt(ord.phone, '');
                    if (!email) {
                        email = ord.customer_email || '';
                        if (!email && ord.customer_id) {
                            const [uRows] = await db.execute('SELECT email FROM users WHERE id = ?', [ord.customer_id]);
                            email = uRows[0]?.email || '';
                        }
                    }
                }
            }
            notifications = await dispatchCustomerNotification({
                db,
                orderId: order_id || '',
                email,
                phone,
                subject: order_id ? `Message regarding Order #${order_id} — Laundry Loop` : 'Message from Laundry Loop',
                message: text.trim(),
                channel: notify_channel
            });
        }

        res.status(201).json({ ...msg, notifications });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

module.exports = { getMessages, sendMessage };
