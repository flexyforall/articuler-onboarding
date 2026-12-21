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
