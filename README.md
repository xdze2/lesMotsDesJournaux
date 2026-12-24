# LMdJx, les mots des journaux

De quoi parlait-on la semaine dernière ? L'actualité va vite, et on oublie. Ce projet propose de prendre du recul :
un mur de mots montre, période par période, ceux que les journaux ont employés plus que d'habitude.

## v2 : *Le Monde*, 1944–2022

![Le mur de mots, année par année, à partir de 1968](screenshots/v2_wall.webp)

Une colonne par période, de 10 ans à un seul jour. Plus un mot est grand et contrasté, plus son emploi est inhabituel
à ce moment-là. Les mots d'une même histoire se suivent.

Un clic sur un mot trace sa courbe depuis 1945 :

![Les courbes de « Algérie », « Vietnam » et « Irak »](screenshots/v2_curves.webp)

Un menu permet de ne garder qu'une catégorie (politique, monde, économie, justice, catastrophes, sport, culture, sciences) :

![Les mots du sport, à partir de 1998](screenshots/v2_sport.webp)

Le site est statique (HTML et JavaScript, sans librairie) ; les données sont préparées en Python avec DuckDB.
Installation et fonctionnement : [v2/README.md](v2/README.md).

Données : [1gram_lemonde](https://huggingface.co/datasets/regicid/1gram_lemonde), de l'équipe de
[Gallicagram](https://www.gallicagram.com/), sous licence
[CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.fr) (pas d'usage commercial).
Ce projet n'est pas lié au journal *Le Monde*.

## v1 : les flux RSS, 2016–2017

![La première version, en avril 2016, pendant les Panama Papers](screenshots/v1.webp)

La première version suivait au jour le jour les flux RSS des quotidiens français, avec la même question : ne parle-t-on
pas toujours de la même chose ? Son code est à la racine du dépôt et dans `web/`. La v2 utilise encore ses articles de 2016
(`dataRssAvant6avril`) et sa liste de mots (`listesMots_fr`) pour retrouver les majuscules.

<details>
<summary>Notes de la v1 : librairies, idées, liens</summary>

### Librairies utilisées
#### Javascript
* scroll Sly: http://darsa.in/sly/examples/horizontal.html
* Bin packing with Packer: https://github.com/jakesgordon/bin-packing
* Time series graph: http://metricsgraphicsjs.org/
* Dynamic auto complete input:
jstayton.github.io/jquery-manifest
http://jstayton.github.io/jquery-marcopolo/

#### Python
* RSS: feedparser
* ELeVE (segmentation des mots): see https://github.com/kodexlab/eleve
* SqLite3

### To Do

#### Wordspack
* Infinite scroll: load day on the fly, load a particular day
* Plusieurs niveauw de zoom: Grp. by week/month

#### Data process
* Sauvegarder les données brutes dans plusieurs fichiers, ou DB
* Chercher les doublons dans DB.posts

#### Ngramviewer
* Zoom sur la courbe, selection d'une plage de date
* Solution pour filtrer AND.OR  ( pick a color )

#### Nouvelles Fct. possibles
* Mots autour d'un mot (qu'est ce que l'on dit de .. ?)
* Filtrer par source
* Cluster for each day, ngram similarity, cluster glissant...

### Pour la suite
Highlight
http://www.jquery.info/scripts/SearchHighlight/demo_en.html
http://bartaz.github.io/sandbox.js/jquery.highlight.html

Time picker/slider
http://marcneuwirth.com/blog/2010/02/21/using-a-jquery-ui-slider-to-select-a-time-range/

CrossFilter
http://square.github.io/crossfilter/

* Detect gram in ngram : "vache" < "vache folle"
* Detect "Nuit Debout" < "Nuit debout"

</details>
