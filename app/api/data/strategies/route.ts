import { NextRequest, NextResponse } from "next/server";
import { DESKAI_OWNER_ID, hasValidDeskAISession, isSameOriginMutation, supabaseRequest } from "@/lib/server-data";
import { mergeWorkspaceConfig } from "@/lib/workspace-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "strategy-library";
async function isConfiguredPair(instrument:string,timeframe:string){
  const rows=await supabaseRequest<any[]>(`app_settings?setting_key=eq.workspace_customization&user_id=eq.${DESKAI_OWNER_ID}&select=setting_value&limit=1`);
  const config=mergeWorkspaceConfig(rows[0]?.setting_value);
  const symbols=config.lists.instruments;
  const frames=config.timeframes.filter((x:any)=>x.visible).sort((a:any,b:any)=>a.order-b.order).map((x:any)=>x.label);
  return symbols.includes(instrument)&&frames.includes(timeframe);
}
async function removePrivateObjects(paths: string[]) {
  const base=(process.env.SUPABASE_URL||"").replace(/\/+$/,"");
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY||"";
  if(!base||!key) throw new Error("Storage not configured");
  for(const path of paths){
    const safePath=path.split("/").map(encodeURIComponent).join("/");
    const response=await fetch(`${base}/storage/v1/object/${BUCKET}/${safePath}`,{method:"DELETE",headers:{apikey:key,Authorization:`Bearer ${key}`}});
    if(!response.ok && response.status!==404) throw new Error("Storage delete failed");
  }
}


export async function GET(request: NextRequest) {
  if (!hasValidDeskAISession(request)) return NextResponse.json({error:"Unauthorized"},{status:401});
  try {
    const [strategies,materials,examples,reports]=await Promise.all([
      supabaseRequest<any[]>(`strategies?select=*&user_id=eq.${DESKAI_OWNER_ID}&order=updated_at.desc`),
      supabaseRequest<any[]>(`strategy_materials?select=id,strategy_id,example_id,kind,title,content,storage_path,mime_type,byte_size,created_at&user_id=eq.${DESKAI_OWNER_ID}&order=created_at.desc`),
      supabaseRequest<any[]>(`strategy_examples?select=*&user_id=eq.${DESKAI_OWNER_ID}&order=created_at.desc`),
      supabaseRequest<any[]>(`strategy_analysis_reports?select=id,strategy_id,instrument,timeframe,model_name,report_text,materials_used,prompt_tokens,completion_tokens,feedback_rating,feedback_text,created_at&user_id=eq.${DESKAI_OWNER_ID}&order=created_at.desc&limit=30`)
    ]);
    return NextResponse.json({strategies,materials,examples,reports});
  } catch { return NextResponse.json({error:"Не удалось загрузить базу стратегий."},{status:503}); }
}

export async function POST(request: NextRequest) {
  if (!hasValidDeskAISession(request)) return NextResponse.json({error:"Unauthorized"},{status:401});
  if (!isSameOriginMutation(request)) return NextResponse.json({error:"Invalid origin"},{status:403});
  let body:any; try { body=await request.json(); } catch { return NextResponse.json({error:"Некорректный JSON."},{status:400}); }
  try {
    if (body.action==="create") {
      const title=String(body.title||"").trim();
      if (!title || title.length>120) return NextResponse.json({error:"Название обязательно (до 120 символов)."},{status:400});
      const rows=await supabaseRequest<any[]>("strategies",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify([{user_id:DESKAI_OWNER_ID,title,description:String(body.description||"").slice(0,3000)}])});
      return NextResponse.json({item:rows[0]});
    }
    if (body.action==="update" || body.action==="archive") {
      const id=String(body.id||"");
      if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({error:"Некорректная стратегия."},{status:400});
      const patch=body.action==="archive"?{status:"archived",updated_at:new Date().toISOString()}:{title:String(body.title||"").trim().slice(0,120),description:String(body.description||"").slice(0,3000),updated_at:new Date().toISOString()};
      if (body.action==="update" && !String(body.title||"").trim()) return NextResponse.json({error:"Название не может быть пустым."},{status:400});
      const rows=await supabaseRequest<any[]>(`strategies?id=eq.${id}&user_id=eq.${DESKAI_OWNER_ID}`,{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify(patch)});
      return NextResponse.json({item:rows[0]||null});
    }
    if (body.action==="material") {
      const strategyId=String(body.strategyId||"");
      if (!["note","rule"].includes(body.kind) || !/^[0-9a-f-]{36}$/i.test(strategyId)) return NextResponse.json({error:"Некорректный материал."},{status:400});
      const title=String(body.title||"").trim(),content=String(body.content||"").trim();
      if (!content || content.length>12000) return NextResponse.json({error:"Текст материала обязателен (до 12 000 символов)."},{status:400});
      const rows=await supabaseRequest<any[]>("strategy_materials",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify([{user_id:DESKAI_OWNER_ID,strategy_id:strategyId,kind:body.kind,title:title.slice(0,160),content}])});
      return NextResponse.json({item:rows[0]});
    }
    if (body.action==="example") {
      const strategyId=String(body.strategyId||""),instrument=String(body.instrument||"").trim(),timeframe=String(body.timeframe||"").trim();
      if (!/^[0-9a-f-]{36}$/i.test(strategyId)||!instrument||instrument.length>40||!timeframe||timeframe.length>12||!["good","error"].includes(body.quality)) return NextResponse.json({error:"Проверь инструмент, таймфрейм и пометку примера."},{status:400});
            if(!await isConfiguredPair(instrument,timeframe)) return NextResponse.json({error:"Выбери инструмент и таймфрейм из своих настроек."},{status:400});
      const rows=await supabaseRequest<any[]>("strategy_examples",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify([{user_id:DESKAI_OWNER_ID,strategy_id:strategyId,instrument,timeframe,quality:body.quality,comment:String(body.comment||"").slice(0,4000),result:String(body.result||"").slice(0,1000)}])});
      return NextResponse.json({item:rows[0]});
    }

    if (body.action==="updateMaterial") {
      const id=String(body.id||""),title=String(body.title||"").trim(),content=String(body.content||"").trim();
      if(!/^[0-9a-f-]{36}$/i.test(id)||title.length>160||content.length>12000) return NextResponse.json({error:"Проверь название и текст материала."},{status:400});
      const rows=await supabaseRequest<any[]>(`strategy_materials?id=eq.${id}&user_id=eq.${DESKAI_OWNER_ID}`,{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({title,content})});
      return NextResponse.json({item:rows[0]||null});
    }
    if (body.action==="deleteMaterial") {
      const id=String(body.id||"");
      if(!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({error:"Некорректный материал."},{status:400});
      const rows=await supabaseRequest<any[]>(`strategy_materials?id=eq.${id}&user_id=eq.${DESKAI_OWNER_ID}&select=id,storage_path`);
      const item=rows[0]; if(!item) return NextResponse.json({error:"Материал не найден."},{status:404});
      if(item.storage_path) await removePrivateObjects([item.storage_path]);
      await supabaseRequest<any[]>(`strategy_materials?id=eq.${id}&user_id=eq.${DESKAI_OWNER_ID}`,{method:"DELETE"});
      return NextResponse.json({deleted:true});
    }
    if (body.action==="updateExample") {
      const id=String(body.id||""),instrument=String(body.instrument||"").trim(),timeframe=String(body.timeframe||"").trim();
      if(!/^[0-9a-f-]{36}$/i.test(id)||!instrument||instrument.length>40||!timeframe||timeframe.length>12||!["good","error"].includes(body.quality)) return NextResponse.json({error:"Проверь инструмент, таймфрейм и оценку примера."},{status:400});
            if(!await isConfiguredPair(instrument,timeframe)) return NextResponse.json({error:"Выбери инструмент и таймфрейм из своих настроек."},{status:400});
      const rows=await supabaseRequest<any[]>(`strategy_examples?id=eq.${id}&user_id=eq.${DESKAI_OWNER_ID}`,{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({instrument,timeframe,quality:body.quality,comment:String(body.comment||"").slice(0,4000),result:String(body.result||"").slice(0,1000)})});
      return NextResponse.json({item:rows[0]||null});
    }
    if (body.action==="deleteExample") {
      const id=String(body.id||"");
      if(!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({error:"Некорректный пример."},{status:400});
      const images=await supabaseRequest<any[]>(`strategy_materials?example_id=eq.${id}&user_id=eq.${DESKAI_OWNER_ID}&select=id,storage_path`);
      const paths=images.map(x=>x.storage_path).filter(Boolean);
      if(paths.length) await removePrivateObjects(paths);
      if(images.length) await supabaseRequest<any[]>(`strategy_materials?example_id=eq.${id}&user_id=eq.${DESKAI_OWNER_ID}`,{method:"DELETE"});
      await supabaseRequest<any[]>(`strategy_examples?id=eq.${id}&user_id=eq.${DESKAI_OWNER_ID}`,{method:"DELETE"});
      return NextResponse.json({deleted:true});
    }
    if (body.action==="feedback") {
      const id=String(body.reportId||""),rating=Number(body.rating);
      if (!/^[0-9a-f-]{36}$/i.test(id)||!Number.isInteger(rating)||rating<1||rating>5) return NextResponse.json({error:"Оценка должна быть от 1 до 5."},{status:400});
      const rows=await supabaseRequest<any[]>(`strategy_analysis_reports?id=eq.${id}&user_id=eq.${DESKAI_OWNER_ID}`,{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({feedback_rating:rating,feedback_text:String(body.feedback||"").slice(0,2000)})});
      return NextResponse.json({item:rows[0]||null});
    }
    return NextResponse.json({error:"Неизвестное действие."},{status:400});
  } catch { return NextResponse.json({error:"Не удалось сохранить изменения в базе стратегий."},{status:503}); }
}
