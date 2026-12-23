import {NextRequest,NextResponse} from "next/server";
import {DESKAI_OWNER_ID,hasValidDeskAISession,isSameOriginMutation,supabaseRequest} from "@/lib/server-data";
export const runtime="nodejs";
export async function POST(req:NextRequest){
 if(!hasValidDeskAISession(req))return NextResponse.json({error:"Unauthorized"},{status:401});
 if(!isSameOriginMutation(req))return NextResponse.json({error:"Invalid origin"},{status:403});
 const form=await req.formData(),id=String(form.get("recordId")||""),file=form.get("file");
 if(!/^[0-9a-f-]{36}$/i.test(id)||!(file instanceof File)||file.size>3145728||!["image/png","image/jpeg","image/webp"].includes(file.type))
  return NextResponse.json({error:"PNG/JPEG/WebP до 3 МБ."},{status:400});
 const base=(process.env.SUPABASE_URL||"").replace(/\/+$/,""),key=process.env.SUPABASE_SERVICE_ROLE_KEY||"";
 if(!base||!key)return NextResponse.json({error:"Storage не настроен."},{status:503});
 try{
  const existing=await supabaseRequest<any[]>(`msnr_records?id=eq.${id}&user_id=eq.${DESKAI_OWNER_ID}&select=id,screenshot_path`);
  if(!existing[0])return NextResponse.json({error:"Карточка не найдена."},{status:404});
  const oldPath=existing[0].screenshot_path as string|undefined;
  const ext=({"image/png":"png","image/jpeg":"jpg","image/webp":"webp"} as Record<string,string>)[file.type];
  const path=DESKAI_OWNER_ID+"/"+id+"/"+crypto.randomUUID()+"."+ext;
  const encoded=path.split("/").map(encodeURIComponent).join("/");
  const upload=await fetch(base+"/storage/v1/object/msnr-library/"+encoded,{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":file.type,"x-upsert":"false"},body:await file.arrayBuffer()});
  if(!upload.ok)throw new Error("Storage upload failed");
  let rows:any[];
  try{
   rows=await supabaseRequest<any[]>(`msnr_records?id=eq.${id}&user_id=eq.${DESKAI_OWNER_ID}`,{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({screenshot_path:path,updated_at:new Date().toISOString()})});
   if(!rows[0])throw new Error("Record update failed");
  }catch(error){
   await fetch(base+"/storage/v1/object/msnr-library/"+encoded,{method:"DELETE",headers:{apikey:key,Authorization:"Bearer "+key}});
   throw error;
  }
  if(oldPath){const old=oldPath.split("/").map(encodeURIComponent).join("/");await fetch(base+"/storage/v1/object/msnr-library/"+old,{method:"DELETE",headers:{apikey:key,Authorization:"Bearer "+key}});}
  return NextResponse.json({ok:true,record:rows[0]});
 }catch{return NextResponse.json({error:"Не удалось сохранить скриншот."},{status:503});}
}
