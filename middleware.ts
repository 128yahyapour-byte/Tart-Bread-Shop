import { NextResponse, type NextRequest } from "next/server";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function middleware(request: NextRequest) {
  if (!request.nextUrl.pathname.startsWith("/api/") || !MUTATING_METHODS.has(request.method)) {
    return NextResponse.next();
  }

  const originHeader = request.headers.get("origin") || request.headers.get("referer");
  const expectedHost = (request.headers.get("host") || "").trim().toLowerCase();
  const fetchSite = request.headers.get("sec-fetch-site");
  if (!originHeader) {
    if (fetchSite === "same-origin" || fetchSite === "none") return NextResponse.next();
    return NextResponse.json({ ok: false, message: "درخواست از مبدأ معتبر پذیرفته می‌شود." }, { status: 403 });
  }

  try {
    const origin = new URL(originHeader);
    const validHost = origin.host.toLowerCase() === expectedHost;
    const validProtocol = process.env.NODE_ENV !== "production" || origin.protocol === "https:";
    if (validHost && validProtocol) return NextResponse.next();
  } catch {
    // Malformed Origin/Referer values fail closed.
  }

  return NextResponse.json({ ok: false, message: "درخواست از مبدأ معتبر پذیرفته می‌شود." }, { status: 403 });
}

export const config = { matcher: ["/api/:path*"] };
