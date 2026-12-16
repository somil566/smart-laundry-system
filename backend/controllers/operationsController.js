const db = require('../config/db');
const { logAdminAudit } = require('../utils/audit');

const ALLOWED_MACHINE_STATUSES = ['Running', 'Available', 'Maintenance', 'Offline'];

const getInventory = async (req, res) => {
    try {
        const [rows] = await db.execute('SELECT * FROM inventory_items ORDER BY id DESC');
        res.json(rows);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const createInventoryItem = async (req, res) => {
    const { name, category, quantity, unit, min_stock, cost_per_unit, supplier } = req.body;
    try {
        if (!name || !String(name).trim()) {
            return res.status(400).json({ message: 'Item name is required' });
        }
        const [result] = await db.execute(
            `INSERT INTO inventory_items (name, category, quantity, unit, min_stock, cost_per_unit, supplier)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                String(name).trim(),
                (category || 'Detergent & Wash').trim(),
                Math.max(0, Number(quantity || 0)),
                (unit || 'Liters').trim(),
                Math.max(0, Number(min_stock ?? 10)),
                Math.max(0, Number(cost_per_unit || 0)),
                (supplier || '').trim()
            ]
        );
        await logAdminAudit(req.userId, 'INVENTORY_CREATED', { id: result.insertId, name });
        const [rows] = await db.execute('SELECT * FROM inventory_items WHERE id = ?', [result.insertId]);
        res.status(201).json(rows[0]);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const updateInventoryItem = async (req, res) => {
    const { name, category, quantity, delta, unit, min_stock, cost_per_unit, supplier } = req.body;
    try {
        const [rows] = await db.execute('SELECT * FROM inventory_items WHERE id = ?', [req.params.id]);
        if (rows.length === 0) return res.status(404).json({ message: 'Inventory item not found' });
        const current = rows[0];

        let nextQty = current.quantity;
        if (delta !== undefined && delta !== '') {
            nextQty = Math.max(0, Number(current.quantity) + Number(delta));
        } else if (quantity !== undefined && quantity !== '') {
            nextQty = Math.max(0, Number(quantity));
        }

        await db.execute(
            `UPDATE inventory_items
             SET name = ?, category = ?, quantity = ?, unit = ?, min_stock = ?, cost_per_unit = ?, supplier = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`,
            [
                name ? String(name).trim() : current.name,
                category ? String(category).trim() : current.category,
                nextQty,
                unit ? String(unit).trim() : current.unit,
                min_stock !== undefined && min_stock !== '' ? Math.max(0, Number(min_stock)) : current.min_stock,
                cost_per_unit !== undefined && cost_per_unit !== '' ? Math.max(0, Number(cost_per_unit)) : current.cost_per_unit,
                supplier !== undefined ? String(supplier).trim() : current.supplier,
                req.params.id
            ]
        );
        await logAdminAudit(req.userId, 'INVENTORY_UPDATED', { id: req.params.id, quantity: nextQty });
        const [updated] = await db.execute('SELECT * FROM inventory_items WHERE id = ?', [req.params.id]);
        res.json(updated[0]);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const deleteInventoryItem = async (req, res) => {
    try {
        await db.execute('DELETE FROM inventory_items WHERE id = ?', [req.params.id]);
        await logAdminAudit(req.userId, 'INVENTORY_DELETED', { id: req.params.id });
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const getMachines = async (req, res) => {
    try {
        const [rows] = await db.execute('SELECT * FROM machines ORDER BY id ASC');
        res.json(rows);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const createMachine = async (req, res) => {
    const { name, machine_code, type, capacity_kg, status, assigned_order_id, last_serviced, notes } = req.body;
    try {
        if (!name || !String(name).trim()) {
            return res.status(400).json({ message: 'Machine name is required' });
        }
        const safeStatus = ALLOWED_MACHINE_STATUSES.includes(status) ? status : 'Available';
        const code = (machine_code || `MC-${Math.floor(100 + Math.random() * 900)}`).trim().toUpperCase();
        const [result] = await db.execute(
            `INSERT INTO machines (name, machine_code, type, capacity_kg, status, assigned_order_id, last_serviced, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                String(name).trim(),
                code,
                (type || 'Washer').trim(),
                Math.max(1, Number(capacity_kg || 15)),
                safeStatus,
                (assigned_order_id || '').trim(),
                (last_serviced || '').trim(),
                (notes || '').trim()
            ]
        );
        await logAdminAudit(req.userId, 'MACHINE_CREATED', { id: result.insertId, name, code });
        const [rows] = await db.execute('SELECT * FROM machines WHERE id = ?', [result.insertId]);
        res.status(201).json(rows[0]);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const updateMachine = async (req, res) => {
    const {
        name,
        machine_code,
        type,
        capacity_kg,
        status,
        assigned_order_id,
        cycles_completed,
        increment_cycle,
        last_serviced,
        notes
    } = req.body;
    try {
        const [rows] = await db.execute('SELECT * FROM machines WHERE id = ?', [req.params.id]);
        if (rows.length === 0) return res.status(404).json({ message: 'Machine not found' });
        const current = rows[0];

        if (status && !ALLOWED_MACHINE_STATUSES.includes(status)) {
            return res.status(400).json({ message: `Status must be one of: ${ALLOWED_MACHINE_STATUSES.join(', ')}` });
        }

        const nextCycles = increment_cycle
            ? Number(current.cycles_completed || 0) + 1
            : cycles_completed !== undefined && cycles_completed !== ''
              ? Math.max(0, Number(cycles_completed))
              : current.cycles_completed;

        await db.execute(
            `UPDATE machines
             SET name = ?, machine_code = ?, type = ?, capacity_kg = ?, status = ?, assigned_order_id = ?, cycles_completed = ?, last_serviced = ?, notes = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`,
            [
                name ? String(name).trim() : current.name,
                machine_code ? String(machine_code).trim().toUpperCase() : current.machine_code,
                type ? String(type).trim() : current.type,
                capacity_kg !== undefined && capacity_kg !== '' ? Math.max(1, Number(capacity_kg)) : current.capacity_kg,
                status || current.status,
                assigned_order_id !== undefined ? String(assigned_order_id).trim() : current.assigned_order_id,
                nextCycles,
                last_serviced !== undefined ? String(last_serviced).trim() : current.last_serviced,
                notes !== undefined ? String(notes).trim() : current.notes,
                req.params.id
            ]
        );
        await logAdminAudit(req.userId, 'MACHINE_UPDATED', { id: req.params.id, status: status || current.status });
        const [updated] = await db.execute('SELECT * FROM machines WHERE id = ?', [req.params.id]);
        res.json(updated[0]);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const deleteMachine = async (req, res) => {
    try {
        await db.execute('DELETE FROM machines WHERE id = ?', [req.params.id]);
        await logAdminAudit(req.userId, 'MACHINE_DELETED', { id: req.params.id });
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

module.exports = {
    getInventory,
    createInventoryItem,
    updateInventoryItem,
    deleteInventoryItem,
    getMachines,
    createMachine,
    updateMachine,
    deleteMachine
};
