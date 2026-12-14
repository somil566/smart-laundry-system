# Laundry Loop — Smart Laundry & Ironing Platform

A full-stack laundry discovery, booking, real-time order tracking, and encrypted operations management platform built with **React**, **Vite**, **Tailwind CSS**, **Express**, **Socket.IO**, and **SQLite**.

---

## Key Features

### Customer Experience
- **Service Discovery & Local Providers**: Browse nearby laundry partners (`Quick Wash Laundry`, `Fresh Fold Laundry`, `Quick Spin Laundry`, `SparkleWash Services`, `Circle Clean Laundry`), compare ratings, distance, and per-item **Indian Rupee (₹)** pricing.
- **Guided Multi-Step Booking Flow**:
  1. Select clothes & services (`Wash & Iron`, `Wash & Fold`, `Dry clean`, `Ironing`)
  2. Choose pickup date & time slot (`Morning`, `Afternoon`, `Evening`)
  3. Manage pickup & delivery addresses
  4. Review order summary & apply promo codes (`LOOP50` for ₹50 off, `LOOP10` for ₹10 off)
  5. Pay via Wallet, UPI, Debit/Credit Card, Net Banking, or Cash on Delivery
- **Live 7-Stage Order Tracking**: Real-time Socket.IO updates across `Order Confirm` → `Pickup Schedule` → `Pick up` → `In process` → `Ready` → `Out for Delivery` → `Delivered`, plus post-delivery ratings and one-tap **Reorder**.
- **Customer Chat & Monthly Subscriptions**: Real-time messaging with service providers and monthly laundry plans (`Basic ₹499/mo`, `Pro ₹699/mo`, `Premium ₹999/mo`).

### Security & Encryption Architecture
- **Hidden Admin & Service Provider Portal**: No `/admin` route is exposed publicly. Admin routes are served only behind a private `ADMIN_SECRET_PATH` and require a matching `X-Admin-Gate` header (missing or invalid gate requests return `404`).
- **AES-256-GCM Encryption**:
  - Admin JWT payloads and browser Session IDs are encrypted with `AES-256-GCM`.
  - Sensitive customer fields (`phone`, `address`, `items_json`) and admin audit logs are encrypted at rest (`enc:...`) inside SQLite (`laundry_loop.db`).
  - Passwords are hashed using `bcryptjs` (12 salt rounds).
- **Session ID Isolation & Anti-IDOR**:
  - Order IDs use non-guessable hex identifiers (`LL-XXXXXXXX`).
  - Order tracking and history are strictly scoped to the verified customer account or AES-256-GCM browser `session_id` (stored in `active_sessions`), preventing users from viewing other customers' orders via the search bar.
- **Rate Limiting**: Built-in sliding-window rate limiters protect global API routes (`120 req/min`), order lookup (`15 req/5 min`), and login/signup endpoints (`10 req/15 min`).

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, Tailwind CSS 4, React Router 7, Lucide Icons, Recharts, Socket.IO Client |
| **Backend** | Node.js, Express 5, Socket.IO 4, JWT, bcryptjs (or Cloudflare Workers + Web Crypto PBKDF2-SHA256) |
| **Database** | SQLite (`sqlite3`) locally or **Cloudflare D1** SQLite (`laundry-loop-db`) serverless |
| **Deployment** | **Cloudflare Workers + Static Assets + D1 ($0 Free Tier)** in `cloudflare/` or Render Blueprint (`render.yaml`) |

---

## Project Structure

```text
├── backend/
│   ├── config/db.js             # SQLite connection, schema migrations & seeding
│   ├── controllers/             # Auth, providers, orders, and chat controllers
│   ├── middleware/              # AES-256-GCM auth, hidden admin gate & rate limiters
│   ├── routes/api.js            # Public, session-scoped & hidden admin API routes
│   ├── utils/                   # AES-256-GCM crypto helpers & encrypted audit logging
│   ├── .env.example             # Backend environment template
│   └── server.js                # Express + Socket.IO + production static server
├── cloudflare/                    # 100% Serverless Cloudflare Workers + D1 ($0 Free Tier)
│   ├── src/
│   │   ├── index.js               # Worker API, D1 rate limits, hidden gate & SPA fallback
│   │   ├── crypto.js              # Web Crypto AES-256-GCM, PBKDF2-SHA256 & HS256 JWT
│   │   └── seed.js                # Idempotent D1 schema & INR sample data initializer
│   ├── scripts/build.mjs          # Builds frontend (polling mode) into cloudflare/public
│   ├── schema.sql                 # Cloudflare D1 SQLite schema
│   ├── wrangler.jsonc             # Workers + Static Assets + D1 binding config
│   └── .dev.vars.example          # Local Cloudflare Worker secrets template
├── frontend/
│   ├── src/
│   │   ├── components/          # Customer screens & hidden Admin/Provider suite
│   │   ├── context/LoopContext.jsx
│   │   └── index.css            # Laundry Loop design tokens (#F8F9FA, #40E0D0, #008080)
│   ├── .env.example             # Frontend environment template
│   └── vite.config.js
├── package.json                 # Root build & start scripts
└── render.yaml                  # Render Blueprint with persistent /data disk
```

---

## Local Development Setup

### 1. Configure Environment Variables

**Backend (`backend/.env`):**
```env
PORT=5002
NODE_ENV=development
DB_PATH=./laundry_loop.db
JWT_SECRET=your_64_char_hex_secret
ADMIN_ENCRYPTION_KEY=your_64_char_hex_encryption_key
ADMIN_SECRET_PATH=/ll-portal-your-secret-slug
ADMIN_GATE_KEY=your_32_char_hex_gate_key
CORS_ORIGIN=*
```

**Frontend (`frontend/.env`):**
```env
VITE_API_URL=http://localhost:5002
VITE_ADMIN_PATH=/ll-portal-your-secret-slug
VITE_ADMIN_GATE_KEY=your_32_char_hex_gate_key
```

### 2. Install & Run

```bash
# Start Backend (port 5002)
cd backend
npm install
npm start

# Start Frontend (port 5173) in a second terminal
cd frontend
npm install
npm run dev
```

### Default Seeded Demo Accounts
- **Customer Demo:** `johnmichael@gmail.com` / `john123` (Wallet: `₹1250`, Plan: `Pro`)
- **Admin Demo:** `admin@laundryloop.com` / `adminpassword` *(accessible only via your configured `VITE_ADMIN_PATH/login`)*

---

## Deploying to Cloudflare ($0 Free Tier: Workers + Static Assets + D1)

A dedicated Cloudflare Workers backend + Static Assets configuration is in `cloudflare/`:
- **D1 Database:** `laundry-loop-db` (`schema.sql`, auto-seeded on first request via `cloudflare/src/seed.js`)
- **Web Crypto Security:** Uses native `crypto.subtle` (`AES-256-GCM`, `PBKDF2-SHA256`, `HMAC-SHA256`) so it stays well within the Workers Free Tier 10ms CPU limit.
- **Polling Fallback:** When built with `VITE_ENABLE_SOCKET=false` (`cloudflare/scripts/build.mjs`), the React UI switches cleanly from Socket.IO to HTTP polling.

### Option A — Deploy via Wrangler CLI
```bash
cd cloudflare
npm install
npx wrangler login

# Set production secrets (once)
npx wrangler secret put JWT_SECRET
npx wrangler secret put ADMIN_ENCRYPTION_KEY
npx wrangler secret put ADMIN_GATE_KEY

# Build SPA assets and deploy Worker + D1 + Assets
npm run deploy
```

### Option B — Auto-Deploy via GitHub (Cloudflare Workers Builds)
1. In the Cloudflare Dashboard open **Compute (Workers) → Create → Import a repository** and select `somil566/smart-laundry-system`.
2. Set **Root directory** to `cloudflare`, **Build command** to `npm install && npm run build`, and **Deploy command** to `npx wrangler deploy`.
3. Add build environment variables `VITE_ADMIN_PATH` & `VITE_ADMIN_GATE_KEY` (and runtime secrets `JWT_SECRET`, `ADMIN_ENCRYPTION_KEY`, `ADMIN_GATE_KEY`).

---

## Deploying to Web (Render)

1. Push the repository to GitHub.
2. In Render, choose **New → Blueprint** and select this repository (`render.yaml`).
3. Render will automatically:
   - Install dependencies and build `frontend/dist`
   - Mount a persistent disk at `/data` (`DB_PATH=/data/laundry_loop.db`)
   - Generate `JWT_SECRET`, `ADMIN_ENCRYPTION_KEY`, and `ADMIN_GATE_KEY`
   - Serve both the API and the React frontend from a single Node web service.
