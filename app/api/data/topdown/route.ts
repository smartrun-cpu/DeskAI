import { NextRequest, NextResponse } from "next/server";
import { DESKAI_OWNER_ID, hasValidDeskAISession, isSameOriginMutation, supabaseRequest } from "@/lib/server-data";

export const runtime = "nodejs";

type Frame = { timeframe: string; bias: string; structure: string; levels: string; notes: string };
type AnalysisInput = { id: string; title: string; date: string; frames: Frame[]; summary: string; instrument?: string };

function validAnalysis(value: unknown): value is AnalysisInput {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  if (typeof item.id !== "string" || !/^[0-9a-f-]{36}$/i.test(item.id) ||
      typeof item.title !== "string" || item.title.length > 200 ||
      typeof item.date !== "string" || Number.isNaN(Date.parse(item.date)) ||
      typeof item.summary !== "string" || item.summary.length > 20000 ||
      (item.instrument !== undefined && (typeof item.instrument !== "string" || item.instrument.length > 100)) ||
      !Array.isArray(item.frames) || item.frames.length > 12) return false;
  return item.frames.every((frame) => {
    if (!frame || typeof frame !== "object") return false;
    const row = frame as Record<string, unknown>;
    return ["timeframe", "bias", "structure", "levels", "notes"].every((key) =>
      typeof row[key] === "string" && String(row[key]).length <= 10000
    );
  });
}

function mapRow(row: Record<string, unknown>) {
  return { id: row.id, title: row.title, date: row.analysis_date, frames: row.frames, summary: row.summary, instrument: row.instrument || "" };
}

export async function GET(request: NextRequest) {
  if (!hasValidDeskAISession(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const rows = await supabaseRequest<Record<string, unknown>[]>(`topdown_analyses?select=*&user_id=eq.${DESKAI_OWNER_ID}&order=analysis_date.desc,created_at.desc`);
    return NextResponse.json({ analyses: rows.map(mapRow) });
  } catch {
    return NextResponse.json({ error: "Не удалось загрузить разборы из Supabase." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  if (!hasValidDeskAISession(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSameOriginMutation(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Некорректный JSON." }, { status: 400 }); }
  if (!validAnalysis(body)) return NextResponse.json({ error: "Некорректные данные разбора." }, { status: 400 });
  const item = body;
  try {
    const rows = await supabaseRequest<Record<string, unknown>[]>("topdown_analyses?on_conflict=id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify([{
        user_id: DESKAI_OWNER_ID, id: item.id, title: item.title, analysis_date: item.date,
        frames: item.frames, summary: item.summary, instrument: item.instrument || null
      }])
    });
    return NextResponse.json({ analysis: rows[0] ? mapRow(rows[0]) : item });
  } catch {
    return NextResponse.json({ error: "Не удалось сохранить разбор." }, { status: 503 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!hasValidDeskAISession(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSameOriginMutation(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const id = request.nextUrl.searchParams.get("id") || "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Некорректный ID." }, { status: 400 });
  try {
    await supabaseRequest<null>(`topdown_analyses?id=eq.${encodeURIComponent(id)}&user_id=eq.${DESKAI_OWNER_ID}`, { method: "DELETE" });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Не удалось удалить разбор." }, { status: 503 });
  }
}
