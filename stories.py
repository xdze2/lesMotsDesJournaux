"""Step 3: group the words of each column into stories (table stories in data/work.duckdb).

Words of the same story rise and fall together: "trump" and "donald", "foulard" and "voile".
For each column, correlate the frequency curves of its words around that date, then group
them (average linkage). No dictionary and no language model involved.
"""
import datetime as dt
import multiprocessing as mp
import pathlib
import sys
import time

import duckdb
import numpy as np
from scipy.cluster.hierarchy import fcluster, linkage

HERE = pathlib.Path(__file__).parent
DB = str(HERE / "data/work.duckdb")
MONDAY = dt.date(1944, 12, 18)
MAX_DISTANCE = 0.45                       # 1 - correlation; higher = bigger, looser stories
PAD = {"decade": 365, "five": 365, "year": 180, "quarter": 60, "month": 45, "week": 45, "day": 30}   # days looked at on each side

YEARS = {"decade": 10, "five": 5, "year": 1}


def span(level, t):
    """First and last day of a column."""
    if level in YEARS:
        return dt.date(t, 1, 1), dt.date(t + YEARS[level] - 1, 12, 31)
    if level == "quarter":
        return dt.date(t // 4, t % 4 * 3 + 1, 1), span("month", t // 4 * 12 + t % 4 * 3 + 2)[1]
    if level == "month":
        nxt = dt.date((t + 1) // 12, (t + 1) % 12 + 1, 1)
        return dt.date(t // 12, t % 12 + 1, 1), nxt - dt.timedelta(1)
    if level == "week":
        a = MONDAY + dt.timedelta(7 * t)
        return a, a + dt.timedelta(6)
    return t, t


def correlation(X):
    """Correlation of the rows of X, ignoring for each pair the day they share most.

    Without this, any two words that peak on the same single day would look related.
    """
    X = X - X.mean(axis=1, keepdims=True)
    P = X[:, None, :] * X[None, :, :]
    best = P.argmax(axis=2)
    S = P.sum(axis=2)
    rows = np.arange(len(X))[:, None]
    own = X[rows, best] ** 2              # energy of row i on the day shared with j
    energy = np.diag(S)[:, None]
    full = S / np.sqrt(energy * energy.T + 1e-12)
    left = np.maximum(energy - own, 1e-9)
    rest = (S - P.max(axis=2)) / np.sqrt(left * left.T)
    return np.minimum(full, rest)


def group(X):
    if len(X) < 2:
        return np.ones(len(X), int)
    D = np.clip(1 - correlation(X), 0, 2)
    return fcluster(linkage(D[np.triu_indices(len(X), 1)], "average"), MAX_DISTANCE, "distance")


def job(what):
    """All columns of one year, or one long column: ("decade", 1980)."""
    con = duckdb.connect(DB, read_only=True)
    con.execute("SET threads=1; SET memory_limit='1500MB'")
    if isinstance(what, tuple):
        level, t = what
        rows = con.execute(f"SELECT t, w FROM top_{level} WHERE t = ? ORDER BY score DESC", [t]).fetchall()
        first, last = span(level, t)
        pad = dt.timedelta(PAD[level])
        return what, curves_and_groups(con, {level: rows}, first - pad, last + pad)
    year = what
    tops = {
        "year": con.execute("SELECT t, w FROM top_year WHERE t = ? ORDER BY t, score DESC", [year]).fetchall(),
        "quarter": con.execute("SELECT t, w FROM top_quarter WHERE t // 4 = ? ORDER BY t, score DESC", [year]).fetchall(),
        "month": con.execute("SELECT t, w FROM top_month WHERE t // 12 = ? ORDER BY t, score DESC", [year]).fetchall(),
        "week": con.execute(f"SELECT t, w FROM top_week WHERE year(DATE '{MONDAY}' + 7 * t::INT) = ? ORDER BY t, score DESC", [year]).fetchall(),
        "day": con.execute("SELECT d, w FROM top_day WHERE year(d) = ? ORDER BY d, score DESC", [year]).fetchall(),
    }
    around = dt.timedelta(190)
    return what, curves_and_groups(con, tops, dt.date(year, 1, 1) - around, dt.date(year, 12, 31) + around)


def curves_and_groups(con, tops, a, b):
    """Group the words of every column in tops, using the daily counts from a to b."""
    words = sorted({w for rows in tops.values() for _, w in rows})
    days = con.execute("SELECT d, total FROM days WHERE d BETWEEN ? AND ? ORDER BY d", [a, b]).fetchall()
    con.execute("CREATE TEMP TABLE pos AS SELECT id, i FROM (SELECT unnest(?::VARCHAR[]) AS w, "
                "unnest(range(len(?::VARCHAR[]))) AS i) JOIN vocab USING (w)", [words, words])
    got = con.execute("SELECT i, datediff('day', ?::DATE, d) AS j, n FROM counts JOIN pos USING (id) "
                      "WHERE d BETWEEN ? AND ?", [a, a, b]).fetchnumpy()
    con.close()
    # square root of the rate: keeps one huge day from hiding the rest of the curve
    total = np.zeros((b - a).days + 1)
    for d, n in days:
        total[(d - a).days] = n
    M = np.zeros((len(words), len(total)), np.float32)
    M[np.asarray(got["i"]), np.asarray(got["j"])] = np.asarray(got["n"])
    out, row = [], {w: i for i, w in enumerate(words)}
    for level, rows in tops.items():
        columns = {}
        for t, w in rows:
            columns.setdefault(t, []).append(w)
        for t, ws in columns.items():
            first, last = span(level, t)
            lo = max(0, (first - a).days - PAD[level])
            hi = min(len(total), (last - a).days + PAD[level] + 1)
            X, T = M[[row[w] for w in ws], lo:hi], total[lo:hi]
            if level in YEARS:            # weekly curve: enough detail, less noise
                n = X.shape[1] // 7 * 7
                X, T = X[:, :n].reshape(len(ws), -1, 7).sum(2), T[:n].reshape(-1, 7).sum(1)
            X = np.sqrt(1e5 * X[:, T > 0] / T[T > 0])
            key = first.isoformat()
            out += [(level, key, w, int(c)) for w, c in zip(ws, group(X.astype(float)))]
    return out


if __name__ == "__main__":
    years = [int(y) for y in sys.argv[1:]] or list(range(1944, 2023))
    jobs = [(l, t) for l in ("decade", "five") for t in range(1940, 2023, YEARS[l])
            if len(sys.argv) == 1 or any(t <= y < t + YEARS[l] for y in years)] + years
    t0, rows = time.time(), []
    with mp.Pool(5) as pool:
        for i, (_, out) in enumerate(pool.imap_unordered(job, jobs, chunksize=1), 1):
            rows += out
            if i % 10 == 0:
                print(f"{time.time() - t0:5.0f}s  {i}/{len(jobs)}", flush=True)
    if len(sys.argv) > 1:                 # trial run: print instead of saving
        for level in ("decade", "five", "year", "quarter", "month"):
            for key in dict.fromkeys(k for l, k, _, _ in rows if l == level):
                g = {}
                for l, k, w, c in rows:
                    if (l, k) == (level, key):
                        g.setdefault(c, []).append(w)
                print(level, key, " | ".join(" ".join(ws) for ws in g.values()))
        print(f"{time.time() - t0:.0f}s")
        sys.exit()
    tsv = HERE / "data/stories.tsv"
    tsv.write_text("".join(f"{l}\t{k}\t{w}\t{c}\n" for l, k, w, c in rows), encoding="utf-8")
    con = duckdb.connect(DB)
    con.execute(f"""CREATE OR REPLACE TABLE stories AS SELECT * FROM read_csv('{tsv}', delim='\t', header=false, quote='',
        columns={{'level': 'VARCHAR', 'first': 'DATE', 'w': 'VARCHAR', 'c': 'INT'}})""")
    con.close()
    tsv.unlink()
    print(f"{time.time() - t0:.0f}s  {len(rows)} words grouped")
