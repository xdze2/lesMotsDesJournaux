// Les mots des journaux: a scrollable wall of words, one column per period, from 10 years to 1 day.
import { hideTip, lineChart, nf, showTip } from "./chart.js";
import { baseline, fontOf, setColumn } from "./layout.js";
import { shardOf } from "./shard.js";
const $ = s => document.querySelector(s);
const LEVELS = ["decade", "five", "year", "quarter", "month", "week", "day"];
const COL = innerWidth < 500 ? 250 : 300;
const wall = $("#wall"), track = $("#track"), timeline = $("#timeline");

const cache = new Map();
const load = path => {
  if (!cache.has(path)) cache.set(path, fetch(`data/${path}.json`).then(r => {
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return r.json();
  }).catch(e => { cache.delete(path); throw e; }));
  return cache.get(path);
};
const failed = "Les données n’ont pas pu être chargées.";
const [index, months, config] = await Promise.all([load("index"), load("months"), load("config"),
  ...[500, 600, 700].map(w => document.fonts.load(fontOf(w, 40), "aéœ").catch(() => {}))])
  .catch(e => { track.textContent = `${failed} Rechargez la page.`; track.className = "failed"; throw e; });   // words are measured before drawing

const state = { level: "month", first: 0, words: [], plot: "rate" };   // words: [{w, slot, rate}], plot: "rate" or "score"
const columns = new Map();                               // rendered columns, by position

const CATEGORIES = Object.fromEntries(config.categories);  // {name: code}, from categories.py
const category = $("#category");
for (const [name, , text] of config.categories) category.add(new Option(text, name));
const categoryNames = codes => [...category.options].filter(o => o.value && codes.includes(CATEGORIES[o.value])).map(o => o.text).join(" · ");
category.onchange = () => { redraw(); saveUrl(); };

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
// the big levels are cut into files, by decade or by year: see export.py
const fileOf = (level, key) => level === "month" ? `month/${key.slice(0, 3)}0` : level === "week" || level === "day" ? `${level}/${key.slice(0, 4)}` : level;
async function wordsOf(level, key) {
  const code = CATEGORIES[category.value], year = key.slice(0, 4);
  const [all, more] = await Promise.all([load(fileOf(level, key)),
    code && load(`more/${level}/${year}`)]);
  if (!code) return all[key];
  // one category: its words of the wall, then the next best ones, each as a story of its own
  const next = (more[key] || []).map(([text, score, n, ratio, cat], i) => [text, score, n, ratio, -1 - i, cat]);
  return [...all[key], ...next].filter(d => d[5].includes(code)).sort((a, b) => b[1] - a[1]);
}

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
    const hint = e => showTip(e, [[null, `${d.n} fois`, `×${String(d.ratio).replace(".", ",")} par rapport à d’habitude`],
      ...(d.cat ? [[null, "", categoryNames(d.cat)]] : [])], null,
      state.words.some(s => s.w === d.text) ? "remove" : "add");
    b.onclick = async e => {
      await toggleWord(d.text);
      if (b.isConnected && b.matches(":hover")) hint(e);      // the click now does the opposite
    };
    b.onpointermove = hint;
    b.onpointerleave = hideTip;
    box.append(b);
  }
  if (!words.length) box.textContent = "—";
  highlight(col);
}

function refresh() {
  const n = index[state.level].length;
  const a = Math.max(0, Math.floor(wall.scrollLeft / COL) - 2);
  const b = Math.min(n - 1, Math.ceil((wall.scrollLeft + wall.clientWidth) / COL) + 2);
  for (const [i, el] of columns) if (i < a || i > b) { el.remove(); columns.delete(i); }
  for (let i = a; i <= b; i++) if (!columns.has(i)) drawColumn(i).catch(e => {
    console.error(e);
    const box = columns.get(i)?.querySelector(".words");     // tried again when the column comes back on screen
    if (box && !box.childElementCount) box.textContent = failed;
  });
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
async function rateOf(w) {
  const flat = (await load(`curve/${shardOf(w, config.shards)}`))[w];
  if (!flat) return null;
  const n = new Array(months.total.length).fill(0);
  for (let i = 0, m = 0; i < flat.length; i += 2) n[m += flat[i]] = flat[i + 1];
  // one point every STEP months: r = per million words, null when nothing was printed;
  // score and ratio = compared with the 12 months before, as in score.py, null in 1945
  const sumOf = (list, a, b) => { let sum = 0; for (let m = a; m < b; m++) sum += list[m] || 0; return sum; };
  const rate = [];
  for (let a = 1; a <= (LAST_YEAR + 1 - FIRST_YEAR) * 12; a += STEP) {      // month 0 is December 1944
    const sum = sumOf(n, a, a + STEP), tot = sumOf(months.total, a, a + STEP);
    const point = { y: FIRST_YEAR + (a - 1) / 12, n: sum, r: tot ? 1e6 * sum / tot : null, score: null, ratio: null };
    if (tot && a > 12) {
      const expected = (sumOf(n, a - 12, a) + 1) * tot / sumOf(months.total, a - 12, a);
      point.ratio = sum / expected;
      point.score = sum > expected ? Math.sqrt(2 * (sum * Math.log(point.ratio) - (sum - expected))) : 0;
    }
    rate.push(point);
  }
  return rate;
}
async function toggleWord(w) {
  if (state.words.some(d => d.w === w)) state.words = state.words.filter(d => d.w !== w);
  else {
    let rate = await rateOf(w);
    if (state.words.some(d => d.w === w)) return true;   // a second click while the curve was loading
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
  if (state.words.length) drawChart();
  if (wall.clientHeight !== before) redraw(); else highlight(track);
}
const monthKey = i => `${FIRST_YEAR + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, "0")}`;     // 0 = January 1945
function drawChart() {
  const words = state.words, points = words[0].rate, score = state.plot === "score";
  document.querySelectorAll("#plot button").forEach(b => b.setAttribute("aria-pressed", b.dataset.plot === state.plot));
  chart = lineChart($("#chart"), {
    from: FIRST_YEAR, to: LAST_YEAR + 1, xs: points.map(p => p.y + STEP / 24),
    ticks: [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020].map(y => [y + .5, y]),
    unit: `${score ? "score (keyness)" : "occurrences par million de mots"}, ${{ 1: "par mois", 3: "par trimestre", 12: "par an" }[STEP]}`,
    aria: `${score ? "Score" : "Fréquence"} de ${words.map(d => d.w).join(", ")}`,
    series: words.map(d => ({ slot: d.slot, values: d.rate.map(p => score ? p.score : p.r) })),
    rows: i => words.map(d => {
      const p = d.rate[i], value = score ? p.score : p.r;
      return [d.slot, value == null ? "–" : nf.format(value), `${d.w} (${p.n} fois${score && p.ratio != null ? `, ×${nf.format(p.ratio)}` : ""})`];
    }),
    title: i => {
      const a = monthKey(i * STEP), end = fmt(monthKey((i + 1) * STEP - 1), { month: "long", year: "numeric" });
      return STEP === 12 ? a.slice(0, 4) : STEP === 1 ? end : `${fmt(a, { month: "long" })}–${end}`;
    },
    pick: i => goTo(monthKey(i * STEP) + "-01"),
  });
  drawNow();
}
document.querySelectorAll("#plot button").forEach(b => b.onclick = () => { state.plot = b.dataset.plot; drawChart(); saveUrl(); });
function drawNow() {
  if (!chart || !state.words.length) return;
  const p = position();
  const a = chart.x(p.from), width = chart.x(p.to) - a, thin = width < 12;      // thin: a solid bar, like on the timeline
  chart.now.setAttribute("x", thin ? a + width / 2 - 2 : a);
  chart.now.setAttribute("width", thin ? 4 : width);
  chart.now.classList.toggle("thin", thin);
}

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
  // #level/date/words/score/category, without the empty parts at the end
  const parts = [state.level, index[state.level][state.first], words, words && state.plot === "score" ? "score" : "", category.value];
  history.replaceState(null, "", "#" + parts.join("/").replace(/\/+$/, ""));
}
async function readUrl() {
  const [level, date, words, plot, cat] = location.hash.slice(1).split("/");
  state.plot = plot === "score" ? plot : "rate";
  category.value = Object.hasOwn(CATEGORIES, cat ?? "") ? cat : "";
  state.words = [];
  drawPanel();
  setLevel(LEVELS.includes(level) ? level : "month", /^\d{4}/.test(date || "") ? date : "2015-11");
  for (const w of (words || "").split(",").filter(Boolean)) {
    try { await toggleWord(decodeURIComponent(w)); } catch (e) { console.error(e); }      // the other words still work
  }
}
addEventListener("hashchange", readUrl);                 // another link opened in the same tab; saveUrl does not trigger it
await readUrl();
