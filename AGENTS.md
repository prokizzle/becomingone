# AGENTS.md

Guidance for coding agents working in this repository.

## Project

A config-driven Expo meditation app template (Expo SDK 58, React Native 0.88, New
Architecture, expo-router with typed routes). iOS first, Android supported. No accounts, no
backend: practice history stays on the phone in AsyncStorage. People start from it with
`npx create-expo-app --template` or GitHub's "Use this template".

## Configuration

- `meditation.config.js` is the one place for app identity and look: name, slug, scheme,
  bundle ids, `storageNamespace` (prefix of every storage key), colors, font family names,
  covers, themes, catalog, `player` (ambient defaults, `sessionMinutes`, `closingBell`) and
  Health strings. Its type is `src/config/types.ts`; `src/player/playerSettings.ts` fills the
  player defaults and throws on a value the kit cannot use.
- `app.config.ts` builds the Expo config from it. `app.json` stays minimal. Local config
  plugins live in `plugins/` as plain CommonJS; `withoutDevLauncherNetworkKeys` stays last.
- `src/theme/tokens.ts` exports `BO` (palette and fonts from the config) and `withAlpha`.
  `src/theme/themes.ts` maps catalog themes to covers, labels and Library filters.
- Fonts load from fixed file names in `assets/fonts/` through `src/theme/fonts.ts`.

## Player settings

- `player.sessionMinutes`: standard lengths (whole minutes 1-180, ascending). The meditation
  page (`app/meditation/[id].tsx`) offers the recording plus each longer one
  (`sessionLengthOptions`); the choice is saved as the default and Settings steps it
  (`stepSessionDefault`). `startSession(id, { sessionMinutes })` passes `sessionTargetMs` and the
  snapshot's `sessionMinutes`; without a choice `src/player/sessionLength.ts` decides.
- `player.closingBell` (`enabled`, `defaultOn`, `durationMs`): `src/player/closingBell.ts` binds
  the kit's `findClosingBell` to the Settings switch and `assets/sounds/bell.mp3`, which
  `scripts/gen-bell.mjs` synthesizes. Never commit a bell recording without its license.
- Listener settings use `createSessionLengthPreference`/`createClosingBellPreference` in
  `src/wiring.ts`, keyed `<storageNamespace>:<setting>:<LISTENER_ID>`. `LISTENER_ID` is the
  constant `device`: there are no accounts.
- `beginSession` asks (Alert) before replacing a different session in progress
  (`shouldConfirmReplace`).

## Template packaging

- `.create-expo.json` lists the files `create-expo-app` rewrites. `gitignore` is the copy of
  `.gitignore` that npm would otherwise drop; keep it identical (`cmp gitignore .gitignore`).
- `scripts/init.mjs` (`npm run init -- --name "My App" --id com.me.myapp`) does the same
  renaming for GitHub-template users. The placeholder tokens are `Hello App Display Name`,
  `HelloWorld`, `helloworld` and `com.example.helloworld`. Keep them in `app.json` and
  `meditation.config.js`; update both mechanisms before adding them anywhere else.
- Internal build docs (plans, specs) go in `.docs/`, which the brand gate also skips; never in
  `docs/`, which ships. Both ways to start a project keep `.docs/` out: create-expo extracts a
  GitHub template without dot paths (only `.create-expo.json` is let through), and "Use this
  template" copies every file, so `scripts/init.mjs` deletes `.docs/`. Other dot folders are
  dropped only on the create-expo path. `smoke:template` mirrors the create-expo extraction and
  fails if `.docs` or `docs/superpowers` ship; `init.test.mjs` checks that init removes `.docs`.
- create-expo writes the package.json `name` itself, lowercased from the project folder, and
  keeps the folder's spelling as the `app.json` display name. Its "npm run web" next step is
  printed for every template; this one has no web build.

## Commands

```bash
npm run typecheck
npm test
npx expo config --type public
npm run lint                # Biome
npm run check:brand         # private denylist (BRAND_DENYLIST or .brand-denylist); skips if unset
npm run test:scripts        # node --test on scripts/*.test.mjs
npm run smoke:template      # generate an app with create-expo, install, typecheck, test
node scripts/check-licenses.mjs                    # lockfile licenses against the allowlist
node scripts/check-dependency-bump.mjs <base-ref>  # dependency change vs the Expo SDK's pins
```

The last two are not npm scripts on purpose: the fingerprint (`fingerprint.config.cjs`, preset
`strict`) hashes package.json `scripts`, so adding one changes the runtime version and cuts
shipped builds off from OTA updates. Run new tooling with `node` directly, as CI does.

## Conventions

- Screens in `src/screens/` are presentational; routes in `app/` fetch data and pass props.
- Route tests live in `src/routes/` (a test under `app/` would become a route).
- Immutable state updates; no hardcoded colors in screens (use `BO` and `withAlpha`).
- License AGPL-3.0-only, copyright Nick Prokesch.
