// Typesetting of one column: words grouped in stories, set in lines that fill the column width.
// In a line all words have the same height, or are stacked so that the stack has that height.

export const FONT = { family: "Playfair Display", fallback: "Georgia, serif" };
const ctx = document.createElement("canvas").getContext("2d");
const glyphs = new Map();
export const fontOf = (weight, size) => `${weight} ${size}px "${FONT.family}", ${FONT.fallback}`;

// width, ink above and ink below the baseline, for a font size of 1px
function ink(word, weight) {
  const key = weight + word;
  if (!glyphs.has(key)) {
    ctx.font = fontOf(weight, 100);
    const m = ctx.measureText(word);
    // the same for each letter, with its position: [left, right, up, down]
    const letters = [...word].map((ch, i, all) => {
      const l = ctx.measureText(ch), x = ctx.measureText(all.slice(0, i + 1).join("")).width - l.width;
      return [x / 100, (x + l.width) / 100, l.actualBoundingBoxAscent / 100, l.actualBoundingBoxDescent / 100];
    });
    glyphs.set(key, { letters, w: m.width / 100, up: m.actualBoundingBoxAscent / 100, down: Math.max(0, m.actualBoundingBoxDescent) / 100 });
  }
  return glyphs.get(key);
}

// distance from the top of a line-height:1 box to its baseline, in em
let base = null;
export function baseline() {
  if (base == null) {
    ctx.font = fontOf(600, 100);
    const m = ctx.measureText("x");
    base = .5 + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 200;
  }
  return base;
}

const LEAD = 11;                // from the baseline of a line to the top of the next one
const CLEAR = 4;                // at least this much between a letter going down (p, g) and the letters below it
const MAX = 78, MIN = 12;       // font sizes

/* Which words to show. Each further word of a story counts a bit less,
   so one big event does not push all the other stories off the page. */
function choose(words, count) {
  const stories = new Map();
  for (const [text, score, n, ratio, c, cat] of words) {
    if (!stories.has(c)) stories.set(c, []);
    stories.get(c).push({ text, score, n, ratio, c, cat });
  }
  for (const s of stories.values()) s.forEach((d, i) => { d.rank = d.score * .84 ** i; });
  const kept = new Set([...stories.values()].flat().sort((a, b) => b.rank - a.rank).slice(0, count));
  return [...stories.values()].map(s => s.filter(d => kept.has(d))).filter(s => s.length);   // already by best score
}

/* Order of the words. Stories come by importance, but the least important lonely words do not all wait for the
   bottom of the column: they go two by two after a big lonely word, to be stacked beside it. */
const MIX = true;               // false: strictly by story, then by importance
const BIG = .4, SMALL = .3;     // tones
function arrange(stories) {
  for (const s of stories) for (const d of s) d.alone = s.length === 1;
  const small = stories.filter(s => s.length === 1 && s[0].tone < SMALL).map(s => s[0]);
  const used = new Set(), out = [];
  for (const s of stories) {
    if (used.has(s[0])) continue;
    out.push(...s);
    if (MIX && s.length === 1 && s[0].tone > BIG && small.length > 1) for (const d of small.splice(-2)) { out.push(d); used.add(d); }
  }
  return out;
}

const sq = x => x * x;
const STEP = 2;                 // px, precision of the spacing between lines
const ASC = .76, DESC = .24;    // height of "d" above the baseline, depth of "p" below, in em
const SPACE = .28;              // between two words, in em
const BESIDE = .2;              // between a stack and its neighbour, in em of the line
const TIGHT = .9, LOOSE = 1.15; // how much these spaces may shrink or grow to fill a line
const STACK_EASE = .3;          // a stacked word may differ more from its wanted size: stacks give the page its rhythm
const STACK_BONUS = 1;
const TOO_BIG = 2.5;            // a word too big is this many times worse than one too small
const STRANGER = 6;             // cost of a stacked word beside another story than its own
const UNEVEN = 2.2;             // the biggest row of a stack is at most this many times the smallest

/* A stack is a block: its rows (lists of words) all have the same width, and together the height of the line.
   The first row starts at the top of the line, the last one shares its baseline.
   Sizes are for a line of 1px. Returns null when the rows are too uneven. */
function block(words, rows) {
  const ems = rows.map(row => row.reduce((t, i) => t + words[i].ink.w, SPACE * (row.length - 1)));
  const last = rows.length - 1;
  const width = ASC / ems.reduce((t, em, r) => t + (r < last ? ASC + DESC : ASC) / em, 0);
  const sizes = ems.map(em => width / em), smallest = Math.min(...sizes);
  if (Math.max(...sizes) > UNEVEN * smallest) return null;
  const items = [];
  let top = -ASC;                       // from the baseline of the line
  rows.forEach((row, r) => {
    let x = 0;
    for (const i of row) {
      items.push({ i, size: sizes[r], x, base: top + sizes[r] * ASC });
      x += (words[i].ink.w + SPACE) * sizes[r];
    }
    top += sizes[r] * (ASC + DESC);
  });
  return { items, width, smallest };
}

/* All the lines that can start with word i, for a font size of 1px:
   {next, ink, gaps, stacks, items: [{i, size, x, gap, base}]}. A line has 1 to 4 full-height words and at most 2 stacks.
   ink = width without the spaces between words and stacks, gaps = total of these spaces, x and gap = the same before an item. */
function linesFrom(words, i, W) {
  const out = [];
  const legible = (width, size) => size * W / width > MIN - 2;
  // a stacked word never matters (much) more than the full-height words of its line
  const fair = items => {
    let least = Infinity, most = 0;
    for (const o of items) o.size < 1 ? most = Math.max(most, words[o.i].score) : least = Math.min(least, words[o.i].score);
    return most <= 1.1 * least;
  };
  // stacked words that have a story, but not the one of a full-height word of the line
  const strangers = items => {
    const full = new Set();
    for (const o of items) if (o.size === 1) full.add(words[o.i].c);
    return items.filter(o => o.size < 1 && !words[o.i].alone && !full.has(words[o.i].c)).length;
  };
  const grow = (j, items, ink, gaps, full, stacks) => {
    if (full && (!stacks || fair(items))) out.push({ next: j, items, ink, gaps, stacks, strangers: stacks ? strangers(items) : 0 });
    if (j >= words.length) return;
    const afterStack = items.length && items.at(-1).size < 1;
    if (full < 4) {
      const gap = items.length ? gaps + (afterStack ? BESIDE : SPACE) : 0;
      grow(j + 1, [...items, { i: j, size: 1, x: ink, gap, base: 0 }], ink + words[j].ink.w, gap, full + 1, stacks);
    }
    if (stacks === 2 || afterStack) return;
    const gap = items.length ? gaps + BESIDE : 0;
    // 2 or 3 rows of one or two words
    const fill = (k, rows, left) => {
      if (!left) {
        const b = block(words, rows);
        if (b && legible(ink + gap + b.width, b.smallest))
          grow(k, [...items, ...b.items.map(o => ({ ...o, x: ink + o.x, gap }))], ink + b.width, gap, full, stacks + 1);
        return;
      }
      if (k < words.length) fill(k + 1, [...rows, [k]], left - 1);
      if (k + 1 < words.length) fill(k + 2, [...rows, [k, k + 1]], left - 1);
    };
    for (const n of [2, 3]) if (legible(ink + gap + .8, 1 / n)) fill(j, [], n);
  };
  grow(i, [], 0, 0, 0, 0);
  return out;
}

/* Best way to cut the words into lines, by dynamic programming: sizes as close as possible to the wanted ones.
   A line fills the width: the spaces change first, within limits, then the font size. */
function setLines(words, lines, W, k) {
  const n = words.length, want = words.map(d => Math.max(MIN, Math.min(MAX, d.size * k)));
  const best = new Array(n + 1).fill(null);
  best[n] = { cost: 0 };
  for (let i = n - 1; i >= 0; i--) for (const line of lines[i]) {
    let ideal = 0, weight = 0;            // font size the words of this line would like
    for (const o of line.items) if (o.size === 1) { ideal += want[o.i] * Math.log(want[o.i]); weight += want[o.i]; }
    ideal = Math.exp(ideal / weight);
    const S = Math.min(MAX * 1.15, Math.max(W / (line.ink + LOOSE * line.gaps), Math.min(W / (line.ink + TIGHT * line.gaps), ideal)));
    const stretch = line.gaps ? Math.min(LOOSE, (W / S - line.ink) / line.gaps) : 1;
    let cost = best[line.next].cost + 2 - STACK_BONUS * line.stacks + STRANGER * line.strangers + 60 * (1 - S * (line.ink + stretch * line.gaps) / W)
      + 4 * sq(Math.log(stretch));
    for (const o of line.items) {
      if (best[i] && cost >= best[i].cost) break;
      const size = o.size * S, w = want[o.i];
      cost += (o.size < 1 ? STACK_EASE : 1) * w * sq(Math.log(size / w)) * (size > w ? TOO_BIG : 1) + (size < MIN ? 40 * (MIN - size) : 0);
    }
    if (!best[i] || cost < best[i].cost) best[i] = { cost, line, S, stretch };
  }
  // write positions, y = baseline
  const placed = [];
  const floor = new Float32Array(Math.ceil(W / STEP) + 2);     // lowest ink so far, for each slice of the width
  let row = 0, base = 0;
  for (let i = 0; i < n; i = best[i].line.next, row++) {
    const { line, S, stretch } = best[i];
    const items = line.items.map(o => ({ d: words[o.i], size: o.size * S, x: (o.x + stretch * o.gap) * S, y: o.base * S, row }));
    // the same distance everywhere, more only where letters would touch
    let y = row ? base + LEAD + ASC * S : 0;
    const slices = (o, [a, b], f) => {
      const last = Math.min(floor.length - 1, Math.floor((o.x + b * o.size) / STEP) + 1);
      for (let s = Math.max(0, Math.floor((o.x + a * o.size) / STEP) - 1); s <= last; s++) f(s);
    };
    for (const o of items) for (const l of o.d.ink.letters)
      slices(o, l, s => { y = Math.max(y, floor[s] + (row ? CLEAR : 0) + l[2] * o.size - o.y); });
    for (const o of items) {
      o.y += y;
      for (const l of o.d.ink.letters) slices(o, l, s => { floor[s] = Math.max(floor[s], o.y + l[3] * o.size); });
    }
    base = y;
    placed.push(...items);
  }
  return { placed, height: Math.max(...floor), lines: row };
}

/* The size is chosen for the layout, so the grey level corrects it: a word set larger than its importance
   asks for gets paler, a smaller one darker. Font height counts, not surface, or long words would all be pale. */
const GREY_POWER = .5;          // 0 = no correction, 1 = full: darkness x height matches the importance
const PALEST = .6;              // darkness of --faint compared with --ink (style.css)
function correctGrey(placed) {
  const ratios = placed.map(o => o.size / o.d.size).sort((a, b) => a - b), usual = ratios[ratios.length >> 1];
  for (const o of placed) {
    const dark = (PALEST + (1 - PALEST) * o.d.tone) * (o.d.size * usual / o.size) ** GREY_POWER;
    o.tone = Math.max(0, Math.min(1, (dark - PALEST) / (1 - PALEST)));
  }
}

/* Set a whole column in a W x H box. Returns [{d, size, tone, x, y}], y = baseline; tone: 0 = palest, 1 = darkest. */
export function setColumn(words, W, H) {
  if (!words?.length || H < 60) return [];
  const count = Math.max(8, Math.min(words.length, Math.round(H * W / 4300)));
  const stories = choose(words, count);
  let all = stories.flat();
  const max = Math.max(...all.map(d => d.score)), min = Math.min(...all.map(d => d.score));
  for (const d of all) {
    d.tone = ((d.score - min) / (max - min || 1)) ** .75;     // 0 = least important, 1 = most
    d.size = 14 + 48 * d.tone;
    d.weight = d.tone > .5 ? 700 : d.tone > .18 ? 600 : 500;
    d.ink = ink(d.text, d.weight);
  }
  all = arrange(stories);
  const lines = all.map((_, i) => linesFrom(all, i, W));
  // largest scale that fits the height
  let lo = .45, hi = 1.7, fit = setLines(all, lines, W, lo);
  for (let i = 0; i < 9; i++) {
    const k = (lo + hi) / 2, t = setLines(all, lines, W, k);
    if (t.height <= H) { lo = k; fit = t; } else hi = k;
  }
  correctGrey(fit.placed);
  // share what is left between the lines, so that columns end at the same height
  const spare = fit.lines > 1 ? Math.min(8, Math.max(0, H - fit.height) / (fit.lines - 1)) : 0;
  return fit.placed.map(o => ({ ...o, y: o.y + o.row * spare })).filter(o => o.y <= H);
}
