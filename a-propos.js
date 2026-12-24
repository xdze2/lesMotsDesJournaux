// The example graphs of the "À propos" page, drawn like the curves of the wall. Real counts, from data/work.duckdb.
import { lineChart, nf } from "./chart.js";
const $ = s => document.querySelector(s);
const date = (o, ...ymd) => new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", ...o }).format(new Date(Date.UTC(...ymd)));

// "pape", each month from January 1977 to December 1981: [count, per million words, expected per million, score]
const POPE = [[51,40,34,1.1],[22,17,36,0],[54,34,35,0],[45,31,37,0],[41,27,37,0],[78,49,37,2.4],[41,30,40,0],[27,25,40,0],[40,28,34,0],[40,26,30,0],[37,22,30,0],[57,38,31,1.6],[25,18,31,0],[15,12,29,0],[29,19,29,0],[40,28,28,0],[36,23,27,0],[21,13,27,0],[27,22,24,0],[564,501,23,49.0],[199,143,54,11.8],[468,297,63,26.6],[94,61,88,0],[129,86,92,0],[213,140,96,5.2],[141,104,107,0],[105,64,113,0],[72,50,117,0],[101,64,119,0],[223,137,122,1.7],[44,34,133,0],[47,43,134,0],[68,48,105,0],[288,164,97,8.2],[151,87,86,0.2],[106,63,88,0],[74,45,86,0],[66,42,78,0],[84,48,73,0],[126,76,71,0.7],[291,176,73,13.0],[282,175,83,11.1],[294,194,86,12.2],[68,55,98,0],[62,39,99,0],[50,32,97,0],[86,59,86,0],[82,50,84,0],[96,65,83,0],[159,118,85,4.0],[32,20,91,0],[47,31,89,0],[200,126,85,5.2],[61,38,81,0],[67,47,68,0],[39,34,56,0],[68,44,55,0],[50,30,55,0],[26,18,55,0],[158,104,52,7.9]];
const byMonth = {
  from: 1977, to: 1982, xs: POPE.map((_, i) => 1977 + (i + .5) / 12),
  ticks: [1977, 1978, 1979, 1980, 1981].map(y => [y + .5, y]),
  title: i => date({ month: "long", year: "numeric" }, 1977, i, 1),
};

// each day with a paper from 1 October (1) to 15 November 1978 (46): [day, Wojtyla, Cracovie, agnelet, words printed]
const DAYS = [[2,0,0,0,60188],[3,0,0,0,61603],[4,0,0,8,64793],[5,0,0,0,51371],[6,0,0,0,68066],[7,0,0,5,56067],[9,0,1,0,81453],[10,0,0,0,58669],[11,0,0,21,65277],[12,0,0,0,46202],[13,0,0,0,52828],[14,0,0,0,54816],[16,0,0,0,53189],[17,0,0,0,73753],[18,43,37,0,64941],[19,14,8,0,55271],[20,19,8,0,65844],[21,12,6,0,49869],[23,4,3,0,83819],[24,3,5,0,60828],[25,2,2,0,62553],[26,0,0,0,53081],[27,0,3,0,64282],[28,0,0,0,51184],[30,0,0,5,54607],[31,0,1,0,60548],[32,0,0,0,56612],[33,4,9,0,39773],[34,2,2,0,55479],[35,1,1,0,51924],[37,0,0,0,53743],[38,0,1,0,59988],[39,0,0,12,57811],[40,0,0,1,53045],[41,3,2,0,62668],[42,0,2,0,62225],[44,0,0,0,55069],[45,1,5,0,63414],[46,0,0,0,53895]];
const WORDS = ["Wojtyla", "Cracovie", "agnelet"];

function draw() {
  lineChart($("#fig-rate"), { ...byMonth,
    unit: "occurrences par million de mots, par mois",
    aria: "Fréquence de « pape » de 1977 à 1981, et fréquence attendue. Grands pics en août et octobre 1978.",
    series: [{ slot: null, values: POPE.map(p => p[2]) }, { slot: 0, values: POPE.map(p => p[1]) }],
    rows: i => [[0, nf.format(POPE[i][1]), `pape (${POPE[i][0]} fois)`], [null, nf.format(POPE[i][2]), "attendu"]],
  });
  lineChart($("#fig-score"), { ...byMonth,
    unit: "score (keyness), par mois",
    aria: "Score de « pape » de 1977 à 1981 : 49 en août 1978, 26,6 en octobre 1978, 13 en mai 1980, proche de 0 le reste du temps.",
    series: [{ slot: 0, values: POPE.map(p => p[3]) }],
    rows: i => [[0, nf.format(POPE[i][3]), "score de « pape »"]],
  });
  lineChart($("#fig-story"), {
    from: 1, to: 46, xs: DAYS.map(d => d[0]), ticks: [[4, "4 octobre"], [18, "18 octobre"], [32, "1er novembre"]],
    unit: "occurrences par million de mots, par jour",
    aria: "« Wojtyla » et « Cracovie » montent ensemble le 18 octobre 1978 ; « agnelet » a ses pics le 11 octobre et le 8 novembre.",
    series: WORDS.map((_, w) => ({ slot: w, values: DAYS.map(d => 1e6 * d[w + 1] / d[4]) })),
    rows: i => WORDS.map((word, w) => [w, nf.format(1e6 * DAYS[i][w + 1] / DAYS[i][4]), `${word} (${DAYS[i][w + 1]} fois)`]),
    title: i => date({ day: "numeric", month: "long", year: "numeric" }, 1978, 9, DAYS[i][0]),
  });
}
draw();
addEventListener("resize", draw);
