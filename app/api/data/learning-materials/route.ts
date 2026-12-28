import { NextRequest, NextResponse } from "next/server";
import { DESKAI_OWNER_ID, hasValidDeskAISession, isSameOriginMutation, supabaseRequest } from "@/lib/server-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MODULES = new Set(["playbook", "marketprofile", "msnr"]);
const BUCKET = "learning-materials";
const MAX_IMAGE = 3 * 1024 * 1024;
type Material = { id:string; user_id:string; module_key:string; title:string; body:string; rules:string; instrument:string; timeframe:string; classification:string; storage_path:string|null; mime_type:string|null; byte_size:number|null; included_in_ai:boolean; created_at:string; updated_at:string };
const validId=(x:string)=>/^[0-9a-f-]{36}$/i.test(x);
function storageConfig(){const base=(process.env.SUPABASE_URL||"").replace(/\/+$/,"");const key=process.env.SUPABASE_SERVICE_ROLE_KEY||"";if(!base||!key)throw new Error("Storage is not configured");return {base,key};}
async function removeObject(path:string){const {base,key}=storageConfig();const p=path.split("/").map(encodeURIComponent).join("/");const r=await fetch(base+"/storage/v1/object/"+BUCKET+"/"+p,{method:"DELETE",headers:{apikey:key,Authorization:"Bearer "+key}});if(!r.ok&&r.status!==404)throw new Error("Unable to delete stored image");}
async function signedUrl(path:string){const {base,key}=storageConfig();const p=path.split("/").map(encodeURIComponent).join("/");const r=await fetch(base+"/storage/v1/object/sign/"+BUCKET+"/"+p,{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({expiresIn:3600})});if(!r.ok)return null;const d=await r.json();const url=String(d.signedURL||d.signedUrl||"");return url.startsWith("http")?url:base+"/storage/v1/"+url.replace(/^\/?storage\/v1\//,"").replace(/^\//,"");}
export async function GET(req:NextRequest){
 if(!hasValidDeskAISession(req))return NextResponse.json({error:"Unauthorized"},{status:401});
 const moduleKey=req.nextUrl.searchParams.get("module")||"";
 if(!MODULES.has(moduleKey))return NextResponse.json({error:"Неизвестный модуль."},{status:400});
 try{const rows=await supabaseRequest<Material[]>(`learning_materials?select=*&user_id=eq.${DESKAI_OWNER_ID}&module_key=eq.${moduleKey}&order=updated_at.desc`);
 const materials=await Promise.all(rows.map(async x=>({...x,imageUrl:x.storage_path?await signedUrl(x.storage_path):null})));
 return NextResponse.json({materials,knowledgeUpdatedAt:rows.filter(x=>x.included_in_ai).reduce((latest,x)=>x.updated_at>latest?x.updated_at:latest,"")});
 }catch{return NextResponse.json({error:"Не удалось загрузить учебные материалы."},{status:503});}
}
export async function POST(req:NextRequest){
 if(!hasValidDeskAISession(req))return NextResponse.json({error:"Unauthorized"},{status:401});
 if(!isSameOriginMutation(req))return NextResponse.json({error:"Invalid origin"},{status:403});
 let b:any;try{b=await req.json();}catch{return NextResponse.json({error:"Некорректный JSON."},{status:400});}
 const moduleKey=String(b.moduleKey||"");const title=String(b.title||"").trim();const body=String(b.body||"");const rules=String(b.rules||"");const instrument=String(b.instrument||"");const timeframe=String(b.timeframe||"");const classification=String(b.classification||"example");
 if(!MODULES.has(moduleKey)||!title||title.length>200||body.length>20000||rules.length>20000||instrument.length>80||timeframe.length>20||!["example","error"].includes(classification))return NextResponse.json({error:"Проверь заголовок, текст, правила, инструмент, таймфрейм и пометку."},{status:400});
 try{
 const rows=await supabaseRequest<Material[]>("learning_materials",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify([{user_id:DESKAI_OWNER_ID,module_key:moduleKey,title,body,rules,instrument,timeframe,classification,included_in_ai:false,updated_at:new Date().toISOString()}])});
 return NextResponse.json({material:rows[0]},{status:201});
 }catch{return NextResponse.json({error:"Не удалось сохранить материал."},{status:503});}
}
export async function PATCH(req:NextRequest){
 if(!hasValidDeskAISession(req))return NextResponse.json({error:"Unauthorized"},{status:401});
 if(!isSameOriginMutation(req))return NextResponse.json({error:"Invalid origin"},{status:403});
 let b:any;try{b=await req.json();}catch{return NextResponse.json({error:"Некорректный JSON."},{status:400});}
 const id=String(b.id||"");if(!validId(id))return NextResponse.json({error:"Некорректный ID."},{status:400});
 const patch:any={updated_at:new Date().toISOString()};
 for(const key of ["title","body","rules","instrument","timeframe"]){if(b[key]!==undefined){if(typeof b[key]!=="string"||b[key].length>(key==="title"?200:20000))return NextResponse.json({error:"Некорректное поле "+key},{status:400});patch[key]=b[key];}}
 if(b.classification!==undefined){if(!["example","error"].includes(b.classification))return NextResponse.json({error:"Некорректная пометка."},{status:400});patch.classification=b.classification;}
 if(b.includedInAi!==undefined){if(typeof b.includedInAi!=="boolean")return NextResponse.json({error:"Некорректный флаг базы знаний."},{status:400});patch.included_in_ai=b.includedInAi;}
 try{const rows=await supabaseRequest<Material[]>(`learning_materials?id=eq.${id}&user_id=eq.${DESKAI_OWNER_ID}&select=*`,{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify(patch)});if(!rows[0])return NextResponse.json({error:"Материал не найден."},{status:404});return NextResponse.json({material:rows[0]});}
 catch{return NextResponse.json({error:"Не удалось обновить материал."},{status:503});}
}
export async function DELETE(req:NextRequest){
 if(!hasValidDeskAISession(req))return NextResponse.json({error:"Unauthorized"},{status:401});
 if(!isSameOriginMutation(req))return NextResponse.json({error:"Invalid origin"},{status:403});
 const id=req.nextUrl.searchParams.get("id")||"";if(!validId(id))return NextResponse.json({error:"Некорректный ID."},{status:400});
 try{const rows=await supabaseRequest<Material[]>(`learning_materials?id=eq.${id}&user_id=eq.${DESKAI_OWNER_ID}&select=storage_path`,{method:"DELETE",headers:{Prefer:"return=representation"}});if(!rows.length)return NextResponse.json({error:"Материал не найден."},{status:404});if(rows[0].storage_path)await removeObject(rows[0].storage_path);return NextResponse.json({ok:true});}
 catch{return NextResponse.json({error:"Не удалось удалить материал или его изображение."},{status:503});}
}
