import {createHash} from "node:crypto";
import {NextRequest,NextResponse} from "next/server";
import {DESKAI_OWNER_ID,hasValidDeskAISession,isSameOriginMutation,supabaseRequest} from "@/lib/server-data";
export const runtime="nodejs";
function parseCsv(text:string){const rows:string[][]=[];let row:string[]=[],cell="",quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'&&quoted&&text[i+1]==='"'){cell+='"';i++;}else if(c==='"'){quoted=!quoted;}else if((c===","||c===";"||c==="\t")&&!quoted){row.push(cell.trim());cell="";}else if((c==="\n"||c==="\r")&&!quoted){if(c==="\r"&&text[i+1]==="\n")i++;row.push(cell.trim());if(row.some(Boolean))rows.push(row);row=[];cell="";}else cell+=c;}row.push(cell.trim());if(row.some(Boolean))rows.push(row);return rows;}
const norm=(x:string)=>x.replace(/^\uFEFF/,"").toLowerCase().replace(/[ _-]/g,"");
const aliases:Record<string,string[]>={date:["date","time","closedat","closetime","opentime"],instrument:["instrument","symbol","market","pair"],direction:["direction","side","type"],entry:["entry","entryprice","openprice"],exit:["exit","exitprice","closeprice"],stop:["stop","stoploss","sl"],resultR:["resultr","r","rr"],setup:["setup","strategy"],notes:["notes","comment","comments"]};
function suggest(headers:string[]){const normalized=headers.map(norm),out:Record<string,string>={};for(const [field,names] of Object.entries(aliases)){const index=normalized.findIndex(h=>names.includes(h));if(index>=0)out[field]=headers[index];}return out;}
function num(v:string){if(!v)return null;let s=v.replace(/\\s/g,"");if(s.includes(",")&&s.includes(".")){if(s.lastIndexOf(",")>s.lastIndexOf("."))s=s.replace(/\\./g,"").replace(",",".");else s=s.replace(/,/g,"");}else if(s.includes(",")){const decimals=s.length-s.lastIndexOf(",")-1;s=decimals<=2?s.replace(",","."):s.replace(/,/g,"");}const n=Number(s);return Number.isFinite(n)?n:null;}
function isoDate(v:string){const s=v.trim().split(/[ T]/)[0];if(/^\\d{4}-\\d{2}-\\d{2}/.test(s))return s.slice(0,10);const m=s.match(/^(\\d{1,2})[./-](\\d{1,2})[./-](\\d{4})$/);if(!m)return "";let day=Number(m[1]),month=Number(m[2]),year=Number(m[3]);if(day<=12&&month>12){const t=day;day=month;month=t;}if(day>31||month>12||day<1||month<1)return "";return year+"-"+String(month).padStart(2,"0")+"-"+String(day).padStart(2,"0");}
export async function POST(req:NextRequest){
 if(!hasValidDeskAISession(req))return NextResponse.json({error:"Unauthorized"},{status:401});
 if(!isSameOriginMutation(req))return NextResponse.json({error:"Invalid origin"},{status:403});
 const b=await req.json().catch(()=>({})),csv=String(b.csv||""),source=String(b.source||"").toUpperCase();
 if(!["OANDA","FXCM","FTMO"].includes(source)||!csv||csv.length>1500000)return NextResponse.json({error:"Выбери источник и CSV-файл до 1,5 МБ."},{status:400});
 const rows=parseCsv(csv);if(rows.length<2)return NextResponse.json({error:"В CSV нет строк с данными."},{status:400});
 const headers=rows[0],normalized=headers.map(norm),suggestedMapping=suggest(headers);
 const mapping:Record<string,string>={...suggestedMapping,...(b.mapping&&typeof b.mapping==="object"?b.mapping:{})};
 const normalizedRows=rows.slice(1).map(cols=>Object.fromEntries(normalized.map((h,i)=>[h,cols[i]||""])));
 const get=(row:Record<string,string>,field:string)=>{const selected=mapping[field];return selected?row[norm(selected)]||"":"";};
 const mapped=normalizedRows.map(r=>{const date=isoDate(get(r,"date")),instrument=get(r,"instrument"),direction=get(r,"direction"),entry=num(get(r,"entry")),exit=num(get(r,"exit")),stop=num(get(r,"stop")),resultR=num(get(r,"resultR")),setup=get(r,"setup")||"CSV import",notes=get(r,"notes");const raw=[date,instrument,direction,entry,exit,stop].join("|");return {date,instrument,direction,entry,exit,stop,resultR,setup,notes,fingerprint:createHash("sha256").update(source+"|"+raw).digest("hex")};}).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&x.instrument&&x.direction&&x.entry!==null&&x.exit!==null);
 if(b.preview!==false)return NextResponse.json({preview:mapped.slice(0,100),total:mapped.length,skipped:normalizedRows.length-mapped.length,source,headers,suggestedMapping,mapping});
 if(!mapped.length)return NextResponse.json({error:"Не удалось сопоставить обязательные колонки: дата, инструмент, направление, вход и выход."},{status:400});
 if(mapped.length>2000)return NextResponse.json({error:"За один импорт можно обработать не более 2 000 строк."},{status:400});
 try{const result=await supabaseRequest<any>("rpc/import_journal_csv",{method:"POST",body:JSON.stringify({p_user_id:DESKAI_OWNER_ID,p_source:source,p_rows:mapped})});await supabaseRequest("market_provider_connections?on_conflict=user_id,provider",{method:"POST",headers:{Prefer:"resolution=merge-duplicates"},body:JSON.stringify([{user_id:DESKAI_OWNER_ID,provider:source,connection_type:"csv",status:"not_connected",last_checked_at:new Date().toISOString(),last_message:"CSV import completed",updated_at:new Date().toISOString()}])});return NextResponse.json({result});}
 catch{return NextResponse.json({error:"Импорт не выполнен. Проверь миграцию 0007 и повтори попытку."},{status:503});}
}
