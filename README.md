# LMdJx, les mots des journaux

**Voir le site : https://xdze2.github.io/lesMotsDesJournaux/**

De quoi parlait-on la semaine dernière ?

L'actualité va vite et on oublie la catastrophe de la veille.
Ce projet est une expérimentation pour prendre du recul, en créant une frise chronologique des mots de l'actualité.

Une première version (2016) utilisait les flux RSS des quotidiens français.
La seconde (2026) utilise les mots du journal *Le Monde*, de 1944 à 2022, publiés par l'équipe de
[Gallicagram](https://www.gallicagram.com/).

Le code de la v2 a été écrit avec l'aide de Claude Code (Opus 5.6). La génération du site n'utilise pas d'IA (LLM), sauf pour la
liste des catégories des mots (voir [Fonctionnement](#fonctionnement)).

![Le mur de mots, année par année, à partir de 1968](screenshots/v2_wall.webp)

Une colonne par période, de 10 ans à un seul jour. Plus un mot est grand et contrasté, plus son emploi est inhabituel
à ce moment-là. Les mots d'une même histoire se suivent.

Un clic sur un mot trace sa courbe depuis 1945 :

![Les courbes de « Algérie », « Vietnam » et « Irak »](screenshots/v2_curves.webp)

Un menu permet de ne garder qu'une catégorie (politique, monde, économie, justice, catastrophes, sport, culture, sciences) :

![Les mots du sport, à partir de 1998](screenshots/v2_sport.webp)

La page « À propos » du site ([site/a-propos.html](site/a-propos.html)) explique la méthode en détail.

## Installation

Le site est statique (HTML et JavaScript, sans librairie). Les données sont préparées en Python avec DuckDB :

```bash
./download.sh              # 1,7 Go, une seule fois
uv sync                    # une seule fois
uv run prepare.py          # nettoie les comptages bruts
uv run score.py            # trouve les mots inhabituels
uv run stories.py          # les groupe en histoires
uv run export.py           # écrit site/data/
python3 -m http.server 8893 --directory site    # http://localhost:8893
```

`site/data/` (220 Mo) n'est pas dans git : ces commandes le reconstruisent.

`./deploy.sh` publie `site/` avec ses données sur la branche `gh-pages` (GitHub Pages). Cette branche n'a qu'un seul commit,
remplacé à chaque fois, pour que le dépôt ne grossisse pas.

## Fonctionnement

- **Score** : chaque mot est comparé aux 12 mois précédents (5 ans pour la vue par année, 10 ans pour les vues de 5 et 10 ans ;
  les premières colonnes de ces deux vues sont comparées aux 10 années suivantes).
- **Histoires** : les mots dont les courbes montent et descendent ensemble (« Trump », « Donald ») sont groupés. Chaque mot de plus
  dans une histoire compte un peu moins, pour qu'un grand événement ne cache pas les autres.
- **Majuscules** : les données sont en minuscules. `casing.py` retrouve les majuscules avec les listes de `words/`
  (sigles, noms, mots français, orthographe des articles de presse de 2016) et quelques règles.
- **Catégories** : `categories.tsv` donne une ou plusieurs catégories à environ 7 400 mots. La liste a été écrite par une IA (Claude) et
  seulement vérifiée par échantillons : elle se corrige à la main, puis `uv run export.py walls` suffit. L'histoire d'un mot règle les cas
  ambigus et classe les mots absents de la liste (`categories.py`).
- **Mise en page** : dans une ligne, tous les mots ont la même hauteur, ou sont empilés dans un bloc de cette hauteur. `site/layout.js`
  choisit les lignes qui changent le moins la taille voulue des mots.

Tests : `uv run python -m unittest` (Node.js sert à vérifier que Python et JavaScript trouvent les mêmes fichiers de courbes).

Limites : des mots isolés seulement (pas de « Panama Papers »), quelques majuscules fausses, pas de titres d'articles.

## Données

[1gram_lemonde](https://huggingface.co/datasets/regicid/1gram_lemonde), de l'équipe de
[Gallicagram](https://www.gallicagram.com/), sous licence
[CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.fr) (pas d'usage commercial).
Ce projet n'est pas lié au journal *Le Monde*.

## La v1 : les flux RSS, 2016–2017

![La première version, en avril 2016, pendant les Panama Papers](screenshots/v1.webp)

La première version suivait au jour le jour les flux RSS des quotidiens français, avec la même question : ne parle-t-on
pas toujours de la même chose ? Son code et ses notes sont conservés dans le tag
[`v1`](https://github.com/xdze2/lesMotsDesJournaux/tree/v1).
