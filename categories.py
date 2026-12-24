"""Categories of the words: politics, sport, disasters... (used by export.py)

categories.tsv gives one or more categories to each word. A story then settles the unclear cases. When most of its
words share a category ("tsunami", "séisme", "réacteurs"):
  - a word without category takes it, so the week and day walls need no list of their own
  - a word with several categories keeps only this one ("nucléaire")
  - a word with one other category gets it as well ("Japon")
"""
import collections
import pathlib

# [name in categories.tsv and in links, code in the JSON files, name in the menu]; the site reads them in config.json
CATEGORIES = [["politique", "P", "Politique"], ["monde", "M", "Monde"], ["economie", "E", "Économie"], ["justice", "J", "Justice"],
              ["catastrophe", "X", "Catastrophes"], ["sport", "S", "Sport"], ["culture", "C", "Culture"], ["science", "T", "Sciences"]]
CODES = {name: code for name, code, _ in CATEGORIES}


def load():
    table = {}
    for line in (pathlib.Path(__file__).parent / "categories.tsv").read_text(encoding="utf-8").splitlines():
        if not line.startswith("#"):
            word, names = line.split("\t")
            table[word] = "" if names == "-" else "".join(CODES[n] for n in names.split())
    return table


def of_story(words, table):
    """{word: codes} for the words of one story; "" = no category."""
    votes = collections.Counter()
    voters = [w for w in words if table.get(w)]
    for w in voters:
        for c in table[w]:
            votes[c] += 1 / len(table[w])
    main = ""
    # a disaster always brings in its country, politics and science: a third of the words is enough
    if sum("X" in table[w] for w in voters) >= max(2, len(voters) / 3):
        main = "X"
    elif len(voters) >= 2:
        c, n = votes.most_common(1)[0]
        if n > len(voters) / 2:
            main = c
    out = {}
    for w in words:
        own = table.get(w)
        if own is None or len(own) > 1:
            out[w] = main or own or ""
        else:
            out[w] = own + main if own and main != own else own
    return out
