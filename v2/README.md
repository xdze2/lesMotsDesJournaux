# LMdJx v2, les mots des journaux

A wall of words from *Le Monde*, 1944–2022: one column per period: 10 years, 5 years, year, 3 months, month, week or day.
Each column shows the words used more than usual at that time, grouped by story.

- **Size and darkness**: together, how unusual the word is (a word enlarged to fill its line gets a bit paler), compared with the 12 months before (5 years for the year view,
  10 years for the 5- and 10-year views; the first of those columns is compared with the 10 years after).
- **Stories**: words whose daily curves rise and fall together ("Trump", "Donald") are grouped. Each extra word
  of a story counts a bit less, so one big event does not hide the others. Words of a story follow each other.
- **Capitals**: the dataset is all lowercase; `casing.py` restores them with a word list, the 2016 articles and rules.
- **Layout**: in a line all words have the same height, or are stacked in a block of that height, whose rows all
  have the same width. The font size makes each line fill the column; the spaces change only a little.
  `site/layout.js` picks the lines that change the word sizes least. Stacks prefer words of the same story; to mix
  the sizes, the least important lonely words are placed after big ones, so neighbours are not always related
  (`MIX = false` turns this off).

- **Categories**: `categories.tsv` gives one or more categories to about 7,400 words (all those of the 10-year, 5-year and
  year walls, and the frequent ones of the others). It was written by an AI model (Claude), not checked word by word: correct it by hand.
  The story of a word settles the unclear cases and labels the words that are not in the list (`categories.py`).
  Choosing a category fills the columns with its words only, taken further down the ranking than the normal wall (`more_*` tables).

## Run it

```bash
./download.sh                                   # 1.7 GB, once
uv venv && uv pip install duckdb==2.0.1 numpy==2.5.5 scipy==1.18.1    # once
.venv/bin/python prepare.py                     # clean the raw counts
.venv/bin/python score.py                       # find the words that stand out
.venv/bin/python stories.py                     # group them into stories
.venv/bin/python export.py                      # write site/data/ ("export.py walls": without the curves, after a change in categories.tsv)
python3 -m http.server 8893 --directory site    # open http://localhost:8893
```

The site is static: `site/` can be hosted anywhere.
`site/data/` is not in git: these commands rebuild it from the dataset, `categories.tsv`, and two folders kept from v1
(`dataRssAvant6avril`, `listesMots_fr`).

## Data

[regicid/1gram_lemonde](https://huggingface.co/datasets/regicid/1gram_lemonde), by the Gallicagram team,
licence **CC BY-NC 4.0**: credit them, no commercial use.

Limits: single words only (no "Panama Papers"), some wrong capitals, no article titles. In the day view, the icon beside the date opens that day in the archive of Le Monde.
