# Marée Mortelle

![Marée Mortelle](captures/decor0.jpg)

Tower defense en 3D isométrique, écrit en Blood. Assets créés avec Blender.

## Le concept

Une île à abbaye au milieu d'une baie. À pleine mer, l'île est isolée : on bâtit.
À basse mer, le sable se découvre et les noyés sortent des épaves pour marcher vers l'abbaye.

- **La marée est le chemin.** Chaque marée descend plus bas que la précédente et ouvre de nouveaux passages.
  La jauge à droite montre le niveau de la mer et le seuil de chaque épave.
- **La mer est une arme.** Elle remonte à la fin de chaque vague et emporte les noyés encore sur le sable.
  Ralentir la horde (salière, cloche) fait gagner la mer.
- **La hauteur compte.** Une tour placée haut tire plus loin.
- **Les cloches attirent.** Une cloche sonne seule toutes les 20 secondes et détourne les noyés vers elle pendant 5 secondes.
- **Les murs arrêtent les tirs tendus.** Maisons et abbaye bloquent arbalète, baliste, orgue, phare et feu grégeois. Bombarde et trébuchet tirent par-dessus.
- **La marée part seule.** 60 secondes avant la première, 40 secondes avant les suivantes ; le bouton affiche le décompte.
- **L'île ternit pendant l'attaque.** Herbe et sapins grisent quand la mer descend, puis reverdissent.

Les marées s'enchaînent sans fin, toujours plus dures. L'abbaye a 20 points de vie : le but est de tenir le plus longtemps possible.

## Jouer

```powershell
blood build zombies.main -o build/mareemortelle.exe
```

```powershell
.\build\mareemortelle.exe
```

Le jeu se lance depuis le dossier du projet : il lit `assets/`.

### macOS

Sur Mac (Apple Silicon), le script construit `build/Marée Mortelle.app`, qui se lance par double-clic :

```sh
sh tools/app_mac.sh
```

Le rendu passe par Metal (`vendor/ui/mac`) et le son par AVFoundation (`mac/son_mac.m`). L'application garde la progression dans `~/Library/Application Support/Marée Mortelle`. Au trackpad : deux doigts ou pincement pour zoomer.

| Touche | Action |
| --- | --- |
| 1 à 4 | choisir arbalète, bombarde, salière, cloche |
| clic gauche | bâtir, sélectionner une tour |
| glisser (bouton gauche) | tourner la vue (horizontal), l'incliner (vertical) |
| clic droit, Échap | annuler |
| clic droit glissé | déplacer la vue |
| M | lancer la marée basse |
| Clic sur une tour | ouvre son menu : améliorer ou vendre |
| U, X | améliorer, vendre : sur la tour survolée, sinon sur la tour sélectionnée |
| Clic sur une tour | la sélectionne |
| F | vitesse ×1, ×2, ×3 |
| Q, E | tourner la vue au clavier |
| molette, flèches | zoom, déplacement |


### Navigateur

Le même code Blood se compile en WebAssembly ; la page n'ajoute que ce qui est propre au navigateur (dessin WebGL2 de la scène, son par Web Audio, progression gardée dans le stockage local).

```sh
brew install llvm lld ffmpeg   # une fois : clang et wasm-ld pour le WebAssembly, ffmpeg pour compresser les sons
sh tools/web.sh                # fabrique build/web
python3 -m http.server 8124 --directory build/web
```

Puis ouvrir <http://localhost:8124>. `web.blood` expose le jeu à la page, `web/` contient la page, `vendor/ui_web` est l'hôte navigateur de Blood.

## Les fichiers

| Fichier | Rôle |
| --- | --- |
| `main.blood` | point d'entrée : chargement des assets, lancement de la fenêtre |
| `banc.blood` | point d'entrée du banc d'essai |
| `jeu_tests.blood` | tests des règles, de la rotation et simulation des marées |
| `robot_tests.blood` | robot joueur qui mesure l'équilibrage en simulant ses achats |
| `web.blood` | hôte navigateur (WebAssembly), voir « Navigateur » |
| **`donnees/`** | **tables d'équilibrage et textes : aucun calcul de jeu** |
| `donnees/armes.blood` | armes : prix, portée, dégâts, cadence, paliers, déblocage |
| `donnees/noyes.blood` | noyés : vie, vitesse, prime, dégâts à l'abbaye |
| `donnees/vagues.blood` | marées : niveau de basse mer, durées, effectifs |
| `donnees/economie.blood` | écus de départ, vie de l'abbaye, vente, surcoût, améliorations, reliquaires |
| `donnees/decors.blood` | nombre de décors, vie des noyés par décor |
| `donnees/textes.blood` | noms et descriptions des décors, des noyés et des armes |
| **`etat/`** | **état partagé** |
| `etat/jeu.blood` | constantes de grille, phases, structures, `Game` |
| `etat/modeles.blood` | types des modèles 3D et des sprites |
| **`regles/`** | **règles du jeu : n'appellent ni `rendu/` ni `app/`** |
| `regles/terrain.blood` | hauteur, cases, lecture d'une carte (`load_map`) |
| `regles/chemins.blood` | champ de distances vers l'abbaye, aperçu du parcours |
| `regles/economie.blood` | prix, améliorations, reliquaires, niveaux, déblocages |
| `regles/construction.blood` | poser, améliorer, vendre une tour, sonner la cloche |
| `regles/noyes.blood` | apparition, déplacement, blessures |
| `regles/tours.blood` | ligne de tir, choix de la cible, tir de chaque arme |
| `regles/tirs.blood` | projectiles, particules, anneaux |
| `regles/maree.blood` | phases d'une marée, pas de simulation (`update`) |
| `regles/partie.blood` | messages, changement de décor, sauvegarde, recommencer |
| `regles/bruit.blood` | bruit déterministe |
| **`rendu/`** | **dessin de la scène** |
| `rendu/mesh.blood` | format `.bsm`, projection isométrique, éclairage, cuisson des sprites |
| `rendu/camera.blood` | rotation, inclinaison, projection écran, case survolée |
| `rendu/primitives.blood` | triangles, rectangles, traits, taches |
| `rendu/sol.blood` | relief fin, palette et motifs du sol par décor, éclairage |
| `rendu/scene.blood` | sol, eau, tri du peintre (`render`) |
| `rendu/sprites.blood` | émission des sprites, cartes d'arbres |
| `rendu/decor.blood` | bâtiments, arbres, épaves, voiles, drapeaux |
| `rendu/acteurs.blood` | noyés et tours |
| `rendu/ambiance.blood` | fumées, faisceau du phare, oiseaux |
| `rendu/effets.blood` | parcours, alertes, barre de vie, tirs, particules, jauge de marée |
| `rendu/vignettes.blood` | vignettes des armes et des décors |
| `rendu/arbres.blood` | cases de l'atlas des arbres, fichier généré |
| **`app/`** | **fenêtre** |
| `app/hud.blood` | HUD : panneau des armes, bandeaux, menus (`draw`) |
| `app/entrees.blood` | messages de l'interface et leur traitement (`on`) |
| `app/son.blood` | services audio, mixage |
| `tools/build_assets.py` | script Blender qui produit `assets/` |
| `tools/arbres_rendu.py` | script Blender : rend chêne, pin et saule (extension Modular Tree) sous 16 angles |
| `tools/build_arbres.py` | assemble ces rendus dans `assets/arbres.png` et écrit `rendu/arbres.blood` |
| `tools/build_vignettes.py` | range les vignettes de terrain (`captures/vignettes/terrainN.jpg`) sous les arbres dans `assets/arbres.png` |
| `tools/capture.ps1` | capture de la fenêtre du jeu |

## Banc d'essai

Un second exe ouvre le jeu avec toutes les armes débloquées, les écus illimités, et les points de vie rendus en continu. Une rangée de boutons en haut de l'écran choisit le décor ; `N` et `P` passent au suivant et au précédent.

```powershell
blood build zombies.banc.main --release -o build/banc.exe
```

## Vérifier

Après une retouche du code : types et règles du langage, puis les tests, puis les conseils de style.

```powershell
blood check
```

```powershell
blood test
```

```powershell
blood lint
```

## Distribuer

Le script compile le jeu, puis range l'exe, `assets/` et les licences dans `dist/MareeMortelle/` et en fait `dist/MareeMortelle.zip` (environ 156 Mo). Le joueur décompresse l'archive et lance `mareemortelle.exe`. Windows seulement.

```powershell
powershell -ExecutionPolicy Bypass -File tools/distribuer.ps1
```

## Les assets

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" -b --python tools/build_assets.py -- assets
```

| Extension Blender | Usage |
| --- | --- |
| MPFB | corps des quatre noyés, squelette, cycle de marche de 8 poses |
| Modular Tree | tronc du pin ; les étages d'aiguilles sont posés par script |
| Archimesh | colonnes des tours |
| A.N.T.Landscape | relief de la baie |
| Erosion terrain | installée, inutilisée : l'érodeur échoue en mode sans fenêtre |

Maisons, épaves, rochers, toits et tours sont modelés par script (bmesh).

## Le rendu

Le paquet `ui` de Blood dessine des triangles 2D. Le jeu projette lui-même la 3D,
éclaire chaque face et trie les triangles de l'arrière vers l'avant.
Le sol est coloré par sommet selon la hauteur, la pente et un bruit continu : aucune image plaquée.

## Niveaux

Une arme se débloque toutes les 5 marées. Un niveau toutes les 10 marées : toutes les armes frappent 20 % plus fort et tu retrouves tous tes points de vie.

| Marée | Nouveauté | Effet |
| --- | --- | --- |
| 6 | Phare | rayon continu, très longue portée, une cible |
| 11 | Herse | piège : blesse ceux qui passent dessus |
| 16 | Feu grégeois | flammes courtes, brûlure qui dure |
| 21 | Filet | piège : immobilise un groupe, puis se retend |
| 26 | Trébuchet | rocher à très longue portée, large impact |
| 31 | Reliquaire | renforce les tours voisines |
| 36 | Baliste | carreau qui traverse une file |
| 41 | Orgue | salve très rapide |
| 46 | Corne de brume | souffle automatique : blesse et fige les noyés proches |
| 51 | Harpon | trait à chaîne : gros dégâts sur une cible, clouée sur place |
| 56 | Poix | pot lancé en cloche : englue et brûle un groupe |
| 61 | Feu Saint-Elme | éclair qui saute de noyé en noyé |


Herse, filet et cloche se posent aussi sur le sable. Touches 1 à 9 et 0 pour les dix premières armes. Un clic sur une tour posée ouvre un menu à côté d'elle. Améliorer : trois niveaux, chaque niveau ajoute 40 % de dégâts et 10 % de portée, pour 75 % puis 150 % du prix de base. Vendre rend 60 % du total payé. Au-delà de dix tours posées, chaque tour de plus renchérit les suivantes de 2 % (`SURCHARGE_PCT`).

## Décors

Douze terrains : île de l'abbaye, cimetière marin, port fortifié, marais salants, château en ruine, village de pêcheurs, phare des brisants, chantier naval, pierres levées, cirque ambulant, marché, moulin à marée. Une partie se joue sur un seul terrain. Chaque fois que tu repousses 30 marées dans une partie, le terrain suivant s'ouvre pour de bon : il est proposé au début de chaque nouvelle partie, dans une fenêtre de cartes à vignette. Le menu s'ouvre à chaque partie : on y choisit le mode (Survie, Stratégie ou Mission) puis le terrain.

Trois terrains ont une forme à part :

- **Le cirque ambulant** : un îlot relié à l'île par un banc de sable que la pleine mer recouvre. Les noyés surpris par le flot sur l'îlot y restent au sec ; la marée suivante commence sans eux et ils reprennent leur marche dès que la mer se retire.
- **Le marché** : un faubourg isolé par un chenal profond que seul un pont franchit. Sur le pont, pas de tour : seuls la cloche, la herse et le filet y tiennent. Les scaphandriers, eux, passent par le fond.
- **Le moulin à marée** : un croissant refermé sur une lagune barrée d'une digue. Aux petites marées la lagune reste en eau et les noyés font le tour ; aux grandes marées elle se vide et ouvre un raccourci vers le moulin.

Le mode Mission enchaîne trente-deux missions, de dix marées le plus souvent, chacune sur un terrain imposé avec ses conditions (armes permises, nombre de tours, bourse, points de vie, coefficients variables). Réussir une mission ouvre la suivante et débloque son terrain pour les autres modes. La progression est gardée dans `progression.dat`, un fichier encodé.

Chaque décor a sa carte (`assets/carteN.bin`) et quatre modèles (`dN_centre`, `dN_bati`, `dN_grand`, `dN_petit`), produits par `tools/build_assets.py`. La palette et les motifs du sol sont dans `ground_fx` et `build_fine` (`rendu/sol.blood`).

## Icône

`python tools/icone.py` dessine `assets/mareemortelle.ico`. `package.blood` l'intègre à l'exe à la compilation, sans console (`/SUBSYSTEM:WINDOWS`). L'exe cherche le dossier `assets` à côté de lui, puis un cran au-dessus.

## Carte graphique et rendu

`vendor/` contient une copie locale du paquet `ui` de Blood (et de ses sous-paquets, sans leurs tests), déclarée par `workspace.blood`. Changements par rapport à l'original, tous dans `vendor/ui` :

- `win/d3d12_win.c` : carte dédiée demandée (`DXGI_GPU_PREFERENCE_HIGH_PERFORMANCE`), présentation sans attente de l'écran (`Present(0)`), chargement de `assets/sol<N>.jpg` par WIC (`bm_ground`), taille de fenêtre exposée (`bm_size`).
- `win/shaders.hlsl` : triangles dessinés tels quels, sol plaqué sur texture (`meta.z == 1`), eau calculée par pixel (`meta.z == 2`). Après une retouche : `sh vendor/ui/win/build-dxil.sh` avec `dxc.exe` du SDK Windows dans le PATH.
- `win/d3d12_win.c` et `win/shaders.hlsl` : tampon de profondeur pour les triangles (`meta.z` = mode sur 8 bits + profondeur sur 24 bits ; zéro = dessiné par-dessus tout).
- Matériaux calculés par pixel (`bm_mat`, `meta.z == 3`) : 1 tuiles, 2 ardoise, 3 crépi, 4 pierre, 5 bois, 6 planches, 7 toile, 8 feuillage, 9 roche. `mat_of` (`rendu/mesh.blood`) choisit le matériau d'après la couleur de la face ; `mats_of` (`rendu/sprites.blood`) dit quels modèles en reçoivent.
- Animations de décor dans `rendu/decor.blood` : `sails` (ailes du moulin), `flag` (drapeau), `wreck_sail` (voile d'épave) ; dans `rendu/ambiance.blood` : `ambient` (fumée de trois cheminées, faisceau du phare, trois mouettes ou corbeaux dessinés par `bird`). L'écume du rivage est dans `bm_water`.
- `gpu/abi.blood` : `tri_tex`, `tri_water`, `tri_depth`, `tri_solid_d`.

Après une montée de version de Blood, refaire la copie depuis le cache et reporter ces changements.

Textures de sol : `python tools/build_sol.py assets [décor...]` (une minute par décor).

## Sons

`python tools/build_sons.py assets/sons` synthétise dix musiques (`air_calme0-4`, `air_assaut0-4`) : cinq airs calmes et cinq airs d'assaut, chacun avec sa tonalité, son tempo, ses accords et sa mélodie ; l'air change à chaque marée et les 25 bruitages. Le jeu les joue par l'API audio de Windows, déclarée en Blood dans `app/son.blood`. Touche J : musique. Touche B : bruitages. Les dix barrettes à côté de chaque bouton règlent le volume.

## Licence

Licence MIT, voir `LICENSE`. Elle couvre le code du jeu, les modèles, les textures et les sons. Le dossier `vendor/` contient les paquets d’interface de Blood, modifiés pour ce jeu. Blood est sous licence MIT (Copyright (c) 2026 Anomaly) : le texte est dans `vendor/LICENSE`, les mentions des œuvres tierces dans `vendor/THIRD-PARTY-NOTICES.md`.
