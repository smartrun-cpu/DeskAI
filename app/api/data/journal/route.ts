import { NextRequest, NextResponse } from "next/server";
import { DESKAI_OWNER_ID, hasValidDeskAISession, isSameOriginMutation, supabaseRequest } from "@/lib/server-data";

export const runtime = "nodejs";
type JournalInput = {
  id: string; date: string; instrument: string; direction: "Long" | "Short"; setup: string;
  entry: number | null; stop: number | null; exit: number | null; resultR: number | null;
  notes?: string; customFields?: Record<string, unknown>;
};
const validNullableNumber = (value: unknown) => value === null || (typeof value === "number" && Number.isFinite(value));
function validEntry(value: unknown): value is JournalInput {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === "string" && /^[0-9a-f-]{36}$/i.test(item.id) &&
    typeof item.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.date) &&
    typeof item.instrument === "string" && item.instrument.length <= 40 &&
    (item.direction === "Long" || item.direction === "Short") &&
    typeof item.setup === "string" && item.setup.length <= 160 &&
    ["entry","stop","exit","resultR"].every(key=>validNullableNumber(item[key])) &&
    typeof (item.notes ?? "") === "string" && String(item.notes ?? "").length <= 10000 &&
    (!item.customFields || (typeof item.customFields==="object"&&!Array.isArray(item.customFields)&&JSON.stringify(item.customFields).length<=20000));
}
function mapRow(row: Record<string, unknown>) {
  const nullable=(value:unknown)=>value===null||value===undefined?null:Number(value);
  return { id:row.id,date:row.trade_date,instrument:row.instrument,direction:row.direction,setup:row.setup,
    entry:nullable(row.entry_price),stop:nullable(row.stop_price),exit:nullable(row.exit_price),
    resultR:nullable(row.result_r),notes:row.notes,customFields:row.custom_fields||{} };
}
export async function GET(request: NextRequest) {
  if (!hasValidDeskAISession(request)) return NextResponse.json({ error:"Unauthorized" },{status:401});
  try {
    const rows=await supabaseRequest<Record<string,unknown>[]>(`journal_entries?select=*&user_id=eq.${DESKAI_OWNER_ID}&order=trade_date.desc,created_at.desc`);
    return NextResponse.json({entries:rows.map(mapRow)});
  } catch { return NextResponse.json({error:"Не удалось загрузить журнал из Supabase."},{status:503}); }
}
export async function POST(request: NextRequest) {
  if (!hasValidDeskAISession(request)) return NextResponse.json({error:"Unauthorized"},{status:401});
  if (!isSameOriginMutation(request)) return NextResponse.json({error:"Invalid origin"},{status:403});
  let body:unknown; try { body=await request.json(); } catch { return NextResponse.json({error:"Некорректный JSON."},{status:400}); }
  if (!validEntry(body)) return NextResponse.json({error:"Некорректные данные записи."},{status:400});
  const item=body;
  try {
    const rows=await supabaseRequest<Record<string,unknown>[]>("journal_entries?on_conflict=id",{
      method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=representation"},
      body:JSON.stringify([{user_id:DESKAI_OWNER_ID,id:item.id,trade_date:item.date,instrument:item.instrument,
        direction:item.direction,setup:item.setup,entry_price:item.entry,stop_price:item.stop,exit_price:item.exit,
        result_r:item.resultR,notes:item.notes||"",custom_fields:item.customFields||{}}])
    });
    return NextResponse.json({entry:rows[0]?mapRow(rows[0]):item});
  } catch { return NextResponse.json({error:"Не удалось сохранить запись в Supabase."},{status:503}); }
}
export async function DELETE(request: NextRequest) {
  if (!hasValidDeskAISession(request)) return NextResponse.json({error:"Unauthorized"},{status:401});
  if (!isSameOriginMutation(request)) return NextResponse.json({error:"Invalid origin"},{status:403});
  const id=request.nextUrl.searchParams.get("id")||"";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({error:"Некорректный ID."},{status:400});
  try {
    await supabaseRequest<null>(`journal_entries?id=eq.${encodeURIComponent(id)}&user_id=eq.${DESKAI_OWNER_ID}`,{method:"DELETE"});
    return NextResponse.json({ok:true});
  } catch { return NextResponse.json({error:"Не удалось удалить запись."},{status:503}); }
}
