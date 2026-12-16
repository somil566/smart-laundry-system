import { encryptData, hashLookup, hashPassword } from './crypto.js';

const SEED_PROVIDERS = [
  {
    name: 'Quick Wash Laundry',
    area: 'Dadar West, Mumbai',
    distance_km: 2.3,
    rating: 4.6,
    reviews_count: 600,
    price_per_kg: 49,
    badge_text: 'Free pickup & deliver',
    categories: ['Laundry', 'Dry Clean', 'Ironing', 'Combo'],
    pricing: [
      { item_key: 'shirts', name: 'Shirts', service: 'Wash & Iron', price: 30 },
      { item_key: 'pants', name: 'Pants', service: 'Wash & Iron', price: 40 },
      { item_key: 'dresses', name: 'Dresses', service: 'Dry clean', price: 60 },
      { item_key: 'jeans', name: 'Jeans', service: 'Wash & Iron', price: 70 },
      { item_key: 'jackets', name: 'Jackets', service: 'Dry clean', price: 120 },
      { item_key: 'bedsheets', name: 'Bedsheets', service: 'Wash & Fold', price: 80 }
    ]
  },
  {
    name: 'Fresh Fold Laundry',
    area: 'Matunga East, Mumbai',
    distance_km: 3.0,
    rating: 4.2,
    reviews_count: 300,
    price_per_kg: 59,
    badge_text: 'Same day service',
    categories: ['Laundry', 'Ironing', 'Combo'],
    pricing: [
      { item_key: 'shirts', name: 'Shirts', service: 'Wash & Iron', price: 35 },
      { item_key: 'pants', name: 'Pants', service: 'Wash & Iron', price: 45 },
      { item_key: 'dresses', name: 'Dresses', service: 'Dry clean', price: 70 },
      { item_key: 'jeans', name: 'Jeans', service: 'Wash & Iron', price: 75 }
    ]
  },
  {
    name: 'Quick Spin Laundry',
    area: 'Lower Parel, Mumbai',
    distance_km: 4.0,
    rating: 4.5,
    reviews_count: 500,
    price_per_kg: 69,
    badge_text: 'Additional Services',
    categories: ['Laundry', 'Dry Clean', 'Combo'],
    pricing: [
      { item_key: 'shirts', name: 'Shirts', service: 'Wash & Iron', price: 40 },
      { item_key: 'pants', name: 'Pants', service: 'Wash & Iron', price: 50 },
      { item_key: 'dresses', name: 'Dresses', service: 'Dry clean', price: 80 },
      { item_key: 'jeans', name: 'Jeans', service: 'Wash & Iron', price: 85 }
    ]
  },
  {
    name: 'SparkleWash Services',
    area: 'Bandra West, Mumbai',
    distance_km: 5.0,
    rating: 4.1,
    reviews_count: 400,
    price_per_kg: 79,
    badge_text: 'Eco-friendly wash',
    categories: ['Dry Clean', 'Ironing'],
    pricing: [
      { item_key: 'shirts', name: 'Shirts', service: 'Wash & Iron', price: 45 },
      { item_key: 'pants', name: 'Pants', service: 'Wash & Iron', price: 55 },
      { item_key: 'dresses', name: 'Dresses', service: 'Dry clean', price: 90 },
      { item_key: 'jeans', name: 'Jeans', service: 'Wash & Iron', price: 95 }
    ]
  },
  {
    name: 'Circle Clean Laundry',
    area: 'Worli Sea Face, Mumbai',
    distance_km: 8.0,
    rating: 4.2,
    reviews_count: 300,
    price_per_kg: 65,
    badge_text: 'Free pickup & deliver',
    categories: ['Laundry', 'Dry Clean', 'Ironing', 'Combo'],
    pricing: [
      { item_key: 'shirts', name: 'Shirts', service: 'Wash & Iron', price: 35 },
      { item_key: 'pants', name: 'Pants', service: 'Wash & Iron', price: 45 },
      { item_key: 'dresses', name: 'Dresses', service: 'Dry clean', price: 70 },
      { item_key: 'jeans', name: 'Jeans', service: 'Wash & Iron', price: 80 }
    ]
  }
];

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT,
    phone_hash TEXT,
    password TEXT NOT NULL,
    role TEXT CHECK(role IN ('admin', 'provider', 'customer')) DEFAULT 'customer',
    auth_provider TEXT DEFAULT 'password',
    google_sub TEXT,
    wallet_balance REAL DEFAULT 1250.0,
    subscription_plan TEXT DEFAULT 'None',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS active_sessions (
    session_id TEXT PRIMARY KEY,
    user_id INTEGER,
    role TEXT NOT NULL,
    encrypted_meta TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS addresses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    label TEXT DEFAULT 'Home',
    full_address TEXT NOT NULL,
    is_default INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS providers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    area TEXT NOT NULL,
    distance_km REAL DEFAULT 2.0,
    rating REAL DEFAULT 4.5,
    reviews_count INTEGER DEFAULT 100,
    price_per_kg REAL DEFAULT 49,
    badge_text TEXT DEFAULT 'Free pickup & deliver',
    categories_json TEXT NOT NULL,
    pricing_json TEXT NOT NULL,
    verified INTEGER DEFAULT 1,
    active INTEGER DEFAULT 1
  )`,
  `CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    customer_id INTEGER,
    session_id TEXT,
    customer_name TEXT NOT NULL,
    customer_email TEXT,
    phone TEXT NOT NULL,
    phone_hash TEXT,
    provider_id INTEGER,
    provider_name TEXT NOT NULL,
    items_json TEXT NOT NULL,
    items_count INTEGER DEFAULT 1,
    service_summary TEXT DEFAULT 'Wash & Iron',
    schedule_date TEXT,
    schedule_slot TEXT,
    address TEXT,
    notes TEXT,
    subtotal REAL DEFAULT 0,
    discount_code TEXT,
    discount_amount REAL DEFAULT 0,
    total_amount REAL DEFAULT 0,
    payment_method TEXT DEFAULT 'UPI',
    payment_status TEXT DEFAULT 'Paid',
    status TEXT DEFAULT 'Order Confirm',
    expected_delivery TEXT,
    rating INTEGER,
    review_text TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS order_updates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL,
    status TEXT NOT NULL,
    note TEXT,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT,
    session_id TEXT,
    customer_name TEXT,
    customer_phone TEXT,
    sender_role TEXT NOT NULL,
    text TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    customer_name TEXT NOT NULL,
    plan_name TEXT NOT NULL,
    price_per_month REAL NOT NULL,
    kg_limit INTEGER NOT NULL,
    status TEXT DEFAULT 'Active',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    admin_id INTEGER,
    action TEXT NOT NULL,
    encrypted_payload TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS rate_limits (
    rate_key TEXT PRIMARY KEY,
    count INTEGER NOT NULL DEFAULT 1,
    window_start INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS email_otps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    used INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS notification_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT,
    channel TEXT NOT NULL,
    recipient TEXT NOT NULL,
    subject TEXT,
    message TEXT NOT NULL,
    provider TEXT NOT NULL,
    status TEXT NOT NULL,
    error_detail TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS inventory_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT DEFAULT 'Detergent & Wash',
    quantity REAL DEFAULT 0,
    unit TEXT DEFAULT 'Liters',
    min_stock REAL DEFAULT 10,
    cost_per_unit REAL DEFAULT 0,
    supplier TEXT DEFAULT '',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS machines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    machine_code TEXT NOT NULL,
    type TEXT DEFAULT 'Washer',
    capacity_kg REAL DEFAULT 15,
    status TEXT CHECK(status IN ('Running', 'Available', 'Maintenance', 'Offline')) DEFAULT 'Available',
    assigned_order_id TEXT DEFAULT '',
    cycles_completed INTEGER DEFAULT 0,
    last_serviced TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`
];

/**
 * Ensures D1 schema exists and initial seed data is present (idempotent).
 * Keeps zero module-level state across requests.
 */
export async function ensureInitialized(env) {
  const db = env.DB;
  const encKey = env.ADMIN_ENCRYPTION_KEY;

  // Fast-path check for initialized database
  let needsSchema = false;
  let existingProvider = null;
  let existingInv = null;
  let existingMachine = null;
  try {
    existingProvider = await db.prepare('SELECT id FROM providers LIMIT 1').first();
    await db.prepare('SELECT id FROM notification_logs LIMIT 1').first();
    await db.prepare('SELECT id FROM email_otps LIMIT 1').first();
    existingInv = await db.prepare('SELECT id FROM inventory_items LIMIT 1').first();
    existingMachine = await db.prepare('SELECT id FROM machines LIMIT 1').first();
  } catch {
    needsSchema = true;
  }

  if (needsSchema) {
    await db.batch(SCHEMA_STATEMENTS.map((sql) => db.prepare(sql)));
    // Safe column additions for existing tables
    const userCols = (await db.prepare('PRAGMA table_info(users)').all()).results?.map((c) => c.name) || [];
    if (!userCols.includes('auth_provider')) {
      await db.prepare("ALTER TABLE users ADD COLUMN auth_provider TEXT DEFAULT 'password'").run();
    }
    if (!userCols.includes('google_sub')) {
      await db.prepare('ALTER TABLE users ADD COLUMN google_sub TEXT').run();
    }
    const orderCols = (await db.prepare('PRAGMA table_info(orders)').all()).results?.map((c) => c.name) || [];
    if (!orderCols.includes('customer_email')) {
      await db.prepare('ALTER TABLE orders ADD COLUMN customer_email TEXT').run();
    }
    existingProvider = await db.prepare('SELECT id FROM providers LIMIT 1').first();
    existingInv = await db.prepare('SELECT id FROM inventory_items LIMIT 1').first();
    existingMachine = await db.prepare('SELECT id FROM machines LIMIT 1').first();
  }

  if (!existingInv) {
    const seedInventory = [
      ['Liquid Detergent (Pro)', 'Detergent & Wash', 42, 'Liters', 15, 180, 'Surf Pro Supply'],
      ['Fabric Softener & Freshner', 'Conditioner', 28, 'Liters', 10, 210, 'Comfort Commercial'],
      ['Eco Dry Clean Solvent', 'Dry Cleaning', 18, 'Liters', 8, 420, 'EcoClean Chem'],
      ['Stain Remover Spray', 'Spot Care', 9, 'Bottles', 12, 160, 'Vanish Biz'],
      ['Garment Hangers & Covers', 'Packaging', 240, 'Packs', 80, 12, 'Mumbai Pack Co']
    ];
    await db.batch(
      seedInventory.map((item) =>
        db
          .prepare(
            'INSERT INTO inventory_items (name, category, quantity, unit, min_stock, cost_per_unit, supplier) VALUES (?, ?, ?, ?, ?, ?, ?)'
          )
          .bind(...item)
      )
    );
  }

  if (!existingMachine) {
    const seedMachines = [
      ['Front-Load Washer #1', 'WM-101', 'Washer', 20, 'Running', 'LL-12345A1B', 142, '2026-12-01', 'Heavy cotton cycle'],
      ['Front-Load Washer #2', 'WM-102', 'Washer', 15, 'Available', '', 98, '2026-12-05', 'Ready for next load'],
      ['Tumble Steam Dryer #1', 'TD-201', 'Dryer', 20, 'Available', '', 115, '2026-12-03', 'Lint trap cleared'],
      ['Eco Dry Clean Drum #1', 'DC-301', 'Dry Cleaner', 12, 'Maintenance', '', 64, '2026-11-18', 'Filter cleaning scheduled'],
      ['Commercial Steam Press #1', 'SP-401', 'Steam Press', 10, 'Available', '', 210, '2026-12-10', 'Water tank full']
    ];
    await db.batch(
      seedMachines.map((m) =>
        db
          .prepare(
            'INSERT INTO machines (name, machine_code, type, capacity_kg, status, assigned_order_id, cycles_completed, last_serviced, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
          )
          .bind(...m)
      )
    );
  }

  if (existingProvider) {
    return;
  }

  // Seed admin user if absent
  const existingAdmin = await db
    .prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1")
    .first();

  if (!existingAdmin) {
    const adminPass = await hashPassword('adminpassword');
    const adminPhoneEnc = await encryptData('+91 90000 00000', encKey);
    const adminPhoneHash = await hashLookup('+91 90000 00000', encKey);
    await db
      .prepare(
        'INSERT INTO users (name, email, phone, phone_hash, password, role, wallet_balance) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .bind(
        'Laundry Loop Admin',
        'admin@laundryloop.com',
        adminPhoneEnc,
        adminPhoneHash,
        adminPass,
        'admin',
        0
      )
      .run();
  }

  // Seed demo customer John Michael if absent
  let john = await db
    .prepare("SELECT id FROM users WHERE email = 'johnmichael@gmail.com' LIMIT 1")
    .first();

  if (!john) {
    const custPass = await hashPassword('john123');
    const custPhoneEnc = await encryptData('+91 808080 9999', encKey);
    const custPhoneHash = await hashLookup('+91 808080 9999', encKey);
    const res = await db
      .prepare(
        'INSERT INTO users (name, email, phone, phone_hash, password, role, wallet_balance, subscription_plan) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .bind(
        'John Michael',
        'johnmichael@gmail.com',
        custPhoneEnc,
        custPhoneHash,
        custPass,
        'customer',
        1250,
        'Pro'
      )
      .run();
    const johnId = res.meta?.last_row_id;
    if (johnId) {
      await db
        .prepare(
          'INSERT INTO addresses (user_id, label, full_address, is_default) VALUES (?, ?, ?, ?)'
        )
        .bind(
          johnId,
          'Home',
          await encryptData('1501, Antilia house, dadar west, mumbai 400014', encKey),
          1
        )
        .run();
      john = { id: johnId };
    }
  }

  // Seed INR providers
  await db.batch(
    SEED_PROVIDERS.map((p) =>
      db
        .prepare(
          'INSERT INTO providers (name, area, distance_km, rating, reviews_count, price_per_kg, badge_text, categories_json, pricing_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(
          p.name,
          p.area,
          p.distance_km,
          p.rating,
          p.reviews_count,
          p.price_per_kg,
          p.badge_text,
          JSON.stringify(p.categories),
          JSON.stringify(p.pricing)
        )
    )
  );

  // Seed sample order belonging to John Michael
  const existingOrder = await db.prepare('SELECT id FROM orders LIMIT 1').first();
  if (!existingOrder && john?.id) {
    const sampleItems = [
      { name: 'Shirts', service: 'Wash & Iron', qty: 2, price: 30, subtotal: 60 },
      { name: 'Pants', service: 'Wash & Iron', qty: 2, price: 40, subtotal: 80 },
      { name: 'Dresses', service: 'Dry clean', qty: 4, price: 60, subtotal: 240 }
    ];
    await db.batch([
      db
        .prepare(
          `INSERT INTO orders (id, customer_id, session_id, customer_name, phone, phone_hash, provider_id, provider_name, items_json, items_count, service_summary, schedule_date, schedule_slot, address, subtotal, discount_code, discount_amount, total_amount, payment_method, payment_status, status, expected_delivery)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          'LL-12345A1B',
          john.id,
          null,
          'John Michael',
          await encryptData('+91 808080 9999', encKey),
          await hashLookup('+91 808080 9999', encKey),
          1,
          'Quick Wash Laundry',
          await encryptData(sampleItems, encKey),
          8,
          'Wash & Iron',
          '02 Oct',
          'Afternoon (12 pm - 4 pm)',
          await encryptData('1501, Antilia house, dadar west, mumbai 400014', encKey),
          380,
          'LOOP50',
          50,
          330,
          'Wallet',
          'Paid',
          'Pick up',
          'Expected to deliver on 5th October at 4:00 pm'
        ),
      db
        .prepare('INSERT INTO order_updates (order_id, status, note) VALUES (?, ?, ?)')
        .bind('LL-12345A1B', 'Order Confirm', 'Booking confirmed by Laundry Loop')
    ]);
  }
}
