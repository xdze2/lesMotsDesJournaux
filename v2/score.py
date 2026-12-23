"""Step 2: for each year / month / week / day, find the words that stand out.

A word stands out when it is used more than expected from the PREVIOUS period
(12 months, or 5 years at the year level), so a past column never changes.
    expected = reference rate x words printed in the period
    score    = sqrt(2 (n ln(n/expected) - (n - expected)))   ~ number of standard deviations
Results go to data/work.duckdb, tables top_year, top_month, top_week, top_day.
"""
import pathlib
import time

import duckdb

HERE = pathlib.Path(__file__).parent
con = duckdb.connect(str(HERE / "data/work.duckdb"))
con.execute("SET memory_limit='9GB'; SET threads=6; SET preserve_insertion_order=false")
t0 = time.time()

MONDAY = "DATE '1944-12-18'"
CALENDAR = """janvier février fevrier mars avril mai juin juillet août aout septembre octobre novembre
décembre decembre lundi mardi mercredi jeudi vendredi samedi dimanche""".split()
# leftovers of web pages, section headings, sports results and broken words
LAYOUT = """div expr vot fr http https www com html the to that we and of in is for qu rubrique retrouvez lire
ur urs féd réf rép fd ve ud min sec pts mme mm nos vos blog abonnés""".split()

#        level   integer period index        ref  min_n  min days  min ratio  kept words
LEVELS = {
    "year":  ("year(d)",                      5,   60,    25,       1.5,       110),
    "month": ("year(d)*12 + month(d) - 1",    12,  20,    4,        1.5,       90),
    "week":  (f"datediff('day', {MONDAY}, d) // 7", 52, 10, 3,      2.0,       70),
}
SCORE = "sqrt(greatest(0, 2*(n*ln(n/e) - (n - e))))"


def log(msg):
    print(f"{time.time() - t0:6.0f}s  {msg}", flush=True)


con.execute("CREATE OR REPLACE TEMP TABLE banned AS SELECT unnest(?::VARCHAR[]) AS w", [CALENDAR + LAYOUT])

for level, (index, ref, min_n, min_days, min_ratio, keep) in LEVELS.items():
    con.execute(f"""
        CREATE OR REPLACE TEMP TABLE tot AS
        SELECT t, total, sum(total) OVER (ORDER BY t RANGE BETWEEN {ref} PRECEDING AND 1 PRECEDING) AS ref_total
        FROM (SELECT {index} AS t, sum(total) AS total FROM days GROUP BY 1)""")
    con.execute(f"""
        CREATE OR REPLACE TEMP TABLE agg_{level} AS
        SELECT id, t, n, nd,
               coalesce(sum(n) OVER (PARTITION BY id ORDER BY t RANGE BETWEEN {ref} PRECEDING AND 1 PRECEDING), 0) AS ref_n
        FROM (SELECT id, {index} AS t, sum(n) AS n, count(*) AS nd FROM counts GROUP BY ALL)""")
    con.execute(f"""
        CREATE OR REPLACE TABLE top_{level} AS
        SELECT t, w, n, e, {SCORE} AS score FROM (
            SELECT t, w, n, nd, (ref_n + 1) * tot.total / ref_total AS e
            FROM agg_{level} JOIN tot USING (t) JOIN vocab USING (id)
            WHERE n >= {min_n} AND nd >= {min_days} AND ref_total > 0 AND w NOT IN (FROM banned))
        WHERE n / e >= {min_ratio}
        QUALIFY row_number() OVER (PARTITION BY t ORDER BY score DESC) <= {keep}""")
    log(f"{level}: " + str(con.execute(f"SELECT count(*), count(DISTINCT t), count(DISTINCT w) FROM top_{level}").fetchone()))

# Day: same reference as its week. One long article can fill a day with its own words,
# so a word must also appear on another day of the surrounding week.
con.execute(f"""
    CREATE OR REPLACE TABLE top_day AS
    SELECT d, w, n, e, {SCORE} AS score FROM (
        SELECT c.d, v.w, c.n, (a.ref_n + 1) * dd.total / tot.ref_total AS e
        FROM counts c
        JOIN agg_week a ON a.id = c.id AND a.t = datediff('day', {MONDAY}, c.d) // 7
        JOIN tot ON tot.t = a.t JOIN days dd ON dd.d = c.d JOIN vocab v ON v.id = c.id
        WHERE c.n >= 5 AND a.nd >= 2 AND tot.ref_total > 0 AND v.w NOT IN (FROM banned))
    WHERE n / e >= 3
    QUALIFY row_number() OVER (PARTITION BY d ORDER BY score DESC) <= 50""")
log("day: " + str(con.execute("SELECT count(*), count(DISTINCT d), count(DISTINCT w) FROM top_day").fetchone()))
con.close()
