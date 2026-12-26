"use strict";

const $ = (s) => document.querySelector(s);
const root = $("#root"),
  modal = $("#modal"),
  tip = $("#tip");
const html = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const norm = (s) => s.toLowerCase().replaceAll("ё", "е").trim();
const percent = (n, total) => ((100 * n) / total).toLocaleString("ru-RU", { maximumFractionDigits: 1 }) + "%";
const count = (n) =>
  n +
  " " +
  (n % 100 >= 11 && n % 100 <= 14
    ? "обращений"
    : { 1: "обращение", 2: "обращения", 3: "обращения", 4: "обращения" }[n % 10] || "обращений");
const colors = [
  "#087f75",
  "#6056ca",
  "#d57627",
  "#357cc8",
  "#d25171",
  "#4e8d36",
  "#9961ce",
  "#bd552f",
  "#1b94ad",
  "#aa8320",
  "#4657a0",
  "#ad529e",
  "#49776b",
  "#64738c",
  "#897357",
];
const icons = {
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  chat: "M20 14a4 4 0 0 1-4 4H9l-6 4V7a4 4 0 0 1 4-4h9a4 4 0 0 1 4 4z M8 9h7 M8 13h4",
  upload: "M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4 M12 15V3 M7 8l5-5 5 5",
  search: "M18 10.5A7.5 7.5 0 1 1 3 10.5a7.5 7.5 0 0 1 15 0 M16 16l5 5",
  next: "m9 6 6 6-6 6",
  back: "M20 12H4 M10 6l-6 6 6 6",
  close: "M6 6l12 12M18 6 6 18",
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 11v5m0-9v.4",
  dots: "M9 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M20 11a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M12 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  list: "M4 6h.5M4 12h.5M4 18h.5 M9 6h12M9 12h12M9 18h12",
  send: "M12 20V4m-7 7 7-7 7 7",
  source: "M4 6c0-4 16-4 16 0s-16 4-16 0v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0",
  down: "m6 9 6 6 6-6",
};
const icon = (i, w = 18) =>
  `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[i]}"/></svg>`;
const dot = (i) => `<i class="dot" style="--c:${colors[i]}"></i>`;
let data,
  active = -1,
  query = "",
  list = false,
  tab = "overview",
  chat = "example",
  waiting = "",
  apiKey = "",
  notice = "";
let ids = [],
  topics = [],
  shown = [],
  ranking = [],
  topicOf = {};
const send = (type, args) =>
  parent.postMessage({ isStreamlitMessage: true, type: "streamlit:" + type, ...args }, "*");
function submit(action, args = {}) {
  if (waiting) return;
  waiting = crypto.randomUUID();
  notice = "";
  send("setComponentValue", { value: { id: waiting, action, ...args }, dataType: "json" });
  render();
}
function reset() {
  active = -1;
  query = "";
  list = !data.chart;
}
function update(e) {
  if (e.source !== parent || e.data.type !== "streamlit:render") return;
  const next = e.data.args;
  const changed =
    !data ||
    data.name !== next.name ||
    data.demo !== next.demo ||
    data.chart?.source !== next.chart?.source ||
    JSON.stringify(data.rows) !== JSON.stringify(next.rows);
  if (waiting && waiting !== next.last) return;
  if (!changed && !waiting && data.last === next.last && data.hasKey === next.hasKey) return;
  const mapped = data && !data.chart && next.chart;
  data = next;
  waiting = "";
  notice = data.error;
  ids = Object.keys(data.rows);
  topics = data.chart?.topics || [];
  topicOf = Object.fromEntries(topics.flatMap((t, i) => t.ids.map((id) => [id, i])));
  if (changed || mapped) {
    reset();
    tab = "overview";
    chat = data.demo ? "example" : "live";
  }
  render();
}
function nav() {
  return `<header><div class="wrap bar">
    <div class="brand"><svg width="33" height="33" viewBox="0 0 36 36" aria-hidden="true">
    <path d="M3 7a4 4 0 0 1 4-4h22a4 4 0 0 1 4 4v16a4 4 0 0 1-4 4H16L7 34v-7a4 4 0 0 1-4-4Z" fill="#087f75"/>
    <path d="M10 15v4m5-9v10m5-8v6m5-4v2" stroke="white" stroke-width="2.6" stroke-linecap="round"/></svg>Обращения</div>
    <nav><button data-a="overview" class="${tab === "overview" ? "on" : ""}">${icon("grid", 17)}Обзор</button>
    <button data-a="dialogue" class="${tab === "dialogue" ? "on" : ""}">${icon("chat", 18)}Диалог</button></nav>
    <div class="tools"><button data-a="dataset" class="dataset">${icon("source", 17)}<span>${html(data.name)}</span>${icon("down", 15)}</button>
    <button data-a="upload" class="secondary">${icon("upload", 17)}Загрузить CSV</button></div>
  </div></header>`;
}
function render() {
  tip.hidden = true;
  root.innerHTML =
    nav() +
    `<main class="wrap">${notice ? `<div role="alert">${html(notice)}<button data-a="dismiss" aria-label="Закрыть">${icon("close")}</button></div>` : ""}${tab === "overview" ? overview() : dialogue()}</main>`;
  if (tab === "overview") refresh();
  if ($("#key")) $("#key").value = apiKey;
  if (waiting) root.querySelectorAll("button,input,textarea").forEach((b) => (b.disabled = true));
}
function overview() {
  return `<div class="title"><div><h1>О чём пишут клиенты</h1><p id="subtitle"></p></div>
    <label class="search">${icon("search", 19)}<input type="search" id="find" placeholder="Поиск по тексту или номеру" aria-label="Поиск по тексту или номеру" value="${html(query)}"></label></div>
    <div id="body"></div>`;
}
function refresh() {
  tip.hidden = true;
  const q = norm(query);
  shown = ids.filter((id) => !q || norm(id).includes(q) || norm(data.rows[id]).includes(q));
  ranking = topics
    .map((t, i) => ({ ...t, i, visible: t.ids.filter((id) => shown.includes(id)) }))
    .filter((t) => t.visible.length)
    .sort((a, b) => b.visible.length - a.visible.length);
  const chosen = ranking.find((t) => t.i === active);
  const scope = chosen ? chosen.visible : shown;
  const lead = ranking[0],
    n = shown.length;
  const desc = q
    ? `По запросу «${html(query.trim())}» найдено ${n} из ${ids.length}.${n ? " Доли рассчитаны среди найденных обращений." : ""}`
    : chosen
      ? `Выбрана тема «${html(chosen.title)}». <b>${scope.length} из ${n}</b> (${percent(scope.length, n)}).`
      : data.demo
        ? `Чаще всего пишут о сбоях приложения. <b>${lead.visible.length} из ${n}</b> обращений (${percent(lead.visible.length, n)}).`
        : `${count(n)} в файле${data.chart ? ". Названия тем составлены из частых слов." : "."}`;
  $("#subtitle").innerHTML = desc;
  const map = !!data.chart && !list;
  const head = `<div class="panelHead"><div class="switch">
      ${data.chart ? `<button data-a="map" class="${map ? "selected" : ""}">${icon("dots")}Карта</button>` : ""}
      <button data-a="list" class="${map ? "" : "selected"}">${icon("list")}Список</button></div>
      <span class="size">${count(scope.length)}${!chosen && ranking.length ? ` · ${ranking.length} ${ranking.length === 1 ? "тема" : ranking.length < 5 ? "темы" : "тем"}` : ""}</span>
      ${data.chart ? `<button class="info" data-a="help" aria-label="Как построена карта" title="Как построена карта">${icon("info", 18)}</button>` : ""}
      </div>`;
  const panel = `<div class="visual">${head}${map ? mapHTML() : records(scope)}</div>`;
  $("#body").innerHTML = !n
    ? `<div class="empty"><h2>Совпадений нет</h2>Проверьте запрос или введите часть слова.<button data-a="reset">Сбросить поиск</button></div>`
    : `<div class="panel">${panel}<aside>${chosen ? details(chosen) : data.chart ? rank() : buildPrompt()}</aside></div>
     ${data.chart && !chosen && lead ? evidence(lead) : ""}`;
  if (map && n) drawMap();
}
function records(scope) {
  return `<div class="records">${scope.map((id) => record(id, data.rows[id], true)).join("")}</div>`;
}
function record(id, text, fromList = false) {
  const n = ids.indexOf(id);
  const quote = topics[topicOf[id]]?.quotes?.[id];
  if (!fromList && quote && (!norm(query) || norm(quote).includes(norm(query)))) text = quote;
  return `<button class="record" data-source="${n}" aria-label="Открыть обращение ${html(id)}">
   <div>${fromList && topics.length ? dot(topicOf[id]) : ""}<span class="ref">${html(id)}</span>${fromList && topics.length ? html(topics[topicOf[id]].title) : ""}</div>
   <span class="excerpt">${fromList ? html(text) : "«" + html(text) + "»"}</span>${icon("next", 17)}</button>`;
}
function rank() {
  const max = ranking[0].visible.length;
  return `<div class="rankHead"><h2>Темы</h2><span>Число</span><span>Доля</span></div>
   <div class="ranking">${ranking
     .map(
       ({
         i,
         title,
         visible,
       }) => `<button class="rank" data-theme="${i}" style="--c:${colors[i]};--pct:${(visible.length / max) * 93}%" aria-label="${html(title)}, ${count(visible.length)}">
    <span class="rname">${dot(i)}<span>${html(title)}</span></span><b>${visible.length}</b><span>${percent(visible.length, shown.length)}</span>
   </button>`,
     )
     .join("")}</div>`;
}
function samples(t) {
  return [...new Set([...t.samples, ...t.visible])].filter((id) => t.visible.includes(id)).slice(0, 3);
}
function details(t) {
  const size = t.visible.length,
    all = t.ids.length === size;
  return `<div class="detail"><button class="back" data-a="back">${icon("back", 17)}Все темы</button>
    <h2>${dot(t.i)}${html(t.title)}</h2>
    <div class="stat"><strong>${size} из ${shown.length}</strong> · ${percent(size, shown.length)} ${norm(query) ? "среди найденных" : "от всех обращений"}</div>
    ${all && t.summary ? `<p>${html(t.summary)}</p>` : ""}
    <h3>Примеры обращений</h3>
    ${samples(t)
      .map((id) => record(id, data.rows[id]))
      .join("")}
    <button class="link" data-a="list">Показать список (${size})${icon("next", 16)}</button></div>`;
}
function evidence(t) {
  const total = t.ids.length === t.visible.length;
  return `<section class="evidence"><div><div class="eyebrow">${norm(query) ? "Среди найденных" : "Самая частая тема"}</div>
    <button class="themeTitle" data-theme="${t.i}">${dot(t.i)}${html(t.title)}${icon("next")}</button>
    ${total && t.summary ? `<p>${html(t.summary)}</p>` : `<p>${count(t.visible.length)} из ${shown.length}</p>`}</div>
    <div class="quotes">${samples(t)
      .map((id) => record(id, data.rows[id]))
      .join("")}</div></section>`;
}
function buildPrompt() {
  const can = ids.length >= 4 && ids.length <= 500;
  return `<div class="detail"><h2>Темы файла</h2><p>${can ? "Для расчёта на этом компьютере при первом запуске загрузится модель (136 МБ). Тексты останутся на компьютере." : "Карту можно построить для файлов от 4 до 500 строк. Поиск по тексту и диалог доступны для вашего файла."}</p>
   ${can ? `<button class="primary" data-a="build">${waiting ? "Строю карту…" : "Построить карту"}</button>` : ""}</div>`;
}
function mapHTML() {
  return `<div class="plot"><svg id="map" role="group" aria-label="Карта тем обращений"></svg></div>
    <div class="legend"><span class="legendPoint"></span>${active >= 0 ? "Нажмите на точку, чтобы прочитать обращение." : "Точка открывает обращение. Название выделяет тему."}</div>`;
}
function drawMap() {
  const svg = $("#map");
  if (!svg) return;
  const w = svg.clientWidth,
    h = svg.clientHeight;
  const small = w < 560,
    r = ids.length > 120 ? 4 : small ? 6 : 8;
  const pad = small ? 38 : 78,
    top = small ? 42 : 52;
  const onMap = shown.filter((id) => active < 0 || topicOf[id] === active);
  const coords = onMap.map((id) => data.chart.xy[id]);
  function scale(axis, span) {
    const values = coords.map((p) => p[axis]);
    const lo = Math.min(...values),
      hi = Math.max(...values);
    if (active < 0 && !query.trim()) return (v) => (0.5 - v) * span;
    return (v) => ((((lo + hi) / 2 - v) * span) / Math.max(hi - lo, 0.07)) * 0.82;
  }
  const sx = scale(0, w - 2 * pad),
    sy = scale(1, h - 2 * top);
  const points = onMap.map((id) => {
    const [x, y] = data.chart.xy[id];
    return { x: w / 2 + sx(x), y: h / 2 + sy(y), n: ids.indexOf(id), id, i: topicOf[id] };
  });
  // Разводим близкие маркеры только на экране, чтобы каждый оставался доступен.
  for (let pass = 0; pass < 14; pass++) {
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      for (let j = 0; j < i; j++) {
        const q = points[j],
          dx = p.x - q.x,
          dy = p.y - q.y;
        const d = Math.hypot(dx, dy),
          delta = (r * 2 + 3 - d) / 2;
        if (delta <= 0) continue;
        const ax = d ? dx / d : Math.cos(j),
          ay = d ? dy / d : Math.sin(j);
        p.x += delta * ax;
        p.y += delta * ay;
        q.x -= delta * ax;
        q.y -= delta * ay;
      }
      p.x = Math.min(w - 12, Math.max(12, p.x));
      p.y = Math.min(h - 12, Math.max(12, p.y));
    }
  }
  const visible = points;
  const rects = visible.map((p) => [p.x - r - 4, p.y - r - 4, p.x + r + 4, p.y + r + 4]);
  const ctx = document.createElement("canvas").getContext("2d");
  const font = small ? 11 : 13;
  ctx.font = "600 " + font + "px Arial";
  let clouds = "",
    labels = "",
    marks = "";
  for (const t of ranking) {
    const pts = visible.filter((p) => p.i === t.i);
    if (!pts.length) continue;
    const x = pts.reduce((s, p) => s + p.x, 0) / pts.length,
      ys = pts.map((p) => p.y);
    const title = data.demo ? t.title : t.title.split(",").slice(0, 2).join(",");
    const tw = ctx.measureText(title).width + 14;
    const tx = Math.min(w - tw / 2 - 3, Math.max(tw / 2 + 3, x));
    const places = [Math.min(...ys) - r - 18, Math.max(...ys) + r + 18];
    let best;
    for (const dy of [0, 18, 35])
      for (const dir of [0, 1])
        for (const shift of [0, -34, 34, -65, 65]) {
          const cx = Math.min(w - tw / 2 - 3, Math.max(tw / 2 + 3, tx + shift)),
            cy = places[dir] + (dir ? dy : -dy);
          if (cy < 11 || cy > h - 11) continue;
          const rect = [cx - tw / 2, cy - 11, cx + tw / 2, cy + 11];
          const hits = rects.filter(
            (a) => a[0] < rect[2] && a[2] > rect[0] && a[1] < rect[3] && a[3] > rect[1],
          ).length;
          const cost = hits * 500 + dy * 2 + Math.abs(cx - x) + dir * 3;
          if (!best || best.cost > cost) best = { cx, cy, cost, rect };
        }
    const a = `data-cluster="${t.i}" class="cluster${active >= 0 && active !== t.i ? " muted" : ""}" style="--c:${colors[t.i]}"`;
    if (pts.length < 30) {
      clouds += `<g ${a} opacity=".105" pointer-events="none">${pts.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="${r * 2.35}" fill="var(--c)"/>`).join("")}</g>`;
    }
    if (active < 0 && best && best.cost < 500 && (!small || t.i === active || t.visible.length >= 3)) {
      const { cx, cy, rect } = best;
      rects.push(rect);
      labels += `<g ${a} data-theme="${t.i}" tabindex="0" role="button" aria-label="Выбрать тему ${html(t.title)}">
        <rect x="${rect[0]}" y="${rect[1]}" width="${tw}" height="22" rx="6" fill="white" fill-opacity=".92"/>
        <text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="${font}" font-weight="600">${html(title)}</text></g>`;
    }
    marks += `<g ${a}>${pts.map((p) => `<circle data-source="${p.n}" cx="${p.x}" cy="${p.y}" r="${r}" tabindex="0" role="button" aria-label="Открыть ${html(p.id)}" />`).join("")}</g>`;
  }
  if (active >= 0 && visible.length <= 14) {
    for (const p of visible) {
      const label = String(p.id).slice(0, 12),
        tw = ctx.measureText(label).width + 14;
      for (const [x, y] of [
        [p.x, p.y - 27],
        [p.x, p.y + 27],
        [p.x + tw / 2 + 16, p.y],
        [p.x - tw / 2 - 16, p.y],
      ]) {
        const box = [x - tw / 2, y - 11, x + tw / 2, y + 11];
        if (
          box[0] < 0 ||
          box[2] > w ||
          box[1] < 0 ||
          box[3] > h ||
          rects.some((a) => a[0] < box[2] && a[2] > box[0] && a[1] < box[3] && a[3] > box[1])
        )
          continue;
        rects.push(box);
        labels += `<g style="--c:${colors[p.i]}" pointer-events="none"><text x="${x}" y="${y + 4}" text-anchor="middle" font-weight="600" font-size="${font}">${html(label)}</text></g>`;
        break;
      }
    }
  }
  svg.innerHTML = clouds + labels + marks;
}
function dialogue() {
  const saved = chat === "example" && data.demo;
  const turns = saved ? data.example : data.history;
  const controls = saved
    ? `<button data-a="live" class="primary">${icon("chat", 17)}Задать вопрос</button>`
    : `<button data-a="clear" class="secondary">Очистить диалог</button>`;
  const mode = data.demo
    ? `<div class="switch"><button data-a="example" class="${saved ? "selected" : ""}">Пример диалога</button><button data-a="live" class="${saved ? "" : "selected"}">Новый диалог</button></div>`
    : "";
  return `<div class="chat"><div class="title"><div><h1>Диалог по обращениям</h1>
   <p>${html(data.name)} · ${count(ids.length)}. ${saved ? "Сохранённые ответы. Ключ не нужен." : "Первый вопрос относится ко всему файлу, фильтры обзора не применяются."}</p></div>${controls}</div>
   ${mode}
   <div class="history">${turns
     .map(
       (t) => `<section class="turn"><h2>${html(t.question)}</h2>
      <strong>${html(t.answer)}</strong>
      ${(t.matches || []).map((m) => `<button class="match" data-source="${ids.indexOf(m.id)}"><span class="ref">${html(m.id)}</span>${html(m.title)}${icon("next")}</button>`).join("")}
      ${
        t.search.hits
          ? `<details><summary>Как получился ответ</summary>
      <p>Слова для поиска: ${html(t.search.terms.join(", ") || "без фильтра")}</p>
      <p>Агент поиска передал аналитику сообщение «${html(t.search.message)}»</p>
      <p>Найдены: ${html(Object.keys(t.search.hits).join(", "))}</p>
      <p>Аналитик оставил: ${html(t.matches.map((m) => m.id).join(", ") || "ни одного")}</p></details>`
          : ""
      }
    </section>`,
     )
     .join("")}</div>
    ${
      !saved
        ? `<section class="compose">
      ${!data.hasKey ? `<label>Ключ OpenRouter<input id="key" type="password" placeholder="Ключ для новых вопросов" autocomplete="off"></label>` : ""}
      <p>Вопрос и найденные тексты получит OpenRouter. Используйте обезличенные данные.</p>
      <form><input id="question" maxlength="500" aria-label="Вопрос агентам" placeholder="${turns.length ? "Уточните вопрос" : "На что жалуются пользователи приложения?"}" required><button class="primary" aria-label="Спросить">${waiting ? "Ищу…" : icon("send")}</button></form></section>`
        : ""
    }
    <p class="model">Модель · ${html(data.model)}</p></div>`;
}
function openModal(title, content) {
  modal.innerHTML = `<div class="modalTitle"><h2>${html(title)}</h2><button aria-label="Закрыть" data-a="close">${icon("close", 21)}</button></div>${content}`;
  if (!modal.open) modal.showModal();
}
function source(n) {
  const id = ids[n],
    t = topicOf[id],
    subset = active >= 0 ? shown.filter((i) => topicOf[i] === active) : shown;
  const text = data.rows[id],
    pos = subset.indexOf(id);
  const quote = (chat === "example" ? data.example : data.history)
    .flatMap((turn) => turn.matches || [])
    .find((m) => m.id === id)?.quote;
  const find = tab === "dialogue" ? quote : query.trim() || topics[t]?.quotes?.[id];
  const start = find ? norm(text).indexOf(norm(find)) : -1;
  const marked =
    start < 0 || !find || find === text
      ? html(text)
      : html(text.slice(0, start)) +
        "<mark>" +
        html(text.slice(start, start + find.length)) +
        "</mark>" +
        html(text.slice(start + find.length));
  openModal(
    "Обращение " + id,
    `${topics.length ? `<div class="topicLine">${dot(t)}${html(topics[t].title)}</div>` : ""}
      <blockquote>${marked}</blockquote><div class="sourceFoot"><span>${html(data.name)} · Исходный текст</span>
      ${
        tab === "overview" && subset.length > 1 && pos >= 0
          ? `<div><button data-source="${ids.indexOf(subset[(pos + subset.length - 1) % subset.length])}" aria-label="Предыдущее обращение">${icon("back")}</button>
       ${pos + 1} из ${subset.length}<button data-source="${ids.indexOf(subset[(pos + 1) % subset.length])}" aria-label="Следующее обращение">${icon("next")}</button></div>`
          : ""
      }</div>`,
  );
}
function help() {
  openModal(
    "Как читать карту",
    `<p>Одна точка соответствует одному обращению. Нажмите на неё, чтобы открыть текст. Цвет показывает тему.</p>
    <p>Близость рассчитана по смыслу и словам. Для карты векторы E5 спроецированы на плоскость с помощью t-SNE с учётом центров групп. Расстояния на экране приблизительны.</p>
    ${data.demo ? `<p>В примере 40 записей MInDS-14. Названия и описания проверены вручную. R005 отнесено к истории операций после чтения текста.</p>` : ""}
    <p>Поиск оставляет совпадения по части текста или номера. Доля каждой темы считается от числа найденных записей. При выборе темы карта увеличивает её область и оставляет только выбранные точки.</p>`,
  );
}
function dataset() {
  openModal(
    "Данные",
    `<p>${html(data.name)} · ${count(ids.length)}</p>
    <p>Загрузите CSV в кодировке UTF-8. Размер файла до 2 МБ. Первая строка должна содержать <b>id,text</b>. У каждой записи должен быть уникальный номер. При смене файла начнётся новый диалог.</p>
    <div class="actions"><button class="primary" data-a="upload">Загрузить CSV</button>
    <button class="secondary" data-a="download">Скачать пример CSV</button>
    ${data.demo ? "" : '<button class="link" data-a="demo">Вернуться к MInDS-14</button>'}</div>`,
  );
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-a],[data-theme],[data-source]");
  if (e.target === modal && !b) {
    modal.close();
    return;
  }
  if (!b || waiting) return;
  tip.hidden = true;
  const { a, theme, source: n } = b.dataset;
  if (n !== undefined) {
    source(Number(n));
    return;
  }
  if (a === "close") {
    modal.close();
    return;
  }
  if (modal.open) modal.close();
  if (theme !== undefined) {
    active = Number(theme);
    refresh();
    return;
  }
  switch (a) {
    case "back":
      active = -1;
      refresh();
      return;
    case "map":
      list = false;
      refresh();
      return;
    case "list":
      list = true;
      refresh();
      return;
    case "reset":
      reset();
      break;
    case "overview":
    case "dialogue":
      tab = a;
      break;
    case "example":
    case "live":
      chat = a;
      break;
    case "dismiss":
      notice = "";
      break;
    case "clear":
      submit("clear");
      return;
    case "build":
      submit("map");
      return;
    case "help":
      help();
      return;
    case "dataset":
      dataset();
      return;
    case "upload":
      $("#upload").click();
      return;
    case "demo":
      submit("demo");
      return;
    case "download": {
      const href = URL.createObjectURL(
        new Blob(["\ufeff" + data.sample], { type: "text/csv;charset=utf-8" }),
      );
      const link = document.createElement("a");
      link.href = href;
      link.download = "appeals.csv";
      link.click();
      URL.revokeObjectURL(href);
      return;
    }
  }
  render();
});
root.addEventListener("input", (e) => {
  if (e.target.id === "find") {
    query = e.target.value;
    active = -1;
    refresh();
  }
  if (e.target.id === "key") apiKey = e.target.value.trim();
});
root.addEventListener("submit", (e) => {
  e.preventDefault();
  const question = $("#question").value.trim();
  if (!data.hasKey && !apiKey) {
    $("#key").focus();
    $("#key").required = true;
    $("#key").reportValidity();
    return;
  }
  if (question) submit("ask", { question, key: apiKey });
});
$("#upload").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  if (file.size > 2 * 1024 * 1024) {
    notice = "Выберите CSV до 2 МБ.";
    render();
    return;
  }
  let csv;
  try {
    csv = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    notice = "Сохраните файл в UTF-8.";
    render();
    return;
  }
  submit("upload", { name: file.name, csv });
});
root.addEventListener("keydown", (e) => {
  if (e.target.closest("#map [role=button]") && ["Enter", " "].includes(e.key)) {
    e.preventDefault();
    e.target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  }
  if (e.key === "Escape" && active >= 0) {
    active = -1;
    refresh();
  }
});
root.addEventListener("pointerover", (e) => {
  const target = e.target.closest(".rank, #map [data-theme], #map [data-source]");
  if (!target || e.pointerType === "touch") return;
  const { theme, source: n } = target.dataset;
  const i = theme === undefined ? topicOf[ids[n]] : Number(theme);
  document
    .querySelectorAll("[data-cluster]")
    .forEach((el) => el.classList.toggle("fade", Number(el.dataset.cluster) !== i));
  if (n === undefined) return;
  tip.innerHTML = `<b>${html(ids[n])} · ${html(topics[i].title)}</b><div>${html(data.rows[ids[n]])}</div>`;
  tip.hidden = false;
  tip.style.left = Math.max(10, Math.min(innerWidth - tip.offsetWidth - 12, e.clientX + 12)) + "px";
  tip.style.top = Math.max(8, e.clientY - tip.offsetHeight - 12) + "px";
});
root.addEventListener("pointerout", (e) => {
  if (e.target.closest(".rank,#map [data-theme],#map [data-source]")) {
    tip.hidden = true;
    document.querySelectorAll(".fade").forEach((el) => el.classList.remove("fade"));
  }
});
let height = 0;
function resize() {
  const next = Math.ceil(root.getBoundingClientRect().height);
  if (next !== height) {
    height = next;
    send("setFrameHeight", { height });
  }
}
new ResizeObserver(resize).observe(root);
window.addEventListener("resize", () => {
  drawMap();
  resize();
});
window.addEventListener("message", update);
send("componentReady", { apiVersion: 1 });
