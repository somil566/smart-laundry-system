CREATE TABLE IF NOT EXISTS users (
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
);

CREATE TABLE IF NOT EXISTS active_sessions (
  session_id TEXT PRIMARY KEY,
  user_id INTEGER,
  role TEXT NOT NULL,
  encrypted_meta TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS addresses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  label TEXT DEFAULT 'Home',
  full_address TEXT NOT NULL,
  is_default INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS providers (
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
);

CREATE TABLE IF NOT EXISTS orders (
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
);

CREATE TABLE IF NOT EXISTS order_updates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id TEXT NOT NULL,
  status TEXT NOT NULL,
  note TEXT,
  timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id TEXT,
  session_id TEXT,
  customer_name TEXT NOT NULL,
  customer_phone TEXT,
  sender_role TEXT CHECK(sender_role IN ('customer', 'provider')) NOT NULL,
  text TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  customer_name TEXT NOT NULL,
  plan_name TEXT NOT NULL,
  price_per_month REAL NOT NULL,
  kg_limit INTEGER NOT NULL,
  status TEXT DEFAULT 'Active',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id INTEGER,
  action TEXT NOT NULL,
  encrypted_payload TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS rate_limits (
  rate_key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_start INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS email_otps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS notification_logs (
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
);

CREATE TABLE IF NOT EXISTS inventory_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT DEFAULT 'Detergent & Wash',
  quantity REAL DEFAULT 0,
  unit TEXT DEFAULT 'Liters',
  min_stock REAL DEFAULT 10,
  cost_per_unit REAL DEFAULT 0,
  supplier TEXT DEFAULT '',
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS machines (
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
);
