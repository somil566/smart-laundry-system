const createRateLimiter = ({ windowMs, max, message, keyGenerator }) => {
    const store = new Map();

    // Periodic cleanup every 5 minutes
    const timer = setInterval(() => {
        const now = Date.now();
        for (const [k, v] of store.entries()) {
            if (now - v.start >= windowMs) store.delete(k);
        }
    }, Math.min(windowMs, 300000));
    if (timer.unref) timer.unref();

    return (req, res, next) => {
        const now = Date.now();
        const key = keyGenerator ? keyGenerator(req) : (req.ip || 'unknown');
        let entry = store.get(key);

        if (!entry || now - entry.start >= windowMs) {
            entry = { count: 1, start: now };
            store.set(key, entry);
        } else {
            entry.count += 1;
        }

        const remaining = Math.max(0, max - entry.count);
        res.setHeader('X-RateLimit-Limit', String(max));
        res.setHeader('X-RateLimit-Remaining', String(remaining));

        if (entry.count > max) {
            const retrySecs = Math.ceil((entry.start + windowMs - now) / 1000);
            res.setHeader('Retry-After', String(Math.max(1, retrySecs)));
            return res.status(429).json({
                message: message || 'Too many requests. Please slow down and try again later.'
            });
        }

        next();
    };
};

const globalRateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 120,
    message: 'Rate limit exceeded. Please wait a minute before retrying.'
});

const trackingRateLimiter = createRateLimiter({
    windowMs: 5 * 60 * 1000,
    max: 15,
    message: 'Too many order lookup attempts. Please wait 5 minutes.'
});

const authRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 10,
    keyGenerator: (req) => `${req.ip || 'unknown'}:${(req.body?.email || req.body?.identifier || '').toLowerCase()}`,
    message: 'Too many authentication attempts. Locked for 15 minutes.'
});

module.exports = {
    createRateLimiter,
    globalRateLimiter,
    trackingRateLimiter,
    authRateLimiter
};
