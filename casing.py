"""Give words their capitals back: "trump" -> "Trump", "onu" -> "ONU".

The dataset is all lowercase. Rules, in order:
  1. the hand-made lists in words/ (acronyms, names that are also common words, recent common words)
  2. words/seen_2016.txt: the spelling most used in the newspaper articles of 2016 kept by v1
  3. a word missing from words/french.txt is taken for a name
"""
import functools
import pathlib
import re

HERE = pathlib.Path(__file__).parent


def read_list(name):
    """Words of words/<name>.txt, separated by spaces or line breaks; lines starting with # are comments."""
    lines = (HERE / f"words/{name}.txt").read_text(encoding="utf-8").splitlines()
    return {w for line in lines if not line.startswith("#") for w in line.split()}


ACRONYMS = read_list("acronyms")
NAMES = read_list("names")
COMMON = read_list("common")
SPECIAL = {w.lower(): w for w in read_list("special")}
HIDDEN = read_list("hidden")              # used by export.py
OE_WORDS = read_list("oe")                # used by export.py
ROMAN = re.compile(r"(x{0,3})(ix|iv|v?i{0,3})")
COMMON_ENDING = re.compile(r".{4,}(istes?|ismes?|isations?|iennes?|iens|phobes?|phobie|logues?|logie|graphie|ements?|"
                           r".{2}(tions?|ités?|iques|ants|aires|eurs|ées|isés?|ables|uel(le)?s?|ais|aises?)|trices?|euses?|ateurs?|ologiques?|matiques?|istiques?|nautes?|cides?|homa(l|le|les|ux))")


def make_caser():
    french = read_list("french") | COMMON
    seen = {w.lower(): w for w in read_list("seen_2016")}

    @functools.cache
    def label(w):
        if w in SPECIAL:
            return SPECIAL[w]
        if w in ACRONYMS:
            return w.upper()
        if w in NAMES:
            return w[0].upper() + w[1:]
        if w in COMMON:
            return w
        known = w in french
        if not known and ROMAN.fullmatch(w):
            return w.upper()
        if w in seen:
            return seen[w]
        if known:
            return w
        for end in ("s", "e", "es", "x"):      # plural or feminine of a French word
            if w.endswith(end) and len(w) - len(end) >= 4 and w[:-len(end)] in french:
                return w
        if COMMON_ENDING.fullmatch(w):
            return w
        if len(w) <= 5 and not re.search(r"[aeiouyà-ÿœ]", w):
            return w.upper()
        return "-".join(p[:1].upper() + p[1:] for p in w.split("-"))

    return label


if __name__ == "__main__":
    import sys
    label = make_caser()
    print(" ".join(label(w) for w in sys.argv[1:] or sys.stdin.read().split()))
