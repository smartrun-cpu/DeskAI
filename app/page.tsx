"use client";

import { useEffect, useState } from "react";
import TradeJournal from "./components/TradeJournal";
import Playbook from "./components/Playbook";
import TopDownAnalysis from "./components/TopDownAnalysis";
import MarketProfile from "./components/MarketProfile";
import EdgeDatabase from "./components/EdgeDatabase";
import ScreenshotAnalysis from "./components/ScreenshotAnalysis";
import Strategies from "./components/Strategies";
import WorkspaceCustomizer from "./components/WorkspaceCustomizer";
import MSNR from "./components/MSNR";
import SettingsDashboard from "./components/SettingsDashboard";
import ProviderDataHub from "./components/ProviderDataHub";
import ModuleBlockCustomizer,{useModuleBlocks,ModuleBlock} from "./components/ModuleBlockCustomizer";
import { mergeWorkspaceConfig } from "@/lib/workspace-config";
import { t } from "@/lib/i18n";
import {
  Activity, BarChart3, BookOpen, BrainCircuit, Cable, CandlestickChart, FileImage,
  ChevronDown, CircleHelp, Database, LayoutDashboard, Menu, Newspaper,
  Plug, Settings, ShieldCheck, SlidersHorizontal, Sparkles, Wallet,
  Languages, Search, Bell, Plus, ExternalLink, CheckCircle2, Circle, LogOut,
  ArrowUpRight, ArrowDownRight, PanelLeftClose
} from "lucide-react";

type Tab = "overview" | "ai" | "mcp" | "data" | "topdown" | "journal" | "playbook" | "marketprofile" | "msnr" | "edge" | "screenshots" | "strategies" | "settings";
const nav: { id: Tab; label: string; icon: any }[] = [
  { id: "overview", label: "Обзор рынка", icon: LayoutDashboard },
  { id: "ai", label: "AI Hub", icon: BrainCircuit },
  { id: "mcp", label: "MCP Hub", icon: Cable },
  { id: "data", label: "Поставщики данных", icon: Database },
  { id: "topdown", label: "Top-Down Analysis", icon: BarChart3 },
  { id: "journal", label: "Trade Journal", icon: BookOpen },
  { id: "playbook", label: "ICT / CRT Playbook", icon: CandlestickChart },
  { id: "marketprofile", label: "TPO / Order Flow", icon: Activity },
  { id: "msnr", label: "MSNR", icon: Activity },
  { id: "edge", label: "Edge Database", icon: Database },
  { id: "screenshots", label: "Анализ скриншотов", icon: FileImage },
  { id: "strategies", label: "Стратегии", icon: BookOpen },
  { id: "settings", label: "Настройки", icon: Settings }
];

const initialProviders = [
  { name: "OpenAI", models: "GPT models", status: "Не подключён", color: "mint" },
  { name: "Anthropic", models: "Claude models", status: "Не подключён", color: "orange" },
  { name: "Google", models: "Gemini models", status: "Не подключён", color: "blue" },
  { name: "OpenAI-compatible API", models: "Любой совместимый endpoint", status: "Можно добавить", color: "purple" }
];

function Header({ title, workspaceName }: { title: string; workspaceName: string }) {
  return <header className="topbar">
    <div className="crumb"><span>{workspaceName}</span><span className="slash">/</span><b>{title}</b></div>
    <div className="top-actions">
      <div className="market-pill"><span className="live-dot"/> Режим демонстрации</div>
      <button className="icon-btn" aria-label="Поиск"><Search size={17}/></button>
      <button className="icon-btn" aria-label="Уведомления"><Bell size={17}/></button>
      <button className="icon-btn" aria-label="Выйти" title="Выйти" onClick={async()=>{await fetch("/api/auth/logout",{method:"POST"});window.location.assign("/login");}}><LogOut size={17}/></button>
      <div className="avatar">ME</div>
    </div>
  </header>;
}

function Stat({ label, value, change, positive }: { label: string; value: string; change: string; positive?: boolean }) {
  return <div className="stat-card">
    <div className="stat-label">{label}</div><div className="stat-value">{value}</div>
    <div className={positive ? "stat-change up" : "stat-change down"}>
      {positive ? <ArrowUpRight size={14}/> : <ArrowDownRight size={14}/>} {change}
    </div>
  </div>;
}

function Overview({config}:{config:ReturnType<typeof mergeWorkspaceConfig>}) {
  const [showCustomizer,setShowCustomizer]=useState(false);
  const [instrument,setInstrument]=useState(config.instrumentCatalog.find(x=>x.visible)?.label||"");
  useEffect(()=>{const symbols=config.instrumentCatalog.filter(x=>x.visible).sort((a,b)=>a.order-b.order);if(symbols.length&&!symbols.some(x=>x.label===instrument))setInstrument(symbols[0].label);},[config.instrumentCatalog,instrument]);
  const item=(id:string)=>config.overviewBlocks.find(x=>x.id===id);
  const visible=(id:string)=>item(id)?.visible!==false;
  const order=(id:string)=>item(id)?.order??0;
  const label=(id:string,fallback:string)=>item(id)?.label||fallback;
  return <>
    <div className="page-heading"><div><div className="eyebrow">WORKSPACE</div><h1>Обзор рынка</h1><p>Единое пространство для анализа и наблюдений.</p></div><button className="secondary" onClick={()=>setShowCustomizer(true)}><SlidersHorizontal size={16}/> Настроить обзор</button></div>
    <div className="notice"><ShieldCheck size={18}/><div><b>Демонстрационный режим</b><span>Показатели ниже тестовые. Реальные котировки появятся после настройки поставщика данных.</span></div></div>
    <div className="overview-layout">
      {visible("marketStats")&&<div className="overview-block" style={{order:order("marketStats")}}><div className="section-title"><h2>{label("marketStats","Рыночные показатели")}</h2><button className="icon-btn" title="Настроить этот блок" onClick={()=>setShowCustomizer(true)}><SlidersHorizontal size={14}/></button></div><div className="stats-grid">
        <Stat label="S&P 500" value="—" change="Источник не подключён"/><Stat label="NASDAQ 100" value="—" change="Источник не подключён"/><Stat label="DAX 40" value="—" change="Источник не подключён"/><Stat label="GOLD" value="—" change="Источник не подключён"/>
      </div></div>}
      {visible("chart")&&<section className="panel overview-block" style={{order:order("chart")}}>
        <div className="panel-head"><div><h2>{label("chart","Market workspace")}</h2><p>График и рабочие инструменты</p></div><div className="settings-actions"><button className="icon-btn" title="Настроить этот блок" onClick={()=>setShowCustomizer(true)}><SlidersHorizontal size={14}/></button><button className="tag-btn">TradingView <ExternalLink size={13}/></button></div></div>
        <div className="chart-placeholder"><div className="chart-watermark"><CandlestickChart size={32}/><b>График будет подключён здесь</b><span>TradingView Widget или собственный Datafeed</span></div><div className="chart-grid-lines"><i/><i/><i/><i/></div></div>
        <div className="chart-foot"><span>Источник данных: не выбран</span><span>Таймфрейм: 1H</span><label>{t("Инструмент")} <select value={instrument} onChange={e=>setInstrument(e.target.value)}>{config.instrumentCatalog.filter(x=>x.visible).sort((a,b)=>a.order-b.order).map(x=><option key={x.id} value={x.label}>{x.label}</option>)}</select></label></div>
      </section>}
      {visible("connections")&&<section className="panel overview-block" style={{order:order("connections")}}>
        <div className="panel-head"><div><h2>{label("connections","Подключения")}</h2><p>Состояние интеграций</p></div><div className="settings-actions"><button className="icon-btn" title="Настроить этот блок" onClick={()=>setShowCustomizer(true)}><SlidersHorizontal size={14}/></button><Plug size={17} className="muted"/></div></div>
        {["AI Provider","MCP Server","Market Data","TradingView"].map((x,i)=><div className="connection-row" key={x}><div className="connection-icon"><Cable size={16}/></div><div className="connection-text"><b>{x}</b><span>{i===0?"Модель не выбрана":i===1?"Серверы не добавлены":i===2?"Поставщик не выбран":"Ожидает настройки"}</span></div><span className="status-dot"/></div>)}
        <button className="text-button">Управлять подключениями <ArrowUpRight size={14}/></button>
      </section>}
      {visible("aiAnalysis")&&<section className="panel overview-block" style={{order:order("aiAnalysis")}}><div className="panel-head"><div><h2>{label("aiAnalysis","AI Analysis")}</h2><p>Аналитика по запросу</p></div><div className="settings-actions"><button className="icon-btn" title="Настроить этот блок" onClick={()=>setShowCustomizer(true)}><SlidersHorizontal size={14}/></button><Sparkles size={17} className="muted"/></div></div><div className="empty-state"><BrainCircuit size={25}/><b>AI-модель пока не подключена</b><span>Добавьте провайдера в AI Hub, чтобы включить анализ.</span></div></section>}
      {visible("observations")&&<section className="panel overview-block" style={{order:order("observations")}}><div className="panel-head"><div><h2>{label("observations","Последние наблюдения")}</h2><p>Ваш журнал рынка</p></div><div className="settings-actions"><button className="icon-btn" title="Настроить этот блок" onClick={()=>setShowCustomizer(true)}><SlidersHorizontal size={14}/></button><BookOpen size={17} className="muted"/></div></div><div className="empty-state"><BookOpen size={25}/><b>Записей пока нет</b><span>Сохраняйте сценарии и результаты анализа в журнал.</span></div></section>}
      {config.overviewBlocks.filter(x=>x.visible&&!["marketStats","chart","connections","aiAnalysis","observations"].includes(x.id)).map(block=><section className="panel overview-block" key={block.id} style={{order:block.order}}><div className="panel-head"><h2>{block.label}</h2><button className="icon-btn" title="Настроить этот блок" onClick={()=>setShowCustomizer(true)}><SlidersHorizontal size={14}/></button></div><div className="empty-state"><b>Пользовательский блок</b><span>Этот блок добавлен в настройках рабочего пространства.</span></div></section>)}
    </div>
    {showCustomizer&&<WorkspaceCustomizer scope="overview" onClose={()=>setShowCustomizer(false)}/>}
  </>;
}
const aiBlockDefaults:ModuleBlock[]=[{id:"catalog",label:"Каталог AI-провайдеров",visible:true,order:0},{id:"routing",label:"Распределение задач",visible:true,order:1}];
const mcpBlockDefaults:ModuleBlock[]=[{id:"add",label:"Добавление MCP-сервера",visible:true,order:0},{id:"servers",label:"Список серверов",visible:true,order:1},{id:"guide",label:"Как работает подключение",visible:true,order:2}];
function AIHub() {
  const [showCustomizer,setShowCustomizer]=useState(false);
  const blocks=useModuleBlocks("ai",aiBlockDefaults);const shown=(id:string)=>blocks.find(x=>x.id===id)?.visible!==false;
  const [providers, setProviders] = useState(initialProviders);
  const [showForm, setShowForm] = useState(false);
  const [providerName, setProviderName] = useState("");
  const [endpoint, setEndpoint] = useState("");
  return <>
    <div className="page-heading"><div><div className="eyebrow">INTELLIGENCE LAYER</div><h1>AI Hub</h1><p>Подключайте разные модели и назначайте их для отдельных задач.</p></div><div className="journal-actions"><button className="secondary" onClick={()=>setShowCustomizer(true)}>Настроить</button><button className="primary" onClick={()=>setShowForm(!showForm)}><Plus size={16}/> Добавить провайдера</button></div></div>
    <div className="notice"><ShieldCheck size={18}/><div><b>Безопасное хранение ключей</b><span>В рабочей версии ключи будут передаваться только серверу и храниться в зашифрованном виде. Не вставляйте реальные ключи в этот прототип.</span></div></div>
    {showForm && <section className="panel form-panel"><h2>Новый AI-провайдер</h2><div className="form-grid"><label>Название<input value={providerName} onChange={e=>setProviderName(e.target.value)} placeholder="Например, Mistral"/></label><label>API endpoint<input value={endpoint} onChange={e=>setEndpoint(e.target.value)} placeholder="https://api.example.com/v1"/></label></div><div className="form-actions"><button className="secondary" onClick={()=>setShowForm(false)}>Отмена</button><button className="primary" onClick={()=>{if(providerName.trim()){setProviders([...providers,{name:providerName,models:endpoint||"Совместимый API",status:"Черновик подключения",color:"purple"}]);setProviderName("");setEndpoint("");setShowForm(false)}}}>Добавить в список</button></div></section>}
    {shown("catalog")&&<><div className="section-title"><h2>Провайдеры</h2><span>{providers.length} доступно в каталоге</span></div>
    <div className="provider-grid">{providers.map((p,i)=><div className="panel provider-card" key={p.name}><div className={"provider-mark "+p.color}>{p.name.slice(0,1)}</div><div className="provider-main"><b>{p.name}</b><span>{p.models}</span></div><div className="provider-status"><Circle size={8}/>{p.status}</div><button className="secondary small" onClick={()=>alert("Подключение будет реализовано на серверном этапе. Сейчас это интерфейсный прототип.")}>Настроить</button></div>)}</div>
    </>}
    {shown("routing")&&<section className="panel routing-panel"><div className="panel-head"><div><h2>Распределение задач</h2><p>Назначение AI-модели на тип анализа</p></div><SlidersHorizontal size={17} className="muted"/></div>
      {["Анализ скриншотов","Рыночная структура","Проверка сценариев","Сводка новостей"].map(x=><div className="route-row" key={x}><span>{x}</span><select defaultValue=""><option value="">Модель не назначена</option><option>OpenAI</option><option>Anthropic</option><option>Google</option></select></div>)}
    </section>}
    {showCustomizer&&<ModuleBlockCustomizer moduleKey="ai" title="Настроить AI Hub" defaults={aiBlockDefaults} onClose={()=>setShowCustomizer(false)}/>}
  </>;
}

function MCPHub() {
  const [showCustomizer,setShowCustomizer]=useState(false);
  const blocks=useModuleBlocks("mcp",mcpBlockDefaults);const shown=(id:string)=>blocks.find(x=>x.id===id)?.visible!==false;
  const [url,setUrl] = useState("https://mcp.tradingview.com/mcp");
  const [name,setName] = useState("TradingView MCP");
  const [servers,setServers] = useState<{name:string;url:string;status:string}[]>([]);
  return <>
    <div className="page-heading"><div><div className="eyebrow">INTEGRATION LAYER</div><h1>MCP Hub</h1><p>Единая точка подключения MCP-серверов и внешних инструментов.</p></div><div className="journal-actions"><button className="secondary" onClick={()=>setShowCustomizer(true)}>Настроить</button><span className="badge">MCP-ready</span></div></div>
    <div className="notice"><ShieldCheck size={18}/><div><b>Контроль разрешений</b><span>Каждый сервер будет иметь отдельные разрешения. По умолчанию новые инструменты работают только в режиме чтения.</span></div></div>
    {shown("add")&&<section className="panel form-panel"><h2>Добавить MCP-сервер</h2><div className="form-grid"><label>Название<input value={name} onChange={e=>setName(e.target.value)}/></label><label>URL сервера<input value={url} onChange={e=>setUrl(e.target.value)}/></label></div><div className="form-actions"><button className="primary" onClick={()=>{if(name.trim()&&url.trim()){setServers([...servers,{name,url,status:"Ожидает серверной авторизации"}]);}}}><Plus size={15}/> Добавить сервер</button></div><p className="helper">Добавление в список пока локальное. Реальный MCP-клиент, OAuth и проксирование запросов требуют серверной реализации.</p></section>}
    {shown("servers")&&<><div className="section-title"><h2>Подключённые серверы</h2><span>{servers.length} в этом сеансе</span></div>
    {servers.length===0?<div className="panel empty-state wide"><Cable size={26}/><b>Серверы ещё не добавлены</b><span>Добавьте TradingView MCP или собственный MCP endpoint.</span></div>:servers.map((s,i)=><div className="panel server-row" key={i}><div className="connection-icon"><Cable size={17}/></div><div className="connection-text"><b>{s.name}</b><span>{s.url}</span><small>{s.status}</small></div><span className="read-only">READ ONLY</span></div>)}
    </>}
    {shown("guide")&&<section className="panel info-panel"><h2>Как будет работать подключение</h2><ol><li>Сервер регистрируется в MCP Hub.</li><li>Платформа получает список доступных инструментов.</li><li>Администратор разрешает конкретные инструменты.</li><li>AI-модели вызывают только разрешённые инструменты через серверный шлюз.</li></ol></section>}
    {showCustomizer&&<ModuleBlockCustomizer moduleKey="mcp" title="Настроить MCP Hub" defaults={mcpBlockDefaults} onClose={()=>setShowCustomizer(false)}/>}
  </>;
}

function DataHub() {
  const [source,setSource] = useState("TradingView");
  return <>
    <div className="page-heading"><div><div className="eyebrow">MARKET DATA LAYER</div><h1>Поставщики данных</h1><p>Управление котировками, историей, новостями и фундаментальными данными.</p></div><button className="secondary"><Plus size={16}/> Добавить источник</button></div>
    <div className="notice"><Activity size={18}/><div><b>Единый Data Hub</b><span>Все источники будут нормализованы в общий формат, чтобы аналитические модули не зависели от конкретного поставщика.</span></div></div>
    <section className="panel form-panel"><h2>Выберите основной источник</h2><div className="source-options">{["TradingView","Binance","Bybit","Financial Modeling Prep","Собственный API"].map(x=><button key={x} onClick={()=>setSource(x)} className={source===x?"source-option selected":"source-option"}><span>{source===x?<CheckCircle2 size={16}/>:<Circle size={16}/>}</span>{x}</button>)}</div><div className="source-detail"><b>{source}</b><p>{source==="TradingView"?"Планируемая интеграция: официальный MCP для доступных инструментов и отдельный графический компонент. Доступность данных зависит от подписки и условий сервиса.":"Подключение будет выполняться через отдельный адаптер поставщика и серверное хранение учётных данных."}</p><span className="pending">Не подключён</span></div></section>
    <div className="content-grid lower"><section className="panel"><h2>Классы данных</h2>{["Свечи OHLCV","Исторические данные","Объём и Delta","Фундаментальные показатели","Экономический календарь","Новости"].map(x=><div className="check-row" key={x}><Circle size={14}/>{x}<span>Ожидает источник</span></div>)}</section><section className="panel"><h2>Правила качества</h2><div className="rule"><b>Источник и время</b><span>Каждая запись хранит происхождение и timestamp.</span></div><div className="rule"><b>Никаких выдуманных данных</b><span>Нет данных — модуль явно показывает, что источник не подключён.</span></div><div className="rule"><b>Сверка</b><span>При наличии нескольких источников значения можно сравнивать.</span></div></section></div>
  </>;
}

function Placeholder({ title, desc }: { title: string; desc: string }) {
  return <><div className="page-heading"><div><div className="eyebrow">WORKSPACE MODULE</div><h1>{title}</h1><p>{desc}</p></div></div><div className="panel empty-state wide"><CircleHelp size={28}/><b>Модуль запланирован</b><span>Подключим его после настройки базовой архитектуры и источников данных.</span></div></>;
}

export default function Home() {
  const [tab,setTab] = useState<Tab>("overview");
  const [mobileOpen,setMobileOpen] = useState(false);
  const [showMenuCustomizer,setShowMenuCustomizer] = useState(false);
  const [workspaceConfig,setWorkspaceConfig]=useState(mergeWorkspaceConfig(null));
  const [workspaceName,setWorkspaceName]=useState("Trading Desk");
  useEffect(()=>{let firstLoad=true;const load=()=>fetch("/api/data/settings",{cache:"no-store"}).then(async r=>{if(!r.ok)throw new Error("settings");return r.json();}).then(data=>{const row=(data.settings||[]).find((x:{setting_key:string})=>x.setting_key==="workspace_customization");setWorkspaceConfig(mergeWorkspaceConfig(row?.setting_value));const prefs=(data.settings||[]).find((x:{setting_key:string})=>x.setting_key==="site_preferences")?.setting_value as {workspaceName?:string;startSection?:string;theme?:string;density?:string;textSize?:string;language?:string;timezone?:string;timeFormat?:string;dateFormat?:string;weekStart?:string}|undefined;if(prefs){if(prefs.workspaceName){setWorkspaceName(prefs.workspaceName);document.title=prefs.workspaceName;}if(firstLoad&&prefs.startSection)setTab(prefs.startSection as Tab);if(prefs.theme)document.documentElement.dataset.theme=prefs.theme;if(prefs.density)document.documentElement.dataset.density=prefs.density;if(prefs.textSize)document.documentElement.dataset.textSize=prefs.textSize;if(prefs.language)document.documentElement.lang=prefs.language;if(prefs.timezone)document.documentElement.dataset.timezone=prefs.timezone;if(prefs.timeFormat)document.documentElement.dataset.timeFormat=prefs.timeFormat;if(prefs.dateFormat)document.documentElement.dataset.dateFormat=prefs.dateFormat;if(prefs.weekStart)document.documentElement.dataset.weekStart=prefs.weekStart;}firstLoad=false;}).catch(()=>{firstLoad=false;});load();window.addEventListener("deskai:workspace-customization-updated",load);return()=>window.removeEventListener("deskai:workspace-customization-updated",load);},[]);
  const customizedNav=workspaceConfig.menuItems.filter(item=>item.visible||item.id==="settings").sort((a,b)=>a.order-b.order).map(item=>{const existing=nav.find(n=>n.id===item.id);return existing?{...existing,label:item.label===existing.label?t(existing.label):item.label}:{id:item.id as Tab,label:item.label,icon:LayoutDashboard};});
  const title = customizedNav.find(n=>n.id===tab)?.label || "Пользовательский раздел";
  return <div className="app-shell">
    <aside className={mobileOpen?"sidebar open":"sidebar"}>
      <div className="brand"><div className="brand-symbol"><Activity size={19}/></div><div><b>{workspaceName.toUpperCase()}</b><span>AI MARKET WORKSPACE</span></div><button className="collapse" onClick={()=>setMobileOpen(false)}><PanelLeftClose size={17}/></button></div>
      <div className="workspace-label">WORKSPACE</div>
      <nav>{customizedNav.map(n=>{const Icon=n.icon;return <button key={n.id} onClick={()=>{setTab(n.id);setMobileOpen(false)}} className={tab===n.id?"nav-item active":"nav-item"}><Icon size={17}/><span>{n.label}</span>{n.id==="ai"||n.id==="mcp"?<i className="nav-new"/>:null}</button>})}</nav><button className="nav-item" onClick={()=>setShowMenuCustomizer(true)}><SlidersHorizontal size={17}/><span>{t("Настроить меню")}</span></button>
      <div className="sidebar-bottom"><div className="plan-card"><div className="plan-icon"><Wallet size={16}/></div><b>Ваше пространство</b><span>Локальный прототип</span><div className="plan-line"/></div><button className="nav-item"><Languages size={17}/><span>Русский / Українська</span><ChevronDown size={14}/></button><div className="user-row"><div className="avatar">TD</div><div><b>Trader</b><span>Личный кабинет</span></div><Settings size={16}/></div></div>
      {showMenuCustomizer&&<WorkspaceCustomizer scope="layout" onClose={()=>setShowMenuCustomizer(false)}/>}
    </aside>
    <main className="main-area"><Header title={title} workspaceName={workspaceName}/><button className="mobile-menu" onClick={()=>setMobileOpen(!mobileOpen)}><Menu size={19}/></button><div className="page-content">
      {tab==="overview"?<Overview config={workspaceConfig}/>:tab==="ai"?<AIHub/>:tab==="mcp"?<MCPHub/>:tab==="data"?<ProviderDataHub/>:tab==="topdown"?<TopDownAnalysis/>:tab==="journal"?<TradeJournal/>:tab==="playbook"?<Playbook/>:tab==="marketprofile"?<MarketProfile/>:tab==="msnr"?<MSNR/>:tab==="edge"?<EdgeDatabase/>:tab==="screenshots"?<ScreenshotAnalysis/>:tab==="strategies"?<Strategies/>:tab==="settings"?<SettingsDashboard/>:<Placeholder title={title} desc="Пользовательский раздел рабочего пространства."/>}
      <footer>TRADING DESK <span>•</span> DeskAI 0.2.0 <span>•</span> Реальные данные не подключены</footer>
    </div></main>
  </div>;
}
