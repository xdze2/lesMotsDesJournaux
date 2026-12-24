"""The seven levels of the wall, shared by score.py, stories.py and export.py.

A column is identified by its level and a period index t:
decade, five, year: the first year;  quarter: year * 4 + 0..3;  month: year * 12 + 0..11;
week: weeks since MONDAY;  day: the date itself.
"""
import datetime as dt

MONDAY = dt.date(1944, 12, 18)            # the first week with a paper
YEARS = {"decade": 10, "five": 5, "year": 1}
LEVELS = ["decade", "five", "year", "quarter", "month", "week", "day"]      # same names in app.js

# SQL: from a date d to its index t (1944 has only two weeks of paper: they go with 1945 in the longest periods)
INDEX = {
    "decade": "greatest(year(d), 1945) // 10 * 10",
    "five": "greatest(year(d), 1945) // 5 * 5",
    "year": "year(d)",
    "quarter": "year(d)*4 + quarter(d) - 1",
    "month": "year(d)*12 + month(d) - 1",
    "week": f"datediff('day', DATE '{MONDAY}', d) // 7",
}
# SQL: from an index t to the first day of the period
FIRST_DAY = {
    "decade": "make_date(t::INT, 1, 1)",
    "five": "make_date(t::INT, 1, 1)",
    "year": "make_date(t::INT, 1, 1)",
    "quarter": "make_date((t // 4)::INT, (t % 4 * 3 + 1)::INT, 1)",
    "month": "make_date((t // 12)::INT, (t % 12 + 1)::INT, 1)",
    "week": f"DATE '{MONDAY}' + 7 * t::INT",
    "day": "d",
}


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


def key(level, t):
    """Name of a column in the JSON files: "1980", "1980-04" or "1980-04-21"."""
    first = span(level, t)[0].isoformat()
    return first[:4] if level in YEARS else first[:7] if level in ("quarter", "month") else first
