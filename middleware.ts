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

const ADMIN_PUBLIC_PAGES = new Set(["/admin/login", "/admin/forgot-password", "/admin/no-access"]);

/**
 * مشتری یا مدیر واردنشده پیش از رندر صفحه به ورود هدایت می‌شود؛ این کار از
 * ریدایرکت داخل مرزهای Suspense (که در مرورگر خطای React #419 می‌دهد) جلوگیری می‌کند.
 */
function authRedirect(request: NextRequest): NextResponse | null {
  const pathname = request.nextUrl.pathname;
  const canonical = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const isAdminPage = canonical === "/admin" || canonical.startsWith("/admin/");
  if (isAdminPage && !ADMIN_PUBLIC_PAGES.has(canonical) && !request.cookies.get("tart_admin_session")?.value) {
    const url = request.nextUrl.clone();
    const next = `${pathname}${request.nextUrl.search}`;
    url.pathname = "/admin/login";
    url.search = `?next=${encodeURIComponent(next)}`;
    return NextResponse.redirect(url);
  }
  const isAccountPage = pathname === "/account" || pathname.startsWith("/account/");
  if (isAccountPage && !request.cookies.get("tart_customer_session")?.value) {
    const url = request.nextUrl.clone();
    const next = `${pathname}${request.nextUrl.search}`;
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(next)}`;
    return NextResponse.redirect(url);
  }
  return null;
}

export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (!pathname.startsWith("/api/") || !MUTATING_METHODS.has(request.method)) {
    const redirect = authRedirect(request);
    if (redirect) return redirect;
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

export const config = { matcher: ["/api/:path*", "/admin", "/admin/:path*", "/account", "/account/:path*"] };
