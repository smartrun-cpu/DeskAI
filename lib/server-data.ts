import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest } from "next/server";

const COOKIE_NAME = "deskai_session";

// Single-owner deployment. Keep this identifier server-side only.
export const DESKAI_OWNER_ID = "11111111-1111-4111-8111-111111111111";

export function hasValidDeskAISession(request: NextRequest): boolean {
  const secret = process.env.DESKAI_AUTH_SECRET;
  if (!secret || secret.length < 32) return false;

  const cookieHeader = request.headers.get("cookie") || "";
  const token = cookieHeader.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(COOKIE_NAME + "="))
    ?.slice(COOKIE_NAME.length + 1);
  if (!token) return false;

  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return false;

  try {
    const expected = createHmac("sha256", secret).update(payload).digest();
    const supplied = Buffer.from(signature, "base64url");
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return false;

    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { exp?: unknown };
    return typeof decoded.exp === "number" && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

export async function supabaseRequest<T>(
  tablePath: string,
  init: RequestInit = {}
): Promise<T> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase server environment is not configured.");

  const base = url.replace(/\/+$/, "");
  const response = await fetch(`${base}/rest/v1/${tablePath}`, {
    ...init,
    cache: "no-store",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...(init.headers || {})
    }
  });

  const responseText = await response.text();
  if (!response.ok) {
    throw new Error(`Supabase request failed (${response.status}): ${responseText.slice(0, 500)}`);
  }
  return (responseText ? JSON.parse(responseText) : null) as T;
}

export function isSameOriginMutation(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  return Boolean(origin && origin === request.nextUrl.origin);
}
