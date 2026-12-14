const db = require('../config/db');
const { logAdminAudit } = require('../utils/audit');

const parseProvider = (row) => ({
    ...row,
    categories: JSON.parse(row.categories_json || '[]'),
    pricing: JSON.parse(row.pricing_json || '[]')
});

const getPublicProviders = async (req, res) => {
    const { search = '', category = '' } = req.query;
    try {
        const [rows] = await db.execute('SELECT * FROM providers WHERE active = 1 ORDER BY rating DESC');
        let providers = rows.map(parseProvider);

        if (category && category !== 'All') {
            const cat = category.toLowerCase();
            providers = providers.filter((p) =>
                p.categories.some((c) => c.toLowerCase().includes(cat) || (cat === 'wash' && c.toLowerCase() === 'laundry'))
            );
        }

        if (search.trim()) {
            const q = search.trim().toLowerCase();
            providers = providers.filter(
                (p) =>
                    p.name.toLowerCase().includes(q) ||
                    p.area.toLowerCase().includes(q) ||
                    p.categories.some((c) => c.toLowerCase().includes(q))
            );
        }

        res.json(providers);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const getProviderById = async (req, res) => {
    try {
        const [rows] = await db.execute('SELECT * FROM providers WHERE id = ?', [req.params.id]);
        if (rows.length === 0) return res.status(404).json({ message: 'Provider not found' });
        res.json(parseProvider(rows[0]));
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const updateProvider = async (req, res) => {
    const { name, area, price_per_kg, badge_text, pricing } = req.body;
    try {
        await db.execute(
            'UPDATE providers SET name = COALESCE(?, name), area = COALESCE(?, area), price_per_kg = COALESCE(?, price_per_kg), badge_text = COALESCE(?, badge_text), pricing_json = COALESCE(?, pricing_json) WHERE id = ?',
            [
                name || null,
                area || null,
                price_per_kg !== undefined ? Number(price_per_kg) : null,
                badge_text || null,
                pricing ? JSON.stringify(pricing) : null,
                req.params.id
            ]
        );
        await logAdminAudit(req.userId, 'PROVIDER_UPDATED', { providerId: req.params.id });
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const createProvider = async (req, res) => {
    const { name, area, distance_km, price_per_kg, badge_text, categories, pricing } = req.body;
    try {
        if (!name || !area) return res.status(400).json({ message: 'Name and area are required' });
        const [result] = await db.execute(
            'INSERT INTO providers (name, area, distance_km, price_per_kg, badge_text, categories_json, pricing_json) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [
                name.trim(),
                area.trim(),
                Number(distance_km || 2.5),
                Number(price_per_kg || 12),
                badge_text || 'Free pickup & deliver',
                JSON.stringify(categories || ['Laundry', 'Dry Clean', 'Ironing']),
                JSON.stringify(
                    pricing || [
                        { item_key: 'shirts', name: 'Shirts', service: 'Wash & Iron', price: 3 },
                        { item_key: 'pants', name: 'Pants', service: 'Wash & Iron', price: 4 },
                        { item_key: 'dresses', name: 'Dresses', service: 'Dry clean', price: 6 },
                        { item_key: 'jeans', name: 'Jeans', service: 'Wash & Iron', price: 9 }
                    ]
                )
            ]
        );
        await logAdminAudit(req.userId, 'PROVIDER_CREATED', { id: result.insertId, name });
        res.status(201).json({ success: true, id: result.insertId });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

module.exports = {
    getPublicProviders,
    getProviderById,
    updateProvider,
    createProvider
};
