import { NextRequest, NextResponse } from "next/server";
import { DESKAI_OWNER_ID, hasValidDeskAISession, isSameOriginMutation, supabaseRequest } from "@/lib/server-data";

export const runtime = "nodejs";

type EdgeInput = {
  id: string;
  date: string;
  instrument: string;
  setup: string;
  context?: string;
  condition: string;
  outcome: "confirmed" | "not-confirmed" | "unclear";
  notes?: string;
  customFields?: Record<string, unknown>;
};

function validItem(value: unknown): value is EdgeInput {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === "string" && /^[0-9a-f-]{36}$/i.test(item.id) &&
    typeof item.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.date) &&
    typeof item.instrument === "string" && item.instrument.length > 0 && item.instrument.length <= 40 &&
    typeof item.setup === "string" && item.setup.length > 0 && item.setup.length <= 160 &&
    typeof (item.context ?? "") === "string" && String(item.context ?? "").length <= 10000 &&
    typeof item.condition === "string" && item.condition.length > 0 && item.condition.length <= 10000 &&
    ["confirmed", "not-confirmed", "unclear"].includes(String(item.outcome)) &&
    typeof (item.notes ?? "") === "string" && String(item.notes ?? "").length <= 10000 &&\n    (!item.customFields || (typeof item.customFields === "object" && !Array.isArray(item.customFields) && JSON.stringify(item.customFields).length <= 20000));
}

function mapRow(row: Record<string, unknown>) {
  return {
    id: row.id, date: row.observation_date, instrument: row.instrument,
    setup: row.setup, context: row.market_context, condition: row.condition_text,
    outcome: row.outcome, notes: row.notes
  };
}

export async function GET(request: NextRequest) {
  if (!hasValidDeskAISession(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const rows = await supabaseRequest<Record<string, unknown>[]>(`edge_observations?select=*&user_id=eq.${DESKAI_OWNER_ID}&order=observation_date.desc,created_at.desc`);
    return NextResponse.json({ items: rows.map(mapRow) });
  } catch {
    return NextResponse.json({ error: "Не удалось загрузить наблюдения из Supabase." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  if (!hasValidDeskAISession(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSameOriginMutation(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Некорректный JSON." }, { status: 400 }); }
  if (!validItem(body)) return NextResponse.json({ error: "Некорректные данные наблюдения." }, { status: 400 });
  const item = body;
  try {
    const rows = await supabaseRequest<Record<string, unknown>[]>("edge_observations?on_conflict=id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify([{
        user_id: DESKAI_OWNER_ID, id: item.id, observation_date: item.date, instrument: item.instrument,
        setup: item.setup, market_context: item.context || "",
        condition_text: item.condition, outcome: item.outcome, notes: item.notes || ""
      }])
    });
    return NextResponse.json({ item: rows[0] ? mapRow(rows[0]) : item });
  } catch {
    return NextResponse.json({ error: "Не удалось сохранить наблюдение." }, { status: 503 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!hasValidDeskAISession(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSameOriginMutation(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const id = request.nextUrl.searchParams.get("id") || "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Некорректный ID." }, { status: 400 });
  try {
    await supabaseRequest<null>(`edge_observations?id=eq.${encodeURIComponent(id)}&user_id=eq.${DESKAI_OWNER_ID}`, { method: "DELETE" });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Не удалось удалить наблюдение." }, { status: 503 });
  }
}
