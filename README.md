# Tic Tac Boum

Jeu de soirée dans le navigateur : une bombe cartoon au centre de l’écran, une mèche qui brûle, un tic-tac régulier, puis une explosion surprise.

## Jouer

1. Ouvrez la page sur un téléphone.
2. Appuyez sur **Allumer**. Le son s’active à ce premier geste.
3. Passez l’appareil. La durée est secrète, entre 20 secondes et 1 min 30.
4. Après l’explosion, appuyez sur **Relancer**.

Le bouton **Arrêter** reste discret en bas à gauche pour éviter un arrêt accidentel pendant que le téléphone circule.

## Technique

- Site statique : `index.html`, `style.css`, `app.js`
- Audio synthétisé avec l’API Web Audio, sans fichier son externe
- Compatible hors ligne une fois la page chargée
- Verrouillage de l’écran (`wakeLock`) et vibration lorsque le navigateur les propose

## Déploiement GitHub Pages

Le workflow `.github/workflows/deploy.yml` publie le site à chaque push sur `main`, et peut aussi être lancé à la main.

Dans les réglages du dépôt : **Settings → Pages → Build and deployment → Source : GitHub Actions**.
