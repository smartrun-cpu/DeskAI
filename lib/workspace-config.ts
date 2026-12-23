export type CustomFieldType = "text" | "number" | "date" | "select" | "checkbox" | "url" | "textarea";
export type ConfigItem = { id: string; label: string; visible: boolean; order: number; type?: CustomFieldType; options?: string[]; builtin?: boolean };
export type BlockValueLists = {instruments:string[];setups:string[];outcomes:string[]};
export type WorkspaceConfig = {
  timeframes: ConfigItem[];
  timeframesByBlock: {topdown:ConfigItem[];screenshots:ConfigItem[];msnr:ConfigItem[];strategies:ConfigItem[]};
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
  timeframes: items([["mn","MN"],["w1","W1"],["d1","D1"],["h4","H4"],["h1","H1"],["m15","M15"]]),
  timeframesByBlock: {topdown:items([["mn","MN"],["w1","W1"],["d1","D1"],["h4","H4"],["h1","H1"],["m15","M15"]]),screenshots:items([["mn","MN"],["w1","W1"],["d1","D1"],["h4","H4"],["h1","H1"],["m15","M15"]]),msnr:items([["mn","MN"],["w1","W1"],["d1","D1"],["h4","H4"],["h1","H1"],["m15","M15"]]),strategies:items([["mn","MN"],["w1","W1"],["d1","D1"],["h4","H4"],["h1","H1"],["m15","M15"]])},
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
  const mergeItems = (key: keyof Pick<WorkspaceConfig,"timeframes"|"journalFields"|"edgeFields"|"topdownFields"|"menuItems"|"overviewBlocks">) => {
    const defaults = DEFAULT_WORKSPACE_CONFIG[key];
    const incoming = Array.isArray(source[key]) ? source[key] as ConfigItem[] : [];
    const byId = new Map<string,ConfigItem>(incoming.filter(x=>x && typeof x.id==="string").map(x=>[x.id,x] as [string,ConfigItem]));
    const merged = defaults.map(x=>({...x,...(byId.get(x.id)||{})}));
    incoming.filter(x=>x && typeof x.id==="string" && !defaults.some(d=>d.id===x.id)).forEach(x=>merged.push(x));
    return merged.sort((a,b)=>(a.order??0)-(b.order??0));
  };
  const lists = source.lists && typeof source.lists==="object" ? source.lists : DEFAULT_WORKSPACE_CONFIG.lists;
  return {
    timeframes: mergeItems("timeframes"),
    timeframesByBlock: (()=>{const saved=(source as any).timeframesByBlock||{};const fallback=mergeItems("timeframes");const get=(key:string)=>{const rows=Array.isArray(saved[key])?saved[key] as ConfigItem[]:fallback;const byId=new Map(rows.filter(x=>x&&typeof x.id==="string").map(x=>[x.id,x] as [string,ConfigItem]));return fallback.map(x=>({...x,...(byId.get(x.id)||{})})).concat(rows.filter(x=>x&&typeof x.id==="string"&&!fallback.some(y=>y.id===x.id))).sort((a,b)=>(a.order??0)-(b.order??0));};return {topdown:get("topdown"),screenshots:get("screenshots"),msnr:get("msnr"),strategies:get("strategies")};})(),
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
