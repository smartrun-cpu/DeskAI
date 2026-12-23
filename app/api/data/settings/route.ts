import { NextRequest, NextResponse } from "next/server";
import { DESKAI_OWNER_ID, hasValidDeskAISession, isSameOriginMutation, supabaseRequest } from "@/lib/server-data";

export const runtime = "nodejs";

const ALLOWED_KEYS = new Set([
  "workspace_preferences",
  "market_overview",
  "data_source_preferences",
  "ai_task_routing",
  "display_preferences",
  "workspace_customization",
  "site_preferences",
  "msnr_rules",
  "module_customization"
]);

function validValue(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  try {
    return JSON.stringify(value).length <= 50000;
  } catch {
    return false;
  }
}

export async function GET(request: NextRequest) {
  if (!hasValidDeskAISession(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const rows = await supabaseRequest<{ setting_key: string; setting_value: unknown; updated_at: string }[]>(
      `app_settings?select=setting_key,setting_value,updated_at&user_id=eq.${DESKAI_OWNER_ID}&order=setting_key.asc`
    );
    return NextResponse.json({
      settings: rows.filter((row) => ALLOWED_KEYS.has(row.setting_key))
    });
  } catch {
    return NextResponse.json({ error: "Не удалось загрузить настройки." }, { status: 503 });
  }
}

export async function PUT(request: NextRequest) {
  if (!hasValidDeskAISession(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSameOriginMutation(request)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Некорректный JSON." }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Ожидается объект настройки." }, { status: 400 });
  }

  const input = body as Record<string, unknown>;
  if (typeof input.key !== "string" || !ALLOWED_KEYS.has(input.key) || !validValue(input.value)) {
    return NextResponse.json({ error: "Недопустимый ключ или значение настройки." }, { status: 400 });
  }

  try {
    const rows = await supabaseRequest<{ setting_key: string; setting_value: unknown; updated_at: string }[]>(
      "app_settings?on_conflict=setting_key",
      {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify([{
          user_id: DESKAI_OWNER_ID,
          setting_key: input.key,
          setting_value: input.value,
          updated_at: new Date().toISOString()
        }])
      }
    );
    return NextResponse.json({ setting: rows[0] ?? { setting_key: input.key, setting_value: input.value } });
  } catch (error) {
    const rawMessage = error instanceof Error ? error.message : String(error);
    console.error("[settings:PUT] Supabase save failed:", rawMessage);
    const statusMatch = rawMessage.match(/\((\d{3})\)/);
    let diagnostic = rawMessage.slice(0, 700);
    try {
      const jsonStart = rawMessage.indexOf("{");
      if (jsonStart >= 0) {
        const parsed = JSON.parse(rawMessage.slice(jsonStart)) as { code?: string; message?: string; hint?: string; details?: string };
        diagnostic = [parsed.code, parsed.message, parsed.details, parsed.hint].filter(Boolean).join(" | ").slice(0, 700);
      }
    } catch {
      // Keep the bounded raw diagnostic when the response is not JSON.
    }
    return NextResponse.json({
      error: "Не удалось сохранить настройку.",
      diagnostic,
      supabaseStatus: statusMatch ? Number(statusMatch[1]) : null
    }, { status: 503 });
  }
}
