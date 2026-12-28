import {NextRequest,NextResponse} from "next/server";
import {DESKAI_OWNER_ID,hasValidDeskAISession,isSameOriginMutation,supabaseRequest} from "@/lib/server-data";
export const runtime="nodejs";
const modules=new Set(["playbook","marketprofile","msnr"]);
export async function GET(req:NextRequest){
 if(!hasValidDeskAISession(req))return NextResponse.json({error:"Unauthorized"},{status:401});
 const moduleKey=req.nextUrl.searchParams.get("module")||"";if(!modules.has(moduleKey))return NextResponse.json({error:"Неизвестный модуль."},{status:400});
 try{const [states,current]=await Promise.all([supabaseRequest<any[]>(`learning_knowledge_state?user_id=eq.${DESKAI_OWNER_ID}&module_key=eq.${moduleKey}&select=trained_at,material_snapshot&limit=1`),supabaseRequest<any[]>(`learning_materials?user_id=eq.${DESKAI_OWNER_ID}&module_key=eq.${moduleKey}&included_in_ai=eq.true&select=id,title,updated_at`)]);const state=states[0]||null;const snapshot=Array.isArray(state?.material_snapshot)?state.material_snapshot:[];const before=new Map(snapshot.map((x:any)=>[x.id,x.updated_at]));const currentIds=new Set(current.map(x=>x.id));const changed=current.filter(x=>!before.has(x.id)||x.updated_at>String(before.get(x.id)||"")).length+snapshot.filter((x:any)=>!currentIds.has(x.id)).length;return NextResponse.json({trainedAt:state?.trained_at||null,changed,materials:current});}catch{return NextResponse.json({error:"Не удалось прочитать состояние базы знаний."},{status:503});}
}
export async function POST(req:NextRequest){
 if(!hasValidDeskAISession(req))return NextResponse.json({error:"Unauthorized"},{status:401});
 if(!isSameOriginMutation(req))return NextResponse.json({error:"Invalid origin"},{status:403});
 let b:any;try{b=await req.json();}catch{return NextResponse.json({error:"Некорректный JSON."},{status:400});}
 const moduleKey=String(b.moduleKey||""),ids=Array.isArray(b.materialIds)?b.materialIds:[];
 if(!modules.has(moduleKey)||!ids.length||ids.length>100||ids.some((x:any)=>typeof x!=="string"||!/^[0-9a-f-]{36}$/i.test(x)))return NextResponse.json({error:"Выбери материалы для базы знаний."},{status:400});
 try{
  const filter=ids.map((id:string)=>encodeURIComponent(id)).join(",");
  const rows=await supabaseRequest<any[]>(`learning_materials?id=in.(${filter})&user_id=eq.${DESKAI_OWNER_ID}&module_key=eq.${moduleKey}&select=id,title,updated_at`);
  if(rows.length!==ids.length)return NextResponse.json({error:"Часть выбранных материалов не найдена."},{status:404});
  const trainedAt=new Date().toISOString();const updated=await supabaseRequest<any[]>("learning_materials?user_id=eq."+DESKAI_OWNER_ID+"&module_key=eq."+moduleKey+"&id=in.("+filter+")",{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({included_in_ai:true,updated_at:trainedAt})});
  const snapshot=updated.map(x=>({id:x.id,title:x.title,updated_at:x.updated_at}));
  const state=await supabaseRequest<any[]>("learning_knowledge_state?on_conflict=user_id,module_key",{method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=representation"},body:JSON.stringify([{user_id:DESKAI_OWNER_ID,module_key:moduleKey,trained_at:trainedAt,material_snapshot:snapshot}])});
  return NextResponse.json({trainedAt,materials:snapshot,changed:0,state:state[0]||null});
 }catch{return NextResponse.json({error:"Не удалось обновить снимок базы знаний."},{status:503});}
}
