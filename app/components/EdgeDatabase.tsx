"use client";

import { t } from "@/lib/i18n";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { Download, Plus, Search, Trash2, SlidersHorizontal } from "lucide-react";
import WorkspaceCustomizer from "./WorkspaceCustomizer";
import BlockAIAnalysis from "./BlockAIAnalysis";
import { DEFAULT_WORKSPACE_CONFIG, mergeWorkspaceConfig, WorkspaceConfig, ConfigItem } from "@/lib/workspace-config";
import { siteToday, formatSiteDate } from "@/lib/site-format";

type Evidence = {
  id: string;
  date: string;
  instrument: string;
  setup: string;
  context: string;
  condition: string;
  outcome: string;
  notes: string;
  customFields?: Record<string, unknown>;
};

const STORAGE_KEY = "trading-desk-edge-database-v1";
const today = siteToday;
const outcomeLabel: Record<string, string> = {
  confirmed: "Подтверждено",
  "not-confirmed": "Не подтвердилось",
  unclear: "Неясно",
  "Подтверждено": "Подтверждено",
  "Не подтвердилось": "Не подтвердилось",
  "Неясно": "Неясно"
};

function csvCell(value: string) {
  let text = value;
  if (/^[=+@\\t\\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

export default function EdgeDatabase() {
  const [items, setItems] = useState<Evidence[]>([]);
  const [ready, setReady] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [date, setDate] = useState(today);
  const [instrument, setInstrument] = useState("");
  const [setup, setSetup] = useState("");
  const [context, setContext] = useState("");
  const [condition, setCondition] = useState("");
  const [outcome, setOutcome] = useState<Evidence["outcome"]>("Неясно");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [syncStatus, setSyncStatus] = useState("Подключение к облачному хранилищу...");
  const [showCustomizer,setShowCustomizer]=useState(false);
  const [config,setConfig]=useState<WorkspaceConfig>(DEFAULT_WORKSPACE_CONFIG);
  const [customFields,setCustomFields]=useState<Record<string,unknown>>({});
  const visibleFields=config.edgeFields.filter(x=>x.visible).sort((a,b)=>a.order-b.order);
  const field=(id:string)=>config.edgeFields.find(x=>x.id===id);
  const shown=(id:string)=>field(id)?.visible!==false;
  const label=(id:string,fallback:string)=>field(id)?.label||fallback;

  useEffect(() => {
    let active=true;
    const loadConfig=()=>fetch("/api/data/settings",{cache:"no-store"}).then(async r=>{if(!r.ok)throw new Error("settings");return r.json();}).then(data=>{const row=(data.settings||[]).find((x:{setting_key:string})=>x.setting_key==="workspace_customization");if(active)setConfig(mergeWorkspaceConfig(row?.setting_value));}).catch(()=>{});
    loadConfig();window.addEventListener("deskai:workspace-customization-updated",loadConfig);
    async function initialize() {
      let localItems: Evidence[] = [];
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) localItems = parsed;
      } catch { localItems = []; }

      try {
        const response = await fetch("/api/data/edge", { cache: "no-store" });
        if (!response.ok) { const problem = await response.json().catch(() => ({})); throw new Error(problem.error || `Ошибка загрузки (${response.status}).`); }
        const data = await response.json() as { items: Evidence[] };
        const remote = Array.isArray(data.items) ? data.items : [];
        const remoteIds = new Set(remote.map((item) => item.id));
        const missing = localItems.filter((item) => !remoteIds.has(item.id));
        const migrated = await Promise.all(missing.map(async (item) => {
          const result = await fetch("/api/data/edge", {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(item)
          });
          return result.ok;
        }));
        const combined = new Map<string, Evidence>();
        localItems.forEach((item) => combined.set(item.id, item));
        remote.forEach((item) => combined.set(item.id, item));
        if (active) {
          setItems(Array.from(combined.values()).sort((a, b) => b.date.localeCompare(a.date)));
          setSyncStatus(migrated.every(Boolean) ? "Синхронизация с Supabase включена." : "Часть локальных наблюдений пока не удалось перенести. Они сохранены в браузере.");
        }
      } catch (reason) {
        if (active) {
          setItems(localItems);
          setSyncStatus(`Ошибка загрузки облачных наблюдений: ${reason instanceof Error ? reason.message : "неизвестная ошибка"}. Локальная копия показана отдельно.`);
        }
      } finally {
        if (active) setReady(true);
      }
    }
    initialize();
    return () => { active = false; window.removeEventListener("deskai:workspace-customization-updated",loadConfig); };
  }, []);

  useEffect(() => {
    if (ready) localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [items, ready]);

  const filtered = useMemo(() => items.filter((item) => {
    const text = [item.instrument, item.setup, item.context, item.condition, item.notes].join(" ").toLowerCase();
    return text.includes(query.toLowerCase()) && (filter === "all" || item.outcome === filter);
  }).sort((a, b) => b.date.localeCompare(a.date)), [items, query, filter]);

  const confirmed = items.filter((item) => item.outcome === "confirmed" || item.outcome === "Подтверждено").length;
  const rejected = items.filter((item) => item.outcome === "not-confirmed" || item.outcome === "Не подтвердилось").length;
  const unresolved = items.length - confirmed - rejected;

  async function addItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if ((shown("instrument")&&!instrument.trim()) || (shown("setup")&&!setup.trim()) || (shown("condition")&&!condition.trim())) {
      setError("Заполни инструмент, название модели и проверяемое условие.");
      return;
    }
    const record: Evidence = {
      id: crypto.randomUUID(), date, instrument: instrument.trim().toUpperCase(),
      setup: setup.trim(), context: context.trim(), condition: condition.trim(),
      outcome, notes: notes.trim(), customFields
    };
    setItems((current) => [record, ...current]);
    setSyncStatus("Сохраняю наблюдение в Supabase...");
    try {
      const response = await fetch("/api/data/edge", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(record)
      });
      if (!response.ok) { const problem = await response.json().catch(() => ({})); throw new Error(problem.error || `Ошибка сохранения (${response.status}).`); }
      setSyncStatus("Наблюдение сохранено в Supabase.");
    } catch (reason) {
      setSyncStatus(`Ошибка облачного сохранения: ${reason instanceof Error ? reason.message : "неизвестная ошибка"}. Наблюдение пока только в этом браузере.`);
    }
    setInstrument(""); setSetup(""); setContext(""); setCondition("");
    setOutcome("Неясно"); setNotes(""); setCustomFields({}); setError(""); setShowForm(false);
  }

  function exportCsv() {
    const headers = ["Date", "Instrument", "Setup", "Context", "Condition", "Outcome", "Notes"];
    const rows = filtered.map((item) => [item.date, item.instrument, item.setup, item.context, item.condition, outcomeLabel[item.outcome], item.notes]);
    const csv = [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\\r\\n");
    const url = URL.createObjectURL(new Blob(["\\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url; link.download = "deskai-edge-database.csv"; link.click();
    URL.revokeObjectURL(url);
  }

  return <>
    <div className="page-heading">
      <div><div className="eyebrow">RESEARCH & EVIDENCE</div><h1>{t("Edge Database")}</h1><p>База наблюдений для проверки и сравнения повторяющихся рыночных сценариев.</p></div>
      <div className="journal-actions">
        <button className="secondary" onClick={()=>setShowCustomizer(true)}><SlidersHorizontal size={15}/> {t("Настроить")}</button>
        <button className="secondary" onClick={exportCsv} disabled={!filtered.length}><Download size={15}/> {t("Экспорт CSV")}</button>
        <button className="primary" onClick={() => setShowForm((value) => !value)}><Plus size={16}/> {t("Новое наблюдение")}</button>
      </div>
    </div>
    <div className="notice"><span className="notice-mark">i</span><div><b>База фактов, а не сигналов</b><span>Фиксируй подтверждённые и неподтвердившиеся случаи. {syncStatus} Локальная копия сохраняется как резервная.</span></div></div>

    <div className="journal-stats edge-stats">
      <div className="stat-card"><div className="stat-label">Всего наблюдений</div><div className="stat-value">{items.length}</div><div className="stat-change neutral">Все записи</div></div>
      <div className="stat-card"><div className="stat-label">{t("Подтверждено")}</div><div className="stat-value">{confirmed}</div><div className="stat-change up">Отмечено вручную</div></div>
      <div className="stat-card"><div className="stat-label">{t("Не подтвердилось")}</div><div className="stat-value">{rejected}</div><div className="stat-change down">Отмечено вручную</div></div>
      <div className="stat-card"><div className="stat-label">{t("Неясно")}</div><div className="stat-value">{unresolved}</div><div className="stat-change neutral">Требует дополнительной проверки</div></div>
    </div>

    {showForm && <section className="panel journal-form-panel">
      <div className="panel-head"><div><h2>Новое наблюдение</h2><p>Описывай конкретные условия, которые можно проверить</p></div></div>
      <form onSubmit={addItem}>
        <div className="journal-form-grid">
          {shown("date")&&<label>{label("date","Дата")}<input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>}
          {shown("instrument")&&<label>{label("instrument","Инструмент")}<input list="edge-instruments" value={instrument} onChange={(e) => setInstrument(e.target.value)} placeholder="Например, DAX40" required /><datalist id="edge-instruments">{config.instrumentCatalog.filter(x=>x.visible).sort((a,b)=>a.order-b.order).map(x=><option key={x.id} value={x.label}/>)}</datalist></label>}
          {shown("setup")&&<label>{label("setup","Сетап")}<input list="edge-setups" value={setup} onChange={(e) => setSetup(e.target.value)} placeholder="Название сценария" required /><datalist id="edge-setups">{config.listsByBlock.edge.setups.map(x=><option key={x} value={x}/>)}</datalist></label>}
          {shown("context")&&<label>{label("context","Контекст")}<textarea rows={2} value={context} onChange={(e) => setContext(e.target.value)} placeholder="Сессия, диапазон, старший таймфрейм..." /></label>}
          {shown("condition")&&<label className="journal-note-field">{label("condition","Проверяемое условие")}<textarea rows={2} value={condition} onChange={(e) => setCondition(e.target.value)} placeholder="Что именно должно было произойти?" required /></label>}
          {shown("outcome")&&<label>{label("outcome","Исход")}<select value={outcome} onChange={(e) => setOutcome(e.target.value as Evidence["outcome"])}>{config.listsByBlock.edge.outcomes.map(value=><option key={value} value={value}>{outcomeLabel[value]||value}</option>)}</select></label>}
          {shown("notes")&&<label className="journal-note-field">{label("notes","Заметки")}<textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Что заметил? Какие ограничения или исключения были?" /></label>}
          {visibleFields.filter(x=>!["date","instrument","setup","context","condition","outcome","notes"].includes(x.id)).map(item=><label key={item.id}>{item.label}{item.type==="checkbox"?<input type="checkbox" checked={Boolean(customFields[item.id])} onChange={e=>setCustomFields(current=>({...current,[item.id]:e.target.checked}))}/>:item.type==="textarea"?<textarea rows={2} value={String(customFields[item.id]??"")} onChange={e=>setCustomFields(current=>({...current,[item.id]:e.target.value}))}/>:item.type==="select"?<select value={String(customFields[item.id]??"")} onChange={e=>setCustomFields(current=>({...current,[item.id]:e.target.value}))}><option value="">Не выбрано</option>{(item.options||[]).map(x=><option key={x}>{x}</option>)}</select>:<input type={item.type==="number"?"number":item.type==="date"?"date":item.type==="url"?"url":"text"} value={String(customFields[item.id]??"")} onChange={e=>setCustomFields(current=>({...current,[item.id]:e.target.value}))}/>}</label>)}
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="form-actions"><button type="button" className="secondary" onClick={() => setShowForm(false)}>Отмена</button><button type="submit" className="primary">{t("Сохранить наблюдение")}</button></div>
      </form>
    </section>}

    <section className="panel journal-table-panel">
      <div className="journal-toolbar"><div><h2>{t("База наблюдений")}</h2><p>{filtered.length} из {items.length} записей</p></div>
        <div className="journal-filters"><label className="search-field"><Search size={15}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Поиск по модели, контексту..." /></label>
          <select value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">Все результаты</option><option value="confirmed">Подтверждено</option><option value="not-confirmed">Не подтвердилось</option><option value="unclear">Неясно</option></select>
        </div>
      </div>
      {!ready ? <div className="empty-state">Загрузка базы...</div> : filtered.length === 0 ? <div className="empty-state"><b>{items.length ? "Ничего не найдено" : "Наблюдений пока нет"}</b><span>Добавь первое наблюдение, чтобы начать собирать собственную базу.</span></div> :
        <div className="edge-list">{filtered.map((item) => <article className="edge-record" key={item.id}>
          <div className="edge-record-top"><div><b>{item.setup}</b><span>{item.instrument} · {formatSiteDate(item.date)}</span></div><span className={"edge-outcome " + (item.outcome==="confirmed"||item.outcome==="Подтверждено"?"confirmed":item.outcome==="not-confirmed"||item.outcome==="Не подтвердилось"?"not-confirmed":"unclear")}>{outcomeLabel[item.outcome]||item.outcome}</span><button className="delete-entry" onClick={async () => {
            try {
              const response = await fetch(`/api/data/edge?id=${encodeURIComponent(item.id)}`, { method: "DELETE" });
              if (!response.ok) throw new Error("Delete failed");
              setItems((current) => current.filter((entry) => entry.id !== item.id));
              setSyncStatus("Наблюдение удалено.");
            } catch (reason) { setSyncStatus(`Ошибка удаления из облака: ${reason instanceof Error ? reason.message : "неизвестная ошибка"}. Запись не удалена.`); }
          }} aria-label="Удалить наблюдение"><Trash2 size={15}/></button></div>
          {item.context && <p><b>Контекст:</b> {item.context}</p>}
          <p><b>Условие:</b> {item.condition}</p>
          {item.notes && <p><b>Заметки:</b> {item.notes}</p>}
          {Object.entries(item.customFields||{}).filter(([id])=>config.edgeFields.some(field=>field.id===id&&field.visible)).map(([id,value])=><p key={id}><b>{config.edgeFields.find(field=>field.id===id)?.label||id}:</b> {String(value)}</p>)}
        </article>)}</div>}
    </section>
    <BlockAIAnalysis moduleKey="edge" title="AI-анализ Edge Database" context={JSON.stringify({observations:items})} />
    <p className="journal-footnote">Скрытые поля остаются в старых записях. Настройки и пользовательские значения синхронизируются через Supabase.</p>
    {showCustomizer&&<WorkspaceCustomizer scope="edge" onClose={()=>setShowCustomizer(false)}/>}
  </>;
}
