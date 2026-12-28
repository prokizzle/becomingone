# AGENTS.md

Guidance for coding agents working in this repository.

## Project

A config-driven Expo meditation app template (Expo SDK 58, React Native 0.88, New
Architecture, expo-router with typed routes). iOS first, Android supported. No accounts, no
backend: practice history stays on the phone in AsyncStorage. The branch is mid-conversion;
the plan is in `docs/superpowers/plans/`.

## Configuration

- `meditation.config.js` is the one place for app identity and look: name, slug, scheme,
  bundle ids, `storageNamespace` (prefix of every storage key), colors, font family names,
  covers, themes, catalog and Health strings. Its type is `src/config/types.ts`.
- `app.config.ts` builds the Expo config from it. `app.json` stays minimal.
- `src/theme/tokens.ts` exports `BO` (palette and fonts from the config) and `withAlpha`.
  `src/theme/themes.ts` maps catalog themes to covers, labels and Library filters.
- Fonts load from fixed file names in `assets/fonts/` through `src/theme/fonts.ts`.

## Commands

```bash
npm run typecheck
npm test
npx expo config --type public
```

## Conventions

- Screens in `src/screens/` are presentational; routes in `app/` fetch data and pass props.
- Route tests live in `src/routes/` (a test under `app/` would become a route).
- Immutable state updates; no hardcoded colors in screens (use `BO` and `withAlpha`).
- License AGPL-3.0-only, copyright Nick Prokesch.
