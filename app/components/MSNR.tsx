"use client";

import { t } from "@/lib/i18n";
import { useEffect, useMemo, useState } from "react";
import { Plus, Save, Trash2, RotateCcw, Upload, Image as ImageIcon, SlidersHorizontal } from "lucide-react";
import WorkspaceCustomizer from "./WorkspaceCustomizer";
import { mergeWorkspaceConfig, WorkspaceConfig } from "@/lib/workspace-config";
import ModuleBlockCustomizer,{useModuleBlocks,ModuleBlock} from "./ModuleBlockCustomizer";
import LearningMaterialsTools from "./LearningMaterialsTools";

type RecordItem={id:string;instrument:string;timeframe:string;level_type:string;price:number|null;status:string;storyline:string;note:string;checklist:Record<string,boolean>;screenshot_path?:string|null;deleted_at?:string|null;imageUrl?:string};
const defaultRuleGroups=[
 {title:"OHLC и Price Rejection",items:[
  "Свечной график показывает Open, High, Low и Close (OHLC).",
  "Линейный график отображает тела через Open/Close и игнорирует фитили.",
  "Price Rejection: рынок пытается дойти до зоны, но отклоняется; остаётся длинный верхний или нижний фитиль.",
  "Свеча Price Rejection имеет более толстое тело, закрывающееся в направлении отклонения."
 ]},
 {title:"Построение SNR и типы",items:[
  "Фокус уровней SNR: закрытие предыдущей свечи и открытие следующей; фитили игнорируются.",
  "Resistance A: линия от Close бычьей свечи к Open следующей медвежьей свечи.",
  "Support V: линия от Close медвежьей свечи к Open следующей бычьей свечи.",
  "Classic / Regular SNR: обычный уровень, где цена касается и отскакивает.",
  "Flipped SNR: пробитый уровень меняет роль.",
  "RBS: Resistance Becomes Support.",
  "SBR: Support Becomes Resistance.",
  "QML: пик головы формирует уровень, который затем ретестуется.",
  "Gap SNR: HTF Gap является скрытой зоной; на LTF проявляется как breakout. HTF Gap SNR = LTF Breakout."
 ]},
 {title:"Fresh / Unfresh, Touch и Miss",items:[
  "Fresh SNR: не пробит фитилём; пробой телом всё ещё считается Fresh.",
  "Unfresh SNR: уровень пробит фитилём.",
  "Touch: первый контакт уровня должен быть фитилём, не телом.",
  "Первый Touch телом считается недействительным; второй и третий Touch фитилём считаются действительными.",
  "Liquidity Sweep может служить дополнительным подтверждением Touch.",
  "Miss: после формирования SNR цена отходит, а фитили следующих свечей не касаются уровня до возврата.",
  "При новом Touch первая свеча может закрыться за уровнем, но вторая не должна закрыться за ним.",
  "При HTF Price Rejection на Weekly/Daily/H4 можно перейти на младший ТФ и искать breakout, не ожидая закрытия HTF свечи."
 ]},
 {title:"Engulfing и Hidden Engulfing",items:[
  "Engulfing: всё тело первой свечи полностью поглощено телом второй.",
  "Engulfing используется для разметки зоны и подтверждения входа при её ретесте.",
  "Вариации: Bullish Engulfing, Bearish Engulfing и Gap Engulfing.",
  "Hidden Engulfing: HTF Gap содержит LTF Engulfing. HTF Gap SNR = LTF Engulfing."
 ]},
 {title:"Trendline и Confluences",items:[
  "Trendline — угловой SNR; пересечение Trendline и SNR описано как Marriage Concept.",
  "Для Trendline сначала используется линейный график, затем свечной.",
  "В Trendline важны точки 1 и 3; точка 2 используется для перемещения линии.",
  "Trendline соединяет минимум два уровня SNR вверх или вниз.",
  "Контакт для сетапа: Touch фитилём SNR в точке 3 Trendline.",
  "Типы Trendline: Regular, Breakout и Trendline Divergence.",
  "Confluence: два или три совпадающих фактора, например SNR + Trendline или два SNR.",
  "QML + Trendline: пик QML является Engulfing и затем ретестуется."
 ]},
 {title:"Storyline, MTF, Roadblocks и 2 TF",items:[
  "Storyline: направление движения от одного уровня к следующему; Monthly→Monthly, Weekly→Weekly, Daily→Daily и далее H4/H1/M30.",
  "Направление Storyline подтверждается BO (RBS/SBR) на один или два ТФ ниже HTF KL.",
  "MTF: Monthly — непоследовательный для направления; Weekly — главный; Daily — ретрейсмент и препятствия для Weekly.",
  "MTF: H4 — подтверждение и препятствия (Gap) для Daily/Weekly; H1 — проверка действительности направления через фитиль или Gap candle.",
  "MTF: M30/M15 — уточнение входов; M5 — скальпинг.",
  "Roadblocks: препятствия или pullbacks внутри Storyline на младшем ТФ, на один шаг ниже HTF.",
  "Правило 2 TF: после Touch свежего HTF SNR с wick rejection перейти на два ТФ ниже для breakout; LTF SNR не обязательно должен быть Fresh.",
  "Weekly Setup = H4 Confirmation.",
  "Daily Setup = H1 Confirmation.",
  "После LTF breakout ожидается pullback к правому плечу или QML."
 ]}
];
const moduleDefaults:ModuleBlock[]=[{id:"form",label:"Карточка уровня",visible:true,order:0},{id:"checklist",label:"Чек-лист сетапа",visible:true,order:1},{id:"cards",label:"Сохранённые уровни",visible:true,order:2}];
export default function MSNR(){
 const [showModuleCustomizer,setShowModuleCustomizer]=useState(false);
 const moduleBlocks=useModuleBlocks("msnr",moduleDefaults);
 const moduleShown=(id:string)=>moduleBlocks.find(x=>x.id===id)?.visible!==false;
 const [items,setItems]=useState<RecordItem[]>([]),[deleted,setDeleted]=useState<RecordItem[]>([]);
 const [selected,setSelected]=useState<RecordItem|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const [instrument,setInstrument]=useState(""),[timeframe,setTimeframe]=useState(""),[levelType,setLevelType]=useState("Classic"),[price,setPrice]=useState(""),[status,setStatus]=useState("Fresh"),[storyline,setStoryline]=useState(""),[note,setNote]=useState(""),[checklist,setChecklist]=useState<Record<string,boolean>>({});
 const [image,setImage]=useState<File|null>(null);
 const [ruleGroups,setRuleGroups]=useState(defaultRuleGroups),[editingRules,setEditingRules]=useState(false);
 const [showCustomizer,setShowCustomizer]=useState(false),[workspaceConfig,setWorkspaceConfig]=useState<WorkspaceConfig>(mergeWorkspaceConfig(null));
 const instruments=workspaceConfig.instrumentCatalog.filter(x=>x.visible).sort((a,b)=>a.order-b.order).map(x=>x.label),timeframes=workspaceConfig.msnrTimeframes.filter(x=>x.visible).sort((a,b)=>a.order-b.order).map(x=>x.label);
 async function load(){const r=await fetch("/api/data/msnr",{cache:"no-store"});if(!r.ok)throw new Error("Не удалось загрузить MSNR");const d=await r.json();setItems(d.records||[]);setDeleted(d.deleted||[]);}
 useEffect(()=>{const loadSettings=()=>fetch("/api/data/settings",{cache:"no-store"}).then(r=>r.json()).then(d=>{const configRow=(d.settings||[]).find((x:any)=>x.setting_key==="workspace_customization");setWorkspaceConfig(mergeWorkspaceConfig(configRow?.setting_value));const row=(d.settings||[]).find((x:any)=>x.setting_key==="msnr_rules");if(Array.isArray(row?.setting_value))setRuleGroups(row.setting_value);}).catch(()=>{});load().catch(e=>setMessage(e.message));loadSettings();window.addEventListener("deskai:workspace-customization-updated",loadSettings);return()=>window.removeEventListener("deskai:workspace-customization-updated",loadSettings);},[]);
 async function saveRules(){const r=await fetch("/api/data/settings",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({key:"msnr_rules",value:ruleGroups})});if(!r.ok){setMessage("Не удалось сохранить правила MSNR.");return;}setEditingRules(false);window.dispatchEvent(new Event("deskai:workspace-customization-updated"));setMessage("Чек-лист MSNR сохранён в Supabase.");}
 function changeRule(groupIndex:number,ruleIndex:number,value:string){setRuleGroups(v=>v.map((g,i)=>i===groupIndex?{...g,items:g.items.map((x,j)=>j===ruleIndex?value:x)}:g));}
 function addRule(groupIndex:number){setRuleGroups(v=>v.map((g,i)=>i===groupIndex?{...g,items:[...g.items,"Новое правило"]}:g));}
 function deleteRule(groupIndex:number,ruleIndex:number){if(!confirm("Удалить правило из чек-листа?"))return;setRuleGroups(v=>v.map((g,i)=>i===groupIndex?{...g,items:g.items.filter((_,j)=>j!==ruleIndex)}:g));}
 function moveRule(groupIndex:number,ruleIndex:number,delta:number){setRuleGroups(v=>v.map((g,i)=>{if(i!==groupIndex)return g;const next=[...g.items],target=ruleIndex+delta;if(target<0||target>=next.length)return g;[next[ruleIndex],next[target]]=[next[target],next[ruleIndex]];return {...g,items:next};}));}
 function resetForm(){setSelected(null);setInstrument("");setTimeframe("");setLevelType("Classic");setPrice("");setStatus("Fresh");setStoryline("");setNote("");setChecklist({});setImage(null);}
 function edit(x:RecordItem){setSelected(x);setInstrument(x.instrument);setTimeframe(x.timeframe);setLevelType(x.level_type);setPrice(x.price===null?"":String(x.price));setStatus(x.status);setStoryline(x.storyline);setNote(x.note);setChecklist(x.checklist||{});}
 async function save(){setBusy(true);setMessage("");try{const payload={id:selected?.id,instrument,timeframe,levelType,price:price===""?null:Number(price),status,storyline,note,checklist};const r=await fetch("/api/data/msnr",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});const d=await r.json();if(!r.ok)throw new Error(d.error||"Ошибка сохранения");let id=d.record.id;if(image){const fd=new FormData();fd.set("recordId",id);fd.set("file",image);const up=await fetch("/api/data/msnr/media",{method:"POST",body:fd});if(!up.ok)throw new Error("Карточка сохранена, но скриншот загрузить не удалось");}await load();resetForm();setMessage("Карточка сохранена.");}catch(e){setMessage(e instanceof Error?e.message:"Ошибка");}finally{setBusy(false);}}
 async function remove(id:string){if(!confirm("Переместить карточку в удалённые? Её можно будет восстановить."))return;const r=await fetch("/api/data/msnr?id="+encodeURIComponent(id),{method:"DELETE"});if(!r.ok){setMessage("Не удалось удалить карточку.");return;}await load();}
 async function restore(id:string){const r=await fetch("/api/data/msnr/restore",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id})});if(!r.ok){setMessage("Не удалось восстановить карточку.");return;}await load();}
 const completed=useMemo(()=>Object.values(checklist).filter(Boolean).length,[checklist]);
 return <div className="msnr-page">
  <div className="page-heading"><div><div className="eyebrow">MALAYSIAN SUPPORT & RESISTANCE</div><h1>MSNR</h1><p>Карточки уровней и чек-лист сетапа. Это база заметок, не источник котировок.</p></div><div className="journal-actions"><button className="secondary" onClick={()=>setShowCustomizer(true)}><SlidersHorizontal size={15}/> {t("Настроить списки")}</button><button className="secondary" onClick={()=>setShowModuleCustomizer(true)}>{t("Настроить блоки")}</button><button className="secondary" onClick={resetForm}>{t("Новая карточка")}</button></div></div>
  <div className="notice"><ImageIcon size={18}/><div><b>Правила из твоего экспорта</b><span>Формулировки и связи сохранены по исходному материалу. Неоднозначные элементы отмечай заметкой, не подменяя их автоматическим сигналом.</span></div></div>
  <div className="msnr-grid">
   {moduleShown("form")&&<section className="panel">
    <div className="panel-head"><div><h2>{selected?"Редактирование карточки":"Новая карточка уровня"}</h2><p>Все поля можно изменить после сохранения.</p></div></div>
    <div className="msnr-fields">
     <label>{t("Инструмент")}<input list="msnr-instruments" value={instrument} onChange={e=>setInstrument(e.target.value)} placeholder="Например, DAX40"/><datalist id="msnr-instruments">{instruments.map(x=><option key={x} value={x}/>)}</datalist></label>
     <label>{t("Таймфрейм")}<select value={timeframe} onChange={e=>setTimeframe(e.target.value)}><option value="">Выбрать</option>{timeframes.map(x=><option key={x} value={x}>{x}</option>)}</select></label>
     <label>{t("Тип уровня")}<select value={levelType} onChange={e=>setLevelType(e.target.value)}>{["Classic","RBS","SBR","QML","Gap","Trendline"].map(x=><option key={x}>{x}</option>)}</select></label>
     <label>{t("Цена")}<input type="number" step="any" value={price} onChange={e=>setPrice(e.target.value)} placeholder="Необязательно"/></label>
     <label>{t("Статус")}<select value={status} onChange={e=>setStatus(e.target.value)}>{["Fresh","Unfresh","Touch","Miss","Engulfing","Hidden","Archived"].map(x=><option key={x}>{x}</option>)}</select></label>
     <label className="wide">Storyline<input value={storyline} onChange={e=>setStoryline(e.target.value)} placeholder="Контекст от уровня к уровню"/></label>
     <label className="wide">{t("Заметка")}<textarea value={note} onChange={e=>setNote(e.target.value)} rows={3}/></label>
     <label className="wide">Скриншот (PNG/JPEG/WebP, до 3 МБ)<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setImage(e.target.files?.[0]||null)}/></label>
    </div>
    {moduleShown("checklist")&&<div className="msnr-checklist"><div className="panel-head"><div><h2>{t("Чек-лист сетапа")}</h2><span>{completed}/{ruleGroups.reduce((n,g)=>n+g.items.length,0)}</span></div><button className="secondary small" onClick={()=>editingRules?saveRules():setEditingRules(true)}>{editingRules?"Сохранить правила":"Настроить"}</button></div>
     {ruleGroups.map(group=><div className="msnr-rule-group" key={group.title}><b>{group.title}</b>{group.items.map((rule,index)=>editingRules?<div className="msnr-rule-edit" key={group.title+index}><input value={rule} onChange={e=>changeRule(ruleGroups.indexOf(group),index,e.target.value)}/><button className="secondary small" disabled={index===0} onClick={()=>moveRule(ruleGroups.indexOf(group),index,-1)}>↑</button><button className="secondary small" disabled={index===group.items.length-1} onClick={()=>moveRule(ruleGroups.indexOf(group),index,1)}>↓</button><button className="secondary small" onClick={()=>deleteRule(ruleGroups.indexOf(group),index)}>Удалить</button></div>:<label key={rule}><input type="checkbox" checked={Boolean(checklist[rule])} onChange={e=>setChecklist(v=>({...v,[rule]:e.target.checked}))}/><span>{rule}</span></label>)}{editingRules&&<button className="secondary small" onClick={()=>addRule(ruleGroups.indexOf(group))}>{t("Добавить правило")}</button>}</div>)}
    </div>}
    <div className="form-actions"><button className="secondary" onClick={resetForm}>Очистить форму</button><button className="primary" disabled={busy||!instrument.trim()||!timeframe.trim()} onClick={save}><Save size={14}/>{busy?"Сохраняю...":"Сохранить карточку"}</button></div>
    {message&&<p className="customizer-message">{message}</p>}
   </section>}
   {moduleShown("cards")&&<section className="panel"><div className="panel-head"><div><h2>{t("Карточки уровней")}</h2><p>{items.length} активных</p></div></div>
    {items.length===0?<div className="empty-state">Карточек пока нет.</div>:items.map(x=><article className="msnr-card" key={x.id}><div><b>{x.instrument} · {x.timeframe}</b><span>{x.level_type} · {x.status} · {x.price??"Цена не указана"}</span></div><p>{x.storyline||"Storyline не заполнен"}</p>{x.note&&<p>{x.note}</p>}{x.imageUrl&&<a href={x.imageUrl} target="_blank" rel="noreferrer">Открыть скриншот</a>}<div className="msnr-actions"><button className="secondary small" onClick={()=>edit(x)}>Изменить</button><button className="secondary small" onClick={()=>remove(x.id)}><Trash2 size={13}/> Удалить</button></div></article>)}
    <div className="msnr-trash"><b>Удалённые карточки</b>{deleted.length===0?<span>Корзина пуста</span>:deleted.map(x=><div key={x.id}><span>{x.instrument} · {x.timeframe} · {x.level_type}</span><button className="secondary small" onClick={()=>restore(x.id)}><RotateCcw size={13}/> Восстановить</button></div>)}</div>
   </section>}
  </div>
  <LearningMaterialsTools moduleKey="msnr" title="MSNR" />
  {showCustomizer&&<WorkspaceCustomizer scope="msnr" onClose={()=>setShowCustomizer(false)}/>}
  {showModuleCustomizer&&<ModuleBlockCustomizer moduleKey="msnr" title="Настроить блоки MSNR" defaults={moduleDefaults} onClose={()=>setShowModuleCustomizer(false)}/>}
 </div>;
}
