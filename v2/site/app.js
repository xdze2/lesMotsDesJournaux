// Les mots des journaux: a scrollable wall of words, one column per period, from 10 years to 1 day.
import { baseline, fontOf, setColumn } from "./layout.js";
const $ = s => document.querySelector(s);
const SHARDS = 512;                    // must match export.py
const LEVELS = ["decade", "five", "year", "quarter", "month", "week", "day"];
const COL = innerWidth < 500 ? 250 : 300;
const wall = $("#wall"), track = $("#track"), tip = $("#tip"), timeline = $("#timeline");

const cache = new Map();
const load = path => {
  if (!cache.has(path)) cache.set(path, fetch(`data/${path}.json`).then(r => {
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return r.json();
  }).catch(e => { cache.delete(path); throw e; }));
  return cache.get(path);
};
const [index, months] = await Promise.all([load("index"), load("months"),
  ...[500, 600, 700].map(w => document.fonts.load(fontOf(w, 40), "aéœ").catch(() => {}))]);   // words are measured before drawing

const state = { level: "month", first: 0, words: [] };   // words: [{w, slot, rate}]
const columns = new Map();                               // rendered columns, by position

// ---------- dates ----------
const FIRST_YEAR = 1945, LAST_YEAR = 2022;
const utc = key => new Date((key + "-01-01").slice(0, 10) + "T00:00Z");
const fmt = (key, o) => new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", ...o }).format(utc(key));
const years = (key, n) => `${Math.max(FIRST_YEAR, +key)}–${Math.min(LAST_YEAR, +key + n - 1)}`;
const label = key => ({
  decade: () => years(key, 10),
  five: () => years(key, 5),
  quarter: () => `${fmt(key, { month: "long" })}–${fmt(`${key.slice(0, 5)}${String(+key.slice(5) + 2).padStart(2, "0")}`, { month: "long", year: "numeric" })}`,
  year: () => key,
  month: () => fmt(key, { month: "long", year: "numeric" }),
  week: () => "Semaine du " + fmt(key, { day: "numeric", month: "long", year: "numeric" }),
  day: () => fmt(key, { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
})[state.level]();
const toYear = key => { const d = utc(key); return d.getUTCFullYear() + (d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 31557600000; };
const SPAN = { decade: 10, five: 5, year: 1, quarter: 1 / 4, month: 1 / 12, week: 7 / 365.25, day: 1 / 365.25 };
// last column starting at or before a date key
function locate(level, date) {
  const keys = index[level];
  let lo = 0, hi = keys.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; keys[m] <= date ? lo = m : hi = m - 1; }
  return lo;
}

// ---------- wall ----------
const wordsOf = async (level, key) =>
  (await load(level === "week" || level === "day" ? `${level}/${key.slice(0, 4)}` : level))[key];

async function drawColumn(i) {
  const level = state.level, key = index[level][i];
  const col = document.createElement("section");
  col.className = "col";
  col.style.cssText = `left:${i * COL}px;width:${COL}px`;
  const h2 = document.createElement("h2");
  if (level === "day") {                 // no further zoom: an icon opens that day in the archive of Le Monde
    const a = document.createElement("a");
    a.title = "Voir ce jour dans les archives du Monde (nouvel onglet)";
    a.setAttribute("aria-label", `${label(key)} dans les archives du Monde (nouvel onglet)`);
    a.href = `https://www.lemonde.fr/archives-du-monde/${key.split("-").reverse().join("-")}/`;
    a.target = "_blank";
    a.rel = "noopener";
    h2.append(label(key), a);
  } else {
    const b = document.createElement("button");
    b.textContent = label(key);
    b.title = "Zoomer";
    b.onclick = () => setLevel(LEVELS[LEVELS.indexOf(level) + 1], key);
    h2.append(b);
  }
  const box = document.createElement("div");
  box.className = "words";
  col.append(h2, box);
  columns.set(i, col);
  track.append(col);
  const words = await wordsOf(level, key);
  if (!col.isConnected) return;
  for (const { d, size, tone, x, y } of setColumn(words, COL - 28, wall.clientHeight - 56)) {
    const b = document.createElement("button");
    b.textContent = b.dataset.w = d.text;
    b.style.cssText = `font:${fontOf(d.weight, size.toFixed(2))};line-height:1;left:${x.toFixed(1)}px;top:${(y - size * baseline()).toFixed(1)}px;--t:${Math.round(100 * tone)}%`;
    const hint = e => showTip(e, [[null, `${d.n} fois`, `×${String(d.ratio).replace(".", ",")} par rapport à d’habitude`]], null,
      state.words.some(s => s.w === d.text) ? "remove" : "add");
    b.onclick = async e => {
      await toggleWord(d.text);
      if (b.isConnected && b.matches(":hover")) hint(e);      // the click now does the opposite
    };
    b.onpointermove = hint;
    b.onpointerleave = hideTip;
    box.append(b);
  }
  highlight(col);
}

function refresh() {
  const n = index[state.level].length;
  const a = Math.max(0, Math.floor(wall.scrollLeft / COL) - 2);
  const b = Math.min(n - 1, Math.ceil((wall.scrollLeft + wall.clientWidth) / COL) + 2);
  for (const [i, el] of columns) if (i < a || i > b) { el.remove(); columns.delete(i); }
  for (let i = a; i <= b; i++) if (!columns.has(i)) drawColumn(i).catch(console.error);
  state.first = Math.min(n - 1, Math.max(0, Math.round(wall.scrollLeft / COL)));
  const p = position();
  $("#cursor").style.left = `${100 * (p.from - FIRST_YEAR) / (LAST_YEAR + 1 - FIRST_YEAR)}%`;
  $("#cursor").style.width = `${100 * (p.to - p.from) / (LAST_YEAR + 1 - FIRST_YEAR)}%`;
  $("#cursor").classList.toggle("thin", (p.to - p.from) / (LAST_YEAR + 1 - FIRST_YEAR) * timeline.clientWidth < 12);
  drawNow();
  clearTimeout(refresh.t);
  refresh.t = setTimeout(saveUrl, 300);
}
const position = () => {
  const keys = index[state.level];
  const last = Math.min(keys.length - 1, state.first + Math.max(0, Math.floor(wall.clientWidth / COL) - 1));
  return { from: Math.max(FIRST_YEAR, toYear(keys[state.first])), to: Math.min(LAST_YEAR + 1, toYear(keys[last]) + SPAN[state.level]) };
};
function redraw() { hideTip(); for (const el of columns.values()) el.remove(); columns.clear(); refresh(); }
// The date asked for, and where the wall stopped. A level with few columns cannot always scroll to it,
// so as long as the wall has not moved, the next zoom starts from this date and not from the first column.
let asked = null;
function goTo(date) {
  wall.scrollLeft = locate(state.level, date) * COL;
  asked = { date, left: wall.scrollLeft };
  refresh();
}
function setLevel(level, date) {
  date ??= asked?.left === wall.scrollLeft ? asked.date : index[state.level][state.first];
  state.level = level;
  document.querySelectorAll(".zoom button").forEach(b => b.setAttribute("aria-pressed", b.dataset.level === level));
  track.style.width = `${index[level].length * COL}px`;
  for (const el of columns.values()) el.remove();
  columns.clear();
  // zooming in on a period: start at its first column, not at the one before it
  let i = locate(level, date);
  if (index[level][i] < date && i + 1 < index[level].length && index[level][i + 1].startsWith(date)) i++;
  wall.scrollLeft = i * COL;
  asked = { date, left: wall.scrollLeft };
  refresh();
}
const keyOf = year => {
  const y = Math.min(LAST_YEAR + .999, Math.max(FIRST_YEAR, year));
  return new Date(Date.UTC(Math.floor(y), 0, 1) + (y % 1) * 31557600000).toISOString().slice(0, 10);
};

// ---------- selected words ----------
const STEP = 3;                         // months per point of the curves: 1, 3 or 12
const shard = w => { let h = 0; for (const c of w) h = (Math.imul(h, 31) + c.codePointAt(0)) >>> 0; return h % SHARDS; };
async function rateOf(w) {
  const flat = (await load(`curve/${shard(w)}`))[w];
  if (!flat) return null;
  const n = new Array(months.total.length).fill(0);
  for (let i = 0, m = 0; i < flat.length; i += 2) n[m += flat[i]] = flat[i + 1];
  // per million words, every `step` months; r is null when nothing was printed
  const by = step => {
    const out = [];
    for (let a = 1; a <= (LAST_YEAR + 1 - FIRST_YEAR) * 12; a += step) {      // month 0 is December 1944
      let sum = 0, tot = 0;
      for (let m = a; m < a + step; m++) { sum += n[m] || 0; tot += months.total[m] || 0; }
      out.push({ y: FIRST_YEAR + (a - 1) / 12, n: sum, r: tot ? 1e6 * sum / tot : null });
    }
    return out;
  };
  return { curve: by(STEP), yearly: by(12) };
}
async function toggleWord(w) {
  if (state.words.some(d => d.w === w)) state.words = state.words.filter(d => d.w !== w);
  else {
    let rate = await rateOf(w);
    if (!rate) {                                         // links made before words had capitals
      w = (await load("words")).find(x => x.toLowerCase() === w.toLowerCase());
      rate = w && await rateOf(w);
      if (!rate) return false;
    }
    if (state.words.length === 3) state.words.shift();
    const slot = [0, 1, 2].find(s => !state.words.some(d => d.slot === s));
    state.words.push({ w, slot, rate });
  }
  drawPanel();
  saveUrl();
  return true;
}
function highlight(root) {
  for (const b of root.querySelectorAll(".words button")) {
    const hit = state.words.find(d => d.w === b.dataset.w);
    b.classList.toggle("on", !!hit);
    if (hit) b.style.setProperty("--c", `var(--s${hit.slot})`);
  }
}
const nf = new Intl.NumberFormat("fr-FR", { maximumSignificantDigits: 3 });

let chart = null;
function drawPanel() {
  const before = wall.clientHeight;
  $("#panel").hidden = !state.words.length;
  $("#chips").replaceChildren(...state.words.map(d => {
    const li = document.createElement("li"), i = document.createElement("i"), b = document.createElement("button"), x = document.createElement("span");
    i.style.background = `var(--s${d.slot})`;
    x.textContent = "✕";
    b.title = "Retirer";
    b.setAttribute("aria-label", `Retirer ${d.w}`);
    b.onclick = () => toggleWord(d.w);
    b.append(i, d.w, x);
    li.append(b);
    return li;
  }));
  if (state.words.length) { drawChart(); drawTable(); }
  if (wall.clientHeight !== before) redraw(); else highlight(track);
}
const NS = "http://www.w3.org/2000/svg";
const svgEl = (name, attrs, text) => {
  const el = document.createElementNS(NS, name);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  if (text != null) el.textContent = text;
  return el;
};
function drawChart() {
  const W = $("#chart").clientWidth, H = 150, L = 44, R = 10, T = 18, B = 20;
  const top = Math.max(...state.words.flatMap(d => d.rate.curve.map(p => p.r))) || 1;
  const x = y => L + (y - FIRST_YEAR) / (LAST_YEAR + 1 - FIRST_YEAR) * (W - L - R);
  const v = r => H - B - r / top * (H - T - B);
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img",
    "aria-label": `Fréquence de ${state.words.map(d => d.w).join(", ")}` });
  for (const g of [0, top / 2, top]) {
    svg.append(svgEl("line", { class: "grid", x1: L, x2: W - R, y1: v(g), y2: v(g) }),
      svgEl("text", { x: L - 6, y: v(g) + 4, "text-anchor": "end" }, nf.format(g)));
  }
  svg.append(svgEl("text", { x: L, y: 10 }, `occurrences par million de mots, ${{ 1: "par mois", 3: "par trimestre", 12: "par an" }[STEP]}`));
  for (let y = 1950; y <= 2020; y += 10) svg.append(svgEl("text", { x: x(y + .5), y: H - 5, "text-anchor": "middle" }, y));
  const now = svgEl("rect", { class: "now", y: T, height: H - T - B });
  svg.append(now);
  for (const d of state.words) svg.append(svgEl("path", { style: `stroke:var(--s${d.slot})`,
    d: d.rate.curve.map((p, i, all) => p.r == null ? "" :
      `${all[i - 1]?.r == null ? "M" : "L"}${x(p.y + STEP / 24).toFixed(1)},${v(p.r).toFixed(1)}`).join("") }));
  const cross = svgEl("line", { class: "cross", y1: T, y2: H - B, visibility: "hidden" });
  svg.append(cross);
  const yearAt = e => FIRST_YEAR + (e.clientX - svg.getBoundingClientRect().left - L) / (W - L - R) * (LAST_YEAR + 1 - FIRST_YEAR);
  const pointAt = e => Math.min(state.words[0].rate.curve.length - 1, Math.max(0, Math.floor((yearAt(e) - FIRST_YEAR) * 12 / STEP)));
  const monthKey = i => `${FIRST_YEAR + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, "0")}`;
  svg.onpointermove = e => {
    const i = pointAt(e), at = x(FIRST_YEAR + (i + .5) * STEP / 12), a = monthKey(i * STEP), b = monthKey((i + 1) * STEP - 1);
    cross.setAttribute("x1", at); cross.setAttribute("x2", at); cross.setAttribute("visibility", "visible");
    const end = fmt(b, { month: "long", year: "numeric" });
    showTip(e, state.words.map(d => { const p = d.rate.curve[i]; return [d.slot, p.r == null ? "–" : nf.format(p.r), `${d.w} (${p.n} fois)`]; }),
      STEP === 12 ? a.slice(0, 4) : STEP === 1 ? end : `${fmt(a, { month: "long" })}–${end}`);
  };
  svg.onpointerleave = () => { cross.setAttribute("visibility", "hidden"); hideTip(); };
  svg.onclick = e => goTo(monthKey(pointAt(e) * STEP) + "-01");
  $("#chart").replaceChildren(svg);
  chart = { now, x };
  drawNow();
}
function drawNow() {
  if (!chart || !state.words.length) return;
  const p = position();
  chart.now.setAttribute("x", chart.x(p.from));
  chart.now.setAttribute("width", Math.max(3, chart.x(p.to) - chart.x(p.from)));
}
function drawTable() {
  const t = document.createElement("table");
  const row = (tag, cells) => { const tr = t.insertRow(); for (const c of cells) { const el = document.createElement(tag); el.textContent = c; tr.append(el); } };
  row("th", ["Année", ...state.words.map(d => `${d.w} (par million)`)]);
  for (let i = LAST_YEAR - FIRST_YEAR; i >= 0; i--) row("td", [FIRST_YEAR + i, ...state.words.map(d => nf.format(d.rate.yearly[i].r ?? 0))]);
  $("#table").replaceChildren(t);
}
$("#table-btn").onclick = e => {
  const on = $("#table").hidden;
  $("#table").hidden = !on; $("#chart").hidden = on;
  e.currentTarget.setAttribute("aria-pressed", on);
  if (!on) drawChart();
};

// ---------- tooltip ----------
// action: what a click does, "add" or "remove" the curve of the word
function showTip(e, rows, title, action) {
  tip.replaceChildren(...(title ? [Object.assign(document.createElement("div"), { textContent: title })] : []),
    ...rows.map(([slot, value, name]) => {
      const div = document.createElement("div"), b = document.createElement("b"), s = document.createElement("span");
      if (slot != null) { const i = document.createElement("i"); i.style.background = `var(--s${slot})`; div.append(i); }
      b.textContent = value; s.textContent = name; div.append(b, s);
      return div;
    }));
  if (action) tip.append(Object.assign(document.createElement("div"), { className: `action ${action}`,
    textContent: action === "add" ? "Voir la courbe" : "Retirer la courbe" }));
  tip.hidden = false;
  tip.style.left = `${Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8)}px`;
  tip.style.top = `${Math.min(e.clientY + 16, innerHeight - tip.offsetHeight - 8)}px`;
}
function hideTip() { tip.hidden = true; }

// ---------- search ----------
const plain = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const list = $("#suggest"), input = $("#q");
let picked = -1, allWords = null;
const closeList = () => { list.hidden = true; picked = -1; input.setAttribute("aria-expanded", false); };
input.oninput = async () => {
  allWords ??= (await load("words")).map(w => [w, plain(w)]);
  const q = plain(input.value.trim());
  picked = -1;
  const found = [];
  if (q) for (const [w, p] of allWords) if (p.startsWith(q)) {
    p === q ? found.unshift(w) : found.push(w);
    if (found.length >= 200) break;
  }
  list.replaceChildren(...found.slice(0, 8).map(w => {
    const li = document.createElement("li");
    li.role = "option"; li.textContent = w;
    li.onpointerdown = e => { e.preventDefault(); choose(w); };
    return li;
  }));
  if (q && !found.length) list.append(Object.assign(document.createElement("li"), { textContent: "Aucun mot trouvé" }));
  list.hidden = !q;
  input.setAttribute("aria-expanded", !!q);
};
async function choose(w) {
  if (!state.words.some(d => d.w === w)) await toggleWord(w);
  input.value = "";
  closeList();
}
input.onkeydown = e => {
  const items = [...list.querySelectorAll("[role=option]")];
  if (e.key === "Escape") closeList();
  if ((e.key === "ArrowDown" || e.key === "ArrowUp") && items.length) {
    e.preventDefault();
    picked = (picked + (e.key === "ArrowDown" ? 1 : picked < 0 ? 0 : -1) + items.length) % items.length;
    items.forEach((li, i) => li.setAttribute("aria-selected", i === picked));
  }
};
input.onblur = closeList;
$("#search").onsubmit = e => {
  e.preventDefault();
  const items = list.querySelectorAll("[role=option]");
  if (items.length) choose(items[Math.max(0, picked)].textContent);
};

// ---------- timeline ----------
for (let y = 1950; y <= 2020; y += 10) {
  const s = document.createElement("span");
  s.textContent = y;
  s.style.left = `${100 * (y - FIRST_YEAR) / (LAST_YEAR + 1 - FIRST_YEAR)}%`;
  $("#ticks").append(s);
}
const scrub = e => {
  const r = timeline.getBoundingClientRect();
  goTo(keyOf(FIRST_YEAR + (e.clientX - r.left) / r.width * (LAST_YEAR + 1 - FIRST_YEAR)));
};
timeline.onpointerdown = e => { timeline.setPointerCapture(e.pointerId); scrub(e); };
timeline.onpointermove = e => { if (timeline.hasPointerCapture(e.pointerId)) scrub(e); };

// ---------- navigation ----------
document.querySelectorAll(".zoom button").forEach(b => b.onclick = () => setLevel(b.dataset.level));
$("#random").onclick = () => goTo(index[state.level][Math.floor(Math.random() * index[state.level].length)]);
wall.addEventListener("scroll", () => { hideTip(); requestAnimationFrame(refresh); }, { passive: true });
wall.addEventListener("wheel", e => {                    // a vertical wheel scrolls through time
  if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && !e.ctrlKey) { e.preventDefault(); wall.scrollLeft += e.deltaY; }
}, { passive: false });
wall.onkeydown = e => {
  const step = { ArrowRight: 1, ArrowLeft: -1, PageDown: 5, PageUp: -5 }[e.key];
  if (step) { e.preventDefault(); wall.scrollLeft = (state.first + step) * COL; }
};
let resizing;
addEventListener("resize", () => { clearTimeout(resizing); resizing = setTimeout(() => { if (state.words.length) drawChart(); redraw(); }, 150); });

function saveUrl() {
  const words = state.words.map(d => encodeURIComponent(d.w)).join(",");
  history.replaceState(null, "", `#${state.level}/${index[state.level][state.first]}${words ? "/" + words : ""}`);
}
const [level, date, words] = location.hash.slice(1).split("/");
setLevel(LEVELS.includes(level) ? level : "month", /^\d{4}/.test(date || "") ? date : "2015-11");
for (const w of (words || "").split(",").filter(Boolean)) await toggleWord(decodeURIComponent(w));
