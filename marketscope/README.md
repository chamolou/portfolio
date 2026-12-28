# MarketScope

Simulateur de scalping (S&P 500, Nasdaq 100, or) : on rejoue de vraies séances minute par minute, avec de l'argent fictif.

- `engine.js` : niveaux de liquidité, BOS, FVG, checklist en 6 étapes. Chaque élément porte l'heure à laquelle on pouvait le connaître.
- `sim.js` : ordres fictifs, coûts, sortie partielle, stop suiveur, limites de perte, parcours de chaque trade, statistiques.
- `news.js` : dates de la Fed, de l'inflation et de l'emploi. `quiz.js` : questions tirées des vraies séances.
- `ai.js` : ce qui est demandé à Claude (avis sur un trade, coach du journal) et la lecture de ses réponses.
- `chart.js` : graphiques en bougies. `app.js`, `index.html`, `style.css` : la page.
- `stats.json` : résultat de la checklist et de la règle « forte journée » (`mom`) sur tout l'historique.

## Données

Les cotations ne sont pas dans le dépôt (licence du fournisseur). `pack_data.py` crée `data/` à partir d'un fichier `.npz`
de bougies 1 minute. `daily.csv` contient les clôtures journalières (`date,spx,ndx,gold`) du signal lent.

    python3 pack_data.py bougies.npz data
    node test/sim.js              # compte fictif
    node test/causal.js data      # aucun signal n'utilise l'avenir
    node test/quiz.js data        # chaque réponse du quiz est revérifiée
    node test/stats.js data       # recalcule stats.json (checklist), puis :
    node test/momentum.js data    # y ajoute la règle « forte journée »
    python3 -m http.server        # puis ouvrir la page

## Nouvelles séances

`update.py` lit les prix 1 minute de Yahoo Finance et prépare un fichier par séance complète, plus `jour.json` (liste des
séances et clôtures journalières). Une tâche programmée le lance chaque soir de semaine et écrit le résultat dans la base
de l'artefact : `seances/<date>` et `infos/jour`. Yahoo ne garde que quatre semaines de prix 1 minute.

    python3 update.py sortie [jour.json déjà enregistré]

Le journal est gardé dans le navigateur, ou dans la base privée de l'artefact quand la page est publiée sur claude.ai.

Outil d'entraînement, pas un conseil d'investissement. Appliquée seule, la checklist gagne 48 à 49 % du temps, comme le hasard.
