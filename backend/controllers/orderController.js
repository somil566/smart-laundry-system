const db = require('../config/db');
const {
    encryptData,
    safeDecrypt,
    hashLookup,
    generateSecureOrderId
} = require('../utils/crypto');
const { dispatchCustomerNotification } = require('../utils/notifications');
const { logAdminAudit } = require('../utils/audit');

const TRACKING_STAGES = [
    'Order Confirm',
    'Pickup Schedule',
    'Pick up',
    'In process',
    'Ready',
    'Out for Delivery',
    'Delivered'
];

const DISCOUNTS = {
    LOOP50: 50,
    LOOP10: 10,
    SAVE50: 50,
    WELCOME50: 50
};

const parseOrder = (row) => {
    if (!row) return null;
    const decryptedItems = safeDecrypt(row.items_json, []);
    return {
        ...row,
        phone: safeDecrypt(row.phone, ''),
        address: safeDecrypt(row.address, ''),
        items: Array.isArray(decryptedItems) ? decryptedItems : []
    };
};

const createPublicOrder = async (req, res) => {
    const {
        customer_name,
        customer_email,
        phone,
        provider_id,
        provider_name,
        items,
        schedule_date,
        schedule_slot,
        address,
        notes,
        discount_code,
        payment_method
    } = req.body;

    try {
        if (!customer_name || !customer_name.trim()) {
            return res.status(400).json({ error: 'Customer name is required' });
        }
        if (!Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ error: 'Please select at least one laundry item' });
        }

        const orderId = generateSecureOrderId();
        const normalizedItems = items.map((item) => {
            const qty = Math.max(1, parseInt(item.qty || 1, 10));
            const price = Math.max(1, Number(item.price || 3));
            return {
                name: item.name,
                service: item.service || 'Wash & Iron',
                qty,
                price,
                subtotal: qty * price
            };
        });

        const subtotal = normalizedItems.reduce((sum, i) => sum + i.subtotal, 0);
        const itemsCount = normalizedItems.reduce((sum, i) => sum + i.qty, 0);
        const upperCode = (discount_code || '').trim().toUpperCase();
        const discountAmount = DISCOUNTS[upperCode] ? Math.min(subtotal, DISCOUNTS[upperCode]) : 0;
        const totalAmount = Math.max(0, subtotal - discountAmount);
        const serviceSummary = Array.from(new Set(normalizedItems.map((i) => i.service))).join(', ');

        let paymentStatus = payment_method === 'Cash on Delivery' ? 'Unpaid' : 'Paid';
        if (payment_method === 'Wallet' && req.userId) {
            const [users] = await db.execute('SELECT wallet_balance FROM users WHERE id = ?', [req.userId]);
            if (users[0] && users[0].wallet_balance >= totalAmount) {
                await db.execute('UPDATE users SET wallet_balance = wallet_balance - ? WHERE id = ?', [
                    totalAmount,
                    req.userId
                ]);
            }
        }

        const cleanPhone = (phone || '').trim() || 'N/A';
        const expectedDelivery = `Expected within 48 hours of ${schedule_date || 'pickup'}`;
        let resolvedEmail = (customer_email || req.userEmail || '').trim().toLowerCase();
        if (!resolvedEmail && req.userId) {
            const [uRows] = await db.execute('SELECT email FROM users WHERE id = ?', [req.userId]);
            resolvedEmail = uRows[0]?.email || '';
        }

        await db.execute(
            `INSERT INTO orders (id, customer_id, session_id, customer_name, customer_email, phone, phone_hash, provider_id, provider_name, items_json, items_count, service_summary, schedule_date, schedule_slot, address, notes, subtotal, discount_code, discount_amount, total_amount, payment_method, payment_status, status, expected_delivery)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                orderId,
                req.userId || null,
                req.sessionId || null,
                customer_name.trim(),
                resolvedEmail,
                encryptData(cleanPhone),
                hashLookup(cleanPhone),
                provider_id || 1,
                provider_name || 'Quick Wash Laundry',
                encryptData(normalizedItems),
                itemsCount,
                serviceSummary,
                schedule_date || 'Tomorrow',
                schedule_slot || 'Afternoon (12 pm - 4 pm)',
                encryptData((address || '').trim()),
                (notes || '').trim(),
                subtotal,
                upperCode,
                discountAmount,
                totalAmount,
                payment_method || 'UPI',
                paymentStatus,
                'Order Confirm',
                expectedDelivery
            ]
        );

        await db.execute(
            'INSERT INTO order_updates (order_id, status, note) VALUES (?, ?, ?)',
            [orderId, 'Order Confirm', `Order placed via ${payment_method || 'UPI'}`]
        );

        const [rows] = await db.execute('SELECT * FROM orders WHERE id = ?', [orderId]);
        const newOrder = parseOrder(rows[0]);

        dispatchCustomerNotification({
            db,
            orderId,
            email: resolvedEmail,
            phone: cleanPhone,
            subject: `Laundry Loop Order #${orderId} Confirmed`,
            message: `Hi ${customer_name.trim()}, your order #${orderId} with ${provider_name || 'Quick Wash Laundry'} (₹${totalAmount}) is confirmed for ${schedule_date || 'Tomorrow'} ${schedule_slot || ''}.`
        }).catch(() => {});

        const io = req.app.get('io');
        if (io) {
            io.emit('new_order', { order: newOrder });
        }

        res.status(201).json({ success: true, order: newOrder });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

// Strict Session/Account Scoped Orders: only returns orders belonging to this customer or session_id
const getCustomerOrders = async (req, res) => {
    try {
        let rows = [];
        if (req.userId && req.sessionId) {
            const [resRows] = await db.execute(
                'SELECT * FROM orders WHERE customer_id = ? OR session_id = ? ORDER BY created_at DESC',
                [req.userId, req.sessionId]
            );
            rows = resRows;
        } else if (req.userId) {
            const [resRows] = await db.execute(
                'SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC',
                [req.userId]
            );
            rows = resRows;
        } else if (req.sessionId) {
            const [resRows] = await db.execute(
                'SELECT * FROM orders WHERE session_id = ? ORDER BY created_at DESC',
                [req.sessionId]
            );
            rows = resRows;
        }
        res.json(rows.map(parseOrder));
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

// Anti-IDOR Order Tracking: blocks viewing other users' orders via search bar
const trackOrder = async (req, res) => {
    const query = (req.params.query || '').trim().replace(/^#/, '');
    const verifyPhone = (req.query.phone || '').trim();

    try {
        const [byId] = await db.execute('SELECT * FROM orders WHERE UPPER(id) = UPPER(?)', [query]);
        if (byId.length === 0) {
            return res.status(404).json({ error: 'Order not found in your session' });
        }

        const rawOrder = byId[0];

        // Ownership checks:
        const ownsByCustomer = req.userId && rawOrder.customer_id && Number(rawOrder.customer_id) === Number(req.userId);
        const ownsBySession = req.sessionId && rawOrder.session_id && rawOrder.session_id === req.sessionId;
        const ownsByAdmin = req.isEncryptedSession && ['admin', 'provider'].includes(req.userRole);
        const ownsByPhoneCheck = verifyPhone && rawOrder.phone_hash && rawOrder.phone_hash === hashLookup(verifyPhone);

        if (!ownsByCustomer && !ownsBySession && !ownsByAdmin && !ownsByPhoneCheck) {
            return res.status(403).json({
                error: 'Access denied: this Order ID belongs to a different account/session.'
            });
        }

        const order = parseOrder(rawOrder);
        const [updates] = await db.execute(
            'SELECT * FROM order_updates WHERE order_id = ? ORDER BY id ASC',
            [order.id]
        );
        return res.json({ order, updates });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

const rateOrder = async (req, res) => {
    const { rating, review_text } = req.body;
    try {
        const [rows] = await db.execute('SELECT customer_id, session_id FROM orders WHERE id = ?', [req.params.id]);
        if (rows.length === 0) return res.status(404).json({ error: 'Order not found' });
        const o = rows[0];
        const owns =
            (req.userId && o.customer_id === req.userId) ||
            (req.sessionId && o.session_id === req.sessionId);
        if (!owns) return res.status(403).json({ error: 'Unauthorized to rate this order' });

        await db.execute('UPDATE orders SET rating = ?, review_text = ? WHERE id = ?', [
            Number(rating || 5),
            review_text || '',
            req.params.id
        ]);
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

// Admin & Service Provider Endpoints
const getAllOrders = async (req, res) => {
    try {
        const [rows] = await db.execute('SELECT * FROM orders ORDER BY created_at DESC');
        res.json(rows.map(parseOrder));
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

const updateOrderStatus = async (req, res) => {
    const { status, payment_status, note } = req.body;
    const orderId = req.params.id;
    const allowed = [...TRACKING_STAGES, 'Rejected'];

    try {
        const [rows] = await db.execute('SELECT * FROM orders WHERE id = ?', [orderId]);
        if (rows.length === 0) return res.status(404).json({ error: 'Order not found' });
        const current = rows[0];

        if (status && !allowed.includes(status)) {
            return res.status(400).json({ error: `Invalid status. Allowed: ${allowed.join(', ')}` });
        }

        const nextStatus = status || current.status;
        const nextPayment = payment_status || current.payment_status;

        await db.execute('UPDATE orders SET status = ?, payment_status = ? WHERE id = ?', [
            nextStatus,
            nextPayment,
            orderId
        ]);

        if (status && status !== current.status) {
            await db.execute('INSERT INTO order_updates (order_id, status, note) VALUES (?, ?, ?)', [
                orderId,
                status,
                note || `Updated to ${status} by ${req.userName || 'Service Provider'}`
            ]);
        }

        await logAdminAudit(req.userId, 'ORDER_UPDATED', {
            orderId,
            status: nextStatus,
            payment_status: nextPayment
        });

        const io = req.app.get('io');
        if (io) {
            io.emit('status_update', { order_id: orderId, status: nextStatus, payment_status: nextPayment });
        }

        if (status && status !== current.status) {
            let targetEmail = current.customer_email || '';
            if (!targetEmail && current.customer_id) {
                const [uRows] = await db.execute('SELECT email FROM users WHERE id = ?', [current.customer_id]);
                targetEmail = uRows[0]?.email || '';
            }
            const targetPhone = safeDecrypt(current.phone, '');
            dispatchCustomerNotification({
                db,
                orderId,
                email: targetEmail,
                phone: targetPhone,
                subject: `Order #${orderId} update: ${nextStatus}`,
                message: `Hi ${current.customer_name}, your Laundry Loop order #${orderId} status is now: ${nextStatus}.${note ? ' Note: ' + note : ''}`
            }).catch(() => {});
        }

        res.json({ success: true, status: nextStatus, payment_status: nextPayment });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

const deleteOrder = async (req, res) => {
    try {
        await db.execute('DELETE FROM order_updates WHERE order_id = ?', [req.params.id]);
        await db.execute('DELETE FROM orders WHERE id = ?', [req.params.id]);
        await logAdminAudit(req.userId, 'ORDER_DELETED', { orderId: req.params.id });
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

const getAdminStats = async (req, res) => {
    try {
        const [orders] = await db.execute('SELECT * FROM orders ORDER BY created_at DESC');
        const [subs] = await db.execute('SELECT * FROM subscriptions WHERE status = "Active"');
        const [providers] = await db.execute('SELECT COUNT(*) as count FROM providers');
        const [sessions] = await db.execute('SELECT COUNT(*) as count FROM active_sessions WHERE expires_at > ?', [Date.now()]);

        let revenue = 0;
        let ongoing = 0;
        let completed = 0;
        const byDay = {};

        orders.forEach((o) => {
            if (o.payment_status === 'Paid') revenue += Number(o.total_amount || 0);
            if (o.status === 'Delivered') completed++;
            else if (o.status !== 'Rejected') ongoing++;

            const day = (o.created_at || '').split(' ')[0] || new Date().toISOString().split('T')[0];
            byDay[day] = (byDay[day] || 0) + 1;
        });

        const chart_data = Object.keys(byDay)
            .map((date) => ({ date, orders: byDay[date] }))
            .sort((a, b) => new Date(a.date) - new Date(b.date))
            .slice(-7);

        res.json({
            revenue,
            ongoing,
            completed,
            total_orders: orders.length,
            active_subscriptions: subs.length,
            active_sessions: sessions[0]?.count || 0,
            providers_count: providers[0]?.count || 0,
            chart_data
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

module.exports = {
    TRACKING_STAGES,
    createPublicOrder,
    getCustomerOrders,
    trackOrder,
    rateOrder,
    getAllOrders,
    updateOrderStatus,
    deleteOrder,
    getAdminStats
};
