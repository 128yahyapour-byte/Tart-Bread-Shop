type RateWindow = { count: number; resetAt: number };

const windows = new Map<string, RateWindow>();
const MAX_WINDOWS = 20_000;

/** Process-local limiter for single-instance deployments; shared limits need a shared store. */
export function checkRateLimit(
  request: Request,
  scope: string,
  limit: number,
  windowMs: number,
  subject = ""
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = request.headers.get("x-real-ip")?.trim() || forwarded || "unknown";
  const key = `${scope}:${ip}:${subject}`;
  const current = windows.get(key);

  if (!current || current.resetAt <= now) {
    if (windows.size >= MAX_WINDOWS) {
      for (const [entry, value] of windows) {
        if (value.resetAt <= now) windows.delete(entry);
      }
      if (windows.size >= MAX_WINDOWS) {
        return { allowed: false, retryAfterSeconds: 60 };
      }
    }
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (current.count >= limit) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) };
  }
  current.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}
