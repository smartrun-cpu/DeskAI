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
  const ip = request.headers.get("x-real-ip") || forwarded.split(",")[0].trim() || "unknown";
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(secret + ":" + ip));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function finishAttempt(ipHash: string, success: boolean) {
  await supabaseRequest<null>("rpc/finish_login_attempt", {
    method: "POST",
    body: JSON.stringify({ p_ip_hash: ipHash, p_success: success })
  });
}

export async function POST(request: NextRequest) {
  const password = process.env.DESKAI_ACCESS_PASSWORD;
  const secret = process.env.DESKAI_AUTH_SECRET;
  if (!password || password.length < 12 || !secret || secret.length < 32) {
    return NextResponse.json({ error: "Администратору нужно настроить DESKAI_ACCESS_PASSWORD и DESKAI_AUTH_SECRET." }, { status: 503 });
  }

  const ipHash = await getClientHash(request, secret);
  let allowed = false;
  try {
    allowed = await supabaseRequest<boolean>("rpc/begin_login_attempt", {
      method: "POST",
      body: JSON.stringify({ p_ip_hash: ipHash })
    });
  } catch {
    return NextResponse.json({ error: "Сервис ограничения попыток входа временно недоступен." }, { status: 503 });
  }
  if (!allowed) {
    return NextResponse.json({ error: "Слишком много попыток входа. Повтори через 15 минут." }, {
      status: 429, headers: { "Retry-After": "900" }
    });
  }

  let body: { password?: string };
  try { body = await request.json(); } catch {
    try { await finishAttempt(ipHash, false); } catch {}
    return NextResponse.json({ error: "Некорректный запрос." }, { status: 400 });
  }
  const supplied = typeof body.password === "string" ? body.password : "";
  const [expectedHash, suppliedHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(password)),
    crypto.subtle.digest("SHA-256", encoder.encode(supplied))
  ]);
  const a = new Uint8Array(expectedHash), b = new Uint8Array(suppliedHash);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];

  try {
    await finishAttempt(ipHash, diff === 0);
  } catch {
    return NextResponse.json({ error: "Не удалось обновить состояние защиты входа." }, { status: 503 });
  }
  if (diff !== 0) return NextResponse.json({ error: "Неверный пароль." }, { status: 401 });

  let sessionHours = 168;
  try {
    const prefs = await supabaseRequest<Array<{setting_value: {sessionHours?: number}}>>("app_settings?setting_key=eq.site_preferences&select=setting_value&limit=1");
    const configured = Number(prefs[0]?.setting_value?.sessionHours);
    if ([1,8,24,72,168].includes(configured)) sessionHours = configured;
  } catch { /* Keep the secure seven-day default if preferences cannot be read. */ }
  const maxAge = sessionHours * 60 * 60;
  const payload = base64url(encoder.encode(JSON.stringify({ exp: Date.now() + maxAge * 1000 })));
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = base64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(payload))));
  const response = NextResponse.json({ ok: true });
  response.cookies.set(COOKIE_NAME, payload + "." + signature, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict",
    path: "/", maxAge
  });
  return response;
}
