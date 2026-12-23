export type CustomFieldType = "text" | "number" | "date" | "select" | "checkbox" | "url" | "textarea";
export type ConfigItem = { id: string; label: string; visible: boolean; order: number; type?: CustomFieldType; options?: string[]; builtin?: boolean };
export type BlockValueLists = {instruments:string[];setups:string[];outcomes:string[]};
export type WorkspaceConfig = {
  instrumentCatalog: ConfigItem[];
  timeframes: ConfigItem[];
  topdownTimeframes:ConfigItem[];
  screenshotTimeframes:ConfigItem[];
  msnrTimeframes:ConfigItem[];
  strategyTimeframes:ConfigItem[];
  journalFields: ConfigItem[];
  edgeFields: ConfigItem[];
  topdownFields: ConfigItem[];
  menuItems: ConfigItem[];
  overviewBlocks: ConfigItem[];
  lists: { instruments: string[]; setups: string[]; outcomes: string[] };
  listsByBlock: { journal: BlockValueLists; edge: BlockValueLists; screenshots: BlockValueLists; msnr: BlockValueLists; strategies: BlockValueLists };
};
const items = (rows: Array<[string,string,CustomFieldType?]>): ConfigItem[] =>
  rows.map(([id,label,type="text"],order)=>({id,label,type,visible:true,order,builtin:true}));
export const DEFAULT_WORKSPACE_CONFIG: WorkspaceConfig = {
  instrumentCatalog: items([["eur","EUR"],["gbp","GBP"],["dax","DAX"],["sp","S&P"],["nas100","NAS100"],["xau","XAU"],["dax40","DAX40"],["nasdaq100","NASDAQ100"],["sp500","SP500"],["gold","GOLD"],["eurusd","EURUSD"],["btcusd","BTCUSD"]]),
  timeframes: items([["mn","MN"],["w1","W1"],["d1","D1"],["h4","H4"],["h1","H1"],["m15","M15"]]),
  topdownTimeframes:items([["mn","MN"],["w1","W1"],["d1","D1"],["h4","H4"],["h1","H1"],["m15","M15"]]),
  screenshotTimeframes:items([["mn","MN"],["w1","W1"],["d1","D1"],["h4","H4"],["h1","H1"],["m15","M15"]]),
  msnrTimeframes:items([["mn","MN"],["w1","W1"],["d1","D1"],["h4","H4"],["h1","H1"],["m15","M15"]]),
  strategyTimeframes:items([["mn","MN"],["w1","W1"],["d1","D1"],["h4","H4"],["h1","H1"],["m15","M15"]]),
  journalFields: items([["date","Дата","date"],["instrument","Инструмент"],["direction","Направление","select"],["setup","Сетап","select"],["entry","Вход","number"],["stop","Стоп","number"],["exit","Выход","number"],["resultR","Результат R","number"],["notes","Заметки","textarea"]]),
  edgeFields: items([["date","Дата","date"],["instrument","Инструмент"],["setup","Сетап","select"],["context","Контекст","textarea"],["condition","Проверяемое условие","textarea"],["outcome","Исход","select"],["notes","Заметки","textarea"]]),
  topdownFields: items([["bias","Наблюдаемый контекст","textarea"],["structure","Структура","textarea"],["levels","Уровни и диапазоны","textarea"],["notes","Дополнительные заметки","textarea"]]),
  menuItems: items([["overview","Обзор рынка"],["ai","AI Hub"],["mcp","MCP Hub"],["data","Поставщики данных"],["topdown","Top-Down Analysis"],["journal","Trade Journal"],["playbook","ICT / CRT Playbook"],["marketprofile","TPO / Order Flow"],["msnr","MSNR"],["edge","Edge Database"],["screenshots","Анализ скриншотов"],["strategies","Стратегии"],["settings","Настройки"]]),
  overviewBlocks: items([["marketStats","Рыночные показатели"],["chart","График"],["connections","Подключения"],["aiAnalysis","AI Analysis"],["observations","Последние наблюдения"]]),
  lists: { instruments: ["DAX40","NASDAQ100","SP500","GOLD","EURUSD","BTCUSD"], setups: ["Sweep + BOS","Breakout","Retest","Range"], outcomes: ["Подтверждено","Не подтвердилось","Неясно"] },
  listsByBlock: {
    journal:{instruments:["DAX40","NASDAQ100","SP500","GOLD","EURUSD","BTCUSD"],setups:["Sweep + BOS","Breakout","Retest","Range"],outcomes:[]},
    edge:{instruments:["DAX40","NASDAQ100","SP500","GOLD","EURUSD","BTCUSD"],setups:["Sweep + BOS","Breakout","Retest","Range"],outcomes:["Подтверждено","Не подтвердилось","Неясно"]},
    screenshots:{instruments:["DAX40","NASDAQ100","SP500","GOLD","EURUSD","BTCUSD"],setups:[],outcomes:[]},
    msnr:{instruments:["DAX40","NASDAQ100","SP500","GOLD","EURUSD","BTCUSD"],setups:[],outcomes:[]},
    strategies:{instruments:["DAX40","NASDAQ100","SP500","GOLD","EURUSD","BTCUSD"],setups:[],outcomes:[]}
  }
};
export function mergeWorkspaceConfig(value: unknown): WorkspaceConfig {
  const source = value && typeof value === "object" ? value as Partial<WorkspaceConfig> : {};
  const mergeItems = (key: keyof Pick<WorkspaceConfig,"timeframes"|"topdownTimeframes"|"screenshotTimeframes"|"msnrTimeframes"|"strategyTimeframes"|"journalFields"|"edgeFields"|"topdownFields"|"menuItems"|"overviewBlocks">) => {
    const defaults = DEFAULT_WORKSPACE_CONFIG[key];
    const legacyTimeframes = ["topdownTimeframes","screenshotTimeframes","msnrTimeframes","strategyTimeframes"].includes(String(key)) && Array.isArray(source.timeframes) ? source.timeframes as ConfigItem[] : [];
    const incoming = Array.isArray(source[key]) ? source[key] as ConfigItem[] : legacyTimeframes;
    const byId = new Map<string,ConfigItem>(incoming.filter(x=>x && typeof x.id==="string").map(x=>[x.id,x] as [string,ConfigItem]));
    const merged = defaults.map(x=>({...x,...(byId.get(x.id)||{})}));
    incoming.filter(x=>x && typeof x.id==="string" && !defaults.some(d=>d.id===x.id)).forEach(x=>merged.push(x));
    return merged.sort((a,b)=>(a.order??0)-(b.order??0));
  };
  const lists = source.lists && typeof source.lists==="object" ? source.lists : DEFAULT_WORKSPACE_CONFIG.lists;
  const legacyInstrumentValues = [
    ...(Array.isArray(lists.instruments) ? lists.instruments : []),
    ...Object.values((source as any).listsByBlock || {}).flatMap((group:any) => Array.isArray(group?.instruments) ? group.instruments : [])
  ].filter((value): value is string => typeof value === "string" && value.trim().length > 0);
  const savedCatalog = Array.isArray((source as any).instrumentCatalog) ? (source as any).instrumentCatalog as ConfigItem[] : null;
  const catalogSource = savedCatalog || [...DEFAULT_WORKSPACE_CONFIG.instrumentCatalog, ...Array.from(new Set(legacyInstrumentValues)).map((label,index)=>({id:`legacy-${label.toLowerCase().replace(/[^a-z0-9]+/g,"-")}-${index}`,label,visible:true,order:100+index}))];
  const catalogById = new Map<string,ConfigItem>();
  const catalogLabels = new Set<string>();
  catalogSource.filter(x=>x&&typeof x.id==="string"&&typeof x.label==="string").forEach(x=>{const normalized=x.label.trim().toLowerCase();if(!normalized||catalogLabels.has(normalized))return;catalogLabels.add(normalized);const fallbackOrder=catalogById.size;catalogById.set(x.id,{...x,visible:x.visible!==false,order:Number.isFinite(x.order)?x.order:fallbackOrder,label:x.label.trim()});});
  const instrumentCatalog = Array.from(catalogById.values()).sort((a,b)=>(a.order??0)-(b.order??0)).map((x,index)=>({...x,order:index}));
  return {
    instrumentCatalog,
    timeframes: mergeItems("timeframes"),
    topdownTimeframes: mergeItems("topdownTimeframes"), screenshotTimeframes: mergeItems("screenshotTimeframes"), msnrTimeframes: mergeItems("msnrTimeframes"), strategyTimeframes: mergeItems("strategyTimeframes"),
    journalFields: mergeItems("journalFields"),
    edgeFields: mergeItems("edgeFields"), topdownFields: mergeItems("topdownFields"),
    menuItems: mergeItems("menuItems"), overviewBlocks: mergeItems("overviewBlocks"),
    lists: {
      instruments: Array.isArray(lists.instruments) ? lists.instruments : DEFAULT_WORKSPACE_CONFIG.lists.instruments,
      setups: Array.isArray(lists.setups) ? lists.setups : DEFAULT_WORKSPACE_CONFIG.lists.setups,
      outcomes: Array.isArray(lists.outcomes) ? lists.outcomes : DEFAULT_WORKSPACE_CONFIG.lists.outcomes
    },
    listsByBlock: (()=>{const incoming=(source as any).listsByBlock||{};const legacy={instruments:Array.isArray(lists.instruments)?lists.instruments:DEFAULT_WORKSPACE_CONFIG.lists.instruments,setups:Array.isArray(lists.setups)?lists.setups:DEFAULT_WORKSPACE_CONFIG.lists.setups,outcomes:Array.isArray(lists.outcomes)?lists.outcomes:DEFAULT_WORKSPACE_CONFIG.lists.outcomes};const copy=(key:string,defaults:BlockValueLists)=>{const saved=incoming[key]||{};return {instruments:Array.isArray(saved.instruments)?saved.instruments:legacy.instruments,setups:Array.isArray(saved.setups)?saved.setups:legacy.setups,outcomes:Array.isArray(saved.outcomes)?saved.outcomes:defaults.outcomes.length?defaults.outcomes:legacy.outcomes};};return {journal:copy("journal",DEFAULT_WORKSPACE_CONFIG.listsByBlock.journal),edge:copy("edge",DEFAULT_WORKSPACE_CONFIG.listsByBlock.edge),screenshots:copy("screenshots",DEFAULT_WORKSPACE_CONFIG.listsByBlock.screenshots),msnr:copy("msnr",DEFAULT_WORKSPACE_CONFIG.listsByBlock.msnr),strategies:copy("strategies",DEFAULT_WORKSPACE_CONFIG.listsByBlock.strategies)};})()
  };
}
