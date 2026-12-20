import { NextResponse, type NextRequest } from "next/server";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function isAdminPath(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/") || pathname.startsWith("/api/admin/");
}

function pass(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (!isAdminPath(pathname)) return NextResponse.next();
  const headers = new Headers(request.headers);
  headers.set("x-tart-admin-path", pathname);
  headers.set("x-tart-admin-method", request.method);
  return NextResponse.next({ request: { headers } });
}

export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (!pathname.startsWith("/api/") || !MUTATING_METHODS.has(request.method)) {
    return pass(request);
  }

  const originHeader = request.headers.get("origin") || request.headers.get("referer");
  const expectedHost = (request.headers.get("x-forwarded-host") || request.headers.get("host") || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  const fetchSite = request.headers.get("sec-fetch-site");
  if (!originHeader) {
    if (fetchSite === "same-origin" || fetchSite === "none") return pass(request);
    return NextResponse.json({ ok: false, message: "درخواست از مبدأ معتبر پذیرفته می‌شود." }, { status: 403 });
  }

  try {
    const origin = new URL(originHeader);
    const validHost = origin.host.toLowerCase() === expectedHost;
    const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0].trim();
    const isHttps = origin.protocol === "https:" || forwardedProto === "https";
    const validProtocol = process.env.NODE_ENV !== "production" || isHttps;
    if (validHost && validProtocol) return pass(request);
  } catch {
    // Malformed Origin/Referer values fail closed.
  }

  return NextResponse.json({ ok: false, message: "درخواست از مبدأ معتبر پذیرفته می‌شود." }, { status: 403 });
}

export const config = { matcher: ["/api/:path*", "/admin", "/admin/:path*"] };
