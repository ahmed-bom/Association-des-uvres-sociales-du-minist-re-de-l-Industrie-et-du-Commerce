const buckets = new Map();

export function rateLimit({ windowMs, max }) {
  return async (c, next) => {
    const forwarded = c.req.header('x-forwarded-for');
    const ip = (forwarded ? forwarded.split(',')[0] : '').trim() || c.req.header('x-real-ip') || 'local';
    const now = Date.now();
    let bucket = buckets.get(ip);
    if (!bucket || now > bucket.resetAt) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(ip, bucket);
    }
    bucket.count += 1;
    if (bucket.count > max) {
      return c.json(
        { error: { code: 'rate_limited', message: 'Trop de tentatives. Veuillez réessayer dans quelques minutes.' } },
        429
      );
    }
    await next();
  };
}