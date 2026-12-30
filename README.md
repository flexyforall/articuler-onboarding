# Articuler onboarding prototype

Clickable HTML prototype of the new Articuler onboarding flow, with motion.

Flow: Sign up → Check your inbox → Who you can meet → Who are you looking for → Refine your matches → Add your profile (LinkedIn or CV) → Profile saved → First matches.

## Run it

Open the folder with any static server, for example:

```
python3 -m http.server 8000
```

Then go to http://localhost:8000.

## Files

- `index.html` — layout and styles
- `app.js` — screens, card physics (orbit, drag and throw, cluster), drum carousel, states
- `icons.js` — inline SVG icons
- `img/` — portraits, event photos, logo and a few decorative SVGs

The "Prototype" button in the bottom right corner jumps to any screen, turns sound on or off, and restarts the flow.

## Version 2

The new design lives in `v2/` and opens at https://flexyforall.github.io/articuler-onboarding/v2/. The first version stays at the root and is not changed.

- `v2/index.html` is the whole page in one file: styles, script, fonts and images are inside.
- `v2/src/` has the readable layout, styles and script. They are for reading only: fonts, photos and icons are added when the page is built.

The bar at the top picks a flow and a screen, and switches the light and dark theme.
