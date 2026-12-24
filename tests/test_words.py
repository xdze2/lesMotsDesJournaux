"""Quick tests, without the dataset: uv run python -m unittest"""
import datetime as dt
import pathlib
import re
import shutil
import subprocess
import unittest

import categories
import periods
from casing import make_caser
from shard import shard

ROOT = pathlib.Path(__file__).parent.parent


class Casing(unittest.TestCase):
    def test_labels(self):
        label = make_caser()
        for expected in ("Trump", "ONU", "Cannes", "foulard", "Covid", "iPhone", "XIXe", "euro", "Hamas", "œuvre"):
            self.assertEqual(label(expected.lower()), expected)


class Categories(unittest.TestCase):
    table = {"séisme": "X", "tsunami": "X", "japon": "M", "nucléaire": "MT", "le": "", "vélo": "S"}

    def test_story_completes_the_list(self):
        got = categories.of_story(["séisme", "tsunami", "japon", "nucléaire", "iode", "le"], self.table)
        self.assertEqual(got, {"séisme": "X", "tsunami": "X", "japon": "MX", "nucléaire": "X", "iode": "X", "le": ""})

    def test_word_alone(self):
        self.assertEqual(categories.of_story(["vélo"], self.table), {"vélo": "S"})
        self.assertEqual(categories.of_story(["inconnu"], self.table), {"inconnu": ""})

    def test_file(self):
        self.assertGreater(len(categories.load()), 7000)       # also fails on an unknown category name


class Periods(unittest.TestCase):
    def test_span_and_key(self):
        for level, t, first, last, key in [
                ("decade", 1980, (1980, 1, 1), (1989, 12, 31), "1980"),
                ("quarter", 1980 * 4 + 3, (1980, 10, 1), (1980, 12, 31), "1980-10"),
                ("month", 1980 * 12 + 1, (1980, 2, 1), (1980, 2, 29), "1980-02"),
                ("week", 1, (1944, 12, 25), (1944, 12, 31), "1944-12-25"),
                ("day", dt.date(1980, 5, 1), (1980, 5, 1), (1980, 5, 1), "1980-05-01")]:
            self.assertEqual(periods.span(level, t), (dt.date(*first), dt.date(*last)))
            self.assertEqual(periods.key(level, t), key)


class SameInPythonAndJavaScript(unittest.TestCase):
    def test_levels(self):
        js = re.search(r"const LEVELS = \[(.*?)\]", (ROOT / "site/app.js").read_text(encoding="utf-8")).group(1)
        self.assertEqual(re.findall(r'"(\w+)"', js), periods.LEVELS)

    @unittest.skipUnless(shutil.which("node"), "needs Node.js")
    def test_shard(self):
        words = ["Trump", "ONU", "œuvre", "États", "Seleçao", "constitutionnellement"]
        script = f"import('{(ROOT / 'site/shard.js').as_uri()}').then(m => console.log({words}.map(w => m.shardOf(w, 512)).join()))"
        out = subprocess.run(["node", "-e", script], capture_output=True, text=True, check=True).stdout
        self.assertEqual([int(n) for n in out.split(",")], [shard(w, 512) for w in words])
