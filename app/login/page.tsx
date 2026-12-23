"use client";

import { FormEvent, useState } from "react";
import { LockKeyhole } from "lucide-react";

export default function LoginPage() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const setup = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("setup") === "1";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setLoading(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password })
      });
      const data = await response.json();
      if (!response.ok) setError(data.error || "Не удалось войти.");
      else window.location.assign("/");
    } catch { setError("Ошибка соединения. Попробуй ещё раз."); }
    finally { setLoading(false); }
  }

  return <main className="login-shell">
    <form className="login-card" onSubmit={submit}>
      <div className="login-icon"><LockKeyhole size={22}/></div>
      <div className="eyebrow">PRIVATE WORKSPACE</div>
      <h1>DeskAI</h1>
      <p>Личный доступ к аналитической платформе.</p>
      {setup && <div className="login-warning">Доступ закрыт. Сначала добавь переменные DESKAI_ACCESS_PASSWORD и DESKAI_AUTH_SECRET в настройках окружения Vercel.</div>}
      <label htmlFor="deskai-password">Пароль доступа</label>
      <input id="deskai-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required/>
      {error && <div className="login-error">{error}</div>}
      <button className="primary login-submit" type="submit" disabled={loading}>{loading ? "Проверка..." : "Войти"}</button>
      <span className="login-foot">Доступ предназначен для одного владельца.</span>
    </form>
  </main>;
}
