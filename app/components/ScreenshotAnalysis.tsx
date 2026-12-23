"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { FileImage, History, LoaderCircle, Upload } from "lucide-react";

type Analysis = {
  id: string;
  screenshot_name: string;
  mime_type: string;
  model_name: string;
  analysis_text: string;
  created_at: string;
};

export default function ScreenshotAnalysis() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [items, setItems] = useState<Analysis[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [latest, setLatest] = useState<Analysis | null>(null);

  useEffect(() => {
    fetch("/api/ai/screenshot-analysis")
      .then(async (response) => {
        if (!response.ok) throw new Error("Не удалось загрузить историю.");
        const data = await response.json();
        setItems(Array.isArray(data.items) ? data.items : []);
      })
      .catch(() => setError("История анализа пока недоступна."));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || busy) return;
    setBusy(true);
    setError("");
    setLatest(null);
    try {
      const body = new FormData();
      body.set("screenshot", file);
      const response = await fetch("/api/ai/screenshot-analysis", { method: "POST", body });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не удалось выполнить анализ.");
      setLatest(data.item);
      setItems((current) => [data.item, ...current.filter((item) => item.id !== data.item.id)].slice(0, 20));
      setFile(null);
      if (inputRef.current) inputRef.current.value = "";
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Произошла ошибка.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div><div className="eyebrow">AI VISUAL REVIEW</div><h1>Анализ скриншотов</h1><p>Учебное описание содержимого изображения с сохранением результата в Supabase.</p></div>
      </div>
      <div className="notice"><FileImage size={18}/><div><b>Приватность и ограничения</b><span>Изображение передаётся AI-провайдеру с серверной стороны и не сохраняется в базе. В Supabase записывается только текст разбора и метаданные. Это не источник торговых сигналов или финансовых рекомендаций.</span></div></div>
      <section className="panel form-panel">
        <h2>Новое изображение</h2>
        <form onSubmit={submit}>
          <label className="screenshot-drop">
            <Upload size={20}/>
            <span>{file ? file.name : "Выбери PNG, JPEG или WebP"}</span>
            <small>Максимальный размер 5 МБ</small>
            <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => setFile(event.target.files?.[0] || null)} />
          </label>
          <div className="form-actions">
            <button className="primary" type="submit" disabled={!file || busy}>
              {busy ? <><LoaderCircle size={16} className="spin"/> Анализ...</> : <><FileImage size={16}/> Разобрать изображение</>}
            </button>
          </div>
        </form>
        {error && <p role="alert" className="screenshot-error">{error}</p>}
      </section>
      {latest && <section className="panel screenshot-result">
        <div className="panel-head"><div><h2>Результат</h2><p>{latest.screenshot_name} · {latest.model_name}</p></div><span className="status-pill">Сохранено</span></div>
        <pre>{latest.analysis_text}</pre>
      </section>}
      <section className="panel">
        <div className="panel-head"><div><h2>История</h2><p>Последние 20 сохранённых разборов</p></div><History size={17} className="muted"/></div>
        {items.length === 0 ? <div className="empty-state"><History size={24}/><b>Сохранённых разборов пока нет</b><span>После загрузки изображения результат появится здесь.</span></div> :
          <div className="screenshot-history">{items.map((item) => <article key={item.id}>
            <div><b>{item.screenshot_name}</b><small>{new Date(item.created_at).toLocaleString("ru-RU")} · {item.model_name}</small></div>
            <details><summary>Показать разбор</summary><pre>{item.analysis_text}</pre></details>
          </article>)}</div>}
      </section>
    </>
  );
}
