"""Step 1: clean the raw 1-grams into a compact DuckDB file (data/work.duckdb).

raw parquet: n, gram, annee, mois, jour  (270M rows, Le Monde 1944-2022)
tables:      vocab(id, w, total)   counts(id, d, n)   days(d, total)
"""
import pathlib
import time

import duckdb

HERE = pathlib.Path(__file__).parent
MIN_TOTAL = 60  # drop words seen fewer times than this in 78 years (mostly typos)

db_path = HERE / "data/work.duckdb"
db_path.unlink(missing_ok=True)
con = duckdb.connect(str(db_path))
con.execute("SET memory_limit='9GB'; SET threads=6; SET preserve_insertion_order=false")
t0 = time.time()


def step(name, sql):
    con.execute(sql)
    print(f"{time.time() - t0:6.0f}s  {name}", flush=True)


# "l'europe", "d'europe" and "europe" are the same word; "aujourd'hui" stays whole.
ELISION = r"^(l|d|qu|n|s|j|m|t|c|jusqu|lorsqu|puisqu|quoiqu)''+"  # '' is an escaped quote in SQL
step("read + strip elisions", f"""
    CREATE TEMP TABLE forms AS
    SELECT gram, trim(regexp_replace(gram, '{ELISION}', ''), '''') AS w, sum(n) AS total
    FROM '{HERE}/data/lemonde_1gram.parquet' GROUP BY gram""")
# Capitals lost their accent ("Etat" -> "etat") and "œ" was dropped by the tokenizer ("œuvre" -> "uvre").
con.execute("""CREATE TEMP TABLE sums AS SELECT w, sum(total) AS total FROM forms GROUP BY w""")
con.execute("""CREATE TEMP TABLE fix AS
    SELECT a.w AS bad, b.w AS good FROM sums a JOIN sums b ON b.w = 'é' || substr(a.w, 2)
    WHERE a.w LIKE 'e%' AND length(a.w) > 3 AND b.total > a.total""")
con.execute("""INSERT INTO fix VALUES ('ile', 'île'), ('iles', 'îles'), ('uvre', 'œuvre'), ('uvres', 'œuvres'),
    ('oeuvre', 'œuvre'), ('oeuvres', 'œuvres'), ('laicité', 'laïcité'), ('laique', 'laïque'), ('laiques', 'laïques')""")
# here the wrong form is the frequent one, because the word almost always starts with a capital
con.execute("""INSERT INTO fix SELECT w, 'é' || substr(w, 2) FROM (SELECT unnest(['etats', 'egypte', 'elysée',
    'elysées', 'ecosse', 'edouard', 'equateur', 'ethiopie', 'eric', 'emile', 'etienne', 'erythrée', 'elisabeth',
    'elisabethville', 'evian', 'emilie', 'eliane', 'edith', 'elie', 'edgar', 'epinay', 'evry']) AS w)
    WHERE w NOT IN (SELECT bad FROM fix) AND w NOT IN ('edgar', 'elie')""")
# around 1987 the text lost its î, ï and ë: "connaitre", "haiti"
con.execute("""INSERT INTO fix SELECT a.w, arg_max(b.w, b.total) FROM sums a
    JOIN sums b ON a.w = translate(b.w, 'îïë', 'iie') AND a.w <> b.w AND b.total > a.total
    WHERE length(a.w) > 3 AND a.w NOT IN (SELECT bad FROM fix) GROUP BY a.w""")
con.execute("UPDATE forms SET w = fix.good FROM fix WHERE forms.w = fix.bad")
print(con.execute("SELECT bad FROM fix JOIN sums ON w = bad ORDER BY total DESC LIMIT 60").fetchall())
step("vocabulary", f"""
    CREATE TABLE vocab AS
    SELECT row_number() OVER (ORDER BY total DESC)::INT AS id, w, total
    FROM (SELECT w, sum(total)::BIGINT AS total FROM forms
          WHERE length(w) > 1 AND NOT regexp_matches(w, '[0-9]')
          GROUP BY w HAVING sum(total) >= {MIN_TOTAL})""")
step("form -> id", "CREATE TEMP TABLE ids AS SELECT gram, id FROM forms JOIN vocab USING (w)")
step("daily counts", f"""
    CREATE TABLE counts AS
    SELECT id, try_cast(printf('%04d-%02d-%02d', annee, mois, jour) AS DATE) AS d, sum(n)::INT AS n
    FROM '{HERE}/data/lemonde_1gram.parquet' JOIN ids USING (gram)
    WHERE try_cast(printf('%04d-%02d-%02d', annee, mois, jour) AS DATE) IS NOT NULL
    GROUP BY ALL""")
step("daily totals", "CREATE TABLE days AS SELECT d, sum(n)::BIGINT AS total FROM counts GROUP BY d")
print(con.execute("SELECT count(*), sum(total) FROM vocab").fetchall(),
      con.execute("SELECT count(*), min(d), max(d) FROM days").fetchall(),
      con.execute("SELECT count(*) FROM counts").fetchall())
con.close()
