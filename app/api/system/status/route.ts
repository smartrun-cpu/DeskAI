import { NextRequest, NextResponse } from "next/server";
import { hasValidDeskAISession, supabaseRequest } from "@/lib/server-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const checks = [
  ["app_settings", "app_settings?select=setting_key&limit=1"],
  ["ai_providers", "ai_providers?select=id&limit=1"],
  ["mcp_servers", "mcp_servers?select=id&limit=1"],
  ["journal_entries", "journal_entries?select=id&limit=1"],
  ["edge_observations", "edge_observations?select=id&limit=1"],
  ["topdown_analyses", "topdown_analyses?select=id&limit=1"]
] as const;

export async function GET(request: NextRequest) {
  if (!hasValidDeskAISession(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const configured = Boolean(
    process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  );

  if (!configured) {
    return NextResponse.json({
      checkedAt: new Date().toISOString(),
      database: "not-configured",
      tables: Object.fromEntries(checks.map(([name]) => [name, "not-checked"]))
    });
  }

  const results = await Promise.all(checks.map(async ([name, path]) => {
    try {
      await supabaseRequest<unknown[]>(path);
      return [name, "available"] as const;
    } catch {
      return [name, "unavailable"] as const;
    }
  }));

  const tables = Object.fromEntries(results);
  const allAvailable = results.every(([, status]) => status === "available");

  return NextResponse.json({
    checkedAt: new Date().toISOString(),
    database: allAvailable ? "connected" : "degraded",
    tables
  });
}
