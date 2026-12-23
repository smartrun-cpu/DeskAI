import { NextRequest, NextResponse } from "next/server";
import { supabaseRequest } from "@/lib/server-data";

const COOKIE_NAME = "deskai_session";
const encoder = new TextEncoder();

function base64url(bytes: Uint8Array) {
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

async function getClientHash(request: NextRequest, secret: string) {
  const forwarded = request.headers.get("x-forwarded-for") || "";
  const ip = forwarded.split(",")[0].trim() || request.headers.get("x-real-ip") || "unknown";
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(secret + ":" + ip));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function rateLimit(request: NextRequest, secret: string) {
  const ipHash = await getClientHash(request, secret);
  const allowed = await supabaseRequest<boolean>("rpc/check_login_rate_limit", {
    method: "POST",
    body: JSON.stringify({ p_ip_hash: ipHash })
  });
  return { allowed, ipHash };
}

export async function POST(request: NextRequest) {
  const password = process.env.DESKAI_ACCESS_PASSWORD;
  const secret = process.env.DESKAI_AUTH_SECRET;
  if (!password || password.length < 12 || !secret || secret.length < 32) {
    return NextResponse.json({ error: "Администратору нужно настроить DESKAI_ACCESS_PASSWORD и DESKAI_AUTH_SECRET." }, { status: 503 });
  }

  let limit: { allowed: boolean; ipHash: string };
  try {
    limit = await rateLimit(request, secret);
  } catch {
    return NextResponse.json({ error: "Сервис ограничения попыток входа временно недоступен." }, { status: 503 });
  }
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Слишком много неудачных попыток. Повтори вход через 15 минут." },
      { status: 429, headers: { "Retry-After": "900" } }
    );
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

  if (diff !== 0) {
    try {
      await supabaseRequest<null>("rpc/record_login_attempt", {
        method: "POST",
        body: JSON.stringify({ p_ip_hash: limit.ipHash })
      });
    } catch {
      return NextResponse.json({ error: "Не удалось сохранить попытку входа. Попробуй позже." }, { status: 503 });
    }
    return NextResponse.json({ error: "Неверный пароль." }, { status: 401 });
  }

  try {
    await supabaseRequest<null>("rpc/clear_login_attempts", {
      method: "POST",
      body: JSON.stringify({ p_ip_hash: limit.ipHash })
    });
  } catch {
    return NextResponse.json({ error: "Не удалось проверить состояние защиты входа." }, { status: 503 });
  }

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
