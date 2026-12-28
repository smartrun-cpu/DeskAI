import { NextRequest, NextResponse } from "next/server";
import { DESKAI_OWNER_ID, hasValidDeskAISession, isSameOriginMutation, supabaseRequest } from "@/lib/server-data";
export const runtime="nodejs";
const BUCKET="learning-materials",MAX=3*1024*1024;
export async function POST(req:NextRequest){
 if(!hasValidDeskAISession(req))return NextResponse.json({error:"Unauthorized"},{status:401});
 if(!isSameOriginMutation(req))return NextResponse.json({error:"Invalid origin"},{status:403});
 const form=await req.formData().catch(()=>null);if(!form)return NextResponse.json({error:"Некорректная форма."},{status:400});
 const id=String(form.get("id")||""),file=form.get("file");
 if(!/^[0-9a-f-]{36}$/i.test(id)||!(file instanceof File)||!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size<1||file.size>MAX)return NextResponse.json({error:"Выбери PNG/JPEG/WebP до 3 МБ."},{status:400});
 const base=(process.env.SUPABASE_URL||"").replace(/\/+$/,""),key=process.env.SUPABASE_SERVICE_ROLE_KEY||"";if(!base||!key)return NextResponse.json({error:"Storage не настроен."},{status:503});
 try{const owned=await supabaseRequest<any[]>(`learning_materials?id=eq.${id}&user_id=eq.${DESKAI_OWNER_ID}&select=id,storage_path`);if(!owned[0])return NextResponse.json({error:"Материал не найден."},{status:404});
 const path=DESKAI_OWNER_ID+"/"+id+"/"+crypto.randomUUID()+"."+({ "image/png":"png","image/jpeg":"jpg","image/webp":"webp"} as Record<string,string>)[file.type];
 const upload=await fetch(base+"/storage/v1/object/"+BUCKET+"/"+path.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":file.type,"x-upsert":"false"},body:Buffer.from(await file.arrayBuffer())});if(!upload.ok)throw new Error("Upload failed");
 const old=owned[0].storage_path;const updated=await supabaseRequest<any[]>(`learning_materials?id=eq.${id}&user_id=eq.${DESKAI_OWNER_ID}`,{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({storage_path:path,mime_type:file.type,byte_size:file.size,updated_at:new Date().toISOString()})});
 if(old){const op=old.split("/").map(encodeURIComponent).join("/");await fetch(base+"/storage/v1/object/"+BUCKET+"/"+op,{method:"DELETE",headers:{apikey:key,Authorization:"Bearer "+key}});}
 return NextResponse.json({material:updated[0]});
 }catch{return NextResponse.json({error:"Не удалось загрузить изображение."},{status:503});}
}
