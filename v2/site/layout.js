// Typesetting of one column: words grouped in stories, every line justified to the column width.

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
const SPACE = .3;               // between two words, in em

/* Best way to cut the words into lines, by dynamic programming. A piece is either
   - a line of words, scaled together to fill the width, or
   - a big word with 2 to 4 small ones stacked beside it, sized to match its height. */
function setLines(words, W, k) {
  const n = words.length, want = words.map(d => Math.max(MIN, Math.min(MAX, d.size * k)));
  const best = new Array(n + 1).fill(null);
  best[n] = { cost: 0 };
  const miss = (i, size) => want[i] * sq(Math.log(size / want[i])) + (size < MIN ? 40 * (MIN - size) : 0) + (size > MAX * 1.12 ? size : 0);
  for (let i = n - 1; i >= 0; i--) {
    let natural = 0;
    for (let j = i; j < Math.min(n, i + 7); j++) {
      if (j > i) natural += SPACE * (want[j - 1] + want[j]) / 2;
      natural += words[j].ink.w * want[j];
      let f = W / natural;
      if (f < .6 && j > i) break;           // a word alone always gets a line, however long
      let cost = 2;
      const most = j > i ? 1.45 : 1.7;
      if (f > most) { cost += 14 * (f - most) * (j - i + 1) + 6; f = most; }
      for (let m = i; m <= j; m++) cost += miss(m, want[m] * f);
      if (!best[i] || cost + best[j + 1].cost < best[i].cost)
        best[i] = { cost: cost + best[j + 1].cost, next: j + 1, f };
    }
    const big = words[i].ink, bigInk = big.up + big.down;
    for (let s = 2; s <= 4 && i + s < n; s++) {
      const side = words.slice(i + 1, i + 1 + s);
      const gap = 9, inner = 4;
      const sum = side.reduce((t, d) => t + (d.ink.up + d.ink.down) / d.ink.w, 0);
      const ws = (bigInk * (W - gap) / big.w - inner * (s - 1)) / (sum + bigInk / big.w);
      const z = (W - gap - ws) / big.w;
      if (ws < 20 || z < MIN) continue;
      let cost = miss(i, z);
      side.forEach((d, m) => { cost += miss(i + 1 + m, ws / d.ink.w); });
      cost *= .45;                       // a stack is allowed more distortion: it gives the page its rhythm
      // the big word must stay the biggest
      if (side.some(d => ws / d.ink.w > z * .8)) continue;
      if (cost + best[i + 1 + s].cost < best[i].cost)
        best[i] = { cost: cost + best[i + 1 + s].cost, next: i + 1 + s, stack: s, z, ws, gap, inner };
    }
  }
  // write positions, y = baseline
  const placed = [];
  let y = 0, row = -1;
  for (let i = 0; i < n; i = best[i].next) {
    const p = best[i], from = placed.length;
    if (i) y += LEAD;
    row++;
    if (p.stack) {
      const big = words[i];
      placed.push({ d: big, size: p.z, x: 0, y: y + big.ink.up * p.z });
      let yy = y;
      for (const d of words.slice(i + 1, p.next)) {
        const size = p.ws / d.ink.w;
        placed.push({ d, size, x: W - p.ws, y: yy + d.ink.up * size });
        yy += (d.ink.up + d.ink.down) * size + p.inner;
      }
      y += (big.ink.up + big.ink.down) * p.z;
    } else {
      const line = words.slice(i, p.next).map((d, m) => ({ d, size: want[i + m] * p.f }));
      const up = Math.max(...line.map(o => o.d.ink.up * o.size)), down = Math.max(...line.map(o => o.d.ink.down * o.size));
      let used = 0;
      line.forEach((o, m) => {
        o.gap = m ? SPACE * (line[m - 1].size + o.size) / 2 : 0;
        used += o.gap + o.d.ink.w * o.size;
      });
      const extra = line.length > 1 ? (W - used) / (line.length - 1) : 0;
      let x = 0;
      line.forEach((o, m) => {
        x += o.gap + (m ? extra : 0);
        placed.push({ d: o.d, size: o.size, x, y: y + up });
        x += o.d.ink.w * o.size;
      });
      y += up + down;
    }
    for (const o of placed.slice(from)) o.row = row;
  }
  return { placed, height: y, lines: row + 1 };
}

/* Set a whole column in a W x H box. Returns [{d, size, weight, tone, x, y}], y = baseline. */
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
  // largest scale that fits the height
  let lo = .45, hi = 1.7, fit = setLines(all, W, lo);
  for (let i = 0; i < 11; i++) {
    const k = (lo + hi) / 2, t = setLines(all, W, k);
    if (t.height <= H) { lo = k; fit = t; } else hi = k;
  }
  // share what is left between the lines, so that columns end at the same height
  const spare = fit.lines > 1 ? Math.min(4, Math.max(0, H - fit.height) / (fit.lines - 1)) : 0;
  return fit.placed.map(o => ({ ...o, y: o.y + o.row * spare })).filter(o => o.y <= H);
}
