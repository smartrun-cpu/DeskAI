"use client";

import { t } from "@/lib/i18n";
import { useMemo, useState } from "react";
import { Activity, BarChart3, Info, Layers3, RefreshCw, SlidersHorizontal } from "lucide-react";
import ModuleBlockCustomizer, {useModuleBlocks, ModuleBlock} from "./ModuleBlockCustomizer";
import LearningMaterialsTools from "./LearningMaterialsTools";

type ProfileRow = { price: number; tpo: number; buy: number; sell: number };

const profiles: Record<string, ProfileRow[]> = {
  "1D": [
    { price: 18720, tpo: 2, buy: 82, sell: 111 },
    { price: 18710, tpo: 4, buy: 126, sell: 104 },
    { price: 18700, tpo: 7, buy: 188, sell: 151 },
    { price: 18690, tpo: 10, buy: 242, sell: 205 },
    { price: 18680, tpo: 13, buy: 315, sell: 280 },
    { price: 18670, tpo: 16, buy: 390, sell: 322 },
    { price: 18660, tpo: 19, buy: 430, sell: 351 },
    { price: 18650, tpo: 17, buy: 360, sell: 402 },
    { price: 18640, tpo: 14, buy: 310, sell: 378 },
    { price: 18630, tpo: 11, buy: 270, sell: 335 },
    { price: 18620, tpo: 8, buy: 201, sell: 260 },
    { price: 18610, tpo: 5, buy: 141, sell: 189 },
    { price: 18600, tpo: 3, buy: 92, sell: 140 },
  ],
  "4H": [
    { price: 18720, tpo: 1, buy: 38, sell: 51 },
    { price: 18710, tpo: 3, buy: 65, sell: 54 },
    { price: 18700, tpo: 5, buy: 92, sell: 78 },
    { price: 18690, tpo: 8, buy: 131, sell: 106 },
    { price: 18680, tpo: 11, buy: 166, sell: 142 },
    { price: 18670, tpo: 14, buy: 211, sell: 174 },
    { price: 18660, tpo: 16, buy: 228, sell: 190 },
    { price: 18650, tpo: 13, buy: 181, sell: 205 },
    { price: 18640, tpo: 10, buy: 155, sell: 184 },
    { price: 18630, tpo: 7, buy: 122, sell: 159 },
    { price: 18620, tpo: 4, buy: 81, sell: 112 },
    { price: 18610, tpo: 2, buy: 53, sell: 74 },
  ],
};

const fmt = (value: number) => new Intl.NumberFormat("en-US").format(value);

const moduleDefaults:ModuleBlock[]=[{id:"stats",label:"Сводка профиля",visible:true,order:0},{id:"market",label:"TPO / Market Profile и Order Flow",visible:true,order:1},{id:"guide",label:"Справка по понятиям",visible:true,order:2}];
export default function MarketProfile() {
  const [showCustomizer,setShowCustomizer]=useState(false);
  const blocks=useModuleBlocks("marketprofile",moduleDefaults);
  const shown=(id:string)=>blocks.find(x=>x.id===id)?.visible!==false;
  const label=(id:string,fallback:string)=>blocks.find(x=>x.id===id)?.label||fallback;
  const [period, setPeriod] = useState("1D");
  const [view, setView] = useState<"profile" | "flow">("profile");
  const rows = profiles[period];
  const maxTpo = Math.max(...rows.map((row) => row.tpo));
  const totals = useMemo(() => rows.reduce(
    (acc, row) => ({ buy: acc.buy + row.buy, sell: acc.sell + row.sell }),
    { buy: 0, sell: 0 }
  ), [rows]);
  const delta = totals.buy - totals.sell;
  const poc = rows.reduce((best, row) => row.tpo > best.tpo ? row : best, rows[0]);
  const totalTpo = rows.reduce((sum, row) => sum + row.tpo, 0);
  const valueAreaTarget = totalTpo * 0.7;
  let accumulated = poc.tpo;
  let lowIndex = rows.indexOf(poc);
  let highIndex = lowIndex;
  while (accumulated < valueAreaTarget && (lowIndex > 0 || highIndex < rows.length - 1)) {
    const below = lowIndex > 0 ? rows[lowIndex - 1].tpo : -1;
    const above = highIndex < rows.length - 1 ? rows[highIndex + 1].tpo : -1;
    if (above >= below && highIndex < rows.length - 1) accumulated += rows[++highIndex].tpo;
    else if (lowIndex > 0) accumulated += rows[--lowIndex].tpo;
    else break;
  }
  const vah = rows[lowIndex].price > rows[highIndex].price ? rows[lowIndex].price : rows[highIndex].price;
  const val = rows[lowIndex].price < rows[highIndex].price ? rows[lowIndex].price : rows[highIndex].price;
  const maxVolume = Math.max(...rows.map((row) => Math.max(row.buy, row.sell)));

  return (
    <div className="market-profile-page">
      <div className="page-heading">
        <div><div className="eyebrow">AUCTION & VOLUME STUDY</div><h1>TPO / Market Profile & Order Flow</h1><p>Учебный разбор распределения времени и объёма по ценовым уровням.</p></div>
        <div className="journal-actions"><button className="secondary" onClick={()=>setShowCustomizer(true)}><SlidersHorizontal size={15}/> {t("Настроить")}</button><div className="mp-periods">{["1D", "4H"].map((item) => <button key={item} className={period === item ? "active" : ""} onClick={() => setPeriod(item)}>{item}</button>)}</div></div>
      </div>
      <div className="notice"><Info size={18}/><div><b>Демонстрационные данные</b><span>Все значения синтетические и нужны только для изучения интерфейса. Это не рыночные котировки, не прогноз и не торговый сигнал.</span></div></div>
      {shown("stats")&&<div className="mp-stats">
        <div className="stat-card"><div className="stat-label">POC · максимум TPO</div><div className="stat-value">{fmt(poc.price)}</div><div className="stat-change neutral">Уровень с наибольшим числом отметок</div></div>
        <div className="stat-card"><div className="stat-label">Value Area High</div><div className="stat-value">{fmt(vah)}</div><div className="stat-change neutral">Верхняя граница учебной зоны 70%</div></div>
        <div className="stat-card"><div className="stat-label">Value Area Low</div><div className="stat-value">{fmt(val)}</div><div className="stat-change neutral">Нижняя граница учебной зоны 70%</div></div>
        <div className="stat-card"><div className="stat-label">Общая Delta</div><div className="stat-value">{delta > 0 ? "+" : ""}{fmt(delta)}</div><div className={delta >= 0 ? "stat-change up" : "stat-change down"}>{delta >= 0 ? "Покупательский объём выше" : "Продавательский объём выше"}</div></div>
      </div>}
      {shown("market")&&<>
      <div className="mp-tabs">
        <button className={view === "profile" ? "active" : ""} onClick={() => setView("profile")}><Layers3 size={15}/> TPO / Market Profile</button>
        <button className={view === "flow" ? "active" : ""} onClick={() => setView("flow")}><Activity size={15}/> Order Flow</button>
      </div>
      {view === "profile" ? (
        <section className="panel mp-panel">
          <div className="panel-head"><div><h2>Распределение TPO по цене</h2><p>Одна отметка TPO условно отражает один временной период на уровне.</p></div><BarChart3 size={17} className="muted"/></div>
          <div className="mp-profile-legend"><span><i className="mp-key tpo"/> TPO</span><span><i className="mp-key poc"/> POC</span><span><i className="mp-key area"/> Value Area</span></div>
          <div className="mp-profile">
            {[...rows].reverse().map((row) => <div className={"mp-profile-row " + (row.price === poc.price ? "poc" : row.price >= val && row.price <= vah ? "in-area" : "")} key={row.price}>
              <span className="mp-price">{fmt(row.price)}</span><div className="mp-bars"><i style={{ width: (row.tpo / maxTpo * 100) + "%" }}/></div><b>{row.tpo}</b>
              <span className="mp-row-label">{row.price === poc.price ? "POC" : row.price === vah ? "VAH" : row.price === val ? "VAL" : ""}</span>
            </div>)}
          </div>
          <p className="mp-explainer">POC показывает уровень с максимальным количеством TPO. Value Area здесь рассчитывается как диапазон, включающий примерно 70% отметок, начиная с POC и расширяясь к соседним уровням.</p>
        </section>
      ) : (
        <section className="panel mp-panel">
          <div className="panel-head"><div><h2>Объём по ценовым уровням</h2><p>Условное разделение объёма на покупки и продажи.</p></div><Activity size={17} className="muted"/></div>
          <div className="mp-flow-legend"><span><i className="mp-key buy"/> Buy volume</span><span><i className="mp-key sell"/> Sell volume</span><span>Delta = Buy − Sell</span></div>
          <div className="mp-flow-table">
            <div className="mp-flow-head"><span>Цена</span><span>Buy</span><span>Sell</span><span>Delta</span><span>Сравнение объёма</span></div>
            {[...rows].reverse().map((row) => {
              const rowDelta = row.buy - row.sell;
              return <div className="mp-flow-row" key={row.price}>
                <b>{fmt(row.price)}</b><span className="buy-text">{fmt(row.buy)}</span><span className="sell-text">{fmt(row.sell)}</span><b className={rowDelta >= 0 ? "buy-text" : "sell-text"}>{rowDelta > 0 ? "+" : ""}{fmt(rowDelta)}</b>
                <div className="mp-volume-bars"><i style={{ width: (row.buy / maxVolume * 100) + "%" }}/><i style={{ width: (row.sell / maxVolume * 100) + "%" }}/></div>
              </div>;
            })}
          </div>
          <div className="mp-delta-summary"><div><span>Buy volume</span><b>{fmt(totals.buy)}</b></div><div><span>Sell volume</span><b>{fmt(totals.sell)}</b></div><div><span>Net Delta</span><b className={delta >= 0 ? "buy-text" : "sell-text"}>{delta > 0 ? "+" : ""}{fmt(delta)}</b></div></div>
          <p className="mp-explainer">В реальном Order Flow классификация объёма зависит от типа данных и методики поставщика. Здесь показан упрощённый учебный пример, а не фактические сделки участников рынка.</p>
        </section>
      )}
      </>}
      {shown("guide")&&<section className="panel mp-guide">
        <div className="panel-head"><div><h2>{t("Как читать эти данные")}</h2><p>Краткая справка по основным понятиям</p></div><RefreshCw size={16} className="muted"/></div>
        <div className="mp-guide-grid">
          <div><b>TPO</b><span>Time Price Opportunity: отметки времени, проведённого рынком на каждом ценовом уровне.</span></div>
          <div><b>POC</b><span>Price с наибольшим количеством TPO или объёма, в зависимости от выбранного профиля.</span></div>
          <div><b>Value Area</b><span>Диапазон, в котором сосредоточена заданная доля активности, часто около 70%.</span></div>
          <div><b>Delta</b><span>Разница между условным объёмом покупок и продаж за выбранный интервал.</span></div>
        </div>
      </section>}
      <LearningMaterialsTools moduleKey="marketprofile" title="TPO / Order Flow" />
      {showCustomizer&&<ModuleBlockCustomizer moduleKey="marketprofile" title="Настроить TPO / Order Flow" defaults={moduleDefaults} onClose={()=>setShowCustomizer(false)}/>}
    </div>
  );
}
