"use client";
import { t } from "@/lib/i18n";
import {useState} from "react";
import ModuleBlockCustomizer,{useModuleBlocks,ModuleBlock} from "./ModuleBlockCustomizer";
import {formatSiteDate} from "@/lib/site-format";
import {Upload,ShieldCheck,RefreshCw} from "lucide-react";
import ProviderCatalogManager from "./ProviderCatalogManager";
import BlockAIAnalysis from "./BlockAIAnalysis";
type Preview={date:string;instrument:string;direction:string;entry:number;exit:number;stop:number|null;resultR:number|null;setup:string;notes:string;fingerprint:string};
const fields:[string,string,boolean][]=[["date","Дата",true],["instrument","Инструмент",true],["direction","Направление",true],["entry","Цена входа",true],["exit","Цена выхода",true],["stop","Стоп",false],["resultR","Результат R",false],["setup","Сетап",false],["notes","Комментарий",false]];
const moduleDefaults:ModuleBlock[]=[{id:"status",label:"Статусы поставщиков",visible:true,order:0},{id:"import",label:"Импорт истории сделок",visible:true,order:1},{id:"connection",label:"Проверка подключения",visible:true,order:2}];
export default function ProviderDataHub(){
 const [showCustomizer,setShowCustomizer]=useState(false);
 const blocks=useModuleBlocks("providers",moduleDefaults);
 const shown=(id:string)=>blocks.find(x=>x.id===id)?.visible!==false;
 const [source,setSource]=useState("OANDA"),[csv,setCsv]=useState(""),[fileName,setFileName]=useState("");
 const [preview,setPreview]=useState<Preview[]>([]),[total,setTotal]=useState(0),[skipped,setSkipped]=useState(0);
 const [headers,setHeaders]=useState<string[]>([]),[mapping,setMapping]=useState<Record<string,string>>({});
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function read(file?:File){if(!file)return;setFileName(file.name);setCsv(await file.text());setPreview([]);setHeaders([]);setMapping({});setMessage("");}
 async function makePreview(){setBusy(true);setMessage("");try{const r=await fetch("/api/data/import",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({source,csv,preview:true,mapping})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Не удалось прочитать CSV");setHeaders(d.headers||[]);setMapping(d.mapping||d.suggestedMapping||{});setPreview(d.preview||[]);setTotal(d.total||0);setSkipped(d.skipped||0);setMessage(d.total?"Предпросмотр готов. Проверь сопоставление колонок.":"Колонки прочитаны. Укажи обязательные поля и повтори предпросмотр.");}catch(e){setMessage(e instanceof Error?e.message:"Ошибка");}finally{setBusy(false);}}
 async function commit(){if(!confirm("Импортировать эти строки в Trade Journal? Повторные строки будут пропущены."))return;setBusy(true);try{const r=await fetch("/api/data/import",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({source,csv,preview:false,mapping})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Импорт не выполнен");setMessage("Добавлено: "+(d.result?.inserted??0)+", дубликатов пропущено: "+(d.result?.duplicates??0)+".");setPreview([]);}catch(e){setMessage(e instanceof Error?e.message:"Ошибка");}finally{setBusy(false);}}
 return <div className="provider-hub">
  <div className="page-heading"><div><div className="eyebrow">READ ONLY · CSV IMPORT</div><h1>{t("Поставщики данных")}</h1><p>Загрузка истории сделок в Trade Journal. Ордеров и торговых команд здесь нет.</p></div><button className="secondary" onClick={()=>setShowCustomizer(true)}>{t("Настроить")}</button></div>
  <div className="notice"><ShieldCheck size={18}/><div><b>Только чтение</b><span>Прямого API-доступа к счетам нет. Ключи не запрашиваются, ордера не отправляются, котировки не загружаются и не генерируются.</span></div></div>
  {shown("status")&&<div className="provider-status-grid">
   <article className="panel"><b>OANDA TMS</b><span>v20 API недоступен для OANDA TMS Brokers S.A. В этом модуле предусмотрен CSV.</span><small>API: не подключён · CSV: импорт</small></article>
   <article className="panel"><b>FXCM</b><span>Официально описаны FIX, Java и ForexConnect. Их совместимость с Vercel не подтверждена; пока используется CSV.</span><small>API: не проверен · CSV: импорт</small></article>
   <article className="panel"><b>FTMO</b><span>Подтверждённого публичного API FTMO для котировок нет. История сделок загружается из CSV.</span><small>API: не подключён · CSV: импорт</small></article>
  </div>}
  {shown("import")&&<section className="panel form-panel"><h2>{t("Импорт истории сделок")}</h2><p className="helper"><b>{t("Статус проверки CSV")}: {t("Не проверен")}.</b> {t("Функция импорта сохранена, но ещё не проверена на реальных файлах OANDA, FXCM и FTMO. Проверка перенесена на последний этап.")}</p><div className="settings-grid">
   <label>{t("Источник")}<select value={source} onChange={e=>{setSource(e.target.value);setPreview([]);}}><option>OANDA</option><option>FXCM</option><option>FTMO</option></select></label>
   <label>{t("CSV-файл")}<input type="file" accept=".csv,text/csv" onChange={e=>read(e.target.files?.[0])}/><small>{fileName||"Файл не выбран"}</small></label>
  </div><p className="helper">Поддерживаются разделители запятая, точка с запятой и табуляция. Можно вручную сопоставить заголовки CSV с полями журнала. Обязательны дата, инструмент, направление, вход и выход.</p>
  <div className="settings-actions"><button className="secondary" disabled={!csv||busy} onClick={makePreview}><RefreshCw size={14}/> {t("Прочитать колонки")}</button></div>
  {headers.length>0&&<div className="csv-mapping"><b>{t("Сопоставление колонок")}</b><div className="settings-grid">{fields.map(([key,label,required])=><label key={key}>{label}{required?" *":""}<select value={mapping[key]||""} onChange={e=>{setMapping(v=>({...v,[key]:e.target.value}));setPreview([]);}}><option value="">Не выбрано</option>{headers.map(h=><option key={h} value={h}>{h}</option>)}</select></label>)}</div><button className="secondary" disabled={busy} onClick={makePreview}>{t("Проверить предпросмотр")}</button></div>}
  <div className="settings-actions"><button className="primary" disabled={!preview.length||busy} onClick={commit}><Upload size={14}/> {t("Импортировать в журнал")}</button></div>
  {message&&<p className="customizer-message">{message}</p>}
  {preview.length>0&&<div className="csv-preview"><div className="panel-head"><b>{t("Предпросмотр")} · {total} строк · пропущено: {skipped}</b><span>Показаны первые {Math.min(10,preview.length)}</span></div><div className="table-scroll"><table><thead><tr><th>Дата</th><th>Инструмент</th><th>Сторона</th><th>Вход</th><th>Выход</th><th>R</th></tr></thead><tbody>{preview.slice(0,10).map(x=><tr key={x.fingerprint}><td>{formatSiteDate(x.date)}</td><td>{x.instrument}</td><td>{x.direction}</td><td>{x.entry}</td><td>{x.exit}</td><td>{x.resultR??"—"}</td></tr>)}</tbody></table></div></div>}
  </section>}
  {shown("connection")&&<section className="panel"><h2>{t("Статус подключения")}</h2><p>CSV-импорт сам по себе не означает подключение к счёту. Ни один источник не отмечается как «подключён» без успешной проверки API.</p></section>}
  <ProviderCatalogManager />
  <BlockAIAnalysis moduleKey="data" title="AI-анализ поставщиков данных" context={JSON.stringify({status:"Только справочник поставщиков. Ни один источник не подключён.",csvSource:source,importedRows:preview})} />
  {showCustomizer&&<ModuleBlockCustomizer moduleKey="providers" title="Настроить поставщиков данных" defaults={moduleDefaults} onClose={()=>setShowCustomizer(false)}/>}
 </div>;
}
