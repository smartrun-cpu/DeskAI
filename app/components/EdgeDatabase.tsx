"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Download, Plus, Search, Trash2 } from "lucide-react";

type Evidence = {
  id: string;
  date: string;
  instrument: string;
  setup: string;
  context: string;
  condition: string;
  outcome: "confirmed" | "not-confirmed" | "unclear";
  notes: string;
};

const STORAGE_KEY = "trading-desk-edge-database-v1";
const today = () => new Date().toISOString().slice(0, 10);
const outcomeLabel: Record<Evidence["outcome"], string> = {
  confirmed: "Подтверждено",
  "not-confirmed": "Не подтвердилось",
  unclear: "Неясно"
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
  const [outcome, setOutcome] = useState<Evidence["outcome"]>("unclear");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [syncStatus, setSyncStatus] = useState("Подключение к облачному хранилищу...");

  useEffect(() => {
    let active = true;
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
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (ready) localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [items, ready]);

  const filtered = useMemo(() => items.filter((item) => {
    const text = [item.instrument, item.setup, item.context, item.condition, item.notes].join(" ").toLowerCase();
    return text.includes(query.toLowerCase()) && (filter === "all" || item.outcome === filter);
  }).sort((a, b) => b.date.localeCompare(a.date)), [items, query, filter]);

  const confirmed = items.filter((item) => item.outcome === "confirmed").length;
  const rejected = items.filter((item) => item.outcome === "not-confirmed").length;
  const unresolved = items.length - confirmed - rejected;

  async function addItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!instrument.trim() || !setup.trim() || !condition.trim()) {
      setError("Заполни инструмент, название модели и проверяемое условие.");
      return;
    }
    const record: Evidence = {
      id: crypto.randomUUID(), date, instrument: instrument.trim().toUpperCase(),
      setup: setup.trim(), context: context.trim(), condition: condition.trim(),
      outcome, notes: notes.trim()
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
    setOutcome("unclear"); setNotes(""); setError(""); setShowForm(false);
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
      <div><div className="eyebrow">RESEARCH & EVIDENCE</div><h1>Edge Database</h1><p>База наблюдений для проверки и сравнения повторяющихся рыночных сценариев.</p></div>
      <div className="journal-actions">
        <button className="secondary" onClick={exportCsv} disabled={!filtered.length}><Download size={15}/> Экспорт CSV</button>
        <button className="primary" onClick={() => setShowForm((value) => !value)}><Plus size={16}/> Новое наблюдение</button>
      </div>
    </div>
    <div className="notice"><span className="notice-mark">i</span><div><b>База фактов, а не сигналов</b><span>Фиксируй подтверждённые и неподтвердившиеся случаи. {syncStatus} Локальная копия сохраняется как резервная.</span></div></div>

    <div className="journal-stats edge-stats">
      <div className="stat-card"><div className="stat-label">Всего наблюдений</div><div className="stat-value">{items.length}</div><div className="stat-change neutral">Все записи</div></div>
      <div className="stat-card"><div className="stat-label">Подтверждено</div><div className="stat-value">{confirmed}</div><div className="stat-change up">Отмечено вручную</div></div>
      <div className="stat-card"><div className="stat-label">Не подтвердилось</div><div className="stat-value">{rejected}</div><div className="stat-change down">Отмечено вручную</div></div>
      <div className="stat-card"><div className="stat-label">Неясный результат</div><div className="stat-value">{unresolved}</div><div className="stat-change neutral">Требует дополнительной проверки</div></div>
    </div>

    {showForm && <section className="panel journal-form-panel">
      <div className="panel-head"><div><h2>Новое наблюдение</h2><p>Описывай конкретные условия, которые можно проверить</p></div></div>
      <form onSubmit={addItem}>
        <div className="journal-form-grid">
          <label>Дата<input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
          <label>Инструмент<input value={instrument} onChange={(e) => setInstrument(e.target.value)} placeholder="Например, DAX40" required /></label>
          <label>Модель / паттерн<input value={setup} onChange={(e) => setSetup(e.target.value)} placeholder="Название сценария" required /></label>
          <label>Контекст<textarea rows={2} value={context} onChange={(e) => setContext(e.target.value)} placeholder="Сессия, диапазон, старший таймфрейм..." /></label>
          <label className="journal-note-field">Проверяемое условие<textarea rows={2} value={condition} onChange={(e) => setCondition(e.target.value)} placeholder="Что именно должно было произойти?" required /></label>
          <label>Результат наблюдения<select value={outcome} onChange={(e) => setOutcome(e.target.value as Evidence["outcome"])}><option value="confirmed">Подтверждено</option><option value="not-confirmed">Не подтвердилось</option><option value="unclear">Неясно</option></select></label>
          <label className="journal-note-field">Заметки<textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Что заметил? Какие ограничения или исключения были?" /></label>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="form-actions"><button type="button" className="secondary" onClick={() => setShowForm(false)}>Отмена</button><button type="submit" className="primary">Сохранить наблюдение</button></div>
      </form>
    </section>}

    <section className="panel journal-table-panel">
      <div className="journal-toolbar"><div><h2>База наблюдений</h2><p>{filtered.length} из {items.length} записей</p></div>
        <div className="journal-filters"><label className="search-field"><Search size={15}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Поиск по модели, контексту..." /></label>
          <select value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">Все результаты</option><option value="confirmed">Подтверждено</option><option value="not-confirmed">Не подтвердилось</option><option value="unclear">Неясно</option></select>
        </div>
      </div>
      {!ready ? <div className="empty-state">Загрузка базы...</div> : filtered.length === 0 ? <div className="empty-state"><b>{items.length ? "Ничего не найдено" : "Наблюдений пока нет"}</b><span>Добавь первое наблюдение, чтобы начать собирать собственную базу.</span></div> :
        <div className="edge-list">{filtered.map((item) => <article className="edge-record" key={item.id}>
          <div className="edge-record-top"><div><b>{item.setup}</b><span>{item.instrument} · {item.date}</span></div><span className={"edge-outcome " + item.outcome}>{outcomeLabel[item.outcome]}</span><button className="delete-entry" onClick={async () => {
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
        </article>)}</div>}
    </section>
    <p className="journal-footnote">Экспортируй базу в CSV для дополнительной резервной копии.</p>
  </>;
}
