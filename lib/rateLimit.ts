const WINDOW_MS = 15 * 60 * 1000; // 15 menit
const MAX_ACCOUNT_FAILURES = 5;
const MAX_IP_FAILURES = 30;
const MAX_BUCKETS = 5000;

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const globalForRateLimit = globalThis as unknown as {
  __ggfLoginRateLimitMap?: Map<string, RateLimitBucket>;
};

const buckets =
  globalForRateLimit.__ggfLoginRateLimitMap ??
  (globalForRateLimit.__ggfLoginRateLimitMap = new Map<string, RateLimitBucket>());

function pruneExpiredBuckets(now: number) {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, bucket] of buckets.entries()) {
    if (bucket.resetAt <= now) {
      buckets.delete(key);
    }
  }
}

function getActiveBucket(key: string, now: number): RateLimitBucket | null {
  const bucket = buckets.get(key);
  if (!bucket) return null;
  if (bucket.resetAt <= now) {
    buckets.delete(key);
    return null;
  }
  return bucket;
}

function incrementBucket(key: string, now: number) {
  const existing = getActiveBucket(key, now);
  if (existing) {
    existing.count += 1;
    return;
  }
  pruneExpiredBuckets(now);
  buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
}

export function extractClientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) {
    const first = fwd.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'unknown';
}

export function checkLoginRateLimit(
  ip: string,
  identifier: string
): { allowed: boolean; retryAfterSeconds?: number; message?: string } {
  const now = Date.now();
  const cleanId = identifier.trim().toLowerCase();
  const acctBucket = getActiveBucket(`acct:${ip}:${cleanId}`, now);
  const ipBucket = getActiveBucket(`ip:${ip}`, now);

  if (acctBucket && acctBucket.count >= MAX_ACCOUNT_FAILURES) {
    const retryAfterSeconds = Math.max(1, Math.ceil((acctBucket.resetAt - now) / 1000));
    const mins = Math.max(1, Math.ceil(retryAfterSeconds / 60));
    return {
      allowed: false,
      retryAfterSeconds,
      message: `Terlalu banyak percobaan login gagal. Silakan coba lagi dalam ${mins} menit.`,
    };
  }

  if (ipBucket && ipBucket.count >= MAX_IP_FAILURES) {
    const retryAfterSeconds = Math.max(1, Math.ceil((ipBucket.resetAt - now) / 1000));
    const mins = Math.max(1, Math.ceil(retryAfterSeconds / 60));
    return {
      allowed: false,
      retryAfterSeconds,
      message: `Terlalu banyak percobaan login gagal dari jaringan Anda. Silakan coba lagi dalam ${mins} menit.`,
    };
  }

  return { allowed: true };
}

export function recordLoginFailure(ip: string, identifier: string) {
  const now = Date.now();
  const cleanId = identifier.trim().toLowerCase();
  incrementBucket(`acct:${ip}:${cleanId}`, now);
  incrementBucket(`ip:${ip}`, now);
}

export function clearLoginFailures(ip: string, identifier: string) {
  const cleanId = identifier.trim().toLowerCase();
  buckets.delete(`acct:${ip}:${cleanId}`);
}
