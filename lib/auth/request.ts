/** استخراج IP و User-Agent برای سشن و Audit Log */
export function requestMeta(request: Request): { ip: string | null; userAgent: string | null } {
  const forwarded = request.headers.get("x-forwarded-for");
  return {
    ip: forwarded ? forwarded.split(",")[0].trim() : (request.headers.get("x-real-ip") ?? null),
    userAgent: request.headers.get("user-agent")
  };
}
