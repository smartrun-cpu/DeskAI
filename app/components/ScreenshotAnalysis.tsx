"use client";

import { t } from "@/lib/i18n";
import { formatSiteDateTime } from "@/lib/site-format";
import { FormEvent, useEffect, useRef, useState } from "react";
import { FileImage, History, LoaderCircle, Upload, X, SlidersHorizontal } from "lucide-react";
import WorkspaceCustomizer from "./WorkspaceCustomizer";
import BlockAIAnalysis from "./BlockAIAnalysis";
import { mergeWorkspaceConfig } from "@/lib/workspace-config";
import ModuleBlockCustomizer,{useModuleBlocks,ModuleBlock} from "./ModuleBlockCustomizer";

type Analysis = {
  id: string; screenshot_name: string; mime_type: string; model_name: string;
  instrument: string; timeframe: string; screenshot_count: number;
  analysis_text: string; created_at: string; screenshot_metadata?:{chartType:string;timeframe:string}[];
};

const MAX_TOTAL_BYTES = 4 * 1024 * 1024;

async function compressImage(file: File, targetBytes: number): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2200 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Браузер не смог обработать изображение.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  let blob: Blob | null = null;
  for (const quality of [0.9, 0.84, 0.78, 0.7, 0.62, 0.54]) {
    blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", quality));
    if (blob && blob.size <= targetBytes) break;
  }
  if (!blob) throw new Error("Не удалось сжать изображение.");
  if (blob.size > targetBytes) {
    const smaller = document.createElement("canvas");
    smaller.width = Math.max(1, Math.round(canvas.width * 0.75));
    smaller.height = Math.max(1, Math.round(canvas.height * 0.75));
    const smallerContext = smaller.getContext("2d");
    if (!smallerContext) throw new Error("Не удалось уменьшить изображение.");
    smallerContext.drawImage(canvas, 0, 0, smaller.width, smaller.height);
    blob = await new Promise((resolve) => smaller.toBlob(resolve, "image/webp", 0.5));
  }
  if (!blob || blob.size > targetBytes) throw new Error("Изображение слишком большое даже после сжатия.");
  return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp", { type: "image/webp" });
}

const moduleDefaults:ModuleBlock[]=[{id:"form",label:"Форма нового разбора",visible:true,order:0},{id:"result",label:"Последний результат",visible:true,order:1},{id:"history",label:"История разборов",visible:true,order:2}];
export default function ScreenshotAnalysis() {
  const [showModuleCustomizer,setShowModuleCustomizer]=useState(false);
  const moduleBlocks=useModuleBlocks("screenshots",moduleDefaults);
  const moduleShown=(id:string)=>moduleBlocks.find(x=>x.id===id)?.visible!==false;
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);\n  const [fileMeta,setFileMeta]=useState<{chartType:string;timeframe:string}[]>([]);
  const [instrument, setInstrument] = useState("DAX40");
  const [timeframe, setTimeframe] = useState("15m");
  const [items, setItems] = useState<Analysis[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [latest, setLatest] = useState<Analysis | null>(null);
  const [timeframes,setTimeframes]=useState(["MN","W1","D1","H4","H1","M15"]);
  const [instruments,setInstruments]=useState(["DAX40","NASDAQ100","SP500","GOLD","EURUSD","BTCUSD"]);
  const [showCustomizer,setShowCustomizer]=useState(false);

  useEffect(() => {
    const loadConfig=()=>fetch("/api/data/settings",{cache:"no-store"}).then(async r=>{if(!r.ok)throw new Error("settings");return r.json();}).then(data=>{const row=(data.settings||[]).find((x:{setting_key:string})=>x.setting_key==="workspace_customization");const config=mergeWorkspaceConfig(row?.setting_value);const list=config.screenshotTimeframes.filter(x=>x.visible).sort((a,b)=>a.order-b.order).map(x=>x.label);const symbols=config.instrumentCatalog.filter(x=>x.visible).sort((a,b)=>a.order-b.order).map(x=>x.label);if(list.length){setTimeframes(list);setTimeframe(current=>list.includes(current)?current:list[0]);}if(symbols.length){setInstruments(symbols);setInstrument(current=>symbols.includes(current)?current:symbols[0]);}}).catch(()=>{});
    loadConfig();window.addEventListener("deskai:workspace-customization-updated",loadConfig);
    fetch("/api/ai/screenshot-analysis")
      .then(async (response) => {
        if (!response.ok) throw new Error("Не удалось загрузить историю.");
        const data = await response.json();
        setItems(Array.isArray(data.items) ? data.items : []);
      })
      .catch(() => setError("История анализа пока недоступна."));
    return()=>window.removeEventListener("deskai:workspace-customization-updated",loadConfig);
  }, []);

  function chooseFiles(selected: FileList | null) {
    const next = Array.from(selected || []);
    if (next.length > 6) { setError("Можно выбрать не больше 6 скриншотов."); return; }
    setError("");
    setFiles(next);setFileMeta(next.map(()=>({chartType:"candlestick",timeframe})));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (files.length < 1 || files.length > 6 || busy) return;
    setBusy(true); setError(""); setLatest(null);
    try {
      const compressed: File[] = [];
      const targetPerImage = Math.floor(MAX_TOTAL_BYTES / files.length);
      for (const file of files) compressed.push(await compressImage(file, targetPerImage));
      if (compressed.reduce((sum, file) => sum + file.size, 0) > MAX_TOTAL_BYTES) {
        throw new Error("После сжатия общий размер всё ещё превышает 4 МБ.");
      }
      const body = new FormData();
      compressed.forEach((file) => body.append("screenshots", file));\n      body.set("screenshotsMeta",JSON.stringify(fileMeta));
      body.set("instrument", instrument);
      body.set("timeframe", timeframe);
      const response = await fetch("/api/ai/screenshot-analysis", { method: "POST", body });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не удалось выполнить анализ.");
      setLatest(data.item);
      setItems((current) => [data.item, ...current.filter((item) => item.id !== data.item.id)].slice(0, 20));
      setFiles([]);setFileMeta([]);
      if (inputRef.current) inputRef.current.value = "";
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Произошла ошибка.");
    } finally { setBusy(false); }
  }

  return (
    <>
      <div className="page-heading"><div><div className="eyebrow">AI VISUAL REVIEW</div><h1>{t("Анализ скриншотов")}</h1><p>Учебное сопоставление до шести изображений. Для каждого можно указать тип графика и таймфрейм.</p></div><div className="journal-actions"><button className="secondary" onClick={()=>setShowCustomizer(true)}><SlidersHorizontal size={15}/> {t("Настроить списки")}</button><button className="secondary" onClick={()=>setShowModuleCustomizer(true)}>{t("Настроить блоки")}</button></div></div>
      <div className="notice"><FileImage size={18}/><div><b>Приватность и ограничения</b><span>Изображения сжимаются в браузере и передаются AI-провайдеру с серверной стороны. В Supabase сохраняются только текст разбора и метаданные. Лимит: 10 запросов в день. Это учебное описание, не торговый сигнал.</span></div></div>
      {moduleShown("form")&&<section className="panel form-panel">
        <h2>{t("Новый разбор")}</h2>
        <form onSubmit={submit}>
          <div className="screenshot-fields">
            <label>Инструмент<select value={instrument} onChange={(event) => setInstrument(event.target.value)}>
              {instruments.map(symbol=><option key={symbol} value={symbol}>{symbol}</option>)}
            </select></label>
            <label>Таймфрейм<select value={timeframe} onChange={(event) => setTimeframe(event.target.value)}>
              {timeframes.map(frame=><option key={frame} value={frame}>{frame}</option>)}<option value="unknown">Неизвестен</option>
            </select></label>
          </div>
          <label className="screenshot-drop"><Upload size={20}/><span>{files.length ? `Выбрано скриншотов: ${files.length}` : "Выбери от 1 до 6 скриншотов"}</span><small>PNG, JPEG или WebP. Сжатие в браузере, общий размер до 4 МБ.</small>
            <input ref={inputRef} type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={(event) => chooseFiles(event.target.files)} />
          </label>
          {files.length > 0 && <div className="screenshot-selected">{files.map((file, index) => <div key={file.name + index} style={{display:"grid",gridTemplateColumns:"minmax(120px,1fr) minmax(130px,1fr) minmax(100px,1fr) auto",gap:8,alignItems:"center"}}><span>{file.name}</span><label>Тип графика<select value={fileMeta[index]?.chartType||"other"} onChange={e=>setFileMeta(v=>v.map((x,i)=>i===index?{...x,chartType:e.target.value}:x))}><option value="candlestick">Свечной</option><option value="line">Линейный</option><option value="tpo">TPO / Market Profile</option><option value="footprint">Кластерный / Footprint</option><option value="other">Другой</option></select></label><label>Таймфрейм<select value={fileMeta[index]?.timeframe||"Не указан"} onChange={e=>setFileMeta(v=>v.map((x,i)=>i===index?{...x,timeframe:e.target.value}:x))}>{timeframes.map(frame=><option key={frame}>{frame}</option>)}<option>Не указан</option></select></label><button type="button" aria-label="Удалить файл" onClick={() => {setFiles(v=>v.filter((_,i)=>i!==index));setFileMeta(v=>v.filter((_,i)=>i!==index));}}><X size={14}/></button></div>)}</div>}
          <div className="form-actions"><button className="primary" type="submit" disabled={files.length === 0 || busy}>{busy ? <><LoaderCircle size={16} className="spin"/> Сжатие и анализ...</> : <><FileImage size={16}/> Разобрать изображения</>}</button></div>
        </form>
        {error && <p role="alert" className="screenshot-error">{error}</p>}
      </section>}
      {moduleShown("result")&&latest && <section className="panel screenshot-result"><div className="panel-head"><div><h2>Результат</h2><p>{latest.screenshot_name} · {latest.instrument} · {latest.timeframe} · {latest.model_name}{latest.screenshot_metadata?.length?" · "+latest.screenshot_metadata.map((x,i)=>"№"+(i+1)+" "+x.chartType+"/"+x.timeframe).join(", "):""}</p></div><span className="status-pill">Сохранено</span></div><pre>{latest.analysis_text}</pre></section>}
      {moduleShown("history")&&<section className="panel">
        <div className="panel-head"><div><h2>{t("История")}</h2><p>Последние 20 сохранённых разборов</p></div><History size={17} className="muted"/></div>
        {items.length === 0 ? <div className="empty-state"><History size={24}/><b>Сохранённых разборов пока нет</b><span>После анализа результат появится здесь.</span></div> :
          <div className="screenshot-history">{items.map((item) => <article key={item.id}><div><b>{item.screenshot_name}</b><small>{item.instrument} · {item.timeframe} · {item.screenshot_count} изображ. · {formatSiteDateTime(item.created_at)}</small></div><details><summary>Показать разбор</summary><pre>{item.analysis_text}</pre></details></article>)}</div>}
      </section>}
      <BlockAIAnalysis moduleKey="screenshots" title="Дополнительный AI-анализ" context={JSON.stringify({instrument,timeframe,history:items.slice(0,10),latest})} />
      {showCustomizer&&<WorkspaceCustomizer scope="screenshots" onClose={()=>setShowCustomizer(false)}/>}
      {showModuleCustomizer&&<ModuleBlockCustomizer moduleKey="screenshots" title="Настроить анализ скриншотов" defaults={moduleDefaults} onClose={()=>setShowModuleCustomizer(false)}/>}
    </>
  );
}
