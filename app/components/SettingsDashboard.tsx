"use client";

import { useEffect, useState } from "react";
import { Copy, FileJson, FileSpreadsheet, LogOut, Upload } from "lucide-react";
import { t } from "@/lib/i18n";
import InstrumentCatalogSettings from "./InstrumentCatalogSettings";

type Prefs = {
  workspaceName: string;
  startSection: string;
  theme: "dark" | "light" | "system";
  density: "comfortable" | "compact";
  textSize: "small" | "normal" | "large";
  language: "uk" | "ru" | "en";
  timezone: string;
  timeFormat: "24h" | "12h";
  dateFormat: "DD.MM.YYYY" | "YYYY-MM-DD" | "MM/DD/YYYY";
  weekStart: "monday" | "sunday";
  sessionHours: number;
};

const defaults: Prefs = {
  workspaceName: "Trading Desk", startSection: "overview", theme: "dark",
  density: "comfortable", textSize: "normal", language: "ru", timezone: "Europe/Kyiv",
  timeFormat: "24h", dateFormat: "DD.MM.YYYY", weekStart: "monday", sessionHours: 24
};

const sections = [
  ["overview", "Обзор рынка"], ["ai", "AI Hub"], ["mcp", "MCP Hub"],
  ["data", "Поставщики данных"], ["topdown", "Top-Down Analysis"],
  ["journal", "Trade Journal"], ["playbook", "ICT / CRT Playbook"],
  ["marketprofile", "TPO / Order Flow"], ["msnr", "MSNR"],
  ["edge", "Edge Database"], ["screenshots", "Анализ скриншотов"],
  ["strategies", "Стратегии"]
];

export default function SettingsDashboard() {
  const [p, setP] = useState<Prefs>(defaults);
  const [ready, setReady] = useState(false);
  const [msg, setMsg] = useState("");
  const [backup, setBackup] = useState<any>(null);
  const [backupCounts, setBackupCounts] = useState<Record<string, number> | null>(null);
  const [importBusy, setImportBusy] = useState(false);

  useEffect(() => {
    fetch("/api/data/settings", { cache: "no-store" })
      .then(r => r.json())
      .then(d => {
        const row = (d.settings || []).find((x: any) => x.setting_key === "site_preferences");
        if (row?.setting_value) {
          const next = { ...defaults, ...row.setting_value };
          setP(next);
          applyPreferences(next);
        }
      })
      .catch(() => setMsg("Не удалось загрузить настройки."))
      .finally(() => setReady(true));
  }, []);

  function applyPreferences(value: Prefs) {
    document.documentElement.dataset.theme = value.theme;
    document.documentElement.dataset.density = value.density;
    document.documentElement.dataset.textSize = value.textSize;
    document.documentElement.lang = value.language;
    document.documentElement.dataset.timezone = value.timezone;
    document.documentElement.dataset.timeFormat = value.timeFormat;
    document.documentElement.dataset.dateFormat = value.dateFormat;
    document.documentElement.dataset.weekStart = value.weekStart;
  }

  async function save() {
    setMsg("");
    const r = await fetch("/api/data/settings", {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: "site_preferences", value: p })
    });
    if (!r.ok) { setMsg("Не удалось сохранить настройки."); return; }
    applyPreferences(p);
    window.dispatchEvent(new Event("deskai:workspace-customization-updated"));
    setMsg("Настройки сохранены. Срок сессии применится после следующего входа.");
  }

  function exportData(format: "json" | "csv") {
    window.location.assign("/api/data/export" + (format === "csv" ? "?format=csv" : ""));
  }

  async function importBackup(file: File) {
    try {
      const data = JSON.parse(await file.text());
      const r = await fetch("/api/data/export", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data, preview: true })
      });
      const result = await r.json();
      if (!r.ok) throw new Error(result.error || "Файл не распознан.");
      setBackup(data);
      setBackupCounts(result.counts || {});
      setMsg("Предпросмотр готов. Существующие записи не будут перезаписаны.");
    } catch (error) {
      setMsg(error instanceof Error ? error.message : "Не удалось прочитать резервную копию.");
    }
  }

  async function commitImport() {
    if (!backup) return;
    setImportBusy(true);
    try {
      const r = await fetch("/api/data/export", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: backup, preview: false })
      });
      const result = await r.json();
      if (!r.ok) throw new Error(result.error || "Импорт не выполнен.");
      setBackup(null);
      setBackupCounts(null);
      setMsg("Импорт завершён. Добавлены отсутствовавшие записи; существующие сохранены.");
    } catch (error) {
      setMsg(error instanceof Error ? error.message : "Ошибка импорта.");
    } finally {
      setImportBusy(false);
    }
  }

  async function diagnostics() {
    try {
      const [settings, health] = await Promise.all([
        fetch("/api/data/settings").then(r => ({ status: r.status })).catch(() => ({ status: 0 })),
        fetch("/api/system/status").then(r => r.json()).catch(() => ({}))
      ]);
      const safe = {
        app: "DeskAI", version: "0.2.0", settingsHttp: settings.status,
        serverStatus: health.status || "unknown", browser: navigator.userAgent,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
      };
      await navigator.clipboard.writeText(JSON.stringify(safe, null, 2));
      setMsg("Диагностика без ключей скопирована.");
    } catch {
      setMsg("Не удалось скопировать диагностику. Проверь разрешение буфера обмена.");
    }
  }

  if (!ready) return <div className="panel empty-state">Загрузка настроек...</div>;

  return <div className="settings-page">
    <div className="page-heading">
      <div><div className="eyebrow">PREFERENCES</div><h1>{t("Настройки")}</h1><p>{t("Общие параметры рабочего пространства.")}</p></div>
      <button className="primary" onClick={save}>{t("Сохранить")}</button>
    </div>

    <section className="panel settings-section">
      <h2>{t("Общие")}</h2>
      <div className="settings-grid">
        <label>{t("Название workspace")}<input value={p.workspaceName} onChange={e => setP({ ...p, workspaceName: e.target.value })} /></label>
        <label>{t("Стартовый раздел")}<select value={p.startSection} onChange={e => setP({ ...p, startSection: e.target.value })}>{sections.map(([id, label]) => <option key={id} value={id}>{t(label)}</option>)}</select></label>
        <label>{t("Тема")}<select value={p.theme} onChange={e => setP({ ...p, theme: e.target.value as Prefs["theme"] })}><option value="dark">{t("Тёмная")}</option><option value="light">{t("Светлая")}</option><option value="system">{t("Системная")}</option></select></label>
        <label>{t("Плотность")}<select value={p.density} onChange={e => setP({ ...p, density: e.target.value as Prefs["density"] })}><option value="comfortable">{t("Обычная")}</option><option value="compact">{t("Компактная")}</option></select></label>
        <label>{t("Размер текста")}<select value={p.textSize} onChange={e => setP({ ...p, textSize: e.target.value as Prefs["textSize"] })}><option value="small">{t("Маленький")}</option><option value="normal">{t("Обычный")}</option><option value="large">{t("Большой")}</option></select></label>
        <label>{t("Язык интерфейса")}<select value={p.language} onChange={e => setP({ ...p, language: e.target.value as Prefs["language"] })}><option value="uk">Українська</option><option value="ru">Русский</option><option value="en">English</option></select><small>{t("Пользовательские тексты не переводятся. Основные элементы переведены; отдельные справочные описания ещё могут оставаться на русском.")}</small></label>
        <label>{t("Часовой пояс")}<select value={p.timezone} onChange={e => setP({ ...p, timezone: e.target.value })}><option value="Europe/Kyiv">{t("Киев (авто летнее/зимнее)")}</option>{Array.from({ length: 25 }, (_, i) => i - 10).map(h => <option key={h} value={"UTC" + (h >= 0 ? "+" : "") + h}>UTC{h >= 0 ? "+" : ""}{h}</option>)}</select></label>
        <label>{t("Формат времени")}<select value={p.timeFormat} onChange={e => setP({ ...p, timeFormat: e.target.value as Prefs["timeFormat"] })}><option value="24h">{t("24 часа")}</option><option value="12h">{t("12 часов")}</option></select></label>
        <label>{t("Формат даты")}<select value={p.dateFormat} onChange={e => setP({ ...p, dateFormat: e.target.value as Prefs["dateFormat"] })}><option value="DD.MM.YYYY">DD.MM.YYYY</option><option value="YYYY-MM-DD">YYYY-MM-DD</option><option value="MM/DD/YYYY">MM/DD/YYYY</option></select></label>
        <label>{t("Начало недели")}<select value={p.weekStart} onChange={e => setP({ ...p, weekStart: e.target.value as Prefs["weekStart"] })}><option value="monday">{t("Понедельник")}</option><option value="sunday">{t("Воскресенье")}</option></select></label>
        <label>{t("Срок сессии")}<select value={p.sessionHours} onChange={e => setP({ ...p, sessionHours: Number(e.target.value) })}><option value={1}>{t("1 час")}</option><option value={8}>{t("8 часов")}</option><option value={24}>{t("24 часа")}</option><option value={72}>{t("3 дня")}</option><option value={168}>{t("7 дней")}</option></select></label>
      </div>
      <p className="helper">{t("Временные отметки хранятся в UTC. Часовой пояс и формат даты применяются при отображении.")}</p>
    </section>

    <InstrumentCatalogSettings />

    <section className="panel settings-section">
      <h2>{t("Безопасность")}</h2>
      <p>{t("Выход завершает текущую сессию. Пароль меняется в Vercel → Project → Settings → Environment Variables → DESKAI_ACCESS_PASSWORD, затем нужен новый deployment. Срок сессии задаётся при входе; после изменения выйди и войди снова.")}</p>
      <button className="secondary" onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); location.assign("/login"); }}><LogOut size={14} /> {t("Выйти")}</button>
    </section>

    <section className="panel settings-section">
      <h2>{t("Данные")}</h2>
      <div className="settings-actions">
        <button className="secondary" onClick={() => exportData("json")}><FileJson size={14} /> {t("Экспорт JSON")}</button>
        <button className="secondary" onClick={() => exportData("csv")}><FileSpreadsheet size={14} /> {t("Экспорт журнала CSV")}</button>
        <label className="secondary upload-label"><Upload size={14} /> {t("Импорт JSON")}<input type="file" accept="application/json" hidden onChange={e => e.target.files?.[0] && importBackup(e.target.files[0])} /></label>
        <button className="secondary" onClick={diagnostics}><Copy size={14} /> {t("Копировать диагностику")}</button>
      </div>
      {backupCounts && <div className="backup-preview"><b>Предпросмотр резервной копии</b>{Object.entries(backupCounts).map(([key, count]) => <span key={key}>{key}: {count}</span>)}<button className="primary" disabled={importBusy} onClick={commitImport}>{importBusy ? "Импорт..." : "Подтвердить импорт"}</button><button className="secondary" onClick={() => { setBackup(null); setBackupCounts(null); }}>Отмена</button></div>}
      <p className="helper"><b>Важно:</b> {t("Импорт добавляет отсутствующие записи и не перезаписывает существующие. Скриншоты и файлы Storage в JSON не входят и не переносятся при импорте. Для восстановления изображений используй исходные файлы и повторную загрузку. Удалённые карточки MSNR можно восстановить в разделе MSNR.")}</p>
    </section>

    <section className="panel settings-section">
      <h2>{t("Подключения и версия")}</h2>
      <p>{t("Ключи и секреты не отображаются. Статус «подключён» допустим только после успешной проверки доступа.")}</p>
      <p>Поддержка проекта: <a href="https://github.com/smartrun-cpu/DeskAI/issues" target="_blank" rel="noreferrer">сообщить о проблеме в GitHub Issues</a>. Перед отправкой не прикладывай ключи, пароли и приватные данные.</p>
      <p>Версия интерфейса: 0.2.0</p>
    </section>

    <section className="panel settings-section">
      <h2>{t("Поддержка и FAQ")}</h2>
      <details><summary>{t("Где меняется пароль?")}</summary><p>В Vercel: Project → Settings → Environment Variables → DESKAI_ACCESS_PASSWORD. После изменения нужен новый deployment.</p></details>
      <details><summary>{t("Где хранятся даты и время?")}</summary><p>{t("Временные отметки хранятся в UTC. Часовой пояс нужен только для отображения. Даты сделок без времени хранятся как календарная дата.")}</p></details>
      <details><summary>{t("Что входит в экспорт?")}</summary><p>{t("JSON содержит доступные записи и настройки; CSV содержит журнал сделок. Файлы приватного Storage не включаются.")}</p></details>
      <details><summary>{t("Почему поставщик не отмечен как подключённый?")}</summary><p>{t("CSV-импорт не означает подключение к счёту. Статус API можно менять только после успешной проверки доступа.")}</p></details>
    </section>

    {msg && <p className="customizer-message">{msg}</p>}
  </div>;
}
