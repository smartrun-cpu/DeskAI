"use client";

import { t } from "@/lib/i18n";
import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from "react";
import { Download, Plus, Search, Trash2, X, SlidersHorizontal } from "lucide-react";
import WorkspaceCustomizer from "./WorkspaceCustomizer";
import BlockAIAnalysis from "./BlockAIAnalysis";
import { DEFAULT_WORKSPACE_CONFIG, mergeWorkspaceConfig, WorkspaceConfig, ConfigItem } from "@/lib/workspace-config";
import { siteToday, formatSiteDate } from "@/lib/site-format";

type JournalEntry = {
  id:string; date:string; instrument:string; direction:"Long"|"Short"; setup:string;
  entry:number|null; stop:number|null; exit:number|null; resultR:number|null; notes:string;
  customFields?:Record<string,unknown>;
};
const STORAGE_KEY="trading-desk-paper-journal-v1";
const today=siteToday;
const fmtR=(value:number|null)=>value===null?"—":`${value>0?"+":""}${value.toFixed(2)}R`;
const builtinIds=new Set(["date","instrument","direction","setup","entry","stop","exit","resultR","notes"]);
function csvCell(value:unknown){let text=String(value??"");if(typeof value==="string"&&/^[=+@\\t\\r]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';}
function renderCustomInput(field:ConfigItem,value:unknown,onChange:(value:unknown)=>void){
  const common={value:String(value??""),onChange:(e:ChangeEvent<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>)=>onChange(field.type==="checkbox"?(e.target as HTMLInputElement).checked:e.target.value)};
  if(field.type==="checkbox")return <input type="checkbox" checked={Boolean(value)} onChange={e=>onChange(e.target.checked)}/>;
  if(field.type==="select")return <select {...common}><option value="">Не выбрано</option>{(field.options||[]).map(option=><option key={option} value={option}>{option}</option>)}</select>;
  if(field.type==="textarea")return <textarea rows={2} {...common}/>;
  return <input type={field.type==="number"?"number":field.type==="date"?"date":field.type==="url"?"url":"text"} step={field.type==="number"?"any":undefined} {...common}/>;
}
export default function TradeJournal(){
  const [entries,setEntries]=useState<JournalEntry[]>([]);
  const [ready,setReady]=useState(false);
  const [showForm,setShowForm]=useState(false);
  const [showCustomizer,setShowCustomizer]=useState(false);
  const [config,setConfig]=useState<WorkspaceConfig>(DEFAULT_WORKSPACE_CONFIG);
  const [query,setQuery]=useState("");
  const [resultFilter,setResultFilter]=useState("all");
  const [date,setDate]=useState(today);
  const [instrument,setInstrument]=useState("");
  const [direction,setDirection]=useState<"Long"|"Short">("Long");
  const [setup,setSetup]=useState("");
  const [entryPrice,setEntryPrice]=useState("");
  const [stopPrice,setStopPrice]=useState("");
  const [exitPrice,setExitPrice]=useState("");
  const [manualR,setManualR]=useState("");
  const [notes,setNotes]=useState("");
  const [customFields,setCustomFields]=useState<Record<string,unknown>>({});
  const [formError,setFormError]=useState("");
  const [syncStatus,setSyncStatus]=useState("Подключение к облачному хранилищу...");
  const visibleFields=config.journalFields.filter(x=>x.visible).sort((a,b)=>a.order-b.order);
  const field=(id:string)=>config.journalFields.find(x=>x.id===id);
  const shown=(id:string)=>field(id)?.visible!==false;
  const label=(id:string,fallback:string)=>field(id)?.label||fallback;

  useEffect(()=>{
    let active=true;
    const loadConfig=()=>fetch("/api/data/settings",{cache:"no-store"}).then(async r=>{if(!r.ok)throw new Error("settings");return r.json();}).then(data=>{const row=(data.settings||[]).find((x:{setting_key:string})=>x.setting_key==="workspace_customization");if(active)setConfig(mergeWorkspaceConfig(row?.setting_value));}).catch(()=>{});
    loadConfig();window.addEventListener("deskai:workspace-customization-updated",loadConfig);
    async function initialize(){
      let localEntries:JournalEntry[]=[];
      try{const stored=localStorage.getItem(STORAGE_KEY);const parsed=stored?JSON.parse(stored):[];if(Array.isArray(parsed))localEntries=parsed;}catch{localEntries=[];}
      try{
        const response=await fetch("/api/data/journal",{cache:"no-store"});
        if(!response.ok){const problem=await response.json().catch(()=>({}));throw new Error(problem.error||`Ошибка загрузки (${response.status}).`);}
        const data=await response.json() as {entries:JournalEntry[]};
        const remote=Array.isArray(data.entries)?data.entries:[];
        const remoteIds=new Set(remote.map(x=>x.id));
        const missing=localEntries.filter(x=>!remoteIds.has(x.id));
        const migrated=await Promise.all(missing.map(async item=>(await fetch("/api/data/journal",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(item)})).ok));
        const combined=new Map<string,JournalEntry>();localEntries.forEach(x=>combined.set(x.id,x));remote.forEach(x=>combined.set(x.id,x));
        if(active){setEntries(Array.from(combined.values()).sort((a,b)=>b.date.localeCompare(a.date)));setSyncStatus(migrated.every(Boolean)?"Синхронизация с Supabase включена.":"Часть локальных записей пока не удалось перенести. Они сохранены в браузере.");}
      }catch(reason){if(active){setEntries(localEntries);setSyncStatus(`Ошибка загрузки облачных записей: ${reason instanceof Error?reason.message:"неизвестная ошибка"}. Локальная копия показана отдельно.`);}}
      finally{if(active)setReady(true);}
    }
    initialize();return()=>{active=false;window.removeEventListener("deskai:workspace-customization-updated",loadConfig);};
  },[]);
  useEffect(()=>{if(ready)localStorage.setItem(STORAGE_KEY,JSON.stringify(entries));},[entries,ready]);

  const filtered=useMemo(()=>entries.filter(item=>{
    const haystack=[item.instrument,item.setup,item.notes,item.direction,...Object.values(item.customFields||{}).map(String)].join(" ").toLowerCase();
    const matches=haystack.includes(query.toLowerCase());
    const matchesResult=resultFilter==="all"||(resultFilter==="win"&&(item.resultR??0)>0)||(resultFilter==="loss"&&(item.resultR??0)<0)||(resultFilter==="flat"&&item.resultR===0);
    return matches&&matchesResult;
  }).sort((a,b)=>b.date.localeCompare(a.date)),[entries,query,resultFilter]);
  const wins=entries.filter(x=>x.resultR!==null&&x.resultR>0).length;
  const losses=entries.filter(x=>x.resultR!==null&&x.resultR<0).length;
  const measured=entries.filter(x=>x.resultR!==null);
  const averageR=measured.length?measured.reduce((sum,x)=>sum+(x.resultR??0),0)/measured.length:null;
  const winRate=wins+losses?(wins/(wins+losses))*100:0;

  async function addEntry(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if((shown("instrument")&&!instrument.trim())||(shown("setup")&&!setup.trim())||(shown("date")&&!date)){
      setFormError("Заполни обязательные поля, которые отображаются в форме.");return;
    }
    const entry=shown("entry")&&entryPrice.trim()?Number(entryPrice):null;
    const stop=shown("stop")&&stopPrice.trim()?Number(stopPrice):null;
    const exit=shown("exit")&&exitPrice.trim()?Number(exitPrice):null;
    if([entry,stop,exit].some(x=>x!==null&&!Number.isFinite(x))){setFormError("Проверь числовые значения.");return;}
    const allPrices=entry!==null&&stop!==null&&exit!==null;
    let resultR:number|null=null;
    if(allPrices){
      const risk=direction==="Long"?entry!-stop!:stop!-entry!;
      const reward=direction==="Long"?exit!-entry!:entry!-exit!;
      if(risk>0)resultR=reward/risk;
      else {setFormError("Автоматический расчёт R невозможен: расстояние между входом и стопом должно быть больше нуля. Укажи R вручную или оставь пустым.");return;}
    }else if(shown("resultR")&&manualR.trim()){
      const parsed=Number(manualR);if(!Number.isFinite(parsed)){setFormError("Проверь ручное значение R.");return;}resultR=parsed;
    }
    const next:JournalEntry={id:crypto.randomUUID(),date:shown("date")?date:today(),instrument:shown("instrument")?instrument.trim().toUpperCase():"",direction,setup:shown("setup")?setup.trim():"",entry,stop,exit,resultR,notes:shown("notes")?notes.trim():"",customFields};
    setEntries(current=>[next,...current]);setSyncStatus("Сохраняю запись в Supabase...");
    try{const response=await fetch("/api/data/journal",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(next)});if(!response.ok){const problem=await response.json().catch(()=>({}));throw new Error(problem.error||`Ошибка сохранения (${response.status}).`);}setSyncStatus("Запись сохранена в Supabase.");}
    catch(reason){setSyncStatus(`Ошибка облачного сохранения: ${reason instanceof Error?reason.message:"неизвестная ошибка"}. Запись пока только в этом браузере.`);}
    setInstrument("");setSetup("");setEntryPrice("");setStopPrice("");setExitPrice("");setManualR("");setNotes("");setCustomFields({});setFormError("");setShowForm(false);
  }
  function exportCsv(){
    const headers=["Date","Instrument","Direction","Setup","Entry","Stop","Exit","Result R","Notes",...config.journalFields.filter(x=>!x.builtin).map(x=>x.label)];
    const rows=filtered.map(item=>[item.date,item.instrument,item.direction,item.setup,item.entry,item.stop,item.exit,item.resultR,item.notes,...config.journalFields.filter(x=>!x.builtin).map(x=>item.customFields?.[x.id]??"")]);
    const csv=[headers,...rows].map(row=>row.map(csvCell).join(",")).join("\r\n");
    const url=URL.createObjectURL(new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8"}));const link=document.createElement("a");link.href=url;link.download="deskai-journal.csv";link.click();URL.revokeObjectURL(url);
  }
  async function removeEntry(id:string){try{const response=await fetch(`/api/data/journal?id=${encodeURIComponent(id)}`,{method:"DELETE"});if(!response.ok)throw new Error("Delete failed");setEntries(current=>current.filter(x=>x.id!==id));setSyncStatus("Запись удалена.");}catch(reason){setSyncStatus(`Ошибка удаления из облака: ${reason instanceof Error?reason.message:"неизвестная ошибка"}. Запись не удалена.`);}}

  return <>
    <div className="page-heading"><div><div className="eyebrow">REVIEW & LEARNING</div><h1>{t("Trade Journal")}</h1><p>Журнал учебных сценариев и демо-записей с облачной синхронизацией.</p></div>
      <div className="journal-actions"><button className="secondary" onClick={()=>setShowCustomizer(true)}><SlidersHorizontal size={15}/> {t("Настроить")}</button><button className="secondary" onClick={exportCsv} disabled={!filtered.length}><Download size={15}/> {t("Экспорт CSV")}</button><button className="primary" onClick={()=>setShowForm(v=>!v)}><Plus size={16}/> {t("Новая запись")}</button></div>
    </div>
    <div className="notice"><span className="notice-mark">i</span><div><b>Статус хранения</b><span>{syncStatus} Локальная копия сохраняется как резервная.</span></div></div>
    <div className="journal-stats">
      <div className="stat-card"><div className="stat-label">{t("Всего записей")}</div><div className="stat-value">{entries.length}</div><div className="stat-change neutral">Учебные наблюдения</div></div>
      <div className="stat-card"><div className="stat-label">{t("Положительные")}</div><div className="stat-value">{wins}</div><div className="stat-change up">Результат выше 0R</div></div>
      <div className="stat-card"><div className="stat-label">{t("Отрицательные")}</div><div className="stat-value">{losses}</div><div className="stat-change down">Результат ниже 0R</div></div>
      <div className="stat-card"><div className="stat-label">{t("Средний результат")}</div><div className="stat-value">{fmtR(averageR)}</div><div className="stat-change neutral">По {measured.length} записям с указанным R</div></div>
    </div>
    <div className="journal-summary"><span>Доля положительных результатов</span><b>{wins+losses?`${winRate.toFixed(1)}%`:"—"}</b><div className="summary-track"><i style={{width:`${winRate}%`}}/></div></div>
    {showForm&&<section className="panel journal-form-panel"><div className="panel-head"><div><h2>{t("Новая запись")}</h2><p>Поля можно включать и скрывать в настройках блока</p></div><button className="icon-btn" onClick={()=>setShowForm(false)} aria-label="Закрыть"><X size={17}/></button></div>
      <form onSubmit={addEntry}><div className="journal-form-grid">
        {shown("date")&&<label>{label("date","Дата")}<input type="date" value={date} onChange={e=>setDate(e.target.value)} required/></label>}
        {shown("instrument")&&<label>{label("instrument","Инструмент")}<input list="journal-instruments" value={instrument} onChange={e=>setInstrument(e.target.value)} placeholder="Например, DAX40" required/><datalist id="journal-instruments">{config.instrumentCatalog.filter(x=>x.visible).sort((a,b)=>a.order-b.order).map(x=><option key={x.id} value={x.label}/>)}</datalist></label>}
        {shown("direction")&&<label>{label("direction","Направление")}<select value={direction} onChange={e=>setDirection(e.target.value as "Long"|"Short")}><option value="Long">Long</option><option value="Short">Short</option></select></label>}
        {shown("setup")&&<label>{label("setup","Сетап")}<input list="journal-setups" value={setup} onChange={e=>setSetup(e.target.value)} placeholder="Выбери или введи свой" required/><datalist id="journal-setups">{config.listsByBlock.journal.setups.map(x=><option key={x} value={x}/>)}</datalist></label>}
        {shown("entry")&&<label>{label("entry","Вход")}<input type="number" step="any" value={entryPrice} onChange={e=>setEntryPrice(e.target.value)} placeholder="Необязательно"/></label>}
        {shown("stop")&&<label>{label("stop","Стоп")}<input type="number" step="any" value={stopPrice} onChange={e=>setStopPrice(e.target.value)} placeholder="Необязательно"/></label>}
        {shown("exit")&&<label>{label("exit","Выход")}<input type="number" step="any" value={exitPrice} onChange={e=>setExitPrice(e.target.value)} placeholder="Необязательно"/></label>}
        {shown("resultR")&&<label>{label("resultR","Результат R")}<input type="number" step="any" value={manualR} onChange={e=>setManualR(e.target.value)} placeholder="Вручную, если нет всех трёх цен"/></label>}
        {shown("notes")&&<label className="journal-note-field">{label("notes","Заметки")}<textarea value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Контекст и наблюдения..." rows={3}/></label>}
        {visibleFields.filter(x=>!builtinIds.has(x.id)).map(item=><label key={item.id}>{item.label}{renderCustomInput(item,customFields[item.id],value=>setCustomFields(current=>({...current,[item.id]:value})))}</label>)}
      </div>
      <p className="helper">R рассчитывается автоматически только при заполненных входе, стопе и выходе. Иначе можно указать R вручную или оставить пустым. Пустое значение не попадёт в статистику как 0R.</p>
      {formError&&<p className="form-error">{formError}</p>}<div className="form-actions"><button type="button" className="secondary" onClick={()=>setShowForm(false)}>Отмена</button><button type="submit" className="primary">{t("Сохранить запись")}</button></div></form>
    </section>}
    <section className="panel journal-table-panel"><div className="journal-toolbar"><div><h2>{t("История")}</h2><p>{filtered.length} из {entries.length} записей</p></div><div className="journal-filters"><label className="search-field"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Поиск по записям"/></label><select value={resultFilter} onChange={e=>setResultFilter(e.target.value)}><option value="all">{t("Все результаты")}</option><option value="win">{t("Положительные")}</option><option value="loss">{t("Отрицательные")}</option><option value="flat">Без изменения</option></select></div></div>
      {!ready?<div className="empty-state">Загрузка журнала...</div>:filtered.length===0?<div className="empty-state"><b>{entries.length?"Ничего не найдено":"Записей пока нет"}</b><span>{entries.length?"Измени фильтр или поиск.":"Добавь первую учебную запись."}</span></div>:
      <div className="journal-table-wrap"><table className="journal-table"><thead><tr>{["Дата","Инструмент","Направление","Сетап","Вход / Стоп / Выход","Результат",...config.journalFields.filter(x=>!x.builtin&&x.visible).map(x=>x.label)," "].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>
        {filtered.map(item=><tr key={item.id}><td>{formatSiteDate(item.date)}</td><td><b>{item.instrument||"—"}</b></td><td>{item.direction}</td><td>{item.setup}<small className="journal-notes">{item.notes}</small></td><td className="price-cell">{item.entry??"—"} / {item.stop??"—"} / {item.exit??"—"}</td><td><b className={item.resultR===null?"result-flat":item.resultR>0?"result-positive":item.resultR<0?"result-negative":"result-flat"}>{fmtR(item.resultR)}</b></td>
          {config.journalFields.filter(x=>!x.builtin&&x.visible).map(x=><td key={x.id}>{String(item.customFields?.[x.id]??"—")}</td>)}<td><button className="delete-entry" onClick={()=>removeEntry(item.id)} aria-label="Удалить запись"><Trash2 size={15}/></button></td></tr>)}
      </tbody></table></div>}
    </section>
    <BlockAIAnalysis moduleKey="journal" title="AI-анализ Trade Journal" context={JSON.stringify({entries:filtered,statistics:{count:filtered.length}})} />
    <p className="journal-footnote">Пустые значения R исключены из статистики. Поля, скрытые в настройках, остаются в старых записях и не удаляют сохранённые данные.</p>
    {showCustomizer&&<WorkspaceCustomizer scope="journal" onClose={()=>setShowCustomizer(false)}/>}
  </>;
}
