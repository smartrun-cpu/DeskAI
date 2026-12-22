import { NextRequest, NextResponse } from "next/server";

const COOKIE_NAME = "deskai_session";
const encoder = new TextEncoder();

async function verifyToken(token: string, secret: string): Promise<boolean> {
  try {
    const [payload, signature] = token.split(".");
    if (!payload || !signature) return false;
    const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    const bytes = Uint8Array.from(atob(signature.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    const valid = await crypto.subtle.verify("HMAC", key, bytes, encoder.encode(payload));
    if (!valid) return false;
    const data = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    return typeof data.exp === "number" && data.exp > Date.now();
  } catch { return false; }
}

export async function middleware(request: NextRequest) {
  const password = process.env.DESKAI_ACCESS_PASSWORD;
  const secret = process.env.DESKAI_AUTH_SECRET;
  const configured = Boolean(password && password.length >= 12 && secret && secret.length >= 32);
  const path = request.nextUrl.pathname;
  const isLogin = path === "/login";
  const isAuthApi = path.startsWith("/api/auth/");
  if (!configured) {
    if (isLogin) return NextResponse.next();
    if (isAuthApi) return NextResponse.json({ error: "DeskAI authentication is not configured." }, { status: 503 });
    return NextResponse.redirect(new URL("/login?setup=1", request.url));
  }
  if (isAuthApi) return NextResponse.next();
  const token = request.cookies.get(COOKIE_NAME)?.value;
  const authenticated = token ? await verifyToken(token, secret!) : false;
  if (isLogin && authenticated) return NextResponse.redirect(new URL("/", request.url));
  if (!isLogin && !authenticated) return NextResponse.redirect(new URL("/login", request.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"]
};
