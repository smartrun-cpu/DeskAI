import { NextRequest, NextResponse } from "next/server";

const COOKIE_NAME = "deskai_session";
const encoder = new TextEncoder();

function base64url(bytes: Uint8Array) {
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/=/g, "").replace(/\\+/g, "-").replace(/\\//g, "_");
}

export async function POST(request: NextRequest) {
  const password = process.env.DESKAI_ACCESS_PASSWORD;
  const secret = process.env.DESKAI_AUTH_SECRET;
  if (!password || password.length < 12 || !secret || secret.length < 32) {
    return NextResponse.json({ error: "Администратору нужно настроить DESKAI_ACCESS_PASSWORD и DESKAI_AUTH_SECRET." }, { status: 503 });
  }
  let body: { password?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Некорректный запрос." }, { status: 400 }); }
  const supplied = typeof body.password === "string" ? body.password : "";
  const [expectedHash, suppliedHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(password)),
    crypto.subtle.digest("SHA-256", encoder.encode(supplied))
  ]);
  const a = new Uint8Array(expectedHash), b = new Uint8Array(suppliedHash);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  if (diff !== 0) return NextResponse.json({ error: "Неверный пароль." }, { status: 401 });

  const payload = base64url(encoder.encode(JSON.stringify({ exp: Date.now() + 7 * 24 * 60 * 60 * 1000 })));
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = base64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(payload))));
  const response = NextResponse.json({ ok: true });
  response.cookies.set(COOKIE_NAME, payload + "." + signature, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict",
    path: "/", maxAge: 7 * 24 * 60 * 60
  });
  return response;
}
