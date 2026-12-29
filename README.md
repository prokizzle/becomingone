# Meditation app template

A config-driven Expo meditation app: Today, Library, Course, Player, History and Settings,
built on the [`@prokizzle` meditation kit](https://github.com/prokizzle/expo-meditation-kit).
Practice history stays on the phone. There are no accounts, no backend and no analytics.

It ships with a small sample catalog (two courses, two single meditations, a few seconds of
tone each), so it runs and plays on first launch with no network.

Stack: Expo SDK 58, React Native 0.88, expo-router, TypeScript, zustand, a native player
(`@prokizzle/expo-meditation-player`) and a native audio engine
(`@prokizzle/expo-meditation-audio`). iOS 17+ and Android 8+ (minSdk 26).

## Start a project

Either:

```bash
npx create-expo-app my-app --template https://github.com/prokizzle/meditation-app-template
```

`create-expo-app` replaces the placeholder name, slug and ids with the name you give it.

Or click "Use this template" on GitHub, clone your copy, and run:

```bash
npm install
npm run init -- --name "My App" --id com.me.myapp
```

`init` replaces the placeholders in `app.json` and `meditation.config.js`, deletes the two
files only `create-expo-app` needs (`.create-expo.json`, `gitignore`), and deletes `.docs/`,
which holds the template's own build notes.

## Run it

This app uses native modules, so Expo Go does not work, and it has no web build: it targets
iOS and Android only. `create-expo-app` lists `npm run web` among its next steps for every
template; this template has no `web` script, so ignore that line. Build a development client:

```bash
npx expo run:ios       # needs Xcode and CocoaPods
npx expo run:android   # needs Android Studio
```

After the first build, `npm run start` serves JavaScript to the development build.

## Make it yours

Everything that names or styles the app is in `meditation.config.js`: name, slug, scheme,
bundle ids, `storageNamespace` (the prefix of every storage key), colors, font family names,
covers, themes, catalog, session lengths, the closing bell and the Health permission strings. `app.config.ts` builds the Expo
config from it, and the app reads it at runtime. Its type is `src/config/types.ts`.

- Fonts are the six files in `assets/fonts/` (see `assets/fonts/README.md`).
- Icon and splash are `assets/icon.png`, `assets/adaptive-icon.png` and `assets/splash.png`.
- Themes and covers: a catalog theme or cover that the config does not list gets the default
  cover.

### Point it at your catalog

Set `catalog.url` in `meditation.config.js` to the `catalog.json` of a
[Meditation Studio](https://github.com/prokizzle/meditation-studio) catalog:

```js
catalog: { url: 'https://example.com/catalog/catalog.json', name: 'my-catalog', floor: 'standard' },
```

The app caches the catalog. If the URL is unreachable and nothing is cached, it falls back to the
bundled sample catalog in `assets/catalog/`. Regenerate the sample with
`node scripts/gen-sample-catalog.mjs` (needs ffmpeg).

### Session length and the closing bell

Tapping a single meditation or a course lesson opens its page. There the listener picks how long
the session runs: the recording as it is, or any of `player.sessionMinutes` that is longer. The
native player fills a longer session with silence between the parts; it never cuts a recording.
A choice becomes the listener's default, which Settings also steps through. Today's Begin and the
mini player start at that default (or, for the session in progress, at its own length).

```js
player: {
  sessionMinutes: [5, 10, 15, 20, 30, 45, 60], // [] offers no lengths: every session plays as recorded
  closingBell: { enabled: true, defaultOn: true }, // durationMs: your bell's length, default 8000
},
```

After the last part, a bell rings while the listener has it on in Settings. The bell is
`assets/sounds/bell.mp3`, synthesized by `node scripts/gen-bell.mjs` (see
`assets/sounds/README.md`). `enabled: false` removes the bell and its switch; `defaultOn` is
whether it rings before the listener chooses, on by default as in the kit.

Starting a different meditation while one is playing, paused or loading asks first.

Both settings stay on the phone, under `<storageNamespace>:session-length:device` and
`<storageNamespace>:closing-bell:device`. The template has no accounts, so `device` (the
`LISTENER_ID` in `src/wiring.ts`) stands for its one listener. An app that adds accounts passes
the account id instead. Start fresh keeps them.

### Mindful minutes

Finished sessions are saved to Apple Health as mindful minutes, with the permission text from
`health` in the config. This needs the HealthKit capability on your iOS app id.

## Commands

```bash
npm run typecheck           # tsc --noEmit
npm test                    # Jest (npm run test:coverage for coverage)
npx expo config --type public
npm run lint                # Biome
npm run check:brand         # private denylist (BRAND_DENYLIST or .brand-denylist); skips if unset
npm run test:scripts        # node --test on scripts/*.test.mjs
npm run smoke:template      # generate an app with create-expo, install, typecheck, test
```

## License

AGPL-3.0-only, copyright Nick Prokesch. See `LICENSE`.

The AGPL applies to apps built from this template. If you distribute such an app, including
through an app store, or let people use a modified version over a network, you must offer them
the complete source of your app under the AGPL. If that does not fit your plans, do not build on
this template.
