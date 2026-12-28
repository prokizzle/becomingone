# Meditation app template

A config-driven Expo meditation app: Today, Library, Course, Player, History and Settings,
built on the `@prokizzle` meditation kit packages. Practice history stays on the phone; there
are no accounts.

This branch is being converted into a template. The full README (setup, `create-expo-app`
usage, customizing) comes with the packaging step.

## Customize

Everything that names or styles the app is in `meditation.config.js`: name, slug, scheme,
bundle ids, storage namespace, colors, font family names, covers, themes, catalog and the
Health permission strings. `app.config.ts` builds the Expo config from it. Fonts are the files
in `assets/fonts/` (see `assets/fonts/README.md`); icons and splash are `assets/icon.png`,
`assets/adaptive-icon.png` and `assets/splash.png`.

## Sample catalog

With no `catalog.url` the app plays a sample catalog bundled in `assets/catalog/`: two courses of
two lessons and two single meditations, each a few seconds of sine tone. It is also the fallback
when a configured URL fails and nothing is cached. Regenerate it with
`node scripts/gen-sample-catalog.mjs` (needs ffmpeg). Check it with Meditation Studio: serve the
folder (`python3 -m http.server -d assets/catalog`) and run
`python -m meditation_studio.catalog --catalog-dir assets/catalog --id-prefix sample- --base-url http://localhost:8000 check`.

## Commands

```bash
npm run typecheck           # tsc --noEmit
npm test                    # Jest
npx expo config --type public
npx expo run:ios            # needs a development build; Expo Go is not supported
```

## License

AGPL-3.0-only, copyright Nick Prokesch. See `LICENSE`. Apps built from this template inherit
the AGPL.
