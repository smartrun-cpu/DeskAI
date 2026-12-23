"use client";

import { useEffect, useMemo, useState } from "react";
import { DEFAULT_WORKSPACE_CONFIG, mergeWorkspaceConfig, WorkspaceConfig, ConfigItem, CustomFieldType } from "@/lib/workspace-config";
import { Plus, RotateCcw, Save, X, ChevronUp, ChevronDown, Eye, EyeOff, Trash2 } from "lucide-react";
import { t } from "@/lib/i18n";

type Scope = "all" | "journal" | "edge" | "topdown" | "layout" | "overview" | "screenshots" | "msnr";
type SectionKey = "timeframes" | "screenshotTimeframes" | "msnrTimeframes" | "strategyTimeframes" | "journalFields" | "edgeFields" | "topdownFields" | "menuItems" | "overviewBlocks";
const sections: Array<{key:SectionKey;title:string;scope:Scope}> = [
  {key:"timeframes",title:"Таймфреймы",scope:"topdown"},
  {key:"screenshotTimeframes",title:"Таймфреймы",scope:"screenshots"},
  {key:"msnrTimeframes",title:"Таймфреймы",scope:"msnr"},
  {key:"strategyTimeframes",title:"Таймфреймы",scope:"strategies"},
  {key:"journalFields",title:"Поля Trade Journal",scope:"journal"},
  {key:"edgeFields",title:"Поля Edge Database",scope:"edge"},
  {key:"topdownFields",title:"Блоки Top-Down",scope:"topdown"},
  {key:"menuItems",title:"Разделы меню",scope:"layout"},
  {key:"overviewBlocks",title:"Блоки обзора",scope:"overview"}
];
const types: Array<{value:CustomFieldType;label:string}> = [
  {value:"text",label:"Текст"},{value:"number",label:"Число"},{value:"date",label:"Дата"},
  {value:"select",label:"Список"},{value:"checkbox",label:"Чекбокс"},{value:"url",label:"Ссылка"},{value:"textarea",label:"Большой текст"}
];
const clone = <T,>(value:T):T => JSON.parse(JSON.stringify(value));

export default function WorkspaceCustomizer({scope="all",onClose}:{scope?:Scope;onClose?:()=>void}) {
  const [config,setConfig] = useState<WorkspaceConfig>(DEFAULT_WORKSPACE_CONFIG);
  const [ready,setReady] = useState(false);
  const [saving,setSaving] = useState(false);
  const [message,setMessage] = useState("");
  const [newValue,setNewValue] = useState<Record<string,string>>({});
  const visibleSections = useMemo(()=>sections.filter(s=>scope==="all"||s.scope===scope),[scope]);
  const listGroups = scope==="all" ? ["journal.instruments","journal.setups","edge.instruments","edge.setups","edge.outcomes","screenshots.instruments","msnr.instruments","strategies.instruments"] : scope==="journal" ? ["journal.instruments","journal.setups"] : scope==="edge" ? ["edge.instruments","edge.setups","edge.outcomes"] : scope==="screenshots" ? ["screenshots.instruments"] : scope==="msnr" ? ["msnr.instruments"] : scope==="strategies" ? ["strategies.instruments"] : [];

  useEffect(()=>{
    let active=true;
    fetch("/api/data/settings",{cache:"no-store"}).then(async response=>{
      if(!response.ok) throw new Error("Не удалось загрузить настройки.");
      const data=await response.json();
      const row=(data.settings||[]).find((x:{setting_key:string})=>x.setting_key==="workspace_customization");
      if(active) setConfig(mergeWorkspaceConfig(row?.setting_value));
    }).catch(error=>{if(active)setMessage(error instanceof Error?error.message:"Ошибка загрузки настроек.");})
      .finally(()=>{if(active)setReady(true);});
    return ()=>{active=false;};
  },[]);

  function updateSection(key:SectionKey,items:ConfigItem[]) {
    setConfig(current=>({...current,[key]:items.map((item,index)=>({...item,order:index}))}));
  }
  function updateItem(key:SectionKey,id:string,patch:Partial<ConfigItem>) {
    updateSection(key,config[key].map(item=>item.id===id?{...item,...patch}:item));
  }
  function addItem(key:SectionKey) {
    const label=(newValue[key]||"").trim();
    if(!label) return;
    const id=(typeof crypto!=="undefined"&&crypto.randomUUID)?crypto.randomUUID():`custom-${Date.now()}`;
    const item:ConfigItem={id,label,visible:true,order:config[key].length,type:"text",options:[]};
    updateSection(key,[...config[key],item]);
    setNewValue(current=>({...current,[key]:""}));
  }
  function removeItem(key:SectionKey,id:string) {
    if(!window.confirm("Удалить этот пользовательский элемент? Уже сохранённые значения в старых записях останутся.")) return;
    updateSection(key,config[key].filter(item=>item.id!==id));
  }
  function move(key:SectionKey,index:number,delta:number) {
    const next=[...config[key]], target=index+delta;
    if(target<0||target>=next.length)return;
    [next[index],next[target]]=[next[target],next[index]];
    updateSection(key,next);
  }
  function reset() {
    setConfig(current=>{
      const next=clone(current);
      if(scope==="all") return clone(DEFAULT_WORKSPACE_CONFIG);
      if(scope==="journal"){next.journalFields=clone(DEFAULT_WORKSPACE_CONFIG.journalFields);next.listsByBlock={...next.listsByBlock,journal:clone(DEFAULT_WORKSPACE_CONFIG.listsByBlock.journal)};}
      if(scope==="edge"){next.edgeFields=clone(DEFAULT_WORKSPACE_CONFIG.edgeFields);next.listsByBlock={...next.listsByBlock,edge:clone(DEFAULT_WORKSPACE_CONFIG.listsByBlock.edge)};}
      if(scope==="topdown"){next.timeframesByBlock={...next.timeframesByBlock,topdown:clone(DEFAULT_WORKSPACE_CONFIG.timeframesByBlock.topdown)};next.topdownFields=clone(DEFAULT_WORKSPACE_CONFIG.topdownFields);}
      if(scope==="screenshots"){next.timeframesByBlock={...next.timeframesByBlock,screenshots:clone(DEFAULT_WORKSPACE_CONFIG.timeframesByBlock.screenshots)};next.listsByBlock={...next.listsByBlock,screenshots:clone(DEFAULT_WORKSPACE_CONFIG.listsByBlock.screenshots)};}
      if(scope==="msnr"){next.timeframesByBlock={...next.timeframesByBlock,msnr:clone(DEFAULT_WORKSPACE_CONFIG.timeframesByBlock.msnr)};next.listsByBlock={...next.listsByBlock,msnr:clone(DEFAULT_WORKSPACE_CONFIG.listsByBlock.msnr)};}
      if(scope==="strategies"){next.timeframesByBlock={...next.timeframesByBlock,strategies:clone(DEFAULT_WORKSPACE_CONFIG.timeframesByBlock.strategies)};next.listsByBlock={...next.listsByBlock,strategies:clone(DEFAULT_WORKSPACE_CONFIG.listsByBlock.strategies)};}
      if(scope==="layout") next.menuItems=clone(DEFAULT_WORKSPACE_CONFIG.menuItems);
      if(scope==="overview") next.overviewBlocks=clone(DEFAULT_WORKSPACE_CONFIG.overviewBlocks);
      return next;
    });
    setMessage("Настройки выбранного блока возвращены по умолчанию. Нажми «Сохранить».");
  }
  async function save() {
    setSaving(true);setMessage("");
    try {
      const response=await fetch("/api/data/settings",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({key:"workspace_customization",value:config})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error([data.error||"Не удалось сохранить настройки.",data.diagnostic?("Диагностика: "+data.diagnostic):"",data.supabaseStatus?("HTTP "+data.supabaseStatus):""].filter(Boolean).join(" "));
      setMessage("Настройки сохранены в Supabase и будут общими для телефона и компьютера.");
      window.dispatchEvent(new Event("deskai:workspace-customization-updated"));
    } catch(error) { setMessage(error instanceof Error?error.message:"Ошибка сохранения."); }
    finally { setSaving(false); }
  }
  function updateList(key:string,next:string[]) {
    const [block,list]=key.split(".") as [keyof WorkspaceConfig["listsByBlock"],"instruments"|"setups"|"outcomes"];
    setConfig(current=>({...current,listsByBlock:{...current.listsByBlock,[block]:{...current.listsByBlock[block],[list]:next}}}));
  }
  function getList(key:string){const [block,list]=key.split(".") as [keyof WorkspaceConfig["listsByBlock"],"instruments"|"setups"|"outcomes"];return config.listsByBlock[block][list];}
  function listTitle(key:string){const list=key.split(".")[1];return t(list==="instruments"?"Инструменты":list==="setups"?"Сетапы":"Исходы");}
  const content=<div className="workspace-customizer">
    <div className="workspace-customizer-head"><div><span className="eyebrow">WORKSPACE SETTINGS</span><h2>{t("Настройка блоков")}</h2><p>Изменения сохраняются в общем профиле Supabase.</p></div>{onClose&&<button className="icon-btn" onClick={onClose} aria-label="Закрыть"><X size={18}/></button>}</div>
    {!ready?<div className="empty-state">Загрузка настроек...</div>:<>
      {visibleSections.map(section=><section className="customizer-section" key={section.key}>
        <div className="customizer-section-title"><h3>{t(section.title)}</h3><span>{config[section.key].filter(x=>x.visible).length} активно</span></div>
        {config[section.key].map((item,index)=><div className={"customizer-item "+(!item.visible?"is-hidden":"")} key={item.id}>
          <div className="customizer-item-main">
            <input aria-label="Название" value={item.label} onChange={e=>updateItem(section.key,item.id,{label:e.target.value})}/>
            {(section.key==="journalFields"||section.key==="edgeFields")&&!item.builtin&&<select aria-label="Тип поля" value={item.type||"text"} onChange={e=>updateItem(section.key,item.id,{type:e.target.value as CustomFieldType})}>{types.map(t=><option key={t.value} value={t.value}>{t.label}</option>)}</select>}
            {item.type==="select"&&<input aria-label="Значения списка через запятую" placeholder="Значения через запятую" value={(item.options||[]).join(", ")} onChange={e=>updateItem(section.key,item.id,{options:e.target.value.split(",").map(x=>x.trim()).filter(Boolean)})}/>}
          </div>
          <div className="customizer-item-actions">
            <button className="icon-btn" title="Выше" onClick={()=>move(section.key,index,-1)} disabled={index===0}><ChevronUp size={15}/></button>
            <button className="icon-btn" title="Ниже" onClick={()=>move(section.key,index,1)} disabled={index===config[section.key].length-1}><ChevronDown size={15}/></button>
            <button className="icon-btn" title={item.visible?"Скрыть":"Показать"} onClick={()=>updateItem(section.key,item.id,{visible:!item.visible})}>{item.visible?<Eye size={15}/>:<EyeOff size={15}/>}</button>
            {!item.builtin&&<button className="icon-btn danger" title="Удалить с подтверждением" onClick={()=>removeItem(section.key,item.id)}><Trash2 size={15}/></button>}
          </div>
        </div>)}
        <div className="customizer-add"><input value={newValue[section.key]||""} onChange={e=>setNewValue(current=>({...current,[section.key]:e.target.value}))} placeholder={section.key==="timeframes"?"Например, M5": "Добавить своё поле или блок"}/><button className="secondary small" onClick={()=>addItem(section.key)} disabled={!(newValue[section.key]||"").trim()}><Plus size={14}/> {t("Добавить")}</button></div>
      </section>)}
      {listGroups.length>0&&<section className="customizer-section"><div className="customizer-section-title"><h3>{t("Списки значений")}</h3><span>Настройки только выбранного блока</span></div>
        {listGroups.map(key=>{const values=getList(key);return <div className="customizer-list" key={key}><b>{listTitle(key)}</b><div>{values.map((value,index)=><span className="customizer-chip" key={key+index}><input value={value} onChange={e=>updateList(key,values.map((item,i)=>i===index?e.target.value:item))}/><button onClick={()=>updateList(key,values.filter((_,i)=>i!==index))} aria-label="Удалить значение">×</button></span>)}</div><div className="customizer-add"><input value={newValue[key]||""} onChange={e=>setNewValue(current=>({...current,[key]:e.target.value}))} placeholder="Новое значение"/><button className="secondary small" onClick={()=>{const value=(newValue[key]||"").trim();if(value&&!values.includes(value))updateList(key,[...values,value]);setNewValue(current=>({...current,[key]:""}));}}><Plus size={14}/> {t("Добавить")}</button></div></div>;})}
      </section>}
      <div className="customizer-footer"><button className="secondary" onClick={reset}><RotateCcw size={14}/> {t("По умолчанию")}</button><button className="primary" onClick={save} disabled={saving}><Save size={14}/>{saving?"Сохраняю...":"Сохранить"}</button></div>
    </>}
    {message&&<p className="customizer-message">{message}</p>}
  </div>;
  return onClose?<div className="customizer-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><div className="customizer-dialog">{content}</div></div>:content;
}
