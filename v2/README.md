# Les mots des journaux, v2

A wall of words from *Le Monde*, 1944–2022: one column per year, month, week or day.
Each column shows the words used more than usual at that time.

## Run it

```bash
./download.sh                                   # 1.7 GB, once
uv venv && uv pip install duckdb                # once
.venv/bin/python prepare.py                     # clean the raw counts
.venv/bin/python score.py                       # find the words that stand out
.venv/bin/python export.py                      # write site/data/
python3 -m http.server 8893 --directory site    # open http://localhost:8893
```

The site is static: `site/` can be hosted anywhere.

## Data

[regicid/1gram_lemonde](https://huggingface.co/datasets/regicid/1gram_lemonde), by the Gallicagram team,
licence **CC BY-NC 4.0**: credit them, no commercial use.

Limits: single words only (no "panama papers"), lowercase, no article titles or links.
