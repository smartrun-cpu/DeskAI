"use client";

import { t } from "@/lib/i18n";
import { useEffect, useMemo, useState } from "react";
import { BookOpen, CheckCircle2, ChevronDown, Circle, ClipboardCheck, RotateCcw, Search, ShieldCheck, SlidersHorizontal } from "lucide-react";
import ModuleBlockCustomizer, {useModuleBlocks, ModuleBlock} from "./ModuleBlockCustomizer";
import LearningMaterialsTools from "./LearningMaterialsTools";

type Lesson = {
  id: string;
  group: string;
  title: string;
  short: string;
  explanation: string;
  watch: string[];
  caution: string;
};

const lessons: Lesson[] = [
  {
    id: "liquidity",
    group: "Market structure",
    title: "Ликвидность",
    short: "Области, где могут концентрироваться стоп-приказы и отложенные заявки.",
    explanation: "В ICT-подходе ликвидностью часто называют заметные скопления заявок около предыдущих максимумов и минимумов, равных экстремумов и границ диапазона. Сам уровень не гарантирует реакцию цены.",
    watch: ["Отметь очевидные swing high и swing low.", "Сравни равные максимумы или минимумы с соседней структурой.", "Зафиксируй, что произошло после касания уровня, а не делай вывод заранее."],
    caution: "Касание уровня само по себе не является подтверждением направления."
  },
  {
    id: "sweep",
    group: "Market structure",
    title: "Liquidity sweep",
    short: "Выход цены за заметный экстремум с последующим возвращением внутрь диапазона.",
    explanation: "Sweep описывает наблюдаемое поведение цены около предыдущего максимума или минимума. Важно различать кратковременный прокол уровня и устойчивое продолжение движения за ним.",
    watch: ["Укажи уровень, который наблюдался до движения.", "Отметь факт выхода за уровень и закрытие свечей относительно него.", "Проверь, появилась ли новая структура после возвращения."],
    caution: "Не каждый пробой является sweep, а возврат внутрь не обещает разворот."
  },
  {
    id: "displacement",
    group: "Market structure",
    title: "Displacement",
    short: "Выраженное направленное движение с заметным расширением диапазона свечей.",
    explanation: "Термин используют для описания импульсного перемещения цены. Его оценивают в контексте предыдущей волатильности и структуры, а не по одной большой свече.",
    watch: ["Сравни размер свечей с ближайшим участком графика.", "Проверь, преодолена ли значимая структурная точка.", "Отметь, остались ли неэффективности движения."],
    caution: "Сильная свеча может быть новостным всплеском и не обязана продолжаться."
  },
  {
    id: "bos-choch",
    group: "Market structure",
    title: "BOS и CHoCH",
    short: "Способы описать продолжение или возможное изменение структуры.",
    explanation: "BOS (Break of Structure) обычно обозначает пробой структурного экстремума в сторону текущего движения. CHoCH (Change of Character) используют для обозначения первого заметного нарушения прежнего характера движения. Определения различаются между школами анализа.",
    watch: ["Заранее обозначь swing-точки и правила их выбора.", "Отделяй закрытие за уровнем от одного прокола тенью.", "Сравни сигнал на рабочем и старшем таймфреймах."],
    caution: "Без заранее заданных правил разметка BOS/CHoCH легко становится субъективной."
  },
  {
    id: "fvg",
    group: "Imbalance",
    title: "Fair Value Gap (FVG)",
    short: "Трёхсвечная ценовая неэффективность в распространённой трактовке ICT.",
    explanation: "Бычий FVG часто отмечают, когда минимум третьей свечи выше максимума первой; медвежий вариант зеркальный. Средняя свеча обычно показывает импульс. Это способ разметки, а не обязательная зона возврата цены.",
    watch: ["Используй одинаковое правило для всех графиков.", "Запиши границы зоны и таймфрейм.", "Проверь, как цена взаимодействовала с зоной позднее."],
    caution: "FVG может не заполниться или быть пробит без реакции."
  },
  {
    id: "range",
    group: "CRT framework",
    title: "Диапазон CRT",
    short: "Работа с максимумом и минимумом выбранной свечи или временного диапазона.",
    explanation: "В разных сообществах CRT трактуют неодинаково. В базовой учебной разметке фиксируют high и low выбранной свечи/диапазона, затем наблюдают за выходом за границу и поведением цены относительно неё.",
    watch: ["Явно укажи, какая свеча или сессия задаёт диапазон.", "Зафиксируй его high, low и середину.", "Опиши закрытие и последующее поведение относительно границ."],
    caution: "Сначала зафиксируй правило выбора диапазона. Нельзя менять его задним числом под результат."
  },
  {
    id: "reclaim",
    group: "CRT framework",
    title: "Sweep и reclaim в CRT",
    short: "Наблюдение за выходом за границу диапазона и возвращением обратно.",
    explanation: "В учебной модели можно отдельно записывать выход выше high или ниже low, а затем возврат и закрытие обратно внутри диапазона. Это описывает последовательность событий, но не даёт автоматического торгового сигнала.",
    watch: ["Сохрани исходные границы до начала наблюдения.", "Отметь, где именно произошло закрытие после выхода.", "Проверь, последовало ли подтверждение на выбранном таймфрейме."],
    caution: "Возврат внутрь диапазона не исключает повторный выход или продолжение движения."
  },
  {
    id: "topdown",
    group: "Process",
    title: "Top-down контекст",
    short: "Сопоставление старшего контекста с деталями младшего таймфрейма.",
    explanation: "Начни с общего масштаба: направление и границы диапазона, затем переходи к локальной структуре. Если таймфреймы противоречат друг другу, зафиксируй конфликт вместо того, чтобы выбирать удобную картинку.",
    watch: ["Опиши контекст старшего таймфрейма одним-двумя предложениями.", "Отметь ключевые уровни и текущий диапазон.", "На младшем таймфрейме записывай только наблюдения, которые не противоречат исходным данным."],
    caution: "Старший таймфрейм не устраняет неопределённость и не гарантирует результат."
  }
];

const checklist = [
  "Таймфрейм и время наблюдения записаны.",
  "Границы диапазона и swing-уровни отмечены заранее.",
  "Сценарий описан до просмотра последующего движения.",
  "Пробой, закрытие и возврат не смешиваются в одно событие.",
  "Есть условие, при котором исходная гипотеза считается неверной.",
  "После наблюдения сохранён скриншот и краткий вывод."
];

const groups = ["Все темы", "Market structure", "Imbalance", "CRT framework", "Process"];

const moduleDefaults:ModuleBlock[]=[{id:"lessons",label:"Справочник и уроки",visible:true,order:0},{id:"checklist",label:"Чек-лист разбора графика",visible:true,order:1}];
export default function Playbook() {
  const [showCustomizer,setShowCustomizer]=useState(false);
  const blocks=useModuleBlocks("playbook",moduleDefaults);
  const shown=(id:string)=>blocks.find(x=>x.id===id)?.visible!==false;
  const label=(id:string,fallback:string)=>blocks.find(x=>x.id===id)?.label||fallback;
  const [active, setActive] = useState("liquidity");
  const [group, setGroup] = useState("Все темы");
  const [query, setQuery] = useState("");
  const [completed, setCompleted] = useState<string[]>([]);
  const [checks, setChecks] = useState<boolean[]>(checklist.map(() => false));
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("trading-desk-playbook-v1");
      if (raw) {
        const saved = JSON.parse(raw);
        if (Array.isArray(saved.completed)) setCompleted(saved.completed);
        if (Array.isArray(saved.checks) && saved.checks.length === checklist.length) setChecks(saved.checks);
      }
    } catch { /* Ignore invalid local browser data. */ }
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) localStorage.setItem("trading-desk-playbook-v1", JSON.stringify({ completed, checks }));
  }, [completed, checks, ready]);

  const visible = useMemo(() => lessons.filter((lesson) => {
    const inGroup = group === "Все темы" || lesson.group === group;
    const text = [lesson.title, lesson.short, lesson.explanation, lesson.group].join(" ").toLowerCase();
    return inGroup && text.includes(query.toLowerCase());
  }), [group, query]);

  const selected = lessons.find((lesson) => lesson.id === active) ?? visible[0] ?? lessons[0];
  const progress = Math.round((completed.length / lessons.length) * 100);
  const checkProgress = checks.filter(Boolean).length;

  function toggleCompleted(id: string) {
    setCompleted((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  return <>
    <div className="page-heading"><div><div className="eyebrow">EDUCATION & REVIEW</div><h1>{t("ICT / CRT Playbook")}</h1><p>Справочник понятий и единый процесс разбора графика.</p></div><div className="journal-actions"><button className="secondary" onClick={()=>setShowCustomizer(true)}><SlidersHorizontal size={15}/> {t("Настроить")}</button><div className="playbook-progress"><span>Изучено тем</span><b>{completed.length} / {lessons.length}</b><div className="playbook-progress-track"><i style={{width: progress + "%"}}/></div></div></div></div>
    <div className="notice"><ShieldCheck size={18}/><div><b>Учебный режим</b><span>Материалы предназначены для изучения и разбора исторических графиков. Это не торговые сигналы и не рекомендации совершать сделки.</span></div></div>

    {shown("lessons")&&<div className="playbook-layout">
      <aside className="panel playbook-sidebar">
        <div className="playbook-search"><Search size={15}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Найти понятие..."/></div>
        <div className="playbook-groups">{groups.map((item) => <button key={item} onClick={() => setGroup(item)} className={group === item ? "playbook-group active" : "playbook-group"}>{item}</button>)}</div>
        <div className="playbook-lesson-list">
          {visible.map((lesson) => <button key={lesson.id} onClick={() => setActive(lesson.id)} className={selected.id === lesson.id ? "playbook-lesson active" : "playbook-lesson"}><span className="lesson-check">{completed.includes(lesson.id) ? <CheckCircle2 size={15}/> : <Circle size={15}/>}</span><span><b>{lesson.title}</b><small>{lesson.group}</small></span><ChevronDown size={14}/></button>)}
          {visible.length === 0 && <p className="playbook-no-results">По этому запросу ничего нет.</p>}
        </div>
        <div className="playbook-sidebar-foot"><span>Прогресс изучения</span><b>{progress}%</b><div className="playbook-progress-track"><i style={{width: progress + "%"}}/></div></div>
      </aside>

      <section className="panel playbook-lesson-detail">
        <div className="lesson-kicker">{selected.group}</div>
        <h2>{selected.title}</h2>
        <p className="lesson-lead">{selected.short}</p>
        <div className="lesson-section"><h3>{t("Что это означает")}</h3><p>{selected.explanation}</p></div>
        <div className="lesson-section"><h3><ClipboardCheck size={15}/> Что фиксировать в разборе</h3><ul>{selected.watch.map((item) => <li key={item}>{item}</li>)}</ul></div>
        <div className="lesson-caution"><b>Ограничение интерпретации</b><span>{selected.caution}</span></div>
        <button className={completed.includes(selected.id) ? "secondary lesson-complete completed" : "primary lesson-complete"} onClick={() => toggleCompleted(selected.id)}>{completed.includes(selected.id) ? <CheckCircle2 size={15}/> : <BookOpen size={15}/>}{completed.includes(selected.id) ? "Отметить как не изученное" : "Отметить тему изученной"}</button>
      </section>
    </div>}

    {shown("checklist")&&<section className="panel playbook-checklist">
      <div className="panel-head"><div><h2>Чек-лист разбора графика</h2><p>Один и тот же порядок для каждого исторического примера</p></div><div className="checklist-count">{checkProgress}/{checklist.length}</div></div>
      <div className="checklist-items">{checklist.map((item, index) => <label key={item} className={checks[index] ? "checklist-item checked" : "checklist-item"}><input type="checkbox" checked={checks[index]} onChange={() => setChecks((current) => current.map((value, i) => i === index ? !value : value))}/><span>{item}</span></label>)}</div>
      <div className="checklist-bottom"><span>Состояние чек-листа сохраняется в этом браузере.</span><button className="text-button" onClick={() => setChecks(checklist.map(() => false))}><RotateCcw size={13}/> Сбросить</button></div>
    </section>}
    <LearningMaterialsTools moduleKey="playbook" title="ICT / CRT Playbook" />
    <p className="journal-footnote">Термины ICT и CRT используются разными авторами не всегда одинаково. Для объективного исследования заранее зафиксируй правила разметки и проверяй их на большой выборке исторических данных.</p>
    {showCustomizer&&<ModuleBlockCustomizer moduleKey="playbook" title="Настроить ICT / CRT Playbook" defaults={moduleDefaults} onClose={()=>setShowCustomizer(false)}/>}
  </>;
}
