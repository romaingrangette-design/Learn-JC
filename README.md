# Learn JC

Le coach du conseiller.

Appli de référence pour conseiller bancaire : 16 cours complets, les 12 modules DCI (crédit immobilier), 25 simulateurs et une veille des règles mise à jour chaque semaine. Plus de quiz : tout est fait pour retrouver vite la bonne règle et le bon calcul face au client.

## Contenu du dossier

| Fichier | Rôle |
|---|---|
| `index.html` | L'application (onglets Accueil, Cours, DCI, Outils, Veille) |
| `cours.json` | Les 16 cours (`modules`) et la veille (`meta` : taux et seuils, journal, à surveiller) |
| `dci.json` | Les 12 modules DCI |
| `news.json` | Cours de Bourse et actualités de la page d'accueil (mis à jour chaque matin) |
| `calc.js` | Calculs des simulateurs (fonctions pures, testables avec Node) |
| `fiches.js` | Dessin des schémas des cours |
| `cours-fiches.html`, `dci-fiches.html` | Pages d'impression des PDF |
| `cours-*.pdf`, `dci-*.pdf` | Les cours en PDF (un par cours + les recueils) |
| `manifest.webmanifest`, `sw.js`, `icon-*.png` | Installation sur le téléphone et fonctionnement hors ligne |

## Format d'un cours (`cours.json` → `modules[]`)

`id`, `n`, `titre`, `court`, `intro`, `histoire`, `points` ([titre, texte]), `chiffres` ([libellé, valeur, précision]), `tableaux` ({titre, entetes, lignes}), `schemas` (types de `fiches.js`), `exemple` ({titre, etapes, conclusion}), `pieges`, `mots`, `memo`, `maj` (changements récents), `sources` ([nom, url]), `verifie` (date).

## Mise à jour des règles

Une tâche planifiée vérifie chaque semaine les taux et les règles sur les sources officielles, corrige `cours.json` (et `calc.js` si un barème change), ajoute une entrée au journal de la Veille et change `VERSION` dans `sw.js`.

## Installer sur le téléphone

- **iPhone** : ouvrir l'adresse dans **Safari** → bouton **Partager** → **Sur l'écran d'accueil** → **Ajouter**.
- **Android** : ouvrir l'adresse dans **Chrome** → menu **⋮** → **Installer l'application** (ou **Ajouter à l'écran d'accueil**).

Règles et taux vérifiés au 22 décembre 2026.
