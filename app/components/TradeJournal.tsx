"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Download, Plus, Search, Trash2, X } from "lucide-react";

type JournalEntry = {
  id: string;
  date: string;
  instrument: string;
  direction: "Long" | "Short";
  setup: string;
  entry: number;
  stop: number;
  exit: number;
  resultR: number;
  notes: string;
};

const STORAGE_KEY = "trading-desk-paper-journal-v1";
const today = () => new Date().toISOString().slice(0, 10);
const fmtR = (value: number) => `${value > 0 ? "+" : ""}${value.toFixed(2)}R`;

function csvCell(value: string | number) {
  let text = String(value);
  if (typeof value === "string" && /^[=+@\\t\\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

export default function TradeJournal() {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [ready, setReady] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [query, setQuery] = useState("");
  const [resultFilter, setResultFilter] = useState("all");
  const [date, setDate] = useState(today);
  const [instrument, setInstrument] = useState("");
  const [direction, setDirection] = useState<"Long" | "Short">("Long");
  const [setup, setSetup] = useState("");
  const [entryPrice, setEntryPrice] = useState("");
  const [stopPrice, setStopPrice] = useState("");
  const [exitPrice, setExitPrice] = useState("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState("");
  const [syncStatus, setSyncStatus] = useState("Подключение к облачному хранилищу...");

  useEffect(() => {
    let active = true;
    async function initialize() {
      let localEntries: JournalEntry[] = [];
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        const parsed = stored ? JSON.parse(stored) : [];
        if (Array.isArray(parsed)) localEntries = parsed;
      } catch { localEntries = []; }

      try {
        const response = await fetch("/api/data/journal", { cache: "no-store" });
        if (!response.ok) { const problem = await response.json().catch(() => ({})); throw new Error(problem.error || `Ошибка загрузки (${response.status}).`); }
        const data = await response.json() as { entries: JournalEntry[] };
        const remote = Array.isArray(data.entries) ? data.entries : [];
        const remoteIds = new Set(remote.map((item) => item.id));
        const missing = localEntries.filter((item) => !remoteIds.has(item.id));
        const migrated = await Promise.all(missing.map(async (item) => {
          const result = await fetch("/api/data/journal", {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(item)
          });
          return result.ok;
        }));
        const combined = new Map<string, JournalEntry>();
        localEntries.forEach((item) => combined.set(item.id, item));
        remote.forEach((item) => combined.set(item.id, item));
        if (active) {
          setEntries(Array.from(combined.values()).sort((a, b) => b.date.localeCompare(a.date)));
          setSyncStatus(migrated.every(Boolean) ? "Синхронизация с Supabase включена." : "Часть локальных записей пока не удалось перенести. Они сохранены в браузере.");
        }
      } catch (reason) {
        if (active) {
          setEntries(localEntries);
          setSyncStatus(`Ошибка загрузки облачных записей: ${reason instanceof Error ? reason.message : "неизвестная ошибка"}. Локальная копия показана отдельно.`);
        }
      } finally {
        if (active) setReady(true);
      }
    }
    initialize();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (ready) localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  }, [entries, ready]);

  const filtered = useMemo(() => entries.filter((item) => {
    const haystack = [item.instrument, item.setup, item.notes, item.direction].join(" ").toLowerCase();
    const matchesQuery = haystack.includes(query.toLowerCase());
    const matchesResult = resultFilter === "all" ||
      (resultFilter === "win" && item.resultR > 0) ||
      (resultFilter === "loss" && item.resultR < 0) ||
      (resultFilter === "flat" && item.resultR === 0);
    return matchesQuery && matchesResult;
  }).sort((a, b) => b.date.localeCompare(a.date)), [entries, query, resultFilter]);

  const wins = entries.filter((item) => item.resultR > 0).length;
  const losses = entries.filter((item) => item.resultR < 0).length;
  const averageR = entries.length ? entries.reduce((sum, item) => sum + item.resultR, 0) / entries.length : 0;
  const winRate = wins + losses ? (wins / (wins + losses)) * 100 : 0;

  async function addEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const entry = Number(entryPrice);
    const stop = Number(stopPrice);
    const exit = Number(exitPrice);
    if (!instrument.trim() || !setup.trim() || !entryPrice || !stopPrice || !exitPrice ||
      ![entry, stop, exit].every(Number.isFinite)) {
      setFormError("Заполни инструмент, модель и все три ценовых значения.");
      return;
    }
    const risk = direction === "Long" ? entry - stop : stop - entry;
    const reward = direction === "Long" ? exit - entry : entry - exit;
    if (risk <= 0) {
      setFormError(direction === "Long" ? "Для Long стоп должен быть ниже входа." : "Для Short стоп должен быть выше входа.");
      return;
    }
    const next: JournalEntry = {
      id: crypto.randomUUID(),
      date,
      instrument: instrument.trim().toUpperCase(),
      direction,
      setup: setup.trim(),
      entry,
      stop,
      exit,
      resultR: reward / risk,
      notes: notes.trim()
    };
    setEntries((current) => [next, ...current]);
    setSyncStatus("Сохраняю запись в Supabase...");
    try {
      const response = await fetch("/api/data/journal", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next)
      });
      if (!response.ok) { const problem = await response.json().catch(() => ({})); throw new Error(problem.error || `Ошибка сохранения (${response.status}).`); }
      setSyncStatus("Запись сохранена в Supabase.");
    } catch (reason) {
      setSyncStatus(`Ошибка облачного сохранения: ${reason instanceof Error ? reason.message : "неизвестная ошибка"}. Запись пока только в этом браузере.`);
    }
    setInstrument("");
    setSetup("");
    setEntryPrice("");
    setStopPrice("");
    setExitPrice("");
    setNotes("");
    setFormError("");
    setShowForm(false);
  }

  function exportCsv() {
    const headers = ["Date", "Instrument", "Direction", "Setup", "Entry", "Stop", "Exit", "Result R", "Notes"];
    const rows = filtered.map((item) => [item.date, item.instrument, item.direction, item.setup, item.entry, item.stop, item.exit, item.resultR.toFixed(2), item.notes]);
    const csv = [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "trading-desk-journal.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function removeEntry(id: string) {
    try {
      const response = await fetch(`/api/data/journal?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Delete failed");
      setEntries((current) => current.filter((item) => item.id !== id));
      setSyncStatus("Запись удалена.");
    } catch (reason) {
      setSyncStatus(`Ошибка удаления из облака: ${reason instanceof Error ? reason.message : "неизвестная ошибка"}. Запись не удалена.`);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div><div className="eyebrow">REVIEW & LEARNING</div><h1>Trade Journal</h1><p>Журнал учебных сценариев и демо-сделок с облачной синхронизацией.</p></div>
        <div className="journal-actions">
          <button className="secondary" onClick={exportCsv} disabled={!filtered.length}><Download size={15}/> Экспорт CSV</button>
          <button className="primary" onClick={() => setShowForm((value) => !value)}><Plus size={16}/> Новая запись</button>
        </div>
      </div>

      <div className="notice"><span className="notice-mark">i</span><div><b>Статус хранения</b><span>{syncStatus} Локальная копия сохраняется как резервная.</span></div></div>

      <div className="journal-stats">
        <div className="stat-card"><div className="stat-label">Всего записей</div><div className="stat-value">{entries.length}</div><div className="stat-change neutral">Учебные наблюдения</div></div>
        <div className="stat-card"><div className="stat-label">Положительные</div><div className="stat-value">{wins}</div><div className="stat-change up">Результат выше 0R</div></div>
        <div className="stat-card"><div className="stat-label">Отрицательные</div><div className="stat-value">{losses}</div><div className="stat-change down">Результат ниже 0R</div></div>
        <div className="stat-card"><div className="stat-label">Средний результат</div><div className="stat-value">{entries.length ? fmtR(averageR) : "—"}</div><div className="stat-change neutral">По всем записям</div></div>
      </div>
      <div className="journal-summary"><span>Доля положительных результатов</span><b>{wins + losses ? `${winRate.toFixed(1)}%` : "—"}</b><div className="summary-track"><i style={{ width: `${winRate}%` }}/></div></div>

      {showForm && <section className="panel journal-form-panel">
        <div className="panel-head"><div><h2>Новая запись</h2><p>Заполни данные завершённого учебного сценария</p></div><button className="icon-btn" onClick={() => setShowForm(false)} aria-label="Закрыть"><X size={17}/></button></div>
        <form onSubmit={addEntry}>
          <div className="journal-form-grid">
            <label>Дата<input type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></label>
            <label>Инструмент<input value={instrument} onChange={(event) => setInstrument(event.target.value)} placeholder="Например, DAX40" required /></label>
            <label>Направление<select value={direction} onChange={(event) => setDirection(event.target.value as "Long" | "Short")}><option value="Long">Long</option><option value="Short">Short</option></select></label>
            <label>Торговая модель<input value={setup} onChange={(event) => setSetup(event.target.value)} placeholder="Например, sweep + BOS" required /></label>
            <label>Цена входа<input type="number" step="any" value={entryPrice} onChange={(event) => setEntryPrice(event.target.value)} placeholder="0.00" required /></label>
            <label>Стоп-уровень<input type="number" step="any" value={stopPrice} onChange={(event) => setStopPrice(event.target.value)} placeholder="0.00" required /></label>
            <label>Цена выхода<input type="number" step="any" value={exitPrice} onChange={(event) => setExitPrice(event.target.value)} placeholder="0.00" required /></label>
            <label className="journal-note-field">Заметки<textarea value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Контекст, соблюдение правил, что можно улучшить..." rows={3}/></label>
          </div>
          {formError && <p className="form-error">{formError}</p>}
          <div className="form-actions"><button type="button" className="secondary" onClick={() => setShowForm(false)}>Отмена</button><button type="submit" className="primary">Сохранить запись</button></div>
        </form>
      </section>}

      <section className="panel journal-table-panel">
        <div className="journal-toolbar"><div><h2>История</h2><p>{filtered.length} из {entries.length} записей</p></div><div className="journal-filters"><label className="search-field"><Search size={15}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск по инструменту или модели"/></label><select value={resultFilter} onChange={(event) => setResultFilter(event.target.value)}><option value="all">Все результаты</option><option value="win">Положительные</option><option value="loss">Отрицательные</option><option value="flat">Без изменения</option></select></div></div>
        {!ready ? <div className="empty-state"><span>Загрузка журнала...</span></div> : filtered.length === 0 ? <div className="empty-state"><b>{entries.length ? "Ничего не найдено" : "Записей пока нет"}</b><span>{entries.length ? "Измени фильтр или поисковый запрос." : "Добавь первую учебную запись, чтобы начать вести статистику."}</span></div> :
          <div className="journal-table-wrap"><table className="journal-table"><thead><tr><th>Дата</th><th>Инструмент</th><th>Сторона</th><th>Модель</th><th>Вход / Стоп / Выход</th><th>Результат</th><th></th></tr></thead><tbody>
            {filtered.map((item) => <tr key={item.id}><td>{item.date}</td><td><b>{item.instrument}</b></td><td><span className={item.direction === "Long" ? "direction-long" : "direction-short"}>{item.direction}</span></td><td>{item.setup}<small className="journal-notes">{item.notes}</small></td><td className="price-cell">{item.entry} / {item.stop} / {item.exit}</td><td><b className={item.resultR > 0 ? "result-positive" : item.resultR < 0 ? "result-negative" : "result-flat"}>{fmtR(item.resultR)}</b></td><td><button className="delete-entry" onClick={() => removeEntry(item.id)} aria-label="Удалить запись"><Trash2 size={15}/></button></td></tr>)}
          </tbody></table></div>}
      </section>
      <p className="journal-footnote">Результат в R рассчитывается относительно расстояния от входа до стопа. Комиссии, проскальзывание и частичные закрытия не учитываются.</p>
    </>
  );
}
