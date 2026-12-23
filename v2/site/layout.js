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
    glyphs.set(key, { w: m.width / 100, up: m.actualBoundingBoxAscent / 100, down: Math.max(0, m.actualBoundingBoxDescent) / 100 });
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

const LEAD = 6;                 // white space between two lines of ink
const MAX = 78, MIN = 12;       // font sizes

/* Which words to show. Each further word of a story counts a bit less,
   so one big event does not push all the other stories off the page. */
function choose(words, count) {
  const stories = new Map();
  for (const [text, score, n, ratio, c] of words) {
    if (!stories.has(c)) stories.set(c, []);
    stories.get(c).push({ text, score, n, ratio, c });
  }
  for (const s of stories.values()) s.forEach((d, i) => { d.rank = d.score * .84 ** i; });
  const kept = new Set([...stories.values()].flat().sort((a, b) => b.rank - a.rank).slice(0, count));
  return [...stories.values()].map(s => s.filter(d => kept.has(d))).filter(s => s.length);   // already by best score
}

const sq = x => x * x;
const ASC = .76, DESC = .24;    // height of "d" above the baseline, depth of "p" below, in em
const SPACE = .28;              // between two words, in em
const STACK_EASE = .3;          // a stacked word may differ more from its wanted size: stacks give the page its rhythm
const STACK_BONUS = 3;
const BESIDE = .2;              // between a stack and its neighbour, in em of the line

/* Ways to share the height of a line: 1/2 + 1/2, 2/3 + 1/3, 1/3 + 2/3, 1/3 + 1/3 + 1/3.
   The top of the first row and the baseline of the last one are those of the line, so the rows
   are a bit smaller than the fraction: the letters going down (p, g) need room between them. */
const STACKS = [[1, 1], [2, 1], [1, 2], [1, 1, 1]].map(parts => {
  const last = parts.length - 1;
  const unit = ASC / parts.reduce((t, p, r) => t + p * (r < last ? ASC + DESC : ASC), 0);
  let top = 0;
  return parts.map(p => {
    const row = { size: p * unit, base: top + p * unit * ASC - ASC };   // base: from the baseline of the line
    top += p * unit * (ASC + DESC);
    return row;
  });
});

/* All the lines that can start with word i, for a font size of 1px:
   {next, width, white, items: [{i, size, x, base}]}. A line has 1 to 4 full-height words and at most 2 stacks. */
function linesFrom(words, i, W) {
  const out = [];
  const legible = (width, size) => size * W / width > MIN - 2;
  // a stacked word never matters (much) more than the full-height words of its line
  const fair = items => {
    let least = Infinity, most = 0;
    for (const o of items) o.size < 1 ? most = Math.max(most, words[o.i].score) : least = Math.min(least, words[o.i].score);
    return most <= 1.1 * least;
  };
  const grow = (j, items, width, full, stacks, white) => {
    if (full && (!stacks || fair(items))) out.push({ next: j, items, width, white, stacks });
    if (j >= words.length) return;
    const afterStack = items.length && items.at(-1).size < 1;
    if (full < 4) {
      const x = items.length ? width + (afterStack ? BESIDE : SPACE) : 0;
      grow(j + 1, [...items, { i: j, size: 1, x, base: 0 }], x + words[j].ink.w, full + 1, stacks, white);
    }
    if (stacks < 2 && !afterStack) for (const rows of STACKS) {
      const x0 = items.length ? width + BESIDE : 0;
      // each row holds one or two words
      const fill = (r, k, placed, widths) => {
        if (r === rows.length) {
          const w = Math.max(...widths);
          const empty = widths.reduce((t, v, m) => t + (w - v) * rows[m].size, 0);
          if (Math.min(...widths) > .55 * w && legible(x0 + w, Math.min(...rows.map(o => o.size)))) grow(k, [...items, ...placed], x0 + w, full, stacks + 1, white + empty);
          return;
        }
        let x = 0;
        for (let m = k; m < Math.min(k + 2, words.length); m++) {
          if (m > k) x += SPACE * rows[r].size;
          placed = [...placed, { i: m, size: rows[r].size, x: x0 + x, base: rows[r].base }];
          x += words[m].ink.w * rows[r].size;
          fill(r + 1, m + 1, placed, [...widths, x]);
        }
      };
      if (legible(width + 1, Math.min(...rows.map(o => o.size)))) fill(0, j, [], []);
    }
  };
  grow(i, [], 0, 0, 0, 0);
  return out;
}

/* Best way to cut the words into lines, by dynamic programming: sizes as close as possible to the wanted ones. */
function setLines(words, lines, W, k) {
  const n = words.length, want = words.map(d => Math.max(MIN, Math.min(MAX, d.size * k)));
  const best = new Array(n + 1).fill(null);
  best[n] = { cost: 0 };
  for (let i = n - 1; i >= 0; i--) for (const line of lines[i]) {
    const S = Math.min(W / line.width, MAX * 1.15);
    let cost = best[line.next].cost + 2 - STACK_BONUS * line.stacks + 60 * line.white * S / W + 60 * (1 - S * line.width / W);
    for (const o of line.items) {
      if (best[i] && cost >= best[i].cost) break;
      const size = o.size * S, w = want[o.i];
      cost += (o.size < 1 ? STACK_EASE : 1) * w * sq(Math.log(size / w)) * (size > w ? 1.5 : 1) + (size < MIN ? 40 * (MIN - size) : 0);
    }
    if (!best[i] || cost < best[i].cost) best[i] = { cost, line, S };
  }
  // write positions, y = baseline
  const placed = [];
  let y = 0, row = 0;
  for (let i = 0; i < n; i = best[i].line.next, row++) {
    const { line, S } = best[i];
    if (i) y += LEAD;
    const up = Math.max(...line.items.map(o => words[o.i].ink.up * o.size - o.base)) * S;
    const down = Math.max(...line.items.map(o => words[o.i].ink.down * o.size + o.base)) * S;
    for (const o of line.items) placed.push({ d: words[o.i], size: o.size * S, x: o.x * S, y: y + up + o.base * S, row });
    y += up + down;
  }
  return { placed, height: y, lines: row };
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
  const stories = choose(words, count), all = stories.flat();
  const max = Math.max(...all.map(d => d.score)), min = Math.min(...all.map(d => d.score));
  for (const d of all) {
    d.tone = ((d.score - min) / (max - min || 1)) ** .75;     // 0 = least important, 1 = most
    d.size = 14 + 48 * d.tone;
    d.weight = d.tone > .5 ? 700 : d.tone > .18 ? 600 : 500;
    d.ink = ink(d.text, d.weight);
  }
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
