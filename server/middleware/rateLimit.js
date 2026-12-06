function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 20 } = {}) {
  const hits = new Map();

  return function rateLimit(req, res, next) {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    const recent = (hits.get(ip) || []).filter((ts) => now - ts < windowMs);

    if (recent.length >= max) {
      return res.status(429).json({
        ok: false,
        error: 'Too many submissions. Please wait a few minutes or contact us on WhatsApp at +91 80750 95470.',
      });
    }

    recent.push(now);
    hits.set(ip, recent);
    return next();
  };
}

module.exports = { createRateLimiter };
