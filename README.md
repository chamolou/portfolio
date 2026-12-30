# Portfolio — Yaw Okyere Darko

Portfolio de design et de création web de Yaw Okyere Darko. Site statique en HTML, CSS et JavaScript, sans build ni dépendance à installer : on l'ouvre dans un navigateur.

## Ce que fait le site

- **Accueil** — titre « PORTFOLIO », carrousel infini des huit projets (glisser, molette ou clic pour ouvrir un projet) et un bouton **EXPLORE** qui bascule vers une grille de visuels. Au survol d'une carte de la grille, elle grossit légèrement.
- **Intro** — un écran d'intro s'affiche au premier chargement d'une session, puis la page se révèle en cascade. Les cartes du carrousel montent depuis le bas.
- **Pages projet** — chaque projet a sa page avec animations au scroll (GSAP + ScrollTrigger) et une galerie d'images en lightbox.
- **Transitions** — fondu entre les pages.
- **Défilement fluide** — la molette est lissée sur toutes les pages (Lenis) et reste synchronisée avec les animations au scroll. Le scroll tactile reste natif, et l'option « réduire les animations » du système désactive le lissage.
- **Responsive** — jusqu'à 1024 px de large, l'accueil affiche directement la grille (pas de carrousel ni d'EXPLORE) et le défilement épinglé des pages projet est désactivé. Sur mobile, le bouton « visit site » ouvre les maquettes Guggenheim (voir plus bas), Willems Namêche et Contretype, adaptées au mobile ; les autres maquettes affichent un message invitant à les ouvrir sur ordinateur.

## Projets présentés

| Projet | Page | Description |
| --- | --- | --- |
| Guggenheim × Frank Lloyd Wright | [guggenhiem/](guggenhiem/guggenheime.html) | Projet scolaire : site, livre, boîte, affiche et objet inspirés de l'architecte. |
| AgroVida × Uddan IT | [agro-vida/](agro-vida/agro_vida.html) | Stage : logo, site web et supports de présentation d'une plateforme mobile pour agriculteurs. |
| Ian Campo | [ian-campo/](ian-campo/ian_campo.html) | Photographe d'architecture brutaliste (page vers son site). |
| Control × Remedy Entertainment | [control/](control/control.html) | Projet scolaire (SIPS5) : maquette de site, pictogrammes, packaging/CD et motion autour du jeu. |
| BISH.OP | [Bish.op/](Bish.op/bish_op.html) | Réalisateur et photographe : galerie et maquette de site. |
| Messi 15.1 × adidas | [messi/](messi/messi.html) | Analyse du jeu de Messi et de son influence sur la chaussure adidas Messi 15.1. |
| Willems Namêche | [willems-nameche/](willems-nameche/willems_nameche.html) | Proposition de refonte pour une menuiserie de Seraing : logo, identité visuelle et site de dix pages. |
| Contretype | [contretype/](contretype/contretype.html) | Refonte conceptuelle non officielle du site d'un centre d'art photo à Bruxelles, pensée comme une chambre noire : site de 44 pages. |

Le bouton « visite site » de chaque page ouvre soit une maquette hébergée dans le dépôt (sous-dossiers de chaque projet, certaines en three.js / WebGL avec GSAP ScrollSmoother), soit le site réel (AgroVida, Ian Campo).

## Maquette Guggenheim × Frank Lloyd Wright

Site d'exposition virtuelle consacré à Frank Lloyd Wright, dans [`guggenhiem/yaw-okyere-darko-6g-sips6/`](guggenhiem/yaw-okyere-darko-6g-sips6/index.html). Deux pages : l'accueil (`index.html`) et la page About / Contact (`index3.html`).

- **Intro** — écran « Architecture is Life » ; le bouton **EXPLORE** révèle l'accueil (traits, cercle, photo, étoile qui tourne).
- **Photo de l'accueil** — sur desktop, les photos défilent au survol ; sur tablette et téléphone, elles défilent seules (une par seconde), seulement quand l'image est à l'écran.
- **Étoile → galerie** — au scroll, l'étoile grandit en tournant ; la galerie « The Spaces He Shapes » apparaît dès que l'étoile couvre tout l'écran (calculé à partir de ses quatre barres et de sa rotation).
- **Projets** — Gordon House, Fallingwater et le Guggenheim, ouverts depuis la galerie (bouton flèche pour changer d'image, clic sur l'image pour ouvrir).
- **Thème « in white » / « in black »** — le thème actif est souligné d'un trait qui se redessine au changement ; le choix est gardé en navigant entre les pages (`localStorage`).
- **Navigation** — **GALLERY** mène directement à la galerie sans rejouer l'intro, depuis un projet ou depuis la page About.
- **Responsive** — tout le responsive est dans `responsive.css` et `responsive3.css`, dans des media queries jusqu'à 1024 px : le desktop n'est pas modifié. Les traits se rejoignent d'une section à l'autre et s'arrêtent au premier trait qu'ils croisent. Sur téléphone, la photo de l'accueil est en paysage et centrée, MAIN / WORK / CONTACT sont sur une ligne, et le logo de la première section est retiré. Une disposition dédiée gère le téléphone à l'horizontale.

La maquette utilise sa propre copie de GSAP 3.11.3 avec ScrollTrigger et ScrollSmoother (fichiers locaux), SplitText 3.13 (jsDelivr) et la police Raleway (Google Fonts).

## Stack

- HTML5, CSS3, JavaScript sans framework
- [GSAP](https://gsap.com/) 3.12.5 et ScrollTrigger, chargés depuis cdnjs sur les pages projet
- [Lenis](https://lenis.darkroom.engineering/) 1.3.26 pour le défilement fluide, en fichier local (`shared/lenis.min.js`) : il garde le scroll natif, donc ScrollTrigger et les pins fonctionnent sans changement
- three.js dans certaines maquettes de projet (fichiers inclus dans le dépôt)
- Polices : Inter et Sofia Sans Condensed (Google Fonts), Druk Trial et Impact (cdnfonts), Neue Haas Display (onlinewebfonts)

## Lancer en local

```bash
git clone https://github.com/chamolou/portfolio.git
cd portfolio
python3 -m http.server 8000
```

Puis ouvrir <http://localhost:8000>. L'extension VS Code Live Server fonctionne aussi (port 5503 déjà configuré dans `.vscode/settings.json`).

L'intro ne s'affiche qu'une fois par session de navigateur : pour la revoir, ouvrir le site dans un nouvel onglet ou en navigation privée.

## Structure

```
.
├── index.html, index.css, index.js   Accueil : intro, carrousel, grille EXPLORE
├── about/                            Page À propos
├── project/                          Galerie de visuels (lightbox)
├── guggenhiem/  agro-vida/  ian-campo/
│   control/  Bish.op/  messi/
│   willems-nameche/  contretype/    Une page par projet + maquettes associées
│                                     (maquette Guggenheim : guggenhiem/yaw-okyere-darko-6g-sips6/)
├── shared/                           CSS/JS communs : transitions de page, intro,
│                                     responsive, lightbox, défilement fluide (Lenis),
│                                     défilement des pages projet
├── assets/explore/                   Visuels de la grille EXPLORE
└── docs/                             One-pager de présentation
```

## Crédits

Les marques, jeux et artistes cités (adidas, Remedy Entertainment, Ian Campo, BISH.OP, Frank Lloyd Wright, Contretype, etc.) appartiennent à leurs propriétaires respectifs ; les projets présentés sont des travaux scolaires ou personnels.
