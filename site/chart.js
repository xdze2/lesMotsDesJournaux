// Line chart and tooltip, shared by the wall and the "À propos" page.
const NS = "http://www.w3.org/2000/svg";
const svgEl = (name, attrs, text) => {
  const el = document.createElementNS(NS, name);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  if (text != null) el.textContent = text;
  return el;
};
export const nf = new Intl.NumberFormat("fr-FR", { maximumSignificantDigits: 3 });

/* Draws in box, which needs the class "chart":
   from, to = ends of the x axis;  xs = x of each point;  ticks = [[x, text], ...];  unit = label of the y axis
   series = [{slot, values}], slot = color 0, 1, 2, or null for a dashed grey line;  a null value breaks the line
   rows(i), title(i) = content of the tooltip at point i;  pick(i) = click (optional)
   Returns {now, x}: a grey band to place on the chart, and the scale. */
export function lineChart(box, { from, to, xs, ticks, unit, aria, series, rows, title, pick }) {
  const W = box.clientWidth, H = 150, L = 44, R = 10, T = 18, B = 20;
  const top = Math.max(...series.flatMap(s => s.values)) || 1;
  const x = t => L + (t - from) / (to - from) * (W - L - R);
  const v = r => H - B - r / top * (H - T - B);
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": aria });
  for (const g of [0, top / 2, top]) {
    svg.append(svgEl("line", { class: "grid", x1: L, x2: W - R, y1: v(g), y2: v(g) }),
      svgEl("text", { x: L - 6, y: v(g) + 4, "text-anchor": "end" }, nf.format(g)));
  }
  svg.append(svgEl("text", { x: L, y: 10 }, unit));
  for (const [t, text] of ticks) svg.append(svgEl("text", { x: x(t), y: H - 5, "text-anchor": "middle" }, text));
  const now = svgEl("rect", { class: "now", y: T, height: H - T - B, width: 0 });
  svg.append(now);
  for (const { slot, values } of series) svg.append(svgEl("path", { ...(slot == null ? { class: "dashed" } : { style: `stroke:var(--s${slot})` }),
    d: values.map((r, i) => r == null ? "" : `${values[i - 1] == null ? "M" : "L"}${x(xs[i]).toFixed(1)},${v(r).toFixed(1)}`).join("") }));
  const cross = svgEl("line", { class: "cross", y1: T, y2: H - B, visibility: "hidden" });
  svg.append(cross);
  const pointAt = e => {                   // the nearest point
    const t = from + (e.clientX - svg.getBoundingClientRect().left - L) / (W - L - R) * (to - from);
    return xs.reduce((best, p, i) => Math.abs(p - t) < Math.abs(xs[best] - t) ? i : best, 0);
  };
  svg.onpointermove = e => {
    const i = pointAt(e), at = x(xs[i]);
    cross.setAttribute("x1", at); cross.setAttribute("x2", at); cross.setAttribute("visibility", "visible");
    showTip(e, rows(i), title(i));
  };
  svg.onpointerleave = () => { cross.setAttribute("visibility", "hidden"); hideTip(); };
  if (pick) { svg.onclick = e => pick(pointAt(e)); svg.style.cursor = "pointer"; }
  box.replaceChildren(svg);
  return { now, x };
}

// ---------- tooltip ----------
const tip = document.querySelector("#tip");
// rows = [[slot or null, value, name], ...];  action: what a click does, "add" or "remove" the curve of the word
export function showTip(e, rows, title, action) {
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
export function hideTip() { tip.hidden = true; }
