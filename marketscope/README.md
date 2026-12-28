# MarketScope

Simulateur de scalping (S&P 500, Nasdaq 100, or) : on rejoue de vraies séances minute par minute, avec de l'argent fictif.

- `engine.js` : niveaux de liquidité, BOS, FVG, checklist en 6 étapes. Chaque élément porte l'heure à laquelle on pouvait le connaître.
- `sim.js` : ordres fictifs, coûts, limites de perte, statistiques du journal.
- `chart.js` : graphiques en bougies. `app.js`, `index.html`, `style.css` : la page.
- `stats.json` : résultat de la checklist appliquée à tout l'historique, à côté d'entrées au hasard.

## Données

Les cotations ne sont pas dans le dépôt (licence du fournisseur). `pack_data.py` crée `data/` à partir d'un fichier `.npz`
de bougies 1 minute. `daily.csv` contient les clôtures journalières (`date,spx,ndx,gold`) du signal lent.

    python3 pack_data.py bougies.npz data
    node test/sim.js              # compte fictif
    node test/causal.js data      # aucun signal n'utilise l'avenir
    node test/stats.js data       # recalcule stats.json
    python3 -m http.server        # puis ouvrir la page

Le journal est gardé dans le navigateur, ou dans la base privée de l'artefact quand la page est publiée sur claude.ai.

Outil d'entraînement, pas un conseil d'investissement. Appliquée seule, la checklist gagne 48 à 49 % du temps, comme le hasard.
