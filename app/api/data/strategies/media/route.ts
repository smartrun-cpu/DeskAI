import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { DESKAI_OWNER_ID, hasValidDeskAISession, isSameOriginMutation, supabaseRequest } from "@/lib/server-data";

export const runtime="nodejs";
const BUCKET="strategy-library";
const TYPES=new Set(["image/png","image/jpeg","image/webp"]);
export async function POST(request:NextRequest){
 if(!hasValidDeskAISession(request)) return NextResponse.json({error:"Unauthorized"},{status:401});
 if(!isSameOriginMutation(request)) return NextResponse.json({error:"Invalid origin"},{status:403});
 const form=await request.formData().catch(()=>null);
 if(!form) return NextResponse.json({error:"Не удалось прочитать файл."},{status:400});
 const file=form.get("file"),strategyId=String(form.get("strategyId")||""),exampleId=String(form.get("exampleId")||"");
 const kind=String(form.get("kind")||"image"),title=String(form.get("title")||""),materialId=String(form.get("materialId")||"");
 if(!(file instanceof File)||!TYPES.has(file.type)||file.size<1||file.size>2*1024*1024) return NextResponse.json({error:"Нужен PNG, JPEG или WebP размером до 2 МБ."},{status:413});
 if(!/^[0-9a-f-]{36}$/i.test(strategyId)||!["image","photo"].includes(kind)||(materialId&&!/^[0-9a-f-]{36}$/i.test(materialId))||(exampleId&&!/^[0-9a-f-]{36}$/i.test(exampleId))) return NextResponse.json({error:"Некорректные параметры изображения."},{status:400});
 let newPath="";
 try{
  const strategies=await supabaseRequest<any[]>(`strategies?id=eq.${strategyId}&user_id=eq.${DESKAI_OWNER_ID}&select=id&limit=1`);
  if(!strategies[0]) return NextResponse.json({error:"Стратегия не найдена."},{status:404});
  if(exampleId){
   const examples=await supabaseRequest<any[]>(`strategy_examples?id=eq.${exampleId}&strategy_id=eq.${strategyId}&user_id=eq.${DESKAI_OWNER_ID}&select=id&limit=1`);
   if(!examples[0]) return NextResponse.json({error:"Пример не найден."},{status:404});
  }
  const oldRows=materialId?await supabaseRequest<any[]>(`strategy_materials?id=eq.${materialId}&strategy_id=eq.${strategyId}&user_id=eq.${DESKAI_OWNER_ID}&select=id,storage_path`):[];
  if(materialId&&!oldRows[0]) return NextResponse.json({error:"Изображение не найдено."},{status:404});
  const base=(process.env.SUPABASE_URL||"").replace(/\/+$/,"");,key=process.env.SUPABASE_SERVICE_ROLE_KEY||"";
  if(!base||!key) throw new Error("Storage not configured");
  newPath=`${strategyId}/${randomUUID()}.${file.type==="image/png"?"png":file.type==="image/jpeg"?"jpg":"webp"}`;
  const uploaded=await fetch(`${base}/storage/v1/object/${BUCKET}/${newPath}`,{method:"POST",headers:{apikey:key,Authorization:`Bearer ${key}`,"Content-Type":file.type,"x-upsert":"false"},body:Buffer.from(await file.arrayBuffer())});
  if(!uploaded.ok) throw new Error("Storage upload failed");
  const rows=materialId
   ?await supabaseRequest<any[]>(`strategy_materials?id=eq.${materialId}&user_id=eq.${DESKAI_OWNER_ID}`,{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({title:title.slice(0,160)||file.name.slice(0,160),storage_path:newPath,mime_type:file.type,byte_size:file.size})})
   :await supabaseRequest<any[]>("strategy_materials",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify([{user_id:DESKAI_OWNER_ID,strategy_id:strategyId,example_id:exampleId||null,kind,title:title.slice(0,160)||file.name.slice(0,160),content:"",storage_path:newPath,mime_type:file.type,byte_size:file.size}])});
  if(!rows[0]) throw new Error("Image metadata was not saved");
  const oldPath=oldRows[0]?.storage_path;
  if(oldPath){
   const safe=String(oldPath).split("/").map(encodeURIComponent).join("/");
   const removed=await fetch(`${base}/storage/v1/object/${BUCKET}/${safe}`,{method:"DELETE",headers:{apikey:key,Authorization:`Bearer ${key}`}});
   if(!removed.ok&&removed.status!==404) throw new Error("Old image cleanup failed");
  }
  return NextResponse.json({item:rows[0]});
 }catch{
  return NextResponse.json({error:"Не удалось сохранить изображение в закрытом Supabase Storage."},{status:503});
 }
}
