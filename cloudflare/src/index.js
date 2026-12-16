import {
  decryptData,
  encryptData,
  generateOrderId,
  generateRandomHex,
  generateSessionId,
  hashLookup,
  hashPassword,
  safeDecrypt,
  signJwt,
  timingSafeEqualStr,
  verifyJwt,
  verifyPassword
} from './crypto.js';
import { dispatchCustomerNotification, sendEmail } from './notifications.js';
import { ensureInitialized } from './seed.js';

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

const SUBSCRIPTION_PLANS = {
  Basic: { price: 499, kg: 5 },
  Pro: { price: 699, kg: 10 },
  Premium: { price: 999, kg: 20 }
};

function getSecurityHeaders(corsOrigin = '*') {
  return {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Access-Control-Allow-Origin': corsOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Session-Id, X-Admin-Gate'
  };
}

function json(data, status = 200, corsOrigin = '*') {
  return new Response(JSON.stringify(data), {
    status,
    headers: getSecurityHeaders(corsOrigin)
  });
}

function getClientIp(request) {
  return (
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

async function readBody(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

async function checkRateLimit(env, bucket, maxRequests, windowMs, ctx) {
  const now = Date.now();
  try {
    const existing = await env.DB.prepare(
      'SELECT count, window_start FROM rate_limits WHERE rate_key = ?'
    )
      .bind(bucket)
      .first();

    if (!existing || now - Number(existing.window_start) > windowMs) {
      await env.DB.prepare(
        `INSERT INTO rate_limits (rate_key, count, window_start)
         VALUES (?, 1, ?)
         ON CONFLICT(rate_key) DO UPDATE SET count = 1, window_start = excluded.window_start`
      )
        .bind(bucket, now)
        .run();
      return { allowed: true };
    }

    const nextCount = Number(existing.count) + 1;
    await env.DB.prepare('UPDATE rate_limits SET count = ? WHERE rate_key = ?')
      .bind(nextCount, bucket)
      .run();

    // Periodically clean old buckets in background without adding request latency
    if (nextCount === 1 && ctx?.waitUntil) {
      ctx.waitUntil(
        env.DB.prepare('DELETE FROM rate_limits WHERE window_start < ?')
          .bind(now - 30 * 60 * 1000)
          .run()
      );
    }

    if (nextCount > maxRequests) {
      return {
        allowed: false,
        retryAfter: Math.max(1, Math.ceil((Number(existing.window_start) + windowMs - now) / 1000))
      };
    }
    return { allowed: true };
  } catch {
    // Fail open only if rate limit table hit transient error
    return { allowed: true };
  }
}

async function logAdminAudit(env, adminId, action, payload = {}) {
  try {
    const encryptedPayload = await encryptData(
      { ...payload, timestamp: new Date().toISOString() },
      env.ADMIN_ENCRYPTION_KEY
    );
    await env.DB.prepare(
      'INSERT INTO admin_audit_logs (admin_id, action, encrypted_payload) VALUES (?, ?, ?)'
    )
      .bind(adminId || null, action, encryptedPayload)
      .run();
  } catch (err) {
    console.error(JSON.stringify({ event: 'audit_log_failed', error: err.message }));
  }
}

async function createActiveSession(env, userId, role, meta = {}, ttlMs = 7 * 24 * 60 * 60 * 1000) {
  const sid = generateSessionId();
  const expiresAt = Date.now() + ttlMs;
  const encMeta = await encryptData(meta, env.ADMIN_ENCRYPTION_KEY);
  await env.DB.prepare(
    'INSERT INTO active_sessions (session_id, user_id, role, encrypted_meta, expires_at) VALUES (?, ?, ?, ?, ?)'
  )
    .bind(sid, userId || null, role, encMeta, expiresAt)
    .run();
  return sid;
}

async function issueEncryptedAdminToken(env, user, sid) {
  const encryptedPayload = await encryptData(
    {
      id: user.id,
      role: user.role,
      name: user.name,
      email: user.email,
      sid,
      sessionType: 'encrypted_admin_session',
      nonce: generateRandomHex(8),
      issuedAt: Date.now()
    },
    env.ADMIN_ENCRYPTION_KEY
  );
  return signJwt({ enc: encryptedPayload, cipher: 'aes-256-gcm' }, env.JWT_SECRET, 12 * 60 * 60);
}

async function resolveAuthContext(request, env) {
  const ctx = {
    sessionId: null,
    userId: null,
    userRole: null,
    userName: null,
    userEmail: null,
    isEncryptedSession: false,
    authError: null
  };

  // 1. Extract encrypted browser session ID from X-Session-Id
  const rawSid = request.headers.get('x-session-id');
  if (rawSid) {
    try {
      const parsed = await decryptData(rawSid, env.ADMIN_ENCRYPTION_KEY);
      if (parsed && typeof parsed === 'object' && parsed.sid) {
        ctx.sessionId = parsed.sid;
      }
    } catch {
      // Ignore forged/invalid session header
    }
  }

  // 2. Verify optional/required Bearer JWT
  const authHeader = request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return ctx;
  }

  const token = authHeader.slice(7).trim();
  const decoded = await verifyJwt(token, env.JWT_SECRET);
  if (!decoded) {
    ctx.authError = 'Session expired or invalid';
    return ctx;
  }

  if (decoded.enc) {
    try {
      const payload = await decryptData(decoded.enc, env.ADMIN_ENCRYPTION_KEY);
      if (!payload || typeof payload !== 'object') {
        ctx.authError = 'Encrypted session verification failed';
        return ctx;
      }
      if (payload.sid) {
        const active = await env.DB.prepare(
          'SELECT session_id FROM active_sessions WHERE session_id = ? AND expires_at > ?'
        )
          .bind(payload.sid, Date.now())
          .first();
        if (!active) {
          ctx.authError = 'Session revoked or expired';
          return ctx;
        }
      }
      ctx.userId = payload.id;
      ctx.userRole = payload.role;
      ctx.userName = payload.name;
      ctx.userEmail = payload.email;
      ctx.sessionId = payload.sid || ctx.sessionId;
      ctx.isEncryptedSession = true;
      return ctx;
    } catch {
      ctx.authError = 'Encrypted session verification failed';
      return ctx;
    }
  }

  if (decoded.sid) {
    const active = await env.DB.prepare(
      'SELECT session_id FROM active_sessions WHERE session_id = ? AND expires_at > ?'
    )
      .bind(decoded.sid, Date.now())
      .first();
    if (!active) {
      ctx.authError = 'Session expired';
      return ctx;
    }
    ctx.sessionId = decoded.sid;
  }

  ctx.userId = decoded.id;
  ctx.userRole = decoded.role;
  ctx.userName = decoded.name;
  ctx.userEmail = decoded.email;
  return ctx;
}

function requireCustomerOrUser(auth) {
  if (!auth.userId || auth.authError) {
    return json({ message: auth.authError || 'Authentication required' }, 401);
  }
  return null;
}

function parseProvider(row) {
  if (!row) return null;
  let categories = [];
  let pricing = [];
  try {
    categories = JSON.parse(row.categories_json || '[]');
  } catch {}
  try {
    pricing = JSON.parse(row.pricing_json || '[]');
  } catch {}
  return { ...row, categories, pricing };
}

async function parseOrder(row, encKey) {
  if (!row) return null;
  const decryptedItems = await safeDecrypt(row.items_json, encKey, []);
  return {
    ...row,
    phone: await safeDecrypt(row.phone, encKey, ''),
    address: await safeDecrypt(row.address, encKey, ''),
    items: Array.isArray(decryptedItems) ? decryptedItems : []
  };
}

async function buildCustomerAuthPayload(env, user, guestSessionId = null) {
  const encKey = env.ADMIN_ENCRYPTION_KEY;
  const sid = await createActiveSession(env, user.id, user.role || 'customer', { email: user.email });
  if (guestSessionId) {
    await env.DB.prepare(
      'UPDATE orders SET customer_id = ? WHERE session_id = ? AND customer_id IS NULL'
    )
      .bind(user.id, guestSessionId)
      .run();
  }
  const addrRows = (
    await env.DB.prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC')
      .bind(user.id)
      .all()
  ).results;
  const addresses = await Promise.all(
    (addrRows || []).map(async (a) => ({
      ...a,
      full_address: await safeDecrypt(a.full_address, encKey, '')
    }))
  );
  const decryptedPhone = await safeDecrypt(user.phone, encKey, '');
  const token = await signJwt(
    { id: user.id, role: 'customer', name: user.name, email: user.email, sid },
    env.JWT_SECRET,
    7 * 24 * 60 * 60
  );
  return {
    token,
    sessionToken: await encryptData({ sid, issuedAt: Date.now() }, encKey),
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: decryptedPhone,
      role: user.role || 'customer',
      wallet_balance: user.wallet_balance ?? 1250,
      subscription_plan: user.subscription_plan || 'None'
    },
    addresses
  };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: getSecurityHeaders('*') });
    }

    // Serve SPA assets for non-API routes (fallback if runWorkerFirst misses)
    if (!pathname.startsWith('/api')) {
      if (env.ASSETS) {
        return env.ASSETS.fetch(request);
      }
      return new Response('Not found', { status: 404 });
    }

    const startTime = Date.now();
    const ip = getClientIp(request);
    const encKey = env.ADMIN_ENCRYPTION_KEY;

    try {
      await ensureInitialized(env);

      if (pathname === '/api/health' && request.method === 'GET') {
        return json({ status: 'ok', app: 'Laundry Loop', encryption: 'AES-256-GCM', runtime: 'Cloudflare Workers + D1' });
      }

      // Global rate limit: 1800 req / 15 min (120 req/min, allowing normal UI polling)
      const globalRl = await checkRateLimit(env, `global:${ip}`, 1800, 15 * 60 * 1000, ctx);
      if (!globalRl.allowed) {
        return json(
          {
            error: 'Too many requests. Please slow down and try again shortly.',
            message: 'Too many requests. Please slow down and try again shortly.'
          },
          429
        );
      }

      const auth = await resolveAuthContext(request, env);

      // --- Public Auth Providers Discovery ---
      if (pathname === '/api/auth/providers' && request.method === 'GET') {
        const googleClientId = (env.GOOGLE_CLIENT_ID || '').trim();
        const smsConfigured = Boolean(
          env.FAST2SMS_API_KEY ||
            (env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM_NUMBER)
        );
        return json({
          googleEnabled: Boolean(googleClientId),
          googleClientId,
          emailOtpEnabled: true,
          emailDeliveryConfigured: Boolean(env.BREVO_API_KEY || env.RESEND_API_KEY),
          smsDeliveryConfigured: smsConfigured
        });
      }

      // --- Session Issuance ---
      if (pathname === '/api/auth/session' && request.method === 'POST') {
        if (auth.sessionId) {
          const existing = await env.DB.prepare(
            'SELECT session_id FROM active_sessions WHERE session_id = ? AND expires_at > ?'
          )
            .bind(auth.sessionId, Date.now())
            .first();
          if (existing) {
            return json({
              sessionToken: await encryptData({ sid: auth.sessionId, issuedAt: Date.now() }, encKey),
              active: true
            });
          }
        }
        const sid = await createActiveSession(env, null, 'guest', { ip });
        return json({
          sessionToken: await encryptData({ sid, issuedAt: Date.now() }, encKey),
          active: true
        });
      }

      // --- Google Sign-In / Auto Sign-Up ---
      if (pathname === '/api/auth/google' && request.method === 'POST') {
        const authRl = await checkRateLimit(env, `auth:${ip}`, 15, 15 * 60 * 1000, ctx);
        if (!authRl.allowed) {
          return json({ message: 'Too many authentication attempts. Try again in 15 minutes.' }, 429);
        }

        const expectedClientId = (env.GOOGLE_CLIENT_ID || '').trim();
        if (!expectedClientId) {
          return json({ message: 'Google Sign-In is not configured yet (missing GOOGLE_CLIENT_ID)' }, 503);
        }
        const { credential } = await readBody(request);
        if (!credential || typeof credential !== 'string') {
          return json({ message: 'Google credential token is required' }, 400);
        }

        const verifyRes = await fetch(
          `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
        );
        const profile = await verifyRes.json().catch(() => ({}));
        if (!verifyRes.ok || !profile.email || (profile.email_verified !== 'true' && profile.email_verified !== true)) {
          return json({ message: 'Invalid or unverified Google account token' }, 401);
        }
        if (profile.aud !== expectedClientId) {
          return json({ message: 'Google token audience mismatch' }, 401);
        }

        const email = profile.email.trim().toLowerCase();
        let user = await env.DB.prepare(
          'SELECT * FROM users WHERE LOWER(email) = LOWER(?) OR google_sub = ? LIMIT 1'
        )
          .bind(email, profile.sub || '')
          .first();

        if (!user) {
          const randomPw = await hashPassword(generateRandomHex(24));
          const displayName = (profile.name || email.split('@')[0]).trim();
          const insertRes = await env.DB.prepare(
            `INSERT INTO users (name, email, phone, phone_hash, password, role, auth_provider, google_sub, wallet_balance, subscription_plan)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
            .bind(displayName, email, '', null, randomPw, 'customer', 'google', profile.sub || '', 1250.0, 'None')
            .run();
          user = await env.DB.prepare('SELECT * FROM users WHERE id = ?')
            .bind(insertRes.meta?.last_row_id)
            .first();
        } else if (!user.google_sub && profile.sub) {
          await env.DB.prepare('UPDATE users SET google_sub = ? WHERE id = ?')
            .bind(profile.sub, user.id)
            .run();
        }

        return json(await buildCustomerAuthPayload(env, user, auth.sessionId));
      }

      // --- Email OTP Request (Passwordless Sign-In / Auto Sign-Up) ---
      if (pathname === '/api/auth/email-otp/request' && request.method === 'POST') {
        const authRl = await checkRateLimit(env, `auth:${ip}`, 15, 15 * 60 * 1000, ctx);
        if (!authRl.allowed) {
          return json({ message: 'Too many authentication attempts. Try again in 15 minutes.' }, 429);
        }

        const body = await readBody(request);
        const email = (body.email || '').trim().toLowerCase();
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return json({ message: 'Please enter a valid email address' }, 400);
        }

        const rand = new Uint32Array(1);
        crypto.getRandomValues(rand);
        const code = String((rand[0] % 900000) + 100000);
        const codeHash = await hashLookup(`otp:${email}:${code}`, encKey);
        const expiresAt = Date.now() + 10 * 60 * 1000;

        await env.DB.batch([
          env.DB.prepare('UPDATE email_otps SET used = 1 WHERE LOWER(email) = LOWER(?)').bind(email),
          env.DB.prepare(
            'INSERT INTO email_otps (email, code_hash, expires_at, used) VALUES (?, ?, ?, 0)'
          ).bind(email, codeHash, expiresAt)
        ]);

        const emailRes = await sendEmail(
          {
            to: email,
            subject: 'Your Laundry Loop sign-in code',
            text: `Your Laundry Loop verification code is: ${code}\n\nThis code expires in 10 minutes.`
          },
          env
        );

        if (emailRes.ok) {
          return json({ success: true, delivery: 'email', message: `Verification code sent to ${email}` });
        }

        const isLocal = url.hostname === '127.0.0.1' || url.hostname === 'localhost';
        if (isLocal && emailRes.status === 'not_configured') {
          return json({
            success: true,
            delivery: 'preview',
            devOtpPreview: code,
            message: 'Email provider not configured yet — using local preview code.'
          });
        }

        return json(
          { message: `Could not send verification email (${emailRes.error || 'email service error'})` },
          502
        );
      }

      // --- Email OTP Verify ---
      if (pathname === '/api/auth/email-otp/verify' && request.method === 'POST') {
        const authRl = await checkRateLimit(env, `auth:${ip}`, 15, 15 * 60 * 1000, ctx);
        if (!authRl.allowed) {
          return json({ message: 'Too many authentication attempts. Try again in 15 minutes.' }, 429);
        }

        const body = await readBody(request);
        const email = (body.email || '').trim().toLowerCase();
        const code = String(body.code || '').trim();
        const cleanName = (body.name || '').trim();
        const cleanPhone = (body.phone || '').trim();

        if (!email || !code) {
          return json({ message: 'Email and 6-digit code are required' }, 400);
        }

        const codeHash = await hashLookup(`otp:${email}:${code}`, encKey);
        const otpRow = await env.DB.prepare(
          'SELECT * FROM email_otps WHERE LOWER(email) = LOWER(?) AND code_hash = ? AND used = 0 AND expires_at > ? ORDER BY id DESC LIMIT 1'
        )
          .bind(email, codeHash, Date.now())
          .first();

        if (!otpRow) {
          return json({ message: 'Invalid or expired verification code' }, 401);
        }
        await env.DB.prepare('UPDATE email_otps SET used = 1 WHERE id = ?').bind(otpRow.id).run();

        let user = await env.DB.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1')
          .bind(email)
          .first();

        if (!user) {
          const randomPw = await hashPassword(generateRandomHex(24));
          const fallbackName = cleanName || email.split('@')[0].replace(/[._-]+/g, ' ');
          const insertRes = await env.DB.prepare(
            `INSERT INTO users (name, email, phone, phone_hash, password, role, auth_provider, wallet_balance, subscription_plan)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
            .bind(
              fallbackName,
              email,
              cleanPhone ? await encryptData(cleanPhone, encKey) : '',
              cleanPhone ? await hashLookup(cleanPhone, encKey) : null,
              randomPw,
              'customer',
              'email_otp',
              1250.0,
              'None'
            )
            .run();
          user = await env.DB.prepare('SELECT * FROM users WHERE id = ?')
            .bind(insertRes.meta?.last_row_id)
            .first();
        }

        return json(await buildCustomerAuthPayload(env, user, auth.sessionId));
      }

      // --- Customer Sign Up ---
      if (pathname === '/api/auth/signup' && request.method === 'POST') {
        const authRl = await checkRateLimit(env, `auth:${ip}`, 15, 15 * 60 * 1000, ctx);
        if (!authRl.allowed) {
          return json({ message: 'Too many authentication attempts. Try again in 15 minutes.' }, 429);
        }

        const { name, phone, email, password } = await readBody(request);
        if (!name || !email || !password) {
          return json({ message: 'Full name, email, and password are required' }, 400);
        }

        const existing = await env.DB.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)')
          .bind(email.trim())
          .first();
        if (existing) {
          return json({ message: 'An account with this email already exists' }, 409);
        }

        const hashed = await hashPassword(password);
        const cleanPhone = (phone || '').trim();
        const phoneEnc = cleanPhone ? await encryptData(cleanPhone, encKey) : '';
        const phoneHash = cleanPhone ? await hashLookup(cleanPhone, encKey) : null;

        const insertRes = await env.DB.prepare(
          'INSERT INTO users (name, email, phone, phone_hash, password, role, wallet_balance, subscription_plan) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        )
          .bind(
            name.trim(),
            email.trim().toLowerCase(),
            phoneEnc,
            phoneHash,
            hashed,
            'customer',
            1250.0,
            'None'
          )
          .run();

        const userId = insertRes.meta?.last_row_id;
        const sid = await createActiveSession(env, userId, 'customer', { email: email.trim().toLowerCase() });
        const user = {
          id: userId,
          name: name.trim(),
          email: email.trim().toLowerCase(),
          phone: cleanPhone,
          role: 'customer',
          wallet_balance: 1250,
          subscription_plan: 'None'
        };
        const token = await signJwt(
          { id: user.id, role: 'customer', name: user.name, email: user.email, sid },
          env.JWT_SECRET,
          7 * 24 * 60 * 60
        );
        return json(
          {
            token,
            sessionToken: await encryptData({ sid, issuedAt: Date.now() }, encKey),
            user,
            addresses: []
          },
          201
        );
      }

      // --- Customer Login ---
      if (pathname === '/api/auth/login' && request.method === 'POST') {
        const authRl = await checkRateLimit(env, `auth:${ip}`, 15, 15 * 60 * 1000, ctx);
        if (!authRl.allowed) {
          return json({ message: 'Too many authentication attempts. Try again in 15 minutes.' }, 429);
        }

        const { identifier, email, password } = await readBody(request);
        const lookup = (identifier || email || '').trim();
        if (!lookup || !password) {
          return json({ message: 'Email/phone and password are required' }, 400);
        }

        const lookupHash = await hashLookup(lookup, encKey);
        const user = await env.DB.prepare(
          'SELECT * FROM users WHERE LOWER(email) = LOWER(?) OR phone_hash = ?'
        )
          .bind(lookup, lookupHash)
          .first();

        if (!user || !(await verifyPassword(password, user.password))) {
          return json({ message: 'Invalid email/number or password' }, 401);
        }

        const sid = await createActiveSession(env, user.id, user.role, { ip });
        const addrRows = (
          await env.DB.prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC')
            .bind(user.id)
            .all()
        ).results;

        const addresses = await Promise.all(
          (addrRows || []).map(async (a) => ({
            ...a,
            full_address: await safeDecrypt(a.full_address, encKey, '')
          }))
        );

        const decryptedPhone = await safeDecrypt(user.phone, encKey, '');
        const token = await signJwt(
          { id: user.id, role: 'customer', name: user.name, email: user.email, sid },
          env.JWT_SECRET,
          7 * 24 * 60 * 60
        );

        return json({
          token,
          sessionToken: await encryptData({ sid, issuedAt: Date.now() }, encKey),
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
      }

      // --- Customer Profile, Addresses, Subscribe ---
      if (pathname === '/api/auth/profile' && request.method === 'GET') {
        const denied = requireCustomerOrUser(auth);
        if (denied) return denied;

        const user = await env.DB.prepare(
          'SELECT id, name, email, phone, role, wallet_balance, subscription_plan, created_at FROM users WHERE id = ?'
        )
          .bind(auth.userId)
          .first();
        if (!user) return json({ message: 'User not found' }, 404);

        const rawAddresses = (
          await env.DB.prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC')
            .bind(auth.userId)
            .all()
        ).results;

        return json({
          user: { ...user, phone: await safeDecrypt(user.phone, encKey, '') },
          addresses: await Promise.all(
            (rawAddresses || []).map(async (a) => ({
              ...a,
              full_address: await safeDecrypt(a.full_address, encKey, '')
            }))
          )
        });
      }

      if (pathname === '/api/auth/profile' && request.method === 'PUT') {
        const denied = requireCustomerOrUser(auth);
        if (denied) return denied;

        const current = await env.DB.prepare('SELECT * FROM users WHERE id = ?')
          .bind(auth.userId)
          .first();
        if (!current) return json({ message: 'User not found' }, 404);

        const { name, phone, address, label } = await readBody(request);
        const nextName = (name || '').trim() || current.name;
        const cleanPhone =
          phone !== undefined ? String(phone).trim() : await safeDecrypt(current.phone, encKey, '');
        const encPhone = cleanPhone ? await encryptData(cleanPhone, encKey) : '';
        const phoneHash = cleanPhone ? await hashLookup(cleanPhone, encKey) : null;

        await env.DB.prepare('UPDATE users SET name = ?, phone = ?, phone_hash = ? WHERE id = ?')
          .bind(nextName, encPhone, phoneHash, auth.userId)
          .run();

        if (address && String(address).trim()) {
          await env.DB.batch([
            env.DB.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').bind(auth.userId),
            env.DB.prepare(
              'INSERT INTO addresses (user_id, label, full_address, is_default) VALUES (?, ?, ?, ?)'
            ).bind(auth.userId, (label || 'Home').trim(), await encryptData(String(address).trim(), encKey), 1)
          ]);
        }

        const user = await env.DB.prepare(
          'SELECT id, name, email, phone, role, wallet_balance, subscription_plan, created_at FROM users WHERE id = ?'
        )
          .bind(auth.userId)
          .first();
        const rawAddresses = (
          await env.DB.prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC')
            .bind(auth.userId)
            .all()
        ).results;

        return json({
          user: { ...user, phone: await safeDecrypt(user.phone, encKey, '') },
          addresses: await Promise.all(
            (rawAddresses || []).map(async (a) => ({
              ...a,
              full_address: await safeDecrypt(a.full_address, encKey, '')
            }))
          )
        });
      }

      if (pathname === '/api/auth/addresses' && request.method === 'POST') {
        const denied = requireCustomerOrUser(auth);
        if (denied) return denied;

        const { label, full_address } = await readBody(request);
        if (!full_address || !full_address.trim()) {
          return json({ message: 'Address is required' }, 400);
        }

        await env.DB.prepare(
          'INSERT INTO addresses (user_id, label, full_address, is_default) VALUES (?, ?, ?, ?)'
        )
          .bind(auth.userId, label || 'Home', await encryptData(full_address.trim(), encKey), 1)
          .run();

        const rawAddresses = (
          await env.DB.prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY id DESC')
            .bind(auth.userId)
            .all()
        ).results;

        return json(
          {
            addresses: await Promise.all(
              (rawAddresses || []).map(async (a) => ({
                ...a,
                full_address: await safeDecrypt(a.full_address, encKey, '')
              }))
            )
          },
          201
        );
      }

      if (pathname === '/api/auth/subscribe' && request.method === 'POST') {
        const denied = requireCustomerOrUser(auth);
        if (denied) return denied;

        const { plan_name } = await readBody(request);
        const selected = SUBSCRIPTION_PLANS[plan_name];
        if (!selected) return json({ message: 'Invalid subscription plan' }, 400);

        const user = await env.DB.prepare('SELECT id, name FROM users WHERE id = ?')
          .bind(auth.userId)
          .first();
        if (!user) return json({ message: 'User not found' }, 404);

        await env.DB.batch([
          env.DB.prepare('UPDATE users SET subscription_plan = ? WHERE id = ?').bind(plan_name, auth.userId),
          env.DB.prepare(
            'INSERT INTO subscriptions (user_id, customer_name, plan_name, price_per_month, kg_limit, status) VALUES (?, ?, ?, ?, ?, ?)'
          ).bind(auth.userId, user.name, plan_name, selected.price, selected.kg, 'Active')
        ]);

        return json({ success: true, subscription_plan: plan_name, plan: selected });
      }

      // --- Public Providers ---
      if (pathname === '/api/public/providers' && request.method === 'GET') {
        const search = url.searchParams.get('search') || '';
        const category = url.searchParams.get('category') || '';

        const rows = (await env.DB.prepare('SELECT * FROM providers WHERE active = 1 ORDER BY rating DESC').all())
          .results;
        let providers = (rows || []).map(parseProvider);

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

        return json(providers);
      }

      const providerMatch = pathname.match(/^\/api\/public\/providers\/(\d+)$/);
      if (providerMatch && request.method === 'GET') {
        const row = await env.DB.prepare('SELECT * FROM providers WHERE id = ?')
          .bind(Number(providerMatch[1]))
          .first();
        if (!row) return json({ message: 'Provider not found' }, 404);
        return json(parseProvider(row));
      }

      // --- Public Orders ---
      if (pathname === '/api/public/orders' && request.method === 'POST') {
        const body = await readBody(request);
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
        } = body;

        if (!customer_name || !customer_name.trim()) {
          return json({ error: 'Customer name is required' }, 400);
        }
        if (!Array.isArray(items) || items.length === 0) {
          return json({ error: 'Please select at least one laundry item' }, 400);
        }

        const orderId = generateOrderId();
        const normalizedItems = items.map((item) => {
          const qty = Math.max(1, parseInt(item.qty || 1, 10));
          const price = Math.max(1, Number(item.price || 30));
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

        const paymentStatus = payment_method === 'Cash on Delivery' ? 'Unpaid' : 'Paid';
        if (payment_method === 'Wallet' && auth.userId) {
          const u = await env.DB.prepare('SELECT wallet_balance FROM users WHERE id = ?')
            .bind(auth.userId)
            .first();
          if (u && Number(u.wallet_balance) >= totalAmount) {
            await env.DB.prepare('UPDATE users SET wallet_balance = wallet_balance - ? WHERE id = ?')
              .bind(totalAmount, auth.userId)
              .run();
          }
        }

        const cleanPhone = (phone || '').trim() || 'N/A';
        const expectedDelivery = `Expected within 48 hours of ${schedule_date || 'pickup'}`;
        let resolvedEmail = (customer_email || auth.userEmail || '').trim().toLowerCase();
        if (!resolvedEmail && auth.userId) {
          const uRow = await env.DB.prepare('SELECT email FROM users WHERE id = ?')
            .bind(auth.userId)
            .first();
          resolvedEmail = uRow?.email || '';
        }

        await env.DB.batch([
          env.DB.prepare(
            `INSERT INTO orders (id, customer_id, session_id, customer_name, customer_email, phone, phone_hash, provider_id, provider_name, items_json, items_count, service_summary, schedule_date, schedule_slot, address, notes, subtotal, discount_code, discount_amount, total_amount, payment_method, payment_status, status, expected_delivery)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(
            orderId,
            auth.userId || null,
            auth.sessionId || null,
            customer_name.trim(),
            resolvedEmail,
            await encryptData(cleanPhone, encKey),
            await hashLookup(cleanPhone, encKey),
            provider_id || 1,
            provider_name || 'Quick Wash Laundry',
            await encryptData(normalizedItems, encKey),
            itemsCount,
            serviceSummary,
            schedule_date || 'Tomorrow',
            schedule_slot || 'Afternoon (12 pm - 4 pm)',
            await encryptData((address || '').trim(), encKey),
            (notes || '').trim(),
            subtotal,
            upperCode,
            discountAmount,
            totalAmount,
            payment_method || 'UPI',
            paymentStatus,
            'Order Confirm',
            expectedDelivery
          ),
          env.DB.prepare('INSERT INTO order_updates (order_id, status, note) VALUES (?, ?, ?)').bind(
            orderId,
            'Order Confirm',
            `Order placed via ${payment_method || 'UPI'}`
          )
        ]);

        const notifPromise = dispatchCustomerNotification({
          env,
          orderId,
          email: resolvedEmail,
          phone: cleanPhone,
          subject: `Laundry Loop Order #${orderId} Confirmed`,
          message: `Hi ${customer_name.trim()}, your order #${orderId} with ${provider_name || 'Quick Wash Laundry'} (₹${totalAmount}) is confirmed for ${schedule_date || 'Tomorrow'} ${schedule_slot || ''}.`
        });
        if (ctx?.waitUntil) ctx.waitUntil(notifPromise);

        const rawOrder = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first();
        return json({ success: true, order: await parseOrder(rawOrder, encKey) }, 201);
      }

      if (pathname === '/api/public/orders' && request.method === 'GET') {
        let rows = [];
        if (auth.userId && auth.sessionId) {
          rows = (
            await env.DB.prepare(
              'SELECT * FROM orders WHERE customer_id = ? OR session_id = ? ORDER BY created_at DESC'
            )
              .bind(auth.userId, auth.sessionId)
              .all()
          ).results;
        } else if (auth.userId) {
          rows = (
            await env.DB.prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC')
              .bind(auth.userId)
              .all()
          ).results;
        } else if (auth.sessionId) {
          rows = (
            await env.DB.prepare('SELECT * FROM orders WHERE session_id = ? ORDER BY created_at DESC')
              .bind(auth.sessionId)
              .all()
          ).results;
        }
        return json(await Promise.all((rows || []).map((r) => parseOrder(r, encKey))));
      }

      const trackMatch = pathname.match(/^\/api\/public\/orders\/track\/([^/]+)$/);
      if (trackMatch && request.method === 'GET') {
        const trackRl = await checkRateLimit(env, `track:${ip}`, 30, 5 * 60 * 1000, ctx);
        if (!trackRl.allowed) {
          return json({ error: 'Too many tracking searches. Wait a few minutes.' }, 429);
        }

        const query = decodeURIComponent(trackMatch[1] || '').trim().replace(/^#/, '');
        const verifyPhone = (url.searchParams.get('phone') || '').trim();

        const rawOrder = await env.DB.prepare('SELECT * FROM orders WHERE UPPER(id) = UPPER(?)')
          .bind(query)
          .first();
        if (!rawOrder) {
          return json({ error: 'Order not found in your session' }, 404);
        }

        const ownsByCustomer =
          auth.userId && rawOrder.customer_id && Number(rawOrder.customer_id) === Number(auth.userId);
        const ownsBySession =
          auth.sessionId && rawOrder.session_id && rawOrder.session_id === auth.sessionId;
        const ownsByAdmin =
          auth.isEncryptedSession && ['admin', 'provider'].includes(auth.userRole);
        const ownsByPhone =
          verifyPhone &&
          rawOrder.phone_hash &&
          rawOrder.phone_hash === (await hashLookup(verifyPhone, encKey));

        if (!ownsByCustomer && !ownsBySession && !ownsByAdmin && !ownsByPhone) {
          return json(
            { error: 'Access denied: this Order ID belongs to a different account/session.' },
            403
          );
        }

        const order = await parseOrder(rawOrder, encKey);
        const updates = (
          await env.DB.prepare('SELECT * FROM order_updates WHERE order_id = ? ORDER BY id ASC')
            .bind(order.id)
            .all()
        ).results;

        return json({ order, updates: updates || [] });
      }

      const rateMatch = pathname.match(/^\/api\/public\/orders\/([^/]+)\/rate$/);
      if (rateMatch && request.method === 'POST') {
        const orderId = decodeURIComponent(rateMatch[1]);
        const { rating, review_text } = await readBody(request);
        const o = await env.DB.prepare('SELECT customer_id, session_id FROM orders WHERE id = ?')
          .bind(orderId)
          .first();
        if (!o) return json({ error: 'Order not found' }, 404);

        const owns =
          (auth.userId && Number(o.customer_id) === Number(auth.userId)) ||
          (auth.sessionId && o.session_id === auth.sessionId);
        if (!owns) return json({ error: 'Unauthorized to rate this order' }, 403);

        await env.DB.prepare('UPDATE orders SET rating = ?, review_text = ? WHERE id = ?')
          .bind(Number(rating || 5), review_text || '', orderId)
          .run();
        return json({ success: true });
      }

      // --- Session Scoped Chat ---
      if (pathname === '/api/messages' && request.method === 'GET') {
        if (auth.isEncryptedSession && ['admin', 'provider'].includes(auth.userRole)) {
          const rows = (await env.DB.prepare('SELECT * FROM messages ORDER BY id ASC LIMIT 100').all())
            .results;
          return json(rows || []);
        }
        if (auth.sessionId) {
          const rows = (
            await env.DB.prepare('SELECT * FROM messages WHERE session_id = ? ORDER BY id ASC LIMIT 100')
              .bind(auth.sessionId)
              .all()
          ).results;
          return json(rows || []);
        }
        return json([]);
      }

      if (pathname === '/api/messages' && request.method === 'POST') {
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
        } = await readBody(request);
        if (!text || !text.trim()) return json({ error: 'Message text required' }, 400);

        const role =
          sender_role === 'provider' &&
          auth.isEncryptedSession &&
          ['admin', 'provider'].includes(auth.userRole)
            ? 'provider'
            : 'customer';
        const sid = role === 'provider' ? target_session_id || null : auth.sessionId || null;

        const insertRes = await env.DB.prepare(
          'INSERT INTO messages (order_id, session_id, customer_name, customer_phone, sender_role, text) VALUES (?, ?, ?, ?, ?, ?)'
        )
          .bind(order_id || '', sid, customer_name || 'Guest', customer_phone || '', role, text.trim())
          .run();

        const msg = await env.DB.prepare('SELECT * FROM messages WHERE id = ?')
          .bind(insertRes.meta?.last_row_id)
          .first();

        let notifications = [];
        if (role === 'provider' && notify_channel && notify_channel !== 'chat') {
          let email = (recipient_email || '').trim();
          let phone = (recipient_phone || customer_phone || '').trim();
          if (order_id) {
            const ord = await env.DB.prepare('SELECT * FROM orders WHERE UPPER(id) = UPPER(?)')
              .bind(order_id)
              .first();
            if (ord) {
              if (!phone) phone = await safeDecrypt(ord.phone, encKey, '');
              if (!email) {
                email = ord.customer_email || '';
                if (!email && ord.customer_id) {
                  const uRow = await env.DB.prepare('SELECT email FROM users WHERE id = ?')
                    .bind(ord.customer_id)
                    .first();
                  email = uRow?.email || '';
                }
              }
            }
          }
          notifications = await dispatchCustomerNotification({
            env,
            orderId: order_id || '',
            email,
            phone,
            subject: order_id ? `Message regarding Order #${order_id} — Laundry Loop` : 'Message from Laundry Loop',
            message: text.trim(),
            channel: notify_channel
          });
        }

        return json({ ...msg, notifications }, 201);
      }

      // --- Hidden Encrypted Admin Portal API ---
      const adminPrefix = `/api${env.ADMIN_SECRET_PATH || '/ll-portal-secret'}`;
      if (pathname.startsWith(`${adminPrefix}/`)) {
        const gateKey = request.headers.get('x-admin-gate') || '';
        const expectedGate = env.ADMIN_GATE_KEY || '';
        if (!expectedGate || !timingSafeEqualStr(gateKey, expectedGate)) {
          return json({ message: 'Not found' }, 404);
        }

        const subPath = pathname.slice(adminPrefix.length);

        if (subPath === '/login' && request.method === 'POST') {
          const authRl = await checkRateLimit(env, `auth:${ip}`, 15, 15 * 60 * 1000, ctx);
          if (!authRl.allowed) {
            return json({ message: 'Too many authentication attempts. Try again in 15 minutes.' }, 429);
          }

          const { email, password } = await readBody(request);
          if (!email || !password) return json({ message: 'Email and password are required' }, 400);

          const user = await env.DB.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)')
            .bind(email.trim())
            .first();
          if (!user || !(await verifyPassword(password, user.password))) {
            await logAdminAudit(env, null, 'FAILED_ADMIN_LOGIN', { email: email.trim(), ip });
            return json({ message: 'Invalid admin or provider credentials' }, 401);
          }
          if (!['admin', 'provider'].includes(user.role)) {
            return json({ message: 'Access restricted to Service Providers & Admins' }, 403);
          }

          const sid = await createActiveSession(
            env,
            user.id,
            user.role,
            { ip, email: user.email },
            12 * 60 * 60 * 1000
          );
          const token = await issueEncryptedAdminToken(env, user, sid);
          await logAdminAudit(env, user.id, 'ADMIN_LOGIN', {
            email: user.email,
            role: user.role,
            sid,
            ip
          });

          return json({
            token,
            user: { id: user.id, name: user.name, email: user.email, role: user.role },
            encryption: {
              transportToken: 'AES-256-GCM + JWT HS256',
              passwordHash: 'PBKDF2-SHA256-100k',
              sessionStore: 'Cloudflare D1 active_sessions'
            }
          });
        }

        if (subPath === '/logout' && request.method === 'POST') {
          if (!auth.userId) return json({ message: 'Authentication required' }, 401);
          if (auth.sessionId) {
            await env.DB.prepare('DELETE FROM active_sessions WHERE session_id = ?')
              .bind(auth.sessionId)
              .run();
          }
          await logAdminAudit(env, auth.userId, 'ADMIN_LOGOUT', { sid: auth.sessionId });
          return json({ success: true });
        }

        // All remaining admin routes require active encrypted admin/provider session
        if (!auth.userId || auth.authError) {
          return json({ message: auth.authError || 'Authentication required' }, 401);
        }
        if (!auth.isEncryptedSession || !['admin', 'provider'].includes(auth.userRole)) {
          return json({ message: 'Encrypted Service Provider/Admin session required' }, 403);
        }

        if (subPath === '/me' && request.method === 'GET') {
          return json({
            user: { id: auth.userId, name: auth.userName, email: auth.userEmail, role: auth.userRole },
            encrypted: true,
            session_id: auth.sessionId,
            cipher: 'AES-256-GCM'
          });
        }

        if (subPath === '/stats' && request.method === 'GET') {
          const orders = (await env.DB.prepare('SELECT * FROM orders ORDER BY created_at DESC').all())
            .results || [];
          const subs = (
            await env.DB.prepare("SELECT id FROM subscriptions WHERE status = 'Active'").all()
          ).results || [];
          const providersCount = await env.DB.prepare('SELECT COUNT(*) as count FROM providers').first();
          const sessionsCount = await env.DB.prepare(
            'SELECT COUNT(*) as count FROM active_sessions WHERE expires_at > ?'
          )
            .bind(Date.now())
            .first();

          let revenue = 0;
          let ongoing = 0;
          let completed = 0;
          const byDay = {};

          for (const o of orders) {
            if (o.payment_status === 'Paid') revenue += Number(o.total_amount || 0);
            if (o.status === 'Delivered') completed++;
            else if (o.status !== 'Rejected') ongoing++;

            const day = (o.created_at || '').split(' ')[0] || new Date().toISOString().split('T')[0];
            byDay[day] = (byDay[day] || 0) + 1;
          }

          const chart_data = Object.keys(byDay)
            .map((date) => ({ date, orders: byDay[date] }))
            .sort((a, b) => new Date(a.date) - new Date(b.date))
            .slice(-7);

          return json({
            revenue,
            ongoing,
            completed,
            total_orders: orders.length,
            active_subscriptions: subs.length,
            active_sessions: sessionsCount?.count || 0,
            providers_count: providersCount?.count || 0,
            chart_data
          });
        }

        if (subPath === '/orders' && request.method === 'GET') {
          const rows = (await env.DB.prepare('SELECT * FROM orders ORDER BY created_at DESC').all())
            .results || [];
          return json(await Promise.all(rows.map((r) => parseOrder(r, encKey))));
        }

        const adminOrderMatch = subPath.match(/^\/orders\/([^/]+)$/);
        if (adminOrderMatch && request.method === 'PUT') {
          const orderId = decodeURIComponent(adminOrderMatch[1]);
          const { status, payment_status, note } = await readBody(request);
          const allowed = [...TRACKING_STAGES, 'Rejected'];

          const current = await env.DB.prepare('SELECT * FROM orders WHERE id = ?')
            .bind(orderId)
            .first();
          if (!current) return json({ error: 'Order not found' }, 404);

          if (status && !allowed.includes(status)) {
            return json({ error: `Invalid status. Allowed: ${allowed.join(', ')}` }, 400);
          }

          const nextStatus = status || current.status;
          const nextPayment = payment_status || current.payment_status;

          await env.DB.prepare('UPDATE orders SET status = ?, payment_status = ? WHERE id = ?')
            .bind(nextStatus, nextPayment, orderId)
            .run();

          if (status && status !== current.status) {
            await env.DB.prepare('INSERT INTO order_updates (order_id, status, note) VALUES (?, ?, ?)')
              .bind(orderId, status, note || `Updated to ${status} by ${auth.userName || 'Service Provider'}`)
              .run();
          }

          await logAdminAudit(env, auth.userId, 'ORDER_UPDATED', {
            orderId,
            status: nextStatus,
            payment_status: nextPayment
          });

          if (status && status !== current.status) {
            let targetEmail = current.customer_email || '';
            if (!targetEmail && current.customer_id) {
              const uRow = await env.DB.prepare('SELECT email FROM users WHERE id = ?')
                .bind(current.customer_id)
                .first();
              targetEmail = uRow?.email || '';
            }
            const targetPhone = await safeDecrypt(current.phone, encKey, '');
            const notifPromise = dispatchCustomerNotification({
              env,
              orderId,
              email: targetEmail,
              phone: targetPhone,
              subject: `Order #${orderId} update: ${nextStatus}`,
              message: `Hi ${current.customer_name}, your Laundry Loop order #${orderId} status is now: ${nextStatus}.${note ? ' Note: ' + note : ''}`
            });
            if (ctx?.waitUntil) ctx.waitUntil(notifPromise);
          }

          return json({ success: true, status: nextStatus, payment_status: nextPayment });
        }

        const adminProvUpdateMatch = subPath.match(/^\/providers\/(\d+)$/);
        if (adminProvUpdateMatch && request.method === 'PUT') {
          const provId = Number(adminProvUpdateMatch[1]);
          const { name, area, distance_km, price_per_kg, badge_text, categories, pricing } = await readBody(request);
          await env.DB.prepare(
            `UPDATE providers
             SET name = COALESCE(?, name),
                 area = COALESCE(?, area),
                 distance_km = COALESCE(?, distance_km),
                 price_per_kg = COALESCE(?, price_per_kg),
                 badge_text = COALESCE(?, badge_text),
                 categories_json = COALESCE(?, categories_json),
                 pricing_json = COALESCE(?, pricing_json)
             WHERE id = ?`
          )
            .bind(
              name ? name.trim() : null,
              area ? area.trim() : null,
              distance_km !== undefined && distance_km !== '' ? Number(distance_km) : null,
              price_per_kg !== undefined && price_per_kg !== '' ? Number(price_per_kg) : null,
              badge_text !== undefined ? badge_text : null,
              Array.isArray(categories) ? JSON.stringify(categories) : null,
              Array.isArray(pricing) ? JSON.stringify(pricing) : null,
              provId
            )
            .run();
          await logAdminAudit(env, auth.userId, 'PROVIDER_UPDATED', { providerId: provId });
          return json({ success: true });
        }

        if (subPath === '/notifications' && request.method === 'GET') {
          const logs = (
            await env.DB.prepare('SELECT * FROM notification_logs ORDER BY id DESC LIMIT 60').all()
          ).results || [];
          return json(logs);
        }

        // --- Inventory Management ---
        if (subPath === '/inventory' && request.method === 'GET') {
          const rows = (await env.DB.prepare('SELECT * FROM inventory_items ORDER BY id DESC').all()).results || [];
          return json(rows);
        }

        if (subPath === '/inventory' && request.method === 'POST') {
          const { name, category, quantity, unit, min_stock, cost_per_unit, supplier } = await readBody(request);
          if (!name || !String(name).trim()) {
            return json({ message: 'Item name is required' }, 400);
          }
          const res = await env.DB.prepare(
            `INSERT INTO inventory_items (name, category, quantity, unit, min_stock, cost_per_unit, supplier)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          )
            .bind(
              String(name).trim(),
              (category || 'Detergent & Wash').trim(),
              Math.max(0, Number(quantity || 0)),
              (unit || 'Liters').trim(),
              Math.max(0, Number(min_stock ?? 10)),
              Math.max(0, Number(cost_per_unit || 0)),
              (supplier || '').trim()
            )
            .run();
          const newId = res.meta?.last_row_id;
          await logAdminAudit(env, auth.userId, 'INVENTORY_CREATED', { id: newId, name });
          const created = await env.DB.prepare('SELECT * FROM inventory_items WHERE id = ?').bind(newId).first();
          return json(created, 201);
        }

        const invMatch = subPath.match(/^\/inventory\/(\d+)$/);
        if (invMatch && request.method === 'PUT') {
          const itemId = Number(invMatch[1]);
          const current = await env.DB.prepare('SELECT * FROM inventory_items WHERE id = ?').bind(itemId).first();
          if (!current) return json({ message: 'Inventory item not found' }, 404);

          const { name, category, quantity, delta, unit, min_stock, cost_per_unit, supplier } = await readBody(request);
          let nextQty = current.quantity;
          if (delta !== undefined && delta !== '') {
            nextQty = Math.max(0, Number(current.quantity) + Number(delta));
          } else if (quantity !== undefined && quantity !== '') {
            nextQty = Math.max(0, Number(quantity));
          }

          await env.DB.prepare(
            `UPDATE inventory_items
             SET name = ?, category = ?, quantity = ?, unit = ?, min_stock = ?, cost_per_unit = ?, supplier = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`
          )
            .bind(
              name ? String(name).trim() : current.name,
              category ? String(category).trim() : current.category,
              nextQty,
              unit ? String(unit).trim() : current.unit,
              min_stock !== undefined && min_stock !== '' ? Math.max(0, Number(min_stock)) : current.min_stock,
              cost_per_unit !== undefined && cost_per_unit !== '' ? Math.max(0, Number(cost_per_unit)) : current.cost_per_unit,
              supplier !== undefined ? String(supplier).trim() : current.supplier,
              itemId
            )
            .run();
          await logAdminAudit(env, auth.userId, 'INVENTORY_UPDATED', { id: itemId, quantity: nextQty });
          const updated = await env.DB.prepare('SELECT * FROM inventory_items WHERE id = ?').bind(itemId).first();
          return json(updated);
        }

        // --- Machinery Management ---
        if (subPath === '/machines' && request.method === 'GET') {
          const rows = (await env.DB.prepare('SELECT * FROM machines ORDER BY id ASC').all()).results || [];
          return json(rows);
        }

        if (subPath === '/machines' && request.method === 'POST') {
          const { name, machine_code, type, capacity_kg, status, assigned_order_id, last_serviced, notes } =
            await readBody(request);
          if (!name || !String(name).trim()) {
            return json({ message: 'Machine name is required' }, 400);
          }
          const allowedStatuses = ['Running', 'Available', 'Maintenance', 'Offline'];
          const safeStatus = allowedStatuses.includes(status) ? status : 'Available';
          const code = (machine_code || `MC-${Math.floor(100 + Math.random() * 900)}`).trim().toUpperCase();
          const res = await env.DB.prepare(
            `INSERT INTO machines (name, machine_code, type, capacity_kg, status, assigned_order_id, last_serviced, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          )
            .bind(
              String(name).trim(),
              code,
              (type || 'Washer').trim(),
              Math.max(1, Number(capacity_kg || 15)),
              safeStatus,
              (assigned_order_id || '').trim(),
              (last_serviced || '').trim(),
              (notes || '').trim()
            )
            .run();
          const newId = res.meta?.last_row_id;
          await logAdminAudit(env, auth.userId, 'MACHINE_CREATED', { id: newId, name, code });
          const created = await env.DB.prepare('SELECT * FROM machines WHERE id = ?').bind(newId).first();
          return json(created, 201);
        }

        const machineMatch = subPath.match(/^\/machines\/(\d+)$/);
        if (machineMatch && request.method === 'PUT') {
          const machineId = Number(machineMatch[1]);
          const current = await env.DB.prepare('SELECT * FROM machines WHERE id = ?').bind(machineId).first();
          if (!current) return json({ message: 'Machine not found' }, 404);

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
          } = await readBody(request);
          const allowedStatuses = ['Running', 'Available', 'Maintenance', 'Offline'];
          if (status && !allowedStatuses.includes(status)) {
            return json({ message: `Status must be one of: ${allowedStatuses.join(', ')}` }, 400);
          }

          const nextCycles = increment_cycle
            ? Number(current.cycles_completed || 0) + 1
            : cycles_completed !== undefined && cycles_completed !== ''
              ? Math.max(0, Number(cycles_completed))
              : current.cycles_completed;

          await env.DB.prepare(
            `UPDATE machines
             SET name = ?, machine_code = ?, type = ?, capacity_kg = ?, status = ?, assigned_order_id = ?, cycles_completed = ?, last_serviced = ?, notes = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`
          )
            .bind(
              name ? String(name).trim() : current.name,
              machine_code ? String(machine_code).trim().toUpperCase() : current.machine_code,
              type ? String(type).trim() : current.type,
              capacity_kg !== undefined && capacity_kg !== '' ? Math.max(1, Number(capacity_kg)) : current.capacity_kg,
              status || current.status,
              assigned_order_id !== undefined ? String(assigned_order_id).trim() : current.assigned_order_id,
              nextCycles,
              last_serviced !== undefined ? String(last_serviced).trim() : current.last_serviced,
              notes !== undefined ? String(notes).trim() : current.notes,
              machineId
            )
            .run();
          await logAdminAudit(env, auth.userId, 'MACHINE_UPDATED', { id: machineId, status: status || current.status });
          const updated = await env.DB.prepare('SELECT * FROM machines WHERE id = ?').bind(machineId).first();
          return json(updated);
        }
        // Strict Admin-Only Operations
        if (auth.userRole !== 'admin') {
          return json({ message: 'Forbidden: Admin access required' }, 403);
        }

        if (invMatch && request.method === 'DELETE') {
          const itemId = Number(invMatch[1]);
          await env.DB.prepare('DELETE FROM inventory_items WHERE id = ?').bind(itemId).run();
          await logAdminAudit(env, auth.userId, 'INVENTORY_DELETED', { id: itemId });
          return json({ success: true });
        }

        if (machineMatch && request.method === 'DELETE') {
          const machineId = Number(machineMatch[1]);
          await env.DB.prepare('DELETE FROM machines WHERE id = ?').bind(machineId).run();
          await logAdminAudit(env, auth.userId, 'MACHINE_DELETED', { id: machineId });
          return json({ success: true });
        }

        if (adminOrderMatch && request.method === 'DELETE') {
          const orderId = decodeURIComponent(adminOrderMatch[1]);
          await env.DB.batch([
            env.DB.prepare('DELETE FROM order_updates WHERE order_id = ?').bind(orderId),
            env.DB.prepare('DELETE FROM orders WHERE id = ?').bind(orderId)
          ]);
          await logAdminAudit(env, auth.userId, 'ORDER_DELETED', { orderId });
          return json({ success: true });
        }

        if (subPath === '/providers' && request.method === 'POST') {
          const { name, area, distance_km, price_per_kg, badge_text, categories, pricing } =
            await readBody(request);
          if (!name || !area) return json({ message: 'Name and area are required' }, 400);

          const res = await env.DB.prepare(
            'INSERT INTO providers (name, area, distance_km, price_per_kg, badge_text, categories_json, pricing_json) VALUES (?, ?, ?, ?, ?, ?, ?)'
          )
            .bind(
              name.trim(),
              area.trim(),
              Number(distance_km || 2.5),
              Number(price_per_kg || 49),
              badge_text || 'Free pickup & deliver',
              JSON.stringify(categories || ['Laundry', 'Dry Clean', 'Ironing']),
              JSON.stringify(
                pricing || [
                  { item_key: 'shirts', name: 'Shirts', service: 'Wash & Iron', price: 30 },
                  { item_key: 'pants', name: 'Pants', service: 'Wash & Iron', price: 40 },
                  { item_key: 'dresses', name: 'Dresses', service: 'Dry clean', price: 60 },
                  { item_key: 'jeans', name: 'Jeans', service: 'Wash & Iron', price: 70 }
                ]
              )
            )
            .run();
          const newId = res.meta?.last_row_id;
          await logAdminAudit(env, auth.userId, 'PROVIDER_CREATED', { id: newId, name });
          return json({ success: true, id: newId }, 201);
        }

        if (subPath === '/users' && request.method === 'GET') {
          const users = (
            await env.DB.prepare(
              'SELECT id, name, email, phone, role, wallet_balance, subscription_plan, created_at FROM users ORDER BY created_at DESC'
            ).all()
          ).results || [];
          return json(
            await Promise.all(
              users.map(async (u) => ({ ...u, phone: await safeDecrypt(u.phone, encKey, '') }))
            )
          );
        }

        if (subPath === '/users' && request.method === 'POST') {
          const { name, email, phone, password, role } = await readBody(request);
          if (!name || !email || !password) {
            return json({ message: 'Name, email, and password are required' }, 400);
          }
          if (role && !['admin', 'provider'].includes(role)) {
            return json({ message: 'Staff creation only supports Admin or Service Provider roles' }, 400);
          }
          const targetRole = role === 'admin' ? 'admin' : 'provider';
          const hashed = await hashPassword(password);
          const cleanPhone = (phone || '').trim();
          const res = await env.DB.prepare(
            'INSERT INTO users (name, email, phone, phone_hash, password, role) VALUES (?, ?, ?, ?, ?, ?)'
          )
            .bind(
              name.trim(),
              email.trim().toLowerCase(),
              cleanPhone ? await encryptData(cleanPhone, encKey) : '',
              cleanPhone ? await hashLookup(cleanPhone, encKey) : null,
              hashed,
              targetRole
            )
            .run();
          const newId = res.meta?.last_row_id;
          await logAdminAudit(env, auth.userId, 'USER_CREATED', {
            userId: newId,
            email,
            role: targetRole
          });
          return json({ success: true, id: newId }, 201);
        }

        const adminUserDeleteMatch = subPath.match(/^\/users\/(\d+)$/);
        if (adminUserDeleteMatch && request.method === 'DELETE') {
          const targetId = adminUserDeleteMatch[1];
          if (String(targetId) === String(auth.userId)) {
            return json({ message: 'Cannot delete active admin account' }, 400);
          }
          await env.DB.batch([
            env.DB.prepare('DELETE FROM active_sessions WHERE user_id = ?').bind(Number(targetId)),
            env.DB.prepare('DELETE FROM users WHERE id = ?').bind(Number(targetId))
          ]);
          await logAdminAudit(env, auth.userId, 'USER_DELETED', { targetUserId: targetId });
          return json({ success: true });
        }

        if (subPath === '/audit-logs' && request.method === 'GET') {
          const logs = (
            await env.DB.prepare(
              `SELECT a.id, a.admin_id, u.name as admin_name, a.action, a.encrypted_payload, a.created_at
               FROM admin_audit_logs a
               LEFT JOIN users u ON a.admin_id = u.id
               ORDER BY a.id DESC LIMIT 60`
            ).all()
          ).results || [];
          return json(
            await Promise.all(
              logs.map(async (row) => ({
                id: row.id,
                admin_id: row.admin_id,
                admin_name: row.admin_name || 'System',
                action: row.action,
                details: await safeDecrypt(row.encrypted_payload, encKey, { error: 'Decryption key mismatch' }),
                created_at: row.created_at
              }))
            )
          );
        }

        return json({ message: 'Not found' }, 404);
      }

      return json({ message: 'Not found' }, 404);
    } catch (err) {
      console.error(
        JSON.stringify({
          event: 'worker_error',
          path: pathname,
          method: request.method,
          error: err.message,
          durationMs: Date.now() - startTime
        })
      );
      return json({ error: 'Internal server error', message: err.message }, 500);
    }
  }
};
