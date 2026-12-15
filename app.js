// Jade's World: trabalho (EnPower), finanças e bem-estar.
// Tudo fica salvo no localStorage deste navegador, com as mesmas chaves da versão scrapbook,
// então nada do que já estava registrado se perde.

const store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem("jw:" + key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem("jw:" + key, JSON.stringify(value));
    } catch {}
  },
};

/* ---------- helpers ---------- */

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter((k) => k != null && k !== false));
  return node;
};
const $ = (id) => document.getElementById(id);
const DAY = 86400000;
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseIso = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d || 1);
};
const today = () => iso(new Date());
const daysUntil = (d) => Math.round((startOfDay(d) - startOfDay(new Date())) / DAY);
const fmtDate = (d) => d.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" }).replace(/\./g, "");
const shortDate = (s) => `${s.slice(8)}/${s.slice(5, 7)}`;
const money = (n, cur) => n.toLocaleString(cur === "BRL" ? "pt-BR" : "en-US", { style: "currency", currency: cur });
const pct = (x) => (isFinite(x) ? Math.round(x * 100) + "%" : "—");
const whenText = (days) =>
  days === 0 ? "hoje" : days === 1 ? "amanhã" : days > 0 ? `em ${days} dias` : days === -1 ? "ontem" : `há ${-days} dias`;
const shiftDay = (key, n) => {
  const d = parseIso(key);
  return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
};
function weekStart(offset = 0, from = new Date()) {
  const t = startOfDay(from);
  return new Date(t.getFullYear(), t.getMonth(), t.getDate() - ((t.getDay() + 6) % 7) + offset * 7);
}
const weekDays = (start) => [...Array(7)].map((_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
const weekLabel = (offset, start) =>
  offset === 0 ? "esta semana" : offset === -1 ? "semana passada" : `semana de ${start.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "")}`;
const xBtn = (label, onClick) => {
  const b = el("button", { type: "button", className: "icon-btn", textContent: "×", ariaLabel: label, title: label });
  b.addEventListener("click", onClick);
  return b;
};
// A KPI tile: label, big value, small line under it, and an optional tone (good / warn / bad).
const kpi = (label, value, sub = "", tone = "") =>
  el("div", { className: "kpi " + tone }, el("span", { className: "kpi-label", textContent: label }), el("strong", { textContent: value }), el("small", { textContent: sub }));

/* ---------- cabeçalho ---------- */

// Frases curtas, anotadas à mão no canto do caderno.
const QUOTES = [
  "Feito é melhor que perfeito.",
  "Constância vence intensidade.",
  "Uma coisa de cada vez, bem feita.",
  "Prioridade não se acha, se escolhe.",
  "Clareza antes de velocidade.",
  "Planeje a semana, proteja o dia.",
  "O que é medido melhora.",
  "Descanso também faz parte do plano.",
  "Pequenos depósitos, grandes saldos.",
  "Progresso, não perfeição.",
  "Termine o que começou.",
  "Menos, porém melhor.",
];

function renderHeader() {
  const now = new Date();
  const doy = Math.round((startOfDay(now) - new Date(now.getFullYear(), 0, 1)) / DAY);
  $("daily-quote").textContent = QUOTES[(doy + now.getFullYear()) % QUOTES.length];
  $("today-label").textContent = now.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const h = now.getHours();
  $("greeting").textContent = (h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite") + ", Jade";
}

/* ======================================================================
   TRABALHO · EnPower
   ====================================================================== */

const STATUSES = [
  { id: "todo", label: "A fazer" },
  { id: "doing", label: "Fazendo" },
  { id: "done", label: "Feito" },
];
const PRIOS = { alta: "Alta", media: "Média", baixa: "Baixa" };

// The old EnPower page had a simple to-do list ({text, done}); bring it over once.
let tasks = store.get("work:tasks", null);
if (!tasks) {
  tasks = store.get("todo:enpower", []).map((t) => ({
    id: t.id || uid(), text: t.text, status: t.done ? "done" : "todo", prio: "media", due: t.date || "", doneAt: t.done ? today() : "",
  }));
  store.set("work:tasks", tasks);
}
const saveTasks = () => store.set("work:tasks", tasks);
let deadlines = store.get("notes:upcoming-enpower", []);
const saveDeadlines = () => store.set("notes:upcoming-enpower", deadlines);
let workHours = store.get("work:hours", {});
let weeklyNotes = store.get("work:weekly", {});
const work = { view: store.get("work:view", "board"), hoursOffset: 0, weeklyOffset: 0 };

const isLate = (t) => t.status !== "done" && t.due && daysUntil(parseIso(t.due)) < 0;
const dueChip = (t) => {
  if (!t.due) return null;
  const d = daysUntil(parseIso(t.due));
  const tone = t.status === "done" ? "" : d < 0 ? "bad" : d <= 2 ? "warn" : "";
  return el("span", { className: "chip " + tone, textContent: `${shortDate(t.due)} · ${whenText(d)}`, title: "Prazo" });
};
const prioChip = (t) => el("span", { className: "chip prio-" + t.prio, textContent: PRIOS[t.prio] || "Média" });

function setTaskStatus(t, status) {
  t.status = status;
  t.doneAt = status === "done" ? today() : "";
  saveTasks();
  renderWork();
}

function taskCard(t) {
  const text = el("input", { className: "task-text", value: t.text, ariaLabel: "Tarefa" });
  text.addEventListener("change", () => { t.text = text.value.trim() || t.text; saveTasks(); });
  const status = el("select", { className: "mini-select", ariaLabel: "Status" }, ...STATUSES.map((s) => el("option", { value: s.id, textContent: s.label })));
  status.value = t.status;
  status.addEventListener("change", () => setTaskStatus(t, status.value));
  const prio = el("select", { className: "mini-select", ariaLabel: "Prioridade" }, ...Object.entries(PRIOS).map(([v, l]) => el("option", { value: v, textContent: l })));
  prio.value = t.prio;
  prio.addEventListener("change", () => { t.prio = prio.value; saveTasks(); renderWork(); });
  const due = el("input", { type: "date", className: "mini-date", value: t.due || "", ariaLabel: "Prazo" });
  due.addEventListener("change", () => { t.due = due.value; saveTasks(); renderWork(); });
  const del = xBtn("Apagar tarefa", () => { tasks = tasks.filter((x) => x !== t); saveTasks(); renderWork(); });
  return { text, status, prio, due, del };
}

const prioRank = { alta: 0, media: 1, baixa: 2 };
const sortTasks = (list) =>
  [...list].sort((a, b) => (prioRank[a.prio] - prioRank[b.prio]) || (a.due || "9999").localeCompare(b.due || "9999"));

function renderTasks() {
  const box = $("tasks");
  document.querySelectorAll("[data-work-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.workView === work.view)));
  if (work.view === "board") {
    box.className = "board";
    box.replaceChildren(
      ...STATUSES.map((s, si) => {
        const mine = sortTasks(tasks.filter((t) => t.status === s.id));
        // Finished tasks pile up; keep the column to the last 2 weeks.
        const shown = s.id === "done" ? mine.filter((t) => !t.doneAt || daysUntil(parseIso(t.doneAt)) >= -14) : mine;
        return el("section", { className: "col col-" + s.id },
          el("h3", {}, el("span", { className: "dot" }), s.label, el("span", { className: "count", textContent: mine.length })),
          ...shown.map((t) => {
            const c = taskCard(t);
            const move = (dir) => {
              const b = el("button", { type: "button", className: "icon-btn", textContent: dir < 0 ? "←" : "→", ariaLabel: dir < 0 ? "Voltar status" : "Avançar status" });
              b.disabled = si + dir < 0 || si + dir >= STATUSES.length;
              b.addEventListener("click", () => setTaskStatus(t, STATUSES[si + dir].id));
              return b;
            };
            return el("article", { className: "task-card" + (isLate(t) ? " late" : "") },
              c.text,
              el("div", { className: "chips" }, prioChip(t), dueChip(t)),
              el("div", { className: "task-actions" }, c.due, move(-1), move(1), c.del));
          }),
          shown.length < mine.length ? el("p", { className: "foot", textContent: `+ ${mine.length - shown.length} concluídas há mais de 2 semanas` }) : null,
          !mine.length ? el("p", { className: "empty", textContent: "Sem tarefas" }) : null);
      })
    );
  } else {
    box.className = "table-scroll";
    const rows = [...sortTasks(tasks.filter((t) => t.status !== "done")), ...tasks.filter((t) => t.status === "done").sort((a, b) => (b.doneAt || "").localeCompare(a.doneAt || ""))];
    box.replaceChildren(
      el("table", { className: "table tasks-table" },
        el("thead", {}, el("tr", {}, ...["Tarefa", "Status", "Prioridade", "Prazo", ""].map((h) => el("th", { textContent: h })))),
        el("tbody", {}, ...(rows.length
          ? rows.map((t) => {
              const c = taskCard(t);
              return el("tr", { className: (t.status === "done" ? "done" : "") + (isLate(t) ? " late" : "") },
                el("td", {}, c.text), el("td", {}, c.status), el("td", {}, c.prio), el("td", {}, c.due, " ", dueChip(t) || ""), el("td", {}, c.del));
            })
          : [el("tr", {}, el("td", { colSpan: 5, className: "empty", textContent: "Nenhuma tarefa cadastrada." }))])))
    );
  }
}

$("task-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  tasks.push({ id: uid(), text: f.text.value.trim(), status: "todo", prio: f.prio.value, due: f.due.value, doneAt: "" });
  saveTasks();
  f.text.value = "";
  f.due.value = "";
  f.text.focus();
  renderWork();
});
document.querySelectorAll("[data-work-view]").forEach((b) =>
  b.addEventListener("click", () => { work.view = b.dataset.workView; store.set("work:view", work.view); renderTasks(); })
);

// Dated notes list, shared by Prazos (work) and Lembretes (home).
function renderDatedList(listEl, items, save, rerender) {
  const sorted = [...items].sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
  listEl.replaceChildren(
    ...sorted.map((n) => {
      const text = el("input", { className: "plain", value: n.text, ariaLabel: "Texto" });
      text.addEventListener("change", () => { n.text = text.value.trim() || n.text; save(); });
      const date = el("input", { type: "date", className: "mini-date", value: n.date || "", ariaLabel: "Data" });
      date.addEventListener("change", () => { n.date = date.value; save(); rerender(); });
      let chip = null;
      if (n.date) {
        const d = daysUntil(parseIso(n.date));
        chip = el("span", { className: "chip " + (d < 0 ? "bad" : d <= 3 ? "warn" : ""), textContent: whenText(d) });
      }
      const del = xBtn("Apagar", () => { items.splice(items.indexOf(n), 1); save(); rerender(); });
      return el("li", {}, text, chip, date, del);
    })
  );
  if (!items.length) listEl.append(el("li", { className: "empty", textContent: "Nenhum item." }));
}

function renderDeadlines() {
  renderDatedList($("deadlines"), deadlines, saveDeadlines, renderWork);
}
$("deadline-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  deadlines.push({ id: uid(), text: f.text.value.trim(), date: f.date.value });
  saveDeadlines();
  f.reset();
  renderWork();
});

function renderHours() {
  const start = weekStart(work.hoursOffset);
  const days = weekDays(start);
  const hrs = days.map((d) => workHours[iso(d)] || 0);
  $("hours-week").textContent = weekLabel(work.hoursOffset, start);
  drawBars($("hours-bars"), days.map((d, i) => ({
    key: iso(d), value: hrs[i], label: d.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "").slice(0, 3), text: hrs[i] ? hrs[i] + "h" : "",
    onClick: () => { const f = $("hours-form"); f.date.value = iso(d); f.hours.value = hrs[i] || ""; f.hours.focus(); },
  })), { min: 8 });
  const week = hrs.reduce((a, b) => a + b, 0);
  const month = Object.entries(workHours).filter(([k]) => k.startsWith(today().slice(0, 7))).reduce((a, [, v]) => a + v, 0);
  $("hours-stats").textContent = `semana: ${week}h · ${days.filter((_, i) => hrs[i] > 0).length} dias · mês atual: ${month}h`;
  if (!$("hours-form").date.value) $("hours-form").date.value = today();
}
$("hours-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  const h = parseFloat(f.hours.value) || 0;
  if (h > 0) workHours[f.date.value] = h;
  else delete workHours[f.date.value];
  store.set("work:hours", workHours);
  f.hours.value = "";
  renderWork();
});
$("hours-prev").addEventListener("click", () => { work.hoursOffset--; renderHours(); });
$("hours-next").addEventListener("click", () => { work.hoursOffset++; renderHours(); });

function renderWeekly() {
  const start = weekStart(work.weeklyOffset);
  const key = iso(start);
  $("weekly-week").textContent = weekLabel(work.weeklyOffset, start);
  const note = weeklyNotes[key] || {};
  $("weekly").querySelectorAll("textarea").forEach((ta) => {
    ta.value = note[ta.name] || "";
    ta.oninput = () => {
      weeklyNotes[key] = { ...weeklyNotes[key], [ta.name]: ta.value };
      store.set("work:weekly", weeklyNotes);
    };
  });
  const end = iso(new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6));
  const done = tasks.filter((t) => t.status === "done" && t.doneAt >= key && t.doneAt <= end);
  $("weekly-auto").textContent = done.length
    ? `Concluídas nesta semana: ${done.map((t) => t.text).join(" · ")}`
    : "Nenhuma tarefa marcada como feita nesta semana ainda.";
}
$("weekly-prev").addEventListener("click", () => { work.weeklyOffset--; renderWeekly(); });
$("weekly-next").addEventListener("click", () => { work.weeklyOffset++; renderWeekly(); });

function workStats() {
  const open = tasks.filter((t) => t.status !== "done");
  const late = open.filter(isLate);
  const doing = tasks.filter((t) => t.status === "doing");
  const weekAgo = shiftDay(today(), -6);
  const doneWeek = tasks.filter((t) => t.status === "done" && t.doneAt >= weekAgo);
  const hoursWeek = weekDays(weekStart(0)).reduce((a, d) => a + (workHours[iso(d)] || 0), 0);
  return { open, late, doing, doneWeek, hoursWeek };
}

function renderWork() {
  const s = workStats();
  const nextDl = deadlines.filter((d) => d.date && d.date >= today()).sort((a, b) => a.date.localeCompare(b.date))[0];
  $("work-kpis").replaceChildren(
    kpi("Tarefas abertas", s.open.length, `${s.doing.length} em andamento`),
    kpi("Atrasadas", s.late.length, s.late.length ? "revisar prazos" : "nenhuma pendência", s.late.length ? "bad" : "good"),
    kpi("Concluídas (7 dias)", s.doneWeek.length, "ritmo de entrega"),
    kpi("Horas esta semana", s.hoursWeek + "h", "registradas"),
    kpi("Próximo prazo", nextDl ? shortDate(nextDl.date) : "—", nextDl ? `${nextDl.text} · ${whenText(daysUntil(parseIso(nextDl.date)))}` : "nada marcado"),
  );
  $("note-trabalho").textContent = nextDl ? `→ próximo prazo: ${nextDl.text}, ${whenText(daysUntil(parseIso(nextDl.date)))}` : s.late.length ? `→ ${s.late.length} tarefa(s) atrasada(s) para revisar` : "→ sem prazos marcados";
  renderTasks();
  renderDeadlines();
  renderHours();
  renderWeekly();
  renderHome();
}

/* ======================================================================
   FINANÇAS
   ====================================================================== */

/* ---------- câmbio ---------- */

const fx = { rate: null, history: [], dir: store.get("fx-dir", "usd-brl") };
const FALLBACK_RATE = 5.4; // só até a cotação ao vivo carregar
const rate = () => fx.rate || FALLBACK_RATE;
const toUSD = (amount, cur) => (cur === "BRL" ? amount / rate() : amount);
const toCur = (amount, from, to) => (from === to ? amount : from === "USD" ? amount * rate() : amount / rate());

async function loadFx() {
  try {
    const live = await fetch("https://economia.awesomeapi.com.br/json/last/USD-BRL").then((r) => r.json());
    fx.rate = parseFloat(live.USDBRL.bid);
    fx.updated = new Date(parseInt(live.USDBRL.timestamp, 10) * 1000);
  } catch {
    try {
      const latest = await fetch("https://api.frankfurter.dev/v1/latest?base=USD&symbols=BRL").then((r) => r.json());
      fx.rate = latest.rates.BRL;
      fx.updated = parseIso(latest.date);
      fx.daily = true;
    } catch {}
  }
  try {
    const start = iso(new Date(Date.now() - 365 * DAY));
    const hist = await fetch(`https://api.frankfurter.dev/v1/${start}..?base=USD&symbols=BRL`).then((r) => r.json());
    fx.history = Object.values(hist.rates).map((r) => r.BRL);
  } catch {
    try {
      const hist = await fetch("https://economia.awesomeapi.com.br/json/daily/USD-BRL/260").then((r) => r.json());
      fx.history = hist.map((d) => parseFloat(d.bid)).reverse();
    } catch {}
  }
  if (fx.rate == null && fx.history.length) fx.rate = fx.history[fx.history.length - 1];
  fx.loading = false;
  renderFinance();
}

function renderFx() {
  document.querySelectorAll("[data-dir]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.dir === fx.dir)));
  const selling = fx.dir === "usd-brl";
  if (fx.rate == null) {
    $("fx-rate").textContent = "—";
    $("fx-updated").textContent = fx.loading === false ? "Cotação indisponível no momento. Recarregue a página." : "buscando cotação…";
    return;
  }
  $("fx-rate").textContent = (selling ? fx.rate : 1 / fx.rate).toFixed(4);
  $("fx-unit").textContent = selling ? "R$ por US$ 1" : "US$ por R$ 1";
  $("fx-updated").textContent = !fx.updated ? "" : fx.daily
    ? "referência de " + fx.updated.toLocaleDateString("pt-BR")
    : "atualizado " + fx.updated.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  const h = fx.history;
  const verdict = $("fx-verdict");
  if (h.length > 20) {
    const below = h.filter((v) => v < fx.rate).length / h.length;
    const avg = h.reduce((a, b) => a + b, 0) / h.length;
    const last30 = h.slice(-22);
    const avg30 = last30.reduce((a, b) => a + b, 0) / last30.length;
    const score = selling ? below : 1 - below;
    const [cls, text] = score >= 0.66 ? ["good", "Bom momento"] : score <= 0.33 ? ["bad", "Momento ruim"] : ["warn", "Na média"];
    verdict.className = "pill " + cls;
    verdict.textContent = `${text} pra ${selling ? "converter dólar em real" : "converter real em dólar"}`;
    $("fx-stats").replaceChildren(
      el("dt", { textContent: "vs. último ano" }), el("dd", { textContent: `dólar acima de ${Math.round(below * 100)}% dos dias` }),
      el("dt", { textContent: "média 1 ano" }), el("dd", { textContent: "R$ " + avg.toFixed(4) }),
      el("dt", { textContent: "média 30 dias" }), el("dd", { textContent: "R$ " + avg30.toFixed(4) }),
      el("dt", { textContent: "mín / máx" }), el("dd", { textContent: `R$ ${Math.min(...h).toFixed(2)} / ${Math.max(...h).toFixed(2)}` })
    );
    const min = Math.min(...h), max = Math.max(...h);
    const y = (v) => 76 - ((v - min) / (max - min || 1)) * 72;
    const pts = h.map((v, i) => `${((i / (h.length - 1)) * 300).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
    $("fx-chart").innerHTML = `<line x1="0" x2="300" y1="${y(avg)}" y2="${y(avg)}" class="avg" /><polyline points="${pts}" class="line" /><circle cx="300" cy="${y(fx.rate)}" r="3.5" class="now" />`;
  } else {
    verdict.className = "pill";
    verdict.textContent = "Histórico indisponível";
  }
  renderConvert();
}
function renderConvert() {
  if (fx.rate == null) return;
  const n = parseFloat($("fx-amount").value) || 0;
  $("fx-result").textContent = fx.dir === "usd-brl" ? `= ${money(n * fx.rate, "BRL")}` : `= ${money(n / fx.rate, "USD")}`;
}
document.querySelectorAll("[data-dir]").forEach((b) =>
  b.addEventListener("click", () => { fx.dir = b.dataset.dir; store.set("fx-dir", fx.dir); renderFx(); })
);
$("fx-amount").addEventListener("input", renderConvert);

/* ---------- dados ---------- */

const BUCKETS = [
  { id: "lazer", label: "Lazer" },
  { id: "groceries", label: "Mercado" },
  { id: "treats", label: "Comer fora" },
  { id: "compras", label: "Compras" },
  { id: "others", label: "Outros" },
];
const FIXED = { id: "fixed", label: "Contas fixas" };
const CATEGORIES = [...BUCKETS, FIXED];
const CAT_COLORS = { fixed: "#2f4a63", groceries: "#5c7a98", lazer: "#94aac0", treats: "#8a6f5a", compras: "#b9a58f", others: "#c9cbce" };

let tx = store.get("tx", null);
if (!tx) {
  tx = store.get("ledger", []).map((r) => ({ ...r, date: today(), cat: r.kind === "out" ? "others" : "" }));
  store.set("tx", tx);
}
const DEFAULT_ACCOUNTS = [
  { id: "acc1", name: "savings R$", type: "savings", cur: "BRL", base: 0 },
  { id: "acc2", name: "savings US$", type: "savings", cur: "USD", base: 0 },
  { id: "acc3", name: "investimento 1", type: "invest", cur: "BRL", base: 0 },
  { id: "acc4", name: "investimento 2", type: "invest", cur: "BRL", base: 0 },
  { id: "acc5", name: "investimento 3", type: "invest", cur: "BRL", base: 0 },
];
let accounts = store.get("accounts", DEFAULT_ACCOUNTS);
if (accounts.some((a) => !a.type)) {
  accounts = DEFAULT_ACCOUNTS.map((d) => {
    const old = accounts.find((a) => a.id === d.id);
    return old ? { ...d, base: old.base || d.base, name: /^savings \d$/.test(old.name) ? d.name : old.name } : d;
  });
  store.set("accounts", accounts);
}
// Cada conta/aplicação tem um objetivo (as camadas da vida financeira), um tipo e a liquidez.
const GOALS = [
  { id: "reserva", label: "Reserva de emergência", hint: "liquidez diária, para imprevistos" },
  { id: "curto", label: "Curto prazo", hint: "até 1 ano" },
  { id: "medio", label: "Médio prazo", hint: "1 a 5 anos" },
  { id: "longo", label: "Longo prazo", hint: "mais de 5 anos" },
];
const INVEST_KINDS = ["Conta / saldo", "Poupança", "CDB", "LCI / LCA", "Tesouro Direto", "Fundo", "Ações / ETFs", "Previdência", "Cripto", "Outro"];
accounts.forEach((a) => {
  if (!a.goal) a.goal = a.type === "savings" ? "reserva" : "longo";
  if (!a.kind) a.kind = a.type === "savings" ? "Conta / saldo" : "Outro";
  if (!a.liquidity) a.liquidity = "diaria";
});
const isReserve = (a) => a.goal === "reserva";
let bills = store.get("bills", [
  { id: "rent", name: "rent", amount: null, day: 1 },
  { id: "utilities", name: "utilities", amount: null, day: 15 },
]);
let yields = store.get("yields", []);
let rollover = store.get("rollover", {});
// Limite mensal por categoria, cada um na sua moeda: { bucketId: { amount, cur } }.
let budgets = store.get("budgets", {});
for (const k in budgets) if (typeof budgets[k] === "number") budgets[k] = { amount: budgets[k], cur: "USD" };
const budgetUSD = (b) => (b && b.amount > 0 ? toUSD(b.amount, b.cur) : 0);
const paydayAmounts = store.get("payday-amounts", {});
const paydayCur = store.get("payday-cur", {});
// Seletor US$ / R$ usado em cada item (contas fixas, recebimentos, limites, contas).
function curSelect(value, onChange, label = "Moeda") {
  const sel = el("select", { className: "mini-select cur-select", ariaLabel: label }, el("option", { value: "USD", textContent: "US$" }), el("option", { value: "BRL", textContent: "R$" }));
  sel.value = value || "USD";
  sel.addEventListener("change", () => onChange(sel.value));
  return sel;
}
const saveFinance = () => {
  store.set("tx", tx);
  store.set("accounts", accounts);
  store.set("bills", bills);
  store.set("yields", yields);
  store.set("rollover", rollover);
  store.set("budgets", budgets);
};

const fin = {
  offset: 0,
  view: store.get("fin-view", "month"),
  base: store.get("fin-base", "USD"),
  filter: "all",
  open: {},
};
// Totais ficam em US$ internamente; estes mostram na moeda escolhida.
const conv = (usd) => (fin.base === "BRL" ? usd * rate() : usd);
const show = (usd) => (usd < 0 ? "−" : "") + money(Math.abs(conv(usd)), fin.base);
const showOther = (usd) => (usd < 0 ? "−" : "") + (fin.base === "BRL" ? money(Math.abs(usd), "USD") : money(Math.abs(usd) * rate(), "BRL"));
const sym = () => (fin.base === "BRL" ? "R$" : "US$");

const monthKey = (offset = fin.offset) => {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
const monthLabel = (key, opts = { month: "long", year: "numeric" }) => parseIso(key + "-01").toLocaleDateString("pt-BR", opts).replace(".", "");
const shiftMonth = (key, n) => {
  const d = parseIso(key + "-01");
  const s = new Date(d.getFullYear(), d.getMonth() + n, 1);
  return `${s.getFullYear()}-${pad(s.getMonth() + 1)}`;
};
const inMonth = (key) => tx.filter((t) => t.date.startsWith(key));
const sumUSD = (list) => list.reduce((a, t) => a + toUSD(t.amount, t.cur), 0);
const monthTotals = (key) => {
  const list = inMonth(key);
  const by = (k) => sumUSD(list.filter((t) => t.kind === k));
  const income = by("in"), out = by("out"), saved = by("savings");
  return { income, out, saved, net: income - out, left: income - out - saved };
};
function carryIn(key) {
  const starts = Object.keys(rollover).filter((m) => m <= key).sort();
  let from, total;
  if (starts.length) { from = starts[starts.length - 1]; total = rollover[from]; }
  else { from = tx.map((t) => t.date.slice(0, 7)).sort()[0] || key; total = 0; }
  for (let m = from; m < key; m = shiftMonth(m, 1)) total += monthTotals(m).left;
  return total;
}
const entryDate = () => (fin.offset === 0 ? today() : monthKey() + "-01");
const billDate = (bill, month) => `${month}-${pad(Math.min(bill.day || 1, 28))}`;

function applyAutopay() {
  const now = today().slice(0, 7);
  let changed = false;
  bills.filter((b) => b.auto && b.amount > 0).forEach((bill) => {
    for (let m = bill.since || now; m <= now; m = shiftMonth(m, 1)) {
      if ((bill.skip || []).includes(m)) continue;
      if (tx.some((t) => t.bill === bill.id && t.date.startsWith(m))) continue;
      tx.push({ id: uid(), date: billDate(bill, m), desc: bill.name, kind: "out", cat: "fixed", amount: bill.amount, cur: bill.cur || "USD", bill: bill.id });
      changed = true;
    }
  });
  if (changed) saveFinance();
}

function accountBalance(acc) {
  const deposits = tx.filter((t) => t.kind === "savings" && t.cat === acc.id).reduce((a, t) => a + toCur(t.amount, t.cur, acc.cur), 0);
  const earned = yields.filter((y) => y.acc === acc.id).reduce((a, y) => a + y.amount, 0);
  return { deposits, earned, balance: (acc.base || 0) + deposits + earned };
}
const sumAccUSD = (list) => list.reduce((a, acc) => a + toCur(accountBalance(acc).balance, acc.cur, "USD"), 0);
const totalUSD = () => sumAccUSD(accounts);
const reserveUSD = () => sumAccUSD(accounts.filter(isReserve));
// Saldo de uma conta ao fim de um dia (o saldo base conta desde o início).
function accountBalanceAt(acc, endIso) {
  const dep = tx.filter((t) => t.kind === "savings" && t.cat === acc.id && t.date <= endIso).reduce((a, t) => a + toCur(t.amount, t.cur, acc.cur), 0);
  const earned = yields.filter((y) => y.acc === acc.id && y.date <= endIso).reduce((a, y) => a + y.amount, 0);
  // Contas criadas aqui só entram no patrimônio a partir do mês em que foram cadastradas.
  const base = !acc.since || acc.since.slice(0, 7) <= endIso.slice(0, 7) ? acc.base || 0 : 0;
  return base + dep + earned;
}

// Gasto médio mensal dos últimos 3 meses fechados que têm saídas (base da reserva de emergência).
function avgMonthlySpend() {
  const months = [1, 2, 3].map((i) => monthTotals(monthKey(-i)).out).filter((v) => v > 0);
  if (months.length) return months.reduce((a, b) => a + b, 0) / months.length;
  return monthTotals(monthKey(0)).out;
}

/* ---------- paydays ---------- */

const PAYDAYS = [
  {
    id: "job1", label: "Job 1", rule: "todo dia 10",
    next: (from) => { const d = new Date(from.getFullYear(), from.getMonth(), 10); return d < from ? new Date(from.getFullYear(), from.getMonth() + 1, 10) : d; },
    prev: (before) => { const d = new Date(before.getFullYear(), before.getMonth(), 10); return d < before ? d : new Date(before.getFullYear(), before.getMonth() - 1, 10); },
  },
  {
    id: "job2", label: "Job 2", rule: "a cada 2 semanas",
    // Âncora: quinta, 29 out 2026.
    next: (from) => new Date(2026, 9, 29 + Math.max(0, Math.ceil(Math.round((from - new Date(2026, 9, 29)) / DAY) / 14)) * 14),
    prev: (before) => new Date(2026, 9, 29 + (Math.ceil(Math.round((before - new Date(2026, 9, 29)) / DAY) / 14) - 1) * 14),
  },
];
const paydayReceived = (p, d) => tx.find((t) => t.payday === p.id && t.payDate === iso(d));
function nextPayday(p) {
  let date = p.next(startOfDay(new Date()));
  if (paydayReceived(p, date)) date = p.next(new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1));
  return date;
}

function renderPaydays() {
  const t0 = startOfDay(new Date());
  const receiveForm = (p, date, label) => {
    const cur = paydayCur[p.id] || "USD";
    const amount = el("input", { type: "number", step: "0.01", min: "0", placeholder: "valor", value: paydayAmounts[p.id] ?? "", ariaLabel: "Valor recebido" });
    const sel = curSelect(cur, (v) => { paydayCur[p.id] = v; store.set("payday-cur", paydayCur); }, "Moeda do recebimento");
    const btn = el("button", { type: "button", className: "btn", textContent: label });
    btn.addEventListener("click", () => {
      const n = parseFloat(amount.value);
      if (!(n > 0)) { amount.focus(); return; }
      paydayAmounts[p.id] = n;
      store.set("payday-amounts", paydayAmounts);
      const payDate = iso(date);
      tx.push({ id: uid(), date: payDate <= today() ? payDate : today(), desc: "payday · " + p.label, kind: "in", cat: "", amount: n, cur: sel.value, payday: p.id, payDate });
      saveFinance();
      renderFinance();
    });
    return el("div", { className: "inline" }, sel, amount, btn);
  };
  $("paydays").replaceChildren(
    ...PAYDAYS.map((p) => {
      let date = p.next(t0);
      const got = paydayReceived(p, date);
      if (got) date = p.next(new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1));
      const d = daysUntil(date);
      const li = el("li", {},
        el("div", { className: "row-main" },
          el("strong", { textContent: p.label }), el("span", { className: "muted", textContent: p.rule }),
          el("span", { className: "chip " + (d <= 3 ? "good" : ""), textContent: `${fmtDate(date)} · ${whenText(d)}` })));
      if (got) {
        li.append(el("div", { className: "row-sub" },
          el("span", { className: "chip good", textContent: `recebido ${money(got.amount, got.cur || "USD")} em ${shortDate(got.payDate)}` }),
          xBtn("Desfazer recebido", () => { tx = tx.filter((t) => t !== got); saveFinance(); renderFinance(); })));
      } else {
        li.append(el("div", { className: "row-sub" }, receiveForm(p, date, "Marcar recebido")));
      }
      const last = p.prev(t0);
      if (!paydayReceived(p, last) && daysUntil(last) >= -16) {
        li.append(el("div", { className: "row-sub warn-row" }, el("span", { textContent: `Pagamento de ${shortDate(iso(last))} não registrado` }), receiveForm(p, last, "Registrar")));
      }
      return li;
    })
  );
}

/* ---------- render ---------- */

function renderFinance() {
  applyAutopay();
  $("fin-month").textContent = monthLabel(monthKey());
  document.querySelectorAll("[data-base]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.base === fin.base)));
  document.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === fin.view)));
  document.querySelectorAll("[data-ledger-filter]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.ledgerFilter === fin.filter)));
  renderFinKpis();
  renderFinChart();
  renderSpend();
  renderBudgets();
  renderBills();
  renderPaydays();
  renderAccounts();
  renderLedger();
  renderFx();
  renderHome();
}

function renderFinKpis() {
  const month = monthKey();
  const t = monthTotals(month);
  const rolled = fin.view === "rolled";
  const carry = carryIn(month);
  const end = rolled ? carry + t.left : t.net;
  const rateSave = t.income > 0 ? (t.income - t.out) / t.income : NaN;
  const liquid = reserveUSD();
  const worth = totalUSD();
  const spend = avgMonthlySpend();
  const runway = spend > 0 ? liquid / spend : NaN;
  $("fin-kpis").replaceChildren(
    kpi("Entrou", show(t.income), showOther(t.income)),
    kpi("Saiu", show(t.out), showOther(t.out)),
    kpi(rolled ? "Saldo acumulado" : end >= 0 ? "Superávit do mês" : "Déficit do mês", show(end), rolled ? `inclui ${show(carry)} do mês passado` : showOther(end), end >= 0 ? "good" : "bad"),
    kpi("Taxa de poupança", pct(rateSave), "meta: 20% da renda", !isFinite(rateSave) ? "" : rateSave >= 0.2 ? "good" : rateSave >= 0 ? "warn" : "bad"),
    kpi("Patrimônio", show(worth), `reserva ${show(liquid)} · investido ${show(worth - liquid)}`),
    kpi("Reserva de emergência", isFinite(runway) ? runway.toFixed(1).replace(".", ",") + " meses" : "—", "meta: 3 a 6 meses de gastos", !isFinite(runway) ? "" : runway >= 3 ? "good" : runway >= 1 ? "warn" : "bad"),
  );

  $("note-financas").textContent = `→ poupança ${pct(rateSave)} · reserva de ${isFinite(runway) ? runway.toFixed(1).replace(".", ",") : "—"} meses`;
  const box = $("fin-carry");
  box.replaceChildren();
  if (rolled) {
    const edit = el("input", { type: "number", step: "0.01", value: Math.round(conv(carry) * 100) / 100, ariaLabel: "Valor que veio do mês passado" });
    edit.addEventListener("change", () => {
      const v = parseFloat(edit.value) || 0;
      rollover[month] = fin.base === "BRL" ? v / rate() : v;
      saveFinance();
      renderFinance();
    });
    const restart = el("button", { type: "button", className: "btn", textContent: "Começar do zero" });
    restart.addEventListener("click", () => { rollover[month] = 0; saveFinance(); renderFinance(); });
    box.append(el("div", { className: "notice" },
      el("span", { textContent: `Veio do mês passado (${sym()}):` }), edit, restart,
      month in rollover ? (() => { const b = el("button", { type: "button", className: "btn", textContent: "Voltar ao automático" }); b.addEventListener("click", () => { delete rollover[month]; saveFinance(); renderFinance(); }); return b; })() : null));
  }
}

function renderFinChart() {
  const svg = $("fin-chart");
  const months = [...Array(6)].map((_, i) => shiftMonth(monthKey(), i - 5));
  const rolled = fin.view === "rolled";
  const vals = months.map((m) => (rolled ? carryIn(m) + monthTotals(m).left : monthTotals(m).net));
  const max = Math.max(50, ...vals.map(Math.abs)) * 1.2;
  const L = 16, R = 344, top = 20, bottom = 150, mid = (top + bottom) / 2;
  const slot = (R - L) / months.length;
  const y = (v) => mid - (v / max) * ((bottom - top) / 2);
  const fmt = (v) => `${v < 0 ? "−" : "+"}${fin.base === "BRL" ? "R$" : "$"}${Math.round(Math.abs(conv(v))).toLocaleString(fin.base === "BRL" ? "pt-BR" : "en-US")}`;
  let out = `<line x1="${L}" x2="${R}" y1="${mid}" y2="${mid}" class="zero" />`;
  months.forEach((m, i) => {
    const v = vals[i];
    const x = L + slot * i + slot * 0.2, w = slot * 0.6;
    const y0 = Math.min(y(v), mid), h = Math.max(1, Math.abs(y(v) - mid));
    const cur = i === months.length - 1;
    out += `<rect x="${x}" y="${y0}" width="${w}" height="${h}" rx="3" class="bar ${v >= 0 ? "pos" : "neg"}${cur ? " cur" : ""}"><title>${monthLabel(m)}: ${fmt(v)}</title></rect>`;
    if (v !== 0) out += `<text x="${x + w / 2}" y="${v >= 0 ? y0 - 5 : y0 + h + 12}" text-anchor="middle" class="val">${fmt(v)}</text>`;
    out += `<text x="${x + w / 2}" y="172" text-anchor="middle" class="lab${cur ? " cur" : ""}">${monthLabel(m, { month: "short" })}</text>`;
  });
  svg.innerHTML = out;
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  $("fin-chart-note").textContent = `${rolled ? "Saldo acumulado ao fim de cada mês" : "Entrou − saiu em cada mês"} · média ${fmt(avg)} · convertido na cotação de hoje`;
}

function renderSpend() {
  const outs = inMonth(monthKey()).filter((t) => t.kind === "out");
  const areas = CATEGORIES.map((c) => ({ ...c, total: sumUSD(outs.filter((t) => t.cat === c.id)) })).filter((c) => c.total > 0).sort((a, b) => b.total - a.total);
  const all = areas.reduce((a, b) => a + b.total, 0);
  const svg = $("spend-pie");
  if (!areas.length) {
    svg.innerHTML = '<circle cx="100" cy="100" r="70" class="ring-empty" /><text x="100" y="105" class="donut-center">sem gastos</text>';
    $("spend-legend").replaceChildren(el("li", { className: "empty", textContent: "Nenhuma saída neste mês." }));
    return;
  }
  const r = 70, C = 2 * Math.PI * r;
  let acc = 0;
  svg.innerHTML = areas.map((a) => {
    const len = (a.total / all) * C;
    const s = `<circle cx="100" cy="100" r="${r}" fill="none" stroke="${CAT_COLORS[a.id]}" stroke-width="26" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-acc}" transform="rotate(-90 100 100)"><title>${a.label}: ${Math.round((a.total / all) * 100)}%</title></circle>`;
    acc += len;
    return s;
  }).join("") + `<text x="100" y="98" class="donut-center">${show(all)}</text><text x="100" y="116" class="donut-sub">no mês</text>`;
  $("spend-legend").replaceChildren(...areas.map((a) => el("li", {},
    el("span", { className: "swatch", style: `background:${CAT_COLORS[a.id]}` }),
    el("span", { textContent: a.label }),
    el("strong", { textContent: show(a.total) }),
    el("span", { className: "muted", textContent: Math.round((a.total / all) * 100) + "%" }))));
}

function renderBudgets() {
  const month = monthKey();
  const outs = inMonth(month).filter((t) => t.kind === "out");
  // Em meses em andamento, compara o gasto com o ritmo esperado até hoje.
  const now = new Date();
  const isCurrent = fin.offset === 0;
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const elapsed = isCurrent ? now.getDate() / daysInMonth : 1;
  $("budgets").replaceChildren(
    ...BUCKETS.map((b) => {
      const spent = sumUSD(outs.filter((t) => t.cat === b.id));
      const bud = budgets[b.id];
      const limit = budgetUSD(bud);
      const used = limit ? spent / limit : 0;
      const tone = !limit ? "" : used > 1 ? "bad" : used > elapsed + 0.1 ? "warn" : "good";
      const input = el("input", { type: "number", min: "0", step: "10", placeholder: "limite", value: bud && bud.amount > 0 ? bud.amount : "", ariaLabel: `Limite mensal de ${b.label}` });
      input.addEventListener("change", () => {
        const v = parseFloat(input.value);
        budgets[b.id] = { amount: v > 0 ? v : 0, cur: bud?.cur || fin.base };
        saveFinance();
        renderBudgets();
      });
      const budCur = curSelect(bud?.cur || fin.base, (v) => { budgets[b.id] = { amount: bud?.amount || 0, cur: v }; saveFinance(); renderBudgets(); }, `Moeda do limite de ${b.label}`);
      const items = outs.filter((t) => t.cat === b.id).sort((x, y) => y.date.localeCompare(x.date));
      const open = !!fin.open[b.id];
      const toggle = el("button", { type: "button", className: "link", textContent: open ? "esconder" : `${items.length} lançamento${items.length === 1 ? "" : "s"}` });
      toggle.addEventListener("click", () => { fin.open[b.id] = !open; renderBudgets(); });
      return el("div", { className: "budget " + tone },
        el("div", { className: "budget-head" },
          el("span", { className: "budget-name", textContent: b.label }),
          el("strong", { textContent: show(spent) }),
          el("span", { className: "muted inline-tight" }, "de ", budCur, input)),
        el("div", { className: "progress" }, el("span", { style: `width:${Math.min(100, used * 100)}%` }),
          limit && isCurrent ? el("i", { className: "pace", style: `left:${elapsed * 100}%`, title: "Ritmo esperado até hoje" }) : null),
        el("div", { className: "budget-foot" },
          el("span", { className: "muted", textContent: limit ? (used > 1 ? `passou ${show(spent - limit)}` : `restam ${show(limit - spent)}`) : "sem limite definido" }),
          toggle),
        open ? el("ul", { className: "mini-list" }, ...items.map((t) => el("li", {},
          el("span", { className: "muted", textContent: shortDate(t.date) }), el("span", { textContent: t.desc }), el("strong", { textContent: money(t.amount, t.cur) }),
          xBtn("Apagar gasto", () => { tx = tx.filter((x) => x !== t); saveFinance(); renderFinance(); })))) : null);
    })
  );
}

function renderBills() {
  const month = monthKey();
  const isCurrent = fin.offset === 0;
  $("bills-list").replaceChildren(
    ...bills.map((bill) => {
      const paid = tx.find((t) => t.bill === bill.id && t.date.startsWith(month));
      const name = el("input", { className: "plain", value: bill.name, ariaLabel: "Nome" });
      name.addEventListener("change", () => { bill.name = name.value.trim() || bill.name; saveFinance(); });
      const amount = el("input", { type: "number", step: "0.01", min: "0", value: bill.amount ?? "", placeholder: "valor", ariaLabel: "Valor" });
      amount.addEventListener("change", () => { bill.amount = amount.value === "" ? null : parseFloat(amount.value); saveFinance(); });
      const day = el("input", { type: "number", min: "1", max: "31", value: bill.day ?? "", placeholder: "dia", ariaLabel: "Dia do vencimento" });
      day.addEventListener("change", () => { bill.day = day.value === "" ? null : parseInt(day.value, 10); saveFinance(); renderFinance(); });
      const auto = el("label", { className: "check", title: "Débito automático: entra como pago todo mês" }, el("input", { type: "checkbox", checked: !!bill.auto }), "auto");
      auto.firstChild.addEventListener("change", () => {
        bill.auto = auto.firstChild.checked;
        if (bill.auto) { bill.since = today().slice(0, 7); bill.skip = []; }
        saveFinance();
        renderFinance();
      });
      let chip;
      if (paid) chip = el("span", { className: "chip good", textContent: bill.auto ? "pago (auto)" : "pago" });
      else if (bill.day && isCurrent) {
        const d = daysUntil(parseIso(`${month}-${pad(bill.day)}`));
        chip = el("span", { className: "chip " + (d < 0 ? "bad" : d <= 5 ? "warn" : ""), textContent: d < 0 ? `atrasada ${whenText(d)}` : `vence ${whenText(d)}` });
      } else chip = el("span", { className: "chip", textContent: bill.day ? `dia ${bill.day}` : "mensal" });
      const pay = el("button", { type: "button", className: "btn", textContent: paid ? "Desfazer" : "Pagar" });
      pay.addEventListener("click", () => {
        if (paid) {
          tx = tx.filter((t) => t !== paid);
          if (bill.auto) bill.skip = [...(bill.skip || []), month];
        } else {
          if (!(bill.amount > 0)) { amount.focus(); return; }
          tx.push({ id: uid(), date: bill.day ? billDate(bill, month) : entryDate(), desc: bill.name, kind: "out", cat: "fixed", amount: bill.amount, cur: bill.cur || "USD", bill: bill.id });
          if (bill.skip) bill.skip = bill.skip.filter((m) => m !== month);
        }
        saveFinance();
        renderFinance();
      });
      return el("li", { className: paid ? "paid" : "" },
        el("div", { className: "row-main" }, name, chip),
        el("div", { className: "row-sub" }, el("span", { className: "field" }, curSelect(bill.cur, (v) => { bill.cur = v; saveFinance(); renderFinance(); }, "Moeda da conta fixa"), amount), el("label", { className: "field" }, "dia", day), auto, pay,
          xBtn("Remover conta fixa", () => { bills = bills.filter((b) => b !== bill); saveFinance(); renderFinance(); })));
    })
  );
}
$("bills-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  bills.push({ id: uid(), name: f.name.value.trim(), cur: f.cur.value, amount: f.amount.value === "" ? null : parseFloat(f.amount.value), day: f.day.value === "" ? null : parseInt(f.day.value, 10) });
  saveFinance();
  f.reset();
  renderFinance();
});

const goalLabel = (id) => GOALS.find((g) => g.id === id)?.label || "Sem objetivo";

function renderAccounts() {
  const month = monthKey();
  const spend = avgMonthlySpend();
  const rows = [];
  const groups = [...GOALS, { id: null, label: "Sem objetivo", hint: "defina em Editar" }];
  groups.forEach((g) => {
    const list = accounts.filter((a) => (g.id ? a.goal === g.id : !GOALS.some((x) => x.id === a.goal)));
    if (!list.length) return;
    const sub = sumAccUSD(list);
    let hint = g.hint;
    if (g.id === "reserva" && spend > 0) hint += ` · cobre ${(sub / spend).toFixed(1).replace(".", ",")} meses de gastos`;
    rows.push(el("tr", { className: "group-row" },
      el("td", { colSpan: 4 }, el("strong", { textContent: g.label }), el("span", { className: "muted", textContent: " · " + hint })),
      el("td", { className: "num" }, el("strong", { textContent: show(sub) })),
      el("td", { colSpan: 2 })));
    list.forEach((acc) => rows.push(...accountRows(acc, month)));
  });
  $("accounts-body").replaceChildren(...rows);
  if (!accounts.length) $("accounts-body").append(el("tr", {}, el("td", { colSpan: 7, className: "empty", textContent: "Nenhuma conta cadastrada." })));
  const total = totalUSD(), res = reserveUSD();
  const earnedBRL = yields.filter((y) => y.date.startsWith(month)).reduce((a, y) => a + toCur(y.amount, accounts.find((x) => x.id === y.acc)?.cur || "BRL", "BRL"), 0);
  $("savings-total").textContent = `total ${show(total)} · reserva ${show(res)} · investido ${show(total - res)} · rendeu no mês ${earnedBRL < 0 ? "−" : "+"}${money(Math.abs(earnedBRL), "BRL")}`;
  renderWorth();
}

function accountRows(acc, month) {
  const { balance } = accountBalance(acc);
  const other = acc.cur === "BRL" ? "USD" : "BRL";
  const earned = yields.filter((y) => y.acc === acc.id && y.date.startsWith(month)).reduce((a, y) => a + y.amount, 0);
  const name = el("input", { className: "plain", value: acc.name, ariaLabel: "Nome da conta" });
  name.addEventListener("change", () => { acc.name = name.value.trim() || acc.name; saveFinance(); renderFinance(); });
  const panelBtn = (key, label) => {
    const b = el("button", { type: "button", className: "btn", textContent: label, ariaPressed: String(fin.open["acc-" + acc.id] === key) });
    b.addEventListener("click", () => { fin.open["acc-" + acc.id] = fin.open["acc-" + acc.id] === key ? null : key; renderAccounts(); });
    return b;
  };
  let liq = el("span", { className: "muted", textContent: "diária" });
  if (acc.liquidity === "vencimento") {
    const d = acc.maturity ? daysUntil(parseIso(acc.maturity)) : null;
    liq = el("span", { className: "chip " + (d != null && d >= 0 && d <= 30 ? "warn" : ""), textContent: acc.maturity ? `vence ${shortDate(acc.maturity)}/${acc.maturity.slice(2, 4)}` : "no vencimento" });
  }
  const meta = [acc.inst, acc.rateNote].filter(Boolean).join(" · ");
  const row = el("tr", {},
    el("td", {}, name, meta ? el("small", { className: "acc-meta", textContent: meta }) : null),
    el("td", {}, el("span", { className: "chip", textContent: acc.kind || "—" })),
    el("td", {}, liq),
    el("td", {}, curSelect(acc.cur, (v) => { acc.cur = v; saveFinance(); renderFinance(); }, `Moeda de ${acc.name}`)),
    el("td", { className: "num" }, el("strong", { textContent: money(balance, acc.cur) }), el("small", { className: "acc-meta", textContent: "≈ " + money(toCur(balance, acc.cur, other), other) })),
    el("td", { className: "num " + (earned > 0 ? "pos" : earned < 0 ? "neg" : "muted"), textContent: (earned < 0 ? "−" : "+") + money(Math.abs(earned), acc.cur) }),
    el("td", { className: "actions" }, panelBtn("move", "Aporte / resgate"), panelBtn("yield", "Atualizar saldo"), panelBtn("edit", "Editar")));
  const open = fin.open["acc-" + acc.id];
  if (!open) return [row];
  return [row, el("tr", { className: "panel-row" }, el("td", { colSpan: 7 }, accountPanel(acc, open, accountBalance(acc).balance)))];
}

// Patrimônio ao fim de cada um dos últimos 12 meses, separando a reserva do resto.
function renderWorth() {
  const months = [...Array(12)].map((_, i) => shiftMonth(monthKey(), i - 11));
  const endOf = (m) => { const d = parseIso(m + "-01"); return iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)); };
  const data = months.map((m) => {
    const end = endOf(m);
    const res = accounts.filter(isReserve).reduce((a, acc) => a + toCur(accountBalanceAt(acc, end), acc.cur, "USD"), 0);
    const all = accounts.reduce((a, acc) => a + toCur(accountBalanceAt(acc, end), acc.cur, "USD"), 0);
    return { m, res, inv: all - res, all };
  });
  const max = Math.max(1, ...data.map((d) => d.all)) * 1.15;
  const L = 10, R = 710, top = 16, bottom = 168;
  const slot = (R - L) / months.length, w = slot * 0.56;
  const y = (v) => bottom - (v / max) * (bottom - top);
  const fmt = (v) => `${fin.base === "BRL" ? "R$" : "$"}${Math.round(conv(v)).toLocaleString(fin.base === "BRL" ? "pt-BR" : "en-US")}`;
  let out = `<line x1="${L}" x2="${R}" y1="${bottom}" y2="${bottom}" class="zero" />`;
  data.forEach((d, i) => {
    const x = L + slot * i + (slot - w) / 2;
    const cur = i === data.length - 1;
    out += `<rect x="${x}" y="${y(d.res)}" width="${w}" height="${bottom - y(d.res)}" class="bar-res${cur ? " cur" : ""}"><title>${monthLabel(d.m)}: reserva ${fmt(d.res)}</title></rect>`;
    out += `<rect x="${x}" y="${y(d.all)}" width="${w}" height="${y(d.res) - y(d.all)}" class="bar-inv${cur ? " cur" : ""}"><title>${monthLabel(d.m)}: investido ${fmt(d.inv)}</title></rect>`;
    if (cur || i === 0) out += `<text x="${x + w / 2}" y="${y(d.all) - 6}" text-anchor="middle" class="val">${fmt(d.all)}</text>`;
    out += `<text x="${x + w / 2}" y="188" text-anchor="middle" class="lab${cur ? " cur" : ""}">${monthLabel(d.m, { month: "short" })}</text>`;
  });
  $("worth-chart").innerHTML = out;
  const last = data[data.length - 1], prev = data[data.length - 2], first = data[0];
  const diff = (a, b) => `${a - b < 0 ? "−" : "+"}${fmt(Math.abs(a - b))}`;
  $("worth-note").replaceChildren(
    el("span", { className: "legend-dot res" }), " Reserva de emergência  ",
    el("span", { className: "legend-dot inv" }), ` Demais objetivos · vs. mês anterior ${diff(last.all, prev.all)} · em 12 meses ${diff(last.all, first.all)} · na cotação de hoje`);
}

function accountPanel(acc, kind, balance) {
  const s = acc.cur === "BRL" ? "R$" : "US$";
  if (kind === "edit") {
    const commit = () => { saveFinance(); renderFinance(); };
    const text = (key, placeholder, label) => {
      const i = el("input", { type: "text", value: acc[key] || "", placeholder, ariaLabel: label });
      i.addEventListener("change", () => { acc[key] = i.value.trim(); commit(); });
      return el("label", { className: "edit-field" }, el("span", { textContent: label }), i);
    };
    const select = (key, options, label, after) => {
      const sel = el("select", { ariaLabel: label }, ...options.map(([v, l]) => el("option", { value: v, textContent: l })));
      sel.value = acc[key] || "";
      sel.addEventListener("change", () => { acc[key] = sel.value; if (after) after(); commit(); });
      return el("label", { className: "edit-field" }, el("span", { textContent: label }), sel);
    };
    const maturity = el("input", { type: "date", value: acc.maturity || "", ariaLabel: "Vencimento" });
    maturity.addEventListener("change", () => { acc.maturity = maturity.value; commit(); });
    const base = el("input", { type: "number", step: "0.01", value: acc.base || "", placeholder: "0", ariaLabel: `Saldo inicial em ${acc.cur}` });
    base.addEventListener("change", () => { acc.base = parseFloat(base.value) || 0; commit(); });
    const del = el("button", { type: "button", className: "btn danger", textContent: "Remover conta" });
    del.addEventListener("click", () => {
      if (!confirm(`Remover "${acc.name}"? Os lançamentos dela continuam no histórico.`)) return;
      accounts = accounts.filter((x) => x !== acc);
      commit();
    });
    return el("div", { className: "edit-grid" },
      text("inst", "ex.: C6 Bank", "Instituição"),
      select("kind", INVEST_KINDS.map((k) => [k, k]), "Tipo"),
      text("rateNote", "ex.: 102% do CDI", "Rentabilidade"),
      select("goal", GOALS.map((g) => [g.id, g.label]), "Objetivo", () => { acc.type = acc.goal === "reserva" ? "savings" : "invest"; }),
      select("liquidity", [["diaria", "Diária"], ["vencimento", "No vencimento"]], "Liquidez"),
      el("label", { className: "edit-field" }, el("span", { textContent: "Vencimento" }), maturity),
      el("label", { className: "edit-field", title: "Quanto a conta já tinha quando você começou a usar o site. Aportes e rendimentos registrados depois são somados a esse valor." }, el("span", { textContent: `Saldo ao começar a usar o site (${s})` }), base),
      el("div", { className: "edit-field end" }, del));
  }
  if (kind === "move") {
    const mode = el("select", { ariaLabel: "Depósito ou resgate" }, el("option", { value: "in", textContent: "Depósito" }), el("option", { value: "out", textContent: "Resgate" }));
    const input = el("input", { type: "number", step: "0.01", min: "0", placeholder: s, ariaLabel: "Valor" });
    const btn = el("button", { type: "button", className: "btn btn-primary", textContent: "Registrar" });
    btn.addEventListener("click", () => {
      const v = Math.abs(parseFloat(input.value));
      if (!v) { input.focus(); return; }
      tx.push({ id: uid(), date: entryDate(), desc: `${mode.value === "in" ? "depósito" : "resgate"} · ${acc.name}`, kind: "savings", cat: acc.id, amount: mode.value === "in" ? v : -v, cur: acc.cur });
      saveFinance();
      renderFinance();
    });
    return el("div", { className: "inline" }, mode, input, btn, el("span", { className: "muted", textContent: "dinheiro que você colocou ou tirou da conta; entra nos lançamentos do mês" }));
  }
  // rendimento: digite quanto rendeu, ou o saldo que o banco mostra
  const month = monthKey();
  const log = (amount) => {
    if (!amount) return;
    yields.push({ id: uid(), acc: acc.id, date: entryDate(), amount: Math.round(amount * 100) / 100 });
    saveFinance();
    renderFinance();
  };
  const earned = el("input", { type: "number", step: "0.01", placeholder: s, ariaLabel: "Quanto rendeu" });
  const b1 = el("button", { type: "button", className: "btn", textContent: "Somar" });
  b1.addEventListener("click", () => log(parseFloat(earned.value)));
  const bank = el("input", { type: "number", step: "0.01", placeholder: s, ariaLabel: "Saldo que aparece no banco" });
  const b2 = el("button", { type: "button", className: "btn", textContent: "Atualizar" });
  b2.addEventListener("click", () => { const v = parseFloat(bank.value); if (!isNaN(v)) log(v - balance); });
  const hist = yields.filter((y) => y.acc === acc.id && y.date.startsWith(month));
  return el("div", { className: "stack-sm" },
    el("p", { className: "panel-help", textContent: `Abra o app do banco e digite o saldo que aparece lá. A diferença para o saldo atual daqui (${money(balance, acc.cur)}) entra como rendimento do mês.` }),
    el("div", { className: "inline" }, el("span", { className: "muted", textContent: "Saldo no banco hoje:" }), bank, b2, el("span", { className: "muted", textContent: "ou só o quanto rendeu:" }), earned, b1),
    hist.length ? el("ul", { className: "mini-list" }, ...hist.map((y) => el("li", {},
      el("span", { className: "muted", textContent: shortDate(y.date) }), el("strong", { textContent: (y.amount < 0 ? "−" : "+") + money(Math.abs(y.amount), acc.cur) }),
      xBtn("Remover rendimento", () => { yields = yields.filter((x) => x !== y); saveFinance(); renderFinance(); })))) : null);
}

const accountForm = $("account-form");
accountForm.kind.replaceChildren(...INVEST_KINDS.map((k) => el("option", { value: k, textContent: k })));
accountForm.kind.value = "CDB";
accountForm.goal.replaceChildren(...GOALS.map((g) => el("option", { value: g.id, textContent: g.label })));
accountForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  const goal = f.goal.value;
  accounts.push({
    id: uid(), name: f.name.value.trim(), inst: f.inst.value.trim(), kind: f.kind.value, goal, liquidity: "diaria",
    type: goal === "reserva" ? "savings" : "invest", cur: f.cur.value, base: parseFloat(f.base.value) || 0, since: today(),
  });
  saveFinance();
  f.name.value = ""; f.inst.value = ""; f.base.value = "";
  renderFinance();
});

const KIND_LABEL = { in: "Entrada", out: "Saída", savings: "Reserva" };
const catOptions = (kind) =>
  kind === "out" ? CATEGORIES.map((c) => [c.id, c.label])
  : kind === "savings" ? accounts.map((a) => [a.id, `${a.name} (${a.cur})`])
  : [["", "—"]];
const fillSelect = (select, kind, value) => {
  select.replaceChildren(...catOptions(kind).map(([v, l]) => el("option", { value: v, textContent: l })));
  if (value != null && [...select.options].some((o) => o.value === value)) select.value = value;
  select.disabled = kind === "in";
};

function renderLedger() {
  const commit = () => { saveFinance(); renderFinance(); };
  const rows = inMonth(monthKey()).filter((t) => fin.filter === "all" || t.kind === fin.filter).sort((a, b) => b.date.localeCompare(a.date));
  $("ledger-body").replaceChildren(
    ...rows.map((row) => {
      const date = el("input", { type: "date", className: "mini-date", value: row.date, ariaLabel: "Data" });
      date.addEventListener("change", () => { if (date.value) { row.date = date.value; commit(); } });
      const desc = el("input", { className: "plain", value: row.desc, ariaLabel: "Descrição" });
      desc.addEventListener("change", () => { row.desc = desc.value; commit(); });
      const kind = el("select", { className: "mini-select", ariaLabel: "Tipo" }, ...Object.entries(KIND_LABEL).map(([v, l]) => el("option", { value: v, textContent: l })));
      kind.value = row.kind;
      const cat = el("select", { className: "mini-select", ariaLabel: "Categoria ou conta" });
      fillSelect(cat, row.kind, row.cat);
      kind.addEventListener("change", () => { row.kind = kind.value; fillSelect(cat, row.kind); row.cat = cat.value; delete row.bill; commit(); });
      cat.addEventListener("change", () => { row.cat = cat.value; commit(); });
      const amount = el("input", { type: "number", step: "0.01", className: "num-input", value: row.amount, ariaLabel: "Valor" });
      amount.addEventListener("change", () => { row.amount = parseFloat(amount.value) || 0; commit(); });
      const cur = el("select", { className: "mini-select", ariaLabel: "Moeda" }, el("option", { textContent: "USD" }), el("option", { textContent: "BRL" }));
      cur.value = row.cur;
      cur.addEventListener("change", () => { row.cur = cur.value; commit(); });
      return el("tr", { className: "k-" + row.kind },
        el("td", {}, date), el("td", {}, desc), el("td", {}, kind), el("td", {}, cat),
        el("td", { className: "num" }, amount), el("td", {}, cur), el("td", {}, xBtn("Apagar lançamento", () => { tx = tx.filter((r) => r !== row); commit(); })));
    })
  );
  if (!rows.length) $("ledger-body").append(el("tr", {}, el("td", { colSpan: 7, className: "empty", textContent: "Nenhum lançamento neste mês." })));
  const form = $("ledger-form");
  if (!form.date.value || form.dataset.month !== monthKey()) {
    form.date.value = entryDate();
    form.cur.value = fin.base;
    form.dataset.month = monthKey();
  }
  fillSelect(form.cat, form.kind.value, form.cat.value);
}

const ledgerForm = $("ledger-form");
ledgerForm.kind.addEventListener("change", () => fillSelect(ledgerForm.cat, ledgerForm.kind.value));
ledgerForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  tx.push({ id: uid(), date: f.date.value, desc: f.desc.value.trim(), kind: f.kind.value, cat: f.cat.value, amount: parseFloat(f.amount.value) || 0, cur: f.cur.value });
  saveFinance();
  f.desc.value = "";
  f.amount.value = "";
  f.desc.focus();
  renderFinance();
});

$("fin-prev").addEventListener("click", () => { fin.offset--; renderFinance(); });
$("fin-next").addEventListener("click", () => { fin.offset++; renderFinance(); });
document.querySelectorAll("[data-base]").forEach((b) =>
  b.addEventListener("click", () => { fin.base = b.dataset.base; store.set("fin-base", fin.base); ledgerForm.cur.value = fin.base; renderFinance(); })
);
document.querySelectorAll("[data-view]").forEach((b) =>
  b.addEventListener("click", () => { fin.view = b.dataset.view; store.set("fin-view", fin.view); renderFinance(); })
);
document.querySelectorAll("[data-ledger-filter]").forEach((b) =>
  b.addEventListener("click", () => { fin.filter = b.dataset.ledgerFilter; renderFinance(); })
);

/* ======================================================================
   BEM-ESTAR
   ====================================================================== */

const DEFAULT_HABITS = [
  { name: "alimentação saudável", sticker: "🥗" },
  { name: "água", sticker: "💧" },
  { name: "treino", sticker: "🏋️" },
  { name: "cardio", sticker: "🏃‍♀️" },
  { name: "alongar", sticker: "🧘‍♀️" },
  { name: "leitura", sticker: "📖" },
  { name: "meditação", sticker: "🕯️" },
  { name: "news", sticker: "📰" },
];
let habitList = store.get("habit-list", DEFAULT_HABITS);
// Registro por dia: { "YYYY-MM-DD": { "água": "💧", ... } }; qualquer valor preenchido conta como feito.
const habitData = store.get("habits", {});
const well = { offset: 0 };
const isDone = (day, name) => !!habitData[day]?.[name];
function toggleHabit(day, h) {
  habitData[day] = { ...habitData[day] };
  if (habitData[day][h.name]) delete habitData[day][h.name];
  else habitData[day][h.name] = h.sticker || true;
  if (!Object.keys(habitData[day]).length) delete habitData[day];
  store.set("habits", habitData);
  renderWellness();
}
// Dias seguidos com o hábito feito, contando de hoje (ou de ontem, se hoje ainda não foi marcado).
function streak(name) {
  let d = today();
  if (!isDone(d, name)) d = shiftDay(d, -1);
  let n = 0;
  while (isDone(d, name)) { n++; d = shiftDay(d, -1); }
  return n;
}
const rateOver = (name, days) => [...Array(days)].filter((_, i) => isDone(shiftDay(today(), -i), name)).length / days;
const dayRate = (day) => (habitList.length ? habitList.filter((h) => isDone(day, h.name)).length / habitList.length : 0);

function renderHabits() {
  const start = weekStart(well.offset);
  const days = weekDays(start);
  const t = today();
  $("habits-week").textContent = weekLabel(well.offset, start);
  $("habits-head").replaceChildren(
    el("th", { textContent: "Hábito" }),
    ...days.map((d) => el("th", { className: "day" + (iso(d) === t ? " today" : "") },
      el("span", { textContent: d.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "").slice(0, 3) }), el("small", { textContent: d.getDate() }))),
    el("th", { className: "num", textContent: "Semana" }),
    el("th", { className: "num", textContent: "30 dias" }),
    el("th", { className: "num", textContent: "Sequência" }),
    el("th", {})
  );
  $("habits-body").replaceChildren(
    ...habitList.map((h, hi) => {
      let count = 0;
      const cells = days.map((d) => {
        const k = iso(d);
        const done = isDone(k, h.name);
        if (done) count++;
        const btn = el("button", { type: "button", className: "tick" + (done ? " on" : ""), ariaPressed: String(done), ariaLabel: `${h.name}, ${fmtDate(d)}`, textContent: done ? "✓" : "" });
        btn.disabled = k > t;
        btn.addEventListener("click", () => toggleHabit(k, h));
        return el("td", { className: "day" + (k === t ? " today" : "") }, btn);
      });
      const r30 = rateOver(h.name, 30);
      const st = streak(h.name);
      const del = xBtn(`Remover hábito ${h.name}`, () => {
        if (!confirm(`Tirar "${h.name}" da lista? O histórico fica salvo.`)) return;
        habitList = habitList.filter((_, i) => i !== hi);
        store.set("habit-list", habitList);
        renderWellness();
      });
      return el("tr", {},
        el("th", { scope: "row" }, (() => {
          const b = el("button", { type: "button", className: "emoji-btn", textContent: habitIcon(h), ariaLabel: `Trocar ícone de ${h.name}`, title: "Trocar ícone" });
          b.addEventListener("click", () => openEmojiPicker(b, (e) => { h.sticker = e; store.set("habit-list", habitList); renderWellness(); }));
          return b;
        })(), h.name.charAt(0).toUpperCase() + h.name.slice(1)),
        ...cells,
        el("td", { className: "num", textContent: `${count}/7` }),
        el("td", { className: "num" }, el("div", { className: "progress thin" }, el("span", { style: `width:${r30 * 100}%` })), el("small", { textContent: pct(r30) })),
        el("td", { className: "num", textContent: st ? `${st} ${st === 1 ? "dia" : "dias"}` : "—" }),
        el("td", {}, del));
    })
  );
}
$("habits-prev").addEventListener("click", () => { well.offset--; renderHabits(); });
$("habits-next").addEventListener("click", () => { well.offset++; renderHabits(); });
// Seletor de emoji: uma grade com ícones de hábito, ou qualquer emoji digitado/colado.
const HABIT_EMOJIS = ["💧", "🥗", "🍎", "☕", "🏋️", "🏃‍♀️", "🚶‍♀️", "🚴‍♀️", "🏊‍♀️", "🧘‍♀️", "😴", "🛏️", "📖", "📚", "📰", "✍️", "🧠", "🕯️", "🙏", "🎧", "🎨", "🎹", "💻", "🗣️", "💊", "🦷", "🧴", "🧹", "🌞", "📵", "🚭", "💰"];
const habitIcon = (h) => (h.sticker && h.sticker !== "✓" && h.sticker !== true ? h.sticker : "▫️");
// Primeiro "caractere visível" do texto, sem quebrar emojis compostos (ex.: 🧘‍♀️).
const firstGrapheme = (text) => {
  const t = (text || "").trim();
  if (!t) return "";
  if (window.Intl && Intl.Segmenter) return [...new Intl.Segmenter("pt", { granularity: "grapheme" }).segment(t)][0].segment;
  return Array.from(t)[0];
};
let pickerEl = null;
function closeEmojiPicker() {
  pickerEl?.remove();
  pickerEl = null;
  document.removeEventListener("pointerdown", outsidePicker, true);
}
function outsidePicker(e) {
  if (pickerEl && !pickerEl.contains(e.target) && !e.target.closest(".emoji-btn")) closeEmojiPicker();
}
function openEmojiPicker(anchor, onPick) {
  const wasOpen = pickerEl && pickerEl.dataset.for === anchor.ariaLabel;
  closeEmojiPicker();
  if (wasOpen) return;
  const pick = (e) => { if (e) onPick(e); closeEmojiPicker(); };
  const own = el("input", { type: "text", placeholder: "ou cole outro emoji", ariaLabel: "Outro emoji" });
  own.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); pick(firstGrapheme(own.value)); } if (e.key === "Escape") closeEmojiPicker(); });
  pickerEl = el("div", { className: "emoji-picker", role: "dialog", ariaLabel: "Escolher ícone" },
    el("div", { className: "emoji-grid" }, ...HABIT_EMOJIS.map((e) => {
      const b = el("button", { type: "button", textContent: e, ariaLabel: e });
      b.addEventListener("click", () => pick(e));
      return b;
    })),
    el("div", { className: "emoji-own" }, own, (() => { const b = el("button", { type: "button", className: "btn", textContent: "Usar" }); b.addEventListener("click", () => pick(firstGrapheme(own.value))); return b; })()));
  pickerEl.dataset.for = anchor.ariaLabel;
  document.body.append(pickerEl);
  const r = anchor.getBoundingClientRect();
  const left = Math.min(r.left + window.scrollX, window.scrollX + document.documentElement.clientWidth - pickerEl.offsetWidth - 8);
  pickerEl.style.left = Math.max(8, left) + "px";
  pickerEl.style.top = r.bottom + window.scrollY + 6 + "px";
  setTimeout(() => document.addEventListener("pointerdown", outsidePicker, true));
}
function newHabitEmoji(e) {
  $("habit-add").sticker.value = e;
  $("habit-emoji").textContent = e;
}
$("habit-emoji").addEventListener("click", () => openEmojiPicker($("habit-emoji"), newHabitEmoji));
newHabitEmoji("📌");

$("habit-add").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  const name = f.name.value.trim();
  if (!name || habitList.some((h) => h.name === name)) return;
  habitList.push({ name, sticker: f.sticker.value || "▫️" });
  newHabitEmoji("📌");
  store.set("habit-list", habitList);
  f.reset();
  renderWellness();
});

function renderHeatmap() {
  const start = weekStart(-11);
  const t = today();
  const cols = [...Array(12)].map((_, w) => weekDays(new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7)));
  $("heatmap").replaceChildren(
    el("div", { className: "hm-labels" }, ...["seg", "", "qua", "", "sex", "", "dom"].map((l) => el("span", { textContent: l }))),
    ...cols.map((week) => el("div", { className: "hm-col" },
      ...week.map((d) => {
        const k = iso(d);
        const r = k > t ? -1 : dayRate(k);
        const lvl = r < 0 ? "future" : r === 0 ? "l0" : r < 0.34 ? "l1" : r < 0.67 ? "l2" : r < 1 ? "l3" : "l4";
        return el("span", { className: "hm " + lvl, title: `${fmtDate(d)}: ${r < 0 ? "—" : pct(r)}` });
      })))
  );
}

/* ---------- alimentação ---------- */

const MEALS = [
  { key: "cafe", label: "Café da manhã", icon: "☕" },
  { key: "almoco", label: "Almoço", icon: "🥗" },
  { key: "lanche", label: "Lanche", icon: "🍎" },
  { key: "janta", label: "Jantar", icon: "🍲" },
];
const food = { data: store.get("food", {}), day: today() };
let kcalGoal = store.get("kcal-goal", 2000);
const kcal = (n) => `${Math.round(n).toLocaleString("pt-BR")} kcal`;
const mealSum = (day, meal) => (food.data[day]?.[meal] || []).reduce((a, i) => a + (Number(i.kcal) || 0), 0);
const daySum = (day) => MEALS.reduce((a, m) => a + mealSum(day, m.key), 0);
function saveFood(day, meal, items) {
  food.data[day] = { ...food.data[day], [meal]: items };
  if (!items.length) delete food.data[day][meal];
  if (!Object.keys(food.data[day]).length) delete food.data[day];
  store.set("food", food.data);
  renderWellness();
}

function renderFood() {
  const day = food.day;
  const off = daysUntil(parseIso(day));
  $("food-day").textContent = off === 0 ? "hoje" : off === -1 ? "ontem" : off === 1 ? "amanhã" : fmtDate(parseIso(day));
  $("kcal-goal").value = kcalGoal || "";
  const total = daySum(day);
  const ratio = kcalGoal ? total / kcalGoal : 0;
  const bar = $("food-progress");
  bar.style.width = Math.min(100, ratio * 100) + "%";
  bar.parentElement.className = "progress big " + (ratio > 1.1 ? "bad" : ratio >= 0.85 ? "good" : "");
  $("food-total").textContent = kcalGoal
    ? `${kcal(total)} de ${kcal(kcalGoal)} · ${total <= kcalGoal ? `faltam ${kcal(kcalGoal - total)}` : `passou ${kcal(total - kcalGoal)}`}`
    : kcal(total);

  $("food-board").replaceChildren(
    ...MEALS.map((m) => {
      const items = food.data[day]?.[m.key] || [];
      const form = el("form", { className: "row-form tight" },
        el("input", { name: "what", type: "text", placeholder: "O que foi?", required: true, ariaLabel: `O que comeu no ${m.label}` }),
        el("input", { name: "kcal", type: "number", min: "0", step: "1", placeholder: "kcal", required: true, ariaLabel: "Calorias", className: "num-input" }),
        el("button", { type: "submit", className: "btn", textContent: "+", ariaLabel: `Adicionar ao ${m.label}` }));
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const what = form.what.value.trim();
        const n = Number(form.kcal.value);
        if (!what || !(n >= 0)) return;
        saveFood(day, m.key, [...items, { id: uid(), what, kcal: n }]);
        document.querySelector(`.meal-${m.key} input[name=what]`)?.focus();
      });
      return el("div", { className: "meal meal-" + m.key },
        el("div", { className: "meal-head" }, el("span", {}, el("span", { className: "ico", textContent: m.icon, ariaHidden: "true" }), m.label), el("strong", { textContent: kcal(mealSum(day, m.key)) })),
        el("ul", { className: "mini-list" }, ...(items.length
          ? items.map((it) => el("li", {}, el("span", { textContent: it.what }), el("span", { className: "muted", textContent: Math.round(it.kcal) }),
              xBtn(`Apagar ${it.what}`, () => saveFood(day, m.key, items.filter((i) => i.id !== it.id)))))
          : [el("li", { className: "empty", textContent: "Sem registros" })])),
        form);
    })
  );

  const monday = weekStart(0, parseIso(day));
  const days = weekDays(monday).map(iso);
  const sums = days.map(daySum);
  const logged = sums.filter((s) => s > 0);
  const sum = logged.reduce((a, s) => a + s, 0);
  $("food-week-title").textContent = `Semana de ${monday.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "")}` +
    (logged.length ? ` · média ${kcal(sum / logged.length)}/dia em ${logged.length} dia${logged.length === 1 ? "" : "s"} registrado${logged.length === 1 ? "" : "s"}` : " · nada registrado");
  drawBars($("food-week-days"), days.map((k, i) => ({
    key: k, value: sums[i], selected: k === day, label: parseIso(k).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "").slice(0, 3),
    text: sums[i] ? Math.round(sums[i]).toLocaleString("pt-BR") : "", tone: kcalGoal && sums[i] > kcalGoal * 1.1 ? "over" : "",
    onClick: () => { food.day = k; renderFood(); },
  })), { goal: kcalGoal, min: kcalGoal || 1 });
}
$("food-prev").addEventListener("click", () => { food.day = shiftDay(food.day, -1); renderFood(); });
$("food-next").addEventListener("click", () => { food.day = shiftDay(food.day, 1); renderFood(); });
$("kcal-goal").addEventListener("change", (e) => { kcalGoal = parseInt(e.target.value, 10) || 0; store.set("kcal-goal", kcalGoal); renderWellness(); });

function wellStats() {
  const days = weekDays(weekStart(0)).map(iso).filter((k) => k <= today());
  const possible = days.length * habitList.length;
  const done = days.reduce((a, k) => a + habitList.filter((h) => isDone(k, h.name)).length, 0);
  const best = habitList.map((h) => ({ h, s: streak(h.name) })).sort((a, b) => b.s - a.s)[0];
  const last7 = [...Array(7)].map((_, i) => daySum(shiftDay(today(), -i))).filter((v) => v > 0);
  const avgKcal = last7.length ? last7.reduce((a, b) => a + b, 0) / last7.length : 0;
  const r30 = [...Array(30)].reduce((a, _, i) => a + dayRate(shiftDay(today(), -i)), 0) / 30;
  return { weekRate: possible ? done / possible : NaN, best, avgKcal, logged: last7.length, r30, todayKcal: daySum(today()) };
}

function renderWellness() {
  const s = wellStats();
  $("well-kpis").replaceChildren(
    kpi("Hábitos esta semana", pct(s.weekRate), "dos dias decorridos da semana", !isFinite(s.weekRate) ? "" : s.weekRate >= 0.7 ? "good" : s.weekRate >= 0.4 ? "warn" : "bad"),
    kpi("Consistência 30 dias", pct(s.r30), "média diária de hábitos feitos"),
    kpi("Maior sequência", s.best && s.best.s ? `${s.best.s} dias` : "—", s.best && s.best.s ? s.best.h.name : "sem sequência ativa"),
    kpi("Calorias hoje", kcal(s.todayKcal), kcalGoal ? `meta ${kcal(kcalGoal)}` : "sem meta"),
    kpi("Média 7 dias", s.avgKcal ? kcal(s.avgKcal) : "—", `${s.logged}/7 dias registrados`, s.logged >= 5 ? "good" : s.logged >= 3 ? "warn" : ""),
  );
  $("note-bem-estar").textContent = s.best && s.best.s ? `→ ${s.best.h.name}: ${s.best.s} ${s.best.s === 1 ? "dia" : "dias"} seguidos` : "→ comece uma sequência hoje";
  renderHabits();
  renderHeatmap();
  renderFood();
  renderHome();
}

/* ---------- barras simples (horas, calorias) ---------- */

function drawBars(box, items, { goal = 0, min = 1 } = {}) {
  const max = Math.max(min, goal, ...items.map((i) => i.value)) * 1.08;
  box.replaceChildren(
    ...items.map((it) => {
      const b = el("button", { type: "button", className: "bar-col" + (it.selected ? " selected" : "") + (it.key === today() ? " today" : "") + (it.tone ? " " + it.tone : ""), ariaLabel: `${it.label}: ${it.text || "0"}` },
        el("span", { className: "bar-val", textContent: it.text }),
        el("span", { className: "bar-track" },
          goal ? el("i", { className: "goal-line", style: `bottom:${(goal / max) * 100}%` }) : null,
          el("span", { className: "bar-fill", style: `height:${(it.value / max) * 100}%` })),
        el("span", { className: "bar-lab", textContent: it.label }));
      b.addEventListener("click", it.onClick);
      return b;
    })
  );
}

/* ======================================================================
   VISÃO GERAL
   ====================================================================== */

let reminders = store.get("notes:reminders", []);
const saveReminders = () => store.set("notes:reminders", reminders);
$("reminder-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  reminders.push({ id: uid(), text: f.text.value.trim(), date: f.date.value });
  saveReminders();
  f.reset();
  f.text.focus();
  renderHome();
});

function renderHome() {
  if (!$("home-kpis")) return;
  const w = workStats();
  const ws = wellStats();
  const m = monthTotals(monthKey(0));
  const net = m.net;
  const rateSave = m.income > 0 ? (m.income - m.out) / m.income : NaN;
  const pays = PAYDAYS.map((p) => ({ p, d: nextPayday(p) })).sort((a, b) => a.d - b.d)[0];
  const show0 = (usd) => (usd < 0 ? "−" : "") + money(Math.abs(fin.base === "BRL" ? usd * rate() : usd), fin.base);

  $("visao-sub").textContent = `Resumo de ${monthLabel(monthKey(0))}: trabalho, dinheiro e bem-estar num lugar só.`;
  const link = (href, node) => { const a = el("a", { href, className: "kpi-link" }); a.append(node); return a; };
  $("home-kpis").replaceChildren(
    link("#trabalho", kpi("Tarefas abertas", w.open.length, w.late.length ? `${w.late.length} atrasada${w.late.length === 1 ? "" : "s"}` : "nenhuma atrasada", w.late.length ? "bad" : "good")),
    link("#financas", kpi("Saldo do mês", show0(net), `poupança ${pct(rateSave)}`, net >= 0 ? "good" : "bad")),
    link("#financas", kpi("Próximo recebimento", pays ? shortDate(iso(pays.d)) : "—", pays ? `${pays.p.label} · ${whenText(daysUntil(pays.d))}` : "")),
    link("#bem-estar", kpi("Hábitos na semana", pct(ws.weekRate), `consistência 30d ${pct(ws.r30)}`, !isFinite(ws.weekRate) ? "" : ws.weekRate >= 0.7 ? "good" : ws.weekRate >= 0.4 ? "warn" : "bad")),
    link("#bem-estar", kpi("Calorias hoje", kcal(ws.todayKcal), kcalGoal ? `meta ${kcal(kcalGoal)}` : "")),
  );

  // Agenda unificada: o que vence nos próximos 14 dias (e o que já passou e ficou pendente).
  const t = today(), limit = shiftDay(t, 14);
  const items = [];
  tasks.filter((x) => x.status !== "done" && x.due && x.due <= limit).forEach((x) => items.push({ id: "task-" + x.id, date: x.due, area: "Trabalho", key: "work", text: x.text, href: "#trabalho", done: () => { x.status = "done"; saveTasks(); renderWork(); } }));
  deadlines.filter((x) => !x.done && x.date && x.date >= shiftDay(t, -3) && x.date <= limit).forEach((x) => items.push({ date: x.date, area: "Prazo", key: "deadline", text: x.text, href: "#trabalho", done: () => { x.done = true; saveDeadlines(); renderWork(); } }));
  reminders.filter((x) => !x.done && (!x.date || x.date <= limit)).forEach((x) => items.push({ date: x.date || "", area: "Lembrete", key: "reminder", text: x.text, item: x }));
  const month = t.slice(0, 7);
  bills.filter((b) => b.day && !tx.some((x) => x.bill === b.id && x.date.startsWith(month))).forEach((b) => {
    const date = `${month}-${pad(b.day)}`;
    if (date <= limit) items.push({ id: `bill-${b.id}-${month}`, date, area: "Conta", key: "bill", text: `${b.name}${b.amount ? " · " + money(b.amount, b.cur || "USD") : ""}`, href: "#financas" });
  });
  accounts.filter((a) => a.liquidity === "vencimento" && a.maturity && a.maturity >= t && a.maturity <= limit)
    .forEach((a) => items.push({ id: `mat-${a.id}-${a.maturity}`, date: a.maturity, area: "Vencimento", key: "deadline", text: `${a.name} vence`, href: "#financas" }));
  PAYDAYS.forEach((p) => { const d = iso(nextPayday(p)); if (d <= limit) items.push({ id: `pay-${p.id}-${d}`, date: d, area: "Recebimento", key: "pay", text: p.label, href: "#financas" }); });
  // Itens automáticos (contas, recebimentos…) podem ser marcados como vistos.
  const seen = store.get("agenda-seen", {});
  const visible = items.filter((it) => !it.id || !seen[it.id]);
  visible.sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
  $("home-agenda").replaceChildren(
    ...visible.map((it) => {
      const d = it.date ? daysUntil(parseIso(it.date)) : null;
      const cb = el("input", { type: "checkbox", ariaLabel: `Marcar "${it.text}" como resolvido`, title: "Resolvido" });
      cb.addEventListener("change", () => {
        if (it.item) { it.item.done = true; saveReminders(); }
        else if (it.done) it.done();
        if (it.id) { seen[it.id] = true; store.set("agenda-seen", seen); }
        renderHome();
      });
      let text;
      if (it.item) {
        text = el("input", { className: "plain ag-text", value: it.text, ariaLabel: "Texto do lembrete" });
        text.addEventListener("change", () => { it.item.text = text.value.trim() || it.item.text; saveReminders(); });
      } else text = el("span", { className: "ag-text", textContent: it.text });
      let when;
      if (it.item) {
        const date = el("input", { type: "date", className: "mini-date", value: it.item.date || "", ariaLabel: "Data do lembrete" });
        date.addEventListener("change", () => { it.item.date = date.value; saveReminders(); renderHome(); });
        when = el("span", { className: "ag-area" }, date, xBtn("Apagar lembrete", () => { reminders.splice(reminders.indexOf(it.item), 1); saveReminders(); renderHome(); }));
      } else when = el("a", { href: it.href, className: "ag-area ag-go", textContent: it.area + " →" });
      return el("li", { className: d == null ? "" : d < 0 ? "late" : d === 0 ? "now" : "" },
        el("span", { className: "ag-date" }, el("strong", { textContent: it.date ? shortDate(it.date) : "sem data" }), el("small", { textContent: d == null ? "" : whenText(d) })),
        cb, text, when);
    })
  );
  if (!visible.length) $("home-agenda").append(el("li", { className: "empty", textContent: "Nada pendente. Escreva um lembrete acima." }));

  $("home-habits").replaceChildren(
    ...habitList.map((h) => {
      const cb = el("input", { type: "checkbox", checked: isDone(t, h.name) });
      cb.addEventListener("change", () => toggleHabit(t, h));
      return el("li", {}, el("label", { className: "check" }, cb, el("span", { className: "ico", textContent: habitIcon(h), ariaHidden: "true" }), h.name.charAt(0).toUpperCase() + h.name.slice(1)));
    })
  );

  const doneToday = habitList.filter((h) => isDone(t, h.name)).length;
  const dueSoon = visible.filter((it) => it.date && daysUntil(parseIso(it.date)) <= 0).length;
  $("note-visao").textContent = `→ hoje: ${dueSoon} ${dueSoon === 1 ? "item vencendo" : "itens vencendo"} · ${doneToday}/${habitList.length} hábitos`;
}

/* ======================================================================
   NAVEGAÇÃO
   ====================================================================== */

// Endereços antigos (#finance, #wellness, #enpower) continuam funcionando.
const ALIASES = { home: "visao", finance: "financas", wellness: "bem-estar", enpower: "trabalho" };
function route() {
  let page = location.hash.slice(1) || "visao";
  page = ALIASES[page] || page;
  if (!document.querySelector(`.page[data-page="${page}"]`)) page = "visao";
  document.querySelectorAll(".page").forEach((p) => (p.hidden = p.dataset.page !== page));
  document.querySelectorAll(".nav a").forEach((a) => a.toggleAttribute("aria-current", a.dataset.page === page));
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);

renderHeader();
renderWork();
renderWellness();
renderFinance();
route();
loadFx();
