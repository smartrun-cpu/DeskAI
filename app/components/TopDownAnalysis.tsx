"use client";

import { t } from "@/lib/i18n";
import { formatSiteDateTime } from "@/lib/site-format";
import { useEffect, useState } from "react";
import { ClipboardList, RotateCcw, Save, ShieldCheck, SlidersHorizontal } from "lucide-react";
import WorkspaceCustomizer from "./WorkspaceCustomizer";
import BlockAIAnalysis from "./BlockAIAnalysis";
import { mergeWorkspaceConfig } from "@/lib/workspace-config";

type Frame = { timeframe: string; bias: string; structure: string; levels: string; notes: string; customFields?: Record<string,string> };
type Analysis = { id: string; title: string; date: string; frames: Frame[]; summary: string; instrument?: string };

const defaults: Frame[] = ["MN","W1","D1","H4","H1","M15"].map(timeframe=>({timeframe,bias:"",structure:"",levels:"",notes:""}));
const STORAGE_KEY = "trading-desk-topdown-v1";

export default function TopDownAnalysis() {
  const [title, setTitle] = useState("Разбор рынка");
  const [instrument,setInstrument]=useState("");
  const [frames, setFrames] = useState<Frame[]>(defaults);
  const [summary, setSummary] = useState("");
  const [saved, setSaved] = useState<Analysis[]>([]);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("");
  const [syncStatus, setSyncStatus] = useState("Подключение к облачному хранилищу...");
  const [showCustomizer,setShowCustomizer]=useState(false);
  const [workspaceConfig,setWorkspaceConfig]=useState(mergeWorkspaceConfig(null));

  useEffect(()=>{
    let active=true;
    const loadConfig=()=>fetch("/api/data/settings",{cache:"no-store"}).then(async r=>{if(!r.ok)throw new Error("settings");return r.json();}).then(data=>{const row=(data.settings||[]).find((x:{setting_key:string})=>x.setting_key==="workspace_customization");const config=mergeWorkspaceConfig(row?.setting_value);if(active){setWorkspaceConfig(config);const symbols=config.instrumentCatalog.filter(x=>x.visible).sort((a,b)=>a.order-b.order).map(x=>x.label);if(symbols.length)setInstrument(current=>symbols.includes(current)?current:symbols[0]);const timeframes=config.topdownTimeframes.filter(x=>x.visible).sort((a,b)=>a.order-b.order);if(timeframes.length)setFrames(timeframes.map(x=>({timeframe:x.label,bias:"",structure:"",levels:"",notes:""})));}}).catch(()=>{});
    loadConfig();window.addEventListener("deskai:workspace-customization-updated",loadConfig);
    return()=>{active=false;window.removeEventListener("deskai:workspace-customization-updated",loadConfig);};
  },[]);

  useEffect(() => {
    let active = true;
    async function initialize() {
      let localAnalyses: Analysis[] = [];
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        const data = raw ? JSON.parse(raw) : [];
        if (Array.isArray(data)) localAnalyses = data;
      } catch { localAnalyses = []; }

      try {
        const response = await fetch("/api/data/topdown", { cache: "no-store" });
        if (!response.ok) { const problem = await response.json().catch(() => ({})); throw new Error(problem.error || `Ошибка загрузки (${response.status}).`); }
        const data = await response.json() as { analyses: Analysis[] };
        const remote = Array.isArray(data.analyses) ? data.analyses : [];
        const remoteIds = new Set(remote.map((item) => item.id));
        const missing = localAnalyses.filter((item) => !remoteIds.has(item.id));
        const migrated = await Promise.all(missing.map(async (item) => {
          const result = await fetch("/api/data/topdown", {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(item)
          });
          return result.ok;
        }));
        const combined = new Map<string, Analysis>();
        localAnalyses.forEach((item) => combined.set(item.id, item));
        remote.forEach((item) => combined.set(item.id, item));
        if (active) {
          setSaved(Array.from(combined.values()).sort((a, b) => b.date.localeCompare(a.date)));
          setSyncStatus(migrated.every(Boolean) ? "Синхронизация с Supabase включена." : "Часть локальных разборов пока не удалось перенести. Они сохранены в браузере.");
        }
      } catch (reason) {
        if (active) {
          setSaved(localAnalyses);
          setSyncStatus(`Ошибка загрузки облачных разборов: ${reason instanceof Error ? reason.message : "неизвестная ошибка"}. Локальная копия показана отдельно.`);
        }
      } finally {
        if (active) setReady(true);
      }
    }
    initialize();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (ready) localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  }, [saved, ready]);

  function updateFrame(index: number, field: keyof Frame, value: string) {
    setFrames((current) => current.map((frame, i) => i === index ? { ...frame, [field]: value } : frame));
  }

  async function saveAnalysis() {
    const hasContent = frames.some((frame) => frame.bias || frame.structure || frame.levels || frame.notes || Object.values(frame.customFields||{}).some(Boolean)) || summary.trim();
    if (!hasContent) {
      setMessage("Добавь хотя бы одно наблюдение перед сохранением.");
      return;
    }
    const record: Analysis = {
      id: crypto.randomUUID(),
      title: title.trim() || "Разбор рынка",
      instrument,
      date: new Date().toISOString(),
      frames,
      summary: summary.trim()
    };
    setSaved((current) => [record, ...current]);
    setMessage("Сохраняю разбор...");
    try {
      const response = await fetch("/api/data/topdown", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(record)
      });
      if (!response.ok) { const problem = await response.json().catch(() => ({})); throw new Error(problem.error || `Ошибка сохранения (${response.status}).`); }
      setMessage("Разбор сохранён в Supabase.");
      setSyncStatus("Синхронизация с Supabase включена.");
    } catch (reason) {
      const detail = reason instanceof Error ? reason.message : "неизвестная ошибка";
      setMessage(`Ошибка облачного сохранения: ${detail}`);
      setSyncStatus("Разбор пока сохранён только в этом браузере.");
    }
  }

  function loadAnalysis(record: Analysis) {
    setTitle(record.title);
    setInstrument(record.instrument||"");
    setFrames(record.frames);
    setSummary(record.summary);
    setMessage("Загружен сохранённый разбор.");
  }

  function resetForm() {
    setTitle("Разбор рынка");
    setFrames(workspaceConfig.topdownTimeframes.filter(x=>x.visible).sort((a,b)=>a.order-b.order).map(x=>({timeframe:x.label,bias:"",structure:"",levels:"",notes:""})));
    setSummary("");
    setMessage("");
  }

  async function deleteAnalysis(id: string) {
    try {
      const response = await fetch(`/api/data/topdown?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Delete failed");
      setSaved((current) => current.filter((item) => item.id !== id));
      setSyncStatus("Разбор удалён.");
    } catch (reason) {
      setSyncStatus(`Ошибка удаления из облака: ${reason instanceof Error ? reason.message : "неизвестная ошибка"}. Запись не удалена.`);
    }
  }

  return <>
    <div className="page-heading"><div><div className="eyebrow">MULTI-TIMEFRAME WORKSPACE</div><h1>{t("Top-Down Analysis")}</h1><p>Последовательный разбор контекста от старшего таймфрейма к младшему.</p></div><div className="journal-actions"><button className="secondary" onClick={()=>setShowCustomizer(true)}><SlidersHorizontal size={15}/> {t("Настроить")}</button><button className="primary" onClick={saveAnalysis}><Save size={15}/> {t("Сохранить разбор")}</button></div></div>
    <div className="notice"><ShieldCheck size={18}/><div><b>Ручной режим анализа</b><span>Поля заполняются самостоятельно. Платформа не подставляет котировки, не формирует торговые сигналы и не оценивает вероятность движения.</span></div></div>

    <section className="panel topdown-intro">
      <label className="topdown-title">Название разбора<input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Например, DAX40 · обзор недели"/></label><label>{t("Инструмент")}<select value={instrument} onChange={event=>setInstrument(event.target.value)}>{workspaceConfig.instrumentCatalog.filter(x=>x.visible).sort((a,b)=>a.order-b.order).map(x=><option key={x.id} value={x.label}>{x.label}</option>)}</select></label>
      <div className="topdown-flow">{frames.map((frame,index)=><span key={frame.timeframe}>{index>0&&<i>→</i>}{frame.timeframe}</span>)}</div>
    </section>

    <div className="topdown-grid">
      {frames.map((frame, index) => <section className="panel topdown-frame" key={frame.timeframe}>
        <div className="topdown-frame-head"><div><span className="frame-index">0{index + 1}</span><h2>{frame.timeframe}</h2></div><span className="frame-role">{index === 0 ? "Общий контекст" : index === 1 ? "Дневная структура" : index === 2 ? "Рабочий диапазон" : "Локальная картина"}</span></div>
        {workspaceConfig.topdownFields.filter(item=>item.visible).sort((a,b)=>a.order-b.order).map(item=><label key={item.id}>{item.label}<textarea rows={2} value={["bias","structure","levels","notes"].includes(item.id)?String((frame as Record<string,unknown>)[item.id]||""):String(frame.customFields?.[item.id]||"")} onChange={event=>{if(["bias","structure","levels","notes"].includes(item.id))updateFrame(index,item.id as keyof Frame,event.target.value);else setFrames(current=>current.map((row,i)=>i===index?{...row,customFields:{...(row.customFields||{}),[item.id]:event.target.value}}:row));}} placeholder="Добавь наблюдение или заметку..."/></label>)}
      </section>)}
    </div>

    <section className="panel topdown-summary">
      <div className="panel-head"><div><h2>Итоговая сводка</h2><p>Сформулируй наблюдения и противоречия между таймфреймами</p></div><ClipboardList size={17} className="muted"/></div>
      <textarea rows={4} value={summary} onChange={(event) => setSummary(event.target.value)} placeholder="Что совпадает на разных масштабах? Где есть противоречия? Какие факты нужно перепроверить?"/>
      <div className="topdown-actions"><span>{message}</span><button className="secondary" onClick={resetForm}><RotateCcw size={14}/> Очистить форму</button></div>
    </section>

    <section className="panel saved-analysis">
      <div className="panel-head"><div><h2>Сохранённые разборы</h2><p>{saved.length} записей · {syncStatus}</p></div></div>
      {!ready ? <div className="empty-state">Загрузка...</div> : saved.length === 0 ? <div className="empty-state"><b>Пока нет сохранённых разборов</b><span>Заполни поля и сохрани первый анализ.</span></div> :
        <div className="saved-analysis-list">{saved.map((record) => <div className="saved-analysis-row" key={record.id}><div><b>{record.title}{record.instrument?" · "+record.instrument:""}</b><span>{formatSiteDateTime(record.date)}</span></div><button className="secondary small" onClick={() => loadAnalysis(record)}>Открыть</button><button className="delete-entry" onClick={() => deleteAnalysis(record.id)} aria-label="Удалить разбор">×</button></div>)}</div>}
    </section>
    <BlockAIAnalysis moduleKey="topdown" title="AI-анализ Top-Down" context={JSON.stringify({title,instrument,frames,summary,saved})} />
    <p className="journal-footnote">Локальная копия остаётся в браузере как резервная. Разборы не являются сигналами или рекомендациями для торговли.</p>
    {showCustomizer&&<WorkspaceCustomizer scope="topdown" onClose={()=>setShowCustomizer(false)}/>}
  </>;
}
